import test from "node:test";
import assert from "node:assert/strict";
import {macScript} from "../src/engines/flow-mac-ui.mjs";
import {controls} from "../src/engines/flow-controls.mjs";

// Run the shipped JXA logic against an in-memory accessibility tree. No native
// calls, browser access or network requests. The simulated app stays in front.
function fixture({picker=false,zh=false,tw=false,chrome159=false,labels={}}={}){
  const array=items=>({count:items.length,objectAtIndex:i=>items[i]});
  let next=0;
  const make=(role,name,props={})=>({id:++next,AXRole:role,AXTitle:name,AXEnabled:true,...props});
  const button=name=>make("AXButton",name);
  const radio=name=>make("AXRadioButton",name,{AXValue:1});
  const title="Paper boats";
  const doc=make("AXWebArea","Google Flow - "+title,{AXURL:{absoluteString:"https://flow.google.com/project/50147ca3-7ddf-4e5c-bd4f-d7e453266464"}});
  const win=make("AXWindow",doc.AXTitle,{AXChildren:array([doc])});
  const newWindow=make("AXMenuItem","New Window");
  const menu=make("AXMenu","",{AXChildren:array([newWindow])});
  const file=make("AXMenuBarItem","File",{AXChildren:array([menu])});
  const app={AXWindows:array([win]),AXMenuBar:make("AXMenuBar","",{AXChildren:array([file])})};
  const browser={active:true,bundleURL:{path:"Chrome"},processIdentifier:100,activationPolicy:0};
  const input=make("AXTextArea","",{AXValue:""});
  const start=button("Start generation"),settings=button("Settings trigger"),family=button("Select model family");
  const s={title,doc,input,win,app,browser,kind:"chat",events:[],credits:0,hints:[],delays:[],
    documents(...docs){win.AXChildren=array(docs);},
    windows(...wins){app.AXWindows=array(wins);},
    window:name=>make("AXWindow",name)};
  if(tw){
    doc.AXTitle=win.AXTitle="Google Flow："+title;
    file.AXTitle="檔案";
    newWindow.AXTitle="開新視窗";
  }
  if(chrome159)input.AXValue="\n";
  const tree=()=>{
    if(s.loading)return array([]);
    input.AXTitle=s.kind==="chat"?"Describe your goal, @ to add media, / for direct prompting":"Describe the "+s.kind;
    start.AXEnabled=!!input.AXValue?.trim();
    const controls=[make("AXLink","All media"),make("AXLink","Chats"),
      make("AXHeading","All media",{AXValue:2}),make("AXHeading","Yesterday",{AXValue:2}),input,start];
    if(s.extraHeadings)controls.push(...s.extraHeadings);
    if(s.notice)controls.push(make("AXStaticText","",{AXValue:s.notice}));
    if(s.retry)controls.push(button(s.retry));
    if(s.kind==="chat")controls.push(button("Agent settings, Standard"));
    else controls.push(button("Remove command"),settings);
    if(s.overlap)controls.push(button("Agent settings"));
    const video=s.kind==="video";
    if(s.settings){
      controls.push(family,radio("x1"),make("AXLink",s.priceText ?? s.credits+" credits"));
      if(video)controls.push(radio("16:9"),radio("360p 360p generates faster at lower resolution"),make("AXStaticText","",{AXValue:"8 Sec"}));
      else controls.push(button("Aspect ratio: 16:9"),radio("2k"));
      if(s.menu){controls.push(make("AXMenuItem",video?"Omni 1.2 Flash":"🍌 Nano Banana 3")); for(const m of s.models||[])controls.push(make("AXMenuItem",m));}
    }
    if(picker && s.kind==="chat" && input.AXValue?.trim()==="/" && !s.noMenu){
      const option=(cmd,en,cn,trad)=>{
        const text=cmd+" "+(tw?trad:zh?cn:en);
        return chrome159?make("AXStaticText","",{AXValue:text}):make("AXListBoxOption",text);
      };
      const choices=[option("/image","Generate an image directly","直接生成图片","直接生成圖片"),
        option("/video","Generate a video directly","直接生成视频","直接生成影片")];
      if(s.ambiguous)choices.push(choices[0]);
      if(chrome159)controls.push(button(tw?"清除提示詞":"Clear prompt"));
      if(s.outsideList)controls.push(...choices);
      else controls.push(make("AXList",zh||tw?"指令":"Commands",{AXChildren:array(choices)}));
    }
    if(tw)for(const c of controls)c.AXTitle=({"All media":"所有媒體","Chats":"對話",
      "Describe your goal, @ to add media, / for direct prompting":"請說明目標，輸入 @ 可新增媒體，輸入 / 可直接輸入提示詞",
      "Describe the image":"描述圖片","Describe the video":"請說明影片","Agent settings, Standard":"智慧代理設定",
      "Remove command":"刪除指令","Settings trigger":"生成設定","Start generation":"開始生成",
      "Select model family":"選擇模型系列","Aspect ratio: 16:9":"長寬比：16:9",...labels})[c.AXTitle]||c.AXTitle;
    if(zh)for(const c of controls)c.AXTitle=({"All media":"所有媒体","Chats":"聊天",
      "Describe your goal, @ to add media, / for direct prompting":"描述目标，@ 添加媒体，/ 直接输入提示词",
      "Describe the image":"描述图片","Describe the video":"描述视频","Agent settings, Standard":"智能体设置，标准",
      "Remove command":"移除指令","Settings trigger":"生成设置","Start generation":"开始生成",...labels})[c.AXTitle]||c.AXTitle;
    return array(controls);
  };
  const $=Object.assign(v=>v,{
    NSWorkspace:{sharedWorkspace:{URLForApplicationWithBundleIdentifier:()=>browser.bundleURL}},
    NSRunningApplication:{runningApplicationsWithBundleIdentifier:id=>array(id==="com.google.Chrome"?[browser]:[])},
    kCFBooleanTrue:{ref:true}, AXIsProcessTrusted:()=>!s.untrusted, AXUIElementCreateApplication:()=>app,CFHash:e=>e.id,
    AXUIElementCopyAttributeValue(e,k,r){
      const value=e===doc && k==="AXChildren"?tree():e[k];
      if(value===undefined)return 1;
      r[0]=value;return 0;
    },
    AXUIElementPerformAction(e){
      s.events.push(e.AXTitle||e.AXValue);
      if(e===newWindow)s.onOpen();
      else if(e.AXRole==="AXListBoxOption" || e.AXRole==="AXStaticText"){
        s.kind=(e.AXTitle||e.AXValue).startsWith("/image")?"image":"video";
        input.AXValue=chrome159?"\n":"";
      }
      else if(["Remove command","移除指令","刪除指令"].includes(e.AXTitle))s.kind="chat";
      else if(e===settings)s.settings=!s.settings;
      else if(e===family)s.menu=!s.menu;
      else if(e.AXRole==="AXMenuItem")s.menu=false;
      else assert.equal(e,start);
      return 0;
    },
    AXUIElementSetAttributeValue(e,k,str){
      if(e===app){
        s.hints.push([k,str]);
        if(k===s.unsupported)throw Error("unsupported attribute");
        return 0;
      }
      assert.equal(e,input);
      if(picker && s.kind==="chat"){
        assert.ok(str==="/" || (str==="" && input.AXValue.trim()==="/"));
        s.events.push("picker:"+str);
        input[k]=chrome159?str+"\n":str;
        return 0;
      }
      assert.notEqual(s.kind,"chat");
      s.events.push("write");
      input[k]=str;
      if(s.switchAfterInput)s.kind="chat";
      return 0;
    }
  });
  if(picker)$.AXUIElementIsAttributeSettable=(e,k,r)=>{r[0]=true;return 0;};
  const ObjC={import(){},unwrap:v=>v,castRefToObject:r=>r};
  const execute=Function("$","ObjC","Ref","delay",macScript+"\nreturn execute;")($,ObjC,()=>[],t=>{
    s.delays.push(t);
    s.onDelay?.();
  });
  const {ref}=execute({op:"connect"});
  s.hints.length=0;
  return {s,ref,execute,quote:mode=>execute({op:"quote",ref,mode})};
}

test("Mac login accepts Chrome profile suffixes only on the single new front window",()=>{
  for(const title of ["New Tab - Google Chrome","新标签页 - Google Chrome - 工作 1","新分頁 – Google Chrome – 個人","New Tab - Google Chrome - Team - A"]){
    const {s,execute}=fixture();
    const added=s.window(title);
    s.onOpen=()=>s.windows(added,s.win);
    assert.equal(execute({op:"window"}).target.window,String(added.id));
    assert.deepEqual(s.events,["New Window"]);
  }
});

test("Mac login rejects private, unrelated, background and ambiguous windows without opening a second one",()=>{
  for(const state of ["New Tab - Google Chrome - Incognito","新标签页 - Google Chrome - 无痕模式","New Tab - Google Chrome Canary","Page - Google Chrome - Team","New Tab - Google Chrome - ","background","multiple"]){
    const {s,execute}=fixture();
    const added=s.window("New Tab - Google Chrome - Personal");
    s.onOpen=()=>{
      if(state==="background")s.windows(s.win,added);
      else if(state==="multiple")s.windows(added,s.window(added.AXTitle),s.win);
      else s.windows(s.window(state),s.win);
    };
    assert.throws(()=>execute({op:"window"}),{code:"WINDOW"});
    assert.deepEqual(s.events,["New Window"]);
  }
});

test("Mac requests web accessibility after trust and retries a missing document once for profiles and connect",()=>{
  for(const op of ["accounts","connect"]){
    const {s,execute,ref}=fixture();
    s.win.AXTitle+=" - Google Chrome - Profile 2";
    s.unsupported="AXEnhancedUserInterface";
    s.documents();
    s.onDelay=()=>s.documents(s.doc);
    const result=execute({op});
    assert.deepEqual(s.hints,[["AXEnhancedUserInterface",true],["AXManualAccessibility",true]]);
    assert.deepEqual(s.delays,[.25]);
    if(op==="accounts"){
      assert.equal(result.incomplete,false);
      assert.equal(result.refs.length,1);
      assert.equal(result.refs[0].url,ref.url);
    }else assert.deepEqual(result.ref,ref);
    assert.deepEqual(s.events,[]);
  }
  const {s,execute}=fixture();
  s.untrusted=true;
  assert.throws(()=>execute({op:"window"}),{code:"PERMISSION"});
  assert.deepEqual(s.hints,[]);
  assert.deepEqual(s.events,[]);
});

test("Mac direct selection follows the actual Chrome window even when AXWindows is out of order",()=>{
  for(const attr of ["AXMainWindow","AXFocusedWindow"]){
    const {s,execute,ref}=fixture();
    const unrelated=s.window("Other tab - Google Chrome");
    s.windows(unrelated,s.win);
    s.app[attr]=s.win;
    assert.deepEqual(execute({op:"connect",frontOnly:true}).ref,ref);
    assert.equal(execute({op:"useWindow"}).target.window,ref.window);
    s.windows(s.win,unrelated);
    s.app[attr]=unrelated;
    assert.throws(()=>execute({op:"connect",frontOnly:true}),{code:"CONNECT"});
    assert.throws(()=>execute({op:"useWindow"}),{code:"HOME"});
    assert.deepEqual(s.events,[]);
  }
});

test("Mac never guesses a document when the window signals conflict or change mid-read",()=>{
  const {s,execute}=fixture();
  const duplicate=s.window(s.win.AXTitle);
  s.windows(s.win,duplicate);
  assert.throws(()=>execute({op:"connect"}),{code:"CONNECT"});
  assert.throws(()=>execute({op:"useWindow"}),{code:"HOME"});
  s.app.AXFocusedWindow=duplicate;
  s.app.AXMainWindow=s.win;
  assert.throws(()=>execute({op:"connect"}),{code:"CONNECT"});
  s.app.AXFocusedWindow=s.win;
  s.documents();
  s.onDelay=()=>{s.documents(s.doc);s.app.AXFocusedWindow=s.app.AXMainWindow=duplicate;};
  assert.throws(()=>execute({op:"connect"}),{code:"CHANGED"});
  assert.deepEqual(s.events,[]);
});

test("Mac tolerates an empty Chrome tree only while the original document is still selected",()=>{
  for(const op of ["connect","find"]){
    const {s,execute,ref}=fixture();
    s.loading=true;
    s.onDelay=()=>{s.loading=false;};
    assert.deepEqual(execute({op,url:ref.url}).ref,ref);
    s.loading=true;
    s.onDelay=()=>{s.loading=false;s.documents({...s.doc,id:9901});};
    assert.throws(()=>execute({op,url:ref.url}),{code:"CHANGED"});
    assert.deepEqual(s.events,[]);
  }
});

test("Mac direct connection tolerates a late document with an unchanged front window",()=>{
  const {s,execute,ref}=fixture();
  s.documents();
  s.onDelay=()=>{if(s.delays.length===2)s.documents(s.doc);};
  assert.deepEqual(execute({op:"connect"}).ref,ref);
  assert.deepEqual(s.delays,[.25,.4]);
  assert.deepEqual(s.events,[]);
});

test("Mac document retry never accepts missing, ambiguous or changed projects",()=>{
  const {s,execute,ref}=fixture();
  s.documents();
  assert.deepEqual(execute({op:"accounts"}),{refs:[],incomplete:true});
  assert.throws(()=>execute({op:"connect"}),{code:"CONNECT"});
  s.documents(s.doc,s.doc);
  assert.throws(()=>execute({op:"connect"}),{code:"CONNECT"});
  assert.deepEqual(s.delays,[.25,.25,.4]);
  s.documents();
  s.onDelay=()=>s.documents({...s.doc,id:999});
  assert.throws(()=>execute({op:"quote",ref,mode:"image"}),{code:"CHANGED"});
  s.documents();
  s.onDelay=()=>s.documents({...s.doc,AXURL:{absoluteString:"https://example.org/"}});
  assert.throws(()=>execute({op:"connect"}),{code:"CONNECT"});
  s.documents();
  s.onDelay=()=>{s.documents(s.doc);s.windows(s.window(s.win.AXTitle),s.win);};
  assert.throws(()=>execute({op:"connect"}),{code:"CHANGED"});
  assert.deepEqual(s.events,[]);
});

test("Mac Chats binds the document instead of the date and never writes to a chat",()=>{
  const {s,ref,quote}=fixture();
  assert.equal(ref.title,s.title);
  assert.equal(ref.layout,"chats");
  assert.throws(()=>quote("image"),{code:"DIRECT_IMAGE"});
  assert.throws(()=>quote("video"),{code:"DIRECT_VIDEO"});
  delete s.input.AXValue;
  assert.throws(()=>quote("video"),{code:"DIRECT_VIDEO"});
  s.kind="video";
  assert.throws(()=>quote("video"),{code:"DRAFT"});
  s.kind="chat";
  s.input.AXValue="User draft";
  assert.throws(()=>quote("video"),{code:"DRAFT"});
  s.doc.AXTitle="Google Flow - Changed";
  assert.throws(()=>quote("image"),{code:"CHANGED"});
  assert.deepEqual(s.events,[]);
});
test("Mac reads localized single-output costs and stops on malformed or changed prices",()=>{
  for(const [label,amount] of [["0 个点数",0],["24 个点数",24],["8 個點數",8],["1,024 個 AI 積分",1024],["8 个积分",8],
    ["0 个 Google Flow 点数"],["1,02 点数"],["24 个点数 / 月"],["8-24 个点数"],["9007199254740992 credits"]]){
    const {s,ref,quote,execute}=fixture();
    s.kind=amount===0?"image":"video";
    s.priceText=label;
    if(amount===undefined)assert.throws(()=>quote(s.kind),{code:"COST"});
    else{
      const expected=quote(s.kind);
      assert.equal(expected.credits,amount);
      s.priceText=(amount+1)+" 个点数";
      assert.throws(()=>execute({op:"submit",ref,mode:s.kind,expected,prompt:"Lake",before:[],expires:Date.now()+60000}));
    }
    assert.ok(!s.events.includes("write") && !s.events.includes("Start generation"));
  }
});

test("Mac Chats quotes direct modes only, and refuses changed modes before and after typing",()=>{
  const {s,ref,quote,execute}=fixture();
  s.kind="image";
  assert.equal(quote("image").credits,0);
  assert.equal(s.settings,false);
  s.kind="video";
  s.credits=8;
  const expected=quote("video");
  assert.equal(expected.direct,"video");
  assert.equal(expected.credits,8);
  assert.equal(expected.details,"Omni 1.2 Flash · 16:9 · 360p · 8 Sec");
  const approved={op:"submit",ref,mode:"video",expected,prompt:"Original prompt",before:[],expires:Date.now()+60000};
  s.kind="image";
  assert.throws(()=>execute(approved),{code:"CHANGED"});
  assert.ok(!s.events.includes("write"));
  s.kind="video";
  s.switchAfterInput=true;
  assert.throws(()=>execute(approved),{code:"INPUT"});
  assert.ok(s.events.includes("write"));
  assert.ok(!s.events.includes("Start generation"));
});

test("Mac English and Chinese chat menus switch empty modes only during a quote",()=>{
  for(const zh of [false,true]){
    const {s,quote,ref,execute}=fixture({picker:true,zh});
    assert.equal(quote("image").direct,"image");
    assert.equal(quote("video").direct,"video");
    assert.equal(s.input.AXValue,"");
    assert.equal(s.events.filter(e=>e==="picker:/").length,2);
    assert.ok(!s.events.some(e=>["write","Start generation","开始生成"].includes(e)));
    s.input.AXValue="keep me";
    assert.throws(()=>quote("image"),{code:"DRAFT"});
    assert.equal(s.input.AXValue,"keep me");
    s.input.AXValue="";
    assert.throws(()=>execute({op:"submit",mode:"image",ref}),{code:"CHANGED"});
    assert.equal(s.kind,"video");
  }
});
test("Mac removes only its own slash when the command list is missing or ambiguous",()=>{
  for(const flag of ["noMenu","ambiguous"]){
    const {s,quote}=fixture({picker:true});
    s[flag]=true;
    assert.throws(()=>quote("image"),{code:"DIRECT_IMAGE"});
    assert.equal(s.input.AXValue,"");
    assert.deepEqual(s.events,["picker:/","picker:"]);
  }
  const {s,quote}=fixture({picker:true});
  s.onDelay=()=>{if(s.input.AXValue==="/")s.input.AXValue="new draft";};
  assert.throws(()=>quote("image"));
  assert.equal(s.input.AXValue,"new draft");
});

test("Mac reads only unique current-mode models and quotes the user's selection without sending",()=>{
  const {s,ref,execute}=fixture({picker:true});
  s.kind="image";
  s.models=["🍌 Nano Banana 2","Nano Banana Pro","Nano Banana Pro","Veo 3.1","Unrelated"];
  const req={op:"quote",ref,mode:"image"};
  assert.deepEqual(execute({...req,listModels:true}).models,["Nano Banana 3","Nano Banana 2"]);
  assert.ok(!s.menu && !s.settings);
  assert.match(execute({...req,model:"Nano Banana 2"}).details,/^Nano Banana 2 ·/);
  assert.throws(()=>execute({...req,model:"Veo 3.1"}),{code:"MODEL"});
  assert.ok(!s.events.includes("write") && !s.events.includes("Start generation"));
});

test("Mac exposes a retry notice during observation but still blocks a new submission",()=>{
  const {s,ref,execute}=fixture();
  const wait=()=>execute({op:"wait",ref,onlyPending:true});
  s.notice="Something went wrong. Please try again.";
  assert.equal(wait().siteNotice,undefined);
  s.retry="Try again";
  assert.equal(wait().siteNotice,true);
  assert.throws(()=>execute({op:"quote",mode:"image",ref}),{code:"SITE_ERROR"});
  assert.throws(()=>execute({op:"submit",mode:"image",ref}),{code:"SITE_ERROR"});
  s.notice="Chat: Something went wrong. Please try again.";
  assert.equal(wait().siteNotice,undefined);
  s.notice="发生错误，请重试。";
  s.retry="重试";
  assert.equal(wait().siteNotice,true);
  assert.deepEqual(s.events,[]);
});

test("Mac zh-TW Chrome 159 opens the profile window and quotes static commands without submitting",()=>{
  const {s,quote,execute,ref}=fixture({picker:true,tw:true,chrome159:true});
  assert.equal(ref.title,"Paper boats");
  for(const mode of ["image","video"]){
    s.priceText=mode==="image"?"0 點":"15 點";
    const result=quote(mode);
    assert.equal(result.direct,mode);
    assert.equal(result.credits,mode==="image"?0:15);
    assert.ok(result.details.includes("16:9"));
    assert.equal(s.input.AXValue,"\n");
  }
  assert.deepEqual(s.events.filter(v=>v.startsWith("/")),["/image 直接生成圖片","/video 直接生成影片"]);
  assert.ok(!s.events.includes("開始生成") && !s.events.includes("write"));
  const added=s.window("新分頁 - Google Chrome - 個人");
  s.onOpen=()=>s.windows(added,s.win);
  assert.equal(execute({op:"window"}).target.window,String(added.id));
  assert.equal(s.events.at(-1),"開新視窗");
});

test("Mac Chrome 159 ignores static commands outside the picker and only undoes its own slash",()=>{
  for(const flag of ["outsideList","ambiguous","noMenu"]){
    const {s,quote}=fixture({picker:true,chrome159:true});
    s[flag]=true;
    assert.throws(()=>quote("image"),{code:"DIRECT_IMAGE"});
    assert.deepEqual(s.events,["picker:/","picker:"]);
  }
  for(const draft of [undefined,"/"," \n","/new\n","保留草稿"]){
    const {s,quote}=fixture({picker:true,chrome159:true});
    s.input.AXValue=draft;
    assert.throws(()=>quote("image"));
    assert.equal(s.input.AXValue,draft);
    assert.deepEqual(s.events,[]);
  }
});

test("Mac zh-TW quotes live 設定觸發條件, 選取模型系列 and 顯示比例 labels without matching bare 設定",()=>{
  const live={"Settings trigger":"設定觸發條件","Select model family":"選取模型系列","Aspect ratio: 16:9":"顯示比例：16:9"};
  const {s,quote}=fixture({picker:true,tw:true,chrome159:true,labels:live});
  for(const mode of ["image","video"]){
    s.priceText=mode==="image"?"0 點":"15 點";
    const result=quote(mode);
    assert.equal(result.direct,mode);
    assert.equal(result.credits,mode==="image"?0:15);
    assert.ok(result.details.includes("16:9"));
  }
  assert.ok(s.events.includes("設定觸發條件") && s.events.includes("選取模型系列"));
  assert.ok(!s.events.includes("開始生成") && !s.events.includes("write"));
  const sidebar=fixture({picker:true,tw:true,chrome159:true,labels:{"Settings trigger":"設定"}});
  assert.ok(!controls.trigger.test("設定"));
  assert.throws(()=>sidebar.quote("image"),{code:"CONTROL"});
});

function classicFixture({zh=false}={}){
  const array=items=>({count:items.length,objectAtIndex:i=>items[i]});
  let next=0;
  const make=(role,name,props={})=>({id:++next,AXRole:role,AXTitle:name,AXEnabled:true,...props});
  const button=name=>make("AXButton",name);
  const radio=(name,v=1)=>make("AXRadioButton",name,{AXValue:v});
  const title="Paper boats";
  const url="https://flow.google.com/project/50147ca3-7ddf-4e5c-bd4f-d7e453266464";
  const doc=make("AXWebArea","Google Flow - "+title,{AXURL:{absoluteString:url}});
  const win=make("AXWindow",doc.AXTitle,{AXChildren:array([doc])});
  const app={AXWindows:array([win]),AXMenuBar:make("AXMenuBar","",{AXChildren:array([])})};
  const browser={active:true,bundleURL:{path:"Chrome"},processIdentifier:100,activationPolicy:0};
  const input=make("AXTextArea",zh?"您希望创作什么？":"What do you want to create?",{AXValue:""});
  const goalInput=make("AXTextArea",zh?"描述目标":"Describe your goal",{AXValue:""});
  const start=button(zh?"开始生成":"Start generation");
  const settings=button(zh?"生成设置":"Settings trigger");
  const family=button(zh?"选择模型":"Select model family");
  const details=button(zh?"账号详情":"Account details");
  const closeAcct=button(zh?"关闭账号面板":"Close account panel");
  const agentBox=make("AXCheckBox",zh?"Flow 智能体":"Flow Agent",{AXValue:0});
  const s={title,doc,win,input,app,browser,events:[],settings:false,menu:false,accountOpen:false,variant:null,overlap:false,missingSettings:false,
    windows(...wins){app.AXWindows=array(wins);},
    email:"user@example.com",credits:1050};
  const tree=()=>{
    start.AXEnabled=!!input.AXValue?.trim();
    const list=[make("AXHeading",title,{AXValue:1}),start];
    if(!s.hideDetails)list.push(details);
    if(s.loading)return array([]);
    if(s.accountOpen){
      list.push(make("AXGroup",zh?"账号设置":"Account settings",{AXChildren:array([
        make("AXStaticText","",{AXValue:s.email}),
        make("AXLink",zh?"切换账号":"Switch account"),
        make("AXLink",s.credits+" Google Flow credits"),
        make("AXGroup","",{AXChildren:array([closeAcct])}),
      ])}));
    }
    if(s.variant==="panel"){
      list.push(make("AXHeading",zh?"未命名的会话":"Untitled session",{AXValue:2}),
        button(zh?"智能体设置":"Agent settings"),input);
    }else if(s.variant==="bottom"){
      list.push(button(zh?"智能体设置":"Agent settings"),
        make("AXCheckBox",zh?"Flow 智能体":"Flow Agent",{AXValue:1}),goalInput);
    }else{
      if(!s.missingSettings)list.push(settings);
      list.push(agentBox,input);
      if(s.overlap)list.push(button(zh?"智能体设置":"Agent settings"));
    }
    if(s.settings){
      list.push(family,radio(zh?"图片":"Image"),radio("x1"),button("Aspect ratio: 16:9"),
        radio("2k"),make("AXLink","0 credits"));
      if(s.menu)list.push(make("AXMenuItem","🍌 Nano Banana 3"));
    }
    return array(list);
  };
  const $=Object.assign(v=>v,{
    NSWorkspace:{sharedWorkspace:{URLForApplicationWithBundleIdentifier:()=>browser.bundleURL}},
    NSRunningApplication:{runningApplicationsWithBundleIdentifier:id=>array(id==="com.google.Chrome"?[browser]:[])},
    kCFBooleanTrue:{ref:true}, AXIsProcessTrusted:()=>true, AXUIElementCreateApplication:()=>app, CFHash:e=>e.id,
    AXUIElementCopyAttributeValue(e,k,r){
      const value=e===doc && k==="AXChildren"?tree():e[k];
      if(value===undefined)return 1;
      r[0]=value;return 0;
    },
    AXUIElementPerformAction(e,action){
      if(action==="AXRaise"){
        s.events.push("raise:"+e.id);
        s.windows(e,...Array.from({length:app.AXWindows.count},(_,i)=>app.AXWindows.objectAtIndex(i)).filter(w=>w!==e));
        return 0;
      }
      s.events.push(e.AXTitle||e.AXValue);
      s.onAction?.(e);
      if(e===details)s.accountOpen=true;
      else if(e===closeAcct)s.accountOpen=false;
      else if(e===settings)s.settings=!s.settings;
      else if(e===family)s.menu=!s.menu;
      else if(e.AXRole==="AXMenuItem")s.menu=false;
      else assert.equal(e,start);
      return 0;
    },
    AXUIElementSetAttributeValue(e,k,str){
      if(e===app)return 0;
      assert.equal(e,input);
      s.events.push("write");
      input[k]=str;
      s.onAction?.("write");
      return 0;
    }
  });
  const ObjC={import(){},unwrap:v=>v,castRefToObject:r=>r};
  const execute=Function("$","ObjC","Ref","delay",macScript+"\nreturn execute;")($,ObjC,()=>[],()=>s.onDelay?.());
  return {s,win,url,execute};
}

test("Mac rechecks a delayed account control on the same document without replaying the click",()=>{
  const {s,execute}=classicFixture();
  const {ref}=execute({op:"connect"});
  s.hideDetails=true;
  let ticks=0;
  s.onDelay=()=>{ if(++ticks===2)s.hideDetails=false; };
  assert.equal(execute({op:"account",ref}).account.email,s.email);
  assert.deepEqual(s.events,["Account details","Close account panel"]);
  s.events.length=0;
  s.hideDetails=true;
  s.onDelay=()=>{s.doc.id++;s.hideDetails=false;};
  assert.throws(()=>execute({op:"account",ref}),{code:"CHANGED"});
  assert.deepEqual(s.events,[]);
});

test("Mac account reads respect the active Chrome window and restore background stacking",()=>{
  const {s,execute}=classicFixture();
  const {ref}=execute({op:"connect"});
  const other={...s.win,id:9902,AXTitle:"Other tab"};
  s.windows(other,s.win);
  s.app.AXMainWindow=s.win;
  assert.equal(execute({op:"account",ref}).account.email,s.email);
  assert.deepEqual(s.events,["Account details","Close account panel"]);
  s.events.length=0;
  s.app.AXMainWindow=other;
  assert.throws(()=>execute({op:"account",ref}),{code:"BACKGROUND"});
  assert.deepEqual(s.events,[]);
  s.browser.active=false;
  assert.equal(execute({op:"account",ref}).account.email,s.email);
  assert.deepEqual(s.events,["raise:"+s.win.id,"Account details","Close account panel","raise:"+other.id]);
  assert.equal(s.app.AXWindows.objectAtIndex(0),other);
});

test("Mac account check waits for Chrome to settle once and leaves user menus alone",()=>{
  const {s,execute}=classicFixture();
  const {ref}=execute({op:"connect"});
  const other={...s.win,id:9903};
  s.windows(other,s.win);
  s.app.AXFocusedWindow=other;
  s.onDelay=()=>{s.app.AXFocusedWindow=s.win;s.windows(s.win,other);};
  assert.equal(execute({op:"account",ref}).account.email,s.email);
  s.events.length=0;
  s.accountOpen=true;
  assert.throws(()=>execute({op:"account",ref}),{code:"MENU"});
  assert.deepEqual(s.events,[]);
});

test("Mac classic Flow Agent panel or toggle connects and reads account, but blocks quote with DRAFT until turned off",()=>{
  for(const [variant,zh] of [["panel",true],["bottom",false]]){
    const {s,win,url,execute}=classicFixture({zh});
    s.variant=variant;
    const followed=execute({op:"follow",target:{pid:100,window:String(win.id)},url});
    assert.equal(followed.ref.title,s.title);
    assert.equal(followed.ref.layout,"classic");
    const {ref}=execute({op:"connect"});
    const acct=execute({op:"account",ref});
    assert.equal(acct.account.email,s.email);
    assert.equal(acct.account.credits,s.credits);
    assert.throws(()=>execute({op:"quote",mode:"image",ref,expectedEmail:s.email}),{code:"DRAFT"});
    assert.ok(s.events.every(ev=>ev==="Account details" || ev==="Close account panel" || ev==="账号详情" || ev==="关闭账号面板"));
    s.variant=null;
    const quoted=execute({op:"quote",mode:"image",ref,expectedEmail:s.email});
    assert.equal(quoted.credits,0);
  }
  const {s,execute}=classicFixture();
  s.missingSettings=true;
  assert.throws(()=>execute({op:"connect"}),{code:"CONTROL"});
});

test("Mac refuses overlapping direct and Agent controls in both layouts, including mid-quote and after input",()=>{
  const {s,quote}=fixture({picker:true});
  s.kind="image";
  s.overlap=true;
  assert.throws(()=>quote("image"),{code:"DRAFT"});
  assert.deepEqual(s.events,[]);
  // Classic layout overlap and mid-transition checks.
  const c=classicFixture();
  const cRef=c.execute({op:"connect"}).ref;
  c.s.overlap=true;
  assert.throws(()=>c.execute({op:"quote",mode:"image",ref:cRef}),{code:"DRAFT"});
  c.s.overlap=false;
  const expected=c.execute({op:"quote",mode:"image",ref:cRef});
  c.s.onAction=ev=>{if(ev==="write")c.s.variant="bottom";};
  assert.throws(()=>c.execute({op:"submit",mode:"image",ref:cRef,expected,prompt:"Paper boat",before:[],expires:Date.now()+60000}),{code:"DRAFT"});
  assert.ok(!c.s.events.includes("Start generation"));
  c.s.onAction=null;
  c.s.variant=null;
  c.s.input.AXValue="";
  c.s.onAction=ev=>{if(ev?.AXTitle==="Select model family")c.s.overlap=true;};
  assert.throws(()=>c.execute({op:"quote",mode:"image",ref:cRef}),{code:"DRAFT"});
  assert.ok(!c.s.events.includes("Start generation"));
});

test("Mac Chats accepts a unique H1 matching the document title and rejects mismatched or duplicate H1s",()=>{
  const {s,execute}=fixture();
  s.extraHeadings=[{id:9001,AXRole:"AXHeading",AXTitle:s.title,AXValue:1,AXEnabled:true}];
  const {ref}=execute({op:"connect"});
  assert.equal(ref.title,s.title);
  assert.equal(ref.layout,"chats");
  for(const headings of [
    [{id:9005,AXRole:"AXHeading",AXTitle:s.title.toLowerCase(),AXValue:1,AXEnabled:true}],
    [{id:9002,AXRole:"AXHeading",AXTitle:"Other",AXValue:1,AXEnabled:true}],
    [{id:9003,AXRole:"AXHeading",AXTitle:s.title,AXValue:1,AXEnabled:true},
     {id:9004,AXRole:"AXHeading",AXTitle:s.title,AXValue:1,AXEnabled:true}]
  ]){
    s.extraHeadings=headings;
    assert.throws(()=>execute({op:"connect"}),{code:"PAGE"});
  }
  assert.deepEqual(s.events,[]);
});

test("Mac Chats keeps the matching sidebar title through both direct quotes",()=>{
  const {s,execute}=fixture({picker:true,tw:true,chrome159:true});
  s.extraHeadings=[{id:9006,AXRole:"AXHeading",AXTitle:s.title,AXValue:1,AXEnabled:true}];
  const {ref}=execute({op:"connect"});
  for(const mode of ["image","video"]){
    const quote=execute({op:"quote",mode,ref});
    assert.equal(quote.direct,mode);
    assert.ok(Number.isInteger(quote.credits));
  }
  assert.ok(!s.events.includes("開始生成") && !s.events.includes("write"));
});

test("Mac zh-CN Chats accepts live 描述您的目标，输入 @ 添加媒体，输入 / 直接撰写提示词 placeholder",()=>{
  const {s,execute}=fixture({
    picker:true,
    zh:true,
    chrome159:true,
    labels:{
      "Chats":"对话",
      "Describe your goal, @ to add media, / for direct prompting":"描述您的目标，输入 @ 添加媒体，输入 / 直接撰写提示词"
    }
  });
  const {ref}=execute({op:"connect"});
  assert.equal(ref.layout,"chats");
  for(const mode of ["image","video"]){
    const quote=execute({op:"quote",mode,ref});
    assert.equal(quote.direct,mode);
    assert.ok(Number.isInteger(quote.credits));
  }
  assert.ok(!s.events.includes("开始生成") && !s.events.includes("write"));
});
