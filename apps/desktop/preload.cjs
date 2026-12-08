/**
 * Bridge between the StudioFlow page and the desktop app. Only the main frame
 * gets it (the sandboxed preview iframe does not); the main process also
 * checks that each call comes from the configured server.
 */
const { contextBridge, ipcRenderer } = require("electron");

if (location.protocol === "file:") {
  contextBridge.exposeInMainWorld("studioflowSetup", {
    get: () => ipcRenderer.invoke("sf:setup:get"),
    save: (url) => ipcRenderer.invoke("sf:setup:save", String(url)),
  });
} else {
  const info = ipcRenderer.sendSync("sf:info");
  contextBridge.exposeInMainWorld("studioflowDesktop", {
    version: info.version,
    platform: info.platform,
    getUpdateState: () => ipcRenderer.invoke("sf:update:state"),
    onUpdate: (cb) => {
      const listener = (_event, state) => cb(state);
      ipcRenderer.on("sf:update", listener);
      return () => ipcRenderer.removeListener("sf:update", listener);
    },
    check: () => ipcRenderer.invoke("sf:update:check"),
    download: () => ipcRenderer.invoke("sf:update:download"),
    install: () => ipcRenderer.invoke("sf:update:install"),
    changeServer: () => ipcRenderer.invoke("sf:server:change"),
  });
}
