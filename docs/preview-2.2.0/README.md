# 世界织机 World Loom 2.2.0 新版 UI 预览版配套图文操作手册与说明文档

欢迎阅读 **《世界织机 World Loom 2.2.0 新版 UI 预览版配套图文操作手册与说明文档》**！

本套手册专门面向**从零接触世界织机、不了解编程或数据库、希望安心保住每一个酒馆存档**的普通玩家编写，同时也为熟练玩家整理了全部进阶开关、工作原理图解与故障急救卡。

> **📌 适用版本与安装分支说明（阅读前请先核对）**
> - **本手册适用版本**：**世界织机 `2.2.0` 新版 UI 预览版**，采用 **`本局 / 世界资料 / 运行与排错 / 设置`** 四分区主控台（本套配套手册已完成定稿并正式发布；插件 `2.2.0` 新版 UI 当前仍处于预览分支，尚未自动转为默认正式版）。
> - **如何安装体验新版界面**：在酒馆「扩展 → 安装扩展程序」粘贴仓库地址 `https://github.com/Minecraft-ZB/SillyTavern-WorldLoom` 时，请在 **「分支或标签名（选填）」** 框明确填写 **`preview/m30-ui`**，安装后刷新网页即可使用。
> - **如果你使用的是默认安装的 `2.1.0` 正式版**（安装时分支框留空，默认拉取 `main` 分支传统菜单界面）：请改看 **[2.1.0 正式版操作手册（GitHub main 分支）](https://github.com/Minecraft-ZB/SillyTavern-WorldLoom/blob/main/docs/USER_GUIDE_ZH.md)** 或 **[Google Docs 2.1.0 正式版手册分区](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.0)**。

---

## 一、三大阅读方式（按你的习惯任选）

1. 🌐 **[Google Docs 在线宽屏图文版（2.2.0 预览版专区 · 点此直达）](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.6wc778ikv7dt)**  
   无需下载，电脑与手机浏览器点开即看无分页宽屏排版，左侧原生标签页可一键切换第一篇至第四篇与专题附录 A（同一文档内亦完整保留 [2.1.0 正式版手册标签页](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.0)）。
2. 📦 **[下载完整离线交互式图文阅读包（`WorldLoom-2.2.0-Preview-Manual-ZH.zip`）](https://github.com/Minecraft-ZB/SillyTavern-WorldLoom/raw/preview/m30-ui/docs/preview-2.2.0/WorldLoom-2.2.0-Preview-Manual-ZH.zip)**  
   包含离线阅读站 `index.html`、全文关键词秒搜、**桌面端 / 手机端实机截图一键切换对照**与高清放大灯箱。  
   *使用提示：GitHub 代码页面不会直接运行 HTML 网页；请点击上方链接下载 ZIP 压缩包，完整解压到电脑或手机本地文件夹后，直接打开里面的 `index.html` 即可离线阅读（无需安装任何环境或启动服务器）。*
3. 📖 **GitHub 在线分篇阅读**：直接点击下方表格中的篇章链接，在 GitHub 网页端逐篇查看图文教程。

---

## 二、手册篇章导航（不知道先看哪篇？按你的情况挑一行点进去）

| 篇章入口（GitHub 在线阅读） | Google Docs 在线直达 | 适合什么时候看？ | 核心解决什么问题？ |
| :--- | :--- | :--- | :--- |
| **[第一篇：3 分钟上手与日常操作](01_USER_GUIDE_ZH.md)** | **[Google Docs 第一篇](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.9s4ar118uiev)** | **第一次安装、刚准备开第一局（必看开头第一节！）** | 4 步最短开玩路线（省下世界书解析费）、`preview/m30-ui` 预览分支安装法、魔法棒进四分区主控台、电脑与手机双端导览、本局玩法微调与恢复跟随全局、暂停/恢复/备份/导入/安全解绑 |
| **[第二篇：进阶功能与按需配置](02_ADVANCED_SETUP_ZH.md)** | **[Google Docs 第二篇](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.q43eli5303uy)** | 已经能正常聊天了，想配便宜后台模型、解析大世界书、导小说或开向量召回 | 逐项回答 **8 个核心问题**（含运行条件、已知限制、费用边界与配错恢复方法），涵盖分析连接、防误拒预设、世界书解析、小说导入、平行世界观档案、资产与变量桥接、AI 剧情工作台、向量召回与一键体检 |
| **[第三篇：世界织机是怎么工作的](03_HOW_IT_WORKS_ZH.md)** | **[Google Docs 第三篇](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.sawt1ldda4ac)** | 好奇幕后记账逻辑、盲玩防剧透边界、换候选回复为什么影响账本、哪些操作花钱 | 全程用同一个《旧港潮汐钟楼》（林汐与沈砚）故事讲透 12 项核心机制，零程序术语；附**世界书 / 资料包 / 聊天记录 / 插件存档四件套区别表**与**费用红绿灯边界表** |
| **[第四篇：常见问题与故障急救](04_TROUBLESHOOTING_ZH.md)** | **[Google Docs 第四篇](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.s7zi25ub4itq)** | **找不到按钮、遇到红框/黄框警告、多端冲突、想抢救未存草稿或恢复备份时** | 收录 **19 项高频场景**，每项均按 **6 段式急救单**编写，置顶《保档四不原则》与**《四类备份与抢救文件用途对照表》** |
| **[专题附录 A：高阶时空流管与多世界编织详解](Appendix_A_SPACETIME_AND_MULTIWORLD_ZH.md)** | **[Google Docs 专题附录 A](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.f6hba2mibh6r)** | 想体验 3D 立体时空管、跨年快进、回到过去、死亡回归或跨作品综漫融合 | 新版四分区主控台下的四大时空入口、3D 切片星盘、多世界母包合成、双轨时空对齐台、一本多界世界书 0 费拆轨与死亡回归锚点实操 |

---

## 三、正式版（2.1.0）与服务端可选部署参考

- 📘 **正在使用默认 `main` 分支 `2.1.0` 正式版的玩家**：请阅读 **[2.1.0 正式版操作手册（GitHub main）](https://github.com/Minecraft-ZB/SillyTavern-WorldLoom/blob/main/docs/USER_GUIDE_ZH.md)** 或 **[Google Docs 2.1.0 正式版标签页](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.0)**。
- 🗄️ **需要自建可选 PostgreSQL 跨端同步服务的进阶玩家**：请参阅 **[跨平台服务端与数据库部署指南（../SERVER_SETUP.md）](../SERVER_SETUP.md)**。
