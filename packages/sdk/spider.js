// Each hook can run in a new realm. Route IDs carry the selected line and episode.
export function defineSpider(spider) {
  return {
    async searchResources(query, context = {}) {
      const page = Number(context.cursor || 1);
      if (!Number.isSafeInteger(page) || page < 1) throw Error("Invalid page");
      const response = await spider.search(query, page, context);
      const items = response.list.slice(0, 100).flatMap((row) => {
        if (row.vod_id == null || !row.vod_name) return [];
        const id = String(row.vod_id);
        return [
          {
            id,
            ref: id,
            kind: "stream",
            title: row.vod_name,
            quality: row.vod_remarks || "",
          },
        ];
      });
      return {
        items,
        nextCursor: page < response.pagecount ? String(page + 1) : undefined,
      };
    },
    async listPlayback(ref, context) {
      const detail = await spider.detail(ref, context);
      const names = (detail.vod_play_from || "").split("$$$");
      const options = [];
      for (const [index, line] of detail.vod_play_url.split("$$$").entries()) {
        const name = names[index] || "线路 " + (index + 1);
        for (const entry of line.split("#")) {
          const separator = entry.indexOf("$");
          const title = separator < 0 ? "播放" : entry.slice(0, separator);
          const value = entry.slice(separator + 1).trim();
          if (!value) continue;
          const episode = title.match(/^(?:第|E)?(\d+)(?:集|话)?$/i);
          options.push({
            id: JSON.stringify([index, name, value]),
            title,
            line: name,
            episode: episode ? Number(episode[1]) : undefined,
            season: detail.season,
          });
          if (options.length === 500) return options;
        }
      }
      return options;
    },
    async resolvePlayback(id, context) {
      const [, line, value] = JSON.parse(id);
      const result = await spider.play(line, value, context);
      if (!/^https:\/\//i.test(result.url))
        throw Error("Expected HTTPS playback URL");
      return result;
    },
  };
}

// Small CSS subset for HTML catalogs. Use XPath directly for complex selectors.
export function select(html, selector, attribute) {
  const steps = selector
    .trim()
    .split(/\s+/)
    .map((part) => {
      const match = /^([a-z][\w-]*|\*)?([.#])?([\w-]+)?$/i.exec(part);
      if (!match || !!match[2] !== !!match[3] || !part)
        throw Error("Unsupported selector");
      const [, tag = "*", op, value] = match;
      if (op === "#") return tag + "[@id='" + value + "']";
      if (op === ".")
        return (
          tag +
          "[contains(concat(' ',normalize-space(@class),' '),' " +
          value +
          " ')]"
        );
      return tag;
    });
  if (attribute && !/^[a-z][\w-]*$/i.test(attribute))
    throw Error("Invalid attribute");
  return folio.html.xpath(
    html,
    "//" + steps.join("//") + (attribute ? "/@" + attribute : ""),
  );
}
