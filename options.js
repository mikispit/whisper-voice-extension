document.addEventListener("DOMContentLoaded", async () => {
  const { apiKey, language } = await browser.storage.local.get(["apiKey", "language"]);
  if (apiKey) document.getElementById("apiKey").value = apiKey;
  if (language) document.getElementById("language").value = language;
});

document.getElementById("save").addEventListener("click", async () => {
  const apiKey = document.getElementById("apiKey").value.trim();
  const language = document.getElementById("language").value;

  if (!apiKey) {
    document.getElementById("status").textContent = "⚠️ Введите API-ключ";
    document.getElementById("status").style.color = "#ef5350";
    return;
  }

  await browser.storage.local.set({ apiKey, language });
  document.getElementById("status").textContent = "✅ Сохранено!";
  document.getElementById("status").style.color = "#66bb6a";
});
