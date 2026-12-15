# Manifest 规范

以 templates 中的 manifest.json 为起点。manifestVersion 与 minimumPluginAPI 均为 2。id 为稳定的字母数字、下划线或连字符组合。version 使用三段数字。entry 指定 ES 模块入口。dependencies 填插件 ID，permissions.network 列出允许请求的主机名。nsfw 控制敏感内容展示。

README.md、CHANGELOG.md、声明的 icon 和 screenshots 会公开。assets/ 下的其他文件随包加密。用户凭据由客户端配置。字段和长度限制见 packages/schema/manifest.schema.json。