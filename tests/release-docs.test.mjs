import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname, resolve} from "node:path";
import test from "node:test";

const root=fileURLToPath(new URL("../",import.meta.url));
const read=file=>readFileSync(resolve(root,file),"utf8");
const version=JSON.parse(read("plugin.json")).version;

test("Mac release and Windows preview use separate downloads with a working Windows path",()=>{
  for (const file of ["package.json","package-lock.json"]) assert.equal(JSON.parse(read(file)).version, version);
  const download="https://github.com/ZSeven-W/craft-flow/releases/download/v";
  const url=download+version+"/";
  const preview=read("docs/WINDOWS_QUICKSTART.md").match(/^# Craft Flow · Windows x64 预览版 (\d+\.\d+\.\d+)$/m)?.[1];
  assert.ok(preview && preview!==version);
  const windows=download+preview+"/Craft-Flow-"+preview+"-Windows-x64-preview.zip";
  for (const guide of ["README.md","docs/README.zh-CN.md"]) {
    const body=read(guide);
    for (const name of ["Craft-Flow-"+version+"-Mac.zip","Craft-Flow-Mac.html"]) {
      assert.ok(body.includes("]("+url+name+")"),guide+" → "+name);
    }
    assert.ok(body.includes("`%USERPROFILE%\\.gemini\\config\\plugins\\`"));
    assert.ok(body.includes("`~/.gemini/config/plugins/`"));
    assert.match(body,/Antigravity App 2\.34\.0/);
    assert.match(body,/unsigned|未签名/);
    assert.ok(body.includes("]("+windows+")"));
    assert.ok(!body.includes(url+"Craft-Flow-"+version+"-Windows"));
    assert.match(body,/generate_video/);
    assert.match(body,/\.\/screenshots\/|docs\/screenshots\//);
    assert.doesNotMatch(body,/\b0\.2\.0\b|git clone|--with-flow-link/);
    for (const [,link] of body.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^https:|^#/i.test(link)) continue;
      assert.ok(existsSync(resolve(root,dirname(guide),link.split("#")[0])),guide+" → "+link);
    }
  }
});


test("Mac release labels and declared versions agree in the panel, server, installer and demo",()=>{
  for (const file of ["plugin.json","docs/FLOW_QUICKSTART.md","docs/flow-demo.html.in","README.md","docs/README.zh-CN.md"]) {
    assert.doesNotMatch(read(file), /Mac(?:OS)? (?:beta|测试版)|下载测试版|Download beta ZIP/i, file);
  }
  assert.match(read("docs/flow-demo.html.in"), /Mac 正式版/);
  for (const file of ["src/server.mjs","src/ui/app.ts"]) {
    assert.ok(read(file).includes('version: "'+version+'"'),file);
  }
  assert.equal(JSON.parse(read("package-lock.json")).packages[""].version,version);
});
