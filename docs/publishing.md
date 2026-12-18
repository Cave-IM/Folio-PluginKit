# 发布

第三方设置 FOLIO_NAME、FOLIO_PUBLIC_KEY、FOLIO_SIGNING_KEY、FOLIO_REPO_URL 与 FOLIO_PACKAGE_BASE。使用 folio-plugin registry build 签署索引，上传 dist 中的包和 registry 中的索引与 repo.sig。包和索引须同源 HTTPS。每次保留上一版签名索引以递增 revision。

官方在私有项目设置 FOLIO_KIT_CHECKOUT 指向干净的公开 main 检出，使用独立发布凭证及受保护签名环境运行 folio-plugin publish --all。发布失败后在最新 main 上重试。新版本须提升版本号。通过 FOLIO_POLICY 指定含 revoked（密钥或包的 SHA-256）和 rotations 的 JSON。使用 folio-plugin rotate 新公钥 生成旧密钥签署的轮换证书。

## 版本历史

publish 和 registry build 都会保留签名索引中的历史版本。相同 ID 和版本必须沿用原包，重新构建需提高版本号。保留已发布的独立 Release 和附件。GitHub Releases 归档每个版本，Workers 从匿名下载的附件生成同源分发目录。发布后运行 node website/verify.mjs 核对线上索引及插件。吊销时在签名策略 revoked 中加入包的 SHA-256 或签名公钥指纹。已吊销的摘要会持续保留。
