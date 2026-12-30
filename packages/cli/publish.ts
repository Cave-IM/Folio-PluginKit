import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { strict as assert } from "node:assert";
import { hash, verify, keys, signingKey, raw, b64 } from "../packager/index.ts";
import {
  read,
  write,
  prepare,
  generate,
  remote,
  packageAddress,
  registry,
  lifecyclePolicy,
} from "../verifier/index.ts";

const api = "https://api.github.com/repos/Cave-IM/Folio-PluginKit/releases";

async function request(
  route: string,
  body?: object,
  asset?: Buffer,
): Promise<any> {
  const token = process.env.FOLIO_RELEASE_TOKEN;
  assert(token, "FOLIO_RELEASE_TOKEN is required for GitHub Releases");
  const url = asset ? api.replace("api.github.com", "uploads.github.com") : api;
  const response = await fetch(url + route, {
    method: body || asset ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/vnd.github+json",
      "Content-Type": asset ? "application/octet-stream" : "application/json",
    },
    redirect: "error",
    body: asset ? new Uint8Array(asset) : JSON.stringify(body),
  });
  if (!body && !asset && response.status === 404) return null;
  if (!response.ok)
    throw Error("GitHub Release API " + response.status + " " + route);
  return response.json();
}

async function download(url: string) {
  assert(url.startsWith(remote + "/releases/download/"));
  for (const delay of [0, 1500, 4000, 8000]) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    const res = await fetch(url);
    if (res.ok && res.url.startsWith("https://"))
      return Buffer.from(await res.arrayBuffer());
  }
  throw Error("Anonymous release download failed: " + url);
}

async function release(out: string, item: any) {
  const stem = item.id + "-" + item.version;
  const tag = "plugin/" + item.id + "/v" + item.version;
  const info =
    (await request("/tags/" + encodeURIComponent(tag))) ??
    (await request("", {
      tag_name: tag,
      target_commitish: "main",
      name: item.name + " " + item.version,
      body: item.summary + "\n\nSource SHA-256: " + item.sourceDigest,
      draft: false,
    }));
  assert.equal(info.tag_name, tag);
  item.publishedAt = info.published_at || info.created_at;
  for (const suffix of [".folio", ".public.json", ".sha256"]) {
    const name = stem + suffix;
    const data = fs.readFileSync(path.join(out, name));
    const asset =
      info.assets.find((x: any) => x.name === name) ??
      (await request(
        "/" + info.id + "/assets?name=" + encodeURIComponent(name),
        undefined,
        data,
      ));
    const actual = await download(asset.browser_download_url);
    assert(actual.equals(data), "immutable asset differs: " + name);
  }
}

export async function publish(root: string, out: string, selected?: string) {
  assert.equal(b64(raw(crypto.createPublicKey(signingKey()))), keys.signing);
  const kit = path.resolve(
    process.env.FOLIO_KIT_CHECKOUT || path.join(root, "../Folio-PluginKit"),
  );
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: kit, encoding: "utf8" }).trim();
  assert.equal(git("branch", "--show-current"), "main");
  assert.equal(
    git("status", "--porcelain"),
    "",
    "use a clean publication checkout",
  );
  git("pull", "--ff-only", "origin", "main");
  assert.equal(
    git("rev-parse", "HEAD"),
    git("rev-parse", "origin/main"),
    "use a fresh public checkout",
  );
  const repo = path.join(kit, "registry");
  const last = fs.existsSync(repo + "/repo.json") ? registry(repo) : null;
  const entries: any[] = [];
  const list = prepare(root, out, undefined, "test");
  const changed = changedPlugins(list, last, selected);
  if (!changed.length && !process.env.FOLIO_POLICY && !lifecycleChanged(last)) return;
  for (const id of changed) {
    const m = list.find((x) => x.m.id === id)!.m,
      stem = id + "-" + m.version;
    const existing = await request(
      "/tags/" + encodeURIComponent("plugin/" + id + "/v" + m.version),
    );
    const asset = existing?.assets.find((a: any) => a.name === stem + ".folio");
    if (asset && !fs.existsSync(path.join(out, stem + ".folio"))) {
      const data = await download(asset.browser_download_url);
      const pub = verify(data);
      const digest = list.find((x) => x.m.id === id)!.fingerprint;
      assert.equal(pub.id, id);
      assert.equal(pub.version, m.version);
      assert(
        existing.body?.endsWith("Source SHA-256: " + digest),
        "interrupted build has different source",
      );
      const restored = {
        ...pub,
        sourceDigest: digest,
        sha256: hash(data),
        size: data.length,
        packageURL: packageAddress(id, m.version),
      };
      write(
        path.join(out, stem + ".public.json"),
        JSON.stringify(restored, null, 2) + "\n",
      );
      write(path.join(out, stem + ".folio"), data);
    }
    prepare(root, out, id);
    const entry = read(path.join(out, stem + ".public.json"));
    const data = fs.readFileSync(path.join(out, stem + ".folio"));
    assert.equal(entry.sha256, hash(data));
    verify(data);
    await release(out, entry);
    const assets = path.join(out, "assets", stem);
    if (fs.existsSync(assets))
      fs.cpSync(assets, path.join(repo, "assets", stem), { recursive: true });
    entries.push(entry);
  }
  generate(repo, entries, (last?.revision ?? 0) + 1, last);
  git("add", "--force", "registry");
  git("commit", "-m", "Release signed registry " + ((last?.revision ?? 0) + 1));
  git("push", "origin", "HEAD:main");
}

export function lifecycleChanged(previous: any) {
  return JSON.stringify(lifecyclePolicy(previous)) !== JSON.stringify(previous?.lifecycle ?? {});
}

export function changedPlugins(
  list: Array<{ m: { id: string; version: string }; fingerprint: string }>,
  last: any,
  selected?: string,
) {
  const changed = [];
  for (const { m, fingerprint } of list) {
    const old = last?.plugins.find((x: any) => x.id === m.id);
    if (old?.version === m.version) {
      assert.equal(old.sourceDigest, fingerprint, "bump version: " + m.id);
      continue;
    }
    if (selected && selected !== m.id) continue;
    assert(
      !old || m.version.localeCompare(old.version, "en", { numeric: true }) > 0,
      "version rollback",
    );
    changed.push(m.id);
  }
  return changed;
}
