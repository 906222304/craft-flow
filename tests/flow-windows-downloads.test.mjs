import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import {buildSync} from "esbuild";
import {windowsDownloads} from "../src/engines/flow-windows-downloads.mjs";
import {createWindowsFlowDriver} from "../src/engines/flow-windows.mjs";

function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"cf-downloads-"));
  t.after(()=>fs.rmSync(root,{force:true,recursive:true}));
  const state={chosen:"D:\\Private\\创作",available:true};
  const write=(file,value,mode)=>fs.writeFileSync(file,JSON.stringify(value),{mode});
  const settings=()=>windowsDownloads(root,write,{pick:async()=>state.chosen,check:()=>state.available});
  return {root,state,settings};
}

test("Windows picks a local download folder, remembers it privately, preserves it on cancel and resets",async t=>{
  const {state,settings}=fixture(t);
  const folders=settings();
  const selected={custom:true,name:"创作"};
  const output=[];
  const driver=createWindowsFlowDriver({folders,
    withClient:op=>op({call:async cmd=>{assert.equal(cmd,"support");return {downloads:"C:\\Downloads"};}}),
    watchOriginal:(title,file,options)=>output.push(options.directory)});
  const watch=()=>driver.watch("Paper boat","output",{mode:"image",directory:"D:\\ignored"});
  await watch();
  assert.deepEqual(await folders.change("windowsPickDownloads"),selected);
  assert.deepEqual(settings().label(),selected);
  assert.equal(settings().resolve(),state.chosen);
  await watch();
  state.chosen=null;
  assert.deepEqual(await folders.change("windowsPickDownloads"),selected);
  state.available=false;
  await assert.rejects(watch(),/下载文件夹/);
  assert.deepEqual(await folders.change("windowsResetDownloads"),{custom:false});
  assert.equal(settings().resolve(),null);
  await watch();
  assert.deepEqual(output,["C:\\Downloads","D:\\Private\\创作","C:\\Downloads"]);
});

test("Windows rejects unsafe, stale or racing folder changes without leaking paths",async t=>{
  const {state,settings,root}=fixture(t);
  const folders=settings();
  const original=state.chosen;
  await folders.change("windowsPickDownloads");
  for(const value of ["", "D:\\", "D:\\a\\..\\b","D:\\x:stream","\\\\host\\share","\\\\?\\C:\\stuff","D:/tmp","local",undefined]){
    state.chosen=value;
    await assert.rejects(folders.change("windowsPickDownloads"),/下载文件夹/);
    assert.equal(folders.resolve(),original);
  }
  const controller=new AbortController();
  state.chosen="D:\\different";
  const first=folders.change("windowsPickDownloads",controller.signal);
  const second=folders.change("windowsResetDownloads");
  controller.abort();
  await assert.rejects(first,{name:"AbortError"});
  await assert.rejects(second,/完成当前/);
  assert.equal(folders.resolve(),original);
  fs.writeFileSync(path.join(root,"flow-windows-downloads.json"),"{bad json");
  assert.deepEqual(folders.label(),{custom:true,invalid:true});
  assert.throws(()=>folders.resolve(),/下载文件夹/);
  await folders.change("windowsResetDownloads");
  assert.equal(folders.resolve(),null);
});

test("Panel limits the folder picker to direct Windows connections and sends no path",async()=>{
  const {outputFiles}=buildSync({entryPoints:["src/ui/flow-studio.ts"],bundle:true,write:false,format:"cjs"});
  const button={dataset:{downloadAction:"windowsPickDownloads"},isConnected:true};
  const sandbox={module:{exports:{}},window:{clearTimeout},document:{
    getElementById:id=>id==="flow-draft"?{}:null,querySelector:()=>null,querySelectorAll:name=>name==="[data-download-action]"?[button]:[]
  }};
  vm.runInNewContext(outputFiles[0].text,sandbox);
  const calls=[];
  let windows=false;
  const panel=sandbox.module.exports.flowStudioPanel({
    canAsk:()=>false,redraw(){},visible:()=>true,project:()=>"local",escape:v=>v.replaceAll("&","&amp;"),
    async call(args){
      calls.push(JSON.parse(JSON.stringify(args)));
      if(args.action==="status")return {connected:true,direct:true,mac:"ready",desktop:windows?"windows":"mac",linkId:"a",downloads:{custom:false}};
      return {downloads:args.action==="windowsPickDownloads"?{custom:true,name:"A&B"}:{custom:false}};
    }
  });
  await panel.refresh();
  assert.doesNotMatch(panel.modal("x"),/data-download-folder/);
  windows=true;
  await panel.refresh();
  assert.match(panel.modal("x"),/Windows Downloads/);
  panel.bind();
  button.onclick();
  await new Promise(setImmediate);
  assert.match(panel.modal("x"),/A&amp;B/);
  assert.match(panel.modal("x"),/windowsResetDownloads/);
  button.dataset.downloadAction="windowsResetDownloads";
  button.onclick();
  await new Promise(setImmediate);
  assert.doesNotMatch(panel.modal("x"),/windowsResetDownloads/);
  assert.deepEqual(calls.slice(2),[{action:"windowsPickDownloads"},{action:"windowsResetDownloads"}]);
});
