# Manifest 规范

以 templates 中的 manifest.json 为起点。manifestVersion 为 2。minimumPluginAPI 从 2 起，maximumPluginAPI 缺省时只支持声明的最低接口版本。可用 minimumAppVersion 指定最低 Folio 版本，例如 1.0.0。使用 homepage 设置插件详情页的 HTTPS 地址，网页安装时优先使用安装链接传入的商店路径。兼容范围随插件签名，修改后需要发布新版本。id 为稳定的字母数字、下划线或连字符组合。version 使用三段数字。entry 指定 ES 模块入口。dependencies 填插件 ID，permissions.network 列出允许请求的主机名。nsfw 控制首页的插件筛选。

README.md、CHANGELOG.md、声明的 icon 和 screenshots 会公开。assets/ 下的其他文件随包加密。用户凭据由客户端配置。字段和长度限制见 packages/schema/manifest.schema.json。
## 商店敏感内容标记

插件介绍和更新日志中，将敏感段落放在独占一行的 `<!-- nsfw -->` 和 `<!-- /nsfw -->` 之间。敏感截图在扩展名前加 `.nsfw`，例如 `screenshots/preview.nsfw.webp`。每个标记区域和每张敏感图片默认模糊，点击单独显示。公开素材仍可通过原始地址访问。
