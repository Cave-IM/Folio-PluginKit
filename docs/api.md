# 插件 API

在线片库导出 `getCategories` 与 `getFeedItems`，后者接收分类、页码、设置和筛选项，返回 `items` 和 `hasMore`。刮削源导出 `scrape`，接收查询、剧集标记、首选 ID 和配置，未命中返回 `null`。

- **二级页面自控搜索**：分类对象可声明 `supportsSearch: true`（及可选 `searchPlaceholder`），以在该分类二级页底部展示悬浮搜索栏；提交搜索词时，App 会通过 `getFeedItems(id, page, settings, filters)` 中的保留键 `filters.__query` 下发关键词与当前全部筛选参数，由插件自行决定过滤或检索策略。

通过 `folio.httpGet` 请求已声明的 HTTPS 主机。`Folio.resources.readText` 和 `readJSON` 接收 `assets/` 开头的完整包内路径。类型见 `packages/sdk/index.d.ts`。