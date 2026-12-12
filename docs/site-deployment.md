# 官网部署到 Cloudflare Workers Static Assets

官网源码在 `site/`，文档页在 `docs/docs-site/`，品牌素材在 `brand/`。在仓库根目录使用 Node.js 24 运行 `npm run build:site`，然后打开 `dist/site/index.html` 检查首页、文档和品牌页。每次构建都会重建 `dist/site/`，不要直接修改产物。

构建默认从 GitHub Release 下载对应版本的插件。离线构建可设置 `ANNOTATION_ZIP` 指向本地 ZIP。两种方式均校验 SHA-256，发布新版时同步更新 `scripts/build-site.mjs` 中的校验值及页面下载链接。

在已登录 Wrangler 4 的环境下，从仓库根目录手动发布到 [官网](https://annotation-all.aigotowork.work/)：

```sh
npm run build:site
wrangler deploy
```

`wrangler.jsonc` 指定项目 `annotation-all`、自定义域名和静态目录。官网构建只用 Node.js 内置模块。发布后检查 `/`、`/#promo`、`/docs/` 和 `/brand/`。

宣传片使用已提交的 `assets/video/` 成片。更新视频时在 `brand/video/` 执行 `npm ci` 和 `npm run render`，再使用 FFmpeg 生成封面：

```sh
ffmpeg -y -ss 28.8 -i ../../assets/video/annotation-all-promo.mp4 -frames:v 1 -vf scale=1200:-1 ../../assets/video/poster.jpg
```

静态站点不运行本机素材库服务。服务安装和启动方式见[快速开始](QUICKSTART.md)。
