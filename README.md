<div align="center">
  <img src="assets/logo.svg" width="96" height="96" alt="Craft Flow Logo" />
  <h1>Craft Flow</h1>
  <p><strong>AI-Native Google Flow Creative Studio &amp; Open Workflow Plaza for Google Antigravity</strong></p>
  <p>12 Built-In Creative Modules · 26 Dual-Drive MCP Tools (<code>Chat = Mouse</code>) · Gemini Omni 1.2 Flash AI Video (Native Audio / Extend / Edit) · Nano Banana 3 (RGBA Extract / 8K Upscale / Live SVG) · 8 Launch Plaza Flow Packs · Lyria 3.5 &amp; Gemini 3.8 TTS · Timed Captions (.srt / Burn-In) · Trimmable Scene Builder MP4</p>
  <p>
    <img src="https://img.shields.io/badge/Version-0.2.0-e85432?style=flat-square" alt="Version 0.2.0" />
    <img src="https://img.shields.io/badge/Antigravity-MCP%20App%20Native-1e293b?style=flat-square" alt="Antigravity MCP App Native" />
    <img src="https://img.shields.io/badge/Tools-26%20AI--Native%20MCP-d97706?style=flat-square" alt="26 AI-Native MCP Tools" />
    <img src="https://img.shields.io/badge/UI-EN%20%2F%20%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-334155?style=flat-square" alt="Bilingual EN / Simplified Chinese UI" />
    <img src="https://img.shields.io/badge/Node.js-%3E%3D20-2563eb?style=flat-square" alt="Node.js >= 20" />
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-0f172a?style=flat-square" alt="MIT License" /></a>
  </p>
  <p><strong>English</strong> | <a href="./docs/README.zh-CN.md">简体中文</a></p>
  <p>
    <a href="#visual-preview">Visual Preview</a> |
    <a href="#12-studio-modules--ai-native-tools">12 Studio Modules</a> |
    <a href="#open-workflow-plaza-flow-packs">Workflow Plaza</a> |
    <a href="#one-click-install--setup">Install &amp; Setup</a> |
    <a href="#30-second-starter-prompts">30s Playbook</a> |
    <a href="#build-your-own-flow-pack">Author a Flow Pack</a> |
    <a href="#sibling-plugins--license">License</a>
  </p>
  <br />
  <img src="docs/hero-preview.png" width="100%" alt="Craft Flow AI-Native Google Flow Creative Studio for Antigravity — 3D Explode RGBA, Editable SVG, Gemini Omni 1.2 Flash & Open Workflow Plaza" />
</div>

> **Pure Antigravity MCP App Architecture** — **0** CDP hacks, **0** host file patches, **0** runtime `node_modules`, and **0** cloud gallery lock-in. Renders natively in Antigravity's side pane (`aux_pane`) and fullscreen sidebar (`global`) with automatic **English / Simplified Chinese** localization (following Antigravity's `hostContext.locale` + 1-click header toggle), supports both standard `GEMINI_API_KEY` and keyless **Google OAuth (Vertex AI ADC)**, reads/writes local workspace assets directly, keeps credentials strictly on-disk (`0600`, never echoed to LLMs or external scripts), auto-traverses macOS system proxies, sanitizes and CSS-scopes all SVG inputs across server/UI/rasterizer, and protects external Level 2 scripts behind a UI-only whole-directory SHA-256 Trust Gate (requiring un-truncated full-source review for text files &gt; 48 KB, rejecting binary files in untrusted packs, executing a read-only digest-reverified run copy, and relying on the MCP host to enforce `visibility: ["app"]` isolation). Independent open-source project, not affiliated with or endorsed by Google LLC.

---

## Visual Preview

> Every preview below is a **real rendered capture** from Craft Flow's Obsidian Atelier UI (EN / 简体中文 bilingual) and real Gemini Nano Banana 3 / Omni 1.2 Flash / FFmpeg live runs.

<table>
  <tr>
    <th width="50%">Image Extract · 4-Layer RGBA Canvas &amp; 3D Explode</th>
    <th width="50%">Video Studio · Gemini Omni 1.2 Flash (Native Audio) &amp; Veo 3.1 GA</th>
  </tr>
  <tr>
    <td>
      <img src="docs/screenshots/en-extract-3d.png" width="100%" alt="Craft Flow Image Extract 3D Explode stack with 4 RGBA layers and 8K upscale inspector" />
      <p>Decompose any flat image into 2–6 pixel-aligned RGBA layers with auto-inpainted backgrounds, tight object bounding boxes, interactive 3D Explode orbit, per-layer 2K/4K/8K alpha-preserving upscale, Outpaint, Crop, and Polish.</p>
    </td>
    <td>
      <img src="docs/screenshots/en-video-omni.png" width="100%" alt="Craft Flow Video Studio with Gemini Omni 1.2 Flash native stereo audio, Extend, Edit, and Veo 3.1 GA" />
      <p>Direct Gemini Omni 1.2 Flash native AI video (3–15s + stereo audio, 360p–4K) with start/end frames, up to 6 active Ingredients, zero-upload multi-turn <strong>Extend</strong> &amp; <strong>Conversational Edit</strong> — plus keyless Vertex OAuth <strong>Veo 3.1 GA</strong> and free local Kinetic.</p>
    </td>
  </tr>
  <tr>
    <th>Editable Layered SVG Studio · Live <code>&lt;text&gt;</code> &amp; CSS Filters</th>
    <th>Open Workflow Plaza (8 Launch Packs) &amp; One-Click Install</th>
  </tr>
  <tr>
    <td>
      <img src="docs/screenshots/en-svg-editor.png" width="100%" alt="Craft Flow Editable Layered SVG Editor with live text and embedded studio photograph" />
      <p>Generate or reverse-convert images via <code>SVG_LAYERING</code>. Unwraps <code>&lt;defs&gt;/&lt;use&gt;</code> automatically, lets you double-click canvas text to edit live typography, tweak CSS filters, or AI-edit embedded <code>&lt;image&gt;</code> layers.</p>
    </td>
    <td>
      <img src="docs/screenshots/en-plaza.png" width="100%" alt="Craft Flow Open Workflow Plaza showing 8 launch Flow Packs" />
      <p>Browse 8 launch Flow Packs by category, inspect full source before installing, import via GitHub URL or local folder, pin custom pipelines to the left rail, and toggle <strong>EN / 中文</strong> in one click.</p>
    </td>
  </tr>
  <tr>
    <th>Live Output · Naked-Eye 3D Pop-Out Motion (Auto-Playing WebP)</th>
    <th>Live Output · Native RGBA Stickers (Auto-Sliced PNGs)</th>
  </tr>
  <tr>
    <td align="center">
      <img src="docs/screenshots/naked-eye-3d-demo.webp" width="76%" alt="Real live output from Craft Flow naked-eye-3d Flow Pack breaking outside frame with 3D sway" />
      <p>Generated live by the built-in <code>naked-eye-3d</code> Flow Pack: RGBA foreground breaks cleanly outside all four borders of the gallery frame with realistic cast shadow and 30fps parallax sway (<a href="docs/screenshots/naked-eye-3d-poster.png">Full 1020×1358 Poster PNG</a>).</p>
    </td>
    <td align="center">
      <img src="docs/screenshots/stickers-rgba-real.png" width="84%" alt="Real live output from Craft Flow Sticker Maker native RGBA die-cut sticker sheet" />
      <p>Generated live by <code>create_stickers</code> (Nano Banana 3 native RGBA transparency, alpha <code>0–255</code>) and auto-sliced via connected components into individual trimmed transparent PNGs.</p>
    </td>
  </tr>
  <tr>
    <th>Blueprint Editor · Interactive 2D Floorplan ↔ 3D Room</th>
    <th>Pre-Install SHA-256 Source Code Audit Modal (Trust Gate)</th>
  </tr>
  <tr>
    <td>
      <img src="docs/screenshots/blueprint-2d.png" width="100%" alt="Craft Flow Blueprint Editor 2D interactive furniture floorplan" />
      <p>Extract draggable, rotatable 2D furniture layouts from room photos via <code>gemini-3.6-flash</code>, rearrange items on the grid, and re-render physically coherent 3D perspective and lighting.</p>
    </td>
    <td>
      <img src="docs/screenshots/en-source-audit.png" width="100%" alt="Craft Flow Flow Pack SHA-256 source audit modal showing flow.json and run.py" />
      <p>Every Plaza pack exposes one-click <code>flow.json</code> + script source inspection before installation, backed by a whole-directory SHA-256 Trust Gate for external Level 2 scripts.</p>
    </td>
  </tr>
</table>

---

## Why `Chat = Mouse` Matters

Most creative AI tools trap you in either a **closed web canvas** (great visual tweaking, zero automation) or a **blind chat prompt** (automated, zero direct manipulation). Craft Flow gives both you and your AI Agent **100% parity over the exact same local project state**:

- **Drive headlessly from chat**: Ask Antigravity to extract layers, move/scale objects by pixel offset, edit SVG headlines via a compact, bounded semantic manifest (never dumping multi-MB base64 into context), render 2.5D parallax MP4s, score with Lyria 3.5, voice with Gemini 3.8 TTS, and stitch with FFmpeg.
- **Take over with your mouse anytime**: Calling `open_studio` refreshes the live side pane in-place; drag layers at 60fps, paint inpaint masks, rotate Blueprint furniture, or click **Send to Agent** to pass your exact selected layer back into the conversation.
- **Safe concurrent human + agent editing**: Cross-process project locks, optimistic revision checks (`expectedRev` on `edit_svg`, `configRev` on API settings), strict managed-project SVG isolation, and per-image `data-cf-asset-sha` SHA-256 verification protect local work from silent overwrites or cross-project bleed.

---

## 12 Studio Modules &amp; AI-Native Tools

Craft Flow exposes **26 model-visible MCP tools** (+ 24 app-only UI bridge tools) covering the entire Google Flow stack plus open extensions:

| Group | Rail Label (EN / 中文) | Module | Engine | Key Capabilities | MCP Tools |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Core** | Extract / 拆图层 (`RGBA`) | **Image Extract** | Nano Banana 3 | 2–6 pixel-aligned RGBA layers, 3D Explode, per-layer Prompt edit, 2K/4K/8K alpha upscale, mask inpaint, Outpaint, Crop, Polish | `extract_layers`, `update_layers`, `edit_layer`, `add_layer`, `polish_project` |
| **Core** | SVG / 改矢量 (`SVG`) | **SVG Editor** | NB3 `SVG_LAYERING` | Text/image → editable SVG, auto `<defs>/<use>` unwrap, double-click live `<text>`, CSS filters, AI edit on embedded `<image>`, bounded semantic inspect | `generate_layered_svg`, `inspect_svg`, `edit_svg` |
| **Core** | Refs / 参考库 (`14×`) | **Ingredients** | Multi-Ref (up to 14) | Global Character / Product / Style reference library auto-injected across all NB3 modules | `manage_ingredients` |
| **NB3** | 2.5D / 视差片 (`2.5D`) | **2.5D Parallax** | Layers + FFmpeg | Reuse Extract layers for 60fps live preview + headless 30/60fps MP4 (`orbit` / `dolly-in` / `pan` / `float` / `reveal`) | `render_parallax` |
| **NB3** | Collage / 多图拼 (`MIX`) | **Collage** | Batch Cutout + Polish | Batch-import local images, auto RGBA foreground cutout, free placement + 1-click Polish lighting fusion | `create_collage` |
| **NB3** | Stickers / 贴纸组 (`PNG`) | **Sticker Maker** | Native RGBA + Slicer | Die-cut white, holographic, hand-drawn, 3D vinyl, or clean RGBA sheets auto-sliced into individual PNGs | `create_stickers` |
| **NB3** | Brush / 涂鸦画 (`INK`) | **Image Brush** | Sketch-to-Image | Multi-color freehand sketch canvas (blank or over base photo) rendered by NB3 | `run_image_brush` |
| **NB3** | Type / 材质字 (`TYPE`) | **Form Fill** | Sculpted Typography | Sculpt exact text out of physical objects/materials (tomatoes, amber glass, porcelain, chrome) with dark/paper/transparent bg | `create_form_fill` |
| **NB3** | Room / 改空间 (`PLAN`) | **Blueprint** | 2D Floorplan ↔ 3D | Vision-extract draggable/rotatable 2D room layout → re-render 3D room matching new furniture plan | `blueprint_studio` |
| **Film** | Video / 生视频 (`VID`) | **Video Studio** | Gemini Omni 1.2 Flash / Kinetic / Veo | Default official `gemini-omni-1.2-flash` AI video (3–15s, 360p–4K, native stereo audio, start/end frames, up to 6 Ingredients, multi-turn Extend &amp; Conversational Edit) + local Kinetic &amp; Vertex Veo 3.1 GA | `generate_video` |
| **Film** | Audio / 配乐音 (`WAV`) | **Audio Studio** | Lyria 3.5 + 3.8 TTS | Native Lyria 3.5 instrumental MP3 BGM + Gemini 3.8 Flash TTS WAV across 8 voices | `generate_audio` |
| **Film** | Scenes / 剪成片 (`CUT`) | **Scene Builder** | FFmpeg Compositor + Timed Captions | Multi-clip video/still timeline with per-clip In/Out trimming, native clip audio crossfades, BGM + voiceover mixing, Gemini 3.8 Flash `.srt` transcription &amp; styled caption burn-in → final MP4 | `build_scene_timeline`, `caption_video`, `export_project` |
| **Ext** | Flows / 工作流 (`PLAZA`) | **Flows &amp; Plaza** | Open Flow Packs | Browse/install 8 launch Plaza packs, import GitHub/local folders, auto-generated forms, pin to rail, scaffold new tools via chat | `list_workflows`, `run_flow_pack`, `create_flow_pack`, `manage_flow_packs` |

*(Plus `open_studio` and `get_studio_state` for live side-pane sync and full state inspection.)*

---

## Open Workflow Plaza (`Flow Packs`)

Craft Flow is an extensible **Flow Studio**. Anyone — or any AI Agent — can create a reusable Flow Pack in a single folder (`~/.craft-flow/workflows/<slug>/` or `<workspace>/.craft-flow/workflows/<slug>/`) and immediately get an auto-generated Obsidian Atelier UI form, rail pinning, and MCP agent execution.

### 8 Launch Plaza Packs

| ID | Name | Level | Category | What It Does |
| :--- | :--- | :---: | :--- | :--- |
| `naked-eye-3d` | **Naked-Eye 3D Pop-Out** | `L2 Official` | 3D Effects | Reuses Extract layers (or auto-extracts) to break foreground subjects outside a 3D frame with cast shadow + 30fps sway MP4. |
| `ecommerce-studio` | **Product Studio Swap** | `L1 Declarative` | E-Commerce | Isolates commercial products onto RGBA, swaps to studio pedestal/lighting backdrop, and runs contact-shadow Polish. |
| `xhs-vertical-cover` | **XHS 3:4 Editable Cover** | `L1 Declarative` | Publishing | Generates 3:4 vertical editable layered SVG covers (hand-drawn / editorial / Swiss presets) ready for double-click text edits. |
| `mini-city-diorama` | **Mini City 3D Diorama** | `L1 Declarative` | 3D Effects | Generates a multi-layer isometric miniature city diorama from any city name + renders an orbiting 2.5D MP4. |
| `old-photo-revive` | **Old Photo 2.5D Revive** | `L1 Declarative` | Film | Restores clarity into 2K RGBA layers + gentle breathing 2.5D motion MP4 + optional Lyria nostalgic piano score. |
| `formfill-title-intro` | **3D Sculpted Title Intro** | `L1 Declarative` | Film | Sculpts headline text out of physical materials (`Form Fill`) + renders a 16:9 kinetic push-in title MP4 + optional score. |
| `x-article-cover` | **Editorial 5:2 Cover** | `L1 Declarative` | Publishing | One-click 5:2 / 16:9 editable layered SVG article cover + optional Polish lighting cohesion. |
| `sticker-to-reel` | **Sticker Promo Reel** | `L1 Declarative` | Social | Cross-module showcase: RGBA sticker sheet → auto-slice → Lyria 3.5 BGM → stitched Scene Builder MP4 reel. |

---

## One-Click Install &amp; Setup

> Requires **Node.js &gt;= 20**. Pre-built `dist/` artifacts are completely self-contained (zero runtime `node_modules`).

### Local Prerequisites Matrix

| Runtime Layer | What Works | Install Command |
| :--- | :--- | :--- |
| **Node.js &gt;= 20** *(Required)* | Full MCP App UI, Workflow Plaza, L1 declarative Flow Packs *(each pack inherits the media prerequisites of the primitives it invokes — e.g. Pillow/FFmpeg/Chrome for Polish, Parallax, or SVG-to-Polish)*, Ingredients, interactive SVG Editor (`<text>` / CSS / AI `<image>`), Image Brush, Form Fill, Lyria 3.5 BGM &amp; Gemini 3.8 TTS | `brew install node` / nvm |
| **+ Python 3 &amp; Pillow &gt;= 9.1** | Headless Extract composite previews/exports &amp; Polish, Sticker auto-slicing, Blueprint 2D diagrams, 2.5D Parallax &amp; `naked-eye-3d` L2 rendering | `pip3 install -U pillow` |
| **+ FFmpeg (+ ffprobe)** | Gemini Omni 1.2 Flash / custom Veo 1-frame decode verification, 2.5D Parallax MP4, Kinetic Video, Scene Builder timeline trimming &amp; audio mixing, L2 scripted video verification, and all `video_mp4` exports | `brew install ffmpeg` |
| **+ Chrome / Chromium** *(Optional)* | Server-side headless SVG → PNG raster previews &amp; exports (interactive in-pane SVG editing works without headless Chrome) | System Google Chrome |

### Option 1 · One-Command Installer (Recommended)

```bash
git clone https://github.com/ZSeven-W/craft-flow.git
bash ./craft-flow/install.sh
```

Management flags (run from the parent directory where `craft-flow` was cloned, or run `bash ./install.sh ...` inside `craft-flow`):

Check installation status, dependencies & strict validation:
```bash
bash ./craft-flow/install.sh --status
```

Remove plugin bundle (preserves saved projects & workflows):
```bash
bash ./craft-flow/install.sh --uninstall
```

Remove plugin bundle and purge local `plugin_data`:
```bash
bash ./craft-flow/install.sh --uninstall --purge-data
```

### Option 2 · Direct Antigravity CLI

```bash
agy plugin validate ./craft-flow --strict
agy plugin install ./craft-flow
```

### Option 3 · One-Sentence AI Agent Install

Tell Antigravity, Claude Code, or Codex:

> Read and follow `docs/INSTALL_AGENT.md` to validate and install Craft Flow into Antigravity for me.

See [docs/INSTALL_AGENT.md](./docs/INSTALL_AGENT.md).

### Option 4 · Developer Build from Source

```bash
cd craft-flow
npm install
npm run build
bash ./install.sh
```

### 10-Second Auth Setup (API Key or Official Google OAuth)

1. Open **Craft Flow** from Antigravity's side pane **`+` → `Craft Flow`** (or fullscreen sidebar).
2. Click **Configure Key / Login** in the top-right header and pick either official authentication path:
   - **Option 1 — Standard `GEMINI_API_KEY`** (fastest start): enter one key (or auto-detect from `GEMINI_API_KEY` / `GOOGLE_API_KEY` / `~/.baoyu-skills/.env` / `~/.gemini/.env` / `~/.env`). Unlocks **Nano Banana 3** (images / layers / SVG / 8K upscale), **Gemini Omni 1.2 Flash** (3–15s AI video with native stereo audio, start/end frames, Ingredients, Extend &amp; Edit), **Lyria 3.5** (BGM), **Gemini 3.8 TTS** (voiceover), and **Gemini 3.8 Flash** (`.srt` timed captions).
   - **Option 2 — Keyless Google OAuth Login (Vertex AI ADC)**: click **Browser Login Google (ADC)** in Settings (or run `gcloud auth application-default login`), set your GCP `Vertex Project ID` (auto-detected from ADC/gcloud when available), and switch auth mode to **Google OAuth (Vertex AI)** (or leave on **Auto** with no API key). Uses official OAuth2 Bearer tokens (zero cookies, zero scraping) and natively unlocks **Vertex AI Veo 3.1 GA** (`veo-3.1-generate-001` / `veo-3.1-fast-generate-001`) in addition to NB3, Omni 1.2 Flash, Lyria, and TTS!
   - **Custom HTTPS Gateways &amp; Concurrency**: You may set a custom Gemini-compatible **HTTPS** `Base URL` (non-local plain `http://` is blocked fail-closed; loopback `127.0.0.1` / `localhost` is permitted for local dev proxies). Updating a key pins the active gateway so later `.env` changes cannot silently reroute credentials, and Settings saves are guarded by `configRev` + cross-process locks. *(Retired Gemini API `veo-3.1-*-preview` defaults and discontinued OpenAI Sora are not bundled.)*

---

## 30-Second Starter Prompts

Copy-paste any of these straight into Antigravity chat to feel `Chat = Mouse` immediately:

1. **Extract + Naked-Eye 3D Pop-Out**:
   > Use Craft Flow to extract RGBA layers from `hero.png`, then run the `naked-eye-3d` Flow Pack (`warm-comic`, `popScale: 1.24`) to export both a pop-out poster PNG and a 30fps motion MP4.
2. **Editable Cover + Live Text Tweak**:
   > Install `xhs-vertical-cover` from Craft Flow's Workflow Plaza, generate a 3:4 editable layered SVG cover titled "AI Studio Field Guide", and open it in the side pane so I can tweak the typography.
3. **Create Your Own Custom Tool in One Sentence**:
   > Use Craft Flow's `create_flow_pack` to create a reusable Level 1 workflow called `vintage-polaroid` pinned to the left rail that extracts layers and applies a warm film Polish pass.

---

## Build Your Own Flow Pack

Drop a folder with a single `flow.json` into `~/.craft-flow/workflows/<slug>/` — **zero frontend code required**:

```json
{
  "schemaVersion": 1,
  "id": "warm-poster-polish",
  "name": "Warm Poster",
  "zhName": "暖调海报精修",
  "badge": "POST",
  "runtime": "declarative",
  "inputs": [
    { "id": "headline", "label": "Headline", "type": "text", "required": true, "default": "CRAFT FLOW" }
  ],
  "steps": [
    { "id": "svg", "action": "nb3.svg", "args": { "prompt": "Minimal warm cream Swiss poster with headline '{{inputs.headline}}'", "aspectRatio": "16:9" } },
    { "id": "pol", "action": "nb3.polish", "args": { "prompt": "Subtle warm paper grain and sunlight caustics" } }
  ],
  "nextModule": "svg"
}
```

Need custom Python or Node.js pixel math (like Naked-Eye 3D or lenticular interlacing)? Set `"runtime": "script"`, `"entry": "run.py"`, and optionally declare `"preSteps"` to reuse NB3 extraction before your script runs.

Full schema, all 11 built-in primitives, security trust model, and Plaza submission checklist: **[docs/FLOW_PACK_AUTHORING.md](./docs/FLOW_PACK_AUTHORING.md)**.

---

## Local Storage, Limits &amp; Troubleshooting

- **Local Data Paths**:
  - Projects, API settings (`0600`), Ingredients, and L2 Trust Ledger: `~/.gemini/antigravity/plugin_data/craft-flow/` *(configurable via `--data-dir` or `CRAFT_FLOW_DATA_DIR`; note that installed `mcp_config.json` passes `--data-dir` explicitly, which takes precedence over `CRAFT_FLOW_DATA_DIR`. Requires a standard local hardlink-capable filesystem such as APFS / ext4 / NTFS for crash-safe atomic locks and project commits; FAT/exFAT or legacy network shares without hardlinks fail closed with `UNSUPPORTED_STORAGE`)*
  - User-installed &amp; custom Flow Packs: `~/.craft-flow/workflows/` (and `<workspace>/.craft-flow/workflows/`)
- **Transport &amp; File Limits**:
  - On-disk SVG projects up to **128 MB**; wire payloads stay within a **7.5 MB** MCP Stdio budget via automatic per-image dehydration backed by SHA-256 (`data-cf-asset-sha`) integrity verification.
  - Inline side-pane uploads and individual embedded SVG rasters are capped at **6 MB** (to stay safely inside MCP Stdio's 10 MiB frame limit). For larger local images, pass the local file path or use the built-in directory scanner for zero-copy loading.
- **Quick FAQ**:
  - *macOS Dock launch fails to find `node`?* — Re-run `bash ./install.sh`; it writes your verified absolute `node` (`>= 20`) path into the installed `mcp_config.json` while keeping the repo config portable.
  - *UI still shows an older build after upgrading?* — Close the existing Craft Flow tab once and re-open **`+` → `Craft Flow`** so Antigravity loads the updated `dist/app.html`.
  - *Need to export a WebM or QuickTime video clip as `.mp4`?* — Install FFmpeg (`brew install ffmpeg`); `export_project(kind: "video_mp4")` verifies MP4 container compatibility + 1-frame decode and auto-transcodes valid non-MP4 clips to H.264/AAC MP4 (rejecting audio-only or truncated files).

---

## Sibling Plugins &amp; License

- **Sibling Antigravity Plugin**: **Craft Loupe** — native MCP App visual review lightbox, side-by-side blind compare, split curtain, and redline box annotations.
- **License**: **[MIT](./LICENSE)** © 2026 [Fini Yang](https://finiyang.com)
