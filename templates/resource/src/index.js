export function searchResources(query) {
  return {
    items: [
      {
        id: "sample",
        title: query.title,
        kind: "share",
        provider: "example",
        url: "https://example.org/share/sample",
      },
    ],
  };
}
