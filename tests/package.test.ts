import { test } from "node:test";
import { strict as assert } from "node:assert";
import { generateKeyPairSync } from "node:crypto";
import {
  compile,
  pack,
  verify,
  b64,
  raw,
  smoke,
} from "../packages/packager/index.ts";
import { graph } from "../packages/verifier/index.ts";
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
