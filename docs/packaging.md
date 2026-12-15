# 加密包

在源码根目录运行 folio-plugin build --all。每个 plugins 子目录可导入 ../../shared 下的模块。构建输出位于 dist。

FOLIO2 后接 CRLF、四字节大端头长度、JSON 头、AES-256-GCM 密文和 64 字节 Ed25519 签名。签名覆盖全部前置字节。X25519 共享密钥通过 HKDF-SHA256 派生封装密钥，盐为 Folio V2，信息为 package-key。两层 GCM 均采用 12 字节随机 nonce、密文和 16 字节标签。ZIP 使用 STORE，最多 128 项，整个包上限 8 MiB。离线客户端包含解密材料，可被逆向提取。