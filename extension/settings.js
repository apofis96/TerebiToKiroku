const SERVER_URL_KEY = "ytTracker_serverUrl";
const SERVER_SECRET_KEY = "ytTracker_serverSecret";

const form = document.getElementById("settings-form");
const serverUrlInput = document.getElementById("server-url");
const serverSecretInput = document.getElementById("server-secret");
const saveStatus = document.getElementById("save-status");
const saveButton = form.querySelector('button[type="submit"]');
const storage = globalThis.chrome?.storage?.local || globalThis.browser?.storage?.local;

function showStatus(message, isError = false) {
  saveStatus.textContent = message;
  saveStatus.classList.toggle("error", isError);
}

function loadSettings() {
  if (!storage) {
    showStatus("Extension storage is unavailable.", true);
    saveButton.disabled = true;
    return;
  }

  storage.get([SERVER_URL_KEY, SERVER_SECRET_KEY], (values = {}) => {
    if (chrome.runtime.lastError) {
      showStatus(`Could not load settings: ${chrome.runtime.lastError.message}`, true);
      return;
    }
    serverUrlInput.value = values[SERVER_URL_KEY] || "";
    serverSecretInput.value = values[SERVER_SECRET_KEY] || "";
  });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  showStatus("");

  const serverUrl = serverUrlInput.value.trim();
  let serverOrigin;
  if (serverUrl) {
    try {
      const parsedUrl = new URL(serverUrl);
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        throw new Error("The server URL must use http:// or https://.");
      }
      serverOrigin = `${parsedUrl.origin}/*`;
    } catch (error) {
      showStatus(error.message || "Enter a valid server URL.", true);
      serverUrlInput.focus();
      return;
    }
  }

  saveButton.disabled = true;
  if (serverOrigin) {
    try {
      const granted = await chrome.permissions.request({ origins: [serverOrigin] });
      if (!granted) {
        showStatus("Permission to access the server was not granted.", true);
        saveButton.disabled = false;
        return;
      }
    } catch (error) {
      showStatus(`Could not request server access: ${error.message || error}`, true);
      saveButton.disabled = false;
      return;
    }
  }

  storage.set({
    [SERVER_URL_KEY]: serverUrl,
    [SERVER_SECRET_KEY]: serverSecretInput.value,
  }, () => {
    saveButton.disabled = false;
    if (chrome.runtime.lastError) {
      showStatus(`Could not save settings: ${chrome.runtime.lastError.message}`, true);
      return;
    }
    showStatus("Settings saved.");
  });
});

loadSettings();
