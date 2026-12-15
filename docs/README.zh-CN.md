# Craft Flow

[English](../README.md) · **简体中文**　｜　[创作工具与画廊](CREATIVE_TOOLS.zh-CN.md) · [工作流开发](FLOW_PACK_AUTHORING.md)

**在 Antigravity 里用自己的 Google Flow 积分生图、生视频。** 在常用 Chrome 中登录 Google 后，回到 Craft Flow 写提示词、看报价、确认生成。取回的图片进入图层，视频进入时间线。这个流程无需 API Key，也无需另装 Chrome 扩展。

**[下载 Mac 正式版 0.3.6](https://github.com/ZSeven-W/craft-flow/releases/download/v0.3.6/Craft-Flow-0.3.6-Mac.zip)** · [Mac 安装说明](FLOW_QUICKSTART.md) · [Windows x64 预览说明](WINDOWS_QUICKSTART.md) · [Mac 发布说明与校验值](https://github.com/ZSeven-W/craft-flow/releases/tag/v0.3.6)

![海边的蓝色纸船和 Craft Flow 的 Google Flow 查价面板。账号与报价为示例。](hero-preview-zh.png)

## 选择适合你的安装包

需要 [Antigravity App 2.34.0 或更新版](https://antigravity.google/docs/mcp-apps/)、普通版 Google Chrome 和[可使用 Google Flow 的账号](https://support.google.com/flow/answer/16353333?hl=zh-Hans)。Google 要求年满 18 岁、通过年龄验证且所在地区受支持。部分功能需要订阅。单独使用 IDE 或命令行看不到创作面板。

| 平台 | 选择安装包 | 使用前请留意 |
| --- | --- | --- |
| Mac | [下载 0.3.6 正式版 ZIP](https://github.com/ZSeven-W/craft-flow/releases/download/v0.3.6/Craft-Flow-0.3.6-Mac.zip) · [安装与卸载](FLOW_QUICKSTART.md) | 连接 Chrome 需要为 Antigravity 开启辅助功能权限。可使用 App 自带的 Node.js。建议将 Chrome 和 Flow 界面设为简体中文或英文。 |
| Windows x64 | [下载 0.3.5 预览版 ZIP](https://github.com/ZSeven-W/craft-flow/releases/download/v0.3.5/Craft-Flow-0.3.5-Windows-x64-preview.zip) · [安装](WINDOWS_QUICKSTART.md) · [测试清单](WINDOWS_VERIFY.md) | 仅供测试。两个原生组件尚未签名，真实登录、扣点与自动取回待 Windows 真机验证。系统拦截时请停止，保留安全设置。 |

1. 解压对应平台的 ZIP，找到含有 `plugin.json` 的整个 `craft-flow` 文件夹。升级前先取回待处理作品，把旧版文件夹移出插件目录备份。保留原有的插件数据目录。
2. 在 Mac 访达按 **⇧⌘G**，粘贴 `~/.gemini/config/plugins/`。在 Windows 资源管理器地址栏粘贴 `%USERPROFILE%\.gemini\config\plugins\`。缺少的目录可以逐级创建。
3. 把整个 `craft-flow` 文件夹放进去，确认只有一层同名目录。打开 Antigravity 的 **Plugins → Craft Flow → Google Flow**。升级后等任务结束再重启 Craft Flow 的 **studio** 服务，重新打开面板。

想先看看效果？[下载 Mac 离线演示页](https://github.com/ZSeven-W/craft-flow/releases/download/v0.3.6/Craft-Flow-Mac.html)，用浏览器打开，可切换查看实测原图和 8 秒有声视频，并复制安装路径。两份作品分别生成。

## 第一次先查价，不花积分

1. **连接项目。** 已有项目时，把它的素材库放在 Chrome 最前面，回插件点 **连接当前项目**。首次使用点 **用 Google 账号登录 Flow**，在 Chrome 亲自选 Gmail、完成验证和首次提示。核对官网头像后按需点 **确认账号并新建项目**。
2. **看报价。** 核对面板里的邮箱和项目，选 **生图**，输入「一只蓝色折纸船停在海边，晨光照亮了浅水中的贝壳」，点 **查看所需积分**。这会选择模型和单份输出。只想试用连接，到这里就可以停下。
3. **决定是否生成。** 核对参数和[积分消耗](https://support.google.com/flow/answer/16526234?hl=zh-Hans)，两分钟内点一次 **确认生成**。保持面板开启、Chrome 项目标签页选中、窗口未最小化。插件会尝试从系统「下载」文件夹取回原件。官网改版、登录验证或下载设置都可能影响取回。

[查价面板](./screenshots/zh-flow-price.png) · [切换账号](./screenshots/zh-flow-accounts.png)　截图使用示例账号和报价。

**换 Gmail**　点 **切换账号 → 刷新列表**。每个账号可在不同 Chrome 窗口中选中一个项目。缺少账号时点 **添加账号**，亲自登录后重新连接。切换后重新查价。余额未显示时请在官网头像下核对。

**排队或误关面板**　提交后 30 分钟内可在原工程继续检查。7 天内可点 **查找已生成的作品**，在原账号和原项目中核对。找回不会重复生成。若标题重名或下载失败，请从官网下载原件拖入插件。每次只能保留一笔待取回记录，先处理完再换号或发起下一次生成。清除本机记录不会取消官网任务。

## 哪些功能用会员积分？

| 使用方式 | 费用和要求 |
| --- | --- |
| Google Flow 面板里的生图、生视频 | 使用当前 Flow 账号的积分，确认前显示报价。 |
| 自动拆层、生成 SVG、Omni API、配乐等 | 可在 **设置** 选择 Gemini API Key 或 Vertex AI，按对应服务单独计费。聊天工具 `generate_video` 不使用会员积分。 |
| 摆放图层、修改 SVG 文字、剪辑已有素材 | 在本机处理。渲染和导出可能需要 FFmpeg 或 Python。 |

完整的 [12 个创作模块、8 套工作流与示例](CREATIVE_TOOLS.zh-CN.md) 包含依赖和费用说明。使用已有素材做本地运镜时，请为 Kinetic 提供首帧或可用图层，否则提示词可能触发图片 API。

## 权限与隐私

- Craft Flow 通过 Chrome 中可见的 Flow 网页控件工作。Mac 辅助功能可让 Antigravity 控制其他应用。Windows 预览版使用系统界面自动化。也可在官网下载原件后拖入插件。
- 登录和验证由你在 Google 页面完成。插件核对网页显示的邮箱和积分，不读取密码或 Cookie。提交时提示词发送至 Google Flow。取回时最多用 60 秒匹配「下载」中的新文件名。
- 本机为最近最多 10 个账号记住打码邮箱、比对摘要和上次项目路径。可在面板中忘记项目。设置中保存的可选 API Key 会写入本机配置文件。请勿分享配置文件，仅运行你信任的外部脚本。

[安装与开发说明](INSTALL_AGENT.md) · [反馈问题](https://github.com/ZSeven-W/craft-flow/issues) · [MIT 许可](../LICENSE)

反馈请注明系统、Chrome、Antigravity 和 Craft Flow 版本、卡在哪一步及是否扣点。请遮住邮箱、项目链接和密钥。Craft Flow 是独立插件，与 Google 无隶属关系。
