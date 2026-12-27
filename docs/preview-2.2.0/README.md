# 世界织机 2.3.0 四分区图文手册

第一次用请看[四步开局](01_USER_GUIDE_ZH.md)。已有存档请看[新版操作指南](05_LOCAL_CHANGES_ZH.md)。刚生成回复却没显示，请先[保住正文和草稿](05_LOCAL_CHANGES_ZH.md#rescue)，再看[保存与显示急救](04_TROUBLESHOOTING_ZH.md#save222)。

**本册对应 GitHub `main` 的 2.3.0 正式版。** 为保留旧链接，目录沿用 `preview-2.2.0`。部分旧图里的版本、分支和按钮只供认位置，具体操作以正文和新版示例为准。

> [!WARNING]
> **升级前，先导出插件备份，另存聊天记录。** 已经启用的存档无需重新绑定。新旧页面避免同时写入，更新后各端都刷新一次。
> **费用提醒**　预览建档和默认跳过开场白不调用模型，重载不会自动补读历史。主动读取、补读、重建和继续发消息可能收费。

安装 2.3.0 时将「分支或标签名」**留空**，默认使用 `main`。在单人聊天中点 **魔法棒 → 世界织机 → 打开新版四分区主控台**。也可以在主控台「设置」底部开启直达。

---

## 一、选择阅读方式

1. **在线阅读**。电脑和手机都可以直接点下表第一列，按问题选章节。
2. **离线阅读**。[下载 2.3.0 图册 ZIP](https://raw.githubusercontent.com/Minecraft-ZB/SillyTavern-WorldLoom/refs/heads/main/docs/preview-2.2.0/WorldLoom-2.3.0-Manual-ZH.zip)。先完整解压，保留图片目录和 `manual-data.js`，再用浏览器打开 `index.html`。点图片可以放大，成对截图可以切换电脑和手机。
3. [**Google Docs 2.3.0 正式版图文手册**](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.6wc778ikv7dt) 无需登录。电脑点左侧分页或下表第二列。手机若回到手册首页，点「手机阅读入口」，也可以直接从下表第一列选章节。想放大截图，点图下的原图链接。

---

## 二、手册篇章导航（不知道先看哪篇？按你的情况挑一行点进去）

| 篇章入口（GitHub 在线阅读） | Google Docs 2.3.0 正式版图文手册 | 适合什么时候看？ | 核心解决什么问题？ |
| :--- | :--- | :--- | :--- |
| **[2.3.0 新功能与恢复操作](05_LOCAL_CHANGES_ZH.md)** | **[Google Docs 新功能与恢复](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.c2ui2ewkimuk)** | 已经用过世界织机，想快速了解变化 | 保正文、另存副本、分支与旧记忆、世界书变动、任务费用、逐章修复和模型开关 |
| **[第一篇：3 分钟上手与日常操作](01_USER_GUIDE_ZH.md)** | **[Google Docs 第一篇](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.9s4ar118uiev)** | **第一次安装、刚准备开第一局（必看开头第一节！）** | 4 步最短开玩路线（省下世界书解析费）、正式版安装方法、魔法棒进四分区主控台、电脑与手机双端导览、本局玩法微调与恢复跟随全局、暂停/恢复/备份/导入/安全解绑 |
| **[第二篇：进阶功能与按需配置](02_ADVANCED_SETUP_ZH.md)** | **[Google Docs 第二篇](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.q43eli5303uy)** | 已经能正常聊天了，想配便宜后台模型、解析大世界书、导小说或开向量召回 | 按需查阅各项功能（含运行条件、已知限制、费用边界与配错恢复方法），涵盖分析连接、防误拒预设、世界书解析、小说导入、平行世界观档案、资产与变量桥接、AI 剧情工作台、向量召回与一键体检 |
| **[第三篇：世界织机是怎么工作的](03_HOW_IT_WORKS_ZH.md)** | **[Google Docs 第三篇](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.sawt1ldda4ac)** | 好奇幕后记账逻辑、盲玩防剧透边界、换候选回复为什么影响账本、哪些操作花钱 | 全程用同一个《旧港潮汐钟楼》（林汐与沈砚）故事讲透 12 项核心机制，零程序术语；附**世界书 / 资料包 / 聊天记录 / 插件存档四件套区别表**与**费用红绿灯边界表** |
| **[第四篇：常见问题与故障急救](04_TROUBLESHOOTING_ZH.md)** | **[Google Docs 第四篇](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.s7zi25ub4itq)** | **找不到按钮、遇到红框/黄框警告、多端冲突、想抢救未存草稿或恢复备份时** | 收录 **19 项高频场景**，每项均按 **6 段式急救单**编写，置顶《保档四不原则》与**《四类备份与抢救文件用途对照表》** |
| **[专题附录 A：高阶时空流管与多世界编织详解](Appendix_A_SPACETIME_AND_MULTIWORLD_ZH.md)** | **[Google Docs 专题附录 A](https://docs.google.com/document/d/1tKyZK8B_l2OwQ8UVG3NlbA4nbtfscHRLdHysfI_XTTs/edit?tab=t.f6hba2mibh6r)** | 想体验 3D 立体时空管、跨年快进、回到过去、死亡回归或跨作品综漫融合 | 新版四分区主控台下的四大时空入口、3D 切片星盘、多世界母包合成、双轨时空对齐台、一本多界世界书 0 费拆轨与死亡回归锚点实操 |

---

## 三、旧版与可选服务端部署

- 使用 2.1.0 传统菜单的玩家请查阅 [2.1.0 归档手册](https://github.com/Minecraft-ZB/SillyTavern-WorldLoom/blob/v2.1.0/docs/USER_GUIDE_ZH.md)。
- 🗄️ **需要自建可选 PostgreSQL 跨端同步服务的进阶玩家**：请参阅 **[跨平台服务端与数据库部署指南（../SERVER_SETUP.md）](../SERVER_SETUP.md)**。
