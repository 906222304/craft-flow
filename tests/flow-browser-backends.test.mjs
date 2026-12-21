import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  createBrowserBackendStore,
  createBrowserMultiplexer,
  normalizeBackend,
} from "../src/engines/flow-browser-backend.mjs";
import { buildFlowPageScript, PROJECT_URL_RE, PROJECT_CHAT_URL_RE, HOME_URL_RE } from "../src/engines/flow-dom-adapter.mjs";
import { createEdgeFlowDriver } from "../src/engines/flow-edge-driver.mjs";
import { createEgoFlowDriver } from "../src/engines/flow-ego-driver.mjs";
import { createMacFlow } from "../src/engines/flow-mac.mjs";

const PROJECT_URL = "https://flow.google.com/project/11111111-2222-3333-4444-555555555555";

test("normalizeBackend accepts Chrome, Edge, and Ego-lite aliases", () => {
  assert.equal(normalizeBackend("chrome"), "chrome");
  assert.equal(normalizeBackend("edge"), "edge");
  assert.equal(normalizeBackend("msedge"), "edge");
  assert.equal(normalizeBackend("Microsoft-Edge"), "edge");
  assert.equal(normalizeBackend("ego-lite"), "ego-lite");
  assert.equal(normalizeBackend("ego"), "ego-lite");
  assert.equal(normalizeBackend("ego-browser"), "ego-lite");
  assert.equal(normalizeBackend("unknown"), "chrome");
});

test("createBrowserBackendStore persists choice and respects env override", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-backend-"));
  const orig = process.env.CRAFT_FLOW_BROWSER;
  delete process.env.CRAFT_FLOW_BROWSER;
  try {
    const store = createBrowserBackendStore(dir, (p, data, mode) => {
      fs.writeFileSync(p, JSON.stringify(data), { mode });
    });
    assert.equal(store.read(), "chrome");
    assert.equal(store.save("ego-lite"), "ego-lite");
    assert.equal(store.read(), "ego-lite");
    process.env.CRAFT_FLOW_BROWSER = "edge";
    assert.equal(store.read(), "edge");
  } finally {
    if (orig === undefined) delete process.env.CRAFT_FLOW_BROWSER;
    else process.env.CRAFT_FLOW_BROWSER = orig;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("createBrowserMultiplexer blocks switching while active and returns all statuses", async () => {
  const saved = { value: "chrome" };
  const store = {
    read: () => saved.value,
    save: (v) => { saved.value = v; return v; },
  };
  let chromeActive = true;
  const makeStub = (name, st) => ({
    support: async () => st,
    active: () => name === "chrome" ? chromeActive : false,
    request: async (args) => ({ connected: false, from: name, action: args.action }),
  });
  const mux = createBrowserMultiplexer({
    store,
    drivers: {
      chrome: makeStub("chrome", "chrome"),
      edge: makeStub("edge", "ready"),
      "ego-lite": makeStub("ego-lite", "ready"),
    },
  });
  await assert.rejects(() => mux.setBackend("ego-lite"), /断开当前浏览器/);
  chromeActive = false;
  const switched = await mux.setBackend("ego-lite");
  assert.equal(switched.backend, "ego-lite");
  assert.equal(switched.mac, "ready");
  assert.deepEqual(switched.backends, { chrome: "chrome", edge: "ready", "ego-lite": "ready" });
  const status = await mux.request({ action: "status" }, {});
  assert.equal(status.from, "ego-lite");
  assert.equal(status.backend, "ego-lite");
});

test("createBrowserMultiplexer auto-selects ready fallback when Chrome is missing and no choice is saved", async () => {
  const store = {
    read: () => "chrome",
    save: (v) => v,
    hasExplicit: () => false,
  };
  const makeStub = (name, st) => ({
    support: async () => st,
    active: () => false,
    request: async () => ({ connected: false, from: name }),
  });
  const mux = createBrowserMultiplexer({
    store,
    drivers: {
      chrome: makeStub("chrome", "chrome"),
      edge: makeStub("edge", "ready"),
      "ego-lite": makeStub("ego-lite", "ready"),
    },
  });
  const status = await mux.request({ action: "status" }, {});
  assert.equal(status.backend, "ego-lite");
  assert.equal(status.from, "ego-lite");
  assert.equal(status.mac, "ready");
});

test("buildFlowPageScript embeds controls and validates URLs", () => {
  assert.ok(PROJECT_URL_RE.test(PROJECT_URL));
  assert.ok(PROJECT_URL_RE.test("https://flow.google.com/u/1/project/11111111-2222-3333-4444-555555555555/"));
  assert.ok(PROJECT_CHAT_URL_RE.test(`${PROJECT_URL}/chat/new`));
  assert.ok(!PROJECT_CHAT_URL_RE.test(PROJECT_URL));
  assert.ok(HOME_URL_RE.test("https://flow.google.com/"));
  assert.ok(HOME_URL_RE.test("https://flow.google.com/u/2/?foo=bar"));
  const script = buildFlowPageScript({ op: "probe" });
  assert.ok(script.includes("Nano Banana 3"));
  assert.ok(script.includes("Settings trigger"));
  assert.ok(script.includes('"op":"probe"'));
  // Syntax check
  new Function("return " + script);
});

test("createEdgeFlowDriver handles support, accounts, connect, quote, and tab lookup", async () => {
  const calls = [];
  const driver = createEdgeFlowDriver({
    dataDir: os.tmpdir(),
    getEdgeBin: () => "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    getCliBin: () => "/opt/homebrew/bin/agent-browser",
    detectCdp: () => null,
    execCli: async (args, opts) => {
      calls.push({ args, hasStdin: Boolean(opts?.stdin) });
      if (args.includes("get") && args.includes("cdp-url")) {
        return JSON.stringify({ success: true, data: { cdpUrl: "ws://127.0.0.1:9222/devtools/browser/abc" } });
      }
      if (args.includes("tab") && !args.includes("t1") && !args.includes("new")) {
        return JSON.stringify({
          success: true,
          data: { tabs: [{ tabId: "t1", url: PROJECT_URL, title: "Google Flow - Test", active: true }] },
        });
      }
      if (args.includes("tab") && args.includes("t1")) {
        return JSON.stringify({ success: true, data: { id: "t1" } });
      }
      if (args.includes("eval")) {
        return JSON.stringify({
          success: true,
          data: {
            result: {
              url: PROJECT_URL,
              layout: "chats",
              title: "My Boat",
              items: [{ title: "Boat", mode: "image" }],
              pending: 0,
            },
          },
        });
      }
      throw new Error("unexpected args: " + args.join(" "));
    },
  });

  assert.equal(await driver.support(), "ready");
  const acc = await driver.run({ op: "accounts" });
  assert.equal(acc.refs.length, 1);
  assert.equal(acc.refs[0].url, PROJECT_URL);
  assert.equal(acc.refs[0].browser, "edge");

  const conn = await driver.run({ op: "connect" });
  assert.equal(conn.ref.title, "My Boat");
  assert.equal(conn.ref.layout, "chats");
  assert.equal(conn.items.length, 1);
  assert.ok(calls.every((c) => c.args[0] === "--session" && c.args[1] === "craft-flow-edge"));
});

test("createEgoFlowDriver handles support, accounts, connect, and direct download", async () => {
  const scripts = [];
  const driver = createEgoFlowDriver({
    getBinary: () => "/Users/test/.local/bin/ego-browser",
    execScript: async (script) => {
      scripts.push(script);
      if (script.includes("count: spaces.length")) return { ok: true, count: 2 };
      if (script.includes("findFlowTabs") && script.includes("refs = found")) {
        return {
          refs: [{
            url: PROJECT_URL, doc: "p1", window: "3", pid: 3,
            spaceId: 3, spaceName: "Craft Flow", label: "p1", browser: "ego-lite",
          }],
          incomplete: false,
        };
      }
      if (script.includes("page.waitForEvent(\"download\"")) {
        return { result: { downloaded: true, savedDirect: true, filename: "Boat_1234abcd.png" } };
      }
      if (script.includes("page.evaluate")) {
        return {
          tab: { spaceId: 3, spaceName: "Craft Flow", label: "p1", targetId: "tgt1", url: PROJECT_URL, active: true },
          result: { url: PROJECT_URL, layout: "chats", title: "Ego Boat", items: [{ title: "Boat", mode: "image" }], pending: 0 },
        };
      }
      throw new Error("unexpected script");
    },
  });

  assert.equal(await driver.support(), "ready");
  const acc = await driver.run({ op: "accounts" });
  assert.equal(acc.refs.length, 1);
  assert.equal(acc.refs[0].browser, "ego-lite");

  const conn = await driver.run({ op: "connect" });
  assert.equal(conn.ref.title, "Ego Boat");

  const dl = await driver.run({
    op: "download",
    ref: conn.ref,
    title: "Boat",
    mode: "image",
    outputPath: "/tmp/test-out.png",
  });
  assert.equal(dl.downloaded, true);
  assert.equal(dl.savedDirect, true);
});

test("createMacFlow uses directDownload outputPath when enabled", async () => {
  let receivedOutputPath = null;
  let savedSource = null;
  const fakeFlow = createMacFlow({
    directDownload: true,
    run: async (payload) => {
      if (payload.op === "connect") {
        return {
          ref: { pid: 1, window: "1", doc: "p1", url: PROJECT_URL, title: "Demo", layout: "chats" },
          items: [{ title: "Paper Boat", mode: "image" }],
          pending: 0,
        };
      }
      if (payload.op === "status") {
        return { items: [{ title: "Paper Boat", mode: "image" }], pending: 0 };
      }
      if (payload.op === "download") {
        receivedOutputPath = payload.outputPath;
        fs.writeFileSync(payload.outputPath, Buffer.from("fake-png"));
        return { downloaded: true, savedDirect: true, filename: "Paper_Boat_1234abcd.png" };
      }
      throw new Error("unexpected op: " + payload.op);
    },
  });

  const conn = await fakeFlow.request({ action: "macConnect", projectId: "p1" });
  assert.equal(conn.connected, true);
  const res = await fakeFlow.request(
    { action: "latest", linkId: conn.linkId, projectId: "p1", mode: "image", mediaTitle: "Paper Boat", mediaIndex: 0 },
    {
      save: async (file, kind) => {
        savedSource = { file, kind, bytes: fs.readFileSync(file, "utf8") };
        return { ok: true };
      },
    }
  );
  assert.deepEqual(res, { ok: true });
  assert.ok(receivedOutputPath);
  assert.equal(savedSource.kind, "image");
  assert.equal(savedSource.bytes, "fake-png");
});

test("Mac stays on Chrome if it only needs permission and protects pending work", async () => {
  let pending = true;
  const chrome = {
    support: async () => "permission", active: () => false, switchBlocked: () => pending,
    request: async () => ({connected:false}),
  };
  const mux = createBrowserMultiplexer({
    store: {read: () => "chrome", hasExplicit: () => false, save: () => assert.fail("unexpected change")},
    drivers: {chrome, edge: {...chrome, support: async () => "ready"}},
  });
  const status = await mux.request({action:"status"});
  assert.equal(status.backend, "chrome");
  await assert.rejects(mux.setBackend("edge"), /待取回任务/);
  pending = false;
  await assert.rejects(mux.setBackend("invalid"), /可用的浏览器/);
});

test("Mac Edge opens a fresh tab and cannot submit after it leaves the selected project", async () => {
  const tabs = [{tabId:"old",url:"https://example.org/",active:true}];
  const calls = [];
  const driver = createEdgeFlowDriver({
    getEdgeBin: () => "/Applications/Edge", getCliBin: () => "/opt/homebrew/bin/agent-browser",
    execCli: async args => {
      calls.push(args);
      if (args.includes("cdp-url")) return JSON.stringify({success:true,data:{cdpUrl:"ws://127.0.0.1:9222/devtools/browser/test"}});
      if (args.includes("new")) {
        tabs[0].active=false;
        tabs.push({tabId:"new-flow",url:args[args.indexOf("new")+1],active:true});
      }
      return JSON.stringify({success:true,data:{tabs}});
    },
  });
  const result = await driver.run({op:"window",url:PROJECT_URL});
  assert.equal(result.navigated, true);
  assert.equal(result.target.tabId, "new-flow");
  assert.equal(tabs[0].url, "https://example.org/");
  assert.equal(tabs[1].url, PROJECT_URL);
  tabs[1].url = PROJECT_URL.replace("11111111","99999999");
  await assert.rejects(driver.run({op:"submit",ref:{tabId:"new-flow",url:PROJECT_URL}}), e=>e.macCode==="CHANGED");
  assert.equal(calls.filter(args=>args.includes("new")).length,1);
  assert.ok(!calls.some(args=>args.some(arg=>["eval","click","open"].includes(arg))));
});

test("Ego-lite refuses an unrelated download in the same tab", async () => {
  const driver = createEgoFlowDriver({
    getBinary: () => "/tmp/ego-browser",
    execScript: async () => ({result:{downloaded:true,savedDirect:true,filename:"Wrong_1234abcd.png"}}),
  });
  await assert.rejects(driver.run({op:"download",ref:{spaceId:3,label:"p1",url:PROJECT_URL},
    title:"Boat",mode:"image",outputPath:"/tmp/cf-unused.png"}), e=>e.macCode==="ORIGINAL");
});
