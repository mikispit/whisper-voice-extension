// Listen for messages from background script
browser.runtime.onMessage.addListener((msg) => {
  if (msg.type === "whisper-result") {
    insertText(msg.text);
  } else if (msg.type === "whisper-notify") {
    showNotification(msg.text);
  } else if (msg.type === "whisper-status") {
    showRecordingIndicator(msg.recording);
  }
});

function insertText(text) {
  const el = document.activeElement;

  if (!el) {
    // No active element — try to find a visible textarea or contenteditable
    const fallback = document.querySelector(
      'textarea:not([hidden]), [contenteditable="true"], [role="textbox"]'
    );
    if (fallback) {
      fallback.focus();
      insertIntoElement(fallback, text);
    } else {
      showNotification("📋 Скопировано: " + text);
      navigator.clipboard.writeText(text).catch(() => {});
    }
    return;
  }

  insertIntoElement(el, text);
}

function insertIntoElement(el, text) {
  // Handle contenteditable (Claude, ChatGPT, etc.)
  if (el.isContentEditable || el.getAttribute("contenteditable") === "true" || el.closest('[contenteditable="true"]')) {
    const target = el.closest('[contenteditable="true"]') || el;
    target.focus();

    // Try execCommand first (works with most rich editors)
    const success = document.execCommand("insertText", false, text);
    if (!success) {
      // Fallback: append as text node
      const selection = window.getSelection();
      if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        range.deleteContents();
        range.insertNode(document.createTextNode(text));
        range.collapse(false);
      } else {
        target.textContent += text;
      }
    }

    // Dispatch input event for frameworks (React, etc.)
    target.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
    target.dispatchEvent(new Event("change", { bubbles: true }));
    
    showNotification("✅ Текст вставлен");
    return;
  }

  // Handle textarea / input
  if (el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && el.type === "text")) {
    const start = el.selectionStart || 0;
    const end = el.selectionEnd || 0;
    const before = el.value.substring(0, start);
    const after = el.value.substring(end);
    
    // Use native input setter to trigger React's onChange
    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
      el.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype,
      "value"
    ).set;
    
    nativeInputValueSetter.call(el, before + text + after);
    el.selectionStart = el.selectionEnd = start + text.length;
    
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    
    showNotification("✅ Текст вставлен");
    return;
  }

  // Fallback — copy to clipboard
  navigator.clipboard.writeText(text).then(() => {
    showNotification("📋 Скопировано в буфер: " + text.substring(0, 50) + (text.length > 50 ? "..." : ""));
  }).catch(() => {
    showNotification("⚠️ Не удалось вставить текст");
  });
}

// --- UI: Recording indicator ---
let indicatorEl = null;

function showRecordingIndicator(show) {
  if (show) {
    if (!indicatorEl) {
      // Create style element
      const style = document.createElement("style");
      style.textContent = `
        #whisper-recording-indicator {
          position: fixed;
          top: 12px;
          right: 12px;
          z-index: 2147483647;
          background: #e53935;
          color: white;
          padding: 8px 16px;
          border-radius: 20px;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          font-size: 14px;
          font-weight: 500;
          display: flex;
          align-items: center;
          gap: 8px;
          box-shadow: 0 4px 12px rgba(229,57,53,0.4);
          animation: whisper-pulse 1.5s ease-in-out infinite;
          cursor: default;
          user-select: none;
        }
        @keyframes whisper-pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.7; }
        }
        #whisper-recording-indicator .dot {
          width: 10px;
          height: 10px;
          background: white;
          border-radius: 50%;
        }
      `;
      
      // Create indicator element
      indicatorEl = document.createElement("div");
      indicatorEl.id = "whisper-recording-indicator";
      
      const dot = document.createElement("span");
      dot.className = "dot";
      
      const text = document.createElement("span");
      text.textContent = "Запись...";
      
      indicatorEl.appendChild(dot);
      indicatorEl.appendChild(text);
      
      document.head.appendChild(style);
      document.body.appendChild(indicatorEl);
    }
  } else {
    if (indicatorEl) {
      indicatorEl.remove();
      indicatorEl = null;
    }
  }
}

// --- UI: Toast notification ---
let toastTimeout = null;

function showNotification(text) {
  // Remove existing toast
  const existing = document.getElementById("whisper-toast");
  if (existing) existing.remove();
  if (toastTimeout) clearTimeout(toastTimeout);

  const toast = document.createElement("div");
  toast.id = "whisper-toast";
  
  const style = document.createElement("style");
  style.textContent = `
    #whisper-toast {
      position: fixed;
      bottom: 20px;
      right: 20px;
      z-index: 2147483647;
      background: #333;
      color: white;
      padding: 12px 20px;
      border-radius: 12px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 14px;
      max-width: 400px;
      word-wrap: break-word;
      box-shadow: 0 4px 16px rgba(0,0,0,0.3);
      opacity: 0;
      transform: translateY(10px);
      transition: opacity 0.3s, transform 0.3s;
    }
    #whisper-toast.show {
      opacity: 1;
      transform: translateY(0);
    }
  `;
  
  toast.textContent = text;
  
  document.head.appendChild(style);
  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add("show"));

  toastTimeout = setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}
