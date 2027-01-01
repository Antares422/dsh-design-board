# SPEC · dsh-design-board

DeepSeek Harness（DSH）右侧栏设计画布插件的轻量单一事实源。改代码、审 PR、派 Agent 前先看这一页。

## 1. 产品定位与硬约束
- **形态**：DSH 插件，预构建双入口发布（`index.js` Node ESM 宿主 + `client.js` `window.__ModuleLoader__` 浏览器端）。
- **隐私与更新**：全本地运行，无外部数据上报、无后台静默联网；**不做静默版本检查或自更新**（由 DSH 插件管理 / 专门的更新插件通过 `pluginManager` 升级，本包仅需保证规范发 npm、写准 `engines.dsh`、无 build script）。
- **兼容范围**：DSH `0.2.x – 0.4.x`（`engines.dsh` 见 `package.json`），宿主共享 React 18 / 19（`react`、`react-dom`、`react/jsx-runtime` 必须保持 external）。

## 2. 不可破坏的契约
- **文件读取双解码**：DSH `0.2.0` – `0.4.0-rc.2` 浏览器端 `readBytes` 返回 `Uint8Array`，`0.4.1-alpha.1+` 返回 `Blob`；所有字节转文本统一经 `decodeText(data, signal)`，解码后复查 abort。
- **失败 = unknown（fail closed）**：读取或解析 `board.json`、HTML、`localStorage` 失败时，绝不视为“空 / 无 / 相等”；保留上一版帧与校验状态，不静默覆写用户批注或既有绑定；鉴权返回值未知或非法一律拒绝。
- **旧草稿与旧 HTML 兼容（更新不丢稿，策略 A）**：
  - 保留 `manifestFromListing`（无 `board.json` 但有 `.html` 的目录自动认领列出）、坏 `board.json` 回退及旧版/缺字段 `board.json` 安全归一化。
  - 既有 `validateFrame` / `splitFrames` 校验闸门维持现状（不放宽也不加严）：重构中严禁新增更严的阻断规则，确保之前能展示的旧版 HTML 升级后照样可渲染；不合规项仍走现有 `rejected` 占位并回传给 Agent 修改。
  - 既有 `localStorage` 中的旧版标注/预设/视口数据必须保留兼容读取路径，严禁因 schema 升级直接清空或报错丢弃。
  - 每次重构必须带“旧格式夹具”回归用例（旧目录/缺字段清单/旧标注），确保老用户升级后零丢稿。
- **会话与路径**：`activePath` 无绑定且无资源地址时必须为 `null`（显示设计目录页，而非空画布）；`blank` 新会话绝不锁定设计目录。
- **存储键与哨兵值**（禁止随意改名）：
  - `dsb:annotations:<boardPath>`
  - `dsb:preset:board:<boardPath>`
  - `dsb:preset:session:<sessionId>`
  - `dsb:viewport:<sessionId>:<boardPath>:<pageId>`
  - `design-board:session:<sessionId>`
  - 哨兵：`(blank)`、`__none__`
- **iframe 沙箱隔离**（禁止合并为 `allow-scripts allow-same-origin`）：
  - 画布帧 / 目录缩略图：`allow-scripts`
  - 预设预览 / 导出临时帧：`allow-same-origin`
- **导出安全与生命周期**：
  - 沉浸导出（PNG / PDF）必须校验 `event.source`，拒绝同 id 的画布窗口回复。
  - `renderHtml()` 必须等 `toPng` / `toJpeg` settle 后才移除临时 iframe，且仅移除一次。
- **注入脚本独立性**：`frameScript` 输出字符串必须能脱离 bundle 闭包独立执行。
- **发布包干净**：`npm pack` 必含 `index.js`、`client.js`、`cordis.patch.yml`、`icon.svg`、`locale/*.json`、`presets/`；严禁混入 `src/`、`tests/`、`sample/`、`scripts/`、`presets-extra/`。

## 3. 架构与代码规范
- **模块组织**：按能力划分，每文件目标 80–250 行（CSS、自包含 iframe 脚本、薄声明允许例外），避免无意义透传层。
- **TypeScript 纪律**：`strict: true` + `noUncheckedIndexedAccess: true`；零 `any`、零 `@ts-*` 注释、零嵌套双断言（`as unknown as`）。
- **高频路径成本意识**：轮询优先比对内容指纹再校验/重建 Blob；hover 等高频事件走 `rAF` 限频；无关帧不因单帧交互重绘或重载 iframe。
- **预算纪律**：`client.js`（原始 / gzip-1 / gzip-9）与 `index.js` 体积预算由 `tests/guards.test.js` 守护，确需上调必须在 commit body 写明原因。

## 4. UI 与文案规范
- 界面克制、简洁，不放啰嗦说明或 AI 味引导语（例如导出菜单只留 `HTML` / `PNG` / `PDF`，不显示长句状态提示）。
- 前端 UI 与源码中不使用 emoji，不使用 `border-left` 彩色粗竖条装饰。
- 仓库/Star 等链接仅用静态 `<a>` 外链，不主动请求 GitHub API。
- 给 Agent 看的隐藏上下文、工具描述、校验反馈可以清晰详尽，与用户界面文案严格分离。

## 5. Non-Goals（本阶段明确不做）
- 不改写为 Go / 不引入 Vite、Redux、Zustand。
- 不将 `presetPages.json` 做构建时 gzip + Base64 内联（二期凭真实网络抓包再决定是否按需 HTTP 加载）。
- 不做画布离屏 iframe 虚拟化或预设列表虚拟化（除非 Profiler 证实超出预算）。

## 6. 验证与提交门禁
- 常规验证：`pnpm run typecheck && pnpm run lint && pnpm run build && pnpm test && pnpm run test:e2e`
- **一 commit 一目标**；修复类变更必须附带“无修复则红”的回归测试，并在 commit body 记录验证命令与结果。
- 浏览器交互调试/截图默认使用 `ego-browser`（ego lite）；仓库内 `tests/e2e/*.test.cjs` 使用 Playwright + `node:test` 无头零网络回归。
