import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { strict as assert } from "node:assert";
import {
  hash,
  verify,
  publicKey,
  b64,
  raw,
  keys,
  signingKey,
  pack,
  compile,
  smoke,
} from "../packager/index.ts";
export const remote = "https://github.com/Cave-IM/Folio-PluginKit";
export const official = "https://cave.im/plugins/registry/repo.json";
export function packageAddress(id: string, version: string) {
  return "https://cave.im/plugins/packages/" + id + "/" + version + ".folio";
}
export const read = (file: string) => JSON.parse(fs.readFileSync(file, "utf8"));
export function write(file: string, body: string | Buffer) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + ".new", body);
  fs.renameSync(file + ".new", file);
}
export const json = (x: any) => JSON.stringify(x, null, 2) + "\n";
export function graph(items: any[]) {
  const index = new Map(items.map((x) => [x.id, x]));
  assert.equal(index.size, items.length);
  const done = new Set(),
    active = new Set();
  function visit(id: string) {
    if (done.has(id)) return;
    assert(index.has(id) && !active.has(id), "dependency: " + id);
    active.add(id);
    index.get(id).dependencies.forEach(visit);
    active.delete(id);
    done.add(id);
  }
  items.forEach((x) => visit(x.id));
}
export function registry(dir: string, expected = keys.signing) {
  const data = fs.readFileSync(path.join(dir, "repo.json"));
  const signature = fs.readFileSync(path.join(dir, "repo.sig"));
  assert(
    crypto.verify(null, data, publicKey(expected), signature),
    "invalid signed registry",
  );
  const repo = JSON.parse(data.toString());
  assert(
    repo.schemaVersion === 2 &&
      repo.signingPublicKey === expected &&
      repo.keyId === hash(Buffer.from(expected, "base64")),
  );
  graph(repo.plugins);
  validateLifecycle(repo.lifecycle ?? {}, repo.plugins, repo.history, repo.revoked);
  return repo;
}
export function prepare(
  root: string,
  out: string,
  selected?: string,
  mode = "build",
) {
  const parent = fs.existsSync(path.join(root, "manifest.json"))
    ? [root]
    : fs
        .readdirSync(path.join(root, "plugins"))
        .map((name) => path.join(root, "plugins", name));
  const list = parent.map(compile);
  if (parent[0] !== root) graph(list.map((x) => x.m));
  assert(!selected || list.some((x) => x.m.id === selected), "unknown plugin");
  for (const { m, files, art, code, fingerprint } of list) {
    if (selected && selected !== m.id) continue;
    if (mode === "validate") continue;
    smoke(m, code);
    if (mode === "test") continue;
    const signer = signingKey(),
      key = b64(raw(crypto.createPublicKey(signer)));
    const stem = m.id + "-" + m.version;
    const file = path.join(out, stem + ".folio");
    const info = path.join(out, stem + ".public.json");
    const data = fs.existsSync(file)
      ? fs.readFileSync(file)
      : pack(files, m, signer);
    const pub = verify(
      data,
      key,
      process.env.FOLIO_DECRYPT_KEY
        ? crypto.createPrivateKey(
            fs.readFileSync(process.env.FOLIO_DECRYPT_KEY),
          )
        : undefined,
    );
    const release = {
      ...pub,
      sourceDigest: fingerprint,
      sha256: hash(data),
      size: data.length,
      packageURL: process.env.FOLIO_PACKAGE_BASE
        ? new URL(stem + ".folio", process.env.FOLIO_PACKAGE_BASE).href
        : packageAddress(m.id, m.version),
    };
    if (fs.existsSync(file))
      assert.equal(
        fs.readFileSync(info, "utf8"),
        json(release),
        "bump version: " + m.id,
      );
    write(info, json(release));
    write(file, data);
    write(
      file.slice(0, -6) + ".sha256",
      release.sha256 + "  " + stem + ".folio\n",
    );
    for (const [name, bytes] of art)
      write(path.join(out, "assets", stem, name), bytes);
    console.log(m.id, m.version);
  }
  return list;
}
export function mergeVersions(previous: any, additions: any[], keyId: string) {
  const compare = (a: any, b: any) =>
    a.version.localeCompare(b.version, "en", { numeric: true });
  const heads = new Map<string, any>();
  const releases = new Map<string, any>();
  for (const item of [
    ...(previous?.plugins ?? []),
    ...(previous?.history ?? []),
  ]) {
    const identity = item.id + "@" + item.version;
    assert(!releases.has(identity), "duplicate release " + identity);
    releases.set(identity, item);
    if (!heads.has(item.id)) heads.set(item.id, item);
  }
  const history = [...(previous?.history ?? [])];
  for (const item of [...additions].sort(compare)) {
    const identity = item.id + "@" + item.version;
    const existing = releases.get(identity);
    if (existing) {
      assert.equal(
        existing.sha256,
        item.sha256,
        "immutable release " + identity,
      );
      continue;
    }
    const old = heads.get(item.id);
    if (old) {
      assert.equal(old.kind, item.kind);
      assert(compare(item, old) > 0, "version rollback " + identity);
      history.unshift(old);
    }
    const release = {
      ...item,
      publishedAt: item.publishedAt || new Date().toISOString(),
      signingKeyId: keyId,
    };
    heads.set(item.id, release);
    releases.set(identity, release);
  }
  return { plugins: [...heads.values()], history };
}

export function validateLifecycle(
  lifecycle: Record<string, { status: string; replacement?: string }>,
  plugins: any[],
  history: any[],
  revoked: string[],
) {
  const ids = new Set(plugins.map((item) => item.id));
  assert(lifecycle && typeof lifecycle === "object" && !Array.isArray(lifecycle));
  for (const plugin of plugins) {
    if (["active", "deprecated"].includes(lifecycle[plugin.id]?.status ?? "active")) {
      for (const dependency of plugin.dependencies ?? []) {
        assert(["active", "deprecated"].includes(lifecycle[dependency]?.status ?? "active"),
          "hidden dependency: " + dependency);
      }
    }
  }
  for (const [id, rule] of Object.entries(lifecycle)) {
    assert(ids.has(id), "unknown plugin: " + id);
    assert(["active", "deprecated", "replaced", "builtin", "unlisted", "revoked"].includes(rule.status));
    if (rule.status === "replaced") {
      const target = rule.replacement;
      assert(target && ids.has(target) && target !== id && (lifecycle[target]?.status ?? "active") === "active",
        "invalid replacement: " + id);
    } else {
      assert(rule.replacement === undefined);
    }
    if (rule.status === "revoked") {
      assert([...plugins, ...history].filter((item) => item.id === id)
        .every((item) => revoked.includes(item.sha256) || revoked.includes(item.signingKeyId)),
        "revoked plugin requires signed revocations: " + id);
    }
  }
}

export function lifecyclePolicy(previous: any) {
  const file = process.env.FOLIO_LIFECYCLE;
  return file ? read(file) : previous?.lifecycle ?? {};
}

export function generate(
  dir: string,
  entries: any[],
  revision: number,
  previous?: any,
) {
  const signer = signingKey(),
    signingPublicKey = b64(raw(crypto.createPublicKey(signer)));
  const keyId = hash(Buffer.from(signingPublicKey, "base64"));
  const url = process.env.FOLIO_REPO_URL || official;
  assert(
    url !== official || keys.signing === signingPublicKey,
    "official signer required",
  );
  const { plugins, history } = mergeVersions(previous, entries, keyId);
  graph(plugins);
  const policy = process.env.FOLIO_POLICY
    ? read(process.env.FOLIO_POLICY)
    : (previous ?? {});
  const lifecycle = lifecyclePolicy(previous);
  const revoked = [...new Set<string>([...(previous?.revoked ?? []), ...(policy.revoked ?? [])])];
  validateLifecycle(lifecycle, plugins, history, revoked);
  const data = Buffer.from(
    json({
      schemaVersion: 2,
      name: process.env.FOLIO_NAME || "Folio 官方插件仓库",
      repository: url,
      revision,
      signingPublicKey,
      keyId,
      publisher: signingPublicKey === keys.signing ? "folio-official" : keyId,
      revoked,
      lifecycle,
      rotations: policy.rotations ?? previous?.rotations ?? [],
      plugins,
      history,
    }),
  );
  write(path.join(dir, "repo.sig"), crypto.sign(null, data, signer));
  write(path.join(dir, "repo.json"), data);
  write(path.join(dir, "publishers.json"), json([{ keyId, signingPublicKey }]));
  registry(dir, signingPublicKey);
}
