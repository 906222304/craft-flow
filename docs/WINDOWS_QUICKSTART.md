# Craft Flow · Windows x64 预览版 0.4.8

**首次安装 · First install**　先核对 ZIP 的 SHA-256。用资源管理器「全部提取」，将含有 plugin.json 的整个 craft-flow 文件夹复制到下方目录。升级前请把旧文件夹移到插件目录外备份。打开 Antigravity → Customizations → Installed，确认 Craft Flow 已启用。无需管理员权限或运行脚本。两个 Windows 组件未签名，遇到系统拦截请停止，不要关闭安全保护。

Verify the ZIP checksum and extract all files. Back up any previous copy outside the plugins directory. Copy the entire craft-flow folder containing plugin.json to the folder below. Check Antigravity → Customizations → Installed. No administrator rights or shell scripts are needed. Both helpers are unsigned. Stop if blocked and keep security protections on.

`%USERPROFILE%\.gemini\config\plugins\`

**0.4.8 预览版**　第一次使用时，在常用 Chrome 里亲自选账号、处理官网提示，打开项目的「所有媒体」。提交前请核对 **Chrome 设置 → 下载内容 → 位置** 和插件接收位置，尤其要核对盘符。插件只检查目录能否访问，无法自动判断 Chrome 保存在哪个目录。

- **长时间排队**　30 分钟自动检查结束后，仍可在提交后 7 天内从原账号、原工程点「查找已生成的作品」。先核对作品和已下载的原件，不要重新提交。
- **已有配乐**　在 Chrome 选中原对话，在音轨工坊点「查找对话里的成曲」。最后一条请求只有一首可核对的歌曲时，确认账号、标题和时长，再点「取回这首 MP3」。已有背景音乐会保留。取回无需发送新请求。
- **反馈问题**　打开设置，点「复制诊断信息」。检查内容后自行粘贴到 Issue。剪贴板被限制时可手动复制。报告只显示上次检查的环境和状态，不含账号、密钥、路径、提示词或作品名。

**取回提示**　如果下载目录不可用，点「选择文件夹」选中 Chrome 实际下载位置，再点「查找已生成的作品」。若 60 秒后仍未匹配到原件，先检查工程和下载目录。已有原件可直接拖入，无需重新生成。

**插件内更新**　0.4.5 及更早版本需手动安装一次 0.4.8。已用 0.4.6 或 0.4.7 预览版可直接点顶栏的「设置」（也可能显示 API 或 Vertex AI）→「检查更新」。打开面板会从 GitHub 检查同平台、同渠道的版本，不发送账号、工程或密钥。确认后才下载。中断时会重试未完成的分段。仍失败时可选「选择 ZIP」，用同版 GitHub 安装包，插件会核对官方摘要。请先保存，等生成和取回结束。安装完成后在 Antigravity 里仅重启 Craft Flow 服务，再打开面板核对版本。旧版保存在用户主目录下的 `.gemini/config/craft-flow-backups/`，工程和设置仍在原处。

**Windows 经典界面**　开启 Flow Agent 时也能连接项目、核对账号。查价前请在官网关闭 Flow Agent。若同时看见普通设置和智能体设置，请等界面切换完成后重新查价。插件会暂停操作，不会自动提交。

> **预览版使用提示**
>
> - **模型**　新版 Chats 展开「所有媒体」或 All media。输入框为空时，插件会尝试切到生图或生视频。点「查看可用模型」，选择官网当前可识别的模型。查价后切换模型要重新查价。已有草稿请先自行处理。
> - **取回**　在原工程点「选择文件夹」，选择 Chrome 实际下载目录。图片、视频和音乐共用这一设置。插件不修改 Chrome。需要重置时点「恢复默认」。
> - **后台检查**　有本地工程且面板提示可以关闭时，关闭面板后仍会查收，最长到提交后 30 分钟。保留 Antigravity 插件服务和选中的 Chrome 项目页。图片和视频可点「暂停检查」。服务重启后回原工程继续，别重复生成。
> - **进入音乐工作室**　在「配音乐」点「打开 Flow Music」，或在常用 Chrome 打开 [Flow Music 工作室](https://www.flowmusic.app/session)。看到原对话就直接点「连接当前音乐对话」。只有官网要求时才登录。若打开了其他账号，请先在正确的 Chrome 个人资料中选中原对话。
> - **免 Key 音乐**　核对账号、模型和余额，准备草稿。接受单次扣点和出歌数量未知后，点「发送一次」。保持原对话选中。只取回唯一匹配的 MP3，已有配乐时新曲存到工程音轨。中断后回原工程检查作品。Windows 的新歌发送和无人值守取回尚待真机验证。

在 Antigravity 里用自己的 Google Flow 账号查价、确认生成，并尝试把原图或视频带回工程。这个流程不需要 Chrome 扩展或 API Key。英文说明见下方。

0.4.3 已在 Windows 11、Chrome 158 上验证连接、账号和余额读取、模式切换及图片和视频查价。Chrome 159 经典界面用户也确认了连接和图片查价。0.4.6 在已登录的英文 Chats 项目提交了一张报价为 0 积分的图片，超过 30 分钟后仍能找回作品。当时音乐仅检查了对话控件。0.4.7 在 Windows 11 上选对 Chrome 下载位置后，已从旧任务取回一张图片作为图层，并将已有的 8.043 秒原片导入时间线。0.4.8 预览版已在 Windows 11 上从原对话取回一首 35.184 秒的 MP3，重开工程后仍是时间线背景音乐。首次登录、付费生成和新任务无人值守回传仍待验证。中文查价仍待真机验证。请先用已有项目核对邮箱、余额和报价，不必花积分。包内两个 Windows 程序尚未签名。如果 Windows 或单位策略阻止运行，请停止使用并反馈提示，不要关闭安全保护。

## 安装一次

**首次安装时检查**　下载 ZIP 后，把该文件的 SHA-256 与同一发布页的 SHA256.txt 逐字核对。安装前可在已解压的 craft-flow 文件夹打开普通 PowerShell，运行 `./verify-windows.ps1`。自检会在运行组件前核对文件和签名状态。若显示缺少文件、签名异常或系统拦截，请停止。若机构要求签名，请等签名版。

准备好 Windows x64、[Antigravity App 2.34.0 或更新版本](https://antigravity.google/docs/mcp-apps/)、普通版 Google Chrome 和一个能使用 [Google Flow](https://flow.google.com/) 的个人 Google 账号。两个应用都用普通权限打开，不要选「以管理员身份运行」。登录、查价和生成需要保持 Chrome 开启。

升级前请等正在下载的文件完成，把旧的 craft-flow 文件夹移到插件目录外备份，保留数据和本机恢复记录。请勿合并两个版本。

1. 在资源管理器里右键点击文件名以 Windows-x64-preview.zip 结尾的安装包，选择「全部提取」。打开解压后的文件夹，找到里面含有 plugin.json 的 craft-flow 文件夹。
2. 按 Win + E 新开一个资源管理器窗口。在地址栏粘贴下面这行，按回车。

   `%USERPROFILE%\.gemini\config\plugins\`

3. 如果路径不存在，先在地址栏输入 %USERPROFILE%，再依次创建缺少的 .gemini、config 和 plugins 文件夹。将整个 craft-flow 文件夹复制到 plugins 里。安装后检查文件位置。

   `%USERPROFILE%\.gemini\config\plugins\craft-flow\plugin.json`

4. 打开 Antigravity，在 Customizations → Installed 中确认 Craft Flow 已启用，打开 Craft Flow，点顶部的「登录 Google Flow」。识别到已连接或已保存的项目后，按钮会显示「Google Flow」。找不到时，检查是否多套了一层同名文件夹。保存工作并等其他任务结束后，可重新打开 Antigravity。

## 第一次连接

- **已有项目**　在 Chrome 中打开目标账号的 Flow 项目素材库，保持该标签页选中、窗口未最小化。把它放在其他 Chrome 窗口前面，再回插件点「连接当前项目」。
- **第一次使用**　点「用 Google 账号登录 Flow」。请在 Chrome 里亲自选账号、完成 Google 验证和「开始使用」提示。如果首页在 Quick Flows，先点「项目」(Projects)。核对官网头像后，若需要空白项目，再回插件点「确认账号并新建项目」。没有收到创建结果时先检查官网，不要重复新建。
- **多个账号**　建议每个账号各用一个 Chrome 窗口，分别选中对应项目。点「切换账号」→「刷新列表」，选择目标邮箱。没看到时可点「添加账号」，亲自在 Chrome 中登录。若项目已关，点「在 Chrome 打开」并等待核对。切换后请重新查价。有作品待取回时先处理这笔任务。

## 先查价，不花积分

**新版 Chats 界面（0.4.8 预览版）**　展开侧栏，选中「所有媒体」或 **All media**。查价时插件会尝试在空白输入框里切换模式。若提示手动选择，请在空白框键入 `/` 并点选 `/image` 或 `/video`，回插件重新查价。无需发送聊天消息。

1. 在面板里核对邮箱、项目名和剩余积分。若提示「未显示余额」，点「检查连接」或在官网查看。选「生图」或「生视频」，输入描述，例如「一只纸船在晨光中的湖面漂过」。
2. 点「查看所需积分」。查价会在官网选择模型和单份输出，不提交生成。只想测试连接，到这里即可停下。
3. 要生成时，核对官网账号、价格和参数，在两分钟内点一次「确认生成」。Google Flow 按该账号结算积分。自动拆层、Omni API 等另用所配置服务的额度，单独计费。只使用 Google Flow 面板可跳过 API 设置。
4. 等到面板提示可以关闭。保持 Chrome 项目窗口打开，选中项目标签页，不要最小化。插件默认使用 Windows「下载」文件夹。如果 Chrome 下载到其他位置，在面板点「选择文件夹」，选中 Chrome 实际使用的本地目录即可。点「恢复默认」可清除选择，不会修改 Chrome 设置。遇到下载确认请自行处理。插件会尝试把原图加入图层，把 MP4 加入时间线。视频导入需要可用的 Windows 媒体组件，或 FFmpeg 和 FFprobe。

## 等待太久或没收到作品

- 点「暂停检查」可暂停查收。看到后台查收提示后，关闭面板也会继续检查，官网任务可能仍在继续。提交后 30 分钟内回到原本地工程，若看到「继续检查并自动取回」，可点它恢复。
- **0.4.8 预览版**　若旧版漏掉了带「。」等标点的作品，保留本机记录，升级后在原工程点「查找已生成的作品」。若提示同名，请点「打开原项目」，按画面核对后下载原件，再点「导入作品」。无需重新生成。
- 提交后 7 天内可点「查找已生成的作品」，在原账号和原项目中核对标题与类型，再选择要取回的原件。查找不消耗积分，不会再次生成。若下载过，请先检查本地工程和下载目录。若标题重复、下载位置不同或已超过 7 天，可在官网下载原件拖入面板。请勿为了找回作品重复提交。
- 本机一次只保留一笔待取回记录。先完成取回，再切换账号或提交下一次生成。如果已手动导入或不再需要找回，点「放弃取回」→「清除本机记录」。这会结束本机跟踪，不会取消官网任务或删除官网作品。想稍后再查时选「保留记录」。

## 隐私和帮助

插件通过 Windows UI Automation 操作普通 Chrome 里选中的 Flow 页面。登录和验证在 Google 页面由你完成。不要将密码或验证码发给任何人。提交会把提示词发给 Google Flow。取回时最多 60 秒匹配下载目录里的新文件名。自选下载位置仅保存在本机。

本机为最近最多 10 个账号记录打码邮箱、邮箱摘要和上次项目路径。待取回记录含项目路径、任务状态和用于比对的摘要。这些记录不保存完整邮箱、积分余额、密码、Cookie、提示词或提交授权。点「切换账号」→「忘记」可移除其他账号的项目记录。当前连接用「断开并忘记」。这不会退出 Google 或删除官网作品。

需要排查时参阅 [Windows 验收说明](./WINDOWS_VERIFY.md)。日常使用无需运行诊断脚本。卸载前先备份本地作品，再将 craft-flow 文件夹移出插件目录。另见 [Antigravity 本地插件安装说明](https://antigravity.google/docs/plugins/) 和 [Google Flow 使用条件](https://support.google.com/flow/answer/16353333)。

## English · Windows x64 preview

**0.4.8 preview** · Choose your account in regular Chrome, complete any welcome prompts and open All media in the project. Compare **Chrome Settings → Downloads → Location** with the import folder before confirming. Check the drive as well as the name. The plugin checks folder access. It cannot determine where Chrome actually saves files.

- **Delayed results** · Automatic checks stop after 30 minutes. Use the same account and project to find completed work for 7 days after submission. Check existing downloads before trying another import.
- **Existing music** · Select the original chat in Chrome. Use **Find existing track** in the audio panel. If the last request has one identifiable song, check its profile, title and duration, then choose **Import this MP3**. This preserves existing background music and submits no generation request.
- **Troubleshooting** · Use **Settings → Copy diagnostics**. Review the report before sharing. If copying is blocked, select the displayed text manually. It includes the last environment and connection checks and excludes account details, paths, prompts, titles and keys.


**Recover a download** · If the folder is unavailable, use **Choose folder** to select Chrome’s actual download location, then **Find completed work**. If no match arrives within 60 seconds, check the project and the folder. Drop an existing original into the panel without generating again.

**In-panel updates** · If you have 0.4.5 or earlier, install this preview manually. From the 0.4.6 or 0.4.7 preview, use **Settings** (also labeled **API** or **Vertex AI**) → **Check for updates**. Opening the panel checks GitHub for your platform and channel without sending accounts, projects or keys. Save changes and wait for generation and imports to finish. Confirm to download and verify the package. Interrupted downloads retry missing parts. Use **Choose ZIP** with the matching GitHub package if needed. Its digest must match the release. Restart just the Craft Flow service in Antigravity and reopen the panel to verify the version. The previous folder stays under `.gemini/config/craft-flow-backups/` in your home directory. Projects and settings stay in place.

**Windows classic layout** · You can connect and check your account with Flow Agent on. Turn it off in Flow before requesting a quote. If both generation settings and Agent settings appear, Craft Flow stops before submitting. Wait for the controls to settle and request a new quote.

> **Preview tips** · Keep All media open and the composer empty. Use **Check available models** and request a new quote whenever you change models. **Choose folder** sets the Chrome download location Craft Flow monitors for images, videos and music. It leaves Chrome settings untouched.
>
> When the panel says it is safe to close, checks can continue in the original project for up to 30 minutes after submission. Keep the plugin service running and the original Chrome tab selected. For images and video, choose **Pause checks** to stop. After a restart, resume in the original project.
>
> In Audio Studio, choose **Open Flow Music** or visit the [studio](https://www.flowmusic.app/session) in your regular Chrome profile. If the chat is already visible, choose **Connect current music chat**. Sign in only if prompted.
>
> Check the account, model and balance. Prepare a draft and send once only if you accept the unknown music credit cost and song count. A single matching MP3 goes to an empty timeline or to Project tracks if a soundtrack already exists. Reconnect to check a delayed result without sending again. Sending a new request on Windows and collecting it unattended still need device testing.


In 0.4.3, we checked a signed-in project, account and balance display, mode switching and both quotes on Windows 11 with Chrome 158. A user confirmed connection and image quotes in Chrome 159's classic layout. In 0.4.6, we submitted one image quoted at zero credits in English Chats and found it again after 30 minutes. We only checked control visibility for Flow Music. On Windows 11, 0.4.7 recovered an earlier image into a layer and imported an existing 8.043-second clip to the timeline after the import folder matched Chrome. The 0.4.8 preview imported an existing 35.184-second MP3 on Windows 11. It remained the background track after reopening the project. First sign-in, paid generation and unattended return of new work still need testing. Chinese quotes need a separate check. Both Windows helper programs are unsigned. If Windows or your organization blocks them, stop and report the message. Keep security settings enabled.

Use [Antigravity App 2.34.0 or later](https://antigravity.google/docs/mcp-apps/) and regular Google Chrome with standard user privileges. You need a personal Google account with [access to Flow](https://support.google.com/flow/answer/16353333?hl=en). No Chrome extension or API key is required for this workflow.

1. Wait for active downloads to finish. Back up the old craft-flow folder outside the plugins directory and keep your data and recovery records. Keep the two versions separate.
2. In File Explorer, right-click the Windows x64 preview ZIP and select Extract All. Copy the entire craft-flow folder containing plugin.json into the following directory. Create any missing folders under %USERPROFILE% first.

   `%USERPROFILE%\.gemini\config\plugins\`

3. Check Customizations → Installed, then open Craft Flow and choose Sign in to Google Flow. Once Craft Flow recognizes your project, the button reads Google Flow. Bring your existing Flow project’s library to the front of Chrome and choose Connect current project. Otherwise, choose Sign in to Flow with Google. Complete verification and any welcome prompts yourself. If the home page opens on Quick Flows, select Projects. Check the avatar before choosing Confirm account and create project. If the result is unclear, check Flow before creating another project.
4. Keep the project tab selected and the window open without minimizing it. For multiple accounts, select each project in its own Chrome window. Choose Switch account → Refresh list, or Add account to sign in yourself. Check the price again after switching.
5. Check your email, project and balance. For an unknown balance, use Check connection or check Flow directly. Enter a prompt and choose Check credits. This selects the model and one output. Stop here to test without spending credits.
6. To generate, verify the account, cost and settings, then choose Confirm generation once within two minutes. Google Flow charges the selected account. Optional services such as automatic layer extraction and Omni API are billed separately.
7. Keep the panel open until background checks are confirmed. Craft Flow defaults to Windows Downloads. If Chrome saves elsewhere, select **Choose folder** and pick that local folder. **Reset to default** clears the preference without changing Chrome. Craft Flow tries to import images as layers and videos as timeline clips. Video import requires working Windows media components or FFmpeg and FFprobe.

**Chats layout (0.4.8 preview)** · Keep the sidebar on **All media** in English or Simplified Chinese. Craft Flow tries to select the requested mode in an empty composer. If prompted, type `/`, click `/image` or `/video` and return to Craft Flow to check the price. Leave existing drafts intact.

### Recover a delayed result

- Use Pause checks to stop tracking. Wait for background confirmation before closing the panel. Within 30 minutes of submission, return to the same local project and choose Resume and import if available.
- **0.4.8 preview** · If an earlier version missed a title containing punctuation, keep the local record and choose **Find completed work** in the original project after upgrading. For duplicate names, choose **Open original project**, check the preview, download the right original and choose **Import media**. No need to generate again.
- For up to 7 days after submission, choose Find completed work to check the original account and project. Searching costs no credits and never submits a new job. Check the title and media type before importing. If a download was attempted, check your project and download folder first. If import fails, download the original and drag it into the panel. Never regenerate to recover a download.
- Resolve the one pending import before switching accounts or generating again. To end tracking after a manual import, choose Stop recovery → Clear local record. This leaves the job and existing work on Flow intact. Choose Keep record to check later.

The bundled helper uses Windows UI Automation with visible Flow controls. Sign in only on Google’s page. When you submit, Flow receives your prompt. Imports check new filenames in the chosen download folder for up to 60 seconds. The folder preference stays on this PC. The local account list keeps a masked address, email hash and project path for up to 10 recent accounts. Recovery keeps the project path, status and comparison hashes. These records omit passwords, cookies, full addresses, balances, prompts and approvals. Forgetting a connection leaves Google projects intact.

To uninstall, back up your work and move the plugin folder out of the plugins directory. For optional checks, see [Windows verification](./WINDOWS_VERIFY.md).

Craft Flow 是独立插件，与 Google 无隶属关系。Craft Flow is an independent plugin unaffiliated with Google.
