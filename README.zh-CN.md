# Hecue Recall

[![Hecue Recall。在 Codex 提问，用 Cursor 找回。跨设备搜索 AI 对话。](docs/hecue-zh.png)](https://minhechen.github.io/hecue-recall/zh/)

<p align="center">
  <strong><a href="https://minhechen.github.io/hecue-recall/demo/?q=trigram&amp;lang=zh">打开在线演示 ↗</a></strong> ·
  <a href="https://minhechen.github.io/hecue-recall/zh/#sync">看双设备同步实测</a> ·
  <a href="README.md">English</a> ·
  <a href="#从源码运行">从源码运行</a> ·
  <a href="CONTRIBUTING.md">参与贡献</a>
</p>

**在笔记本上和 Codex 讨论离线搜索，换到台式机打开 Claude Code，接着问「刚才说好怎么处理两个字的搜索？」**

Hecue Recall 把 **Codex、Claude Code、Cursor** 的对话同步到你的另一台电脑。你可以离线搜索原文，也可以开启[自动恢复](docs/restore.md)，让新对话带上项目最近的讨论。文件、运行中的任务和各工具的原生会话列表都留在原处。

**局域网直连，无需外网或网盘。** 在家里或办公室的可信局域网内，选择「在同一局域网」，两台电脑就能直接加密传输消息。局域网配对不会自动切换到云服务。

**本地 SQLite** · **加密同步** · **无需注册 Hecue Recall 账号** · **[13 种语言](docs/localization.md)** · **[MIT 开源](LICENSE)**

## 从源码运行

准备好 Node.js 24 和 Git。如果已有源码，在项目目录运行 `npm run setup` 即可。第一次使用可以执行以下命令。

```sh
git clone https://github.com/minhechen/hecue-recall.git
cd hecue-recall
npm run setup
```

启动后会打开[浏览器设置页](#用浏览器和命令行启动)。需要安装 `hecue-recall` 命令时，在项目目录运行 `npm link`，也可以直接用 `node src/cli.mjs`。[桌面版构建指南](desktop/README.md#build-and-test)

**Hecue 已更名为 Hecue Recall。** 本文截图保留旧版名称。原有档案目录 `~/.hecue` 和 `HECUE_*` 环境变量保持不变。新版不会自动改写自定义钩子或 MCP 配置。只要仍有客户端调用 `hecue restore`，请保留旧版 CLI。逐一检查[恢复](docs/restore.md#optional-cli-setup)、[采集](docs/capture.md#capture-new-messages-automatically)和 [MCP](docs/mcp.md) 设置，把可执行命令改为 `hecue-recall`，保留原参数。确认各客户端运行正常后再卸载旧版 CLI。

<details>
<summary>旧版 Hecue v0.4.0 下载与命令</summary>

下列文件和命令适用于[旧版 Hecue v0.4.0](docs/release.md)。

[**Mac · Apple 芯片**](https://github.com/minhechen/hecue-recall/releases/download/v0.4.0/Hecue-0.4.0-mac-arm64.zip) · [**Mac · Intel 芯片**](https://github.com/minhechen/hecue-recall/releases/download/v0.4.0/Hecue-0.4.0-mac-x64.zip) · [**Windows · x64**](https://github.com/minhechen/hecue-recall/releases/download/v0.4.0/Hecue-0.4.0-win-x64.zip)

打开应用前请先核对[签名状态与校验文件](https://github.com/minhechen/hecue-recall/releases/tag/v0.4.0)。系统可能拦截未签名的应用。

```sh
npx --yes github:minhechen/hecue-recall#v0.4.0 setup
npx --yes github:minhechen/hecue-recall#v0.4.0 demo-sync
npx --yes github:minhechen/hecue-recall#v0.4.0 --lang zh-CN --help
```

</details>

## 两台电脑免命令同步

在两台电脑上分别打开 Hecue Recall 桌面版。在第一台电脑选择一段对话，点「预览文件」，核对消息和自动识别的项目，点「导入到 Hecue Recall」，再点「连接另一台电脑」。第二台电脑可以直接在欢迎页扫码。

| 使用场景 | 第一台电脑 | 第二台电脑 |
| --- | --- | --- |
| 连着同一个可信 Wi-Fi | 点「在同一局域网」显示配对码 | 点「扫描或输入配对码」 |
| 不同网络，同时在线 | 点「不在同一网络」，选择中转服务后显示配对码 | 点「扫描或输入配对码」，选择相同的中转服务 |
| 不同时在线 | 点「使用网盘文件夹」，创建同步空间并复制设置密钥 | 私下接收并复制密钥，点「粘贴密钥并选择文件夹」 |

**跨网同步**需要两台电脑同时在线，并选择同一个中转服务。中转服务转发端到端加密的流量，可以看到 IP 地址、连接时间和流量大小。若两台电脑错时上线，可选**网盘同步**，由网盘保存加密文件。[了解各方式涉及的数据](SECURITY.md#desktop-and-direct-pairing)

- **自建中转（推荐）** 可独立管理配置和额度。[查看模板](https://github.com/minhechen/hecue-recall/tree/main/bridge)，[部署到 Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/minhechen/hecue-recall/tree/main/bridge)，然后在两台电脑上填入同一个 Workers 域名。
- 如果两台电脑都提供 **Hecue 免费中转**，选择它即可免填地址。每日额度由大家共用，用完后同步可能暂停。

如果任一端的网络无法访问 `workers.dev`，同一域名下的自建中转也可能连不上。可以改用同一局域网直连，或通过已有的网盘同步。

**双机配对**支持扫码、选择二维码截图或输入 12 位配对码。核对两台电脑上的六位数字完全一致后，分别点「数字一致，允许同步」。配对后，双方 Hecue Recall 档案里所有项目的消息和删除操作都会双向同步。配对不会自动导入磁盘上的聊天文件。

**网盘同步**直接使用 iCloud 云盘、OneDrive 等已在两台电脑间同步的私有目录。每台电脑上传本机导入或自动收集的对话，删除操作双向同步。设置密钥请像密码一样保密。

**在第二台电脑确认消息已收到。** 状态栏会显示上次同步时间，以及待同步变更或已收发数量。点「新收到的消息」或「查看最近收到的消息」，就能跳到对话里对应的那一句。开启[自动收集](docs/capture.md)后，Codex 还在处理时，提问就可能已经同步过来，回复会稍后单独同步。

想关窗后继续同步，可以在每台电脑的「同步」里勾选「登录系统时自动启动 Hecue Recall」。默认关闭。[配对与同步指南](docs/sync.md) · [从源码构建](desktop/README.md)

### 已连接，为什么还是 0 条对话？

两个空档案也能完成同步并显示「上次同步」时间。先在发起对话的电脑上打开 Hecue Recall，搜索一句你发过的话。

1. **本机搜不到旧对话时**，选中目标文件，点「预览文件」，核对后点「导入到 Hecue Recall」。扫描只检查文件信息，每个工具最多列出 12 个近期文件。
2. **要同步新消息**，在使用工具的电脑上为该工具开启「自动收集」，再发一条测试消息。开启前的历史需手动导入。接收端无需开启收集。
3. **只有本机搜得到时**，保持两边的 Hecue Recall 都在运行。在接收端清空筛选，搜索同一句话，再检查两端「同步」里是否有待同步变更、错误或断线提示。

Codex 的子代理文件可能和主会话排在一起，Hecue Recall 会跳过子代理内容。如果预览时找到唯一匹配的主会话，点「选择主会话」，再预览并导入。否则，请换一份含有你提问的文件。

文件选择器和自动收集支持最大 256 MiB 的 Codex 文件，每行 JSONL 最多 32 MiB。Claude Code 和 Cursor 每个文件最多 16 MiB。

## 换台电脑，让新对话自动带上最近的讨论

1. 在接收端的 Hecue Recall 桌面版打开「自动恢复上下文」，选择你的项目和目标工具 Claude Code。将「消息来源」设为「仅其他设备」，「对话」保留「自动选择 · 过去 7 天的最新匹配对话」，再点「预览」。
2. 点「选择目录并启用」，选择平时启动 Claude Code 的工作目录。核对弹窗中的路径，确认允许 Hecue Recall 在本机的工具设置中添加启动钩子。
3. 重启 Claude Code，按提示审核钩子，在刚才选定的目录**新建对话**就能接着问。支持启动钩子的 Codex 和 Cursor 也可以这样设置。

自动恢复默认关闭。每次新建对话时，Hecue Recall 从符合条件的最新一段对话中选取近 7 天内最多 6 条消息。不同仓库可能共用一个标签，模型服务商可能收到这些片段，请先核对预览。[查看试用示例、各工具限制及关闭方法](docs/restore.md)

### 指定设备或对话

桌面版和浏览器设置页都能预览和对比。要启用自动规则或只恢复一次，请使用桌面版。

- **选消息来源。** 对话列表会显示设备名和消息来自本机还是其他设备。「自动恢复上下文」支持「仅本机」「仅其他设备」「所有设备」「指定其他设备」。最后一项按收到的消息中保存的设备名匹配，同名设备的消息会一起入选。在「同步」里修改「本机名称」只影响新消息和新配对。
- **核对后续讨论。** 如果同一项目标签下有更新的消息，可点「在本机对比」查看两段上下文。Hecue Recall 只比较时间，不判断哪个结论正确，对比过程不会把内容发给模型。
- **只用一次。** 在桌面版打开目标对话，点「在下一次对话中使用」，核对预览并选择目录。可以选 7 天前仍在保留期内的记录。桌面版会核对预览指纹，若片段变化或过期，会暂停恢复，直到你重新预览并确认，或在「自动恢复上下文」中点「移除」。使用一次或移除后，原有自动规则会继续生效。

[查看单次恢复说明](docs/restore.md#use-one-conversation-once-in-desktop) · [命令行示例](docs/restore.md#cli-filters)（手动安装的命令行钩子会持续生效，直到移除）

## 用浏览器和命令行启动

在[源码目录](#从源码运行)运行 `npm run setup`。已安装命令的用户可以直接运行 `hecue-recall setup`。

1. 浏览器会打开本地页面，列出 Codex、Claude Code、Cursor 的近期文件。此时只检查文件信息。
2. 选择一份文件，点「预览文件」，核对消息示例、数量和项目名。
3. 点「导入到 Hecue Recall」，即可搜索文件中受支持的消息，或复制整段对话给另一个工具。

使用时保持终端开启，设置链接请勿分享。按 Ctrl+C 退出。本地搜索无需账号、API Key 或同步配置。[没找到会话文件？](docs/capture.md) · [接入第二台电脑](docs/sync.md)

### 切换语言

Hecue Recall 首次启动时会识别系统或浏览器语言，未匹配时默认使用英文。点击右上角的**地球按钮**，即可在 **13 种界面语言**中切换。设置页和桌面版会把选择保存在本机档案里。两台电脑可以分别设置，对话原文保持不变。

命令行可用 `hecue-recall --lang zh-CN --help` 查看简体中文帮助，也可以设置环境变量 `HECUE_LANG=zh-CN`。命令、结构化输出和示例对话保留原文。`zh-Hant`、`zh-HK`、`zh-MO`、`zh-TW` 默认使用繁体中文，葡语使用巴西葡语。[查看语言列表及网站目录](docs/localization.md)

### 项目归类

在「导入」或「自动收集」中打开[项目归类](docs/capture.md#project-grouping)。选文件后直接点「预览文件」，无需先填项目名。要单独改这一次，勾选「仅为本次导入指定一个项目」，输入名称后重新预览。

- **自动识别**是新档案的默认设置。只要能识别出相同的 Git 远程仓库，两台电脑上的项目路径不同也能归到一起。Hecue Recall 先看对话记录中的 Git 地址，再查用户主目录下对应仓库的 `.git/config` 中的 `origin`。GitHub 使用 `owner/repo`，其他平台保留主机名。无法识别仓库时使用合适的文件夹名，最后归入 `Personal`。
- **全部归入同一个项目**会为本机今后导入和自动收集的对话使用统一名称。「统一项目视图」也显示历史和收到的对话，保留原始标签。自动恢复和 MCP 仍按保存的标签筛选。

旧版的各工具标签会保留到你首次保存归类设置。更改归类不会开启自动收集，也不改变同步范围。识别 SSH 别名时，Hecue Recall 只使用 `~/.ssh/config` 中明确指向受支持公共平台的 `Host` 和 `HostName` 映射，不执行命令或读取 SSH 密钥文件。[了解本地读取范围](SECURITY.md#local-access)

## 只记得一个词，也能找回整段讨论

点开下方任一关键词，直接查看搜索结果。公开演示使用 9 段虚构对话，无需安装、账号或模型 API Key。

| 还记得的词 | 能找回的内容 |
| --- | --- |
| [Codex 里的「笔记」](https://minhechen.github.io/hecue-recall/demo/?source=codex&project=Orbit&q=%E7%AC%94%E8%AE%B0&lang=zh) | 当初为什么给中文短词单独做了搜索逻辑，还有那段 SQL |
| [Claude Code 里的 GPX](https://minhechen.github.io/hecue-recall/demo/?source=claude&project=Atlas&q=GPX&lang=zh) | 上次给 GPS 设备选定的导出格式 |
| [Cursor 里的 viewport](https://minhechen.github.io/hecue-recall/demo/?source=cursor&project=Atlas&q=viewport&lang=zh) | 网络慢时优先加载哪些地图瓦片 |

只记得提问和回复中各一个词？打开 [**trip GPX** 示例](https://minhechen.github.io/hecue-recall/demo/?q=trip+GPX&match=thread&lang=zh)，切换「同一条消息」和「整段对话」试试。`trip` 在提问中，`GPX` 在回答中。默认要求所有词出现在同一条消息里。在源码目录也可以运行 `node src/cli.mjs search "trip GPX" --match thread --demo`。

点「复制上下文」可以把对话带到另一个工具。在线演示还可以点「分享搜索」，生成包含关键词和筛选条件的链接。本地档案没有这个分享入口。

[![Hecue Recall 界面。左侧按工具、项目和设备筛选，中间展示搜索结果，右侧保留对话原文和代码。](docs/dashboard.png)](https://minhechen.github.io/hecue-recall/demo/?lang=zh)

## 一台电脑就能验证跨设备同步

在[源码目录](#从源码运行)运行下面这条命令。

```sh
npm run demo:sync
```

1. 模拟笔记本向 Codex 提问。回复还没写入，模拟台式机就能通过 MCP 查到提问原文「How should we search offline?」。
2. Codex 的回复和台式机上 Cursor 的追问双向同步。程序校验两边的搜索结果一致。
3. 模拟 Claude Code 在台式机新建会话。`Orbit` 只收到笔记本上的 Codex 问答，本机的 Cursor 追问被排除。换成另一个项目 `Atlas` 则返回空结果，随后程序删除临时数据。

网页展示搜索界面。[这段脚本](examples/two-devices.mjs)使用虚构消息，两套临时数据库实际执行加密同步与 MCP 查询。也可以[直接看运行结果](https://minhechen.github.io/hecue-recall/zh/#sync)。

<details>
<summary>离线体验或从源码运行</summary>

可以[下载旧版 Hecue v0.4.0 单文件离线演示](https://github.com/minhechen/hecue-recall/releases/download/v0.4.0/hecue-demo.html)，也可以用 Node.js 22.13+ 和 Git 运行源码。

```sh
git clone https://github.com/minhechen/hecue-recall.git
cd hecue-recall
npm run demo
```

访问 [127.0.0.1:47821](http://127.0.0.1:47821)，点击右上角的地球按钮选择「简体中文」。按 **/** 搜索，**J / K** 切换会话，**?** 查看快捷键。用 `npm run demo:sync` 复现同步，用 `npm run build:demo` 生成离线演示，用 `npm test` 运行测试。

</details>

## 接入自己的记录

在源码目录运行 `npm link` 安装命令，或者把下文的 `hecue-recall` 替换成 `node src/cli.mjs`。

### 1. 用命令行导入对话

用向导导入过的用户可直接跳到第 2 步。将路径换成你检查过的会话文件。`import` 和 `hook` 默认沿用本机项目归类。可用 `--project Orbit` 为这次命令指定标签，设备名分别设置。

```sh
hecue-recall init --device "Office Mac"
hecue-recall import codex ./rollout.jsonl --project Orbit --dry-run
hecue-recall import codex ./rollout.jsonl --project Orbit
hecue-recall search "离线搜索" --project Orbit
hecue-recall serve
```

`--dry-run` 只在内存中统计可导入的消息。只读面板 `hecue-recall serve` 和管理页面 `hecue-recall setup` 都能查看当前档案中的所有项目。

| 工具 | 支持的历史文件 | 新消息 |
| --- | --- | --- |
| Codex | `~/.codex/sessions/` 下的会话 JSONL | UserPromptSubmit 和 Stop |
| Claude Code | `~/.claude/projects/` 下的项目 JSONL | UserPromptSubmit 和 Stop |
| Cursor | Agent 对话 JSONL 或导出的 Markdown | beforeSubmitPrompt 和 afterAgentResponse |

需要持续记录时，参考[采集指南](docs/capture.md)为指定项目添加钩子，或对选中的目录执行 `import … --watch`。同一段对话只选一种采集方式，避免重复。格式因客户端版本而异。

没有原生会话 ID 的同名导出文件，可以在首次导入时用 `--namespace laptop` 等固定名称区分。重复导入同一批文件时沿用相同名称。

加上 `--match thread` 可在一段对话内跨消息匹配，每个关键词都要满足当前筛选条件。`--json` 返回最近命中的消息 ID 和位置，`--limit 10 --offset 10` 可查看第 11 到 20 条结果。

如果 Node.js 自带的 SQLite 不支持 FTS5，Hecue Recall 会逐条搜索消息。历史记录较多时速度会慢一些。换回支持 FTS5 的版本后，首次打开档案会自动补建索引。

### 2. 用私有网盘或中继同步

已用桌面版配置同步的用户可以跳过这一步。命令行也支持网盘文件夹和自托管中继。

1. 只运行一次 `hecue-recall keygen`，将结果保存到密码管理器，两端使用同一个环境变量 `HECUE_KEY`。
2. 在已配置的私有同步盘中选择一个空目录。两台机器上的路径可以不同。
3. 分别运行下面的命令。默认每 10 秒检查一次增量，按 Ctrl+C 停止。

```sh
hecue-recall sync "$HOME/PrivateDrive/Hecue" --watch
```

消息和回复分别同步。源设备上传完成后即可离线。没有共享网盘时，也可以搭建[自托管中继](docs/sync.md#2b-run-your-own-relay)，通过 HTTPS 或 SSH 隧道连接。中继只持有单独的访问令牌，消息由客户端加密。

### 3. 让不同 AI 工具查到历史

按照 [MCP 配置示例](docs/mcp.md)注册 `hecue-recall mcp --project Orbit`。首次试用加上 `--demo`，只能查到演示数据。接入自己的记录后，可以直接问另一台电脑上的 AI：

> 用 Hecue Recall 查一下 Orbit 项目中关于离线搜索的讨论。我们之前选了什么方案？请引用原始消息，标明来源工具和设备。

AI 可以通过 `search_history` 搜索、`recent_context` 查看近期对话、`get_conversation` 分页读取原文。[自动恢复](docs/restore.md)可以独立使用，无需配置 MCP。

## 查看同步状态与清理历史

- 「同步」显示消息来源设备、待上传和待同步删除的数量、最近同步结果。已上传表示写入了同步存储，另一台电脑还需完成同步才能收到。
- 在管理页面点对话右上角的删除按钮，可预览并删除这一段对话。「隐私与保留期限」会按最后一条消息的时间，预览所有项目中超过指定天数未更新的整段对话。自动清理默认关闭。
- **删除前请确认所有设备都在使用 Hecue Recall 或旧版 Hecue v0.2.0 及以上版本**。双方同步后，已删除消息的相同 ID 不会再次导入。源文件、备份和其他导出副本可能仍然保留。[了解保留期限和中继清理](docs/sync.md#delete-history-and-set-retention)

## 隐私边界

- 本地 SQLite 数据库包含明文，默认在 `~/.hecue/history.sqlite`。请使用磁盘加密，数据库和密钥都放在网盘之外。
- 同步覆盖档案中的所有项目。项目标签随消息同步，正文中也可能含路径或凭证。可通过 `--home DIR` 或 `HECUE_HOME` 分开工作和个人档案，分别使用独立的同步目录和密钥。
- 删除原工具中的对话不会清除 Hecue Recall 档案。常见密钥会尝试脱敏，敏感内容仍需自行检查。交给 AI 查询的原文可能会传给模型服务商。
- 原生会话列表、附件、运行中的任务和模型内部状态不在同步范围内。阅读[安全说明](SECURITY.md)了解限制。

欢迎提交 [Issue](https://github.com/minhechen/hecue-recall/issues/new/choose) 或 [Pull Request](CONTRIBUTING.md)。请用虚构样例复现问题，保护真实聊天记录。觉得有用的话，可以点个 Star，让更多人发现这个项目。
