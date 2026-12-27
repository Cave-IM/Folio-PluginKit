# 插件 API

在线片库导出 `getCategories` 与 `getFeedItems`，后者接收分类、页码、设置和筛选项，返回 `items` 和 `hasMore`。刮削源导出 `scrape`，接收查询、剧集标记、首选 ID 和配置，未命中返回 `null`。

- **二级页面自控搜索**：分类对象可声明 `supportsSearch: true`（及可选 `searchPlaceholder`），以在该分类二级页底部展示悬浮搜索栏；提交搜索词时，App 会通过 `getFeedItems(id, page, settings, filters)` 中的保留键 `filters.__query` 下发关键词与当前全部筛选参数，由插件自行决定过滤或检索策略。

通过 `folio.httpGet` 请求已声明的 HTTPS 主机。`Folio.resources.readText` 和 `readJSON` 接收 `assets/` 开头的完整包内路径。类型见 `packages/sdk/index.d.ts`。
## 详情页扩展

在线片库的 `getItemDetail` 可以返回 `similarItems` 和 `relatedItems` 两个 FeedItem 数组。Folio 按此顺序合并、排除当前作品、按来源和作品 ID 去重，最多展示 10 部。两个数组都没有有效结果时，普通片库可以使用已配置的刮削源补齐。

刮削源成对实现 `getRecommendations(query, settings)` 与 `getRecommendationDetail(item, settings)`。前者返回上述两个数组组成的对象，后者按卡片 ID 返回与 `getItemDetail` 相同的详情结构。请使用稳定且区分电影和剧集的 ID。无法确定作品时返回 null。

`getHeroImages(query, settings)` 和推荐查询共用查询字段 title、isTV 和可选的 year、tmdbID、doubanID。图片返回 HTTPS 原图 url、width、height，并可提供 voteAverage、voteCount、poster。Folio 优先横图，按图片评分、票数和像素数降序选取，零票视为未评分。横图也用于剧照画廊。

## 刮削源的可选能力

在签名 Manifest 的 capabilities 中逐项声明同名导出。API 2 仍要求提供 scrape。宿主绑定来源，ID 在来源和媒体类型内唯一。未命中返回空集合或 null，鉴权失败和限流分别抛出 key、limit 错误。只请求已授权域名。

- search(query, settings) 接收 keyword、page、limit 和可选 mediaCategory，返回 works、people 和可选 hasMore。每个作品包含 id、title 和 mediaCategory，人物包含 id 和 name。
- getWork(ref, options, settings) 按 id 和 mediaCategory 查询，summary 为 true 时只返回摘要。externalIDs 是命名空间到字符串 ID 的映射。
- getPerson(ref, settings) 按人物 id 查询，name 只用于展示。
- getArtwork(query, settings) 沿用 HeroImageQuery，返回带 kind、thumbnailURL 和可选 language 的图片，kind 为 backdrop、poster 或 logo。

```js
export function search({ keyword, page }) {
  const works = page === 1 && "示例电影".includes(keyword)
    ? [{ id: "42", title: "示例电影", mediaCategory: "movie" }]
    : [];
  return { works, people: [], hasMore: false };
}
```

## 影片详情的资源搜索

使用 `folio-plugin init my-source --type resource` 创建示例。V2 包使用 `feed` 和 `resourceSearch`，声明最低 Folio 版本 1.2.0 或更高。按实际返回类型选择 `resourceStream`、`resourceShare`、`resourceMagnet`。资源插件由详情页独立调度。类型定义见 packages/sdk/index.d.ts 中的 ResourcePlugin。

`searchResources(query, context)` 接收作品元数据与当前站点配置，自行选择检索词，返回 `{items, nextCursor?}`。每条结果需有稳定的 id、title 与 kind。share 使用 HTTPS url，可附 code 与 fileID。magnet 使用 uri。stream 提供 ref，选中后调用 listPlayback，再以选项 id 调用 resolvePlayback。请仅在能确认时填写 season 和 episode。资源搜索的网络桥接使用 folio.httpGet、folio.httpPost，响应包含 status 与 body。单次调用共用 8 秒预算。

订阅插件声明 resourceSites，导出 parseSubscription 与 probeSite。用户确认域名并勾选站点后，context.site 携带该站点。自托管服务声明 resourceEndpoint，读取 context.endpoint 和可选 token。磁力播放适配器同时声明 magnetResolver 和 resourceStream，实现 resolveMagnet 生成播放选项。仅在用户请求播放时解析。保持账户凭据由宿主处理。

## Folio 1.3.0 的异步接口与 Spider

用 `folio-plugin init my-spider --type spider` 创建资源插件。在生成的目录运行 `folio-plugin test`。模板中的示例地址仅用于测试选集和解析结果。CLI 打包时内联 `folio-pluginkit/spider`，使用该模块的插件需声明 `minimumAppVersion` 为 1.3.0 或更高。

`defineSpider({ search, detail, play })` 导出资源搜索、线路列表、播放解析三个钩子。每次调用使用新的全局环境。搜索返回 `list` 和可选的 `pagecount`，详情使用 `vod_play_from`、`vod_play_url` 和可选季号 `season`。多线路用 `$$$` 分隔，分集用 `#` 分隔，标题和播放标识用 `$` 分隔。播放时由 `play(line, value, context)` 返回 HTTPS 地址和可选请求头。

在线片库、刮削和资源钩子可返回普通值或 Promise。异步钩子和以下新 API 均要求 Folio 1.3.0。安装校验与离线归档转换只运行同步纯函数，网络调用应放在在线钩子内。

- `await folio.http.get(url, headers)`、`await folio.http.post(url, body, headers)` 和 `await fetch(url, options)` 支持 GET、POST 和字符串请求体。响应提供 `ok`、`status`、`text()` 和 `json()`。网络失败、拒绝访问和超限会拒绝 Promise。HTTP 错误状态由插件检查。
- 资源钩子共用原有站点权限和每次调用 8 次请求预算。异步响应最多 4 MiB。资源插件等待 Promise 最多 8 秒，其他在线插件最多 30 秒。调用结束时清理定时器和网络任务。
- `folio.html.xpath(html, expression)` 返回节点集的文本或属性值，最多 500 项。`import { select } from "folio-pluginkit/spider"` 可用 `select(html, "div.card a", "href")` 读取属性，支持标签、单个类名或 ID、后代选择器。
- 纯 JS 依赖装在插件自己的 `node_modules`，将使用的顶层包列入插件 `package.json` 的 `dependencies`。构建产物必须自包含。Node 内置模块和动态加载外部代码不属于此接口。
