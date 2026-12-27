import { test } from "node:test";
import { strict as assert } from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { compile, smoke } from "../packages/packager/index.ts";
import { defineSpider } from "../packages/sdk/spider.js";

test("Spider template bundles into a self-contained plugin", async () => {
  const { m, code } = compile("templates/spider");
  smoke(m, code);
  const context = vm.createContext({});
  vm.runInContext(code, context);
  const page = await context.searchResources({ title: "Sample" });
  const lines = await context.listPlayback(page.items[0].ref);
  assert.equal(lines[1].episode, 2);
  assert.equal(
    (await context.resolvePlayback(lines[1].id)).url,
    "https://example.org/2.mp4",
  );
});

test("Spider keeps page, line and episode identities across hooks", async () => {
  const hooks = defineSpider({
    search: async (_, page) => ({
      list: [{ vod_id: page, vod_name: "Sample" }],
      pagecount: 3,
    }),
    detail: () => ({
      vod_play_from: "first$$$second",
      vod_play_url: "E1$a$$$第2集$b",
    }),
    play: async (line, value) => ({
      url: "https://example.org/" + line + "/" + value,
    }),
  });
  const query = { title: "demo", aliases: [], externalIDs: {} };
  const page = await hooks.searchResources(query, { cursor: "2" });
  assert.equal(page.nextCursor, "3");
  assert.equal(page.items[0].id, "2");
  const lines = await hooks.listPlayback("2", {});
  assert.equal(lines[1].episode, 2);
  assert.equal(
    (await hooks.resolvePlayback(lines[1].id, {})).url,
    "https://example.org/second/b",
  );
});

test("SDK version gate and npm boundaries", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "folio-spider-"));
  try {
    fs.cpSync("templates/spider", root, { recursive: true });
    const file = path.join(root, "manifest.json");
    const m = JSON.parse(fs.readFileSync(file, "utf8"));
    fs.writeFileSync(
      file,
      JSON.stringify({ ...m, minimumAppVersion: "1.2.0" }),
    );
    assert.throws(() => compile(root), /1.3.0/);
    fs.writeFileSync(file, JSON.stringify(m));
    const module = path.join(root, "node_modules", "sample");
    fs.mkdirSync(module, { recursive: true });
    fs.writeFileSync(path.join(module, "index.js"), "export const value = 12;");
    fs.writeFileSync(
      path.join(root, "src", "index.js"),
      "export {value} from 'sample';",
    );
    assert.throws(() => compile(root), /undeclared/);
    fs.writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({ dependencies: { sample: "1.0.0" } }),
    );
    assert.match(compile(root).code, /value/);
    fs.writeFileSync(path.join(root, "src", "index.js"), "import 'node:fs';");
    assert.throws(() => compile(root));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
