# Folio PluginKit

使用 Node.js 24，在仓库根目录运行 npm ci、npm test 和 npm link。执行 folio-plugin site build 生成 website/dist。使用 FOLIO_SITE_BASE=/ 自定义部署路径，默认 /plugins/。

[入门](docs/getting-started.md) · [清单](docs/manifest.md) · [API](docs/api.md) · [加密包](docs/packaging.md) · [发布](docs/publishing.md)

发布商店时执行 npm run worker 和 npx wrangler@4.173.1 deploy。仅 website/.worker/plugins 下的静态资源会被上传。
