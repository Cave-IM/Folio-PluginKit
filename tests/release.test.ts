import { test } from "node:test";
import assert from "node:assert/strict";
import { changedPlugins } from "../packages/cli/publish.ts";

test("a retry skips the published hashes and rejects edits without a bump", () => {
  const last = {
    plugins: [
      { id: "a", version: "1.0.0", sourceDigest: "old" },
      { id: "b", version: "1.0.0", sourceDigest: "same" },
    ],
  };
  const list = [
    { m: { id: "a", version: "1.0.1" }, fingerprint: "updated" },
    { m: { id: "b", version: "1.0.0" }, fingerprint: "same" },
  ];
  assert.deepEqual(changedPlugins(list, last), ["a"]);
  last.plugins[0] = { id: "a", version: "1.0.1", sourceDigest: "updated" };
  assert.deepEqual(changedPlugins(list, last), []);
  list[1].fingerprint = "changed shared module";
  assert.throws(() => changedPlugins(list, last), /bump version/);
  list[1].m.version = "0.9.0";
  assert.throws(() => changedPlugins(list, last), /rollback/);
});
