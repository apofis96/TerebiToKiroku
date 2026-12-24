// content.js — injected on youtube.com/watch pages

(function () {
  let sessionStart = null;
  let sessionWatchedSeconds = 0;
  let lastCurrentTime = null;
  let tickInterval = null;
  let video = null;
  let videoId = null;
  let lastReportedProgressMilestone = 0;
  const apiVideoChecks = new Map();

  /* ── helpers ── */
  function getVideoId() {
    const params = new URLSearchParams(window.location.search);
    return params.get("v");
  }

  function getTitle() {
    return document.title.replace(" - YouTube", "").trim();
  }

  function getDuration() {
    return video ? Math.round(video.duration) || 0 : 0;
  }

  function getCurrentTime() {
    return video ? Math.round(video.currentTime) || 0 : 0;
  }

  function isPlaying() {
    return video && !video.paused && !video.ended && video.readyState > 2;
  }

  /* ── storage helpers ── */
  function getStorageArea() {
    return globalThis.chrome?.storage?.local || globalThis.browser?.storage?.local || null;
  }

  async function loadStoredValue(key, fallback = null) {
    const storage = getStorageArea();
    return new Promise((res) => {
      if (!storage) {
        res(fallback);
        return;
      }
      storage.get([key], async (r = {}) => {
        if (key === "ytTracker_history") {
          const storedHistory = Array.isArray(r[key]) ? r[key] : [];
          const history = storedHistory.map((entry) => {
            if (typeof entry === "string") return { id: entry, sync: false };
            if (entry && typeof entry.id === "string" && typeof entry.sync !== "boolean") {
              return { ...entry, sync: false };
            }
            return entry;
          });
          if (history.some((entry, index) => entry !== storedHistory[index])) {
            await new Promise((resolve) => storage.set({ [key]: history }, resolve));
          }
          res(history);
          return;
        }

        res(r[key] || fallback);
      });
    });
  }

  async function saveRecord(id, data) {
    const storage = getStorageArea();
    return new Promise((res) => {
      if (!storage) {
        res();
        return;
      }
      storage.set({ ["ytTracker_" + id]: data }, res);
    });
  }

  async function loadProgressMilestone(id) {
    const storage = getStorageArea();
    return new Promise((res) => {
      if (!storage) {
        res(0);
        return;
      }
      storage.get(["ytTracker_progress_" + id], (r = {}) => {
        const value = r["ytTracker_progress_" + id];
        res(typeof value === "number" ? value : 0);
      });
    });
  }

  async function getMarkerForId(id) {
    if (!id) return '▼';
    const history = await loadStoredValue("ytTracker_history", []);
    const record = await loadStoredValue("ytTracker_" + id);
    const duration = Number(record?.duration || 0);
    const watchedSeconds = Number(record?.watchedSeconds || 0);
    const isFullyWatched = Boolean(record && duration > 0 && watchedSeconds >= duration);
    const isInHistory = history.some((entry) => entry.id === id);
    if (isFullyWatched) return '▲';
    if (isInHistory) return '●';

    if (!apiVideoChecks.has(id)) {
      const check = chrome.runtime.sendMessage({ type: "GET_VIDEO", id }).then((response) => {
        if (!response?.ok) {
          throw new Error(response?.error || "Could not check the video on the server.");
        }
        return Boolean(response.found);
      });
      apiVideoChecks.set(id, check);
      check.catch((error) => {
        apiVideoChecks.delete(id);
        console.error(`Could not check video ${id} on the server:`, error);
      });
    }

    return await apiVideoChecks.get(id) ? '●' : '■';
  }

  async function saveProgressMilestone(id, milestone) {
    const storage = getStorageArea();
    return new Promise((res) => {
      if (!storage) {
        res();
        return;
      }
      storage.set({ ["ytTracker_progress_" + id]: milestone }, res);
    });
  }

  async function pushHistory(id) {
    const storage = getStorageArea();
    const history = await loadStoredValue("ytTracker_history", []);
    if (!history.some((entry) => entry.id === id)) {
      history.unshift({ id, sync: false, addedAt: Date.now() });
      if (history.length > 50) history.pop();
      if (!storage) return;
      await new Promise((res) => storage.set({ ytTracker_history: history }, res));

    }
  }

  function sendProgressPing() {
    chrome.runtime.sendMessage({ type: "POST_PROGRESS" }).then((response) => {
      if (!response?.ok) {
        console.error("Could not post progress:", response?.error || "Unknown error.");
      }
    }).catch((error) => {
      console.error("Could not post progress:", error);
    });
  }

  function maybeSendProgressMilestones(currentTime) {
    const duration = getDuration();
    if (!duration) return;

    const progressPercent = Math.floor((currentTime / duration) * 100);
    const nextMilestone = Math.floor(progressPercent / 10) * 10;

    while (lastReportedProgressMilestone < nextMilestone) {
      lastReportedProgressMilestone += 10;
      if (videoId) {
        saveProgressMilestone(videoId, lastReportedProgressMilestone).catch(() => {});
      }
      sendProgressPing();
    }
  }

  /* ── session tracking ── */
  async function tick() {
    if (!video || !videoId) return;
    if (!isPlaying()) return;

    const ct = getCurrentTime();
    // only count if time advanced naturally (≤2s gap)
    if (lastCurrentTime !== null && ct > lastCurrentTime && ct - lastCurrentTime <= 2) {
      sessionWatchedSeconds += ct - lastCurrentTime;
    }
    lastCurrentTime = ct;
    maybeSendProgressMilestones(ct);

    const record = (await loadStoredValue("ytTracker_" + videoId)) || {
      id: videoId,
      title: getTitle(),
      duration: getDuration(),
      watchedSeconds: 0,
      lastPosition: 0,
      firstSeen: Date.now(),
      lastSeen: Date.now(),
    };

    record.title = getTitle();
    record.duration = getDuration();
    record.lastPosition = ct;
    record.watchedSeconds = (record.watchedSeconds || 0) + 1; // increment by real-tick seconds
    record.lastSeen = Date.now();

    await saveRecord(videoId, record);
    await pushHistory(videoId);
    await updateWatchMarker().catch(() => {});

    // Broadcast to popup if open
    chrome.runtime.sendMessage({
      type: "YT_TICK",
      data: {
        id: videoId,
        title: record.title,
        duration: record.duration,
        currentTime: ct,
        watchedSeconds: record.watchedSeconds,
        progress: record.duration ? ct / record.duration : 0,
        playbackRate: video.playbackRate,
      },
    }).catch(() => {});
  }

  /* ── init ── */
  async function attachVideo(v) {
    video = v;
    videoId = getVideoId();
    sessionStart = Date.now();
    sessionWatchedSeconds = 0;
    lastCurrentTime = null;
    lastReportedProgressMilestone = 0;

    if (tickInterval) clearInterval(tickInterval);

    if (videoId) {
      lastReportedProgressMilestone = await loadProgressMilestone(videoId);
    }

    tickInterval = setInterval(tick, 1000);
    await updateWatchMarker().catch(() => {});
  }

  function findAndAttach() {
    const v = document.querySelector("video");
    if (v && v !== video) {
      attachVideo(v);
    }
  }

  function getWatchLikeButton() {
    return document.querySelector(
      'ytd-video-primary-info-renderer #like-button, ytd-video-primary-info-renderer ytd-toggle-button-renderer#like-button, ytd-video-primary-info-renderer ytd-toggle-button-renderer[aria-label*="like"], ytd-video-primary-info-renderer ytd-toggle-button-renderer[aria-label*="Like"]'
    );
  }

  async function updateWatchMarker() {
    if (!videoId) return;
    const likeButton = getWatchLikeButton();
    if (!likeButton) return;

    const marker = await getMarkerForId(videoId);
    const menu = likeButton.closest('ytd-menu-renderer');
    if (!menu) return;

    let markerEl = menu.querySelector('.tkrk-watch-marker');
    if (!markerEl) {
      markerEl = document.createElement('span');
      markerEl.className = 'tkrk-watch-marker';
      markerEl.style.marginRight = '0.5rem';
      markerEl.style.fontWeight = '700';
      markerEl.style.display = 'inline-flex';
      markerEl.style.alignItems = 'center';
      markerEl.style.verticalAlign = 'middle';
      markerEl.style.whiteSpace = 'nowrap';
      markerEl.style.color = '#f1f1f1';
      markerEl.style.fontSize = '1.1rem';
      markerEl.style.lineHeight = '1';
    }

    markerEl.setAttribute('role', 'status');
    markerEl.setAttribute('aria-live', 'polite');
    markerEl.textContent = marker;

    const topLevelButtons = menu.querySelector('#top-level-buttons-computed');
    if (topLevelButtons) {
      menu.insertBefore(markerEl, topLevelButtons);
    } else {
      let likeContainer = likeButton;
      while (likeContainer.parentElement && likeContainer.parentElement !== menu) {
        likeContainer = likeContainer.parentElement;
      }
      if (likeContainer.parentElement === menu) {
        menu.insertBefore(markerEl, likeContainer);
      } else {
        menu.insertBefore(markerEl, menu.firstChild);
      }
    }
  }

  // YouTube is a SPA — watch for navigation
  const observer = new MutationObserver(() => {
    const newId = getVideoId();
    if (newId && newId !== videoId) {
      findAndAttach();
    }
    updateWatchMarker().catch(() => {});
  });
  observer.observe(document.body, { childList: true, subtree: true });

  findAndAttach();

  /* ── overlay previews with a ■ symbol ── */
  function createOverlayStyle() {
    if (document.getElementById("tkrk-preview-overlay-style")) return;
    const style = document.createElement("style");
    style.id = "tkrk-preview-overlay-style";
    style.textContent = `
    .tkrk-preview-overlay { position: absolute; left: 6px; bottom: 6px; top: auto; right: auto; z-index: 9999; color: #fff; background: rgba(0,0,0,0.6); padding: 2px 6px; border-radius: 3px; font-weight: 700; font-size: 12px; line-height: 1; }
    .tkrk-preview-tooltip { position: absolute; left: 0; bottom: calc(100% + 6px); z-index: 10000; width: max-content; max-width: 240px; padding: 6px 8px; border-radius: 4px; color: #fff; background: rgba(0,0,0,0.9); font-size: 12px; font-weight: 400; line-height: 1.4; white-space: normal; opacity: 0; visibility: hidden; pointer-events: none; }
    .tkrk-preview-overlay:hover .tkrk-preview-tooltip, .tkrk-preview-overlay:focus .tkrk-preview-tooltip { opacity: 1; visibility: visible; }
    `;
    document.head.appendChild(style);
  }

  function getPreviewVideoId(el) {
    if (!el) return null;
    try {
      const url = new URL(el.href, window.location.origin);
      return url.searchParams.get('v');
    } catch (e) {
      return null;
    }
  }

  async function addOverlayTo(el) {
    if (!el || el.querySelector(".tkrk-preview-overlay")) return;
    try {
      const cs = window.getComputedStyle(el);
      if (cs.position === "static") el.style.position = "relative";
    } catch (e) {}
    const badge = document.createElement("div");
    badge.className = "tkrk-preview-overlay";
    const previewId = getPreviewVideoId(el);

    let marker = "";
    let historyAddedAt;
    if (previewId) {
      marker = await getMarkerForId(previewId);
      const history = await loadStoredValue("ytTracker_history", []);
      const historyEntry = history.find((entry) => entry.id === previewId);
      if (historyEntry) {
        historyAddedAt = historyEntry.addedAt;
        if (typeof historyAddedAt !== "number" || !Number.isFinite(historyAddedAt)) {
          const record = await loadStoredValue("ytTracker_" + previewId);
          historyAddedAt = record?.firstSeen;
        }
      }
    }

    badge.textContent = `(${marker}) ${previewId}`;
    if (typeof historyAddedAt === "number" && Number.isFinite(historyAddedAt)) {
      const tooltip = document.createElement("span");
      tooltip.className = "tkrk-preview-tooltip";
      tooltip.textContent = `Added to history: ${new Date(historyAddedAt).toLocaleString()}`;
      badge.appendChild(tooltip);
      badge.tabIndex = 0;
    }
    el.appendChild(badge);
  }

  function scanForPreviews() {
    // Common YouTube preview containers
    const selectors = [
      '.ytLockupViewModelContentImage',
    ];
    const nodes = document.querySelectorAll(selectors.join(','));
    nodes.forEach((n) => addOverlayTo(n));
  }

  function startPreviewObserver() {
    createOverlayStyle();
    scanForPreviews();
    const obs = new MutationObserver((mutations) => {
      let added = false;
      for (const m of mutations) {
        if (m.addedNodes && m.addedNodes.length) {
          added = true;
          break;
        }
      }
      if (added) scanForPreviews();
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  startPreviewObserver();

  // Handle popup asking for current state
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === "GET_CURRENT") {
      if (!video || !videoId) {
        sendResponse(null);
        return;
      }
      sendResponse({
        id: videoId,
        title: getTitle(),
        duration: getDuration(),
        currentTime: getCurrentTime(),
        progress: getDuration() ? getCurrentTime() / getDuration() : 0,
        playing: isPlaying(),
        playbackRate: video.playbackRate,
      });
    }
  });
})();
