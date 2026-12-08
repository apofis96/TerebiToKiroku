// background.js — service worker

const SERVER_URL_KEY = "ytTracker_serverUrl";
const SERVER_SECRET_KEY = "ytTracker_serverSecret";

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "GET_VIDEO") {
    chrome.storage.local.get([SERVER_URL_KEY, SERVER_SECRET_KEY], async (settings = {}) => {
      if (chrome.runtime.lastError) {
        sendResponse({ ok: false, error: chrome.runtime.lastError.message });
        return;
      }

      const serverUrl = settings[SERVER_URL_KEY];
      if (!serverUrl) {
        sendResponse({ ok: false, error: "Server URL is not configured." });
        return;
      }
      if (typeof msg.id !== "string" || !msg.id) {
        sendResponse({ ok: false, error: "Video ID is required." });
        return;
      }

      try {
        const baseUrl = serverUrl.endsWith("/") ? serverUrl : `${serverUrl}/`;
        const videoUrl = new URL(`videos/${encodeURIComponent(msg.id)}`, baseUrl);
        const response = await fetch(videoUrl, {
          headers: {
            "x-api-key": settings[SERVER_SECRET_KEY] || "",
          },
        });
        if (response.status === 404) {
          sendResponse({ ok: true, found: false });
          return;
        }
        if (!response.ok) {
          throw new Error(`Server returned HTTP ${response.status}.`);
        }
        sendResponse({ ok: true, found: true });
      } catch (error) {
        sendResponse({ ok: false, error: error.message || String(error) });
      }
    });

    return true;
  }

  if (msg.type !== "POST_PROGRESS") return;

  chrome.storage.local.get([SERVER_URL_KEY, SERVER_SECRET_KEY], async (settings = {}) => {
    if (chrome.runtime.lastError) {
      sendResponse({ ok: false, error: chrome.runtime.lastError.message });
      return;
    }

    const serverUrl = settings[SERVER_URL_KEY];
    if (!serverUrl) {
      sendResponse({ ok: false, error: "Server URL is not configured." });
      return;
    }

    try {
      const response = await fetch(serverUrl, {
        method: "POST",
        headers: {
          "x-api-key": settings[SERVER_SECRET_KEY] || "",
        },
      });
      if (!response.ok) {
        throw new Error(`Server returned HTTP ${response.status}.`);
      }
      sendResponse({ ok: true });
    } catch (error) {
      sendResponse({ ok: false, error: error.message || String(error) });
    }
  });

  return true;
});
