import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseWindowsProxyServer, matchesWindowsProxyOverride } from "../src/engines/http.mjs";
import { buildGcloudCommand } from "../src/engines/vertex-auth.mjs";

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
