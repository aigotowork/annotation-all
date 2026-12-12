# 官网部署到 Cloudflare Pages

官网源码在 `site/`，文档页在 `docs/docs-site/`，品牌素材在 `brand/`。在仓库根目录使用 Node.js 24 运行 `npm run build:site`，然后打开 `dist/site/index.html` 检查首页、文档和品牌页。每次构建都会重建 `dist/site/`，不要直接修改产物。

在 Cloudflare Pages 创建项目，连接 GitHub 仓库 `aigotowork/annotation-all`：

| 设置 | 值 |
| --- | --- |
| 生产分支 | `main` |
| 框架预设 | None |
| 根目录 | 留空，使用仓库根目录 |
| 构建命令 | `npm run build:site` |
| 构建输出目录 | `dist/site` |
| 生产与预览环境变量 | `NODE_VERSION=24`、`SKIP_DEPENDENCY_INSTALL=true` |

官网构建只用 Node.js 内置模块。可开启分支预览，在合并前检查 `/`、`/docs/` 和 `/brand/`。若设置构建监视路径，请包含 `site/*`、`brand/*`、`docs/docs-site/*`、`scripts/build-site.mjs` 和 `package.json`。

静态站点不运行本机素材库服务。服务安装和启动方式见[快速开始](QUICKSTART.md)。
