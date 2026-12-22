# Codex Multi-Account Web Switcher

> [!WARNING]
> **This project is no longer maintained.** There will be no new features, bug fixes, or security updates.
>
> **Use [T3 Code](https://github.com/pingdotgg/t3code) instead.** It is open source, actively maintained, and covers similar needs with many more features.

## Use T3 Code Instead

[T3 Code](https://t3.codes) is an open-source app for running coding agents such as Codex and Claude Code from one interface.

- **Multiple Codex accounts:** add separate accounts, such as work and personal, and choose between them in the model picker, even in the middle of a thread.
- **Usage limits:** see the 5-hour and weekly limits of your Codex CLI subscription sign-ins.
- **More than Codex:** also works with Claude Code, OpenCode, Grok Build, Antigravity, and other agents.
- **More platforms:** desktop apps for macOS, Windows, and Linux, plus web, iOS, and Android.
- **Built-in Git workflow:** worktrees, diff review, commits, and pull requests.

**Get started:** [Download](https://t3.codes/download) · [Set up multiple Codex accounts](https://github.com/pingdotgg/t3code/blob/main/docs/user/providers-codex.md#use-multiple-accounts) · [Documentation](https://github.com/pingdotgg/t3code/blob/main/docs/README.md)

T3 Code does not switch accounts automatically when one reaches its limit; you choose the account yourself. There is no import from this project, so sign in to each account again in T3 Code.

T3 Code is a separate project by T3 Tools, Inc. This repository is not affiliated with it.

---

The original documentation is kept below for reference.

A fast **Codex account switcher** for **Codex App + Codex CLI** with a simple web UI.

This project helps you manage multiple personal Codex accounts, switch active accounts, and monitor rate-limit windows from one place.  
If you searched for terms like **"Codex multi account"**, **"Codex account switcher"**, **"OpenAI Codex rate limit tracker"**, or **"auth.json account manager"**, this is exactly that use case.

![Simple interface preview](demo.png)

## Why This Exists

When one account hits usage limits, manually logging out/in is slow and breaks flow.  
This tool is built to make multi-account workflows practical:

- See all added accounts in one dashboard.
- Track limit windows (5h/weekly) with visual status bars.
- Activate another account quickly.
- Import current running account automatically from `CODEX_HOME/auth.json`.

## Key Features

- Multi-account management for Codex App/CLI.
- Encrypted vault (`AES-256-GCM`) for stored auth payloads.
- Auto import of current account on startup (if `auth.json` exists).
- Manual **Auto Import Current** action for newly switched accounts in Codex App.
- Account activation (hot-switch flow + runtime-aware behavior).
- Official-first limit reads via `codex app-server` with safe fallback behavior.
- Live event stream for switch/limit updates.
- Simple UI optimized for quick daily use.

## Tech Stack

- Backend: Node.js, TypeScript, Fastify, WebSocket, Zod
- Frontend: React, Vite, TanStack Query
- Shared contracts: `@codex-switcher/shared`

## Installation

### Requirements

- Node.js 22+
- Codex runtime available on the machine (Codex App and/or Codex CLI)

### Setup

```bash
npm install
npm start
```

- Web UI: `http://127.0.0.1:5173`
- Backend API: `http://127.0.0.1:3210`

If `codex` is not in PATH, the server tries common install locations automatically (Windows/macOS/Linux).  
You can also force a binary path:

```bash
CODEX_BINARY=\"C:\\path\\to\\codex.exe\" npm start
```

## Usage

1. Start the app with `npm start`.
2. If you already have an active Codex account, it will be auto-imported on boot.
3. Add more accounts by:
   - Importing `auth.json`, or
   - Switching account in Codex App, then clicking **Auto Import Current**.
4. Use **Activate** on a non-active account to switch.
5. Use **Refresh Limits** to update all account limit states.

## Runtime Diagnostics

Check `GET /api/runtime/status` for:

- `codexBinaryAvailable`
- `codexBinaryPath`
- `codexBinarySource`
- `codexBinaryChecked`

## Scripts

```bash
npm start      # shared build + web dev + server dev
npm run build  # build all packages
npm run test   # run server and web tests
npm run lint   # TypeScript checks
```

## Security Notes

- Secrets are never stored as plaintext outside the encrypted vault.
- Vault key is stored in OS keychain (`keytar`).
- Auth payloads are validated before being persisted.
- Logs avoid exposing secret fields.

## Tested Environment

- Tested and working on **Windows 11**.
- Verified with **Codex App latest available build at test time (March 31, 2026)**.
- **Not yet tested on macOS or Linux**.

## Support and Contributing

This project is no longer maintained, so issues and pull requests are not being reviewed. You are welcome to fork the code under the MIT license.

For an actively maintained alternative, use [T3 Code](https://github.com/pingdotgg/t3code).

## Project Structure

```text
apps/
  server/    Fastify API + vault + switch/limit services
  web/       React UI
packages/
  shared/    shared zod schemas and types
```

## License

MIT
