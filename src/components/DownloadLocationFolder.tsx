import type { ReactElement } from "react";

interface DownloadLocationFolderProps {
  folderPath: string;
  disabled: boolean;
  onPickFolder: () => void;
}

export function DownloadLocationFolder({
  folderPath,
  disabled,
  onPickFolder
}: DownloadLocationFolderProps): ReactElement {
  return (
    <section className="card" aria-label="Download folder">
      <h2>Save to</h2>
      <div className="section-row">
        <input aria-label="Download folder" type="text" readOnly value={folderPath} placeholder="Choose download folder" />
        <button type="button" className="ghost-button" onClick={onPickFolder} disabled={disabled}>
          Browse...
        </button>
      </div>
    </section>
  );
}
