/**
 * StudioFlow — application de bureau.
 *
 * Une fenêtre qui charge le serveur StudioFlow (homelab) choisi au premier
 * lancement. Les mises à jour viennent du même serveur : electron-updater lit
 * <serveur>/api/desktop/updates/latest*.yml (fichiers publiés depuis la page
 * « Application de bureau »). La page reçoit l'état des mises à jour via
 * window.studioflowDesktop (preload.cjs) et affiche « Nouvelle mise à jour ».
 */
const { app, BrowserWindow, Menu, ipcMain, net, shell } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("node:fs");
const path = require("node:path");

const CONFIG = () => path.join(app.getPath("userData"), "config.json");
const SETUP_URL = `file://${path.join(__dirname, "setup.html").replace(/\\/g, "/")}`;
const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;

let win = null;
let server = null;
let loadError = null;
let updateState = { status: "idle" };

/* ------------------------------------------------------------- settings */

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG(), "utf8"));
  } catch {
    return {};
  }
}

function writeConfig(config) {
  fs.mkdirSync(path.dirname(CONFIG()), { recursive: true });
  fs.writeFileSync(CONFIG(), JSON.stringify(config, null, 2));
}

/** "monserveur:3000" → "http://monserveur:3000" (origin only). */
function normalizeServer(input) {
  let text = String(input ?? "").trim();
  if (!text) throw new Error("Adresse vide");
  if (!/^https?:\/\//i.test(text)) text = `http://${text}`;
  const url = new URL(text);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Adresse http(s) attendue");
  return url.origin;
}

const sameServer = (url) => {
  try {
    return !!server && new URL(url).origin === server;
  } catch {
    return false;
  }
};

/* --------------------------------------------------------------- window */

function load() {
  if (!win) return;
  if (server) void win.loadURL(`${server}/`);
  else void win.loadURL(SETUP_URL);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    title: "StudioFlow",
    icon: path.join(__dirname, "build", "icon.png"),
    show: false,
    backgroundColor: "#ffffff",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webviewTag: false,
      spellcheck: true,
    },
  });
  win.once("ready-to-show", () => win.show());
  win.on("closed", () => (win = null));

  // Pages of the server stay in the app; any other link opens in the browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (sameServer(url)) return { action: "allow" };
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (sameServer(url) || url.startsWith(SETUP_URL)) return;
    event.preventDefault();
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
  });
  win.webContents.on("did-fail-load", (_e, code, description, url, isMainFrame) => {
    if (!isMainFrame || code === -3 /* aborted */ || !sameServer(url)) return;
    loadError = `Impossible de joindre ${server} (${description}).`;
    void win.loadURL(SETUP_URL);
  });
  load();
}

/* -------------------------------------------------------------- updates */

function setUpdateState(state) {
  updateState = state;
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send("sf:update", state);
}

autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = true;
// The homelab serves plain files: always download the whole installer.
autoUpdater.disableDifferentialDownload = true;
autoUpdater.on("checking-for-update", () => setUpdateState({ status: "checking" }));
autoUpdater.on("update-available", (info) => setUpdateState({ status: "available", version: info.version }));
autoUpdater.on("update-not-available", () => setUpdateState({ status: "none" }));
autoUpdater.on("download-progress", (p) => setUpdateState({ status: "downloading", version: updateState.version, percent: p.percent }));
autoUpdater.on("update-downloaded", (info) => setUpdateState({ status: "ready", version: info.version }));
autoUpdater.on("error", (err) => {
  const message = /404|ENOENT|Cannot find/i.test(String(err?.message))
    ? "Aucune version publiée sur le serveur pour cette plateforme."
    : `Mise à jour impossible : ${String(err?.message ?? err).split("\n")[0].slice(0, 200)}`;
  setUpdateState({ status: "error", message });
});

function configureUpdater() {
  if (!server) return;
  autoUpdater.setFeedURL({ provider: "generic", url: `${server}/api/desktop/updates/` });
}

async function checkForUpdates() {
  if (!server) return;
  if (!app.isPackaged) {
    setUpdateState({ status: "error", message: "Mises à jour désactivées en mode développement (npm start)." });
    return;
  }
  configureUpdater();
  try {
    await autoUpdater.checkForUpdates();
  } catch {
    // Reported through the "error" event.
  }
}

/* ------------------------------------------------------------------ IPC */

const fromServer = (event) => sameServer(event.senderFrame?.url ?? "");
const fromSetup = (event) => (event.senderFrame?.url ?? "").startsWith(SETUP_URL);

ipcMain.on("sf:info", (event) => {
  event.returnValue = { version: app.getVersion(), platform: process.platform };
});
ipcMain.handle("sf:update:state", (event) => (fromServer(event) ? updateState : null));
ipcMain.handle("sf:update:check", (event) => (fromServer(event) ? checkForUpdates() : undefined));
ipcMain.handle("sf:update:download", async (event) => {
  if (!fromServer(event) || updateState.status !== "available") return;
  setUpdateState({ status: "downloading", version: updateState.version, percent: 0 });
  try {
    await autoUpdater.downloadUpdate();
  } catch {
    // Reported through the "error" event.
  }
});
ipcMain.handle("sf:update:install", (event) => {
  if (fromServer(event) && updateState.status === "ready") setImmediate(() => autoUpdater.quitAndInstall());
});
ipcMain.handle("sf:server:change", (event) => {
  if (!fromServer(event)) return;
  loadError = null;
  void win?.loadURL(SETUP_URL);
});

ipcMain.handle("sf:setup:get", (event) => (fromSetup(event) ? { server, error: loadError, version: app.getVersion() } : null));
ipcMain.handle("sf:setup:save", async (event, input) => {
  if (!fromSetup(event)) return { error: "Refusé" };
  let origin;
  try {
    origin = normalizeServer(input);
  } catch (e) {
    return { error: `Adresse invalide : ${e.message}` };
  }
  try {
    const res = await net.fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(8000) });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(`réponse ${res.status}`);
  } catch (e) {
    return { error: `Pas de serveur StudioFlow à cette adresse (${String(e.message ?? e).slice(0, 120)}).` };
  }
  server = origin;
  loadError = null;
  writeConfig({ ...readConfig(), server });
  load();
  setTimeout(() => void checkForUpdates(), 3000);
  return { ok: true };
});

/* ----------------------------------------------------------------- menu */

function buildMenu() {
  const isMac = process.platform === "darwin";
  const template = [
    ...(isMac ? [{ role: "appMenu" }] : []),
    {
      label: "Fichier",
      submenu: [
        { label: "Rechercher des mises à jour", click: () => void checkForUpdates() },
        { label: "Changer de serveur…", click: () => { loadError = null; void win?.loadURL(SETUP_URL); } },
        { type: "separator" },
        isMac ? { role: "close", label: "Fermer" } : { role: "quit", label: "Quitter" },
      ],
    },
    {
      label: "Édition",
      submenu: [
        { role: "undo", label: "Annuler" }, { role: "redo", label: "Rétablir" }, { type: "separator" },
        { role: "cut", label: "Couper" }, { role: "copy", label: "Copier" }, { role: "paste", label: "Coller" },
        { role: "selectAll", label: "Tout sélectionner" },
      ],
    },
    {
      label: "Affichage",
      submenu: [
        { role: "reload", label: "Recharger" }, { role: "toggleDevTools", label: "Outils de développement" }, { type: "separator" },
        { role: "resetZoom", label: "Taille réelle" }, { role: "zoomIn", label: "Zoom avant" }, { role: "zoomOut", label: "Zoom arrière" },
        { type: "separator" }, { role: "togglefullscreen", label: "Plein écran" },
      ],
    },
    { role: "windowMenu", label: "Fenêtre" },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/* ------------------------------------------------------------ lifecycle */

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(() => {
    try {
      server = readConfig().server ? normalizeServer(readConfig().server) : null;
    } catch {
      server = null;
    }
    buildMenu();
    createWindow();
    setTimeout(() => void checkForUpdates(), 5000);
    setInterval(() => void checkForUpdates(), CHECK_EVERY_MS);
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}
