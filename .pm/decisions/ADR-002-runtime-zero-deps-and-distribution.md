# ADR-002：开发期外部依赖边界与多阶段零依赖运行时

- **日期**：2026-12-18
- **状态**：Accepted
- **关联问题**：B-024, B-025

## 背景

1. 原 `Dockerfile` 单阶段运行 `npm ci --include=dev`，将 Storybook、Playwright、Vitest 等数百 MB 开发依赖打入生产镜像。
2. `package-lock.json` 中混入了 418 处私有镜像源 URL（`mirrors.tencent.com`），破坏跨网络可复现性。
3. `devDependencies` 中的 `storyfeedback` 指向 GitHub Release tarball，仅用于本地 Storybook 评审面板，不参与扩展构建、服务端运行或 npm CLI 分发。

## 决策

1. **运行时零第三方依赖**：服务端纯 Node.js 24（`node:http` / `node:sqlite` / `node:crypto`），生产 Docker 采用两阶段构建，最终镜像不包含 `node_modules/`；`npm pack` 发布包同样仅包含构建后的静态产物与纯 Node 源码（~604 kB）。
2. **锁文件公共源标准化**：将 `package-lock.json` 全部 `resolved` 地址标准化为官方 `https://registry.npmjs.org/`，保持 `integrity` 不变。
3. **`storyfeedback` 隔离在开发态**：继续限定于 `devDependencies` 与 `.storybook/main.ts`，严禁进入 `dependencies`、`build.mjs` 或 Docker 生产阶段；后续待上游发布至 npm registry 后切换为标准 semver 版本号。
4. **商店权限透明化**：新增 `docs/chrome-web-store-review.md` 记录 `<all_urls>` 与各权限的最小化边界及零云端隐私声明。

## 后果

- 生产 Docker 镜像与 `npx annotation-all` 彻底摆脱外部 tarball 与重型开发依赖影响；CI/贡献者在任意网络下 `npm ci` 不再依赖私有镜像源。
