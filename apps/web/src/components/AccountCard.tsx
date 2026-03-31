import type { AccountRecord } from "@codex-switcher/shared";

type Props = {
  account: AccountRecord;
  onActivate: () => void;
  onRefresh: () => void;
  busy: boolean;
};

const formatReset = (value: number | null | undefined): string => {
  if (!value) return "Unknown";
  return new Date(value * 1000).toLocaleString();
};

const pct = (value: number | null | undefined): string => {
  if (value === null || value === undefined) return "-";
  return `${Math.round(value)}%`;
};

const remainingPercent = (usedPercent: number | null | undefined): number | null => {
  if (usedPercent === null || usedPercent === undefined) return null;
  return Math.max(0, Math.min(100, 100 - usedPercent));
};

const toneClass = (remaining: number | null): string => {
  if (remaining === null) return "limit-unknown";
  if (remaining > 75) return "limit-green";
  if (remaining >= 50) return "limit-yellow";
  if (remaining >= 20) return "limit-orange";
  return "limit-red";
};

export const AccountCard = ({ account, onActivate, onRefresh, busy }: Props) => {
  const primaryRemaining = remainingPercent(account.limits?.primary?.usedPercent);
  const secondaryRemaining = remainingPercent(account.limits?.secondary?.usedPercent);

  return (
    <div className={`card ${account.isActive ? "active" : ""}`}>
      <div className="card-head">
        <div>
          <h3>{account.name}</h3>
          <p className="meta">{account.email ?? "No email"}</p>
        </div>
        {account.isActive ? <span className="badge">Active</span> : null}
      </div>

      <div className="section">
        <div className="small">Primary Remaining {pct(primaryRemaining)}</div>
        <div className="bar">
          <span
            className={toneClass(primaryRemaining)}
            style={{ width: `${Math.max(0, Math.min(100, primaryRemaining ?? 0))}%` }}
          />
        </div>
        <div className="small">Reset: {formatReset(account.limits?.primary?.resetsAt)}</div>
      </div>

      <div className="section">
        <div className="small">Secondary Remaining {pct(secondaryRemaining)}</div>
        <div className="bar">
          <span
            className={toneClass(secondaryRemaining)}
            style={{ width: `${Math.max(0, Math.min(100, secondaryRemaining ?? 0))}%` }}
          />
        </div>
        <div className="small">Reset: {formatReset(account.limits?.secondary?.resetsAt)}</div>
      </div>

      <div className="section">
        <div className="small">Source: {account.limits?.source ?? "none"}</div>
        {account.limits?.error ? <div className="small">Error: {account.limits.error}</div> : null}
        {account.continueUrl ? (
          <a href={account.continueUrl} className="small">
            Continue thread
          </a>
        ) : null}
      </div>

      <div className="card-actions">
        <button className="btn" onClick={onRefresh} disabled={busy}>
          Refresh
        </button>
        {!account.isActive ? (
          <button className="btn btn-primary" onClick={onActivate} disabled={busy}>
            Activate
          </button>
        ) : null}
      </div>
    </div>
  );
};
