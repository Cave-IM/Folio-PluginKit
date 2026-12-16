# Folio PluginKit

使用 Node.js 24，在仓库根目录运行 npm ci、npm test 和 npm link。执行 folio-plugin site build 生成 website/dist。使用 FOLIO_SITE_BASE=/ 自定义部署路径，默认 /plugins/。

[入门](docs/getting-started.md) · [清单](docs/manifest.md) · [API](docs/api.md) · [加密包](docs/packaging.md) · [发布](docs/publishing.md)

发布商店时执行 npm run worker 和 npx wrangler@4.173.1 deploy。仅 website/.worker/plugins 下的静态资源会被上传。

## 网页安装

自部署时将签名索引和签名放在 registry/repo.json 和 registry/repo.sig，设置 FOLIO_PUBLIC_KEY 为发布者的 Base64 Ed25519 公钥。用 FOLIO_SITE_BASE 指定 HTTPS 站点的部署子目录，执行 npm run site 后发布 website/dist。

详情页生成 `folio://plugins/install` 链接。id 来自插件条目，repo 使用签名索引中的 HTTPS repository 字段，store 取当前站点与部署子目录。使用 URLSearchParams 编码各字段。首次安装第三方插件时请向用户提供可独立核对的公钥 SHA-256 指纹。
