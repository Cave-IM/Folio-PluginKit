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
  registry,
} from "../verifier/index.ts";

const api = "https://code.cave.im/api/v1/repos/cave/Folio-PluginKit/releases";
function auth() {
  if (process.env.FOLIO_RELEASE_TOKEN)
    return "token " + process.env.FOLIO_RELEASE_TOKEN;
  const result = execFileSync("git", ["credential", "fill"], {
    input: "protocol=https\nhost=code.cave.im\n\n",
    encoding: "utf8",
  });
  const value = (key: string) =>
    result
      .split("\n")
      .find((x) => x.startsWith(key + "="))
      ?.slice(key.length + 1);
  assert(value("username") && value("password"));
  return (
    "Basic " +
    Buffer.from(value("username") + ":" + value("password")).toString("base64")
  );
}
async function request(route: string, body?: any): Promise<any> {
  if (route.startsWith("/tags/")) {
    for (let page = 1; ; page++) {
      const releases: any[] = await request("?limit=50&page=" + page);
      const match = releases.find((x) => x.tag_name === route.slice(6));
      if (match || !releases.length) return match ?? null;
    }
  }
  const form = body instanceof FormData;
  const res = await fetch(api + route, {
    redirect: "error",
    headers: {
      Authorization: auth(),
      ...(form ? {} : { "Content-Type": "application/json" }),
    },
    method: body ? "POST" : "GET",
    body: form ? body : JSON.stringify(body),
  });
  if (!body && res.status === 404) return null;
  if (!res.ok) throw Error("Release API " + res.status + " " + route);
  return res.json() as Promise<any>;
}
async function download(url: string) {
  assert(url.startsWith(remote + "/"));
  const res = await fetch(url, { redirect: "manual" });
  if (res.status !== 200) throw Error("anonymous download HTTP " + res.status);
  return Buffer.from(await res.arrayBuffer());
}
async function release(out: string, item: any, repo: string) {
  const stem = item.id + "-" + item.version,
    tag = "plugin/" + item.id + "/v" + item.version;
  const info =
    (await request("/tags/" + tag)) ??
    (await request("", {
      tag_name: tag,
      target_commitish: "main",
      name: item.name + " " + item.version,
      body: item.summary,
      draft: false,
    }));
  assert.equal(info.tag_name, tag);
  for (const suffix of [".folio", ".public.json", ".sha256"]) {
    const name = stem + suffix,
      data = fs.readFileSync(path.join(out, name));
    let asset = info.assets.find((x: any) => x.name === name);
    if (!asset) {
      const form = new FormData();
      form.append("attachment", new Blob([new Uint8Array(data)]), name);
      asset = await request(
        "/" + info.id + "/assets?name=" + encodeURIComponent(name),
        form,
      );
    }
    const current = await request("/" + info.id);
    const url = current.assets.find(
      (x: any) => x.name === name,
    ).browser_download_url;
    let actual: Buffer;
    try {
      actual = await download(url);
    } catch (error) {
      if (suffix !== ".folio") throw error;
      const response = await fetch(
        api + "/" + info.id + "/assets/" + asset.id,
        {
          headers: {
            Authorization: auth(),
            Accept: "application/octet-stream",
          },
          redirect: "error",
        },
      );
      assert(response.ok);
      actual = Buffer.from(await response.arrayBuffer());
      write(path.join(repo, "mirror", name), data);
      item.packageURL = remote + "/raw/branch/main/registry/mirror/" + name;
    }
    if (!actual.equals(data)) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      actual = await download(url);
    }
    assert(actual.equals(data), "immutable asset differs: " + name);
    if (suffix === ".folio" && !item.packageURL.includes("/mirror/"))
      item.packageURL = url;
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
  const entries: any[] = last?.plugins ?? [],
    history: any[] = last?.history ?? [];
  const list = prepare(root, out, undefined, "test");
  const changed = [];
  for (const { m, fingerprint } of list) {
    const old = entries.find((x) => x.id === m.id);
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
  if (!changed.length && !process.env.FOLIO_POLICY) return;
  for (const id of changed) {
    const m = list.find((x) => x.m.id === id)!.m,
      stem = id + "-" + m.version;
    const existing = await request("/tags/plugin/" + id + "/v" + m.version);
    const asset = existing?.assets.find((a: any) => a.name === stem + ".folio");
    if (asset && !fs.existsSync(path.join(out, stem + ".folio"))) {
      const data = await download(asset.browser_download_url);
      const pub = verify(data);
      const digest = list.find((x) => x.m.id === id)!.fingerprint;
      const info = existing.assets.find(
        (a: any) => a.name === stem + ".public.json",
      );
      assert(
        info,
        "restore original build directory for interrupted metadata upload",
      );
      const bytes = await download(info.browser_download_url);
      const metadata = JSON.parse(bytes.toString());
      assert(
        metadata.sourceDigest === digest &&
          metadata.sha256 === hash(data) &&
          pub.id === id,
      );
      write(path.join(out, stem + ".public.json"), bytes);
      write(path.join(out, stem + ".folio"), data);
    }
    prepare(root, out, id);
    const entry = read(path.join(out, stem + ".public.json"));
    const data = fs.readFileSync(path.join(out, stem + ".folio"));
    assert.equal(entry.sha256, hash(data));
    verify(data);
    await release(out, entry, repo);
    const assets = path.join(out, "assets", stem);
    if (fs.existsSync(assets))
      fs.cpSync(assets, path.join(repo, "assets", stem), { recursive: true });
    const idx = entries.findIndex((x) => x.id === id);
    if (idx < 0) entries.push(entry);
    else {
      history.unshift(entries[idx]);
      entries[idx] = entry;
    }
  }
  generate(repo, entries, (last?.revision ?? 0) + 1, history, last);
  git("add", "--force", "registry");
  git("commit", "-m", "Release signed registry " + ((last?.revision ?? 0) + 1));
  git("push", "origin", "HEAD:main");
}
