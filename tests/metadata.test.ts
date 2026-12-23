import { test } from "node:test";
import assert from "node:assert/strict";
import { smoke } from "../packages/packager/index.ts";

test("scraper optional capabilities must have matching hooks", () => {
  const code = "function scrape() {}";
  smoke({ kind: "scraper" }, code);
  for (const hook of ["search", "getWork", "getPerson", "getArtwork"]) {
    const manifest = { kind: "scraper", capabilities: [hook] };
    assert.throws(() => smoke(manifest, code));
    smoke(manifest, code + `function ${hook}() {}`);
  }
});
