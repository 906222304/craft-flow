// Direct Google Flow driver for Microsoft Edge using the `agent-browser` CLI.
// Uses a dedicated session (`craft-flow-edge`) so it never touches other agents'
// sessions. Attaches to a running Edge CDP port when available (via
// CRAFT_FLOW_EDGE_CDP or Edge's DevToolsActivePort), or launches Edge with a
// persistent profile under DATA_DIR/edge-profile.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { buildFlowPageScript, HOME_URL_RE, PROJECT_URL_RE } from "./flow-dom-adapter.mjs";
import { failFlow as fail } from "./flow-mac.mjs";
import { canonicalProject } from "./flow-mac-start.mjs";
import { getEnhancedPath } from "./runtime-env.mjs";

const execFileAsync = promisify(execFile);
const FLOW_HOME = "https://flow.google.com/";
const DEFAULT_SESSION = "craft-flow-edge";

const EDGE_PATHS = [
  process.env.CRAFT_FLOW_EDGE_PATH,
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/microsoft-edge",
].filter(Boolean);

export function findEdgeExecutable() {
  for (const cand of EDGE_PATHS) {
    try {
      fs.accessSync(cand, fs.constants.X_OK);
      if (fs.statSync(cand).isFile()) return cand;
    } catch {}
  }
  return null;
}

export function findAgentBrowser() {
  const pathDirs = String(getEnhancedPath() || "").split(path.delimiter).filter(Boolean);
  const candidates = [
    process.env.CRAFT_FLOW_AGENT_BROWSER,
    ...pathDirs.map((d) => path.join(d, "agent-browser")),
    "/opt/homebrew/bin/agent-browser",
    "/usr/local/bin/agent-browser",
  ].filter(Boolean);
  for (const cand of candidates) {
    try {
      fs.accessSync(cand, fs.constants.X_OK);
      if (fs.statSync(cand).isFile()) return cand;
    } catch {}
  }
  return null;
}

export function detectEdgeCdpTarget() {
  if (process.env.CRAFT_FLOW_EDGE_CDP?.trim()) {
    return process.env.CRAFT_FLOW_EDGE_CDP.trim();
  }
  const portFiles = [
    path.join(os.homedir(), "Library", "Application Support", "Microsoft Edge", "DevToolsActivePort"),
    path.join(os.homedir(), ".config", "microsoft-edge", "DevToolsActivePort"),
  ];
  for (const file of portFiles) {
    try {
      const lines = fs.readFileSync(file, "utf8").trim().split(/\r?\n/);
      const port = Number(lines[0]);
      const wsPath = (lines[1] || "").trim();
      if (Number.isInteger(port) && port > 0 && port < 65536) {
        if (wsPath.startsWith("/")) return `ws://127.0.0.1:${port}${wsPath}`;
        return String(port);
      }
    } catch {}
  }
  return null;
}

function unwrapAgentJson(stdout) {
  const raw = String(stdout || "").trim();
  if (!raw) return null;
  const parsed = JSON.parse(raw);
  if (parsed && typeof parsed === "object" && "success" in parsed) {
    if (!parsed.success) {
      throw new Error(parsed.error || "agent-browser command failed");
    }
    return parsed.data;
  }
  return parsed;
}

export async function defaultExecAgentBrowser(args, { stdin, timeoutMs = 40_000, signal, bin = findAgentBrowser() } = {}) {
  if (!bin) fail("CONNECT");
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const child = execFile(bin, args, {
      timeout: timeoutMs,
      maxBuffer: 4 * 1024 * 1024,
      signal,
      env: { ...process.env, PATH: getEnhancedPath() },
    }, (error, stdout, stderr) => {
      if (error) {
        reject(Object.assign(error, { stderr: String(stderr || "") }));
        return;
      }
      resolve(String(stdout || ""));
    });
    if (stdin !== undefined) {
      child.stdin?.on("error", () => {});
      child.stdin?.end(stdin);
    }
  });
}

export function createEdgeFlowDriver({
  dataDir,
  session = DEFAULT_SESSION,
  execCli = defaultExecAgentBrowser,
  getEdgeBin = findEdgeExecutable,
  getCliBin = findAgentBrowser,
  detectCdp = detectEdgeCdpTarget,
} = {}) {
  const profileDir = dataDir ? path.join(dataDir, "edge-profile") : null;
  const canonical = (u) => canonicalProject(u);

  const baseArgs = () => ["--session", session];

  async function hasLiveSession(signal) {
    try {
      const out = await execCli([...baseArgs(), "get", "cdp-url", "--json"], { timeoutMs: 5_000, signal });
      const data = unwrapAgentJson(out);
      return Boolean(data?.cdpUrl || data?.url || (typeof data === "string" && data.includes("ws")));
    } catch {
      signal?.throwIfAborted();
      return false;
    }
  }

  async function ensureAttached(signal, { launchUrl = null } = {}) {
    if (await hasLiveSession(signal)) return true;
    const cdp = detectCdp();
    if (cdp) {
      try {
        await execCli([...baseArgs(), "connect", cdp, "--json"], { timeoutMs: 8_000, signal });
        return true;
      } catch {
        signal?.throwIfAborted();
      }
    }
    if (!launchUrl) return false;
    const edgeBin = getEdgeBin();
    if (!edgeBin) fail("CONNECT");
    const launchArgs = [
      ...baseArgs(),
      "--executable-path", edgeBin,
      "--headed",
    ];
    if (profileDir) {
      fs.mkdirSync(profileDir, { recursive: true, mode: 0o700 });
      launchArgs.push("--profile", profileDir);
    }
    launchArgs.push("open", launchUrl, "--json");
    await execCli(launchArgs, { timeoutMs: 25_000, signal });
    return true;
  }

  async function listTabs(signal) {
    const out = await execCli([...baseArgs(), "tab", "--json"], { timeoutMs: 8_000, signal });
    const data = unwrapAgentJson(out);
    const tabs = Array.isArray(data) ? data : (Array.isArray(data?.tabs) ? data.tabs : []);
    return tabs.map((t) => ({
      id: String(t.tabId ?? t.id ?? t.index ?? ""),
      url: String(t.url || ""),
      title: String(t.title || ""),
      active: Boolean(t.active || t.current),
    })).filter((t) => t.id);
  }

  async function selectTab(id, signal) {
    await execCli([...baseArgs(), "tab", id, "--json"], { timeoutMs: 8_000, signal });
  }

  async function evalScript(script, signal, timeoutMs = 35_000) {
    const out = await execCli([...baseArgs(), "eval", "--stdin", "--json"], { stdin: script, timeoutMs, signal });
    const data = unwrapAgentJson(out);
    if (data && typeof data === "object" && "result" in data) return data.result;
    return data;
  }

  async function support(signal) {
    if (!getEdgeBin() || !getCliBin()) return "chrome";
    if (await hasLiveSession(signal)) return "ready";
    if (detectCdp()) return "ready";
    // Edge + agent-browser are installed and can launch a dedicated Edge window on demand.
    return "ready";
  }

  async function open(settings, url = FLOW_HOME, _background = false) {
    if (settings) return;
    const target = url === FLOW_HOME ? FLOW_HOME : canonical(url);
    if (!target) fail("CHANGED");
    const attached = await ensureAttached(undefined, { launchUrl: target });
    if (!attached) fail("CONNECT");
    const tabs = await listTabs();
    const existing = tabs.find((t) => t.url.startsWith("https://flow.google.com/"));
    if (existing) {
      await selectTab(existing.id);
      if (canonical(existing.url) !== canonical(target)) {
        await execCli([...baseArgs(), "open", target, "--json"], { timeoutMs: 25_000 });
      }
    } else {
      await execCli([...baseArgs(), "tab", "new", target, "--json"], { timeoutMs: 25_000 });
    }
  }

  function makeRef(tab) {
    return {
      pid: 1,
      window: session,
      doc: tab.id,
      url: canonical(tab.url) || tab.url,
      tabId: tab.id,
      browser: "edge",
    };
  }

  async function run(payload, signal) {
    const op = payload?.op;
    if (op === "support") return { mac: await support(signal) };
    if (op === "background") return { done: true };
    if (op === "wakeQueue") return { raised: false, deferred: false };

    if (op === "window") {
      const targetUrl = payload.url && canonical(payload.url) ? canonical(payload.url) : FLOW_HOME;
      await ensureAttached(signal, { launchUrl: targetUrl });
      const tabs = await listTabs(signal);
      let tab = tabs.find((t) => t.url.startsWith("https://flow.google.com/")) || tabs.find((t) => t.active) || tabs[0];
      if (!tab) {
        await execCli([...baseArgs(), "open", targetUrl, "--json"], { timeoutMs: 25_000, signal });
        const after = await listTabs(signal);
        tab = after[0];
      } else if (!tab.url.startsWith("https://flow.google.com/")) {
        await selectTab(tab.id, signal);
        await execCli([...baseArgs(), "open", targetUrl, "--json"], { timeoutMs: 25_000, signal });
      }
      return { target: { pid: 1, window: session, tabId: tab?.id || "t1", browser: "edge" } };
    }

    const attached = await ensureAttached(signal);
    if (!attached) {
      if (op === "accounts") return { refs: [] };
      if (op === "find") return { missing: true };
      fail("CONNECT");
    }

    if (op === "accounts") {
      const tabs = await listTabs(signal);
      const found = tabs.filter((t) => PROJECT_URL_RE.test(t.url));
      return {
        refs: found.slice(0, 10).map((t) => ({
          url: canonical(t.url),
          doc: t.id,
          window: session,
          pid: 1,
          tabId: t.id,
          browser: "edge",
        })),
        incomplete: found.length > 10,
      };
    }

    if (op === "find") {
      const targetUrl = canonical(payload.url);
      if (!targetUrl) fail("CHANGED");
      const tabs = await listTabs(signal);
      const matches = tabs.filter((t) => canonical(t.url) === targetUrl);
      if (!matches.length) return { missing: true };
      if (matches.length > 1) fail("MULTIPLE");
      const tab = matches[0];
      await selectTab(tab.id, signal);
      const result = await evalScript(buildFlowPageScript({ ...payload, url: targetUrl }), signal);
      if (result?.error) fail(result.error);
      return {
        ref: { ...makeRef(tab), title: result.title, layout: result.layout },
        items: result.items || [],
        pending: result.pending || 0,
      };
    }

    if (op === "useWindow" || op === "connect") {
      const includeHome = op === "useWindow";
      const tabs = await listTabs(signal);
      const candidates = tabs.filter((t) => PROJECT_URL_RE.test(t.url) || (includeHome && HOME_URL_RE.test(t.url)));
      if (!candidates.length) fail(includeHome ? "HOME" : "CONNECT");
      const tab = candidates.find((t) => t.active && PROJECT_URL_RE.test(t.url))
        || candidates.find((t) => PROJECT_URL_RE.test(t.url))
        || candidates.find((t) => t.active)
        || candidates[0];
      if (includeHome) {
        return { target: { pid: 1, window: session, tabId: tab.id, browser: "edge" } };
      }
      await selectTab(tab.id, signal);
      const result = await evalScript(buildFlowPageScript(payload), signal);
      if (result?.error) fail(result.error);
      return {
        ref: { ...makeRef(tab), title: result.title, layout: result.layout },
        items: result.items || [],
        pending: result.pending || 0,
      };
    }

    const tabId = payload.target?.tabId ?? payload.ref?.tabId ?? payload.ref?.doc;
    if (!tabId) fail(payload.ref ? "CHANGED" : "WINDOW");
    const tabs = await listTabs(signal);
    const tab = tabs.find((t) => t.id === tabId);
    if (!tab) fail("CLOSED");

    if (op === "show") {
      await selectTab(tab.id, signal);
      return { shown: true };
    }

    await selectTab(tab.id, signal);
    const timeoutMs = op === "submit" || op === "quote" ? 45_000 : 25_000;
    const result = await evalScript(
      buildFlowPageScript(op === "submit" ? { ...payload, trustedClick: true } : payload),
      signal,
      timeoutMs,
    );
    if (result?.error) fail(result.error);
    if (result?.needsTrustedClick && result.ariaLabel) {
      try {
        await execCli([...baseArgs(), "click", `button[aria-label=${JSON.stringify(result.ariaLabel)}]`, "--json"], { timeoutMs: 15_000, signal });
        return { submitted: true, items: result.items };
      } catch {
        fail("UNCERTAIN");
      }
    }

    if (op === "follow") {
      if (result?.waiting || result?.homeDoc) return result;
      return {
        ref: { ...makeRef(tab), title: result.title, layout: result.layout },
        items: result.items || [],
        pending: result.pending || 0,
      };
    }
    if (op === "account") {
      return {
        account: result.account,
        ref: { ...makeRef(tab), title: result.title, layout: result.layout },
        items: result.items || [],
        pending: result.pending || 0,
      };
    }
    return result;
  }

  return { support, run, open };
}
