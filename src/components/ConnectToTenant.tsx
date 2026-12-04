import type { ReactElement } from "react";

interface ConnectToTenantProps {
  tenantId: string;
  tenantLabel: string;
  accountLabel: string;
  disabled: boolean;
  isSigningIn: boolean;
  onConnect: () => void;
}

export function ConnectToTenant({
  tenantId,
  tenantLabel,
  accountLabel,
  disabled,
  isSigningIn,
  onConnect
}: ConnectToTenantProps): ReactElement {
  return (
    <section className="card" aria-label="Connect to tenant">
      <h2><span className="step-number">1</span> Microsoft tenant</h2>
      <div className="section-row">
        <span className="subtle hint">Detected automatically at sign-in</span>
        <a href="https://learn.microsoft.com/en-us/entra/fundamentals/how-to-find-tenant" target="_blank" rel="noreferrer">
          Find your Tenant ID
        </a>
      </div>
      <div className="connection-fields">
        <div>
          <label htmlFor="tenant-id">Tenant ID / Org</label>
          <input id="tenant-id" value={tenantLabel || tenantId} readOnly placeholder="Not signed in" />
        </div>
        <div>
          <label htmlFor="account-label">Signed in account</label>
          <input id="account-label" value={accountLabel} readOnly placeholder="Not signed in" />
        </div>
      </div>
      <div className="section-actions">
        <button type="button" onClick={onConnect} disabled={disabled}>
          {isSigningIn ? "Signing in..." : "Sign in with Microsoft"}
        </button>
      </div>
    </section>
  );
}
