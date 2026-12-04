const path = require("node:path");
const fs = require("node:fs/promises");
const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const { PublicClientApplication } = require("@azure/msal-node");
const JSZip = require("jszip");
const { XMLParser } = require("fast-xml-parser");

const AAD_CLIENT_ID = process.env.PPSD_CLIENT_ID || "04b07795-8ddb-461a-bbee-02f9e1bf7b46";
const DEFAULT_TENANT = "organizations";
const AUTH_TIMEOUT_MS = 5 * 60 * 1000;
const FETCH_TIMEOUT_MS = 30 * 1000;
const EXPORT_TIMEOUT_MS = 2 * 60 * 1000;
const APP_ICON_PATH = path.join(__dirname, "app-icon.png");

let mainWindow;
let authWindow;
let selectedAccount;
const msalClients = new Map();

function isDev() {
  return Boolean(process.env.VITE_DEV_SERVER_URL);
}

function sendStatus(message, kind = "info") {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("status:update", { kind, message, at: new Date().toISOString() });
  }
}

function getErrorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

async function withTimeout(promise, timeoutMs, timeoutMessage) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function fetchWithTimeout(url, init = {}, timeoutMs = FETCH_TIMEOUT_MS, timeoutMessage = "Request timed out.") {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal
    });
  } catch (error) {
    if (error && error.name === "AbortError") {
      throw new Error(timeoutMessage);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function getEnvironmentScope(environmentUrl) {
  try {
    return `${new URL(environmentUrl).origin}/user_impersonation`;
  } catch {
    throw new Error("The selected environment URL is invalid.");
  }
}

function getExportModes(exportMode) {
  if (exportMode === "managed") {
    return [true];
  }
  if (exportMode === "both") {
    return [false, true];
  }
  return [false];
}

function sanitizeFileName(value) {
  return String(value || "")
    .replace(/[<>:"/\\|?*]+/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

function toDisplayFlavor(managed) {
  return managed ? "Managed" : "Unmanaged";
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 1024,
    minHeight: 720,
    icon: APP_ICON_PATH,
    backgroundColor: "#0e1116",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  });

  mainWindow.once("ready-to-show", () => {
    if (!mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url).catch(() => {
      sendStatus(`Unable to open external link: ${url}`, "warning");
    });
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    const internalUrl = process.env.VITE_DEV_SERVER_URL;
    const isFile = url.startsWith("file://");
    const isInternalDev = internalUrl ? url.startsWith(internalUrl) : false;
    if (!isFile && !isInternalDev) {
      event.preventDefault();
      shell.openExternal(url).catch(() => {
        sendStatus(`Unable to open external link: ${url}`, "warning");
      });
    }
  });

  mainWindow.webContents.on("did-fail-load", (_event, code, desc) => {
    const safeHtml = `<html><body style=\"font-family:Segoe UI;padding:20px;background:#171a21;color:#f2f4f8\"><h1>PP-SD failed to load</h1><p>Code: ${code}</p><p>${String(desc)}</p></body></html>`;
    const errorPage = `data:text/html;charset=utf-8,${encodeURIComponent(safeHtml)}`;
    mainWindow.loadURL(errorPage).catch(() => {
      sendStatus("Renderer load failed and fallback page could not be shown.", "error");
    });
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl).catch((error) => {
      sendStatus(`Failed to connect to Vite dev server: ${error.message}`, "error");
    });
  } else {
    mainWindow.loadFile(path.join(app.getAppPath(), "dist", "index.html")).catch((error) => {
      sendStatus(`Failed to load production renderer: ${error.message}`, "error");
    });
  }
}

function createMsalClient(tenantId) {
  const tenant = tenantId && tenantId.trim() ? tenantId.trim() : DEFAULT_TENANT;
  if (!msalClients.has(tenant)) {
    msalClients.set(
      tenant,
      new PublicClientApplication({
        auth: {
          clientId: AAD_CLIENT_ID,
          authority: `https://login.microsoftonline.com/${tenant}`
        }
      })
    );
  }

  return msalClients.get(tenant);
}

function closeAuthWindow() {
  if (authWindow && !authWindow.isDestroyed()) {
    authWindow.close();
  }
  authWindow = null;
}

function openMicrosoftLoginWindow(url) {
  return new Promise((resolve, reject) => {
    closeAuthWindow();

    authWindow = new BrowserWindow({
      width: 520,
      height: 760,
      minWidth: 480,
      minHeight: 640,
      icon: APP_ICON_PATH,
      parent: mainWindow,
      modal: true,
      show: false,
      autoHideMenuBar: true,
      webPreferences: {
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false
      }
    });

    let settled = false;
    const done = (error) => {
      if (settled) {
        return;
      }
      settled = true;
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    };

    authWindow.once("ready-to-show", () => {
      if (authWindow && !authWindow.isDestroyed()) {
        authWindow.show();
      }
    });

    authWindow.on("closed", () => {
      authWindow = null;
      if (!settled) {
        done(new Error("Microsoft sign-in was cancelled."));
      }
    });

    authWindow.webContents.setWindowOpenHandler(({ url: nextUrl }) => {
      if (authWindow && !authWindow.isDestroyed()) {
        authWindow.loadURL(nextUrl).catch(() => {
          // Ignore transient navigation failures and let MSAL timeout handling surface final errors.
        });
      }
      return { action: "deny" };
    });

    authWindow.loadURL(url).then(() => done()).catch((error) => {
      done(new Error(`Unable to open Microsoft login window: ${getErrorMessage(error)}`));
    });
  });
}

async function acquireToken(scopes, tenantId) {
  const pca = createMsalClient(tenantId);

  if (selectedAccount) {
    try {
      const silent = await pca.acquireTokenSilent({
        account: selectedAccount,
        scopes
      });
      if (silent && silent.accessToken) {
        return silent.accessToken;
      }
    } catch {
      sendStatus("Silent token acquisition failed, opening Microsoft sign-in window.", "warning");
    }
  }

  const response = await withTimeout(
    pca.acquireTokenInteractive({
      scopes,
      openBrowser: openMicrosoftLoginWindow,
      prompt: "select_account"
    }),
    AUTH_TIMEOUT_MS,
    "Microsoft sign-in timed out after 5 minutes. Restart sign-in and complete the login prompt."
  ).finally(() => {
    closeAuthWindow();
  });

  if (!response || !response.accessToken) {
    throw new Error("Authentication did not return an access token.");
  }

  if (response.account) {
    selectedAccount = response.account;
  }

  return response.accessToken;
}

function mapEnvironments(payload) {
  const rows = Array.isArray(payload?.value) ? payload.value : [];
  return rows
    .map((env) => {
      const props = env.properties || {};
      const linked = props.linkedEnvironmentMetadata || props.internal?.properties?.linkedEnvironmentMetadata || {};
      const environmentUrl = linked.instanceUrl || linked.instanceApiUrl || props.environmentUrl || props.webApiUrl;
      return {
        id: env.id || env.name || props.environmentId || environmentUrl,
        displayName: props.displayName || env.name || "Unnamed environment",
        environmentUrl
      };
    })
    .filter((entry) => entry.environmentUrl);
}

async function dataverseRequest(environmentUrl, accessToken, resourcePath, init = {}) {
  const url = `${environmentUrl.replace(/\/$/, "")}${resourcePath}`;
  const response = await fetchWithTimeout(
    url,
    {
      ...init,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
        "OData-MaxVersion": "4.0",
        "OData-Version": "4.0",
        ...(init.headers || {})
      }
    },
    init.timeoutMs || FETCH_TIMEOUT_MS,
    init.timeoutMessage || `Request to ${resourcePath} timed out. Check the Dataverse environment connection and try again.`
  );

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`${resourcePath} failed (${response.status}): ${text}`);
  }

  return response;
}

async function exportSolutionZip(environmentUrl, accessToken, solutionName, managed) {
  const response = await dataverseRequest(environmentUrl, accessToken, "/api/data/v9.2/ExportSolution", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      SolutionName: solutionName,
      Managed: managed
    }),
    timeoutMs: EXPORT_TIMEOUT_MS,
    timeoutMessage: `Export for ${solutionName} (${managed ? "managed" : "unmanaged"}) timed out after 2 minutes.`
  });

  const body = await response.json();
  if (!body.ExportSolutionFile) {
    throw new Error(`ExportSolution for ${solutionName} did not return zip content.`);
  }

  return Buffer.from(body.ExportSolutionFile, "base64");
}

async function parseSolutionMetadata(zipBuffer) {
  const zip = await JSZip.loadAsync(zipBuffer, { checkCRC32: true });
  const solutionXml = zip.file("solution.xml");
  if (!solutionXml) {
    return { version: "unknown", publisher: "unknown" };
  }

  const xml = await solutionXml.async("text");
  const parser = new XMLParser({
    ignoreAttributes: false,
    processEntities: false,
    trimValues: true,
    parseTagValue: true
  });
  const json = parser.parse(xml);
  const root = json?.ImportExportXml?.SolutionManifest || {};

  return {
    version: String(root.Version || "unknown"),
    publisher: String(root.Publisher?.UniqueName || "unknown")
  };
}

ipcMain.handle("tenant:connect", async (_event, payload) => {
  try {
    const tenantId = payload?.tenantId;
    const scope = ["https://service.powerapps.com/user_impersonation"];
    sendStatus("Starting Microsoft sign-in.", "info");
    const accessToken = await acquireToken(scope, tenantId);

    const response = await fetchWithTimeout(
      "https://api.bap.microsoft.com/providers/Microsoft.BusinessAppPlatform/scopes/admin/environments?api-version=2020-10-01",
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json"
        }
      },
      FETCH_TIMEOUT_MS,
      "Environment discovery timed out after 30 seconds. Check your Microsoft connection and try again."
    );

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Failed to list environments (${response.status}): ${text}`);
    }

    const json = await response.json();
    const environments = mapEnvironments(json);
    const tenant = {
      tenantId: selectedAccount?.tenantId || tenantId || DEFAULT_TENANT,
      tenantLabel: selectedAccount?.tenantId || tenantId || DEFAULT_TENANT,
      accountLabel: selectedAccount?.username || selectedAccount?.name || "Microsoft account"
    };
    sendStatus(`Signed in. Loaded ${environments.length} environment(s).`, "info");
    return { environments, tenant };
  } catch (error) {
    sendStatus(`Tenant sign-in failed: ${getErrorMessage(error)}`, "error");
    throw error;
  }
});

ipcMain.handle("environment:connect", async (_event, payload) => {
  try {
    const environmentUrl = String(payload?.environmentUrl || "").replace(/\/$/, "");
    if (!environmentUrl) {
      throw new Error("Select an environment before connecting.");
    }

    const scope = [getEnvironmentScope(environmentUrl)];
    const token = await acquireToken(scope);

    await dataverseRequest(environmentUrl, token, "/api/data/v9.2/WhoAmI", {
      timeoutMs: FETCH_TIMEOUT_MS,
      timeoutMessage: "Environment connection timed out after 30 seconds. Check the selected environment and try again."
    });
    sendStatus(`Connected to ${environmentUrl}.`, "info");
    return { connected: true };
  } catch (error) {
    sendStatus(`Environment connection failed: ${getErrorMessage(error)}`, "error");
    throw error;
  }
});

ipcMain.handle("solutions:list", async (_event, payload) => {
  try {
    const environmentUrl = String(payload?.environmentUrl || "").replace(/\/$/, "");
    const scope = [getEnvironmentScope(environmentUrl)];
    const token = await acquireToken(scope);

    let query = "/api/data/v9.2/solutions?$select=solutionid,uniquename,friendlyname,version&$expand=publisherid($select=publisherid,friendlyname,uniquename)&$orderby=uniquename asc";
    const items = [];
    while (query) {
      const response = await dataverseRequest(environmentUrl, token, query, {
        timeoutMs: FETCH_TIMEOUT_MS,
        timeoutMessage: "Solution discovery timed out after 30 seconds. Try reconnecting to the environment."
      });
      const json = await response.json();
      items.push(...(json.value || []));
      const nextLink = json["@odata.nextLink"];
      if (nextLink) {
        const nextUrl = new URL(nextLink, environmentUrl);
        if (nextUrl.origin !== new URL(environmentUrl).origin) {
          throw new Error("Solution discovery returned a pagination link outside the selected environment.");
        }
        query = `${nextUrl.pathname}${nextUrl.search}`;
      } else {
        query = "";
      }
    }

    const solutions = items.map((item) => ({
      id: item.solutionid,
      uniqueName: item.uniquename,
      displayName: item.friendlyname || item.uniquename,
      version: item.version || "n/a",
      publisherId: item.publisherid?.publisherid || "",
      publisherName: item.publisherid?.friendlyname || item.publisherid?.uniquename || "Unknown publisher",
      publisherUniqueName: item.publisherid?.uniquename || ""
    }));

    sendStatus(`Loaded ${solutions.length} solution(s).`, "info");
    return { solutions };
  } catch (error) {
    sendStatus(`Solution discovery failed: ${getErrorMessage(error)}`, "error");
    throw error;
  }
});

ipcMain.handle("folder:choose", async () => {
  const chosen = await dialog.showOpenDialog(mainWindow, {
    title: "Select Download Folder",
    properties: ["openDirectory", "createDirectory"]
  });

  if (chosen.canceled || !chosen.filePaths.length) {
    return { folderPath: null };
  }

  return { folderPath: chosen.filePaths[0] };
});

ipcMain.handle("solutions:download", async (_event, payload) => {
  const environmentUrl = String(payload?.environmentUrl || "").replace(/\/$/, "");
  const folderPath = String(payload?.folderPath || "");
  const exportMode = String(payload?.exportMode || "unmanaged");
  const selectedSolutions = Array.isArray(payload?.selectedSolutions)
    ? payload.selectedSolutions.map((item) => {
        if (typeof item === "string") {
          return { uniqueName: item, displayName: item, version: "n/a" };
        }
        return {
          uniqueName: String(item?.uniqueName || ""),
          displayName: String(item?.displayName || item?.uniqueName || "Unnamed Solution"),
          version: String(item?.version || "n/a")
        };
      })
    : [];

  if (!environmentUrl) {
    throw new Error("Environment URL is required for download.");
  }
  if (!folderPath) {
    throw new Error("Download folder is required.");
  }
  if (!selectedSolutions.length) {
    throw new Error("Select at least one solution to download.");
  }

  await fs.mkdir(folderPath, { recursive: true });

  const scope = [getEnvironmentScope(environmentUrl)];
  const token = await acquireToken(scope);
  const exportModes = getExportModes(exportMode);
  const total = selectedSolutions.length * exportModes.length;

  const results = [];
  let processedCount = 0;
  for (let solutionIndex = 0; solutionIndex < selectedSolutions.length; solutionIndex += 1) {
    const solution = selectedSolutions[solutionIndex];
    const solutionName = String(solution.uniqueName);
    const displayName = sanitizeFileName(solution.displayName || solutionName);
    const versionLabel = sanitizeFileName(solution.version || "n/a");

    for (const managed of exportModes) {
      const flavor = managed ? "managed" : "unmanaged";
      const flavorLabel = toDisplayFlavor(managed);
      const percent = Math.round((processedCount / total) * 100);

      mainWindow.webContents.send("download:progress", {
        solutionName,
        displayName,
        flavorLabel,
        phase: "starting",
        percent,
        message: `Starting ${flavor} export for ${displayName}`
      });

      try {
        const zipBuffer = await exportSolutionZip(environmentUrl, token, solutionName, managed);
        mainWindow.webContents.send("download:progress", {
          solutionName,
          displayName,
          flavorLabel,
          phase: "saving",
          percent,
          message: `Validating and saving ${displayName} (${flavor})`
        });
        const metadata = await parseSolutionMetadata(zipBuffer);

        const datePrefix = new Date().toISOString().slice(0, 10);
        const flavorFolder = path.join(folderPath, flavorLabel);
        await fs.mkdir(flavorFolder, { recursive: true });
        const fileName = `${datePrefix} - ${displayName} - ${versionLabel} - ${flavorLabel}.zip`;
        const filePath = path.join(flavorFolder, fileName);
        await fs.writeFile(filePath, zipBuffer);

        processedCount += 1;
        const donePercent = Math.round((processedCount / total) * 100);
        const payloadUpdate = {
          solutionName,
          displayName,
          flavorLabel,
          phase: "completed",
          percent: donePercent,
          filePath,
          metadata,
          message: `Downloaded ${displayName} (${flavor})`
        };

        mainWindow.webContents.send("download:progress", payloadUpdate);
        results.push(payloadUpdate);
      } catch (error) {
        processedCount += 1;
        const err = getErrorMessage(error);
        const payloadUpdate = {
          solutionName,
          displayName,
          flavorLabel,
          phase: "error",
          percent: Math.round((processedCount / total) * 100),
          error: err,
          message: `Failed to download ${displayName} (${flavor})`
        };
        mainWindow.webContents.send("download:progress", payloadUpdate);
        results.push(payloadUpdate);
      }
    }
  }

  return { results };
});

ipcMain.handle("dialog:complete", async (_event, payload) => {
  const total = Number(payload?.total || 0);
  const failed = Number(payload?.failed || 0);
  const folderPath = String(payload?.folderPath || "");
  const success = Math.max(total - failed, 0);

  await dialog.showMessageBox(mainWindow, {
    type: failed ? "warning" : "info",
    title: "PP-SD Download Complete",
    message: failed
      ? "Download finished with some errors."
      : "Download finished successfully.",
    detail: `Successful: ${success}\nFailed: ${failed}\nOutput folder: ${folderPath}`,
    buttons: ["OK"]
  });
});

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  closeAuthWindow();
  if (process.platform !== "darwin") {
    app.quit();
  }
});
