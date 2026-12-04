import type { ReactElement } from "react";
import type { EnvironmentInfo } from "../types/ipc";

interface ListEnvironmentsProps {
  environments: EnvironmentInfo[];
  selectedEnvironmentUrl: string;
  disabled: boolean;
  isConnecting: boolean;
  onSelect: (environmentUrl: string) => void;
  onConnect: () => void;
}

export function ListEnvironments({
  environments,
  selectedEnvironmentUrl,
  disabled,
  isConnecting,
  onSelect,
  onConnect
}: ListEnvironmentsProps): ReactElement {
  return (
    <section className="card" aria-label="Dataverse environment selection">
      <h2><span className="step-number">2</span> Environment</h2>
      <label htmlFor="environment">Dataverse environment</label>
      <select
        id="environment"
        value={selectedEnvironmentUrl}
        onChange={(event) => onSelect(event.target.value)}
        disabled={!environments.length || disabled}
      >
        <option value="">Choose environment</option>
        {environments.map((environment) => (
          <option key={environment.id} value={environment.environmentUrl}>
            {environment.displayName} - {environment.environmentUrl}
          </option>
        ))}
      </select>
      <p className="subtle hint">Connect to load the solutions available in this environment.</p>
      <div className="section-actions">
        <button type="button" onClick={onConnect} disabled={!selectedEnvironmentUrl || disabled}>
          {isConnecting ? "Connecting..." : "Connect to Environment"}
        </button>
      </div>
    </section>
  );
}
