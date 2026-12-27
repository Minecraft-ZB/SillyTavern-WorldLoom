<p align="center">
  <img src="assets/logo.svg" width="128" alt="世界织机（WorldLoom）">
</p>

# 世界织机（WorldLoom）

**SillyTavern 扩展 · 2.3.0 正式版**

> **第一次用**请看[四步开局](docs/preview-2.2.0/01_USER_GUIDE_ZH.md)。**已有存档**请看[升级、恢复与任务指南](docs/preview-2.2.0/05_LOCAL_CHANGES_ZH.md)。**生成后突然报错**请先[保护正文](docs/preview-2.2.0/05_LOCAL_CHANGES_ZH.md#rescue)，别急着刷新或重发。

![Version](https://img.shields.io/static/v1?label=Version&message=2.3.0&color=4f46e5&style=flat-square)
![Platform](https://img.shields.io/static/v1?label=Platform&message=Windows%20SillyTavern%20%C2%B7%20Luker&color=0ea5e9&style=flat-square)
![Mode](https://img.shields.io/static/v1?label=Mode&message=%E7%BA%AF%E5%89%8D%E7%AB%AF%E5%8D%B3%E8%A3%85%E5%8D%B3%E7%94%A8%20%C2%B7%20%E5%8F%AF%E9%80%89%20PostgreSQL%20%E5%A2%9E%E5%BC%BA&color=10b981&style=flat-square)
![Zero-Cost Local](https://img.shields.io/static/v1?label=Zero-Cost%20Local&message=GraphRAG%20%26%20%E6%97%B6%E9%97%B4%E7%BA%BF&color=f59e0b&style=flat-square)

> **给长篇角色扮演记下剧情时间、人物关系和已经发生的事。**

> [!IMPORTANT]
> **当前阶段主力支持 Windows 原版 SillyTavern 与 Luker 端**：全部纯前端核心功能（世界线、关系网、势力格局、活世界风闻、资产账本、异步语义向量召回、网页端世界书解析、全协议工具调用解包等）**即装即用，无需搭建服务器或数据库**；如需跨设备同步与海量长局全文检索，可选配 **PostgreSQL（简称 PG）** 后端增强（详见 [跨平台服务端与数据库部署指南](docs/SERVER_SETUP.md)）。

**[2.3.0 更新内容](CHANGELOG.md#worldloom-230)**　新增存档冲突处理、分支设置和记忆核对。世界书可以只处理变动，书稿可以按章修复。任务中心分开显示服务商报告和插件估算。后台模型兼容试用默认关闭，平时能正常玩就不用改。

## 打开四分区主控台

安装时将「分支或标签名」留空，即可获取 `main` 上的 2.3.0。进入单人聊天，点 **魔法棒 → 世界织机 → 打开新版四分区主控台**。原快捷菜单和已保存的入口偏好不变。想下次直接打开四分区，可在主控台的「设置」底部开启直达选项。

> [!WARNING]
> **老存档先分别备份聊天和插件记录。** 已经正常启用的聊天，更新后刷新页面即可，无需重新绑定。多端游玩时先停下其他页面。
> - **看到「待处理差异」**，先核对最后一条和剧情时间。原记录对得上时，「从最新起跑」只跳过新增加的未读消息。若中途改过旧正文或换过回复，先核对差异，再决定是否重建。
> - **建档预览、默认跳过开场白和重新打开聊天**不会自动补读历史。主动选立即读取、补读、重建或发新消息，仍可能产生分析费用。
> - **自己装了可选后台的管理员**请[同步更新前后台](docs/SERVER_SETUP.md)，共用后台的账号一起更新。纯网页玩家不用搭服务器。

> [!TIP]
> **[2.3.0 四分区图文手册](docs/preview-2.2.0/README.md)**
> - [第一次安装与开局](docs/preview-2.2.0/01_USER_GUIDE_ZH.md) · [进阶设置](docs/preview-2.2.0/02_ADVANCED_SETUP_ZH.md) · [工作原理](docs/preview-2.2.0/03_HOW_IT_WORKS_ZH.md) · [故障急救](docs/preview-2.2.0/04_TROUBLESHOOTING_ZH.md) · [时空与多世界](docs/preview-2.2.0/Appendix_A_SPACETIME_AND_MULTIWORLD_ZH.md)
> - [Google Docs 2.3.0 正式版图文手册](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.6wc778ikv7dt) 无需登录。电脑点左侧分页，手机点首页的「手机阅读入口」。看不清截图时，点图下的原图链接。
> - [下载 2.3.0 离线图册 ZIP](https://raw.githubusercontent.com/Minecraft-ZB/SillyTavern-WorldLoom/refs/heads/main/docs/preview-2.2.0/WorldLoom-2.3.0-Manual-ZH.zip)，完整解压后打开 `index.html`，可切换电脑和手机截图。
> - 仍在使用旧版的玩家可查阅 [2.1.0 归档手册](https://github.com/Minecraft-ZB/SillyTavern-WorldLoom/blob/v2.1.0/docs/USER_GUIDE_ZH.md)。

## 核心亮点速览

世界织机会跟随聊天记录核对剧情。编辑、删楼、换候选回复或切分支后，先核对哪些记录还能沿用。遇到无法安全接续的差异，会提示你选择下一步。

| 能力模块 | 它帮你解决什么问题（大白话） |
| --- | --- |
| **1. 因果松动蝴蝶效应与双侧均衡时间线** | 支持「因果松动（默认）/ 严格必达 / 自由沙盒」三档主线策略，前因被改写时必达主线逐级降权（`HARD → SOFT → FREE`）拒绝空气墙，盲玩时隐藏可能剧透的内容、支持节点 0 费用覆写与旧长聊补算；日历对照提供「双线联合 / 原作均衡 / 本局均衡」与 **Focus+Context 局部手风琴展开**，章节顺位与总览对称留白卷轴全程 0 模型调用。 |
| **2. 离线 0 费用 GraphRAG 势力格局与 60 FPS 大图画布** | 纯本地确定性签权社区聚簇（数百人关系网毫秒级出图，死敌硬隔离为跨圈冲突桥）；关系页一键切换「关系网 / 势力格局 / 列表」，支持 8 色社区着色与双向网图聚焦；大图（`> 240` 节点或 `> 450` 连线）自动切换 **60 FPS HTML5 `<canvas>` 2D 高性能引擎**，千级事件/近万连线丝滑缩放拖拽；跨势力或冲突场景按条件自动注入 `<= 320` 字宏观简报，日常闲聊 0 噪音。 |
| **3. 双轨活世界引擎** | **轨道 1（世界脉搏）** 用代码强隔离「大众媒介 / 圈层风声 / 幕后真相」三层信息，彻底防全知；**轨道 2（熟人近况）** 让不在场熟人暗中推进日常，休眠角色平时 0 费用、重逢时按需懒追平；搭配 3 档导演叙事节奏与 0 费用「推进到下一件有事发生」停靠，世界真正自己活起来。 |
| **4. 双轨长期记忆召回** | **纯前端异步语义向量**：浏览器直连硅基流动（如 `Qwen/Qwen3-Embedding-8B`）、本地 Ollama 或任意 OpenAI 兼容接口，先过 5 道防剧透白名单再做本地量化检索，密钥仅存当前浏览器。<br>**可选 PostgreSQL（PG）记忆协作**：彻底解除 DeepSeek 硬绑定，可用酒馆任意 Connection Manager 连接配置双路并行检索并如实汇报 Token 与费用。 |
| **5. 多身份与盲玩** | 区分共用身体、共享意识和不同消息渠道。盲玩会减少界面上的剧透。原卡、模型回复、完整备份和部分调试信息仍可能透露剧情。 |
| **6. 单卡多世界观与动态热增量同步** | 一张角色卡可建多套世界观 / MOD 档案槽位（默认档 0 迁移）；0 费用差分扫描世界书基线改动，只对新增/修改条目增量解析并清退停用幽灵，切换存档触发防串台保镖与先备份后恢复；内置不执行脚本代码的静态 EJS 引用扫描、`[InitVar]` 0 费用设定与开局资产提炼，以及暂扣/待收与借入/借出完整账本。 |
| **7. 后台分析与模型兼容** | 支持按任务配置前置预设。遇到模型返回格式不对，可在设置中按组试用[后台兼容功能](docs/M31_MODEL_TRIAL_ZH.md)。普通聊天无需开启。出现超时或回执不明时先查运行记录和账单。 |
| **8. 真 3D 时空流管与实体时序切片（`v2.2.0`）** | 因果图新增独立懒加载的 **`3D 时空`** 流管视图（不开 3D 时首屏 **0 KB** 负担），采用三点受光立体材质、对数间隙压缩时间轴、可拖拽切片环 + 右侧 2D 光学截面星盘与自动端平视野；支持按时刻回看人物/组织时序切片与手动登记组织成长台账。 |
| **9. 多世界交叉合成、PR 全屏对轨与一本多界拆轨（`v2.2.0`）** | 内置全局 **母世界包库**（区分单世界母包与已合成多世界包防套娃），支持最多 8 世界汇流/搭桥/中途并入、汇流前严格隔离、跨界涟漪与热/温/冷分层调度；配备 Premiere 式 **PR 全屏多世界对轨工作台**（双监视器搜索 + 主/副双轨 Ω 折叠环 + 局部变速）与 **一本多界按分组 0 费用拆轨向导**。 |
| **10. 时间穿越/死亡回归、统一宽屏设置中心与「扮演倾向」（`v2.2.0`）** | 支持穿越未来（0 费用确定性结算 + 缺席迷雾编年史按需解雾）与回到过去/死亡回归（聊内纪元屏障原子撤回 + 3D 回溯残影管与推进式试错短管）；右侧扩展抽屉全面瘦身并与顶栏 `更多 ▾ → 设置` 共用宽屏设置中心，提供默认关闭、零文风侵入的 **`扮演倾向`（实验）** 快捷开关。 |

### 安全与体验底线

- **先备份再接手老存档**。把聊天和插件备份分开保存，最好先在副本核对最近一条消息、故事时间和已记事件。原卡已有背包或状态栏时，先分清由谁负责更新。
- **先看费用再开始**。查看已有关系图、本地粗读和对比已有资料本身不发模型请求。世界书精读、历史补读、生成和分析都可能收费。任务显示「未知」时，请查服务商账单。
- **想盲玩就关掉「显示剧透」**。遇到问题先发脱敏报告，分享前再看一遍。完整备份自己保管。

## 界面实拍展示

> 以下展示图均由离线合成测试局生成（不含任何真实存档、个人路径、API 密钥或第三方作品专有名词）。

### `v2.2.0` 高阶时空与多世界实测亮点

#### 1. 真 3D 时空流管视图与 2D 光学截面星盘

在「世界线 → 因果图 → `3D 时空`」中立体纵览全部剧情脉络与角色轨迹，拖拽时空切片环即可与右侧 2D 截面星盘实时联动；Three.js 仅打包在独立懒加载文件 `dist/spacetime-3d.mjs` 中，未开启 3D 时首屏 0 KB 开销。

![真 3D 时空流管视图与 2D 光学截面星盘](docs/images/v22/01-spacetime-3d.png)

#### 2. 全屏 PR 式多世界对轨工作台（双监视器 + Ω 折叠环 + 局部变速）

多世界交叉合成时可一键进入全屏 PR 剪辑轨式工作台：左右 50/50 监视器支持双向滚动加载与即时搜事件，红线钉定零漂移，直观编排主/副双轨 Ω 折叠绕行段与局部 `2×` / `0.5×` 变速区。

![全屏 PR 式多世界对轨工作台](docs/images/v22/03-nle-aligner.png)

#### 3. 一本多界世界书按分组 0 费用拆轨向导

面对自带多个平行世界的超大型单本世界书，自动识别「末尾世界标签 / 开头前缀」主轴、区分真实原书条数与长文切分段数、一键合并简称/全称同名组并透明列出跳过的脚本条目，0 费用直接拆成独立单世界母包。

![一本多界世界书按分组拆轨向导](docs/images/v22/04-multiworld-split.png)

> 更多 `v2.2.0` 实拍图（母世界包库、时间跳跃三页签、瘦身扩展抽屉、宽屏设置中心）与完整上手教程见 **[附录 A · 高阶时空与多世界指南](docs/preview-2.2.0/Appendix_A_SPACETIME_AND_MULTIWORLD_ZH.md)**。

### 核心世界线与记忆界面实拍

#### 4. 世界线双侧均衡日历对照与局部手风琴展开

日历对照支持按「原作均衡 / 本局均衡」铺开时间轴，压缩侧自动收纳为时段聚合卡；单击事件或聚合卡即可在共享标尺上局部展开明细并用「收起 ×」一键复原。

![世界线双侧均衡日历对照与局部手风琴展开](docs/images/worldline-comparison.png)

#### 5. 离线 0 费用 GraphRAG 势力格局卡

纯本地确定性算法自动聚类出阵营圈层、核心枢纽、红虚冲突桥与绿实盟友桥，并附带已解锁的风闻近况锚点；点击即可直达关系网聚焦对应社区。

![离线 0 费用 GraphRAG 势力格局卡](docs/images/factions-overview.png)

#### 6. 人物关系网双向社区聚焦与 8 色着色

支持按需开启 8 色社区着色（视觉避开表里/神念专线色），从势力格局一键居中聚焦单个社区，同步清晰高亮跨圈冲突与盟友连线。

![人物关系网双向社区聚焦与 8 色着色](docs/images/network-focus.png)

#### 7. 双轨活世界「风闻」与三层信息隔离

盲玩视角严格按玩家实际门路展示大众媒介与圈层风声，附带来源徽标、剩余有效期与「关注 / 跳时围观 / 忽略」操作，未查明的幕后真相与熟人私密打算默认锁在防剧透遮罩后。

![双轨活世界「风闻」与三层信息隔离](docs/images/living-world-pulses.png)

#### 8. 记忆协作（任意连接配置 + 诚实计费）与语义向量召回

可选 PG 记忆协作已支持直接选用酒馆任意连接配置（如 Gemini / Claude / 本地模型）双路并行检索并如实回报 Token，同屏一键衔接纯前端异步语义向量召回。

![记忆协作与语义向量召回](docs/images/recall-and-vector.png)

<a id="在酒馆里安装或更新"></a>
## 3 分钟极简上手（纯前端 3 步）

普通游玩、网页端世界书解析、世界线工作台、势力格局、活世界与异步语义向量召回**全部在浏览器端运行，即装即用，无需搭建服务器或数据库**。

### 第 1 步：在酒馆安装扩展

打开 SillyTavern / Luker 的 **扩展 → 安装扩展程序**，粘贴仓库地址，**分支留空**。安装完成后刷新网页。

```text
https://github.com/Minecraft-ZB/SillyTavern-WorldLoom
```

- **首次安装**请看[图文步骤](docs/preview-2.2.0/01_USER_GUIDE_ZH.md)。`main` 已包含四分区界面。
- **以前装过预览版**。先备份，再核对安装来源。旧分支 `preview/m30-ui` 仅供历史对照，刷新网页不会把旧分支切到 `main`。
- **已从 `main` 安装**的玩家请先导出插件备份并另存聊天记录，再到扩展管理里检查更新。请勿重复安装或删除本机绑定文件 `dist/checkpoint.local.json`。
- **手动更新**时请保留本地配置，并一并复制 `manifest.json`、`style.css`、`dist/index.js` 和 `dist/spacetime-3d.mjs`。最后一项供 3D 时空视图按需加载。
- **多账号共用可选服务器**时，先等各端任务结束，备份数据库、程序和配置。按[部署指南](docs/SERVER_SETUP.md)更新配套的 `canon-memory`，重启酒馆后让每个账号刷新页面。不要拿新网页配旧后台。
- **从 TaihouKai 原版或手工目录迁移**：先备份聊天存档与历史包，将旧扩展目录移到加载范围外再用上方地址安装，避免两版同时生效。

### 第 2 步：在单张角色卡聊天启用本局

先打开一张角色卡的单人聊天。点输入框左边的 **魔法棒 → 世界织机 → 打开新版四分区主控台**，已选直达时会跳过快捷菜单。先看「本局」，再决定是否接手。多卡群聊暂不支持。

- 玩大型沙盒卡：点击 **「世界织机 → 世界书解析」** 打开 **「世界书解析」** 工作台，按步骤勾选世界书、分组精读（支持 **临时全速模式（使用当前所选模型）** 按费用暂停线分级限速，老卡补抽关系可一键 **「仅选人物与组织」** 定向筛选，有原文依据才提炼立体文字关系、**绝不编造数字好感度**；多世界合集书可直接用 **一本多界按分组拆轨** 0 费用拆分母包）、审核并写入资料包；
- 用小说、设定稿或大纲开局：点击 **「世界织机 → 编辑世界线草稿」**（或 **「扩展 → 世界织机 → 世界线工作台」**）打开 **「世界线工作台」** 导入文本编排，或先载入仓库自带的 [示例历史包](examples/demo/demo.canon.json) 体验；
- 原卡已有钱包、背包或状态栏：进 **「世界织机 → 配置变量桥接」**（或 **「扩展 → 世界织机 → 打开设置中心（宽屏版） → 角色卡兼容与变量桥接中心」**）按字段决定由原卡维护还是同步给引擎。

### 第 3 步：按需配好分析连接与语义召回

打开 **「扩展 → 世界织机 → 打开设置中心（宽屏版）」**（或在右侧抽屉展开 **`在此展开全部设置（与工作台「设置」同步）`**，也可在任意大窗口顶栏点 **`更多 ▾ → 设置`**），向下滚到 **「连接与生成 → 模型与回复」**（默认已展开）：

- **分析用连接（`首次必选`）**：可选更快更省钱的独立连接配置专跑后台评估与审稿，也可先选 **「与当前对话相同」** 快速体验；
- **语义向量召回（可选）**：默认关闭零请求；开启后可选硅基流动（推荐 `Qwen/Qwen3-Embedding-8B`）、本地 Ollama 或自定义 OpenAI 兼容接口（也可点顶栏 **`更多 ▾ → 语义向量`** 直达）；
- **后台任务前置预设（可选）**：需要特殊引导或导入酒馆 `.json` 预设给后台分析使用时按需开启（也可点顶栏 **`更多 ▾ → 后台预设`** 直达）。

### 常见场景快速入口

| 你想做什么 | 从哪里点进去 |
| --- | --- |
| 第一次接触，想按步骤试跑 | 输入栏上方 **「世界织机 → 启动本局向导」**（已启用后为 **「查看使用教程」**，内置 6 步新手教程） |
| 给大型世界书分组精读、整理重名或一本多界拆轨 | 输入栏上方 **「世界织机 → 世界书解析」**（网页端完整可用；多世界书在左栏点 **`一本多界拆轨`**） |
| 进宽屏设置中心或切换 `扮演倾向` 实验开关 | 右侧 **「扩展 → 世界织机 → 打开设置中心（宽屏版）」** / 顶栏 **`更多 ▾ → 设置`** |
| 多世界合成、PR 对轨或体验 3D 时空流管 | 顶栏 **`更多 ▾ → 多世界合成`**（设置中心内为 **「多世界合成 / 母世界库」**），或在 **「世界线 → 因果图 → 3D 时空」** |
| 快进未来、回到过去或死亡回归 | 总控菜单 **「发起时间跳跃」** 或顶栏 **`更多 ▾ → 时间跳跃`** |
| 用小说、大纲或草稿编排世界线 | 输入栏上方 **「世界织机 → 编辑世界线草稿」**（或 **「扩展 → 世界织机 → 世界线工作台」**） |
| 调教文风、叙事节奏、排除思考标签 | 输入栏上方 **「世界织机 → 管理提示词与标签」**（或设置中心展开 **「模型与回复 → 提示词管理中心」**） |
| 查本局状态、一键体检与防串台恢复 | 输入栏上方 **「世界织机 → 执行本局体检」** / **「展开本局速览」** / **「开启悬浮速览窗」** |
| 跨设备同步资料包与长局全文检索 | 见下方「可选 PostgreSQL 后端增强」与 [部署指南](docs/SERVER_SETUP.md) |

<a id="upgrade"></a>
## 可选 PostgreSQL 后端增强

如果你希望实现 **电脑与手机跨设备同步解析缓存与角色卡资料库**、**超长对局的毫秒级全文事件/资产检索**，或在 Luker 端开启 **关页后台继续解析**，可以选配仓库内置的 `canon-memory` 服务端插件与 PostgreSQL 数据库。

- **4 条部署路径全覆盖**：支持 **Docker Luker（默认零配置 Unix Socket）**、**Windows 原版 SillyTavern + 本机原生 PostgreSQL（主力推荐）**、**Linux 本机原生 PostgreSQL** 与 **自备云 PostgreSQL（Neon / Supabase / 自建远程 PG + TLS）**；
- **配套构建与启动前只读自检**：安装或遇到服务端规则更新时，在仓库根目录执行 `node scripts/build.mjs --server <仓库外绝对目录>`（务必保留目标目录原有 `scope.json` 与前端 `dist/checkpoint.local.json`），并用 `node scripts/check-server-db.mjs` 在启动酒馆前完成 100% 只读的连通性与权限核验；
- **原版 SillyTavern 边界、多账号物理隔离与防降级保护**：原版 ST 可完整运行 `/capabilities`、`/verify`、`/search`、`/atlas`、`/sync` 全部 5 项核心接口；仅 Luker 专属服务端能力的关页后台任务 `/jobs` 会返回 `501 host_unsupported` 并友好引导改用网页端世界书解析；`scope.json` 支持可选多账号白名单 `owners: [...]`（每个登录账号在 7 张 `ce.*` 表内按独立命名空间物理隔离、绝不串台）；角色卡资料库保存自带 `409 atlas_downgrade` 防降级覆盖保护，避免局部缓存静默覆盖完整资料包。

### 7 张 `ce.*` 数据表与防误删红线

| 数据表 | 存放内容 | 能否从存档重建 |
| --- | --- | :---: |
| `ce.checkpoint_event`、`ce.checkpoint_asset` | 非 `secret` 事件全文索引、按当前选中回复重放的资产账本 | ✅ 可自动重建 |
| `ce.world_atlas`、`ce.sync_head`、`ce.sync_part`、`ce.atlas_job`、`ce.atlas_draft` | 你确认保存的角色卡资料包、跨端同步状态、已付费解析缓存、引文、后台任务与未落盘草稿 | ❌ **不可重建** |

> [!CAUTION]
> **切勿删库、删卷或执行 `docker compose down -v`！** `ce.world_atlas`、`ce.sync_part` 等 5 张表承载不可重建的用户资料与已付费解析缓存，重大升级前请务必先执行 `pg_dump` 备份。

👉 **完整 4 路径步骤、环境变量优先级、云库 SSL 配置、升级回退与报错排障，请直接阅读：[跨平台服务端与数据库部署指南（docs/SERVER_SETUP.md）](docs/SERVER_SETUP.md)**。

<a id="test"></a>
## 本地构建与验证（开发者）

仓库根目录已内置完整质量门禁（无需真实 API 密钥或生产数据库）：

```bash
npm ci
npm run check:boundary
npm run typecheck
npm test
npm run build
```

> `npm run build` 只生成前端通用产物（`dist/index.js`、`dist/canon-core.mjs`、`dist/canon-lint.mjs` 与独立懒加载的 `dist/spacetime-3d.mjs`）；更新服务端插件需额外运行 `node scripts/build.mjs --server <仓库外绝对目录>`。

## 文档导航

| 文档 | 内容说明 |
| --- | --- |
| [2.3.0 四分区手册](docs/preview-2.2.0/README.md) | 开局、存档、进阶、工作原理、故障急救与时空附录 |
| [2.3.0 新功能与恢复操作](docs/preview-2.2.0/05_LOCAL_CHANGES_ZH.md) | 老档接管、保护正文、另存副本、盲玩、资料变动、任务和模型开关 |
| [模型兼容试用](docs/M31_MODEL_TRIAL_ZH.md) | 可选的兼容功能、费用、重试和例外 |
| [Google Docs 2.3.0 正式版图文手册](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.6wc778ikv7dt) | 第一次用请看「新手开局与日常操作」，升级后可直接看[新功能与恢复](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.c2ui2ewkimuk) |
| [2.3.0 离线图册 ZIP](https://raw.githubusercontent.com/Minecraft-ZB/SillyTavern-WorldLoom/refs/heads/main/docs/preview-2.2.0/WorldLoom-2.3.0-Manual-ZH.zip) | 解压后打开 `index.html`，可切换双端截图和放大 |
| [docs/preview-2.2.0/01_USER_GUIDE_ZH.md](docs/preview-2.2.0/01_USER_GUIDE_ZH.md) | **第一篇 · 3 分钟上手与日常操作**：4 步最短开玩路线、正式版安装、双端四分区导览、暂停/备份/导入/解绑 |
| [docs/preview-2.2.0/02_ADVANCED_SETUP_ZH.md](docs/preview-2.2.0/02_ADVANCED_SETUP_ZH.md) | **第二篇 · 进阶功能与按需配置**：11 项进阶功能八问详解、运行前提与限制说明、费用边界与恢复方法 |
| [docs/preview-2.2.0/03_HOW_IT_WORKS_ZH.md](docs/preview-2.2.0/03_HOW_IT_WORKS_ZH.md) | **第三篇 · 世界织机是怎么工作的**：《旧港潮汐钟楼》故事贯穿图解、四件套区别与费用红绿灯 |
| [docs/preview-2.2.0/04_TROUBLESHOOTING_ZH.md](docs/preview-2.2.0/04_TROUBLESHOOTING_ZH.md) | **第四篇 · 常见问题与故障急救**：19 项故障六段式急救单、保档四不原则与四类备份/抢救文件对照表 |
| [docs/preview-2.2.0/Appendix_A_SPACETIME_AND_MULTIWORLD_ZH.md](docs/preview-2.2.0/Appendix_A_SPACETIME_AND_MULTIWORLD_ZH.md) | **专题附录 A · 高阶时空流管与多世界编织详解**：3D 时空流管、母世界合成、PR 对轨、一本多界拆轨与时间跳跃/死亡回归 |
| [2.1.0 归档手册](https://github.com/Minecraft-ZB/SillyTavern-WorldLoom/blob/v2.1.0/docs/USER_GUIDE_ZH.md) | 旧版传统菜单使用说明 |
| [docs/SERVER_SETUP.md](docs/SERVER_SETUP.md) | 跨平台服务端插件与 PostgreSQL 部署、环境变量、升级与排障全指南 |
| [docs/v2/TRIAL.md](docs/v2/TRIAL.md) | 历史阶段功能参考（v2.0+ 新手请优先阅读上方新指南） |
| [docs/WORLDLINE_UI.md](docs/WORLDLINE_UI.md) | 早期世界线界面说明归档（v2.0+ 新手请优先阅读上方新指南） |
| [CHANGELOG.md](CHANGELOG.md) | 完整版本更新日志（当前版本 `2.3.0`） |
| [COMPATIBILITY.md](COMPATIBILITY.md) | 原版 SillyTavern 与 Luker 兼容边界及全套自动化验证记录 |
| [NEXT.md](NEXT.md) | 工程里程碑总览与下一阶段交接说明 |
| [UPSTREAM.md](UPSTREAM.md) | 上游原版引擎基础架构与英文说明 |

## 项目来源与致谢

《世界织机》（WorldLoom）由 [Minecraft-ZB](https://github.com/Minecraft-ZB) 基于 [TaihouKai](https://github.com/TaihouKai) 的 [SillyTavern-CanonEngine](https://github.com/TaihouKai/SillyTavern-CanonEngine) [1.56.1 版](https://github.com/TaihouKai/SillyTavern-CanonEngine/commit/6c41a86ea7721073379a8236c247583848d7d6b5) 开发。原作者已允许 Minecraft-ZB 在注明出处的前提下制作并发布自己的版本。

TaihouKai 持续维护和更新原项目，Minecraft-ZB 负责《世界织机》的开发与发布。两个项目分别更新，版本号与订阅地址各自独立。本仓库保留原有提交历史，详细改动见 [CHANGELOG.md](CHANGELOG.md)。感谢原作者及所有贡献者。
