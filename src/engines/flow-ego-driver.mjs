// Direct Google Flow driver for Ego-lite using the `ego-browser` CLI.
// Reuses the user's logged-in Ego-lite browser profile and TaskSpaces without
// requiring macOS Accessibility permissions or Chrome.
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
const SPACE_NAME = "Craft Flow";

export function findEgoBrowser() {
  const candidates = [
    process.env.CRAFT_FLOW_EGO_BROWSER,
    path.join(os.homedir(), ".local", "bin", "ego-browser"),
    "/opt/homebrew/bin/ego-browser",
    "/usr/local/bin/ego-browser",
  ].filter(Boolean);
  for (const cand of candidates) {
    try {
      fs.accessSync(cand, fs.constants.X_OK);
      if (fs.statSync(cand).isFile()) return cand;
    } catch {}
  }
  return null;
}

function parseEgoOutput(stdout) {
  const lines = String(stdout || "").trim().split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    if (line.startsWith("__CF_JSON__:")) {
      return JSON.parse(line.slice("__CF_JSON__:".length));
    }
  }
  throw new Error("ego-browser returned no structured result");
}

function makeSpaceHelper() {
  return `
    async function openOrCreateSpace(name) {
      const spaces = await listTaskSpaces();
      const entry = spaces.find((s) => s.name === name);
      if (!entry) return await createTaskSpace(name);
      if (entry.ownership === "user") return await claimTaskSpace(name);
      if (entry.ownership === "agentDelegatedToUser") return await takeOverTaskSpace(name);
      return await useTaskSpace(name);
    }
    async function openSpaceIfExists(refOrName) {
      const spaces = await listTaskSpaces();
      const entry = typeof refOrName === "number"
        ? spaces.find((s) => s.id === refOrName)
        : spaces.find((s) => s.name === refOrName);
      if (!entry) return null;
      if (entry.ownership === "user") return await claimTaskSpace(entry.name || entry.id);
      if (entry.ownership === "agentDelegatedToUser") return await takeOverTaskSpace(entry.name || entry.id);
      return await useTaskSpace(entry.name || entry.id);
    }
    async function findFlowTabs(projectRe, homeRe, includeHome = false) {
      const spaces = await listTaskSpaces();
      const found = [];
      for (const s of spaces) {
        if (s.ownership === "agentDelegatedToUser") continue;
        // Strictly stay inside the dedicated Craft Flow space so existing user
        // TaskSpaces are never claimed or touched.
        if (s.name !== ${JSON.stringify(SPACE_NAME)}) continue;
        let task;
        try {
          task = s.ownership === "user"
            ? await claimTaskSpace(s.name || s.id)
            : await useTaskSpace(s.name || s.id);
        } catch { continue; }
        let tabs;
        try { tabs = await task.tabs(); } catch { continue; }
        for (const t of tabs) {
          const u = String(t.url || "");
          const isProject = projectRe.test(u);
          const isHome = homeRe.test(u);
          if (isProject || (includeHome && isHome)) {
            found.push({
              spaceId: s.id,
              spaceName: s.name || "",
              spaceOwnership: s.ownership,
              label: t.label,
              targetId: t.targetId,
              title: t.title || "",
              url: u,
              active: Boolean(t.active),
              isProject,
              isHome,
            });
          }
        }
      }
      return found;
    }
  `;
}

export async function defaultRunEgoScript(script, signal, { timeoutMs = 45_000, egoBin = findEgoBrowser() } = {}) {
  if (!egoBin) fail("CONNECT");
  signal?.throwIfAborted();
  const { stdout, stderr } = await execFileAsync(egoBin, ["nodejs", "-e", script], {
    timeout: timeoutMs,
    maxBuffer: 4 * 1024 * 1024,
    signal,
    env: { ...process.env, PATH: getEnhancedPath() },
  });
  // ego-browser nodejs emits console.log output on stderr.
  return parseEgoOutput(`${stdout || ""}\n${stderr || ""}`);
}

export function createEgoFlowDriver({
  execScript = defaultRunEgoScript,
  getBinary = findEgoBrowser,
  spaceName = SPACE_NAME,
} = {}) {
  const canonical = (u) => canonicalProject(u);

  async function support(signal) {
    const bin = getBinary();
    if (!bin) return "chrome";
    try {
      signal?.throwIfAborted();
      const res = await execScript(`
        const spaces = await listTaskSpaces();
        console.log("__CF_JSON__:" + JSON.stringify({ ok: true, count: spaces.length }));
      `, signal, { timeoutMs: 8_000, egoBin: bin });
      return res?.ok ? "ready" : "unavailable";
    } catch {
      signal?.throwIfAborted();
      return "unavailable";
    }
  }

  async function open(settings, url = FLOW_HOME, _background = false) {
    if (settings) return;
    const target = url === FLOW_HOME ? FLOW_HOME : canonical(url);
    if (!target) fail("CHANGED");
    await execScript(`
      ${makeSpaceHelper()}
      const task = await openOrCreateSpace(${JSON.stringify(spaceName)});
      const tabs = await task.tabs();
      const existing = tabs.find((t) => String(t.url || "").startsWith("https://flow.google.com/"));
      if (existing?.label) {
        const p = task.page(existing.label);
        await p.goto(${JSON.stringify(target)});
      } else {
        const p = task.page("p1");
        await p.goto(${JSON.stringify(target)});
      }
      console.log("__CF_JSON__:" + JSON.stringify({ opened: true }));
    `, undefined, { timeoutMs: 25_000 });
  }

  function makeRef(tab) {
    const cleanUrl = canonical(tab.url) || tab.url;
    return {
      pid: tab.spaceId,
      window: String(tab.spaceId),
      doc: tab.label || tab.targetId,
      url: cleanUrl,
      spaceId: tab.spaceId,
      spaceName: tab.spaceName,
      label: tab.label,
      browser: "ego-lite",
    };
  }

  async function run(payload, signal) {
    const op = payload?.op;
    if (op === "support") {
      return { mac: await support(signal) };
    }
    if (op === "background") {
      return { done: true };
    }
    if (op === "wakeQueue") {
      return { raised: false, deferred: false };
    }
    if (op === "window") {
      const targetUrl = payload.url && canonical(payload.url) ? canonical(payload.url) : FLOW_HOME;
      const res = await execScript(`
        ${makeSpaceHelper()}
        const task = await openOrCreateSpace(${JSON.stringify(spaceName)});
        const tabs = await task.tabs();
        let pageLabel = "p1";
        const match = tabs.find((t) => String(t.url || "").startsWith("https://flow.google.com/"));
        if (match?.label) pageLabel = match.label;
        else if (tabs.length && tabs[0].label) pageLabel = tabs[0].label;
        const page = task.page(pageLabel);
        const cur = await page.url().catch(() => "");
        if (!cur || cur === "about:blank" || cur === "chrome://newtab/" || !cur.startsWith("https://flow.google.com/")) {
          await page.goto(${JSON.stringify(targetUrl)});
        }
        console.log("__CF_JSON__:" + JSON.stringify({
          target: { pid: task.spaceId, window: String(task.spaceId), label: pageLabel, browser: "ego-lite" }
        }));
      `, signal, { timeoutMs: 25_000 });
      return res;
    }
    if (op === "accounts") {
      const res = await execScript(`
        ${makeSpaceHelper()}
        const projectRe = new RegExp(${JSON.stringify(PROJECT_URL_RE.source)});
        const homeRe = new RegExp(${JSON.stringify(HOME_URL_RE.source)});
        const found = await findFlowTabs(projectRe, homeRe, false);
        const refs = found.slice(0, 10).map((t) => ({
          url: t.url.replace(/\\/$/, ""),
          doc: t.label || t.targetId,
          window: String(t.spaceId),
          pid: t.spaceId,
          spaceId: t.spaceId,
          spaceName: t.spaceName,
          label: t.label,
          browser: "ego-lite",
        }));
        console.log("__CF_JSON__:" + JSON.stringify({ refs, incomplete: found.length > 10 }));
      `, signal, { timeoutMs: 20_000 });
      return res;
    }
    if (op === "find") {
      const targetUrl = canonical(payload.url);
      if (!targetUrl) fail("CHANGED");
      const res = await execScript(`
        ${makeSpaceHelper()}
        const projectRe = new RegExp(${JSON.stringify(PROJECT_URL_RE.source)});
        const homeRe = new RegExp(${JSON.stringify(HOME_URL_RE.source)});
        const target = ${JSON.stringify(targetUrl)};
        const found = await findFlowTabs(projectRe, homeRe, false);
        const matches = found.filter((t) => t.url.replace(/\\/$/, "") === target);
        if (!matches.length) {
          console.log("__CF_JSON__:" + JSON.stringify({ missing: true }));
        } else if (matches.length > 1) {
          console.log("__CF_JSON__:" + JSON.stringify({ error: "MULTIPLE" }));
        } else {
          const t = matches[0];
          const task = await openSpaceIfExists(t.spaceId);
          const page = task.page(t.label);
          const result = await page.evaluate(${JSON.stringify(buildFlowPageScript({ ...payload, url: targetUrl }))});
          console.log("__CF_JSON__:" + JSON.stringify({ tab: t, result }));
        }
      `, signal, { timeoutMs: 25_000 });
      if (res.error) fail(res.error);
      if (res.missing) return { missing: true };
      if (res.result?.error) fail(res.result.error);
      return {
        ref: { ...makeRef(res.tab), title: res.result.title, layout: res.result.layout },
        items: res.result.items || [],
        pending: res.result.pending || 0,
      };
    }
    if (op === "useWindow" || op === "connect") {
      const includeHome = op === "useWindow";
      const res = await execScript(`
        ${makeSpaceHelper()}
        const projectRe = new RegExp(${JSON.stringify(PROJECT_URL_RE.source)});
        const homeRe = new RegExp(${JSON.stringify(HOME_URL_RE.source)});
        const found = await findFlowTabs(projectRe, homeRe, ${JSON.stringify(includeHome)});
        if (!found.length) {
          console.log("__CF_JSON__:" + JSON.stringify({ error: ${JSON.stringify(includeHome ? "HOME" : "CONNECT")} }));
        } else {
          // Prefer an active tab, then the Craft Flow space, then any matching Flow project tab.
          const picked = found.find((t) => t.active && t.isProject)
            || found.find((t) => t.spaceName === ${JSON.stringify(spaceName)} && t.isProject)
            || found.find((t) => t.isProject)
            || found.find((t) => t.active)
            || found[0];
          if (${JSON.stringify(includeHome)}) {
            console.log("__CF_JSON__:" + JSON.stringify({
              target: { pid: picked.spaceId, window: String(picked.spaceId), label: picked.label, browser: "ego-lite" }
            }));
          } else {
            const task = await openSpaceIfExists(picked.spaceId);
            const page = task.page(picked.label);
            const result = await page.evaluate(${JSON.stringify(buildFlowPageScript(payload))});
            console.log("__CF_JSON__:" + JSON.stringify({ tab: picked, result }));
          }
        }
      `, signal, { timeoutMs: 25_000 });
      if (res.error) fail(res.error);
      if (includeHome) return res;
      if (res.result?.error) fail(res.result.error);
      return {
        ref: { ...makeRef(res.tab), title: res.result.title, layout: res.result.layout },
        items: res.result.items || [],
        pending: res.result.pending || 0,
      };
    }

    // All remaining ops target an explicit `target` or `ref`.
    const spaceId = payload.target?.pid ?? payload.ref?.spaceId ?? payload.ref?.pid;
    const label = payload.target?.label ?? payload.ref?.label ?? payload.ref?.doc;
    if (spaceId === undefined || !label) fail(payload.ref ? "CHANGED" : "WINDOW");

    if (op === "show") {
      const res = await execScript(`
        ${makeSpaceHelper()}
        const task = await openSpaceIfExists(${JSON.stringify(spaceId)});
        if (!task) { console.log("__CF_JSON__:" + JSON.stringify({ shown: false })); }
        else {
          const tabs = await task.tabs();
          const t = tabs.find((x) => x.label === ${JSON.stringify(label)});
          console.log("__CF_JSON__:" + JSON.stringify({ shown: Boolean(t) }));
        }
      `, signal, { timeoutMs: 15_000 });
      return res;
    }

    if (op === "download" && payload.outputPath) {
      const pageScript = buildFlowPageScript(payload);
      const res = await execScript(`
        ${makeSpaceHelper()}
        const task = await openSpaceIfExists(${JSON.stringify(spaceId)});
        if (!task) { console.log("__CF_JSON__:" + JSON.stringify({ error: "CLOSED" })); }
        else {
          const page = task.page(${JSON.stringify(label)});
          const dlPromise = page.waitForEvent("download", { timeout: 60_000 });
          const result = await page.evaluate(${JSON.stringify(pageScript)});
          if (result?.error) {
            console.log("__CF_JSON__:" + JSON.stringify({ result }));
          } else {
            const dl = await dlPromise;
            await dl.saveAs(${JSON.stringify(payload.outputPath)});
            console.log("__CF_JSON__:" + JSON.stringify({ result: { downloaded: true, savedDirect: true, filename: dl.suggestedFilename() } }));
          }
        }
      `, signal, { timeoutMs: 75_000 });
      if (res.error) fail(res.error);
      if (res.result?.error) fail(res.result.error);
      return res.result;
    }

    const pageScript = buildFlowPageScript(op === "submit" ? { ...payload, trustedClick: true } : payload);
    const timeoutMs = op === "submit" || op === "quote" ? 45_000 : 25_000;
    const res = await execScript(`
      ${makeSpaceHelper()}
      const task = await openSpaceIfExists(${JSON.stringify(spaceId)});
      if (!task) { console.log("__CF_JSON__:" + JSON.stringify({ error: "CLOSED" })); }
      else {
        const tabs = await task.tabs();
        const t = tabs.find((x) => x.label === ${JSON.stringify(label)});
        if (!t) { console.log("__CF_JSON__:" + JSON.stringify({ error: "CLOSED" })); }
        else {
          const page = task.page(${JSON.stringify(label)});
          const result = await page.evaluate(${JSON.stringify(pageScript)});
          if (result?.needsTrustedClick && result.ariaLabel) {
            try {
              const sel = "loc=css:button[aria-label=" + JSON.stringify(result.ariaLabel) + "]";
              await page.click(sel);
              console.log("__CF_JSON__:" + JSON.stringify({ tab: { ...t, spaceId: ${JSON.stringify(spaceId)}, spaceName: task.name }, result: { submitted: true, items: result.items } }));
            } catch {
              console.log("__CF_JSON__:" + JSON.stringify({ error: "UNCERTAIN" }));
            }
          } else {
            console.log("__CF_JSON__:" + JSON.stringify({ tab: { ...t, spaceId: ${JSON.stringify(spaceId)}, spaceName: task.name }, result }));
          }
        }
      }
    `, signal, { timeoutMs });

    if (res.error) fail(res.error);
    if (res.result?.error) fail(res.result.error);
    if (op === "follow") {
      if (res.result?.waiting || res.result?.homeDoc) return res.result;
      return {
        ref: { ...makeRef(res.tab), title: res.result.title, layout: res.result.layout },
        items: res.result.items || [],
        pending: res.result.pending || 0,
      };
    }
    if (op === "account") {
      return {
        account: res.result.account,
        ref: { ...makeRef(res.tab), title: res.result.title, layout: res.result.layout },
        items: res.result.items || [],
        pending: res.result.pending || 0,
      };
    }
    return res.result;
  }

  return { support, run, open, supportsDirectDownload: true };
}
