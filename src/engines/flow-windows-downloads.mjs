import {lstatSync,readFileSync,realpathSync,rmSync} from "node:fs";
import {join,win32} from "node:path";
import {pickWindowsDownloads} from "./flow-windows-client.mjs";

const folderError=()=>new Error("无法使用该下载文件夹。请重新选择 Chrome 下载到的本地文件夹，或恢复默认位置。");
const validDownloads=value=>typeof value==="string" && /^[A-Z]:\\[^\\]/i.test(value) &&
  !/[\x00-\x1f:*?"<>|/]/.test(value.slice(2)) && win32.normalize(value)===value &&
  !value.endsWith("\\") && value.length<=32767;
function localFolder(dir){
  return lstatSync(dir).isDirectory() && realpathSync.native(dir).toLowerCase()===dir.toLowerCase();
}

// Only a native user selection can set this preference. Never enumerate the
// directory. If a chosen drive disappears, do not switch to another folder.
export function windowsDownloads(dataDir,write,{pick=pickWindowsDownloads,check=localFolder}={}){
  const file=join(dataDir,"flow-windows-downloads.json");
  let choosing=false;
  function read(){
    let info;
    try{info=lstatSync(file);}catch(e){if(e.code==="ENOENT")return null;throw folderError();}
    if(!info.isFile() || info.size>128*1024)throw folderError();
    const {directory}=JSON.parse(readFileSync(file,"utf8"));
    if(!validDownloads(directory))throw folderError();
    return directory;
  }
  function label(){
    try{
      const dir=read();
      return dir ? {custom:true,name:win32.basename(dir)} : {custom:false};
    }catch{return {custom:true,invalid:true};}
  }
  function resolve(){
    try{
      const dir=read();
      if(dir && !check(dir))throw folderError();
      return dir;
    }catch{throw folderError();}
  }
  async function change(action,signal){
    if(choosing)throw new Error("请先完成当前文件夹选择。");
    choosing=true;
    try{
      signal?.throwIfAborted();
      if(action==="windowsResetDownloads"){
        rmSync(file,{force:true});
      }else if(action==="windowsPickDownloads"){
        const directory=await pick(signal);
        signal?.throwIfAborted();
        if(directory!==null){
          if(!validDownloads(directory) || !check(directory))throw folderError();
          write(file,{directory},0o600);
        }
      }else throw folderError();
      return label();
    }catch{
      signal?.throwIfAborted();
      throw folderError();
    }finally{choosing=false;}
  }
  return {resolve,label,change};
}
