---
name: craft-flow
description: >-
  Complete AI-Native Google Flow creative studio inside Antigravity. Drive all
  12 modules headlessly from chat or interactively in the side pane: RGBA Image
  Extract + 3D Explode + Outpaint/Crop, Editable Layered SVG (<text>/style/
  embedded image AI edits), 14-image Ingredients/Characters library, 2.5D
  Parallax MP4, Collage, Sticker Maker (auto-sliced RGBA), Image Brush, Form
  Fill sculpted typography, Blueprint 2D-floorplan room redesign, Lyria 3.5 BGM
  & Gemini 3.8 TTS Audio, Gemini Omni 1.2 Flash native AI Video (3-15s + stereo
  audio, start/end frames, Ingredients, Extend & Conversational Edit) plus
  Kinetic & custom Veo, trimmable Scene Builder MP4 timeline stitching, and the
  Open Flow Packs workflow ecosystem (built-in Naked-Eye 3D pop-out + custom
  Level 1 declarative / Level 2 script workflows).
---

# Craft Flow — Complete 12-Module AI-Native Creative Studio

Use the `craft-flow_studio` MCP server whenever the user wants to create,
decompose, edit, animate, score, or assemble visual and video assets with
complete **Chat = Mouse** parity.

## Tool Map Across All 12 Modules

### Core Editing & Consistency
- `open_studio`: Open or **live-refresh** the side pane in-place (`mode`,
  `projectId`, `workflowId`, `flowsTab`, `openAudit`, `explodeMode`, `compareMode`).
- `get_studio_state`: Read current project layers, compact SVG manifest, active
  Ingredients, installed Flow Pack IDs, API status, and local runtime health.
- `extract_layers` / `update_layers` (strict target validation; explicit
  `layerId`/`layerName`/`layerIndex` mismatches fail safely instead of modifying
  the wrong layer) / `edit_layer` (`prompt_edit`, `upscale` 2K/4K/8K, `cutout`,
  `inpaint` with `maskPath`/`maskDataUrl`, `outpaint`, `crop`, `replace`,
  `revert`) / `add_layer`.
- `generate_layered_svg` / `inspect_svg` (always use instead of `read_file` on
  multi-MB SVGs) / `edit_svg` (live `<text>`, styles, CSS filters, transforms,
  `writeBack`, or `editEmbeddedImage` AI edits on SVG `<image>` layers).
- `manage_ingredients`: Maintain up to 14 active Character/Product/Style
  reference images (`list`, `add`, `toggle`, `update`, `remove`, `clear_active`)
  automatically injected across all generation tools.

### Specialized Nano Banana 3 Flow Tools
- `render_parallax`: Turn Extract RGBA layers into a 30/60fps 2.5D Parallax MP4
  preserving rotation, flip, grading, and feather transforms.
- `create_collage`: Batch auto-cutout multiple local images onto one canvas +
  1-click Polish lighting harmonization.
- `create_stickers`: Generate native RGBA die-cut sticker sheets and auto-slice
  every sticker into an individual trimmed PNG.
- `create_form_fill`: Sculpt exact text out of physical objects/materials.
- `run_image_brush`: Sketch/doodle-to-image generation & editing.
- `blueprint_studio`: Extract editable 2D room floorplan (`analyze`) and
  re-render the 3D room after moving/rotating furniture (`render`).

### Film & Audio Studio
- `generate_audio`: `kind="music"` (Lyria 3.5 BGM MP3) or `kind="tts"` (Gemini
  3.8 Flash TTS WAV across 8 voices).
- `generate_video`: Default `omni` (**Gemini Omni 1.2 Flash** via Gemini
  Interactions API on standard `GEMINI_API_KEY` — supports `operation="generate"`
  for 3–15s AI video with synchronized native stereo audio up to 4K,
  start/end frame interpolation, and up to 6 active Ingredients; plus
  `operation="extend"` for 3–10s multi-turn video continuation and
  `operation="edit"` for conversational video editing via `clipId` /
  `previousInteractionId` or local `sourceVideoPath`). Also supports `kinetic`
  (free local 2.5D/Ken Burns MP4), opt-in `veo` (custom enterprise Veo gateway),
  and `auto`.
- `build_scene_timeline`: Stitch video/image clips with per-clip `trimStart` /
  `trimEnd` trimming, native clip stereo audio preservation & crossfades + mix
  BGM and TTS narration into a publication-ready MP4.
- `caption_video`: Transcribe video/audio speech into timestamped SubRip `.srt`
  via `gemini-3.8-flash` (`action="transcribe"`), burn styled CJK+Latin
  captions (`pill` / `outline` / `editorial`) into any MP4 (`action="burn"`),
  or run both in one step (`action="auto"`).
- `polish_project` & `export_project`: Headless Polish lighting fusion and
  export (`composite_png`, `all_layers`, `svg`, `svg_png`, `stickers_dir`,
  `video_mp4`, `audio`).

### Open Workflow Ecosystem ("Flow Packs" — Extensible & Agent-Authorable)
- `list_workflows`: Discover built-in Flow Packs (`naked-eye-3d`, `x-article-cover`,
  `sticker-to-reel`) plus user (`~/.craft-flow/workflows/<slug>/`) and workspace
  (`<cwd>/.craft-flow/workflows/<slug>/`) extensions.
- `run_flow_pack`: Execute any Flow Pack (`workflowId`, `inputs`, optional
  `projectId`). Passing an explicit `projectId` targets that project directly;
  otherwise packs default to `projectScope="new"` so running a pack never wipes
  an active project's layers (`naked-eye-3d` uses `projectScope="active"` when
  reusing current Extract layers).
- `create_flow_pack`: **"对话即造工具"** — scaffold a brand-new Level 1
  (`flow.json` chaining the 11 verified built-in primitives) or Level 2
  (`flow.json` + `run.py`/`run.mjs` with optional `preSteps`) workflow pack.
  Existing user Flow Packs are protected against accidental overwrite unless
  `overwrite: true` is explicitly passed. Newly created Level 2 scripts start
  **untrusted** until the user approves them in the UI.
- `manage_flow_packs`: Browse the curated Workflow Plaza (`browse_plaza`),
  install from Plaza / HTTPS GitHub URL / local folder (`install`; requires
  `overwrite: true` to replace an already-installed local pack), inspect all
  pack files & whole-directory SHA-256 tree digest (`inspect_source`, with
  `fullText: true` for large >48 KB files), uninstall (`uninstall`), pin/unpin
  (`pin`/`unpin`), or revoke script trust (`untrust`).

## Guardrails & Operational Best Practices
1. **UI-Only Trust Gate for External Level 2 Scripts**: Agents **cannot** approve
   or self-trust external Level 2 scripts. Untrusted packs containing binary
   files are blocked from trust, and packs with text files > 48 KB require
   loading full un-truncated text in the audit modal before trust. When
   `run_flow_pack` returns `needsUserTrust: true`, immediately call
   `open_studio({ mode: "flows", workflowId, openAudit: true })` and ask the user
   to inspect all files in the Source Audit modal and click **"确认信任"**, then
   retry once approved.
2. **Check Active Ingredients Before Generating**: Active Ingredients are
   automatically injected into NB3 image/SVG calls and affect both visual style
   and token/payload size. Call `manage_ingredients({ action: "list" })` first
   when starting an unrelated visual direction so old character refs don't bleed
   into new scenes.
3. **Long-Running Tasks (Video / SVG / Multi-Step Packs)**: `generate_video`
   (custom Veo up to ~6 min), `generate_layered_svg`, and multi-step Flow Packs
   can take 30–300 seconds. **Never duplicate-invoke** while waiting, as cloud
   video jobs incur per-job billing.
4. **Soft Handoff to Sibling Plugin Craft Loupe (`craft-loupe_loupe`)**:
   Whenever a Craft Flow run outputs **2 or more visual candidates** (e.g.,
   sliced stickers, extracted layers, before/after Polish comparison, or
   multiple Flow Pack variations) and `craft-loupe_loupe` (`open_review`) is
   available in the session, offer or call `open_review` with those exact output
   file paths so the user can blind-compare, split-curtain inspect, or draw
   redline feedback boxes before the next Craft Flow edit pass.

## The AI-Native Co-Pilot Loop
1. **Inspect** (`get_studio_state` / `inspect_svg` / `manage_ingredients list`).
2. **Execute** via semantic tools above.
3. **Visually self-verify** returned `previewPath` / `polishedPath` via `read_file`
   (or hand off multiple candidates to `craft-loupe_loupe`'s `open_review`).
4. **Live-sync the side pane** by finishing with `open_studio({ projectId, mode })`.
