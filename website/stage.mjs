import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { registry, official, remote } from "../packages/verifier/index.ts";
import { hash, verify } from "../packages/packager/index.ts";

const repo = registry("registry");
assert.equal(repo.repository, official);
const output = "website/.worker/plugins";
const files = fs.readdirSync("website/dist", {
  recursive: true,
  withFileTypes: true,
});
assert(
  files.every(
    (f) =>
      f.isDirectory() ||
      (f.isFile() && /\.(html|js|css|png|webp|jpg|woff2)$/.test(f.name)),
  ),
);
fs.rmSync(output, { recursive: true, force: true });
fs.cpSync("website/dist", output, { recursive: true });
fs.mkdirSync(output + "/registry", { recursive: true });
for (const name of ["repo.json", "repo.sig"]) {
  fs.copyFileSync("registry/" + name, output + "/registry/" + name);
}
for (const entry of [...repo.plugins, ...repo.history]) {
  const { id, version, sha256, packageURL } = entry;
  if (
    repo.revoked.includes(sha256) ||
    repo.revoked.includes(entry.signingKeyId ?? repo.keyId)
  )
    continue;
  assert(/^[\w-]+$/.test(id) && /^\d+\.\d+\.\d+$/.test(version));
  assert.equal(
    packageURL,
    "https://cave.im/plugins/packages/" + id + "/" + version + ".folio",
  );
  for (const asset of [entry.icon, ...(entry.screenshots ?? [])].filter(
    Boolean,
  )) {
    assert(/^(assets|screenshots)\/[\w.-]+\.(png|webp|jpg)$/.test(asset));
    const relative = "registry/assets/" + id + "-" + version + "/" + asset;
    fs.mkdirSync(path.dirname(output + "/" + relative), { recursive: true });
    fs.copyFileSync(relative, output + "/" + relative);
  }
  const name = id + "-" + version + ".folio";
  const tag = encodeURIComponent("plugin/" + id + "/v" + version);
  const data = process.env.FOLIO_ASSETS
    ? fs.readFileSync(path.join(process.env.FOLIO_ASSETS, name))
    : await fetch(remote + "/releases/download/" + tag + "/" + name).then(
        async (res) => {
          assert(res.ok, name + " HTTP " + res.status);
          return Buffer.from(await res.arrayBuffer());
        },
      );
  assert.equal(hash(data), sha256);
  const manifest = verify(data);
  assert.equal(manifest.id, id);
  assert.equal(manifest.version, version);
  fs.mkdirSync(output + "/packages/" + id, { recursive: true });
  fs.writeFileSync(output + "/packages/" + id + "/" + version + ".folio", data);
}
fs.writeFileSync(
  "website/.worker/_headers",
  `/plugins/registry/*
  Cache-Control: public, max-age=30, must-revalidate
/plugins/packages/*
  Cache-Control: public, max-age=31536000, immutable
  Content-Type: application/octet-stream
  X-Content-Type-Options: nosniff
`,
);
