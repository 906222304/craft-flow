import {execFile,spawn} from "node:child_process";
import path from "node:path";
import {promisify} from "node:util";

// One short-lived UI Automation process per operation. The renderer has no
// generic action/selector endpoint. Only this module talks to the local helper.
function helperPath(){
  return path.join(typeof __dirname==="string" ? __dirname : path.dirname(path.resolve(process.argv[1] || "dist/server.cjs")),"windows","flow-ui.exe");
}
function helperEnv(){
  const env={};
  for(const name of ["SystemRoot","SystemDrive","LOCALAPPDATA","APPDATA","USERPROFILE","ProgramFiles","ProgramFiles(x86)","ProgramW6432","TEMP","TMP","PUBLIC","ProgramData","ALLUSERSPROFILE","HOMEDRIVE","HOMEPATH","USERNAME","USERDOMAIN","WINDIR","COMSPEC","PATH"]){
    if(process.env[name])env[name]=process.env[name];
  }
  return env;
}

// Flow and Music share the same allowlisted native browser selection.
// No executable, profile, URL or sign-in details cross the UI boundary.
export async function openWindowsMusic(url, withClient=windowsClient()) {
  if (url !== "https://www.flowmusic.app/session") throw new Error("Unexpected music URL");
  const result=await withClient(client=>client.call("openMusic"));
  if (result?.opened!==true) throw new Error("Chrome or Edge unavailable");
}

// The separate helper exits after one native folder dialog. Never accept a
// renderer-supplied path or return helper stderr (which may contain paths).
export async function pickWindowsDownloads(signal){
  const {stdout}=await promisify(execFile)(helperPath(),["--pick-downloads"],{
    windowsHide:true,env:helperEnv(),signal,timeout:120_000,maxBuffer:128*1024,encoding:"utf8"
  });
  const result=JSON.parse(stdout);
  if(result?.cancelled===true)return null;
  if(typeof result?.directory!=="string")throw new Error("Folder selection failed");
  return result.directory;
}

export function windowsClient({helper=helperPath(), start=spawn, timeout=35_000}={}) {
  return async function withClient(operation,signal,options={}) {
    signal?.throwIfAborted();
    const env=helperEnv();
    const child=start(helper,["--stdio"],{windowsHide:true,stdio:["pipe","pipe","ignore"],env});
    const opTimeout=Number.isFinite(options?.timeout)
      ? Math.min(120_000,Math.max(5_000,options.timeout))
      : timeout;
    let buffer="",pending,ended=false;
    function finish(customError) {
      if(ended)return;
      ended=true;
      const task=pending;
      pending=undefined;
      task?.reject(customError || signal?.reason || new Error("Windows Flow helper unavailable"));
      child.stdin.destroy();
      if(child.exitCode===null)child.kill();
    }
    const timer=setTimeout(()=>{
      finish(Object.assign(new Error("Windows Flow helper timed out"),{macCode:"HELPER_TIMEOUT"}));
    },opTimeout);
    const onAbort=()=>finish();
    signal?.addEventListener("abort",onAbort,{once:true});
    const onEnd=()=>finish();
    child.on("error",onEnd);
    child.once("close",onEnd);
    child.stdin.on("error",onEnd);
    child.stdout.on("error",onEnd);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data",part=>{
      buffer+=part;
      if(!pending || buffer.length>2*1024*1024)return finish();
      const line=buffer.indexOf("\n");
      if(line<0)return;
      if(line!==buffer.length-1)return finish();
      try{
        const value=JSON.parse(buffer);
        if(!value || typeof value!=="object" || Array.isArray(value))return finish();
        buffer="";
        pending.resolve(value);
        pending=undefined;
      }catch{finish();}
    });
    function call(command,...args){
      signal?.throwIfAborted();
      if(ended || pending || !["support","windows","musicFront","openMusic","open","show","exists","snapshot","action","uploadFile","saveDownload"].includes(command))throw new Error("Invalid Windows Flow request");
      const line=[command,...args.map(v=>Buffer.from(String(v),"utf8").toString("hex"))].join("\t");
      if(line.length>65536)throw new Error("Windows Flow request too large");
      return new Promise((resolve,reject)=>{
        pending={resolve,reject};
        child.stdin.write(line+"\n");
      });
    }
    try{return await operation({call});}
    finally{
      clearTimeout(timer);
      signal?.removeEventListener("abort",onAbort);
      finish();
    }
  };
}
