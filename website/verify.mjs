import fs from "node:fs";
import assert from "node:assert/strict";
import { registry, official } from "../packages/verifier/index.ts";
import { hash, verify } from "../packages/packager/index.ts";
const repo = registry("registry");
assert.equal(repo.repository, official);
async function download(url) {
  const r = await fetch(url, {
    redirect: "error",
    headers: {
      "User-Agent": "Folio-PluginKit/1.0 (+https://github.com/Cave-IM/Folio-PluginKit)",
    },
  });
  if (r.status !== 200) {
    const ray = r.headers.get("cf-ray");
    const mitigation = r.headers.get("cf-mitigated");
    throw new Error(`${url} HTTP ${r.status} cf-ray=${ray} cf-mitigated=${mitigation}`);
  }
  return Buffer.from(await r.arrayBuffer());
}
for (const name of ["repo.json", "repo.sig"]) {
  const expected = fs.readFileSync("registry/" + name);
  for (const delay of [0, 5000, 10000, 20000]) {
    await new Promise((resolve) => setTimeout(resolve, delay));
    const actual = await download(new URL(name, official));
    if (expected.equals(actual)) break;
    assert(delay !== 20000, "stale index " + name);
  }
}
for (const entry of [...repo.plugins, ...repo.history]) {
  if (
    repo.revoked.includes(entry.sha256) ||
    repo.revoked.includes(entry.signingKeyId ?? repo.keyId)
  )
    continue;
  const data = await download(entry.packageURL);
  assert.equal(hash(data), entry.sha256);
  assert.equal(verify(data).id, entry.id);
}
