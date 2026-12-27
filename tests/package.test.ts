import { test } from "node:test";
import { strict as assert } from "node:assert";
import { generateKeyPairSync } from "node:crypto";
import {
  compile,
  metadata,
  pack,
  verify,
  b64,
  raw,
  smoke,
} from "../packages/packager/index.ts";
import { graph, mergeVersions } from "../packages/verifier/index.ts";
for (const kind of ["feed", "scraper"])
  test(kind, () => {
    const { m, files, code } = compile("examples/example-" + kind);
    smoke(m, code);
    const signer = generateKeyPairSync("ed25519"),
      receiver = generateKeyPairSync("x25519");
    const build = () =>
      pack(files, m, signer.privateKey, b64(raw(receiver.publicKey)));
    const pkg = build(),
      key = b64(raw(signer.publicKey));
    assert(!pkg.equals(build()));
    assert(!pkg.includes(Buffer.from(code)));
    assert.equal(verify(pkg, key, receiver.privateKey).id, m.id);
    assert.throws(() =>
      verify(pkg, key, generateKeyPairSync("x25519").privateKey),
    );
    assert.throws(() => verify(pkg));
    for (const i of [0, 20, pkg.length - 80, pkg.length - 1]) {
      const copy = Buffer.from(pkg);
      copy[i] ^= 1;
      assert.throws(() => verify(copy, key));
    }
    files.set(
      "manifest.json",
      Buffer.from(JSON.stringify({ ...m, id: "wrong" })),
    );
    assert.throws(() => verify(build(), key, receiver.privateKey));
    files.set("../escape", Buffer.alloc(1));
    assert.throws(build);
  });
test("cycle and missing dependency", () => {
  const a = { id: "a", dependencies: ["b"] };
  assert.throws(() => graph([a]));
  assert.throws(() => graph([a, { id: "b", dependencies: ["a"] }]));
});

test("incremental and full registry builds preserve immutable versions", () => {
  const release = (version: string) => ({
    id: "demo",
    version,
    sha256: version,
  });
  const first = mergeVersions(
    null,
    [release("1.0.0"), { ...release("1.0.0"), id: "other" }],
    "key",
  );
  const second = mergeVersions(
    first,
    [release("1.2.0"), release("1.1.0"), release("1.0.0")],
    "key",
  );
  assert.equal(second.plugins.length, 2);
  assert.equal(second.plugins[0].version, "1.2.0");
  assert.deepEqual(
    second.history.map((x) => x.version),
    ["1.1.0", "1.0.0"],
  );
  assert.deepEqual(mergeVersions(second, [release("1.1.0")], "key"), second);
  assert.throws(() =>
    mergeVersions(second, [{ ...release("1.1.0"), sha256: "changed" }], "key"),
  );
  assert.throws(() => mergeVersions(second, [release("1.0.1")], "key"));
});
test("signed runtime bounds", () => {
  const { m, files } = compile("examples/example-feed");
  const signer = generateKeyPairSync("ed25519"),
    receiver = generateKeyPairSync("x25519");
  const next = {
    ...m,
    minimumPluginAPI: 3,
    maximumPluginAPI: 4,
    minimumAppVersion: "26.1.0",
  };
  assert.throws(() => metadata({ ...next, maximumPluginAPI: 2 }));
  assert.throws(() => metadata({ ...next, minimumAppVersion: "bad" }));
  const build = () =>
    pack(files, next, signer.privateKey, b64(raw(receiver.publicKey)));
  const read = () =>
    verify(build(), b64(raw(signer.publicKey)), receiver.privateKey);
  assert.throws(read);
  files.set("manifest.json", Buffer.from(JSON.stringify(next)));
  assert.equal(read().maximumPluginAPI, 4);
  assert.equal(read().minimumAppVersion, "26.1.0");
});

test("resource template requires a supported app and resource hooks", () => {
  const { m, code } = compile("templates/resource");
  smoke(m, code);
  assert.throws(() => metadata({ ...m, minimumAppVersion: "1.1.0" }));
  assert.throws(() => metadata({ ...m, capabilities: ["resourceSearch"] }));
  assert.throws(() => smoke(m, "function getCategories() {}"));
  assert.throws(() =>
    smoke({ ...m, capabilities: [...m.capabilities, "resourceStream"] }, code),
  );
});
