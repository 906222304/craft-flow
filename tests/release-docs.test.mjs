import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname, resolve} from "node:path";
import test from "node:test";

const root=fileURLToPath(new URL("../",import.meta.url));
const read=file=>readFileSync(resolve(root,file),"utf8");
const {version, displayName}=JSON.parse(read("plugin.json"));
const stable="0.3.6";
// Public links follow the last uploaded preview. package-release separately enforces the candidate tag before publishing.
const publishedPreview="0.4.8";

test("Mac stable, Mac music preview and Windows preview have separate working download paths",()=>{
  for (const file of ["package.json","package-lock.json"]) assert.equal(JSON.parse(read(file)).version, version);
  const download="https://github.com/ZSeven-W/craft-flow/releases/download/v";
  assert.match(displayName,/Flow Music Preview/);
  assert.notEqual(version,stable);
  const url=download+stable+"/";
  const musicTag="https://github.com/ZSeven-W/craft-flow/releases/tag/v"+publishedPreview+"-preview";
  const musicZip=download+publishedPreview+"-preview/Craft-Flow-"+publishedPreview+"-Mac-preview.zip";
  for (const guide of ["docs/INSTALL_AGENT.md","docs/FLOW_QUICKSTART.md"]) {
    assert.ok(read(guide).includes("]("+musicTag+")"),guide);
    assert.ok(read(guide).includes("/releases/tag/v"+stable+")"),guide);
  }
  const preview=read("docs/WINDOWS_QUICKSTART.md").match(/^# Craft Flow · Windows x64 预览版 (\d+\.\d+\.\d+)$/m)?.[1];
  assert.equal(preview,publishedPreview);
  assert.notEqual(preview,stable);
  assert.ok(read("docs/INSTALL_AGENT.md").includes("/releases/tag/v"+preview+"-windows-preview)"));
  const windows=download+preview+"-windows-preview/Craft-Flow-"+preview+"-Windows-x64-preview.zip";
  for (const guide of ["README.md","docs/README.zh-CN.md"]) {
    const body=read(guide);
    assert.ok(body.includes("]("+musicZip+")"));
    assert.ok(body.includes("]("+musicTag+")"));
    assert.ok(body.includes("/releases/tag/v"+stable+")"));
    assert.ok(!body.includes(download+version+"/"));
    assert.ok(body.indexOf(url+"Craft-Flow-"+stable+"-Mac.zip")<body.indexOf(musicTag));
    for (const name of ["Craft-Flow-"+stable+"-Mac.zip","Craft-Flow-Mac.html"]) {
      assert.ok(body.includes("]("+url+name+")"),guide+" → "+name);
    }
    assert.ok(body.includes("`%USERPROFILE%\\.gemini\\config\\plugins\\`"));
    assert.ok(body.includes("`~/.gemini/config/plugins/`"));
    assert.match(body,/Antigravity App 2\.34\.0/);
    assert.match(body,/unsigned|未签名/);
    assert.ok(body.includes("]("+windows+")"));
    assert.ok(!body.includes(url+"Craft-Flow-"+stable+"-Windows"));
    assert.ok(!body.includes(download+version+"-preview/Craft-Flow-"+version+"-Windows"));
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
