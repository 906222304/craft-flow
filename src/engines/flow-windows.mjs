import {controls,flowModels} from "./flow-controls.mjs";
import path from "node:path";
import {setTimeout as wait} from "node:timers/promises";
import {failFlow as fail} from "./flow-mac.mjs";
import {canonicalProject} from "./flow-mac-start.mjs";
import {watchFlowOriginal} from "./flow-download.mjs";
import {windowsClient} from "./flow-windows-client.mjs";
import {windowsPage,projectIdentity,composer,inspectAccount,priceFor,clean,labels,unique} from "./flow-windows-page.mjs";

const home="https://flow.google.com/";
const isHome=url=>typeof url==="string" && /^https:\/\/flow\.google\.com\/(?:u\/(?:0|[1-9]\d?)\/)?$/.test(url);
const validTarget=t=>Number.isSafeInteger(t?.pid) && t.pid>0 && typeof t.window==="string" && !!t.window;
const matches=(w,t)=>w.pid===t.pid && w.window===t.window;
const bound=({pid,window,doc,url})=>({pid,window,doc,url});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const projectPage=w=>!!canonicalProject(w.url);
const chatPage=w=>w.inChat===true && typeof w.url==="string" && /^https:\/\/flow\.google\.com\/(?:u\/(?:0|[1-9]\d?)\/)?project\/[0-9a-f-]{36}\/chat\/(?:new|[0-9a-f-]{36})\/?$/.test(w.url);
const visibleWindow=w=>validTarget(w) && typeof w.doc==="string" && !!w.doc && (isHome(w.url) || canonicalProject(w.url) || chatPage(w));
const agentOff=page=>page.get(["CheckBox","Button"],labels.agent).selected===false;
const validateUrl=url=>{
  if(url!==home && !canonicalProject(url))fail("CHANGED");
  return url;
};

// The MCP service owns approvals, local project IDs, recovery and selection.
// This driver only understands one visible Flow page and a single operation.
export function createWindowsFlowDriver({withClient=windowsClient(),sleep=wait,now=Date.now,folders,watchOriginal=watchFlowOriginal}={}){
  async function run(q,signal){
    signal?.throwIfAborted();
    const clientOptions=q.op==="uploadRef" ? {timeout:75_000} : q.op==="download" ? {timeout:50_000} : undefined;
    try{return await withClient(async client=>{
      async function call(command,...args){
        signal?.throwIfAborted();
        const value=await client.call(command,...args);
        signal?.throwIfAborted();
        if(value?.error==="PERMISSION"){
          if(q.op==="support")return {mac:"permission"};
          throw Object.assign(new Error("无法访问浏览器窗口。请用普通用户权限打开 Antigravity 和 Edge 或 Chrome，再检查连接。"),{macCode:"PERMISSION"});
        }
        if(value?.error)fail(value.error);
        if(!value)fail("CONTROL");
        return value;
      }
      const delay=async ms=>{
        await sleep(ms,undefined,{signal});
        signal?.throwIfAborted();
      };
      if(q.op==="support"){
        const {mac}=await call("support");
        return {mac:["ready","chrome","permission"].includes(mac)?mac:"unavailable"};
      }
      if(q.op==="window"){
        const {target}=await call("open",validateUrl(q.url || home));
        if(!validTarget(target))fail("WINDOW");
        return {target:{pid:target.pid,window:target.window,opened:true},navigated:true};
      }
      if(q.op==="show"){
        if(!validTarget(q.target))fail("WINDOW");
        const {shown}=await call("show",q.target.pid,q.target.window,...(q.target.opened?["opened"]:[]));
        return {shown:shown===true};
      }
      const {windows,incomplete}=await call("windows");
      if(!Array.isArray(windows))fail("WINDOW");
      const valid=windows.filter(visibleWindow);
      const projects=valid.filter(projectPage);
      if(q.op==="listAll"){
        return {windows:valid.map(v=>({pid:v.pid,window:v.window,doc:v.doc,url:v.url,front:!!v.front,minimized:!!v.minimized,inChat:!!v.inChat,isHome:isHome(v.url),isProject:projectPage(v)}))};
      }
      if(q.op==="accounts"){
        const refs=projects.filter(w=>!w.minimized).slice(0,10).map(bound);
        return {refs,incomplete:!!incomplete || projects.length!==refs.length || windows.length!==valid.length};
      }
      const ref=q.ref;
      const target=ref || q.target;
      if(q.op==="exitChat"){
        const chatWin=unique(valid.filter(v=>chatPage(v) && (!target || matches(v,target))),fail,"CONNECT");
        if(chatWin.minimized)fail("PAGE");
        await call("show",chatWin.pid,chatWin.window);
        await delay(250);
        const snap=await call("snapshot",chatWin.pid,chatWin.window,chatWin.doc,chatWin.url);
        const page=windowsPage(snap.nodes,fail);
        const mediaLink=page.get("Hyperlink",labels.media,"CONTROL");
        if((await call("action",chatWin.pid,chatWin.window,chatWin.doc,chatWin.url,mediaLink.id,"press","")).ok!==true)fail("CONTROL");
        for(let i=0;i<15;i++){
          await delay(350);
          const polled=await call("windows");
          const hit=(polled.windows||[]).find(v=>matches(v,chatWin) && projectPage(v));
          if(hit)return {window:bound(hit)};
        }
        fail("CHANGED");
      }
      if(q.op==="clearComposer"){
        if(!ref)fail("CHANGED");
        const matchWin=unique(valid.filter(v=>matches(v,ref)),fail,"CHANGED");
        if(matchWin.minimized || matchWin.doc!==ref.doc || matchWin.url!==ref.url)fail("CHANGED");
        const addr=[matchWin.pid,matchWin.window,matchWin.doc,matchWin.url];
        const snapNow=async()=>{
          const res=await call("snapshot",...addr);
          return windowsPage(res.nodes,fail);
        };
        const pg=await snapNow();
        const clearBtn=pg.find("Button",labels.clear);
        if(!clearBtn.length)return {cleared:false};
        const edit=pg.find("Edit",labels.direct)[0] || pg.find("Edit",labels.prompt)[0];
        if(clean(edit?.value || ""))return {cleared:false,reason:"has_text_draft"};
        if(clearBtn.length!==1 || clearBtn[0].enabled!==true)fail("CONTROL");
        if((await call("action",...addr,clearBtn[0].id,"press","")).ok!==true)fail("CONTROL");
        for(let i=0;i<8;i++){
          await delay(300);
          const after=await snapNow();
          if(!after.find("Button",labels.clear).length)return {cleared:true};
        }
        return {cleared:false};
      }
      if(q.op==="uploadRef"){
        if(!ref || !q.filePath || typeof q.filePath!=="string")fail("INPUT");
        const matchWin=unique(valid.filter(v=>matches(v,ref)),fail,"CHANGED");
        if(matchWin.minimized || matchWin.doc!==ref.doc || matchWin.url!==ref.url)fail("CHANGED");
        await call("show",matchWin.pid,matchWin.window);
        await delay(200);
        const addr=[matchWin.pid,matchWin.window,matchWin.doc,matchWin.url];
        const snapNow=async()=>{
          const res=await call("snapshot",...addr);
          return windowsPage(res.nodes,fail);
        };
        const pg=await snapNow();
        const addBtn=pg.get("Button",labels.addMedia,"CONTROL");
        if((await call("action",...addr,addBtn.id,"press","")).ok!==true)fail("CONTROL");
        let popup;
        for(let i=0;i<12;i++){
          await delay(250);
          popup=await snapNow();
          if(popup.find("Button",labels.uploadMedia).length===1)break;
        }
        const upBtn=popup?.get("Button",labels.uploadMedia,"CONTROL");
        const hadAddBefore=popup.find("Button",labels.addToPrompt).some(b=>b.enabled===true);
        const targetBase=path.win32.basename(q.filePath).toLowerCase();
        const upRes=await call("uploadFile",...addr,upBtn.id,q.filePath);
        if(upRes?.ok!==true)fail("UPLOAD");
        await delay(1000);
        // Handle Google Flow's rights consent dialog, wait for upload completion,
        // verify target file readiness when a prior image already enabled "添加到提示",
        // click "添加到提示" / "Add to prompt", and wait for the popup to close.
        let agreed=false;
        let sawConsent=false;
        let sawUploading=false;
        let addedToPrompt=false;
        const uploadingPrefix=/^(?:正在上传|正在上傳|Uploading(?:\s|$))/i;
        for(let i=0;i<60;i++){
          const after=await snapNow();
          const rights=after.find("Dialog",labels.uploadRights);
          if(rights.length===1){
            sawConsent=true;
            if(!agreed){
              const agree=after.find("Button",labels.uploadAgree);
              if(agree.length===1 && agree[0].enabled===true){
                if((await call("action",...addr,agree[0].id,"press","")).ok!==true)fail("UPLOAD");
                agreed=true;
                await delay(700);
                continue;
              }
            }
            await delay(350);
            continue;
          }
          if(!after.find("Button",labels.uploadMedia).length){
            return {uploaded:true,...(agreed?{consented:true}:{}),...(addedToPrompt?{attached:true}:{})};
          }
          const isUploading=after.find(["Text","ListItem"]).some(n=>labels.uploading.test(n.name) || uploadingPrefix.test(n.name));
          if(isUploading)sawUploading=true;
          const targetReady=after.find(["Image","ListItem","Text"]).some(n=>n.name.toLowerCase().includes(targetBase) && !uploadingPrefix.test(n.name));
          const addToPrompt=after.find("Button",labels.addToPrompt);
          const readyToAttach=!isUploading && (!hadAddBefore || targetReady || sawUploading);
          if(readyToAttach && addToPrompt.length===1 && addToPrompt[0].enabled===true && !addedToPrompt){
            if((await call("action",...addr,addToPrompt[0].id,"press","")).ok!==true)fail("UPLOAD");
            addedToPrompt=true;
            await delay(600);
            continue;
          }
          await delay(400);
        }
        if(sawConsent && !agreed)fail("UPLOAD");
        const finalCheck=await snapNow();
        if(finalCheck.find("Dialog",labels.uploadRights).length || finalCheck.find("Button",labels.uploadMedia).length)fail("UPLOAD");
        return {uploaded:true,...(agreed?{consented:true}:{}),...(addedToPrompt?{attached:true}:{})};
      }
      let w;
      if(q.op==="find"){
        if(!canonicalProject(q.url))fail("CHANGED");
        const list=projects.filter(v=>canonicalProject(v.url)===canonicalProject(q.url));
        if(!list.length)return {missing:true};
        w=unique(list,fail,"MULTIPLE");
      }else if(q.op==="connect" || q.op==="useWindow"){
        if(q.op==="connect" && validTarget(q.target)){
          w=unique(valid.filter(v=>matches(v,q.target) && !v.minimized),fail,"CONNECT");
        }else{
          w=unique(valid.filter(v=>v.front===true && !v.minimized),fail,q.op==="connect"?"CONNECT":"HOME");
        }
        if(q.op==="useWindow")return {target:{pid:w.pid,window:w.window}};
      }else{
        if(!validTarget(target))fail("WINDOW");
        const matching=valid.filter(v=>matches(v,target));
        if(!matching.length && (q.op==="follow" || q.op==="wait")){
          const result=await call("exists",target.pid,target.window);
          if(result.exists===false)fail(q.op==="wait"?"CLOSED":"WINDOW");
          if(q.op==="follow")return {waiting:true}; // Google sign-in and redirects are outside our scope.
        }
        w=unique(matching,fail,"CHANGED");
      }
      if(w.minimized)fail("PAGE");
      if(ref && (ref.doc!==w.doc || ref.url!==w.url))fail("CHANGED");
      const address=[w.pid,w.window,w.doc,w.url];
      let title=ref?.title,layout=ref?.layout;
      async function snapshot(){
        const {nodes,documentTitle}=await call("snapshot",...address);
        const page=windowsPage(nodes,fail);
        if(projectPage(w) && !(q.op==="follow" && page.welcome)){
          const identity=projectIdentity(page,documentTitle,fail);
          if((title!==undefined && title!==identity.title) || (layout && layout!==identity.layout))fail("CHANGED");
          title=identity.title;
          layout=page.layout=identity.layout;
          if(layout==="classic" && page.hasAgentSettings && (q.op==="quote" || q.op==="submit"))fail("DRAFT");
        }
        // Flow can show Try again while the original is still rendering.
        // Block a new send, but keep returning the inventory to the observer.
        page.siteNotice=page.find("Text",controls.siteError).length>0 && page.find("Button",controls.retry).length>0;
        if(page.siteNotice && (q.op==="quote" || q.op==="submit"))fail("SITE_ERROR");
        return page;
      }
      async function action(node,verb="press",text=""){
        if(!node || node.enabled!==true)fail("CONTROL");
        if((await call("action",...address,node.id,verb,text)).ok!==true)fail("CONTROL");
      }
      const until=async (ready,initial=250)=>{
        let s;
        for(let i=0;i<7;i++){
          await delay(i?170:initial);
          s=await snapshot();
          if(ready(s))break;
        }
        return s;
      };
      if(isHome(w.url)){
        if(!["follow","new"].includes(q.op))fail("CONNECT");
        if(q.url || q.created)return {waiting:true};
        const page=await snapshot();
        if(page.welcome && q.op==="follow")return {waiting:true,welcome:true};
        const buttons=page.find("Button",labels.newProject);
        const projects=page.find(["RadioButton","TabItem","Button"],/^(Projects|项目|專案)$/i);
        const clear=!page.welcome && !page.menu && !page.find("Dialog").length && projects.length===1;
        if(q.op==="follow" && clear && !buttons.length && projects[0].selected!==true)
          return {waiting:true,needsProjects:true};
        const ready=clear && projects[0].selected!==false && buttons.length===1 && buttons[0].enabled===true;
        const homeDoc=w.doc+"/"+w.url;
        if(q.op==="follow")return ready?{homeDoc}:{waiting:true};
        if(!ready || q.homeDoc!==homeDoc)fail("CHANGED");
        await action(buttons[0]);
        return {created:true};
      }
      if(q.op==="new" || (q.url && canonicalProject(q.url)!==canonicalProject(w.url)))fail("CHANGED");
      function editor(s,empty,allowRefs=false){
        const control=composer(s,fail);
        const {input,submit,kind}=control;
        if(kind==="agent")fail("DRAFT");
        if(kind!=="classic" && kind!==q.mode)fail("CHANGED");
        const refsOk=allowRefs && q.op==="submit";
        if(empty && (typeof input.value!=="string" || clean(input.value) ||
          (!refsOk && (submit.enabled!==false || s.find("Button",labels.clear).length)) ||
          (kind==="classic" && !agentOff(s))))fail("DRAFT");
        return control;
      }
      function clearMenus(s){
        if(s.panels.length || s.menu || s.settings || s.find(["List","Group"],labels.commands).length ||
          s.find("Dialog").length)fail("MENU");
      }
      const view=s=>({ref:{...bound(w),title,layout},items:s.media,pending:s.pending.length});
      let page=await snapshot();
      if(q.op==="follow" && page.welcome)return {waiting:true,welcome:true};
      if(q.op==="wait"){
        if(!ref)fail("CHANGED");
        if(page.pending.length>1)fail("ITEM");
        const item=page.pending[0];
        return {items:page.media,pending:page.pending.length,queued:!!item?.queued,...(page.siteNotice?{siteNotice:true}:{}),
          percent:item && (q.onlyPending || item.text?.includes(q.prompt)) ? item.percent : null};
      }
      composer(page,fail);
      if(["connect","find","follow"].includes(q.op))return view(page);
      if(!ref)fail("CHANGED");
      if(q.op==="status")return {items:page.media,pending:page.pending.length};
      if(q.op==="wakeQueue"){
        // Re-reading the selected document refreshes UIA without moving the
        // user's mouse, activating Chrome or refreshing a submitted page.
        return {raised:false};
      }
      if(q.op==="download"){
        clearMenus(page);
        const tile=s=>{
          if(s.pending.length || (q.expectedItems && !same(s.media,q.expectedItems)))fail("ITEM");
          const matches=s.items.filter(t=>t.title===q.title && t.mode===q.mode);
          if(matches.length===1)return matches[0].node;
          if(q.allowNewest && matches.length>1 && s.items[0]?.title===q.title && s.items[0]?.mode===q.mode){
            return s.items[0].node;
          }
          fail("ITEM");
        };
        const original=tile(page);
        if(typeof q.saveDir==="string" && q.saveDir){
          await call("show",w.pid,w.window);
          await delay(200);
        }
        await action(original,"menu");
        let menu=await until(s=>s.find("MenuItem",labels.download).length);
        if(!menu.find("MenuItem",labels.download).length && !menu.menu){
          await call("show",w.pid,w.window);
          await delay(250);
          await action(original,"menu");
          menu=await until(s=>s.find("MenuItem",labels.download).length,350);
        }
        if(tile(menu).id!==original.id)fail("ITEM");
        await action(menu.get("MenuItem",labels.download,"ORIGINAL"));
        const formats=await until(s=>s.find("MenuItem",labels.original).length || (q.prefer2k && s.find("MenuItem",/^2K$/i).length),400);
        if(tile(formats).id!==original.id)fail("ITEM");
        const pick=q.prefer2k && formats.find("MenuItem",/^2K$/i).length===1
          ? formats.get("MenuItem",/^2K$/i,"ORIGINAL")
          : formats.get("MenuItem",labels.original,"ORIGINAL");
        await action(pick);
        if(typeof q.saveDir==="string" && q.saveDir){
          const saved=await call("saveDownload",w.pid,w.window,q.saveDir,12000);
          if(saved?.saved===true && typeof saved.path==="string"){
            return {downloaded:true,savedPath:saved.path};
          }
        }
        return {downloaded:true};
      }
      if(!["account","quote","submit"].includes(q.op))fail("CONTROL");
      if(q.op!=="account" && (!q.expectedEmail || !["image","video"].includes(q.mode)))fail("ACCOUNT");
      clearMenus(page);
      await action(page.get(["Button","ComboBox"],labels.details,"ACCOUNT"));
      const active=await until(s=>{
        if(!s.panels.length)return false;
        const panel=unique(s.panels,fail,"ACCOUNT");
        if(!panel.members.some(n=>n.role==="Button" && labels.close.test(n.name)))return false;
        const {account}=inspectAccount(panel,fail);
        return account.email && account.credits!==undefined;
      });
      const {account,close}=inspectAccount(unique(active.panels,fail,"ACCOUNT"),fail);
      await action(close);
      page=await until(s=>!s.panels.length,140);
      if(page.panels.length || !account.email || (q.expectedEmail &&
         account.email.toLowerCase()!==q.expectedEmail.toLowerCase()))fail("ACCOUNT");
      if(q.op==="account")return {...view(page),account};

      if(page.pending.length)fail("BUSY");
      clearMenus(page);
      const mode=q.mode==="video"?labels.videoMode:labels.imageMode;
      const allowed=flowModels[q.mode];
      const model=q.model || allowed[0];
      if(!allowed.includes(model))fail("MODEL");
      const selected=(s,re)=>s.find("RadioButton",re).filter(n=>n.selected===true).length===1;
      const direct=layout==="chats";
      const modeSelected=s=>direct ? composer(s,fail).kind===q.mode : selected(s,mode);
      const manual=q.mode==="video"?"DIRECT_VIDEO":"DIRECT_IMAGE";
      if(direct && composer(page,fail).kind!==q.mode){
        // A confirmation must never switch modes or enter chat. On a quote
        // only, try Flow's own command picker without sending a message.
        if(q.op!=="quote")fail("CHANGED");
        let control=composer(page,fail);
        if(control.kind!=="chat"){
          if(control.submit.enabled!==false || typeof control.input.value!=="string" ||
             clean(control.input.value) || page.find("Button",labels.clear).length)fail("DRAFT");
          await action(control.remove,"removeCommand");
          page=await until(s=>s.find("Edit",labels.chat).length===1);
          control=composer(page,fail);
        }
        if(control.kind!=="chat")fail(manual);
        clearMenus(page);
        if(control.submit.enabled!==false || control.input.empty===false ||
           page.find("Button",labels.clear).length)fail("DRAFT");
        // Some UIA providers expose the chat label without a Value pattern.
        // Never try writing to that editor or claim it contains a draft.
        if(control.input.empty!==true)fail(manual);
        const option=labels[q.mode];
        try{
          await action(control.input,"commands");
          const picker=await until(s=>s.find("ListItem",option).length>0);
          const chat=picker.get("Edit",labels.chat,"CHANGED");
          if(chat.id!==control.input.id)fail("CHANGED");
          const list=picker.find(["List","Group","Custom"],labels.commands);
          const choices=picker.find("ListItem",option);
          if(chat.slash!==true || list.length!==1 || choices.length!==1 || choices[0].parent!==list[0].id){
            if(chat.slash===true)await action(chat,"resetCommands");
            fail(manual);
          }
          try{
            await action(choices[0],"chooseCommand");
          }catch(error){
            if(error.macCode!=="CONTROL")throw error;
            // An unavailable action or a lost acknowledgement is not a
            // reason to click twice. Check the resulting editor instead.
          }
          page=await until(s=>s.find("Edit",labels.direct).length===1);
          const remaining=page.find("Edit",labels.chat);
          if(remaining.length){
            if(remaining[0].id!==chat.id)fail("CHANGED");
            if(remaining[0].slash===true)await action(remaining[0],"resetCommands");
            else if(remaining[0].empty===false)fail("DRAFT");
            fail(manual);
          }
          if(!modeSelected(page))fail(manual);
          clearMenus(page);
        }catch(error){
          if(error.macCode==="CONTROL")fail(manual);
          throw error;
        }
      }
      if(q.op==="submit" && (direct ? q.expected?.direct!==q.mode : q.expected?.direct))fail("CHANGED");
      const readPrice=s=>priceFor(s,mode,model,fail);
      await action(editor(page,true,q.allowRefs===true).settings);
      let quote;
      try{
        let s=await until(v=>v.find("RadioButton",direct?labels.one:mode).length,380);
        if(!modeSelected(s)){
          if(direct || q.op==="submit")fail("CHANGED");
          await action(s.get("RadioButton",mode));
          s=await until(modeSelected,450);
        }
        if(!modeSelected(s))fail("COST");
        await action(s.get(["Button","ComboBox"],labels.family));
        const models=v=>v.find(["MenuItem","ListItem"]).filter(n=>n.name.replace(/^🍌\s*/u,"")===model);
        if(q.listModels && q.op==="quote"){
          const choices=await until(v=>v.menu);
          const options=choices.find(["MenuItem","ListItem"]);
          const available=allowed.filter(m=>{
            const matches=options.filter(n=>n.name.replace(/^🍌\s*/u,"")===m);
            return matches.length===1 && matches[0].enabled;
          });
          await action(choices.get(["Button","ComboBox"],labels.family));
          if((await until(v=>!v.menu)).menu)fail("MENU");
          if(!available.length)fail("MODEL");
          return {models:available,account};
        }
        const choices=await until(v=>models(v).length);
        await action(unique(models(choices),fail,"MODEL"));
        s=await until(v=>!v.menu && modeSelected(v),500);
        if(!modeSelected(s) || s.menu)fail("COST");
        if(q.aspectRatio && /^\d+:\d+$/.test(q.aspectRatio)){
          const aspectBtn=s.find(["Button","ComboBox"],labels.aspect);
          if(aspectBtn.length===1){
            const curName=aspectBtn[0].name;
            if(!new RegExp("[：:]\\s*"+q.aspectRatio.replace(":","\\:")+"(?:\\s|$)").test(curName)){
              await action(aspectBtn[0]);
              const ratioRe=new RegExp("^"+q.aspectRatio.replace(":","\\:")+"(?:\\s|$)");
              const aspOpen=await until(v=>v.find(["MenuItem","RadioButton"],ratioRe).length===1,350);
              const opt=aspOpen.find(["MenuItem","RadioButton"],ratioRe);
              if(opt.length!==1)fail("COST");
              await action(opt[0]);
              s=await until(v=>!v.menu && modeSelected(v),400);
              if(s.menu){
                const closeAsp=s.find(["Button","ComboBox"],labels.aspect);
                if(closeAsp.length===1){
                  await action(closeAsp[0]);
                  s=await until(v=>!v.menu && modeSelected(v),350);
                }
              }
              const checkBtn=s.find(["Button","ComboBox"],labels.aspect);
              if(checkBtn.length===1 && !new RegExp("[：:]\\s*"+q.aspectRatio.replace(":","\\:")+"(?:\\s|$)").test(checkBtn[0].name))fail("COST");
            }
          }
        }
        if(q.resolution && /^(?:1K|2K|4K)$/i.test(q.resolution)){
          const resRe=new RegExp("^"+q.resolution+"$","i");
          const resRadios=s.find("RadioButton",resRe);
          if(resRadios.length===1 && resRadios[0].selected!==true){
            await action(resRadios[0]);
            s=await until(v=>v.find("RadioButton",resRe).some(r=>r.selected===true),450);
          }
        }
        if(!selected(s,labels.one)){
          if(q.op==="submit")fail("CHANGED");
          await action(s.get("RadioButton",labels.one));
          s=await until(v=>selected(v,labels.one),450);
        }
        quote=readPrice(s);
        await delay(460);
        if(!same(readPrice(await snapshot()),quote))fail("COST");
      }finally{
        if(!signal?.aborted){
          let last=await snapshot();
          if(last.menu && last.find(["Button","ComboBox"],labels.aspect).length===1){
            await action(last.find(["Button","ComboBox"],labels.aspect)[0]);
            last=await until(v=>!v.menu,250);
          }
          if(last.settings && !last.menu)await action(last.get(["Button","ComboBox"],labels.trigger));
        }
      }
      if(q.op==="quote")return {account,...quote};
      if(!q.prompt || !same(quote,q.expected) || !(q.expires>now()) || !Array.isArray(q.before))fail("CHANGED");
      const before=await until(s=>!s.settings);
      clearMenus(before);
      if(before.pending.length || !same(before.media,q.before))fail("CHANGED");
      const {input}=editor(before,true,q.allowRefs===true);
      await action(input,"set",q.prompt);
      await delay(550);
      const after=await snapshot();
      clearMenus(after);
      const ready=editor(after,false);
      if(ready.input.id!==input.id || clean(ready.input.value)!==q.prompt || ready.submit.enabled!==true ||
         after.pending.length || (!direct && !agentOff(after)) ||
         !same(after.media,q.before) || !(q.expires>now()))fail("INPUT");
      signal?.throwIfAborted();
      // The receipt is already durable. Once the request leaves this process,
      // even a lost native acknowledgement must never trigger another press.
      try{await action(ready.submit);}catch{fail("UNCERTAIN");}
      return {submitted:true,items:after.media};
    },signal,clientOptions);}catch(error){
      if(error.macCode)throw error;
      signal?.throwIfAborted();
      if(q.op==="support")return {mac:"unavailable"};
      fail(q.op==="submit"?"PRECHECK":q.op==="uploadRef"?"UPLOAD":"PAGE");
    }
  }
  async function open(settings,url=home){
    if(settings)fail("CONTROL");
    await run({op:"window",url:validateUrl(url)});
  }
  const validAbsDir=dir=>typeof dir==="string" && /^[A-Z]:[\\/]/i.test(dir) &&
    path.win32.isAbsolute(dir) && path.win32.parse(dir).root!==dir;
  async function downloadsDirectory(signal){
    const downloads=folders?.resolve() ?? (await withClient(client=>client.call("support"),signal)).downloads;
    if(!validAbsDir(downloads))fail("ORIGINAL");
    return downloads;
  }
  async function downloadsDirectories(signal){
    const candidates=[];
    const seen=new Set();
    const add=dir=>{
      if(!validAbsDir(dir))return;
      const key=path.win32.resolve(dir).toLowerCase();
      if(seen.has(key))return;
      seen.add(key);
      candidates.push(dir);
    };
    add(folders?.resolve());
    try{
      add((await withClient(client=>client.call("support"),signal)).downloads);
    }catch{}
    if(!candidates.length)fail("ORIGINAL");
    return candidates;
  }
  async function watch(title,file,options){
    const dirs=await downloadsDirectories(options?.signal);
    const active=[];
    for(const directory of dirs){
      try{
        active.push(watchOriginal(title,file,{...options,directory}));
      }catch{}
    }
    if(!active.length)fail("ORIGINAL");
    if(active.length===1)return active[0];
    let settled=false;
    let remaining=active.length;
    let lastError;
    const cancel=()=>{
      if(settled)return;
      settled=true;
      for(const w of active){
        try{w.cancel();}catch{}
      }
    };
    const result=new Promise((resolve,reject)=>{
      for(const w of active){
        w.result.then(
          val=>{
            if(settled)return;
            settled=true;
            for(const other of active){
              if(other!==w){try{other.cancel();}catch{}}
            }
            resolve(val);
          },
          err=>{
            lastError=err;
            remaining-=1;
            if(!settled && remaining===0){
              settled=true;
              reject(lastError);
            }
          }
        );
      }
    });
    result.catch(()=>{});
    return {result,cancel};
  }
  return {run,open,watch,downloadsDirectory,downloadsDirectories};
}
