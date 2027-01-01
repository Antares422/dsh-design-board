# 设计画布的模块边界

发布契约和兼容规则见 [SPEC.md](../SPEC.md)。改动源码后运行 `pnpm run build`，将更新的产物随源码提交。

| 模块 | 职责 |
| --- | --- |
| `host.ts` → `index.js` | Node ESM 入口，注册技能、工具、鉴权路由和会话事件 |
| `index.tsx` → `client.js` | 通过 `window.__ModuleLoader__` 使用宿主 React，适配各代工作区文件 API |
| `contracts.ts`、`shared/` | 两端接口、数据模型、路径、会话绑定和隐藏反馈 |
| `board/` | Board 选择目录或画布，协调视口、选区、iframe 消息与导出。工具栏、画布和沉浸视图各自渲染 |
| `frames/` | 扫描旧目录，读取和规范化清单，监听文件并校验 HTML。读取失败保留已有内容和诊断 |
| `canvas/` | 布局、React Flow 节点、上下文与独立 iframe 脚本。画布及目录缩略图只允许脚本 |
| `annotations/` | 旧数据读取、图形命中、擦除、拖动和文本编辑 |
| `presets/`、`ui/` | 预设筛选、持久化和模板还原，共用预览、主题与图标 |
| `export.ts` | 生成 HTML、PNG 和 PDF。预设预览及导出临时帧只允许同源访问 |

## 本地验证

使用 Node 22 或更新版本。首次安装依赖和 Chromium 后，E2E 用 Playwright 在进程内拦截请求，无需启动 DSH 或监听端口。

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm run typecheck && pnpm run lint && pnpm run build
pnpm test && pnpm run test:e2e
```

单跑窄屏用例可用 `node --test --test-name-pattern=420px tests/e2e/presets.test.cjs`。
`CHROMIUM_PATH` 指定浏览器，`DSB_CLIENT` 指定待对比的旧产物。需要失败截图时设置 `E2E_ARTIFACT_DIR`，默认不写截图。
