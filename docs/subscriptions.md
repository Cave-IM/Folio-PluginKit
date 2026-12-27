# TVBox 资源订阅

在 Folio 1.4.0 或更新版本启用 TVBox 1.1.0，在插件详情添加 HTTPS 订阅地址并确认站点域名。订阅由用户或第三方托管。每条订阅最多 500 个站点，UTF-8 JSON 最多 4 MiB。

## 标准格式

```json
{"sites":[{"key":"demo","name":"示例","type":1,"api":"https://example.org/api.php/provide/vod"}]}
```

每个 key 在订阅内唯一且稳定。Type 0 使用 XML，Type 1 与兼容 CMS 返回格式的 Type 4 使用 JSON。searchable 为 0 时跳过搜索。检测站点时不携带应用登录信息。

## Folio 扩展格式

```json
{
  "folio": {"schemaVersion": 1, "name": "我的订阅"},
  "sites": [
    {"key":"demo","name":"示例","type":3,"api":"csp_FolioCMS","ext":{"endpoint":"https://example.org/api.php/provide/vod"}},
    {"key":"wanou","name":"玩偶聚合","type":3,"api":"csp_FolioWanou"}
  ]
}
```

示例域名需替换为实际 CMS 服务地址。csp_FolioWanou 对接独立玩偶插件使用的聚合服务。其他 Spider 标识需要匹配签名插件中的适配器，未知标识保留为待适配。订阅中的 JAR、脚本与外部配置不会自动执行。

## 适配器开发

parseSubscription 返回 ResourceSite 数组，保留 api、type、searchable 和序列化的 extJSON。单个 ext 序列化后上限为 65536 个 UTF-16 代码单元。Type 3 由签名适配器给出 endpoint，App 按站点授权。首项可带 subscriptionName。equivalentPlugin 仅用于已确认同服务、同配置的官方无状态来源。适配器必须为每个站点独立实现 probeSite 和 searchResources，使用 context.site 与 context.cursor。按 Manifest 声明返回 stream、share 或 magnet。分页通过 nextCursor 继续。
