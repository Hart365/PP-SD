import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactElement } from "react";
import { ConnectToTenant } from "./components/ConnectToTenant";
import { ListEnvironments } from "./components/ListEnvironments";
import { ListSolutions } from "./components/ListSolutions";
import { DownloadLocationFolder } from "./components/DownloadLocationFolder";
import { DownloadSolutions } from "./components/DownloadSolutions";
import { ProgressIndicator } from "./components/ProgressIndicator";
import { ThemeToggle } from "./components/ThemeToggle";
import appIcon from "./assets/app-icon.png";
import type {
  DownloadProgress,
  EnvironmentInfo,
  ExportMode,
  SolutionInfo,
  StatusUpdate,
  TenantSessionInfo
} from "./types/ipc";

type AppState =
  | "idle"
  | "authenticating"
  | "tenantConnected"
  | "connectingEnvironment"
  | "connected"
  | "downloading"
  | "completed"
  | "error";

type ActiveAction = "tenant" | "environment" | "folder" | "download" | null;

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export default function App(): ReactElement {
  const [appState, setAppState] = useState<AppState>("idle");
  const [activeAction, setActiveAction] = useState<ActiveAction>(null);
  const [tenantInfo, setTenantInfo] = useState<TenantSessionInfo>({
    tenantId: "organizations",
    tenantLabel: "",
    accountLabel: ""
  });
  const [environments, setEnvironments] = useState<EnvironmentInfo[]>([]);
  const [selectedEnvironmentUrl, setSelectedEnvironmentUrl] = useState("");
  const [isEnvironmentConnected, setIsEnvironmentConnected] = useState(false);
  const [solutions, setSolutions] = useState<SolutionInfo[]>([]);
  const [selectedSolutions, setSelectedSolutions] = useState<Set<string>>(new Set());
  const [folderPath, setFolderPath] = useState("");
  const [exportMode, setExportMode] = useState<ExportMode>("unmanaged");
  const [progressEntries, setProgressEntries] = useState<DownloadProgress[]>([]);
  const [downloadTotal, setDownloadTotal] = useState(0);
  const [statusLog, setStatusLog] = useState<StatusUpdate[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [ariaMessage, setAriaMessage] = useState("Ready.");
  const progressPanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stopProgress = window.ppsd.onDownloadProgress((payload) => {
      setProgressEntries((previous) => [...previous, payload]);
      setAriaMessage(payload.message);
    });

    const stopStatus = window.ppsd.onStatus((status) => {
      setStatusLog((previous) => [...previous.slice(-49), status]);
      setAriaMessage(status.message);
    });

    return () => {
      stopProgress();
      stopStatus();
    };
  }, []);

  const selectedCount = selectedSolutions.size;
  const hasTenantConnection = Boolean(tenantInfo.accountLabel);
  const hasEnvironmentConnection = Boolean(selectedEnvironmentUrl && isEnvironmentConnected);
  const canDownload = Boolean(hasEnvironmentConnection && folderPath && selectedCount > 0);
  const busy = activeAction !== null;
  const isSigningIn = activeAction === "tenant";
  const isConnectingEnvironment = activeAction === "environment";
  const isDownloading = activeAction === "download";

  useEffect(() => {
    if (isDownloading) {
      progressPanelRef.current?.scrollIntoView({ block: "start" });
    }
  }, [isDownloading]);

  const selectedEnvironment = useMemo(
    () => environments.find((item) => item.environmentUrl === selectedEnvironmentUrl),
    [environments, selectedEnvironmentUrl]
  );

  async function handleTenantConnect(): Promise<void> {
    try {
      setActiveAction("tenant");
      setAppState("authenticating");
      setErrorMessage("");
      const response = await window.ppsd.connectTenant();
      setTenantInfo(response.tenant);
      setEnvironments(response.environments);
      setSelectedEnvironmentUrl("");
      setIsEnvironmentConnected(false);
      setSolutions([]);
      setSelectedSolutions(new Set());
      setFolderPath("");
      setProgressEntries([]);
      setDownloadTotal(0);
      setAppState("tenantConnected");
      setAriaMessage(`Loaded ${response.environments.length} environment(s).`);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setAppState("error");
      setAriaMessage("Tenant connection failed.");
    } finally {
      setActiveAction(null);
    }
  }

  async function handleEnvironmentConnect(): Promise<void> {
    if (!selectedEnvironmentUrl) {
      return;
    }

    try {
      setActiveAction("environment");
      setAppState("connectingEnvironment");
      setErrorMessage("");
      setProgressEntries([]);
      setDownloadTotal(0);
      await window.ppsd.connectEnvironment(selectedEnvironmentUrl);
      setIsEnvironmentConnected(true);
      const response = await window.ppsd.listSolutions(selectedEnvironmentUrl);
      setSolutions(response.solutions);
      setSelectedSolutions(new Set());
      setProgressEntries([]);
      setAppState("connected");
      setAriaMessage(`Connected and loaded ${response.solutions.length} solution(s).`);
    } catch (error) {
      setIsEnvironmentConnected(false);
      setErrorMessage(getErrorMessage(error));
      setAppState("error");
      setAriaMessage("Environment connection failed.");
    } finally {
      setActiveAction(null);
    }
  }

  async function handleChooseFolder(): Promise<void> {
    try {
      setActiveAction("folder");
      setErrorMessage("");
      const response = await window.ppsd.chooseFolder();
      if (response.folderPath) {
        setFolderPath(response.folderPath);
        setAriaMessage(`Download folder set to ${response.folderPath}`);
      }
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setAppState("error");
      setAriaMessage("Folder selection failed.");
    } finally {
      setActiveAction(null);
    }
  }

  async function handleDownload(): Promise<void> {
    if (!canDownload) {
      return;
    }

    try {
      setActiveAction("download");
      setProgressEntries([]);
      setDownloadTotal(selectedCount * (exportMode === "both" ? 2 : 1));
      setErrorMessage("");
      setAppState("downloading");
      const request = {
        environmentUrl: selectedEnvironmentUrl,
        selectedSolutions: solutions
          .filter((solution) => selectedSolutions.has(solution.uniqueName))
          .map((solution) => ({
            uniqueName: solution.uniqueName,
            displayName: solution.displayName,
            version: solution.version
          })),
        folderPath,
        exportMode
      };
      const response = await window.ppsd.downloadSolutions(request);
      setProgressEntries((previous) => [...previous, ...response.results]);
      const hasErrors = response.results.some((result) => result.phase === "error");
      if (hasErrors) {
        setErrorMessage(`${response.results.filter((result) => result.phase === "error").length} export(s) failed. See download progress for details.`);
      }
      setAppState(hasErrors ? "error" : "completed");
      setAriaMessage(hasErrors ? "Download completed with errors." : "Download completed successfully.");
      await window.ppsd.showCompletionDialog({
        total: response.results.length,
        failed: response.results.filter((result) => result.phase === "error").length,
        folderPath
      });
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setAppState("error");
      setAriaMessage("Download failed.");
    } finally {
      setActiveAction(null);
    }
  }

  function toggleSolution(solutionName: string): void {
    setSelectedSolutions((previous) => {
      const next = new Set(previous);
      if (next.has(solutionName)) {
        next.delete(solutionName);
      } else {
        next.add(solutionName);
      }
      return next;
    });
  }

  function selectAllSolutions(solutionNames: string[]): void {
    setSelectedSolutions((previous) => new Set([...previous, ...solutionNames]));
  }

  function clearSolutions(): void {
    setSelectedSolutions(new Set());
  }

  const currentStep = !hasTenantConnection ? 0 : !hasEnvironmentConnection ? 1 : !selectedCount ? 2 : 3;
  const steps = ["Sign in", "Connect environment", "Select solutions", "Download"];

  return (
    <main className="app-shell">
      <header className="hero card">
        <div className="app-brand">
          <img className="app-icon" src={appIcon} alt="" width="56" height="56" />
          <div>
            <h1>PP-SD</h1>
            <p className="subtle">Power Platform Solution Downloader</p>
          </div>
        </div>
        <ThemeToggle />
      </header>

      <nav aria-label="Download workflow">
        <ol className="workflow-steps">
          {steps.map((step, index) => (
            <li key={step} className={index < currentStep || (index === 3 && appState === "completed") ? "step-complete" : index === currentStep ? "step-current" : ""} aria-current={index === currentStep ? "step" : undefined}>
              <span className="step-number">{index + 1}</span>
              <span>{step}</span>
              <span className="step-status">{index < currentStep || (index === 3 && appState === "completed") ? "Done" : index === currentStep ? "Current" : "Next"}</span>
            </li>
          ))}
        </ol>
      </nav>

      <section className="grid">
        <ConnectToTenant
          tenantId={tenantInfo.tenantId}
          tenantLabel={tenantInfo.tenantLabel}
          accountLabel={tenantInfo.accountLabel}
          disabled={busy}
          isSigningIn={isSigningIn}
          onConnect={handleTenantConnect}
        />

        <ListEnvironments
          environments={environments}
          selectedEnvironmentUrl={selectedEnvironmentUrl}
          disabled={busy || !hasTenantConnection}
          isConnecting={isConnectingEnvironment}
          onSelect={(value) => {
            setSelectedEnvironmentUrl(value);
            setIsEnvironmentConnected(false);
            setSolutions([]);
            setSelectedSolutions(new Set());
            setProgressEntries([]);
            setDownloadTotal(0);
          }}
          onConnect={handleEnvironmentConnect}
        />

      </section>

      <ListSolutions
        key={selectedEnvironmentUrl}
        solutions={solutions}
        selected={selectedSolutions}
        disabled={busy || !hasEnvironmentConnection}
        onToggle={toggleSolution}
        onSelectAll={selectAllSolutions}
        onClear={clearSolutions}
      />

      <section className="grid export-settings" aria-label="Export settings">
        <DownloadLocationFolder
          folderPath={folderPath}
          disabled={busy || !hasEnvironmentConnection}
          onPickFolder={handleChooseFolder}
        />
        <DownloadSolutions
          disabled={busy || !hasEnvironmentConnection}
          isDownloading={isDownloading}
          exportMode={exportMode}
          canDownload={canDownload}
          selectedCount={selectedCount}
          onExportModeChange={setExportMode}
          onDownload={handleDownload}
        />
      </section>

      <div ref={progressPanelRef}>
        <ProgressIndicator entries={progressEntries} total={downloadTotal} isDownloading={appState === "downloading"} />
      </div>

      {errorMessage ? <p className="error error-banner" role="alert">{errorMessage}</p> : null}
      <details className="card status-details">
        <summary>Activity log{selectedEnvironment ? ` - ${selectedEnvironment.displayName}` : ""}</summary>
        <ul className="status-log">
          {statusLog.slice(-10).map((entry) => (
            <li key={`${entry.at}-${entry.message}`} className={entry.kind === "error" ? "error" : undefined}>{entry.message}</li>
          ))}
        </ul>
      </details>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {ariaMessage}
      </div>
    </main>
  );
}
