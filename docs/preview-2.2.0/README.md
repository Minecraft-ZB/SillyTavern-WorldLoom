# 世界织机 2.2.0 四分区图文手册

第一次使用请从[第一篇](01_USER_GUIDE_ZH.md)开始。已经有存档的玩家，请先看下面两条提醒。

本套手册专门面向**从零接触世界织机、不了解编程或数据库、希望安心保住每一个酒馆存档**的普通玩家编写，同时也为熟练玩家整理了全部进阶开关、工作原理图解与故障急救卡。

> [!WARNING]
> **老档请先导出插件备份，另存聊天记录。** 已经有剧情进度时请暂避「从最新起跑」，它可能把记录过的消息一起跳过，导致故事时间和事件进度倒退。
> **「0 解析费」仅指免去世界书解析。** 读取开场白或重新载入少量未处理消息仍可能自动调用分析模型。详见[已知问题](../../CHANGELOG.md#known-220)。

安装 2.2.0 时将「分支或标签名」**留空**，默认使用 `main`。在单人聊天中点 **魔法棒 → 世界织机 → 打开新版四分区主控台**。也可以在主控台「设置」底部开启直达。

---

## 一、三大阅读方式（按你的习惯任选）

1. **手机和电脑均可直接读下方 GitHub 分篇手册**，无需登录。点击第一列篇名可进入对应章节。
2. [Google Docs 电脑宽屏图册](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.6wc778ikv7dt)保留预览期界面示例。手机浏览器可能回到旧版首页，建议直接使用下表第一列。
3. [预览期离线图册 ZIP](https://github.com/Minecraft-ZB/SillyTavern-WorldLoom/raw/f6247ac4e644caace0834f216bb7c74c7fc0bfbc/docs/preview-2.2.0/WorldLoom-2.2.0-Preview-Manual-ZH.zip)支持放大和桌面、手机截图切换。完整解压后打开 `index.html`。

**版本提示**　Google Docs 和离线包保留预览期的分支示例。安装正式版请将分支留空，涉及存档与费用的操作请以上方提醒和 GitHub 正文为准。

---

## 二、手册篇章导航（不知道先看哪篇？按你的情况挑一行点进去）

| 篇章入口（GitHub 在线阅读） | Google Docs 在线直达 | 适合什么时候看？ | 核心解决什么问题？ |
| :--- | :--- | :--- | :--- |
| **[第一篇：3 分钟上手与日常操作](01_USER_GUIDE_ZH.md)** | **[Google Docs 第一篇](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.9s4ar118uiev)** | **第一次安装、刚准备开第一局（必看开头第一节！）** | 4 步最短开玩路线（省下世界书解析费）、正式版安装方法、魔法棒进四分区主控台、电脑与手机双端导览、本局玩法微调与恢复跟随全局、暂停/恢复/备份/导入/安全解绑 |
| **[第二篇：进阶功能与按需配置](02_ADVANCED_SETUP_ZH.md)** | **[Google Docs 第二篇](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.q43eli5303uy)** | 已经能正常聊天了，想配便宜后台模型、解析大世界书、导小说或开向量召回 | 逐项回答 **8 个核心问题**（含运行条件、已知限制、费用边界与配错恢复方法），涵盖分析连接、防误拒预设、世界书解析、小说导入、平行世界观档案、资产与变量桥接、AI 剧情工作台、向量召回与一键体检 |
| **[第三篇：世界织机是怎么工作的](03_HOW_IT_WORKS_ZH.md)** | **[Google Docs 第三篇](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.sawt1ldda4ac)** | 好奇幕后记账逻辑、盲玩防剧透边界、换候选回复为什么影响账本、哪些操作花钱 | 全程用同一个《旧港潮汐钟楼》（林汐与沈砚）故事讲透 12 项核心机制，零程序术语；附**世界书 / 资料包 / 聊天记录 / 插件存档四件套区别表**与**费用红绿灯边界表** |
| **[第四篇：常见问题与故障急救](04_TROUBLESHOOTING_ZH.md)** | **[Google Docs 第四篇](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.s7zi25ub4itq)** | **找不到按钮、遇到红框/黄框警告、多端冲突、想抢救未存草稿或恢复备份时** | 收录 **19 项高频场景**，每项均按 **6 段式急救单**编写，置顶《保档四不原则》与**《四类备份与抢救文件用途对照表》** |
| **[专题附录 A：高阶时空流管与多世界编织详解](Appendix_A_SPACETIME_AND_MULTIWORLD_ZH.md)** | **[Google Docs 专题附录 A](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.f6hba2mibh6r)** | 想体验 3D 立体时空管、跨年快进、回到过去、死亡回归或跨作品综漫融合 | 新版四分区主控台下的四大时空入口、3D 切片星盘、多世界母包合成、双轨时空对齐台、一本多界世界书 0 费拆轨与死亡回归锚点实操 |

---

## 三、旧版与可选服务端部署

- 使用 2.1.0 传统菜单的玩家请查阅 [2.1.0 归档手册](https://github.com/Minecraft-ZB/SillyTavern-WorldLoom/blob/v2.1.0/docs/USER_GUIDE_ZH.md)。
- 🗄️ **需要自建可选 PostgreSQL 跨端同步服务的进阶玩家**：请参阅 **[跨平台服务端与数据库部署指南（../SERVER_SETUP.md）](../SERVER_SETUP.md)**。
