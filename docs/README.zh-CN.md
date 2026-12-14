<div align="center">
  <img src="../assets/logo.svg" width="96" height="96" alt="Craft Flow Logo" />
  <h1>Craft Flow</h1>
  <p><strong>Google Antigravity 原生 AI-Native 创意工作室 &amp; 开放工作流广场插件</strong></p>
  <p>12 大原生创作模块 · 26 个双驱 MCP 工具（<code>对话 = 鼠标</code>）· Gemini Omni 1.2 Flash 原生音画视频（续写 / 对话改视频）· Nano Banana 3（拆图层 / 8K 超分 / 可双击改字 SVG）· 首发 8 套工作流广场 · Lyria 3.5 &amp; Gemini 3.8 旁白 · 时间轴字幕转写与烧录 · 可裁剪 Scene Builder 成片</p>
  <p>
    <img src="https://img.shields.io/badge/Version-0.2.0-e85432?style=flat-square" alt="Version 0.2.0" />
    <img src="https://img.shields.io/badge/Antigravity-MCP%20App%20Native-1e293b?style=flat-square" alt="Antigravity MCP App Native" />
    <img src="https://img.shields.io/badge/Tools-26%20AI--Native%20MCP-d97706?style=flat-square" alt="26 AI-Native MCP Tools" />
    <img src="https://img.shields.io/badge/UI-EN%20%2F%20%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-334155?style=flat-square" alt="中英双语界面" />
    <img src="https://img.shields.io/badge/Node.js-%3E%3D20-2563eb?style=flat-square" alt="Node.js >= 20" />
    <a href="../LICENSE"><img src="https://img.shields.io/badge/License-MIT-0f172a?style=flat-square" alt="MIT License" /></a>
  </p>
  <p><a href="../README.md">English</a> | <strong>简体中文</strong></p>
  <p>
    <a href="#实机效果与界面预览">实机预览</a> |
    <a href="#12-大原生模块与-ai-native-工具地图">12 大模块</a> |
    <a href="#开放工作流广场flow-packs">工作流广场</a> |
    <a href="#一键安装与-10-秒配置">安装与配置</a> |
    <a href="#30-秒上手必玩-3-连招">30 秒上手</a> |
    <a href="#5-分钟自建并分享工作流">自建工作流</a> |
    <a href="#许可与兄弟生态">许可</a>
  </p>
  <br />
  <img src="./hero-preview.png" width="100%" alt="Craft Flow — Antigravity 原生 AI-Native 创意工作室与开放工作流广场" />
</div>

> **原生 Antigravity MCP App 架构** — **0** CDP 注入、**0** 宿主文件修改、**0** 运行期 `node_modules`、**0** 云端画廊锁定。原生运行于 Antigravity 右侧栏（`aux_pane`）与全屏边栏（`global`），内置**中英双语界面**（自动跟随 Antigravity `hostContext.locale`，顶栏支持 `EN / 中` 一键切换并持久化），同时支持标准 `GEMINI_API_KEY` 与免填 Key 的**官方 Google OAuth（Vertex AI ADC）**；直读直写本地工作区文件，凭据仅以 `0600` 权限存本机且绝不回传对话模型或外部脚本；内置 macOS 系统代理自动穿透；全链路 SVG 净化与样式作用域隔离；外部 L2 脚本首次执行前须由用户在侧栏弹窗完成整包完整源码审查与 SHA-256 授信（单文件超过 48 KB 时需先加载完整全文、含二进制文件的未授信包将被拒绝，执行前对只读隔离快照复验整包摘要，并依赖 MCP 宿主执行 `visibility: ["app"]` 隔离）。独立开源项目，与 Google LLC 无隶属关系。

---

## 实机效果与界面预览

> 以下全部画面均为 Craft Flow（Obsidian Atelier 精修版 · 支持 EN / 简体中文双语）界面实拍及真实 Gemini Nano Banana 3 / Omni 1.2 Flash / FFmpeg 端到端出片产物。

<table>
  <tr>
    <th width="50%">拆图层 · 4 层 RGBA 透明画布与 3D 立体炸开</th>
    <th width="50%">生视频 · Gemini Omni 1.2 Flash 原生音画 &amp; Veo 3.1 GA</th>
  </tr>
  <tr>
    <td>
      <img src="./screenshots/zh-extract-3d.png" width="100%" alt="Craft Flow 拆图层 4 层透明 RGBA 3D 炸开实拍" />
      <p>一键把平面图拆成 2–6 张像素对齐 RGBA 透明层（自动补全遮挡背景），支持 3D 立体轨道炸开、单层 2K/4K/8K 保留 Alpha 超分、蒙版重绘、Outpaint 扩图、Crop 裁剪与 Polish。</p>
    </td>
    <td>
      <img src="./screenshots/zh-video-omni.png" width="100%" alt="Craft Flow 生视频工坊实拍：Omni 1.2 Flash 原生音画、续写延长与 Veo 3.1 GA" />
      <p>默认直连官方 Gemini Omni 1.2 Flash（3–15s 真 AI 视频+原生立体声音效、360p–4K、首尾帧插值、最多 6 张参考库、零上传多轮 <strong>Extend 续写</strong> 与 <strong>对话改视频 Edit</strong>），并原生解锁 Google OAuth <strong>Veo 3.1 GA</strong> 与免费本地 Kinetic。</p>
    </td>
  </tr>
  <tr>
    <th>改矢量 · 可双击改字分层 SVG 编辑器 &amp; CSS 滤镜</th>
    <th>首发工作流广场（8 套精选）&amp; 一键安装</th>
  </tr>
  <tr>
    <td>
      <img src="./screenshots/zh-svg-editor.png" width="100%" alt="Craft Flow 分层 SVG 编辑器实时文字改写与内嵌实拍底图" />
      <p>调用 <code>SVG_LAYERING</code> 文生或图转分层 SVG，自动展开 <code>&lt;defs&gt;/&lt;use&gt;</code>，画布双击直接改文字，支持 CSS 滤镜调色与内嵌 <code>&lt;image&gt;</code> 图层 AI 精修。</p>
    </td>
    <td>
      <img src="./screenshots/zh-plaza.png" width="100%" alt="Craft Flow 首发工作流广场 8 套精选工作流实拍" />
      <p>支持 6 大分类筛选、GitHub/本地目录一键导入、安装前审查源码、钉选左侧主轨，并支持顶栏 <strong>EN / 中</strong> 一键切换双语界面。</p>
    </td>
  </tr>
  <tr>
    <th>真机出片 · 破框裸眼 3D 动态摆动（自动循环 WebP）</th>
    <th>真机出片 · 原生透明 RGBA 贴纸套组（自动连通域切图）</th>
  </tr>
  <tr>
    <td align="center">
      <img src="./screenshots/naked-eye-3d-demo.webp" width="76%" alt="Craft Flow 内置破框裸眼 3D 工作流实机渲染的高空机甲破框动态预览" />
      <p>内置 <code>naked-eye-3d</code> 工作流直接产出：透明前景主体四边冲破立体画框并投射真实阴影，同步输出 30fps 视差摆动 MP4（<a href="./screenshots/naked-eye-3d-poster.png">查看 1020×1358 高清海报原图</a>）。</p>
    </td>
    <td align="center">
      <img src="./screenshots/stickers-rgba-real.png" width="84%" alt="Craft Flow 贴纸工坊实机生成的原生透明 RGBA 橘猫模切贴纸整板" />
      <p>由 <code>create_stickers</code> 调用 Nano Banana 3 原生 RGBA 透明直出（Alpha <code>0–255</code>），自动按连通域裁切为每张独立透明 PNG。</p>
    </td>
  </tr>
  <tr>
    <th>改空间 · 可拖拽 2D 家具平面图 ↔ 3D 实景重绘</th>
    <th>安装前 SHA-256 源码审计弹窗（安全门禁）</th>
  </tr>
  <tr>
    <td>
      <img src="./screenshots/blueprint-2d.png" width="100%" alt="Craft Flow Blueprint 2D 可拖拽家具平面图界面实拍" />
      <p>通过 <code>gemini-3.6-flash</code> 从室内照片识别出可拖拽/旋转的 2D 家具布局，调好摆放后一键按新平面重绘真实 3D 透视与光影。</p>
    </td>
    <td>
      <img src="./screenshots/source-audit-modal.png" width="100%" alt="Craft Flow 工作流源码审查弹窗展示 flow.json 与 run.py" />
      <p>广场每张卡片均可一键「看源码」审查完整 <code>flow.json</code> 与 L2 脚本代码，外部脚本首次执行前强制通过整包 SHA-256 安全确认。</p>
    </td>
  </tr>
</table>

---

## 为什么「对话 = 鼠标」很重要？

传统 AI 视觉工具往往两难：Web 端画布交互好但封闭无法自动化，纯对话生图能批量跑但没法动手微调。Craft Flow 让**你和 AI Agent 共享同一份本地工程状态，人机同权**：

- **纯对话无头驱动**：在聊天框里一句话拆层、精确移动/缩放指定图层、通过紧凑有界语义清单（超大 SVG 自动截断并返回总数，不向模型倾倒几 MB 的 base64）毫秒级修改 SVG 文案、渲染 2.5D 视差 MP4、配 Lyria 3.5 BGM 与 Gemini 3.8 旁白并 FFmpeg 剪辑出片。
- **右侧栏随时接管**：Agent 调完 `open_studio` 原地刷新画布；你随时可以直接 60fps 拖拽对象、涂蒙版重绘、拖动 2D 家具，或点「发给 Agent」把选中图层坐标回传对话继续接力。
- **人机并发安全防线**：内置跨进程工程锁、乐观版本校验（`edit_svg` 的 `expectedRev` 与设置弹窗 `configRev`）、受管工程 SVG 跨工程隔离与内嵌位图 `data-cf-asset-sha` SHA-256 完整性校验，防止静默覆盖或跨工程串稿。

---

## 12 大原生模块与 AI-Native 工具地图

共暴露 **26 个模型可见 MCP 工具**（+ 24 个前端桥接工具），完整覆盖 Google Flow 全家桶与开放工作流生态：

| 分组 | 左侧栏名称 | 英文模块 | 底层引擎 | 核心能力 | 对应 MCP 工具 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **核心** | 拆图层 (`RGBA`) | Image Extract | Nano Banana 3 | 2–6 层透明拆解、3D 炸开、单层 Prompt 精修、2K/4K/8K 无损保留 Alpha 超分、蒙版重绘、Outpaint 扩图、Crop 裁剪、Polish | `extract_layers`, `update_layers`, `edit_layer`, `add_layer`, `polish_project` |
| **核心** | 改矢量 (`SVG`) | SVG Editor | NB3 `SVG_LAYERING` | 文生/图转分层 SVG、自动展开 `<defs>/<use>`、画布双击改字、CSS 滤镜调色、内嵌 `<image>` AI 精修、紧凑有界语义清单 | `generate_layered_svg`, `inspect_svg`, `edit_svg` |
| **核心** | 参考库 (`14×`) | Ingredients | 最多 14 张参考 | 全局角色 / 商品 / 画风参考资产库，启用后自动注入所有 NB3 生成与编辑模块锁定一致性 | `manage_ingredients` |
| **创作** | 视差片 (`2.5D`) | 2.5D Parallax | 图层景深 + FFmpeg | 直接复用拆出的透明层做 60fps 实时预览 + 5 种运镜轨迹无头导出 30/60fps MP4 | `render_parallax` |
| **创作** | 多图拼 (`MIX`) | Collage | 批量抠图 + Polish | 批量导入本地图片自动抠透明前景自由摆位，一键 Polish 统一全画幅光影与接触阴影 | `create_collage` |
| **创作** | 贴纸组 (`PNG`) | Sticker Maker | 原生 RGBA + 切图 | 白边模切 / 全息镭射 / 手绘 / 3D 潮玩 / 无边透明整板生成 + 连通域自动切出独立 PNG | `create_stickers` |
| **创作** | 涂鸦画 (`INK`) | Image Brush | Sketch-to-Image | 多色自由涂鸦画布（空白或底图叠画），由 NB3 按笔触和色块结构实时成图 | `run_image_brush` |
| **创作** | 材质字 (`TYPE`) | Form Fill | NB3 材质塑形 | 把中英文大字塑造成番茄、琥珀玻璃、青花瓷、钛金等物理材质，支持暗棚/纸纹/透明底 | `create_form_fill` |
| **创作** | 改空间 (`PLAN`) | Blueprint | 2D 平面 ↔ 3D 重绘 | 从室内照解析可拖拽/旋转的 2D 家具平面图，调整布局后重绘真实 3D 透视与光影 | `blueprint_studio` |
| **影视** | 生视频 (`VID`) | Video Studio | Omni 1.2 Flash / Kinetic / Veo | 默认直连官方 `gemini-omni-1.2-flash`（3–15s 真 AI 视频+原生立体声音效、360p–4K、首尾帧、最多 6 张参考库、多轮 Extend 续写与对话 Edit 精修）+ 本地 Kinetic &amp; 自定义 Veo | `generate_video` |
| **影视** | 配乐音 (`WAV`) | Audio Studio | Lyria 3.5 + 3.8 TTS | 直连 Lyria 3.5 生成 AI 原创 MP3 配乐（使用范围以对应模型服务条款为准）+ Gemini 3.8 Flash TTS 8 种自然音色 WAV 旁白 | `generate_audio` |
| **影视** | 剪成片 (`CUT`) | Scene Builder | FFmpeg 合片 + 字幕转写 | 多镜头视频/静图可视化时间线（单镜头裁剪、保留 Omni 原声淡化）+ BGM/旁白混音 + Gemini 3.8 Flash `.srt` 时间轴转写与高清中英文字幕烧录出 MP4 | `build_scene_timeline`, `caption_video`, `export_project` |
| **生态** | 工作流 (`广场`) | Flows &amp; Plaza | 开放 Flow Packs | 8 套首发工作流广场一键装卸、源码审查、GitHub/本地导入、钉选左侧主轨、对话一句话造工具 | `list_workflows`, `run_flow_pack`, `create_flow_pack`, `manage_flow_packs` |

*(另含 `open_studio` 与 `get_studio_state` 用于原地刷新右侧栏与读取全工程状态。)*

---

## 开放工作流广场（Flow Packs）

任何人（或 AI Agent）只需在 `~/.craft-flow/workflows/<slug>/` 或工作区 `.craft-flow/workflows/<slug>/` 放入一个含 `flow.json` 的文件夹，刷新后立刻自动生成统一的 Obsidian Atelier 动态表单界面、支持钉选左侧主轨并注册进 Agent 可调用清单。

### 首发 8 套精选工作流

| ID | 名称 | 安全级别 | 分类 | 一句话说明 |
| :--- | :--- | :---: | :--- | :--- |
| `naked-eye-3d` | **破框裸眼 3D** | `L2 官方脚本` | 立体 3D | 复用 Extract 图层（或自动拆层）让透明前景冲破立体画框并投射阴影，产出海报 PNG + 30fps 摆动 MP4。 |
| `ecommerce-studio` | **电商棚拍换景** | `L1 纯声明式` | 电商设计 | 商品图自动抠透明主体 → 重建高定棚拍台座光影 → 一键 Polish 融合真实接触阴影。 |
| `xhs-vertical-cover` | **小红书分层封面** | `L1 纯声明式` | 社媒封面 | 直接生成 3:4 竖版手绘/杂志/波普分层 SVG 封面，直通改矢量模块双击改字。 |
| `mini-city-diorama` | **微缩城市立体沙盘** | `L1 纯声明式` | 立体 3D | 输入城市名与季节光影，自动生成分层微缩 3D 盲盒建筑并渲染 30fps 环形 2.5D MP4。 |
| `old-photo-revive` | **老照片 2.5D 复活** | `L1 纯声明式` | 影视短片 | 2K 清晰拆层修复 + 柔和呼吸感 2.5D 立体复活短片，可选叠 Lyria 3.5 怀旧钢琴配乐。 |
| `formfill-title-intro` | **材质塑字动态片头** | `L1 纯声明式` | 影视短片 | 将片头大字塑形成琥珀玻璃/青花瓷/番茄/钛金材质，自动渲染 16:9 电影推镜 MP4 片头。 |
| `x-article-cover` | **X 长文 5:2 封面** | `L1 纯声明式` | 社媒封面 | 一键生成 5:2 / 16:9 可编辑分层 SVG 杂志封面，可选追加 Polish 光影融合。 |
| `sticker-to-reel` | **贴纸动态短片** | `L1 纯声明式` | 贴纸表情 | 跨模块联动样板：生成透明贴纸套组 → 自动切图 → Lyria 配乐 → Scene Builder 自动拼成短视频。 |

---

## 一键安装与 10 秒配置

> 运行要求：**Node.js &gt;= 20**。仓库内预编译的 `dist/` 完全自包含（零运行期 `node_modules`）。

### 本机依赖能力矩阵

| 环境层级 | 可用能力范围 | 安装方式 |
| :--- | :--- | :--- |
| **Node.js &gt;= 20** *（必需）* | 完整 MCP App 界面、工作流广场、L1 声明式工作流*（具体模板按所调用原语继承对应媒体依赖，如 SVG→Polish 需本机 Chrome）*、14× 参考库、交互式 SVG 编辑器（改字 / CSS / 内嵌图 AI 精修）、涂鸦画、材质字、Lyria 3.5 配乐与 Gemini 3.8 旁白 | `brew install node` / nvm |
| **+ Python 3 &amp; Pillow &gt;= 9.1** | Extract 无头合图预览/导出与 Polish、贴纸连通域切图、Blueprint 2D 平面图、2.5D 视差与 `naked-eye-3d` L2 渲染 | `pip3 install -U pillow` |
| **+ FFmpeg（含 ffprobe）** | Gemini Omni 1.2 Flash / 自定义 Veo 视频 1 帧实帧解码验收、2.5D 视差 MP4、Kinetic 视频、Scene Builder 单镜头裁剪与多轨音画混编、L2 脚本视频验收，以及全部 `video_mp4` 导出 | `brew install ffmpeg` |
| **+ Chrome / Chromium** *（可选）* | 服务端无头 SVG → PNG 栅格预览与导出（侧栏交互式 SVG 编辑不依赖无头 Chrome） | 本机 Google Chrome |

### 方式一：一键安装脚本（推荐，自带环境体检）

```bash
git clone https://github.com/ZSeven-W/craft-flow.git
bash ./craft-flow/install.sh
```

常用维护参数（在克隆 `craft-flow` 的父目录执行，或在 `craft-flow` 目录内改用 `bash ./install.sh ...`）：

查看安装状态、本机依赖与 `--strict` 严格校验结果：
```bash
bash ./craft-flow/install.sh --status
```

干净卸载插件包（保留历史工程与个人工作流）：
```bash
bash ./craft-flow/install.sh --uninstall
```

彻底卸载插件并清理本地 `plugin_data` 数据：
```bash
bash ./craft-flow/install.sh --uninstall --purge-data
```

### 方式二：直接使用 Antigravity CLI

```bash
agy plugin validate ./craft-flow --strict
agy plugin install ./craft-flow
```

### 方式三：一句话交给 AI Agent 自动安装

把下面这句话发给 Antigravity / Claude Code / Codex：

> 请阅读并按 `docs/INSTALL_AGENT.md` 帮我校验并安装 Craft Flow 插件到 Antigravity。

详见 [docs/INSTALL_AGENT.md](./INSTALL_AGENT.md)。

### 方式四：开发者从源码重新构建

```bash
cd craft-flow
npm install
npm run build
bash ./install.sh
```

### 10 秒鉴权配置（API Key 或官方 Google OAuth 免填 Key 登录）

1. 在 Antigravity 点击右侧栏 **`+` → `Craft Flow`**（或左侧全局边栏全屏打开）。
2. 点右上角 **「配置 Key / 登录」**，支持两种官方合规鉴权路线二选一（或自动切换）：
   - **方式 1 — 标准 `GEMINI_API_KEY`**（最快上手）：填入 1 个 Key（或自动读取 `GEMINI_API_KEY` / `GOOGLE_API_KEY` / `~/.baoyu-skills/.env` / `~/.gemini/.env` / `~/.env`），开箱驱动 **Nano Banana 3**（拆图层/分层 SVG/8K 超分）、**Gemini Omni 1.2 Flash**（3–15s 真 AI 视频+原生立体声音效/首尾帧/参考库/续写延长/对话改视频）、**Lyria 3.5**（原创 BGM）、**Gemini 3.8 TTS**（旁白）与 **Gemini 3.8 Flash**（`.srt` 时间轴字幕）。
   - **方式 2 — 官方 Google OAuth 登录（Vertex AI ADC，免贴 Key）**：在设置弹窗点 **「浏览器登录 Google (ADC)」**（或终端运行 `gcloud auth application-default login`），确认自动识别出的 `Vertex Project ID` 后切到 **Google OAuth (Vertex AI)** 模式（无 Key 时「自动」模式也会直接生效）。走官方 OAuth2 Bearer Token（零 Cookie 抓取、零风控），直接消费 GCP 账单/赠金，并原生解锁 **Vertex AI Veo 3.1 GA**（`veo-3.1-generate-001` / `veo-3.1-fast-generate-001`）！
   - **自定义 HTTPS 网关与并发保护**：支持配置自定义 Gemini 兼容 **HTTPS** `Base URL`（非本机明文 `http://` 默认 fail-closed 拦截，仅放行本机 `127.0.0.1` / `localhost` 调试代理）；保存新 Key 时自动固定当前生效网关以防 `.env` 变动静默改道，设置写入由 `configRev` 与跨进程锁保护。*（已停服的 OpenAI Sora API 与已下线的 Gemini API `veo-3.1-*-preview` 默认值均已移除。）*

---

## 30 秒上手必玩 3 连招

直接把下面任意一句复制到 Antigravity 聊天框，立刻体验 `对话 = 鼠标`：

1. **拆图层 + 破框裸眼 3D**：
   > 用 Craft Flow 把 `hero.png` 拆成透明图层，然后跑一下 `naked-eye-3d` 工作流（`warm-comic` 风格、`popScale: 1.24`），同时导出破框海报 PNG 和 30fps 视差摆动 MP4。
2. **广场装模板 + 改矢量双击调字**：
   > 去 Craft Flow 工作流广场安装 `xhs-vertical-cover`，帮我生成一张标题为「AI 创意工坊实测」的 3:4 可编辑分层封面，并在右侧栏打开方便我微调字体配色。
3. **对话一句话造自己的工作流**：
   > 用 Craft Flow 的 `create_flow_pack` 帮我新建一个名为 `vintage-polaroid` 的 L1 工作流并钉选到左侧栏：先拆层再做暖调胶片光影 Polish。

---

## 5 分钟自建并分享工作流

在 `~/.craft-flow/workflows/<slug>/` 下放一份 `flow.json` 即可拥有完整 UI + Agent 双驱（**0 行前端代码**）：

```json
{
  "schemaVersion": 1,
  "id": "warm-poster-polish",
  "name": "Warm Poster",
  "zhName": "暖调海报精修",
  "badge": "POST",
  "runtime": "declarative",
  "inputs": [
    { "id": "headline", "label": "封面标题", "type": "text", "required": true, "default": "CRAFT FLOW" }
  ],
  "steps": [
    { "id": "svg", "action": "nb3.svg", "args": { "prompt": "极简暖米纸纹杂志海报，主标题 '{{inputs.headline}}'", "aspectRatio": "16:9" } },
    { "id": "pol", "action": "nb3.polish", "args": { "prompt": "叠加柔和纸纹颗粒与暖金焦散光影" } }
  ],
  "nextModule": "svg"
}
```

如需自定义 Python / Node.js 像素算法（如裸眼 3D、光栅交错、微信表情规范排版），将 `"runtime"` 设为 `"script"`、指定 `"entry": "run.py"`，还可通过 `"preSteps"` 先复用 NB3 拆层再把 RGBA 路径喂给脚本。

完整字段规范、11 个内置原语清单、SHA-256 安全机制与广场提交指南请见：**[docs/FLOW_PACK_AUTHORING.md](./FLOW_PACK_AUTHORING.md)**。

---

## 本地数据路径、体积上限与常见问题

- **本地存储路径**：
  - 工程文件、API 本机设置（`0600`）、参考库与 L2 授信台账：`~/.gemini/antigravity/plugin_data/craft-flow/` *（可通过 `--data-dir` 或 `CRAFT_FLOW_DATA_DIR` 指定；注意已安装配置 `mcp_config.json` 显式传入 `--data-dir`，优先级高于 `CRAFT_FLOW_DATA_DIR`。需要支持 POSIX 硬链接的标准本地文件系统，如 APFS / ext4 / NTFS，以确保崩溃安全的原子锁与工程替换；不支持硬链接的 FAT/exFAT 或旧式网盘共享会 fail-closed 报错 `UNSUPPORTED_STORAGE`）*
  - 个人与广场安装的工作流目录：`~/.craft-flow/workflows/`（以及 `<workspace>/.craft-flow/workflows/`）
- **传输与体积上限**：
  - 磁盘 SVG 工程上限 **128 MB**；MCP Stdio 线上传输自动脱水控制在 **7.5 MB** 以内，并对每张外置图片强制绑定 `data-cf-asset-sha` SHA-256 校验，防止缓存漂移覆盖原图。
  - 侧栏内联上传及单张 SVG 内嵌位图上限 **6 MB**（安全留在 MCP Stdio 10 MiB 单帧缓冲内）；更大图片请直接填本地文件路径或用目录扫描零拷贝载入。
- **常见问题速查**：
  - *从 macOS Dock 冷启动 Antigravity 找不到 `node`？* — 重新执行 `bash ./install.sh`，脚本会把校验通过的本机 Node（`>= 20`）绝对路径写入安装态 `mcp_config.json`，同时保持源码仓可移植。
  - *升级插件后界面还是旧版？* — 关闭一次原有 Craft Flow 标签页，再重新点 **`+` → `Craft Flow`** 即可载入新版 `dist/app.html`。
  - *导出 WebM 或 QuickTime 视频为 `.mp4` 失败？* — 请安装 FFmpeg（`brew install ffmpeg`）；`export_project(kind: "video_mp4")` 会对 MP4 容器与首帧解码做强校验，并将合法非 MP4 视频自动转码为 H.264/AAC MP4（纯音频或截断损坏文件会被安全拦截）。

---

## 许可与兄弟生态

- **兄弟插件**：**Craft Loupe** — Antigravity 原生 MCP App 视觉审稿灯箱、并排盲评、拉帘对比与红框批注工作台。
- **开源协议**：**[MIT](../LICENSE)** © 2026 [Fini Yang](https://finiyang.com)
