let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;
let timerInterval = null;
let seconds = 0;

const btnRecord = document.getElementById("btn-record");
const statusEl = document.getElementById("status");
const timerEl = document.getElementById("timer");
const settingsLink = document.getElementById("settings-link");

// Open settings
settingsLink.addEventListener("click", () => {
  browser.runtime.openOptionsPage();
});

// Main button
btnRecord.addEventListener("click", async () => {
  if (isRecording) {
    stopRecording();
  } else {
    await startRecording();
  }
});

async function startRecording() {
  // Check API key
  const { apiKey } = await browser.storage.local.get("apiKey");
  if (!apiKey) {
    setStatus("⚠️ API-ключ не задан. Откройте настройки.", "error");
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    audioChunks = [];
    mediaRecorder = new MediaRecorder(stream, { mimeType: "audio/webm;codecs=opus" });

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) audioChunks.push(e.data);
    };

    mediaRecorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(audioChunks, { type: "audio/webm" });
      await sendToWhisper(blob);
    };

    mediaRecorder.start(250);
    isRecording = true;

    btnRecord.className = "recording";
    btnRecord.textContent = "⏹ Остановить";
    setStatus("Говорите...", "");
    startTimer();

  } catch (err) {
    console.error("Mic error:", err);
    setStatus("⚠️ Нет доступа к микрофону. Разрешите в браузере.", "error");
  }
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    mediaRecorder.stop();
  }
  isRecording = false;
  stopTimer();

  btnRecord.className = "processing";
  btnRecord.textContent = "⏳ Распознаю...";
  btnRecord.disabled = true;
}

async function sendToWhisper(audioBlob) {
  const { apiKey, language } = await browser.storage.local.get(["apiKey", "language"]);

  try {
    const formData = new FormData();
    formData.append("file", audioBlob, "recording.webm");
    formData.append("model", "whisper-1");
    if (language) {
      formData.append("language", language);
    }

    const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`
      },
      body: formData
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      const errMsg = errData?.error?.message || response.statusText;
      throw new Error(`${response.status}: ${errMsg}`);
    }

    const data = await response.json();
    const text = data.text?.trim();

    if (text) {
      // Send to active tab's content script
      const tabs = await browser.tabs.query({ active: true, currentWindow: true });
      if (tabs[0]) {
        await browser.tabs.sendMessage(tabs[0].id, {
          type: "whisper-result",
          text: text
        });
      }
      setStatus("✅ " + text.substring(0, 80) + (text.length > 80 ? "..." : ""), "success");
    } else {
      setStatus("⚠️ Речь не распознана", "error");
    }

  } catch (err) {
    console.error("Whisper error:", err);
    setStatus("❌ " + err.message, "error");
  }

  // Reset button
  btnRecord.className = "idle";
  btnRecord.textContent = "🎙 Начать запись";
  btnRecord.disabled = false;
}

function setStatus(text, type) {
  statusEl.textContent = text;
  statusEl.className = type || "";
}

function startTimer() {
  seconds = 0;
  timerEl.textContent = "0:00";
  timerInterval = setInterval(() => {
    seconds++;
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    timerEl.textContent = `${m}:${s.toString().padStart(2, "0")}`;
  }, 1000);
}

function stopTimer() {
  clearInterval(timerInterval);
  timerEl.textContent = "";
}
