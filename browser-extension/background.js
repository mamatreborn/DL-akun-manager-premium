importScripts("cdp_engine.js");

const DEFAULT_CONFIG = {
  port: 17865,
  token: "",
};

const STORAGE_CONFIG_KEY = "dl.akunmanager_bridge_config";
const AUTO_RELOAD_KEY = "dl.akunmanager_ext_auto_reload";
const DISMISSED_UPDATE_KEY = "dl.akunmanager_ext_dismissed_ver";
const PANEL_LANG_KEY = "dl.akunmanager_panel_lang";
const KEEPALIVE_ALARM = "dl.akunmanager-bridge-keepalive";
const DNR_RULE_IDS = [101, 102, 103];

function detectBgLang() {
  const l = (chrome.i18n?.getUILanguage?.() || navigator.language || "").toLowerCase();
  if (l.startsWith("id") || l.startsWith("in")) return "id";
  if (l.startsWith("zh")) return "id";
  return "id";
}

let currentLang = detectBgLang();

function trBg(en, id) {
  if (currentLang === "en") return en;
  return id;
}

void chrome.storage.local
  .get(PANEL_LANG_KEY)
  .then((res) => {
    const l = res?.[PANEL_LANG_KEY];
    if (l === "en" || l === "id") {
      currentLang = l;
    }
  })
  .catch(() => {});

// v0.6.2-ID: migrasi sekali kunci storage lama (diehao_*) ke kunci baru (dl.akunmanager_*).
void chrome.storage.local
  .get([
    "diehao_bridge_config",
    "diehao_panel_lang",
    "diehao_selected_account",
    "diehao_panel_mode",
    "diehao_ext_auto_reload",
    "diehao_ext_dismissed_ver",
    "diehao_reload_snapshot",
  ])
  .then((old) => {
    const map = {
      diehao_bridge_config: STORAGE_CONFIG_KEY,
      diehao_panel_lang: PANEL_LANG_KEY,
      diehao_selected_account: "dl.akunmanager_selected_account",
      diehao_panel_mode: "dl.akunmanager_panel_mode",
      diehao_ext_auto_reload: AUTO_RELOAD_KEY,
      diehao_ext_dismissed_ver: DISMISSED_UPDATE_KEY,
      diehao_reload_snapshot: "dl.akunmanager_reload_snapshot",
    };
    const toSet = {};
    const toRemove = [];
    for (const [oldKey, newKey] of Object.entries(map)) {
      if (old?.[oldKey] !== undefined) {
        toSet[newKey] = old[oldKey];
        toRemove.push(oldKey);
      }
    }
    if (toRemove.length > 0) {
      void chrome.storage.local.set(toSet).catch(() => {});
      void chrome.storage.local.remove(toRemove).catch(() => {});
    }
  })
  .catch(() => {});

chrome.storage?.onChanged?.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  const nextLang = changes?.[PANEL_LANG_KEY]?.newValue;
  if (nextLang === "en" || nextLang === "id") {
    currentLang = nextLang;
  }
});

let ws = null;
let connectSeq = 0;
let reconnectTimer = null;
let reconnectAttempt = 0;
let connectionStatus = "disconnected"; // disconnected | connecting | authenticating | connected | auth_failed
let lastError = "";
let currentConfig = { ...DEFAULT_CONFIG };
let accounts = [];
let activeTask = null;
let activeEngine = "";
let extensionUpdate = null;
let pendingReloadTimer = null;
let updatedBannerTimer = null;
let activeAgentTabId = null;
let takeoverPaused = false;
let controlledTabIds = new Set();
let dnrSyncQueue = Promise.resolve();
const cancelledTaskIds = new Set();
const pendingNoteRpc = new Map();

function callNoteRpc(payload, timeoutMs = 12000) {
  if (connectionStatus !== "connected") {
    return Promise.reject(
      new Error(trBg( "Not connected to DL Akun Manager Desktop",  "Belum terhubung ke aplikasi desktop DL Akun Manager"))
    );
  }
  const requestId = `note_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingNoteRpc.delete(requestId);
      reject(new Error(trBg( "Notebook request timed out",  "Permintaan ke Notebook DL Akun Manager kehabisan waktu")));
    }, timeoutMs);
    pendingNoteRpc.set(requestId, { resolve, reject, timer });
    if (!sendWs({ ...payload, requestId })) {
      clearTimeout(timer);
      pendingNoteRpc.delete(requestId);
      reject(new Error(trBg( "WebSocket not connected",  "WebSocket belum terhubung")));
    }
  });
}

function resolveNoteRpc(msg) {
  const rid = msg?.requestId;
  if (!rid || !pendingNoteRpc.has(rid)) return false;
  const entry = pendingNoteRpc.get(rid);
  pendingNoteRpc.delete(rid);
  clearTimeout(entry.timer);
  entry.resolve(msg);
  return true;
}

function markTaskCancelled(taskId) {
  if (!taskId) return;
  cancelledTaskIds.add(taskId);
  while (cancelledTaskIds.size > 20) {
    const oldest = cancelledTaskIds.values().next().value;
    cancelledTaskIds.delete(oldest);
  }
}

chrome.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: true }).catch(() => {});

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function loadConfig() {
  try {
    const res = await chrome.storage.local.get(STORAGE_CONFIG_KEY);
    const saved = res?.[STORAGE_CONFIG_KEY];
    if (saved && typeof saved === "object") {
      currentConfig = {
        port: Number(saved.port) >= 1024 && Number(saved.port) <= 65535 ? Number(saved.port) : 17865,
        token: typeof saved.token === "string" ? saved.token.trim() : "",
      };
    }
  } catch {
    currentConfig = { ...DEFAULT_CONFIG };
  }
  return currentConfig;
}

async function saveConfig(next) {
  const port = Number(next?.port);
  currentConfig = {
    port: Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : 17865,
    token: typeof next?.token === "string" ? next.token.trim() : "",
  };
  await chrome.storage.local.set({ [STORAGE_CONFIG_KEY]: currentConfig });
  return currentConfig;
}

function broadcastToUi(payload) {
  chrome.runtime.sendMessage(payload).catch(() => {});
}

function getCurrentExtensionVersion() {
  return String(chrome.runtime.getManifest?.()?.version || "0.2.0").trim();
}

function compareSemver(a, b) {
  const pa = String(a || "")
    .trim()
    .split(".")
    .map((x) => Number.parseInt(x, 10) || 0);
  const pb = String(b || "")
    .trim()
    .split(".")
    .map((x) => Number.parseInt(x, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

function isTaskBusy() {
  return Boolean(
    activeTask &&
      (activeTask.status === "running" ||
        activeTask.status === "waiting_approval" ||
        activeTask.status === "waiting_user")
  );
}

async function performExtensionReload(targetVersion, currentVersion, manual = false) {
  if (pendingReloadTimer) {
    clearTimeout(pendingReloadTimer);
    pendingReloadTimer = null;
  }
  try {
    if (manual) {
      await chrome.storage.local.remove([AUTO_RELOAD_KEY, DISMISSED_UPDATE_KEY]);
    } else {
      await chrome.storage.local.remove(DISMISSED_UPDATE_KEY);
    }
    await chrome.storage.local.set({
      [AUTO_RELOAD_KEY]: {
        targetVersion,
        fromVersion: currentVersion,
        attemptedAt: Date.now(),
      },
    });
  } catch {}
  extensionUpdate = {
    status: "reloading",
    currentVersion,
    targetVersion,
  };
  broadcastState();
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  setTimeout(() => {
    try {
      if (ws) {
        const prev = ws;
        ws = null;
        prev.close();
      }
    } catch {}
    try {
      chrome.runtime.reload();
    } catch {}
  }, 380);
}

async function handleBundledExtensionVersion(bundledVersion) {
  const target = String(bundledVersion || "").trim();
  if (!target) return;
  const current = getCurrentExtensionVersion();
  let saved = {};
  try {
    saved = await chrome.storage.local.get([AUTO_RELOAD_KEY, DISMISSED_UPDATE_KEY]);
  } catch {}
  const autoReload = saved?.[AUTO_RELOAD_KEY];
  const dismissedVer = saved?.[DISMISSED_UPDATE_KEY];

  if (compareSemver(target, current) <= 0) {
    if (autoReload && autoReload.targetVersion === current) {
      try {
        await chrome.storage.local.remove([AUTO_RELOAD_KEY, DISMISSED_UPDATE_KEY]);
      } catch {}
      extensionUpdate = {
        status: "updated",
        currentVersion: current,
        targetVersion: current,
      };
      broadcastState();
      if (updatedBannerTimer) clearTimeout(updatedBannerTimer);
      updatedBannerTimer = setTimeout(() => {
        updatedBannerTimer = null;
        if (extensionUpdate?.status === "updated") {
          extensionUpdate = null;
          broadcastState();
        }
      }, 6000);
    } else if (extensionUpdate && extensionUpdate.status !== "updated") {
      extensionUpdate = null;
      broadcastState();
    }
    return;
  }

  if (autoReload && autoReload.targetVersion === target) {
    if (dismissedVer === target) {
      extensionUpdate = null;
    } else {
      extensionUpdate = {
        status: "manual_required",
        currentVersion: current,
        targetVersion: target,
      };
    }
    broadcastState();
    return;
  }

  if (!isTaskBusy()) {
    await performExtensionReload(target, current, false);
    return;
  }

  extensionUpdate = {
    status: "pending_idle",
    currentVersion: current,
    targetVersion: target,
  };
  broadcastState();
}

function maybeTriggerPendingReload() {
  if (extensionUpdate?.status !== "pending_idle" || isTaskBusy()) {
    return;
  }
  const target = extensionUpdate.targetVersion;
  const current = extensionUpdate.currentVersion || getCurrentExtensionVersion();
  if (pendingReloadTimer) clearTimeout(pendingReloadTimer);
  pendingReloadTimer = setTimeout(() => {
    pendingReloadTimer = null;
    if (extensionUpdate?.status === "pending_idle" && !isTaskBusy()) {
      void performExtensionReload(target, current, false);
    }
  }, 1500);
}

function broadcastState() {
  broadcastToUi({
    type: "bridge_state",
    connectionStatus,
    lastError,
    config: currentConfig,
    accounts,
    activeTask,
    activeEngine,
    extensionUpdate,
  });
}

function sendWs(msg) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  try {
    ws.send(JSON.stringify(msg));
    return true;
  } catch {
    return false;
  }
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  if (!currentConfig.token) {
    connectionStatus = "disconnected";
    broadcastState();
    return;
  }
  const waitMs = Math.min(30000, Math.round(3000 * Math.pow(1.6, Math.min(reconnectAttempt, 6))));
  reconnectAttempt += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void connectWs();
  }, waitMs);
}

async function probeBridgeHealth(port) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1200);
  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });
    return Boolean(res && res.ok);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function connectWs(force = false) {
  if (!force && ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    return;
  }
  const mySeq = ++connectSeq;
  await loadConfig();
  if (mySeq !== connectSeq) return;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (!currentConfig.token) {
    if (ws) {
      try {
        ws.close();
      } catch {}
      ws = null;
    }
    connectionStatus = "disconnected";
    lastError = "";
    broadcastState();
    return;
  }
  if (!force && ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    return;
  }
  if (ws) {
    try {
      ws.close();
    } catch {}
    ws = null;
  }

  const reachable = await probeBridgeHealth(currentConfig.port);
  if (mySeq !== connectSeq) return;
  if (!reachable) {
    connectionStatus = "disconnected";
    lastError = "";
    broadcastState();
    scheduleReconnect();
    return;
  }
  if (ws) {
    try {
      ws.close();
    } catch {}
    ws = null;
  }

  connectionStatus = "connecting";
  lastError = "";
  broadcastState();

  const url = `ws://127.0.0.1:${currentConfig.port}/ws`;
  let socket;
  try {
    socket = new WebSocket(url);
  } catch (err) {
    connectionStatus = "disconnected";
    lastError = String(err?.message || err);
    broadcastState();
    scheduleReconnect();
    return;
  }
  ws = socket;

  socket.addEventListener("open", () => {
    if (ws !== socket) return;
    connectionStatus = "authenticating";
    broadcastState();
    sendWs({
      type: "auth",
      token: currentConfig.token,
      extensionVersion: chrome.runtime.getManifest()?.version || "0.2.0",
    });
  });

  socket.addEventListener("message", (event) => {
    if (ws !== socket) return;
    let msg;
    try {
      msg = JSON.parse(String(event.data || ""));
    } catch {
      return;
    }
    void handleServerMessage(msg);
  });

  socket.addEventListener("close", (ev) => {
    if (ws !== socket) return;
    ws = null;
    if (connectionStatus !== "auth_failed") {
      connectionStatus = "disconnected";
    }
    for (const entry of pendingNoteRpc.values()) {
      clearTimeout(entry.timer);
      entry.reject(
        new Error(trBg( "Disconnected from DL Akun Manager Desktop",  "Koneksi ke aplikasi desktop DL Akun Manager terputus"))
      );
    }
    pendingNoteRpc.clear();
    if (
      activeTask &&
      (activeTask.status === "running" ||
        activeTask.status === "waiting_approval" ||
        activeTask.status === "waiting_user")
    ) {
      activeTask = {
        ...activeTask,
        status: "error",
        pendingApproval: null,
        pendingUserPrompt: null,
        error:
          ev?.reason ||
          trBg( "Disconnected from DL Akun Manager Desktop",  "Koneksi ke aplikasi desktop DL Akun Manager terputus"),
      };
    }
    void cleanupAutomationSession();
    broadcastState();
    if (connectionStatus !== "auth_failed") {
      scheduleReconnect();
    }
  });

  socket.addEventListener("error", () => {
    if (ws !== socket) return;
    if (connectionStatus === "connecting") {
      lastError = trBg( "Unable to connect to DL Akun Manager Desktop",  "Tidak dapat terhubung ke aplikasi desktop DL Akun Manager");
    }
  });
}

async function resolveTargetTab(preferredTabId) {
  if (typeof preferredTabId === "number") {
    try {
      const tab = await chrome.tabs.get(preferredTabId);
      if (tab && tab.id) return tab;
    } catch {}
  }
  if (typeof activeAgentTabId === "number") {
    try {
      const tab = await chrome.tabs.get(activeAgentTabId);
      if (tab && tab.id) return tab;
    } catch {}
  }
  const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tabs && tabs[0]) return tabs[0];
  const anyTabs = await chrome.tabs.query({ active: true });
  return anyTabs[0] || null;
}

function isScriptableUrl(url) {
  return typeof url === "string" && (url.startsWith("http://") || url.startsWith("https://"));
}

function syncManagedTabNetworkGuard() {
  if (!chrome.declarativeNetRequest?.updateSessionRules) return Promise.resolve();
  const tabIds = Array.from(controlledTabIds).filter((id) => Number.isInteger(id) && id > 0);
  dnrSyncQueue = dnrSyncQueue.then(async () => {
    const port = Number(currentConfig.port) || 17865;
    const addRules =
      tabIds.length === 0
        ? []
        : [
            {
              id: 101,
              priority: 1,
              action: { type: "block" },
              condition: {
                tabIds,
                regexFilter: "^https?://(localhost|127\\.0\\.0\\.1|0\\.0\\.0\\.0|\\[::1\\]):9222([/?#]|$)",
                resourceTypes: ["main_frame", "sub_frame"],
              },
            },
            {
              id: 102,
              priority: 1,
              action: { type: "block" },
              condition: {
                tabIds,
                regexFilter: `^https?://(localhost|127\\.0\\.0\\.1|0\\.0\\.0\\.0|\\[::1\\]):${port}([/?#]|$)`,
                resourceTypes: ["main_frame", "sub_frame"],
              },
            },
            {
              id: 103,
              priority: 1,
              action: { type: "block" },
              condition: {
                tabIds,
                regexFilter: "^https?://169\\.254\\.169\\.254([/?#]|$)",
                resourceTypes: ["main_frame", "sub_frame"],
              },
            },
          ];
    try {
      await chrome.declarativeNetRequest.updateSessionRules({
        removeRuleIds: DNR_RULE_IDS,
        addRules,
      });
    } catch {}
  });
  return dnrSyncQueue;
}

function trackControlledTab(tabId) {
  if (typeof tabId !== "number") return;
  controlledTabIds.add(tabId);
  void syncManagedTabNetworkGuard();
}

async function syncTabOverlay(tabId, stateOpts) {
  if (typeof tabId !== "number") return;
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab || !isScriptableUrl(tab.url || "")) return;
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["takeover_overlay.js"],
    });
    await chrome.scripting.executeScript({
      target: { tabId },
      func: (opts) => window.__dlAkunManagerOverlay?.show(opts),
      args: [{ ...stateOpts, lang: stateOpts?.lang || currentLang }],
    });
  } catch {}
}

async function hideTabOverlay(tabId) {
  if (typeof tabId !== "number") return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: () => window.__dlAkunManagerOverlay?.hide(),
    });
  } catch {}
}

async function cleanupAutomationSession() {
  const ids = Array.from(controlledTabIds);
  controlledTabIds.clear();
  activeAgentTabId = null;
  takeoverPaused = false;
  activeEngine = "";
  await Promise.allSettled([
    self.DiehaoCdpEngine ? self.DiehaoCdpEngine.detachAll() : Promise.resolve(),
    syncManagedTabNetworkGuard(),
    ...ids.map((id) => hideTabOverlay(id)),
  ]);
}

function currentOverlayLabel(actionDetail) {
  const acc = (accounts || []).find(
    (a) => activeTask && a.providerId === activeTask.providerId && a.uuid === activeTask.accountUuid
  );
  const who = acc ? acc.alias : "AI";
  const engineTag = activeEngine === "cdp" ? "CDP" : "DOM";
  return actionDetail
    ? trBg(`DL Akun Manager (${engineTag}) · ${who}：${actionDetail}`, `DL Akun Manager (${engineTag}) · ${who}: ${actionDetail}`, `DL Akun Manager (${engineTag}) · ${who}: ${actionDetail}`)
    : trBg( `DL Akun Manager (${engineTag}) · ${who} controlling page…`,  `DL Akun Manager (${engineTag}) · ${who} sedang mengendalikan halaman…`);
}

chrome.webNavigation?.onCommitted?.addListener((details) => {
  if (details.frameId !== 0) return;
  if (!activeTask || activeTask.mode !== "agent") return;
  const st = activeTask.status;
  if (st !== "running" && st !== "waiting_user" && st !== "waiting_approval") return;
  if (!controlledTabIds.has(details.tabId) || !isScriptableUrl(details.url || "")) return;
  void syncTabOverlay(details.tabId, {
    mode: takeoverPaused || st === "waiting_user" ? "takeover" : "running",
    label:
      takeoverPaused || st === "waiting_user"
        ? trBg( "AI Paused · Manual takeover active",  "AI dijeda · Pengambilalihan manual aktif, klik Lanjutkan setelah selesai")
        : currentOverlayLabel(trBg( "Navigating…",  "Memuat navigasi halaman…")),
  });
});

chrome.tabs?.onRemoved?.addListener((tabId) => {
  if (controlledTabIds.delete(tabId)) {
    void syncManagedTabNetworkGuard();
  }
  if (activeAgentTabId === tabId) {
    activeAgentTabId = null;
  }
});

async function collectDomSnapshot(tab, opts = {}) {
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ["content_bridge.js"],
  });

  const execRes = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: (options) => window.__dlAkunManagerBridge?.collectSnapshot(options),
    args: [{ maxTextChars: opts.maxTextChars || 6000, maxElements: opts.maxElements || 80 }],
  });

  const snapshot = execRes?.[0]?.result;
  if (!snapshot) {
    throw new Error(trBg( "Failed to extract page content",  "Gagal mengambil konten halaman saat ini"));
  }

  let screenshotBase64 = null;
  let screenshotMime = null;
  if (opts.includeScreenshot) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => window.__dlAkunManagerBridge?.setRedaction?.(true),
      });
      await delay(40);
      const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
        format: "jpeg",
        quality: 68,
      });
      if (typeof dataUrl === "string" && dataUrl.startsWith("data:")) {
        const comma = dataUrl.indexOf(",");
        if (comma > 0) {
          screenshotMime = "image/jpeg";
          screenshotBase64 = dataUrl.slice(comma + 1);
        }
      }
    } catch {
      // Ignore screenshot failure on restricted/occluded windows
    } finally {
      await chrome.scripting
        .executeScript({
          target: { tabId: tab.id },
          func: () => window.__dlAkunManagerBridge?.setRedaction?.(false),
        })
        .catch(() => {});
    }
  }

  return {
    engine: "dom",
    ...snapshot,
    screenshotBase64,
    screenshotMime,
  };
}

async function collectTabSnapshot(tabId, opts = {}) {
  const tab = await resolveTargetTab(tabId);
  if (!tab || !tab.id) {
    throw new Error(trBg( "No readable browser tab found",  "Tidak ada tab browser yang dapat dibaca"));
  }
  if (!isScriptableUrl(tab.url || "")) {
    throw new Error(
      trBg(
        `This page does not allow reading or automation (${tab.url || "restricted"})`, 
        `Halaman ini tidak mendukung pembacaan atau pengoperasian (${tab.url || "restricted"})`)
    );
  }

  const preferCdp = Boolean(opts.preferCdp) && !takeoverPaused;
  let snapshot = null;
  if (preferCdp && self.DiehaoCdpEngine) {
    try {
      snapshot = await self.DiehaoCdpEngine.collectSnapshotCdp(tab.id, opts);
    } catch {
      snapshot = null;
    }
  }
  if (!snapshot) {
    snapshot = await collectDomSnapshot(tab, opts);
  }

  if (opts.updateGlobalEngine !== false) {
    activeEngine = snapshot.engine || "dom";
  }
  if (preferCdp) {
    activeAgentTabId = tab.id;
    trackControlledTab(tab.id);
    void syncTabOverlay(tab.id, {
      mode: "running",
      label: currentOverlayLabel(),
    });
  }

  const allTabs = await chrome.tabs.query({ windowId: tab.windowId });
  const tabsSummary = allTabs.slice(0, 12).map((t) => ({
    id: t.id,
    title: t.title || "",
    url: t.url || "",
    active: Boolean(t.active),
  }));

  broadcastState();

  return {
    tabId: tab.id,
    ...snapshot,
    tabs: tabsSummary,
  };
}

async function waitForTabLoad(tabId, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const t = await chrome.tabs.get(tabId);
      if (t.status === "complete") return;
    } catch {
      return;
    }
    await delay(250);
  }
}

async function executeBrowserAction(tabId, action, opts = {}) {
  const kind = String(action?.type || "");
  const includeScreenshot = Boolean(opts.includeScreenshot);
  const preferCdp = opts.preferCdp !== false && !takeoverPaused;

  if (kind === "observe") {
    const snap = await collectTabSnapshot(tabId, { includeScreenshot, preferCdp });
    return { ok: true, detail: "observed", snapshot: snap };
  }

  if (kind === "wait") {
    const ms = Math.max(200, Math.min(8000, Number(action?.ms || 1500)));
    await delay(ms);
    const snap = await collectTabSnapshot(tabId, { includeScreenshot, preferCdp });
    return { ok: true, detail: `waited ${ms}ms`, snapshot: snap };
  }

  if (kind === "open_tab") {
    const targetUrl = String(action?.url || "").trim();
    if (!isScriptableUrl(targetUrl)) {
      return { ok: false, error: trBg( "Only http/https URLs are allowed",  "Hanya tautan http/https yang diizinkan") };
    }
    const cur = await resolveTargetTab(tabId);
    const created = await chrome.tabs.create({
      url: targetUrl,
      active: true,
      windowId: cur?.windowId,
    });
    if (created?.id) {
      activeAgentTabId = created.id;
      trackControlledTab(created.id);
      await waitForTabLoad(created.id, 9000);
      await delay(300);
      const snap = await collectTabSnapshot(created.id, { includeScreenshot, preferCdp });
      return { ok: true, detail: `opened tab ${created.id}`, snapshot: snap };
    }
    return { ok: false, error: trBg( "Failed to open new tab",  "Gagal membuka tab baru") };
  }

  if (kind === "switch_tab") {
    const targetId = Number(action?.tabId ?? action?.tab_id);
    if (!Number.isInteger(targetId)) {
      return { ok: false, error: trBg( "Invalid tab ID",  "ID tab tidak valid") };
    }
    const cur = await resolveTargetTab(tabId);
    const targetTab = await chrome.tabs.get(targetId).catch(() => null);
    if (!targetTab) {
      return { ok: false, error: trBg( "Target tab does not exist or was closed",  "Tab tujuan tidak ada atau sudah ditutup") };
    }
    if (
      cur &&
      targetTab.windowId !== cur.windowId &&
      !controlledTabIds.has(targetId)
    ) {
      return { ok: false, error: trBg( "Cannot switch to a tab in an unauthorized window",  "Tidak dapat beralih ke tab di jendela yang tidak diotorisasi") };
    }
    await chrome.tabs.update(targetId, { active: true });
    activeAgentTabId = targetId;
    await delay(250);
    const snap = await collectTabSnapshot(targetId, { includeScreenshot, preferCdp });
    return { ok: true, detail: `switched to tab ${targetId}`, snapshot: snap };
  }

  const tab = await resolveTargetTab(tabId);
  if (!tab || !tab.id) {
    return { ok: false, error: trBg( "No active browser tab found",  "Tab aktif tidak ditemukan") };
  }

  if (kind === "navigate") {
    const targetUrl = String(action?.url || "").trim();
    if (!isScriptableUrl(targetUrl)) {
      return { ok: false, error: trBg( "Only http/https URLs are allowed",  "Hanya navigasi ke halaman http/https yang diizinkan") };
    }
    trackControlledTab(tab.id);
    await chrome.tabs.update(tab.id, { url: targetUrl });
    await waitForTabLoad(tab.id, 9000);
    await delay(350);
    const snap = await collectTabSnapshot(tab.id, { includeScreenshot, preferCdp });
    return { ok: true, detail: `navigated to ${targetUrl}`, snapshot: snap };
  }

  if (kind === "go_back") {
    await chrome.tabs.goBack(tab.id).catch(() => {});
    await delay(600);
    const snap = await collectTabSnapshot(tab.id, { includeScreenshot, preferCdp });
    return { ok: true, detail: "went back", snapshot: snap };
  }

  if (!isScriptableUrl(tab.url || "")) {
    return { ok: false, error: trBg( "Actions are not supported on this page",  "Halaman ini tidak mendukung eksekusi aksi") };
  }

  void syncTabOverlay(tab.id, {
    mode: "running",
    label: currentOverlayLabel(`${kind} ${action?.elementId || action?.key || ""}`.trim()),
  });

  let actRes = null;
  const usesElementId = Boolean(action?.elementId || action?.element_id);
  const cdpActive =
    preferCdp &&
    self.DiehaoCdpEngine &&
    (activeEngine === "cdp" || self.DiehaoCdpEngine.isAttached(tab.id));
  if (cdpActive) {
    try {
      actRes = await self.DiehaoCdpEngine.performActionCdp(tab.id, action);
    } catch (err) {
      actRes = usesElementId ? { ok: false, error: String(err?.message || err) } : null;
    }
  }

  if (!actRes && !(cdpActive && usesElementId)) {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content_bridge.js"],
    });
    const resList = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (act) => window.__dlAkunManagerBridge?.performAction(act),
      args: [action],
    });
    actRes = resList?.[0]?.result || { ok: false, error: trBg( "Page script returned no result",  "Skrip halaman tidak mengembalikan hasil") };
  }
  if (!actRes) {
    actRes = { ok: false, error: trBg( "CDP action did not complete; retry or refresh snapshot",  "Aksi elemen CDP tidak selesai; coba lagi atau muat ulang snapshot halaman") };
  }

  await delay(kind === "click" || action?.pressEnter ? 650 : 250);

  let snap = null;
  try {
    snap = await collectTabSnapshot(tab.id, { includeScreenshot, preferCdp });
  } catch {
    await delay(800);
    try {
      snap = await collectTabSnapshot(tab.id, { includeScreenshot, preferCdp });
    } catch {}
  }

  return {
    ok: Boolean(actRes.ok),
    detail: actRes.detail || "",
    error: actRes.error || null,
    snapshot: snap,
  };
}

async function triggerUserTakeover() {
  if (!activeTask || activeTask.mode !== "agent") return;
  if (activeTask.status !== "running" && activeTask.status !== "waiting_approval") return;

  takeoverPaused = true;
  if (typeof activeAgentTabId === "number" && self.DiehaoCdpEngine) {
    await self.DiehaoCdpEngine.detach(activeAgentTabId);
  }
  activeTask = {
    ...activeTask,
    status: "waiting_user",
    pendingApproval: null,
    pendingUserPrompt: trBg(
      "Switched to manual takeover. Complete sign-in, CAPTCHA, or steps in the page, then click Continue.", 
      "Beralih ke pengambilalihan manual. Selesaikan login/verifikasi atau langkah di halaman, lalu klik 'Lanjutkan'."),
  };
  broadcastState();
  if (typeof activeAgentTabId === "number") {
    void syncTabOverlay(activeAgentTabId, {
      mode: "takeover",
      label: trBg(
        "AI Paused · Manual takeover active — click Hand Back when done", 
        "AI dijeda · Pengambilalihan manual aktif, klik 'Serahkan kembali ke AI' setelah selesai"),
    });
  }
  sendWs({
    type: "user_takeover",
    taskId: activeTask.taskId,
  });
}

async function resumeFromUserStep(note = "") {
  if (!activeTask) return;
  takeoverPaused = false;
  activeTask = {
    ...activeTask,
    status: "running",
    pendingUserPrompt: null,
  };
  broadcastState();
  if (typeof activeAgentTabId === "number") {
    void syncTabOverlay(activeAgentTabId, {
      mode: "running",
      label: currentOverlayLabel(trBg( "Resuming…",  "Melanjutkan eksekusi…")),
    });
  }
  sendWs({
    type: "resume_user_step",
    taskId: activeTask.taskId,
    note: note || "",
  });
}

async function cancelCurrentTask() {
  if (activeTask && activeTask.taskId) {
    const tid = activeTask.taskId;
    markTaskCancelled(tid);
    activeTask = {
      ...activeTask,
      status: "cancelled",
      pendingApproval: null,
      pendingUserPrompt: null,
    };
    sendWs({ type: "cancel_task", taskId: tid });
    broadcastState();
  }
  await cleanupAutomationSession();
  maybeTriggerPendingReload();
}

async function handleServerMessage(msg) {
  const type = msg?.type;
  if (type === "auth_ok") {
    reconnectAttempt = 0;
    connectionStatus = "connected";
    lastError = "";
    accounts = Array.isArray(msg.accounts) ? msg.accounts : [];
    broadcastState();
    if (msg.bundledExtensionVersion) {
      void handleBundledExtensionVersion(msg.bundledExtensionVersion);
    }
    return;
  }
  if (type === "auth_error") {
    connectionStatus = "auth_failed";
    lastError = msg.error || trBg( "Invalid pair token",  "Token pasangan tidak valid");
    broadcastState();
    return;
  }
  if (type === "accounts_list") {
    accounts = Array.isArray(msg.accounts) ? msg.accounts : [];
    broadcastState();
    return;
  }
  if (type === "pong") {
    return;
  }
  if (type === "note_saved" || type === "notes_list" || type === "note_action_updated") {
    resolveNoteRpc(msg);
    return;
  }

  if (type === "request_snapshot") {
    const requestId = msg.requestId;
    const reqTaskId = msg.taskId;
    if (
      (reqTaskId && cancelledTaskIds.has(reqTaskId)) ||
      (reqTaskId && (!activeTask || activeTask.taskId !== reqTaskId || activeTask.status === "cancelled"))
    ) {
      sendWs({
        type: "snapshot_result",
        requestId,
        ok: false,
        error: trBg( "Task cancelled",  "Tugas dibatalkan"),
      });
      return;
    }
    try {
      const preferCdp = Boolean(activeTask && activeTask.mode === "agent");
      const snap = await collectTabSnapshot(msg.tabId, {
        includeScreenshot: Boolean(msg.includeScreenshot),
        preferCdp,
      });
      if (reqTaskId && cancelledTaskIds.has(reqTaskId)) {
        await cleanupAutomationSession();
        sendWs({ type: "snapshot_result", requestId, ok: false, error: trBg( "Task cancelled",  "Tugas dibatalkan") });
        return;
      }
      sendWs({ type: "snapshot_result", requestId, ok: true, snapshot: snap });
    } catch (err) {
      sendWs({
        type: "snapshot_result",
        requestId,
        ok: false,
        error: String(err?.message || err),
      });
    }
    return;
  }

  if (type === "execute_action") {
    const requestId = msg.requestId;
    const reqTaskId = msg.taskId;
    if (
      (reqTaskId && cancelledTaskIds.has(reqTaskId)) ||
      !activeTask ||
      activeTask.mode !== "agent" ||
      activeTask.status === "cancelled" ||
      (reqTaskId && activeTask.taskId !== reqTaskId)
    ) {
      sendWs({
        type: "action_result",
        requestId,
        ok: false,
        error: trBg( "Task cancelled",  "Tugas dibatalkan"),
      });
      return;
    }
    try {
      const result = await executeBrowserAction(msg.tabId, msg.action, {
        includeScreenshot: Boolean(msg.includeScreenshot),
        preferCdp: true,
      });
      if (reqTaskId && cancelledTaskIds.has(reqTaskId)) {
        await cleanupAutomationSession();
        sendWs({ type: "action_result", requestId, ok: false, error: trBg( "Task cancelled",  "Tugas dibatalkan") });
        return;
      }
      sendWs({ type: "action_result", requestId, ...result });
    } catch (err) {
      sendWs({
        type: "action_result",
        requestId,
        ok: false,
        error: String(err?.message || err),
      });
    }
    return;
  }

  if (msg.taskId && cancelledTaskIds.has(msg.taskId)) {
    return;
  }

  if (type === "task_stream") {
    if (activeTask && activeTask.taskId === msg.taskId) {
      activeTask = { ...activeTask, streamText: msg.text || "" };
      broadcastToUi({ type: "task_event", event: msg, activeTask, activeEngine });
    }
    return;
  }

  if (type === "task_step") {
    if (activeTask && activeTask.taskId === msg.taskId) {
      const steps = Array.isArray(activeTask.steps) ? [...activeTask.steps] : [];
      steps.push(msg.step);
      activeTask = {
        ...activeTask,
        steps,
        pendingApproval: null,
        pendingUserPrompt: null,
      };
      broadcastToUi({ type: "task_event", event: msg, activeTask, activeEngine });
    }
    return;
  }

  if (type === "approval_request") {
    if (activeTask && activeTask.taskId === msg.taskId) {
      activeTask = {
        ...activeTask,
        status: "waiting_approval",
        pendingApproval: msg.approval,
      };
      if (typeof activeAgentTabId === "number") {
        void syncTabOverlay(activeAgentTabId, {
          mode: "takeover",
          label: trBg(
            `Approval needed: ${msg.approval?.actionLabel || ""}`, 
            `Aksi berisiko menunggu konfirmasi: ${msg.approval?.actionLabel || ""}`),
        });
      }
      broadcastToUi({ type: "task_event", event: msg, activeTask, activeEngine });
    }
    return;
  }

  if (type === "user_intervention_required") {
    if (activeTask && activeTask.taskId === msg.taskId) {
      takeoverPaused = true;
      if (typeof activeAgentTabId === "number" && self.DiehaoCdpEngine) {
        await self.DiehaoCdpEngine.detach(activeAgentTabId);
      }
      activeTask = {
        ...activeTask,
        status: "waiting_user",
        pendingUserPrompt:
          msg.message ||
          trBg(
            "Complete the step in the browser and click Continue.", 
            "Selesaikan langkah di browser lalu klik Lanjutkan."),
      };
      if (typeof activeAgentTabId === "number") {
        void syncTabOverlay(activeAgentTabId, {
          mode: "takeover",
          label: trBg(
            "AI Paused · Manual takeover active — click Hand Back when done", 
            "AI dijeda · Pengambilalihan manual aktif, klik 'Serahkan kembali ke AI' setelah selesai"),
        });
      }
      broadcastToUi({ type: "task_event", event: msg, activeTask, activeEngine });
    }
    return;
  }

  if (type === "task_done") {
    if (activeTask && activeTask.taskId === msg.taskId) {
      activeTask = {
        ...activeTask,
        status: "done",
        finalText: msg.text || activeTask.streamText || "",
        noteActions: Array.isArray(msg.noteActions) ? msg.noteActions : [],
        pendingApproval: null,
        pendingUserPrompt: null,
      };
      await cleanupAutomationSession();
      broadcastToUi({ type: "task_event", event: msg, activeTask, activeEngine });
      maybeTriggerPendingReload();
    }
    return;
  }

  if (type === "task_error") {
    if (activeTask && activeTask.taskId === msg.taskId) {
      activeTask = {
        ...activeTask,
        status: msg.cancelled ? "cancelled" : "error",
        error: msg.error || trBg( "Execution failed",  "Eksekusi gagal"),
        pendingApproval: null,
        pendingUserPrompt: null,
      };
      await cleanupAutomationSession();
      broadcastToUi({ type: "task_event", event: msg, activeTask, activeEngine });
      maybeTriggerPendingReload();
    }
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender?.id && sender.id !== chrome.runtime.id) {
    return false;
  }
  const kind = message?.type;
  const isOverlayAction =
    kind === "overlay_takeover" || kind === "overlay_resume" || kind === "overlay_stop";
  if (isOverlayAction) {
    const tabId = sender?.tab?.id;
    if (typeof tabId !== "number" || !controlledTabIds.has(tabId)) {
      sendResponse({ ok: false, error: "Forbidden" });
      return false;
    }
  } else if (sender?.tab) {
    sendResponse({ ok: false, error: "Forbidden" });
    return false;
  }
  if (kind === "get_state") {
    void loadConfig().then((cfg) => {
      sendResponse({
        connectionStatus,
        lastError,
        config: cfg,
        accounts,
        activeTask,
        activeEngine,
        extensionUpdate,
      });
    });
    return true;
  }

  if (kind === "trigger_extension_reload") {
    const target = extensionUpdate?.targetVersion || getCurrentExtensionVersion();
    const current = getCurrentExtensionVersion();
    void performExtensionReload(target, current, true);
    sendResponse({ ok: true });
    return false;
  }

  if (kind === "dismiss_extension_update") {
    const target = extensionUpdate?.targetVersion;
    extensionUpdate = null;
    if (target) {
      void chrome.storage.local.set({ [DISMISSED_UPDATE_KEY]: target }).catch(() => {});
    }
    broadcastState();
    sendResponse({ ok: true });
    return false;
  }

  if (kind === "save_config") {
    void saveConfig(message.config).then(async (cfg) => {
      reconnectAttempt = 0;
      connectionStatus = "disconnected";
      await connectWs(true);
      sendResponse({ ok: true, config: cfg, connectionStatus });
    });
    return true;
  }

  if (kind === "refresh_accounts") {
    if (connectionStatus === "connected") {
      sendWs({ type: "list_accounts" });
    } else {
      void connectWs(true);
    }
    sendResponse({ ok: true });
    return false;
  }

  if (kind === "start_task") {
    if (connectionStatus !== "connected") {
      sendResponse({
        ok: false,
        error: trBg( "Not connected to DL Akun Manager Desktop",  "Belum terhubung ke aplikasi desktop DL Akun Manager"),
      });
      return false;
    }
    if (
      activeTask &&
      (activeTask.status === "running" ||
        activeTask.status === "waiting_approval" ||
        activeTask.status === "waiting_user")
    ) {
      sendResponse({
        ok: false,
        error: trBg( "Another task is running; wait or stop it first",  "Ada tugas yang sedang berjalan; tunggu hingga selesai atau hentikan dulu"),
      });
      return false;
    }
    const taskId = `task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    void (async () => {
      await cleanupAutomationSession();
      const tab = await resolveTargetTab();
      let initialSnapshot = null;
      if (message.mode === "chat" && message.includePageContext) {
        try {
          initialSnapshot = await collectTabSnapshot(tab?.id, {
            includeScreenshot: Boolean(message.includeScreenshot),
            preferCdp: false,
          });
        } catch (err) {
          sendResponse({ ok: false, error: String(err?.message || err) });
          return;
        }
      }
      activeTask = {
        taskId,
        mode: message.mode,
        providerId: message.providerId,
        accountUuid: message.accountUuid,
        prompt: message.prompt,
        status: "running",
        streamText: "",
        finalText: "",
        steps: [],
        error: null,
        pendingApproval: null,
        pendingUserPrompt: null,
      };
      if (message.mode === "agent" && tab?.id) {
        activeAgentTabId = tab.id;
      }
      broadcastState();

      if (message.mode === "chat") {
        sendWs({
          type: "start_chat",
          taskId,
          providerId: message.providerId,
          accountUuid: message.accountUuid,
          prompt: message.prompt,
          history: Array.isArray(message.history) ? message.history : [],
          pageSnapshot: initialSnapshot,
        });
      } else {
        sendWs({
          type: "start_agent_task",
          taskId,
          providerId: message.providerId,
          accountUuid: message.accountUuid,
          goal: message.prompt,
          tabId: tab?.id || null,
          includeScreenshot: Boolean(message.includeScreenshot),
        });
      }
      sendResponse({ ok: true, taskId });
    })();
    return true;
  }

  if (kind === "cancel_task" || kind === "overlay_stop") {
    void cancelCurrentTask();
    sendResponse({ ok: true });
    return false;
  }

  if (kind === "user_takeover" || kind === "overlay_takeover") {
    void triggerUserTakeover();
    sendResponse({ ok: true });
    return false;
  }

  if (kind === "overlay_resume") {
    void resumeFromUserStep("");
    sendResponse({ ok: true });
    return false;
  }

  if (kind === "approval_decision") {
    if (activeTask && activeTask.taskId === message.taskId) {
      activeTask = {
        ...activeTask,
        status: message.approved ? "running" : activeTask.status,
        pendingApproval: null,
      };
      if (message.approved && typeof activeAgentTabId === "number") {
        void syncTabOverlay(activeAgentTabId, {
          mode: "running",
          label: currentOverlayLabel(trBg( "Approved, continuing…",  "Disetujui, melanjutkan eksekusi…")),
        });
      }
      broadcastState();
      sendWs({
        type: "approval_decision",
        taskId: message.taskId,
        approvalId: message.approvalId,
        approved: Boolean(message.approved),
      });
    }
    sendResponse({ ok: true });
    return false;
  }

  if (kind === "resume_user_step") {
    if (activeTask && activeTask.taskId === message.taskId) {
      void resumeFromUserStep(message.note || "");
    }
    sendResponse({ ok: true });
    return false;
  }

  if (kind === "list_notes") {
    void (async () => {
      try {
        const res = await callNoteRpc({ type: "list_notes" });
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        const tab = tabs[0] || (await resolveTargetTab());
        sendResponse({
          ok: true,
          notes: Array.isArray(res.notes) ? res.notes : [],
          currentTabTitle: tab?.title || "",
          currentTabUrl: tab?.url || "",
        });
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  if (kind === "clip_page_to_note") {
    void (async () => {
      try {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        const tab = tabs[0] || (await resolveTargetTab());
        const snap = await collectTabSnapshot(tab?.id, {
          maxTextChars: 12000,
          maxElements: 10,
          preferCdp: false,
          updateGlobalEngine: false,
        });
        const sel = String(snap.selection || "").trim();
        const scope = String(message.scope || "auto");
        const bodyText =
          scope === "selection"
            ? sel || String(snap.text || "").trim()
            : scope === "page"
            ? String(snap.text || "").trim()
            : sel || String(snap.text || "").trim();
        if (!bodyText) {
          sendResponse({
            ok: false,
            error: trBg( "Could not extract readable text from this page",  "Tidak dapat mengekstrak teks yang dapat dibaca dari halaman ini"),
          });
          return;
        }
        const customTitle = String(message.title || "").trim();
        const noteTitle = customTitle || snap.title || snap.url || trBg( "Web Clip",  "Klipping Web");
        const contentMd = `${bodyText}\n\n---\n${trBg( "Source",  "Sumber")}: [${snap.title || snap.url}](${snap.url})`;
        const isAppend = message.mode === "append" && Boolean(message.noteId);
        const res = await callNoteRpc({
          type: "save_note",
          noteId: isAppend ? message.noteId : null,
          title: noteTitle,
          content: contentMd,
          tags: [trBg( "Web Clip",  "Klipping Web")],
          append: isAppend,
          sourceLabel: trBg(
            `Browser · ${String(snap.title || "").slice(0, 28) || "Clip"}`, 
            `Browser · ${String(snap.title || "").slice(0, 28) || "Klipping"}`),
        });
        sendResponse(res);
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  if (kind === "save_reply_to_note") {
    void (async () => {
      try {
        const tab = await resolveTargetTab();
        const text = String(message.text || "").trim();
        if (!text) {
          sendResponse({ ok: false, error: trBg( "Reply is empty",  "Balasan kosong") });
          return;
        }
        const pageTitle = String(tab?.title || "").trim();
        const pageUrl = String(tab?.url || "").trim();
        const firstLine =
          text.split("\n").map((l) => l.trim()).find(Boolean) ||
          pageTitle ||
          trBg( "Page Q&A Note",  "Catatan Tanya Jawab Halaman");
        const title =
          firstLine.replace(/^[#*\-\s]+/, "").slice(0, 40) ||
          trBg( "Page Q&A Note",  "Catatan Tanya Jawab Halaman");
        const content = isScriptableUrl(pageUrl)
          ? `${text}\n\n---\n${trBg( "Source",  "Sumber")}: [${pageTitle || pageUrl}](${pageUrl})`
          : text;
        const res = await callNoteRpc({
          type: "save_note",
          noteId: null,
          title,
          content,
          tags: [trBg( "Web Q&A",  "Tanya Jawab Web")],
          append: false,
          sourceLabel: message.label || trBg( "Browser Companion",  "Pendamping Browser"),
        });
        sendResponse(res);
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  if (kind === "resolve_note_action" || kind === "undo_note_action") {
    void (async () => {
      try {
        const res = await callNoteRpc({
          type: kind,
          actionId: message.actionId,
          approve: Boolean(message.approve),
        });
        if (res?.ok && res?.action && activeTask && Array.isArray(activeTask.noteActions)) {
          activeTask = {
            ...activeTask,
            noteActions: activeTask.noteActions.map((a) =>
              a.id === res.action.id ? res.action : a
            ),
          };
        }
        sendResponse(res);
      } catch (err) {
        sendResponse({ ok: false, error: String(err?.message || err) });
      }
    })();
    return true;
  }

  return false;
});

async function ensureKeepaliveAlarm() {
  try {
    const existing = await chrome.alarms.get(KEEPALIVE_ALARM);
    if (!existing) {
      chrome.alarms.create(KEEPALIVE_ALARM, { periodInMinutes: 0.5 });
    }
  } catch {
    chrome.alarms.create(KEEPALIVE_ALARM, { periodInMinutes: 0.5 });
  }
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm?.name !== KEEPALIVE_ALARM) return;
  if (connectionStatus === "auth_failed") return;
  if (connectionStatus === "connected") {
    sendWs({ type: "ping" });
  } else {
    void connectWs();
  }
});

chrome.runtime.onInstalled.addListener(() => {
  void ensureKeepaliveAlarm();
  void connectWs();
});

chrome.runtime.onStartup.addListener(() => {
  void ensureKeepaliveAlarm();
  void connectWs();
});

void ensureKeepaliveAlarm();
void connectWs();
