import { defineSpider } from "folio-pluginkit/spider";

export const { searchResources, listPlayback, resolvePlayback } = defineSpider({
  async search(query) {
    return { list: [{ vod_id: "sample", vod_name: query.title }] };
  },
  async detail() {
    return {
      vod_play_from: "示例",
      vod_play_url: "第1集$https://example.org/1.mp4#第2集$https://example.org/2.mp4",
      season: 1,
    };
  },
  async play(line, value) {
    return { url: value };
  },
});
