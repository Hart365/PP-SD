export interface EnvironmentInfo {
  id: string;
  displayName: string;
  environmentUrl: string;
}

export interface TenantSessionInfo {
  tenantId: string;
  tenantLabel: string;
  accountLabel: string;
}

export type ExportMode = "unmanaged" | "managed" | "both";

export interface SolutionInfo {
  id: string;
  uniqueName: string;
  displayName: string;
  version: string;
  publisherId: string;
  publisherName: string;
  publisherUniqueName: string;
}

export interface DownloadProgress {
  solutionName: string;
  displayName?: string;
  flavorLabel?: "Managed" | "Unmanaged";
  phase: "starting" | "saving" | "completed" | "error";
  percent: number;
  message: string;
  filePath?: string;
  error?: string;
  metadata?: {
    version: string;
    publisher: string;
  };
}

export interface StatusUpdate {
  kind: "info" | "warning" | "error";
  message: string;
  at: string;
}

export interface PpsdApi {
  connectTenant: () => Promise<{ environments: EnvironmentInfo[]; tenant: TenantSessionInfo }>;
  connectEnvironment: (environmentUrl: string) => Promise<{ connected: boolean }>;
  listSolutions: (environmentUrl: string) => Promise<{ solutions: SolutionInfo[] }>;
  chooseFolder: () => Promise<{ folderPath: string | null }>;
  downloadSolutions: (request: {
    environmentUrl: string;
    selectedSolutions: Array<{
      uniqueName: string;
      displayName: string;
      version: string;
    }>;
    folderPath: string;
    exportMode: ExportMode;
  }) => Promise<{ results: DownloadProgress[] }>;
  onDownloadProgress: (handler: (payload: DownloadProgress) => void) => () => void;
  onStatus: (handler: (payload: StatusUpdate) => void) => () => void;
  showCompletionDialog: (summary: { total: number; failed: number; folderPath: string }) => Promise<void>;
}
