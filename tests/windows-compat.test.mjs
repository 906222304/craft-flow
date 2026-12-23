import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseWindowsProxyServer, matchesWindowsProxyOverride } from "../src/engines/http.mjs";
import { buildGcloudCommand } from "../src/engines/vertex-auth.mjs";
import { evaluateBudgetGate, validateReferenceImages, createFlowAgent, diffSingleNewImage } from "../src/engines/flow-agent.mjs";
import { createWindowsFlowDriver } from "../src/engines/flow-windows.mjs";
import { windowsClient } from "../src/engines/flow-windows-client.mjs";
import { readImageDimensions } from "../src/engines/png-inspect.mjs";
import { failFlow } from "../src/engines/flow-mac.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

test("parseWindowsProxyServer handles host:port, http URL, protocol map and rejects https/SOCKS", () => {
  assert.equal(parseWindowsProxyServer("127.0.0.1:7890"), "http://127.0.0.1:7890");
  assert.equal(parseWindowsProxyServer("http://127.0.0.1:7890"), "http://127.0.0.1:7890");
  assert.equal(parseWindowsProxyServer("https://proxy.corp.local:8443/path"), "");
  assert.equal(
    parseWindowsProxyServer("http=127.0.0.1:7890;https=https://proxy.corp.local:8443"),
    "http://127.0.0.1:7890"
  );
  assert.equal(
    parseWindowsProxyServer("http=127.0.0.1:7890;https=127.0.0.1:7891;ftp=127.0.0.1:2121"),
    "http://127.0.0.1:7891"
  );
  assert.equal(parseWindowsProxyServer("http=127.0.0.1:7890;socks=127.0.0.1:1080"), "http://127.0.0.1:7890");
  assert.equal(parseWindowsProxyServer("socks=127.0.0.1:1080"), "");
  assert.equal(parseWindowsProxyServer("socks5://127.0.0.1:1080"), "");
  assert.equal(parseWindowsProxyServer(""), "");
});

test("matchesWindowsProxyOverride handles <local>, wildcards, scheme/port and exact hosts", () => {
  const rules = "http://localhost:8080;127.0.0.1:7890;127.*;*.corp.local;<local>";
  assert.equal(matchesWindowsProxyOverride("intranet", rules), true);
  assert.equal(matchesWindowsProxyOverride("localhost", rules), true);
  assert.equal(matchesWindowsProxyOverride("127.0.0.1", rules), true);
  assert.equal(matchesWindowsProxyOverride("api.corp.local", rules), true);
  assert.equal(matchesWindowsProxyOverride("generativelanguage.googleapis.com", rules), false);
  assert.equal(matchesWindowsProxyOverride("example.com", ""), false);
});

test("buildGcloudCommand wraps .cmd safely with outer quotes on win32 and rejects unsafe inputs", (t) => {
  const winCmd = buildGcloudCommand(
    "C:\\Program Files (x86)\\Google\\Cloud SDK\\google-cloud-sdk\\bin\\gcloud.cmd",
    ["auth", "application-default", "print-access-token"],
    "win32"
  );
  assert.equal(winCmd.windowsVerbatimArguments, true);
  assert.deepEqual(winCmd.args.slice(0, 3), ["/d", "/s", "/c"]);
  assert.equal(
    winCmd.args[3],
    '""C:\\Program Files (x86)\\Google\\Cloud SDK\\google-cloud-sdk\\bin\\gcloud.cmd" auth application-default print-access-token"'
  );

  const unixCmd = buildGcloudCommand("/usr/bin/gcloud", ["auth", "application-default", "login"], "darwin");
  assert.equal(unixCmd.windowsVerbatimArguments, false);
  assert.equal(unixCmd.cmd, "/usr/bin/gcloud");

  assert.throws(() => buildGcloudCommand("gcloud.cmd", ["auth", "login & calc"], "win32"), /Invalid gcloud CLI argument/);
  for (const badPath of ["C:\\a&b\\gcloud.cmd", "C:\\a|b\\gcloud.cmd", "C:\\a%TEMP%\\gcloud.cmd", "C:\\a^b\\gcloud.cmd", 'C:\\a"b\\gcloud.cmd']) {
    assert.throws(() => buildGcloudCommand(badPath, ["auth", "login"], "win32"), /Invalid gcloud executable path/);
  }

  if (process.platform === "win32") {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cf gcloud space "));
    t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
    const fixture = path.join(tmp, "fake gcloud.cmd");
    fs.writeFileSync(fixture, "@echo off\r\necho OK:%1:%2\r\n", "utf8");
    const spec = buildGcloudCommand(fixture, ["auth", "print-access-token"], "win32");
    const out = execFileSync(spec.cmd, spec.args, {
      encoding: "utf8",
      timeout: 10_000,
      windowsHide: true,
      windowsVerbatimArguments: spec.windowsVerbatimArguments,
    }).trim();
    assert.equal(out, "OK:auth:print-access-token");
  }
});

test("naked-eye-3d load_font returns a real TrueType font on Windows", { skip: process.platform !== "win32" }, () => {
  const runPy = path.join(root, "src", "workflows", "naked-eye-3d", "run.py");
  const py = process.env.CRAFT_FLOW_PYTHON || "python";
  const code = [
    "import importlib.util, sys",
    `spec = importlib.util.spec_from_file_location("ne3d", ${JSON.stringify(runPy)})`,
    "mod = importlib.util.module_from_spec(spec)",
    "spec.loader.exec_module(mod)",
    "font = mod.load_font(36)",
    "print(type(font).__name__, getattr(font, 'path', ''))",
  ].join("\n");
  const out = execFileSync(py, ["-B", "-c", code], { encoding: "utf8", timeout: 10_000, windowsHide: true }).trim();
  assert.match(out, /^FreeTypeFont /);
  assert.match(out, /Windows\/Fonts/i);
});

test("evaluateBudgetGate enforces strict maxCredits ceiling and dryRun", () => {
  assert.deepEqual(evaluateBudgetGate({ credits: 0, maxCredits: 0, dryRun: true }), { action: "quoted", reason: "dry_run" });
  assert.deepEqual(evaluateBudgetGate({ credits: 0, maxCredits: 0, dryRun: false }), { action: "submit", reason: "within_budget" });
  assert.deepEqual(evaluateBudgetGate({ credits: 5, maxCredits: 0, dryRun: false }), { action: "approval_required", reason: "exceeds_max_credits" });
  assert.deepEqual(evaluateBudgetGate({ credits: 5, maxCredits: 10, dryRun: false }), { action: "submit", reason: "within_budget" });
  assert.deepEqual(evaluateBudgetGate({ credits: -1, maxCredits: 10, dryRun: false }), { action: "approval_required", reason: "unreadable_credits" });
  assert.deepEqual(evaluateBudgetGate({ credits: undefined, maxCredits: 10, dryRun: false }), { action: "approval_required", reason: "unreadable_credits" });
});

test("validateReferenceImages enforces count, extension, existence, and magic bytes", (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cf-refs-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const validPng = path.join(tmp, "ok.png");
  fs.writeFileSync(validPng, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]));
  assert.deepEqual(validateReferenceImages([validPng]), [validPng]);
  assert.throws(() => validateReferenceImages([validPng, validPng, validPng, validPng, validPng]), /最多支持 4 张/);
  const fakePng = path.join(tmp, "fake.png");
  fs.writeFileSync(fakePng, Buffer.from("not-an-image"));
  assert.throws(() => validateReferenceImages([fakePng]), /文件头校验失败/);
  assert.throws(() => validateReferenceImages([path.join(tmp, "missing.png")]), /找不到参考图/);
});

test("createFlowAgent auto-exits /chat/new and hard-stops when quote exceeds maxCredits", async () => {
  const calls = [];
  const fakeDriver = {
    async run(q) {
      calls.push(q.op);
      if (q.op === "listAll") {
        return {
          windows: [{
            pid: 123,
            window: "456",
            doc: "1.2",
            url: "https://flow.google.com/u/1/project/01234567-89ab-cdef-0123-456789abcdef/chat/new",
            front: true,
            minimized: false,
            inChat: true,
            isProject: false,
          }],
        };
      }
      if (q.op === "exitChat") {
        return { window: { pid: 123, window: "456", doc: "1.3", url: "https://flow.google.com/u/1/project/01234567-89ab-cdef-0123-456789abcdef" } };
      }
      if (q.op === "show") return { shown: true };
      if (q.op === "connect") {
        return { ref: { pid: 123, window: "456", doc: "1.3", url: "https://flow.google.com/u/1/project/01234567-89ab-cdef-0123-456789abcdef", title: "Test", layout: "chats" }, items: [], pending: 0 };
      }
      if (q.op === "account") {
        return { ref: { pid: 123, window: "456", doc: "1.3", url: "https://flow.google.com/u/1/project/01234567-89ab-cdef-0123-456789abcdef", title: "Test", layout: "chats" }, account: { email: "u@example.com", credits: 1000 }, items: [] };
      }
      if (q.op === "quote") {
        return { credits: 20, details: "Nano Banana 3 · 1:1", settings: ["1:1 头像", "2K"], direct: "image" };
      }
      throw new Error("Unexpected op: " + q.op);
    },
    async open() {},
  };
  const agent = createFlowAgent({ driver: fakeDriver, sleep: async () => {} });
  const res = await agent.runAgentFlowImage({ prompt: "test", aspectRatio: "1:1", maxCredits: 0 });
  assert.equal(res.status, "approval_required");
  assert.equal(res.credits, 20);
  assert.ok(calls.includes("exitChat"));
  assert.ok(!calls.includes("submit"));
  assert.ok(!calls.includes("uploadRef"));
});

test("createFlowAgent refreshes status baseline after uploadRef and passes allowRefs on submit", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cf-ref-submit-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const validPng = path.join(tmp, "ref.png");
  fs.writeFileSync(validPng, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]));
  const ref = { pid: 123, window: "456", doc: "1.3", url: "https://flow.google.com/u/1/project/01234567-89ab-cdef-0123-456789abcdef", title: "Test", layout: "chats" };
  const postUploadItems = [{ mode: "image", title: "Uploaded Ref" }];
  const calls = [];
  let submitPayload = null;
  let statusCalls = 0;
  const fakeDriver = {
    async run(q) {
      calls.push(q.op);
      if (q.op === "listAll") {
        return { windows: [{ ...ref, front: true, minimized: false, inChat: false, isProject: true }] };
      }
      if (q.op === "show") return { shown: true };
      if (q.op === "connect") return { ref, items: [], pending: 0 };
      if (q.op === "account") return { ref, account: { email: "u@example.com", credits: 1000 }, items: [] };
      if (q.op === "quote") return { credits: 0, details: "Nano Banana 3 · 2K · 1:1", settings: ["2K", "1:1"], direct: "image" };
      if (q.op === "uploadRef") return { uploaded: true };
      if (q.op === "status") {
        statusCalls += 1;
        return { items: postUploadItems, pending: 0 };
      }
      if (q.op === "submit") {
        submitPayload = q;
        return { submitted: true, items: postUploadItems };
      }
      if (q.op === "wait") {
        return { items: [...postUploadItems, { mode: "image", title: "Generated C0" }], pending: 0 };
      }
      if (q.op === "download") return { downloaded: true };
      throw new Error("Unexpected op: " + q.op);
    },
    watch(_title, file) {
      return {
        result: Promise.resolve().then(() => {
          fs.writeFileSync(file, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 8, 0, 0, 0, 8, 0, 8, 2, 0, 0, 0]));
        }),
        cancel() {},
      };
    },
    async open() {},
  };
  const outPath = path.join(tmp, "out.png");
  const agent = createFlowAgent({ driver: fakeDriver, sleep: async () => {} });
  const res = await agent.runAgentFlowImage({
    prompt: "test prompt",
    referenceImages: [validPng],
    aspectRatio: "1:1",
    resolution: "2K",
    maxCredits: 0,
    outputPath: outPath,
  });
  assert.equal(res.status, "completed");
  assert.equal(res.title, "Generated C0");
  assert.ok(calls.indexOf("uploadRef") < calls.indexOf("status"));
  assert.ok(calls.indexOf("status") < calls.indexOf("submit"));
  assert.ok(statusCalls >= 2);
  assert.equal(submitPayload.allowRefs, true);
  assert.deepEqual(submitPayload.before, postUploadItems);
  assert.ok(fs.existsSync(outPath));
});

test("createFlowAgent returns site_error without retrying submit when Flow shows siteNotice", async () => {
  const ref = { pid: 123, window: "456", doc: "1.3", url: "https://flow.google.com/u/1/project/01234567-89ab-cdef-0123-456789abcdef", title: "Test", layout: "chats" };
  let submitCount = 0;
  let waitCount = 0;
  const fakeDriver = {
    async run(q) {
      if (q.op === "listAll") return { windows: [{ ...ref, front: true, minimized: false, inChat: false, isProject: true }] };
      if (q.op === "show") return { shown: true };
      if (q.op === "connect") return { ref, items: [], pending: 0 };
      if (q.op === "account") return { ref, account: { email: "u@example.com", credits: 1000 }, items: [] };
      if (q.op === "quote") return { credits: 0, details: "Nano Banana 3 · 2K · 1:1", settings: ["2K", "1:1"], direct: "image" };
      if (q.op === "submit") {
        submitCount += 1;
        return { submitted: true, items: [] };
      }
      if (q.op === "wait") {
        waitCount += 1;
        return { items: [], pending: 0, siteNotice: true };
      }
      throw new Error("Unexpected op: " + q.op);
    },
    async open() {},
  };
  const agent = createFlowAgent({ driver: fakeDriver, sleep: async () => {} });
  const res = await agent.runAgentFlowImage({ prompt: "test prompt", aspectRatio: "1:1", resolution: "2K", maxCredits: 0 });
  assert.equal(res.status, "site_error");
  assert.equal(submitCount, 1);
  assert.equal(waitCount, 2);
});

test("createWindowsFlowDriver uploadRef consents to rights dialog, clicks 添加到提示, and fails if stuck", async () => {
  const url = "https://flow.google.com/u/1/project/01234567-89ab-cdef-0123-456789abcdef";
  const ref = { pid: 123, window: "456", doc: "1.3", url };
  const baseNodes = [
    { id: "r", parent: "", role: "Group", aria: "group", name: "", enabled: true },
    { id: "add", parent: "r", role: "Button", aria: "button", name: "在提示框中添加素材", enabled: true },
  ];
  const popupNodes = [
    ...baseNodes,
    { id: "up", parent: "r", role: "Button", aria: "button", name: "上传媒体", enabled: true },
  ];
  const consentNodes = [
    ...popupNodes,
    { id: "dlg", parent: "r", role: "Window", aria: "dialog", name: "此图片的使用权", enabled: true },
    { id: "ok", parent: "dlg", role: "Button", aria: "button", name: "我同意", enabled: true },
  ];
  const uploadingNodes = [
    ...popupNodes,
    { id: "atp", parent: "r", role: "Button", aria: "button", name: "添加到提示", enabled: false },
  ];
  const readyNodes = [
    ...popupNodes,
    { id: "atp", parent: "r", role: "Button", aria: "button", name: "添加到提示", enabled: true },
  ];
  const steps = [];
  let snapIdx = 0;
  const snapshots = [baseNodes, popupNodes, consentNodes, uploadingNodes, readyNodes, baseNodes];
  const driver = createWindowsFlowDriver({
    sleep: async () => {},
    withClient: async (fn) => fn({
      async call(cmd, ...args) {
        if (cmd === "windows") return { windows: [{ ...ref, front: true, minimized: false }] };
        if (cmd === "show") return { shown: true };
        if (cmd === "snapshot") {
          const nodes = snapshots[Math.min(snapIdx, snapshots.length - 1)];
          snapIdx += 1;
          return { nodes, documentTitle: "Google Flow - Test" };
        }
        if (cmd === "uploadFile") {
          steps.push("uploadFile");
          return { ok: true };
        }
        if (cmd === "action") {
          steps.push(`press:${args[4]}`);
          return { ok: true };
        }
        throw new Error("Unexpected cmd: " + cmd);
      },
    }),
  });
  const res = await driver.run({ op: "uploadRef", ref, filePath: "C:\\tmp\\ref.png" });
  assert.deepEqual(res, { uploaded: true, consented: true, attached: true });
  assert.deepEqual(steps, ["press:add", "uploadFile", "press:ok", "press:atp"]);

  // Stuck consent dialog must fail with UPLOAD instead of claiming uploaded:true
  let stuckSnap = 0;
  const stuckDriver = createWindowsFlowDriver({
    sleep: async () => {},
    withClient: async (fn) => fn({
      async call(cmd, ...args) {
        if (cmd === "windows") return { windows: [{ ...ref, front: true, minimized: false }] };
        if (cmd === "show") return { shown: true };
        if (cmd === "snapshot") {
          const nodes = stuckSnap === 0 ? baseNodes : stuckSnap === 1 ? popupNodes : consentNodes;
          stuckSnap += 1;
          return { nodes, documentTitle: "Google Flow - Test" };
        }
        if (cmd === "uploadFile") return { ok: true };
        if (cmd === "action") return { ok: true };
        throw new Error("Unexpected cmd: " + cmd);
      },
    }),
  });
  await assert.rejects(() => stuckDriver.run({ op: "uploadRef", ref, filePath: "C:\\tmp\\ref.png" }), { macCode: "UPLOAD" });
});

test("createFlowAgent restores minimized Flow window without calling open and retries connect during SPA load", async () => {
  const url = "https://flow.google.com/u/1/project/01234567-89ab-cdef-0123-456789abcdef";
  const ref = { pid: 123, window: "456", doc: "1.3", url, title: "Test", layout: "chats" };
  let minimized = true;
  let connectAttempts = 0;
  let openCalled = false;
  const ops = [];
  const fakeDriver = {
    async open() {
      openCalled = true;
    },
    async run(q) {
      ops.push(q.op);
      if (q.op === "listAll") {
        return { windows: [{ ...ref, front: !minimized, minimized, inChat: false, isProject: true }] };
      }
      if (q.op === "show") {
        minimized = false;
        return { shown: true };
      }
      if (q.op === "connect") {
        connectAttempts += 1;
        if (connectAttempts < 3) {
          throw Object.assign(new Error("PAGE"), { macCode: "PAGE" });
        }
        return { ref, items: [], pending: 0 };
      }
      if (q.op === "account") {
        return { ref, account: { email: "u@example.com", credits: 1000 }, items: [] };
      }
      if (q.op === "quote") {
        return { credits: 0, details: "Nano Banana 3 · 2K · 1:1", settings: ["2K", "1:1"], direct: "image" };
      }
      throw new Error("Unexpected op: " + q.op);
    },
  };
  const agent = createFlowAgent({ driver: fakeDriver, sleep: async () => {} });
  const res = await agent.runAgentFlowImage({ prompt: "test", aspectRatio: "1:1", resolution: "2K", dryRun: true, maxCredits: 0 });
  assert.equal(res.status, "quoted");
  assert.equal(openCalled, false);
  assert.equal(connectAttempts, 3);
  assert.ok(ops.indexOf("show") < ops.indexOf("connect"));
});

test("createWindowsFlowDriver connect with explicit target succeeds when front is false", async () => {
  const url = "https://flow.google.com/u/1/project/01234567-89ab-cdef-0123-456789abcdef";
  const target = { pid: 123, window: "456" };
  const nodes = [
    { id: "r", parent: "", role: "Group", aria: "group", name: "", enabled: true },
    { id: "h1", parent: "r", role: "Text", aria: "heading", name: "Test", heading: true, headingLevel: 1, enabled: true },
    { id: "h2", parent: "r", role: "Text", aria: "heading", name: "所有媒体", heading: true, headingLevel: 2, enabled: true },
    { id: "lm", parent: "r", role: "Hyperlink", aria: "link", name: "所有媒体", enabled: true },
    { id: "lc", parent: "r", role: "Hyperlink", aria: "link", name: "对话", enabled: true },
    { id: "ed", parent: "r", role: "Edit", aria: "textbox", name: "请描述图片内容", enabled: true },
    { id: "rm", parent: "r", role: "Button", aria: "button", name: "移除命令", enabled: true },
    { id: "tr", parent: "r", role: "Button", aria: "button", name: "设置触发器", enabled: true },
    { id: "go", parent: "r", role: "Button", aria: "button", name: "开始生成", enabled: false },
  ];
  const driver = createWindowsFlowDriver({
    sleep: async () => {},
    withClient: async (fn) => fn({
      async call(cmd) {
        if (cmd === "windows") return { windows: [{ ...target, doc: "1.3", url, front: false, minimized: false }] };
        if (cmd === "snapshot") return { nodes, documentTitle: "Google Flow - Test" };
        throw new Error("Unexpected cmd: " + cmd);
      },
    }),
  });
  const res = await driver.run({ op: "connect", target });
  assert.equal(res.ref.pid, 123);
  assert.equal(res.ref.window, "456");
  assert.equal(res.ref.layout, "chats");
});

test("createFlowAgent awaits async driver.watch and handles both savedPath and watcher downloads", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cf-dl-agent-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 8, 0, 0, 0, 8, 0, 8, 2, 0, 0, 0]);
  const ref = { pid: 123, window: "456", doc: "1.3", url: "https://flow.google.com/u/1/project/01234567-89ab-cdef-0123-456789abcdef", title: "Test", layout: "chats" };

  // Case A: Save As dialog returns savedPath directly -> watcher is awaited and cancelled
  let watchAwaited = false;
  let watchCancelled = false;
  let savedFile = null;
  const driverSaveAs = {
    async open() {},
    async watch() {
      await Promise.resolve();
      watchAwaited = true;
      return {
        result: new Promise(() => {}),
        cancel() {
          watchCancelled = true;
        },
      };
    },
    async run(q) {
      if (q.op === "listAll") return { windows: [{ ...ref, front: true, minimized: false, inChat: false, isProject: true }] };
      if (q.op === "show") return { shown: true };
      if (q.op === "connect") return { ref, items: [], pending: 0 };
      if (q.op === "account") return { ref, account: { email: "u@example.com", credits: 1000 }, items: [] };
      if (q.op === "quote") return { credits: 0, details: "Nano Banana 3 · 2K · 1:1", settings: ["2K", "1:1"], direct: "image" };
      if (q.op === "submit") return { submitted: true, items: [] };
      if (q.op === "wait") return { items: [{ mode: "image", title: "Art One" }], pending: 0 };
      if (q.op === "download") {
        assert.ok(watchAwaited, "driver.watch must be awaited before op:download");
        assert.ok(typeof q.saveDir === "string" && fs.existsSync(q.saveDir));
        savedFile = path.join(q.saveDir, "flow_download.png");
        fs.writeFileSync(savedFile, pngBytes);
        return { downloaded: true, savedPath: savedFile };
      }
      throw new Error("Unexpected op: " + q.op);
    },
  };
  const outA = path.join(tmp, "out_a.png");
  const resA = await createFlowAgent({ driver: driverSaveAs, sleep: async () => {} }).runAgentFlowImage({
    prompt: "p",
    aspectRatio: "1:1",
    resolution: "2K",
    maxCredits: 0,
    outputPath: outA,
  });
  assert.equal(resA.status, "completed");
  assert.equal(watchCancelled, true);
  assert.ok(fs.existsSync(outA));

  // Case B: No Save As dialog -> falls back to awaited watcher.result
  const driverDirect = {
    async open() {},
    async watch(_title, file) {
      await Promise.resolve();
      return {
        result: Promise.resolve().then(() => fs.writeFileSync(file, pngBytes)),
        cancel() {},
      };
    },
    async run(q) {
      if (q.op === "listAll") return { windows: [{ ...ref, front: true, minimized: false, inChat: false, isProject: true }] };
      if (q.op === "show") return { shown: true };
      if (q.op === "connect") return { ref, items: [], pending: 0 };
      if (q.op === "account") return { ref, account: { email: "u@example.com", credits: 1000 }, items: [] };
      if (q.op === "quote") return { credits: 0, details: "Nano Banana 3 · 2K · 1:1", settings: ["2K", "1:1"], direct: "image" };
      if (q.op === "submit") return { submitted: true, items: [] };
      if (q.op === "wait") return { items: [{ mode: "image", title: "Art Two" }], pending: 0 };
      if (q.op === "download") return { downloaded: true };
      throw new Error("Unexpected op: " + q.op);
    },
  };
  const outB = path.join(tmp, "out_b.png");
  const resB = await createFlowAgent({ driver: driverDirect, sleep: async () => {} }).runAgentFlowImage({
    prompt: "p",
    aspectRatio: "1:1",
    resolution: "2K",
    maxCredits: 0,
    outputPath: outB,
  });
  assert.equal(resB.status, "completed");
  assert.ok(fs.existsSync(outB));
});

test("createWindowsFlowDriver download with saveDir invokes saveDownload and returns savedPath", async () => {
  const url = "https://flow.google.com/u/1/project/01234567-89ab-cdef-0123-456789abcdef";
  const ref = { pid: 123, window: "456", doc: "1.3", url, title: "Test", layout: "chats" };
  const baseNodes = [
    { id: "r", parent: "", role: "Group", aria: "group", name: "", enabled: true },
    { id: "h1", parent: "r", role: "Text", aria: "heading", name: "Test", heading: true, headingLevel: 1, enabled: true },
    { id: "h2", parent: "r", role: "Text", aria: "heading", name: "所有媒体", heading: true, headingLevel: 2, enabled: true },
    { id: "lm", parent: "r", role: "Hyperlink", aria: "link", name: "所有媒体", enabled: true },
    { id: "lc", parent: "r", role: "Hyperlink", aria: "link", name: "对话", enabled: true },
    { id: "ed", parent: "r", role: "Edit", aria: "textbox", name: "请描述图片内容", enabled: true },
    { id: "rm", parent: "r", role: "Button", aria: "button", name: "移除命令", enabled: true },
    { id: "tr", parent: "r", role: "Button", aria: "button", name: "设置触发器", enabled: true },
    { id: "go", parent: "r", role: "Button", aria: "button", name: "开始生成", enabled: false },
    { id: "tile", parent: "r", role: "Group", aria: "group", name: "RPG town", enabled: true },
    { id: "img", parent: "tile", role: "Image", aria: "img", name: "显示用户图片的图块", enabled: true },
  ];
  const menuNodes = [...baseNodes, { id: "dl", parent: "r", role: "MenuItem", aria: "menuitem", name: "下载", enabled: true }];
  const fmtNodes = [...baseNodes, { id: "f2k", parent: "r", role: "MenuItem", aria: "menuitem", name: "2K", enabled: true }];
  let snapIdx = 0;
  let saveArgs = null;
  const driver = createWindowsFlowDriver({
    sleep: async () => {},
    withClient: async (fn) => fn({
      async call(cmd, ...args) {
        if (cmd === "windows") return { windows: [{ pid: 123, window: "456", doc: "1.3", url, front: true, minimized: false }] };
        if (cmd === "show") return { shown: true };
        if (cmd === "snapshot") {
          const nodes = snapIdx === 0 ? baseNodes : snapIdx === 1 ? menuNodes : fmtNodes;
          snapIdx += 1;
          return { nodes, documentTitle: "Google Flow - Test" };
        }
        if (cmd === "action") return { ok: true };
        if (cmd === "saveDownload") {
          saveArgs = args;
          return { saved: true, dialog: true, path: "C:\\tmp\\flow_download.jpg" };
        }
        throw new Error("Unexpected cmd: " + cmd);
      },
    }),
  });
  const res = await driver.run({ op: "download", ref, title: "RPG town", mode: "image", prefer2k: true, saveDir: "C:\\tmp" });
  assert.deepEqual(res, { downloaded: true, savedPath: "C:\\tmp\\flow_download.jpg" });
  assert.deepEqual(saveArgs, [123, "456", "C:\\tmp", 12000]);
});

test("P0-1: createFlowAgent waits for upload pending===0 and clears composer on pre-submit failure", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cf-p01-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const validPng = path.join(tmp, "ref.png");
  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 8, 0, 0, 0, 8, 8, 2, 0, 0, 0]);
  fs.writeFileSync(validPng, pngBytes);
  const ref = { pid: 123, window: "456", doc: "1.3", url: "https://flow.google.com/u/1/project/01234567-89ab-cdef-0123-456789abcdef", title: "Test", layout: "chats" };

  let statusCount = 0;
  let cleared = 0;
  const driver = {
    async open() {},
    async run(q) {
      if (q.op === "listAll") return { windows: [{ ...ref, front: true, minimized: false, inChat: false, isProject: true }] };
      if (q.op === "show") return { shown: true };
      if (q.op === "connect") return { ref, items: [], pending: 0 };
      if (q.op === "account") return { ref, account: { email: "u@example.com", credits: 1000 }, items: [] };
      if (q.op === "quote") return { credits: 0, details: "Nano Banana 3 · 2K · 1:1", settings: ["2K", "1:1"], direct: "image" };
      if (q.op === "uploadRef") return { uploaded: true };
      if (q.op === "status") {
        statusCount += 1;
        return statusCount <= 2
          ? { items: [], pending: 1 }
          : { items: [{ mode: "image", title: "ref.png" }], pending: 0 };
      }
      if (q.op === "submit") {
        throw Object.assign(new Error("BUSY"), { macCode: "BUSY" });
      }
      if (q.op === "clearComposer") {
        cleared += 1;
        return { cleared: true };
      }
      throw new Error("Unexpected op: " + q.op);
    },
  };
  await assert.rejects(
    () => createFlowAgent({ driver, sleep: async () => {} }).runAgentFlowImage({
      prompt: "test",
      referenceImages: [validPng],
      aspectRatio: "1:1",
      resolution: "2K",
      maxCredits: 0,
    }),
    { macCode: "BUSY" }
  );
  assert.ok(statusCount >= 4, "must wait through pending:1 before submitting");
  assert.equal(cleared, 1, "must clearComposer on pre-submit failure after uploadRef");
});

test("P0-2: uploadRef waits for target filename when 添加到提示 was already enabled", async () => {
  const url = "https://flow.google.com/u/1/project/01234567-89ab-cdef-0123-456789abcdef";
  const ref = { pid: 123, window: "456", doc: "1.3", url };
  const baseNodes = [
    { id: "r", parent: "", role: "Group", aria: "group", name: "", enabled: true },
    { id: "add", parent: "r", role: "Button", aria: "button", name: "在提示框中添加素材", enabled: true },
  ];
  const popupWithOldEnabled = [
    ...baseNodes,
    { id: "up", parent: "r", role: "Button", aria: "button", name: "上传媒体", enabled: true },
    { id: "atp", parent: "r", role: "Button", aria: "button", name: "添加到提示", enabled: true },
    { id: "old", parent: "r", role: "ListItem", aria: "option", name: "ref1.png 图片", enabled: true },
  ];
  const popupStillOld = [...popupWithOldEnabled];
  const popupUploading = [
    ...baseNodes,
    { id: "up", parent: "r", role: "Button", aria: "button", name: "上传媒体", enabled: true },
    { id: "atp", parent: "r", role: "Button", aria: "button", name: "添加到提示", enabled: true },
    { id: "ing", parent: "r", role: "Text", aria: "description", name: "正在上传 ref2.png", enabled: true },
  ];
  const popupNewReady = [
    ...baseNodes,
    { id: "up", parent: "r", role: "Button", aria: "button", name: "上传媒体", enabled: true },
    { id: "atp", parent: "r", role: "Button", aria: "button", name: "添加到提示", enabled: true },
    { id: "new", parent: "r", role: "ListItem", aria: "option", name: "ref2.png 图片", enabled: true },
  ];
  const snaps = [baseNodes, popupWithOldEnabled, popupStillOld, popupUploading, popupNewReady, baseNodes];
  let idx = 0;
  let attachSnap = -1;
  const driver = createWindowsFlowDriver({
    sleep: async () => {},
    withClient: async (fn) => fn({
      async call(cmd, ...args) {
        if (cmd === "windows") return { windows: [{ ...ref, front: true, minimized: false }] };
        if (cmd === "show") return { shown: true };
        if (cmd === "snapshot") return { nodes: snaps[Math.min(idx++, snaps.length - 1)], documentTitle: "Google Flow - Test" };
        if (cmd === "uploadFile") return { ok: true };
        if (cmd === "action") {
          if (args[4] === "atp") attachSnap = idx;
          return { ok: true };
        }
        throw new Error("Unexpected cmd: " + cmd);
      },
    }),
  });
  const res = await driver.run({ op: "uploadRef", ref, filePath: "C:\\tmp\\ref2.png" });
  assert.deepEqual(res, { uploaded: true, attached: true });
  assert.equal(attachSnap, 5, "must not click 添加到提示 until ref2.png finishes uploading");
});

test("P0-3: diffSingleNewImage counts duplicates and download allowNewest picks newest matching tile", async () => {
  assert.equal(
    diffSingleNewImage(
      [{ mode: "image", title: "Same Title" }],
      [{ mode: "image", title: "Same Title" }, { mode: "image", title: "Same Title" }]
    ),
    "Same Title"
  );
  assert.equal(
    diffSingleNewImage(
      [{ mode: "image", title: "Same Title" }],
      [{ mode: "image", title: "Same Title" }]
    ),
    null
  );

  const url = "https://flow.google.com/u/1/project/01234567-89ab-cdef-0123-456789abcdef";
  const ref = { pid: 123, window: "456", doc: "1.3", url, title: "Test", layout: "chats" };
  const baseNodes = [
    { id: "r", parent: "", role: "Group", aria: "group", name: "", enabled: true },
    { id: "h1", parent: "r", role: "Text", aria: "heading", name: "Test", heading: true, headingLevel: 1, enabled: true },
    { id: "h2", parent: "r", role: "Text", aria: "heading", name: "所有媒体", heading: true, headingLevel: 2, enabled: true },
    { id: "lm", parent: "r", role: "Hyperlink", aria: "link", name: "所有媒体", enabled: true },
    { id: "lc", parent: "r", role: "Hyperlink", aria: "link", name: "对话", enabled: true },
    { id: "ed", parent: "r", role: "Edit", aria: "textbox", name: "请描述图片内容", enabled: true },
    { id: "rm", parent: "r", role: "Button", aria: "button", name: "移除命令", enabled: true },
    { id: "tr", parent: "r", role: "Button", aria: "button", name: "设置触发器", enabled: true },
    { id: "go", parent: "r", role: "Button", aria: "button", name: "开始生成", enabled: false },
    { id: "t_new", parent: "r", role: "Group", aria: "group", name: "Same Title", enabled: true },
    { id: "i_new", parent: "t_new", role: "Image", aria: "img", name: "显示用户图片的图块", enabled: true },
    { id: "t_old", parent: "r", role: "Group", aria: "group", name: "Same Title", enabled: true },
    { id: "i_old", parent: "t_old", role: "Image", aria: "img", name: "显示用户图片的图块", enabled: true },
  ];
  const menuNodes = [...baseNodes, { id: "dl", parent: "r", role: "MenuItem", aria: "menuitem", name: "下载", enabled: true }];
  const fmtNodes = [...baseNodes, { id: "f2k", parent: "r", role: "MenuItem", aria: "menuitem", name: "2K", enabled: true }];
  let snapIdx = 0;
  let menuTarget = null;
  const driver = createWindowsFlowDriver({
    sleep: async () => {},
    withClient: async (fn) => fn({
      async call(cmd, ...args) {
        if (cmd === "windows") return { windows: [{ pid: 123, window: "456", doc: "1.3", url, front: true, minimized: false }] };
        if (cmd === "show") return { shown: true };
        if (cmd === "snapshot") return { nodes: snapIdx++ === 0 ? baseNodes : snapIdx === 2 ? menuNodes : fmtNodes, documentTitle: "Google Flow - Test" };
        if (cmd === "action") {
          if (args[5] === "menu") menuTarget = args[4];
          return { ok: true };
        }
        throw new Error("Unexpected cmd: " + cmd);
      },
    }),
  });
  await assert.rejects(
    () => driver.run({ op: "download", ref, title: "Same Title", mode: "image", prefer2k: true }),
    { macCode: "ITEM" }
  );
  snapIdx = 0;
  const res = await driver.run({ op: "download", ref, title: "Same Title", mode: "image", prefer2k: true, allowNewest: true });
  assert.deepEqual(res, { downloaded: true });
  assert.equal(menuTarget, "t_new");
});

test("P1-4/5/6: magic-byte dims, convertToPng, HELPER_TIMEOUT, error messages, and shared lock", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cf-p1-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  // Minimal JPEG header with SOF0 32x16 stored under .png extension
  const fakeJpg = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x10, 0x00, 0x20, 0x01, 0x01, 0x11, 0x00,
    0xff, 0xd9,
  ]);
  const misnamed = path.join(tmp, "actually_jpeg.png");
  fs.writeFileSync(misnamed, fakeJpg);
  assert.deepEqual(readImageDimensions(misnamed), { width: 32, height: 16 });

  // Specific error messages for UPLOAD and HELPER_TIMEOUT
  assert.throws(() => failFlow("UPLOAD"), /参考图上传失败/);
  assert.throws(() => failFlow("HELPER_TIMEOUT"), /超时/);

  // windowsClient timeout rejects with HELPER_TIMEOUT
  const { EventEmitter } = await import("node:events");
  const fakeSpawn = () => {
    const child = new EventEmitter();
    child.stdin = new EventEmitter();
    child.stdin.write = () => true;
    child.stdin.destroy = () => {};
    child.stdout = new EventEmitter();
    child.stdout.setEncoding = () => {};
    child.exitCode = null;
    child.kill = () => { child.exitCode = 1; };
    return child;
  };
  await assert.rejects(
    () => windowsClient({ start: fakeSpawn, timeout: 40 })((c) => c.call("windows")),
    { macCode: "HELPER_TIMEOUT" }
  );

  // createFlowAgent uses convertToPng and acquires/releases shared lock
  let lockAcquired = 0;
  let lockReleased = 0;
  let convertCalled = false;
  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 32, 0, 0, 0, 16, 8, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0, 0, 0, 0]);
  const ref = { pid: 123, window: "456", doc: "1.3", url: "https://flow.google.com/u/1/project/01234567-89ab-cdef-0123-456789abcdef", title: "Test", layout: "chats" };
  const driver = {
    async open() {},
    async watch(_title, file) {
      return { result: Promise.resolve().then(() => fs.writeFileSync(file, fakeJpg)), cancel() {} };
    },
    async run(q) {
      if (q.op === "listAll") return { windows: [{ ...ref, front: true, minimized: false, inChat: false, isProject: true }] };
      if (q.op === "show") return { shown: true };
      if (q.op === "connect") return { ref, items: [], pending: 0 };
      if (q.op === "account") return { ref, account: { email: "u@example.com", credits: 1000 }, items: [] };
      if (q.op === "quote") return { credits: 0, details: "Nano Banana 3 · 2K · 1:1", settings: ["2K", "1:1"], direct: "image" };
      if (q.op === "submit") return { submitted: true, items: [] };
      if (q.op === "wait") return { items: [{ mode: "image", title: "Converted Art" }], pending: 0 };
      if (q.op === "download") return { downloaded: true };
      throw new Error("Unexpected op: " + q.op);
    },
  };
  const outPng = path.join(tmp, "out.png");
  const agent = createFlowAgent({
    driver,
    sleep: async () => {},
    acquireLock: () => {
      lockAcquired += 1;
      return () => { lockReleased += 1; };
    },
    convertToPng: async (_src, dst) => {
      convertCalled = true;
      fs.writeFileSync(dst, pngBytes);
      return true;
    },
  });
  assert.equal(agent.busy(), false);
  const res = await agent.runAgentFlowImage({ prompt: "p", aspectRatio: "1:1", resolution: "2K", maxCredits: 0, outputPath: outPng });
  assert.equal(res.status, "completed");
  assert.equal(res.mimeType, "image/png");
  assert.equal(res.convertedFrom, "image/jpeg");
  assert.equal(convertCalled, true);
  assert.equal(lockAcquired, 1);
  assert.equal(lockReleased, 1);
  assert.equal(agent.busy(), false);
});
