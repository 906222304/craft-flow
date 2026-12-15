# Craft Flow

**English** · [简体中文](docs/README.zh-CN.md)　|　[Creative tools and gallery](docs/CREATIVE_TOOLS.md) · [Build a workflow](docs/FLOW_PACK_AUTHORING.md)

**Create images and videos in Antigravity with your own Google Flow credits.** Sign in to Google in your usual Chrome window. Write a prompt, check the price and confirm in Craft Flow. Imported images become layers and videos become timeline clips. No API key or Chrome extension is required for this workflow.

**[Download Craft Flow 0.3.6 for Mac](https://github.com/ZSeven-W/craft-flow/releases/download/v0.3.6/Craft-Flow-0.3.6-Mac.zip)** · [Mac setup](docs/FLOW_QUICKSTART.md) · [Windows x64 preview guide](docs/WINDOWS_QUICKSTART.md) · [Mac release and checksums](https://github.com/ZSeven-W/craft-flow/releases/tag/v0.3.6)

![A blue paper sailboat and the Google Flow price check in Craft Flow. The account and price are examples.](docs/hero-preview.png)

## Choose your installer

Use [Antigravity App 2.34.0 or later](https://antigravity.google/docs/mcp-apps/), regular Google Chrome and an [eligible Google Flow account](https://support.google.com/flow/answer/16353333?hl=en). Google requires a verified age of at least 18 and a supported region. Some features require a subscription. The IDE and CLI alone do not display the interactive panel.

| Platform | Installer | Before you start |
| --- | --- | --- |
| Mac | [Download 0.3.6 ZIP](https://github.com/ZSeven-W/craft-flow/releases/download/v0.3.6/Craft-Flow-0.3.6-Mac.zip) · [Setup and removal](docs/FLOW_QUICKSTART.md) | Connecting Chrome requires Accessibility access for Antigravity. The app can use its bundled Node.js. English or Simplified Chinese works best for Chrome and Flow controls. |
| Windows x64 | [Download 0.3.5 preview ZIP](https://github.com/ZSeven-W/craft-flow/releases/download/v0.3.5/Craft-Flow-0.3.5-Windows-x64-preview.zip) · [Setup](docs/WINDOWS_QUICKSTART.md) · [Checklist](docs/WINDOWS_VERIFY.md) | Testing only. Both helpers are unsigned. Live sign-in, credit spending and automatic imports need Windows device testing. If blocked, stop and keep security protections enabled. |

1. Extract the ZIP for your platform. Locate the entire `craft-flow` folder containing `plugin.json`. Before upgrading, finish pending imports and back up the old folder outside the plugins directory. Keep your existing plugin data directory.
2. On Mac, press **⇧⌘G** in Finder and paste `~/.gemini/config/plugins/`. On Windows, paste `%USERPROFILE%\.gemini\config\plugins\` into File Explorer. Create any missing folders.
3. Copy the whole `craft-flow` folder there. Avoid nesting two copies. In Antigravity, open **Plugins → Craft Flow → Google Flow**. After an upgrade, wait for jobs to finish, restart Craft Flow’s **studio** service and reopen the panel.

[Download the offline Mac demo](https://github.com/ZSeven-W/craft-flow/releases/download/v0.3.6/Craft-Flow-Mac.html) and open it in your browser to see a sample image and a separate eight-second video with sound. The demo includes a Chinese setup walkthrough.

## Check a price without spending credits

1. **Connect a project.** Bring an existing Flow project’s library to the front of Chrome and choose **Connect current project** in Craft Flow. For a new account, choose **Sign in to Flow with Google**. Complete verification and welcome prompts yourself. Check the avatar before choosing **Confirm account and create project**.
2. **Check credits.** Verify the email and project in the panel. Choose **Image**, enter “A blue origami sailboat in shallow water, seashells lit by the morning sun” and click **Check credits**. This selects the model and one output. You can stop here.
3. **Decide whether to generate.** Check the settings and [credit cost](https://support.google.com/flow/answer/16526234?hl=en). Choose **Confirm generation** once within two minutes. Keep the panel open and the Chrome project tab selected in a window that is not minimized. Craft Flow tries to import the original from your system Downloads folder. Website changes, verification prompts or download settings may interrupt it.

[See the price check](docs/screenshots/en-flow-price.png) · [See account switching](docs/screenshots/en-flow-accounts.png) · Screenshots use example accounts and prices.

**Switch Gmail accounts.** Keep one project selected per Chrome window. Choose **Switch account → Refresh list** or **Add account** to sign in yourself. Check the price again after switching. If no balance appears, check your avatar on Flow.

**Recover queued work.** Resume checks in the same local project within 30 minutes of submission. For up to 7 days, use **Find completed work** with the original account and project. Recovery never submits a new generation. If names overlap or a download fails, download the original yourself and drag it into the panel. Resolve the single pending import before switching accounts or generating again. Clearing the local record leaves the job running on Flow.

## What uses Flow credits?

| Workflow | Cost and requirements |
| --- | --- |
| Image or video in the Google Flow panel | The selected Google Flow account supplies the credits. Review the quote before confirming. |
| Automated layer extraction, SVG generation, Omni API and music | Configure a Gemini API key or Vertex AI under **Settings**. These providers bill separately. The chat tool `generate_video` does not use Flow credits. |
| Arrange layers, edit SVG text or trim existing clips | Local operations. Rendering and export may require FFmpeg or Python. |

See [12 creative modules, 8 workflows and examples](docs/CREATIVE_TOOLS.md) for dependencies and billing. When using Kinetic for local motion, supply a starting image or usable layers. Without them, a prompt may trigger an image API request.

## Permissions and privacy

- Craft Flow operates visible Flow controls in Chrome. On Mac, Accessibility lets Antigravity control other apps. The Windows preview uses UI Automation. You can also download originals yourself and drag them into the panel.
- Complete sign-in and verification on Google’s page. Craft Flow checks the displayed email and balance without reading passwords or cookies. Submission sends your prompt to Flow. Imports match new filenames in Downloads for up to 60 seconds.
- The local list keeps a masked address, email hash and last project path for up to 10 recent accounts. Forget saved projects from the panel. Optional API keys saved in Settings go into a local configuration file. Keep it private and run only external scripts you trust.

[Installation and development](docs/INSTALL_AGENT.md) · [Report an issue](https://github.com/ZSeven-W/craft-flow/issues) · [MIT license](LICENSE)

Include your OS, Chrome, Antigravity and Craft Flow versions, the step that failed and whether credits were spent. Redact emails, project links and credentials. Craft Flow is an independent plugin unaffiliated with Google.
