import type { ReactElement } from "react";
import type { ExportMode } from "../types/ipc";

interface DownloadSolutionsProps {
  disabled: boolean;
  isDownloading: boolean;
  exportMode: ExportMode;
  canDownload: boolean;
  selectedCount: number;
  onExportModeChange: (mode: ExportMode) => void;
  onDownload: () => void;
}

export function DownloadSolutions({
  disabled,
  isDownloading,
  exportMode,
  canDownload,
  selectedCount,
  onExportModeChange,
  onDownload
}: DownloadSolutionsProps): ReactElement {
  return (
    <section className="card" aria-label="Download actions">
      <h2><span className="step-number">4</span> Download</h2>
      <div className="download-controls">
        <div>
          <label htmlFor="export-mode">Export mode</label>
          <select
            id="export-mode"
            value={exportMode}
            onChange={(event) => onExportModeChange(event.target.value as ExportMode)}
            disabled={disabled}
          >
            <option value="unmanaged">Unmanaged</option>
            <option value="managed">Managed</option>
            <option value="both">Both</option>
          </select>
        </div>
        <button type="button" onClick={onDownload} disabled={!canDownload || disabled}>
          {isDownloading ? "Downloading..." : "Download selected"}
        </button>
      </div>
      <p className="subtle hint">
        {selectedCount} selected solution{selectedCount === 1 ? "" : "s"} | {selectedCount * (exportMode === "both" ? 2 : 1)} ZIP file{selectedCount * (exportMode === "both" ? 2 : 1) === 1 ? "" : "s"}
      </p>
    </section>
  );
}
