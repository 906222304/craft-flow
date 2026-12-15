import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname, resolve} from "node:path";
import test from "node:test";

const root=fileURLToPath(new URL("../",import.meta.url));
const read=file=>readFileSync(resolve(root,file),"utf8");
const version=JSON.parse(read("plugin.json")).version;

test("Both landing pages point to the versioned desktop packages and include a working Windows path",()=>{
  for (const file of ["package.json","package-lock.json"]) assert.equal(JSON.parse(read(file)).version, version);
  const url="https://github.com/ZSeven-W/craft-flow/releases/download/v"+version+"/";
  for (const guide of ["README.md","docs/README.zh-CN.md"]) {
    const body=read(guide);
    for (const name of ["Craft-Flow-"+version+"-Mac.zip","Craft-Flow-"+version+"-Windows-x64-preview.zip","Craft-Flow-Mac.html"]) {
      assert.ok(body.includes("]("+url+name+")"),guide+" → "+name);
    }
    assert.ok(body.includes("`%USERPROFILE%\\.gemini\\config\\plugins\\`"));
    assert.ok(body.includes("`~/.gemini/config/plugins/`"));
    assert.match(body,/Antigravity App 2\.34\.0/);
    assert.match(body,/unsigned|未签名/);
    assert.match(body,/generate_video/);
    assert.match(body,/\.\/screenshots\/|docs\/screenshots\//);
    assert.doesNotMatch(body,/\b0\.2\.0\b|git clone|--with-flow-link/);
    for (const [,link] of body.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^https:|^#/i.test(link)) continue;
      assert.ok(existsSync(resolve(root,dirname(guide),link.split("#")[0])),guide+" → "+link);
    }
  }
});
