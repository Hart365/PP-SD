import type { ReactElement } from "react";
import type { DownloadProgress } from "../types/ipc";

interface ProgressIndicatorProps {
  entries: DownloadProgress[];
  total: number;
  isDownloading: boolean;
}

export function ProgressIndicator({ entries, total, isDownloading }: ProgressIndicatorProps): ReactElement {
  const latest = new Map<string, DownloadProgress>();
  for (const entry of entries) {
    latest.set(`${entry.solutionName}__${entry.flavorLabel || "Unmanaged"}`, entry);
  }
  const rows = Array.from(latest.values());
  const completed = rows.filter((entry) => entry.phase === "completed").length;
  const failed = rows.filter((entry) => entry.phase === "error").length;
  const processed = completed + failed;
  const percent = total ? Math.round((processed / total) * 100) : 0;
  const current = rows.find((entry) => entry.phase === "starting" || entry.phase === "saving");
  const heading = isDownloading
    ? "Downloading solutions"
    : total ? (failed || processed < total ? "Download needs attention" : "Download complete") : "Ready to download";

  return (
    <section className="card download-progress" aria-label="Download progress" aria-busy={isDownloading}>
      <div className="section-row">
        <h2>{isDownloading ? <span className="spinner" aria-hidden="true" /> : null}{heading}</h2>
        <strong className="progress-value">{percent}%</strong>
      </div>
      <div
        className={`progress-track${isDownloading ? " is-active" : ""}`}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${processed} of ${total} ZIP files processed; ${failed} failed`}
        aria-label="Overall download progress"
      >
        <span className="progress-fill" style={{ width: `${percent}%` }} />
      </div>
      <p className="subtle hint" role="status">
        {total ? `${processed} of ${total} ZIP files processed | ${completed} saved | ${failed} failed` : "Select solutions, choose a folder, then download."}
      </p>
      {isDownloading ? (
        <p className="current-export">
          {current ? `${current.phase === "saving" ? "Validating and saving" : "Exporting"}: ${current.displayName || current.solutionName} (${current.flavorLabel || "Unmanaged"})` : "Preparing download..."}
          <span className="subtle hint">Progress advances after each ZIP is saved or fails. Large exports may take a few minutes.</span>
        </p>
      ) : null}
      {rows.length ? (
        <div className="table-wrap" role="region" aria-label="Progress table" tabIndex={0}>
          <table className="data-grid">
            <thead>
              <tr>
                <th scope="col">Solution</th>
                <th scope="col">Type</th>
                <th scope="col">Status</th>
                <th scope="col">Details</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((entry) => (
                <tr key={`${entry.solutionName}__${entry.flavorLabel || "Unmanaged"}`}>
                  <td>{entry.displayName || entry.solutionName}</td>
                  <td>{entry.flavorLabel || "Unmanaged"}</td>
                  <td className={entry.phase === "error" ? "error" : undefined}>
                    {entry.phase === "starting" || entry.phase === "saving"
                      ? (isDownloading ? (entry.phase === "saving" ? "Saving" : "Exporting") : "Interrupted")
                      : entry.phase === "completed" ? "Saved" : "Failed"}
                  </td>
                  <td className={entry.phase === "error" ? "error" : "subtle"}>{entry.error || entry.filePath || entry.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
