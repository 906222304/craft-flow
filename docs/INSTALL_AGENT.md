# AI Agent One-Sentence Auto-Install Guide (`INSTALL_AGENT.md`)

> **Architecture & Safety Boundary**
> Craft Flow is a pure Google Antigravity **MCP App** plugin (`plugin.json` + `mcp_config.json` + self-contained `dist/` + `skills/craft-flow/SKILL.md`). It makes **zero** host file modifications, installs **zero** CDP hooks, ships **zero** runtime `node_modules`, and keeps API keys strictly on local disk (`0600`).

## For Users: Copy-Paste This Prompt to Any AI Agent

**English**:
> Please follow `docs/INSTALL_AGENT.md` in this Craft Flow repository to validate and install the Craft Flow plugin into Antigravity, check Node.js / Pillow / FFmpeg prerequisites, and verify `agy plugin validate --strict` passes.

**简体中文**:
> 请按本仓库的 `docs/INSTALL_AGENT.md` 帮我把 Craft Flow 插件校验并安装到 Antigravity，顺便检查本机 Node.js / Pillow / FFmpeg 环境，并确认 `agy plugin validate --strict` 通过。

---

## For Agents: Verified Installation Steps

### 1. Run the Self-Contained Installer (macOS / Linux / WSL2)

From the cloned `craft-flow` directory:

```bash
bash ./install.sh
```

What `install.sh` does:
1. Checks `node` (`>= 20` required) and reports optional local media tools (`python3` + `Pillow >= 9.1`, `ffmpeg` — also required for L2 scripted video 1-frame decode validation and WebM/QuickTime → MP4 export transcoding — and `Chrome/Chromium`).
2. Builds `dist/` only if `dist/server.cjs`, `dist/app.html`, `dist/workflows/`, or `dist/plaza/` is absent (pre-built repo installs require **zero** `npm install`).
3. Assembles only the clean runtime files (`plugin.json`, `mcp_config.json`, `LICENSE`, `README.md`, `docs/`, `assets/`, `dist/`, `skills/`) in a temporary staging directory, rewrites relative screenshot links inside the **installed** README copies to raw GitHub URLs (since `docs/screenshots/` is intentionally omitted from the lean runtime bundle), writes the verified absolute `node` (`>= 20`) binary path into the **installed** `mcp_config.json` (so macOS Dock cold-launches with minimal `/usr/bin:/bin` `PATH` never fail with exit 127, while keeping the repository's `mcp_config.json` portable), validates the staging bundle with `agy plugin validate <staging> --strict` if `agy` CLI is available, moves any previous bundle to a backup directory, moves staging into `~/.gemini/config/plugins/craft-flow/`, and rolls back the backup if the final move fails (note: if the shell is abruptly terminated via `SIGKILL` mid-swap, rerun `bash ./install.sh` to restore cleanly). Never copies `node_modules/` or `docs/screenshots/`.
4. Checks `GEMINI_API_KEY` availability and reports runtime dependency status (`python3` + `Pillow >= 9.1`, `ffmpeg`, `Chrome`).

### 2. Alternative Direct CLI Install

```bash
agy plugin validate . --strict
agy plugin install .
```

### 3. Maintenance Flags

Verify installed bundle, dependencies, and strict validation (from the cloned `craft-flow` directory):

```bash
bash ./install.sh --status
```

Remove plugin bundle (keeps saved projects & `~/.craft-flow/workflows/`):

```bash
bash ./install.sh --uninstall
```

Remove plugin bundle AND purge local `plugin_data` directory:

```bash
bash ./install.sh --uninstall --purge-data
```

### 4. Post-Install Verification for the User

1. In Antigravity, open **Craft Flow** via the side pane **`+` → `Craft Flow`** (or fullscreen left sidebar).
2. Confirm the top-right status pill reads **`API 就绪`** (auto-detected from `GEMINI_API_KEY` / `~/.baoyu-skills/.env`), or click **`配置 Key`** to enter a `GEMINI_API_KEY`.
3. If an older Craft Flow tab was already open before upgrading, close that tab once and reopen **`+` → `Craft Flow`** so the updated `app.html` loads cleanly.
