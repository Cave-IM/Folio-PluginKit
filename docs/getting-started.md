# 开发第一个插件

安装 Node.js 24，在工具仓库执行 npm ci 和 npm link。

```sh
folio-plugin init my-feed --type feed
cd my-feed
folio-plugin validate
folio-plugin test
folio-plugin keygen ../publisher.pem
export FOLIO_SIGNING_KEY=../publisher.pem
folio-plugin build
```

保存 keygen 输出的公钥到环境变量 FOLIO_PUBLIC_KEY 后运行 folio-plugin verify dist/*.folio。私钥应放在仓库外。刮削模板使用 --type scraper。