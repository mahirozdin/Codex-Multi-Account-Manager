import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "./lib/api";
import { AccountCard } from "./components/AccountCard";
import { useEventStream } from "./hooks/useEventStream";

const accountsKey = ["accounts"];
const runtimeKey = ["runtime-status"];

export const App = () => {
  const queryClient = useQueryClient();
  const events = useEventStream();

  const [importName, setImportName] = useState("");
  const [importAuthJson, setImportAuthJson] = useState("");
  const [oauthName, setOauthName] = useState("");
  const [pendingLoginId, setPendingLoginId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);

  const showToast = (message: string, error = false) => {
    setToast({ message, error });
    setTimeout(() => setToast(null), 4000);
  };

  const accountsQuery = useQuery({
    queryKey: accountsKey,
    queryFn: api.listAccounts,
    refetchInterval: 15_000
  });

  const runtimeQuery = useQuery({
    queryKey: runtimeKey,
    queryFn: api.runtimeStatus,
    refetchInterval: 5_000
  });

  const importMutation = useMutation({
    mutationFn: ({ name, authJson }: { name: string; authJson: string }) => api.importAuth(name, authJson),
    onSuccess: async () => {
      setImportAuthJson("");
      await queryClient.invalidateQueries({ queryKey: accountsKey });
      showToast("Account imported into encrypted vault.");
    },
    onError: (error) => showToast((error as Error).message, true)
  });

  const startLoginMutation = useMutation({
    mutationFn: (name: string) => api.startLogin(name),
    onSuccess: ({ loginId, authUrl }) => {
      setPendingLoginId(loginId);
      if (authUrl) {
        window.open(authUrl, "_blank", "noopener,noreferrer");
      }
      showToast("OAuth login started. Complete after browser auth.");
    },
    onError: (error) => showToast((error as Error).message, true)
  });

  const completeLoginMutation = useMutation({
    mutationFn: (loginId: string) => api.completeLogin(loginId),
    onSuccess: async () => {
      setPendingLoginId(null);
      await queryClient.invalidateQueries({ queryKey: accountsKey });
      showToast("OAuth account added.");
    },
    onError: (error) => showToast((error as Error).message, true)
  });

  const cancelLoginMutation = useMutation({
    mutationFn: (loginId: string) => api.cancelLogin(loginId),
    onSuccess: () => {
      setPendingLoginId(null);
      showToast("Login cancelled.");
    },
    onError: (error) => showToast((error as Error).message, true)
  });

  const refreshAllMutation = useMutation({
    mutationFn: api.refreshAllLimits,
    onSuccess: (accounts) => {
      queryClient.setQueryData(accountsKey, accounts);
      showToast("Limits refreshed for all accounts.");
    },
    onError: (error) => showToast((error as Error).message, true)
  });

  const importCurrentMutation = useMutation({
    mutationFn: api.importCurrentAuth,
    onSuccess: (accounts) => {
      queryClient.setQueryData(accountsKey, accounts);
      showToast("Current CODEX_HOME auth imported/refreshed.");
    },
    onError: (error) => showToast((error as Error).message, true)
  });

  const restartMutation = useMutation({
    mutationFn: api.restartSoft,
    onSuccess: ({ ok, message }) => {
      showToast(message, !ok);
      queryClient.invalidateQueries({ queryKey: runtimeKey }).catch(() => undefined);
    },
    onError: (error) => showToast((error as Error).message, true)
  });

  const accounts = accountsQuery.data ?? [];
  const activeAccount = useMemo(() => accounts.find((a) => a.isActive) ?? null, [accounts]);
  const cliAvailable = runtimeQuery.data?.codexBinaryAvailable ?? false;

  return (
    <div className="app-shell">
      <div className="container">
        <header className="header">
          <div className="title-wrap">
            <h1>Codex Multi-Account Switcher</h1>
            <p>App + CLI account switch with encrypted vault, hot-switch, and fallback restart.</p>
          </div>

          <div className="actions">
            <button className="btn" onClick={() => refreshAllMutation.mutate()}>
              Refresh Limits
            </button>
            <button className="btn" onClick={() => importCurrentMutation.mutate()}>
              Auto Import Current
            </button>
            <button className="btn" onClick={() => queryClient.invalidateQueries({ queryKey: accountsKey })}>
              Reload Accounts
            </button>
            <button className="btn" onClick={() => queryClient.invalidateQueries({ queryKey: runtimeKey })}>
              Runtime Status
            </button>
            <button className="btn btn-danger" onClick={() => restartMutation.mutate()}>
              Soft Restart Codex
            </button>
          </div>
        </header>

        {toast ? <div className={`toast ${toast.error ? "error" : ""}`}>{toast.message}</div> : null}

        <section className="panel">
          <h2>Runtime</h2>
          <div className="small">
            Running: {runtimeQuery.data?.codexRunning ? "yes" : "no"} | Processes: {runtimeQuery.data?.processCount ?? 0} | Platform: {runtimeQuery.data?.platform ?? "-"}
          </div>
          <div className="small">
            Codex binary: {runtimeQuery.data?.codexBinaryAvailable ? "resolved" : "not found"}
          </div>
          <div className="small">
            Binary source: {runtimeQuery.data?.codexBinarySource ?? "-"}
          </div>
          <div className="small">
            Binary path: {runtimeQuery.data?.codexBinaryPath ?? "-"}
          </div>
          <div className="small">Hot-switch capability: {runtimeQuery.data?.canHotSwitch ? "enabled" : "disabled"}</div>
          {activeAccount ? <div className="small">Active: {activeAccount.name}</div> : <div className="small">No active account</div>}
        </section>

        <section className="panel">
          <h2>Add Account (Import auth.json)</h2>
          <div className="row">
            <input
              className="input"
              placeholder="Account name"
              value={importName}
              onChange={(e) => setImportName(e.target.value)}
            />
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <textarea
              className="textarea"
              placeholder='Paste auth.json content (OPENAI_API_KEY or tokens)'
              value={importAuthJson}
              onChange={(e) => setImportAuthJson(e.target.value)}
            />
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <button
              className="btn btn-primary"
              onClick={() => importMutation.mutate({ name: importName, authJson: importAuthJson })}
              disabled={!importName || !importAuthJson || importMutation.isPending}
            >
              {importMutation.isPending ? "Importing..." : "Import Account"}
            </button>
          </div>
        </section>

        {cliAvailable ? (
          <section className="panel">
            <h2>Add Account (OAuth via app-server)</h2>
            <div className="row">
              <input
                className="input"
                placeholder="Account name"
                value={oauthName}
                onChange={(e) => setOauthName(e.target.value)}
              />
              <button
                className="btn"
                disabled={!oauthName || startLoginMutation.isPending}
                onClick={() => startLoginMutation.mutate(oauthName)}
              >
                Start OAuth
              </button>
              <button
                className="btn btn-primary"
                disabled={!pendingLoginId || completeLoginMutation.isPending}
                onClick={() => pendingLoginId && completeLoginMutation.mutate(pendingLoginId)}
              >
                Complete OAuth
              </button>
              <button
                className="btn"
                disabled={!pendingLoginId || cancelLoginMutation.isPending}
                onClick={() => pendingLoginId && cancelLoginMutation.mutate(pendingLoginId)}
              >
                Cancel OAuth
              </button>
            </div>
            {pendingLoginId ? <div className="small">Pending login id: {pendingLoginId}</div> : null}
          </section>
        ) : (
          <section className="panel">
            <h2>Add Account (OAuth)</h2>
            <div className="small">
              CLI/app-server tespit edilemedi. OAuth bu cihazda kapatildi; hesap eklemek icin auth.json import
              veya Codex App'te hesap degistirip <strong>Auto Import Current</strong> butonunu kullan.
            </div>
          </section>
        )}

        <section className="panel">
          <h2>Accounts</h2>
          {accountsQuery.isLoading ? <div className="small">Loading accounts...</div> : null}
          {!accountsQuery.isLoading && accounts.length === 0 ? <div className="small">No accounts added yet.</div> : null}
          <div className="grid">
            {accounts.map((account) => (
              <AccountCard
                key={account.id}
                account={account}
                busy={false}
                onRefresh={() => {
                  api
                    .refreshAccountLimits(account.id)
                    .then((updated) => queryClient.setQueryData(accountsKey, updated))
                    .catch((error) => showToast((error as Error).message, true));
                }}
                onActivate={() => {
                  api
                    .activateAccount(account.id, false)
                    .then(({ result, accounts: updated }) => {
                      queryClient.setQueryData(accountsKey, updated);
                      showToast(
                        result.verified
                          ? "Account hot-switched successfully."
                          : "Hot-switch not fully verified. Use fallback restart if needed."
                      );
                    })
                    .catch((error) => showToast((error as Error).message, true));
                }}
              />
            ))}
          </div>
        </section>

        <section className="panel">
          <h2>Event Stream</h2>
          <div className="ws-log">
            {events.length === 0 ? "No events yet" : null}
            {events.map((event, idx) => (
              <div key={`${event.type}-${idx}`}>
                [{new Date(event.at).toLocaleTimeString()}] {event.type}
                {event.accountId ? ` account=${event.accountId}` : ""}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
