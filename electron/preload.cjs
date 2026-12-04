const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("ppsd", {
  connectTenant: () => ipcRenderer.invoke("tenant:connect"),
  connectEnvironment: (environmentUrl) => ipcRenderer.invoke("environment:connect", { environmentUrl }),
  listSolutions: (environmentUrl) => ipcRenderer.invoke("solutions:list", { environmentUrl }),
  chooseFolder: () => ipcRenderer.invoke("folder:choose"),
  downloadSolutions: (request) => ipcRenderer.invoke("solutions:download", request),
  showCompletionDialog: (summary) => ipcRenderer.invoke("dialog:complete", summary),
  onDownloadProgress: (handler) => {
    const callback = (_event, payload) => handler(payload);
    ipcRenderer.on("download:progress", callback);
    return () => ipcRenderer.removeListener("download:progress", callback);
  },
  onStatus: (handler) => {
    const callback = (_event, payload) => handler(payload);
    ipcRenderer.on("status:update", callback);
    return () => ipcRenderer.removeListener("status:update", callback);
  }
});
