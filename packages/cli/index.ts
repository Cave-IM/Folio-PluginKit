#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import { strict as assert } from "node:assert";
import {
  hash,
  verify,
  keys,
  b64,
  raw,
  publicKey,
  signingKey,
} from "../packager/index.ts";
import {
  prepare,
  generate,
  read,
  write,
  json,
  registry,
} from "../verifier/index.ts";
import { publish, changedPlugins, lifecycleChanged } from "./publish.ts";
const [cmd, arg, flag, kind] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, "../.."),
  out = path.resolve("dist");
const directory = process.cwd();
const selected = arg === "--all" ? undefined : arg;
switch (cmd) {
  case "init": {
    assert(
      /^[a-zA-Z0-9_-]{1,80}$/.test(arg) &&
        !fs.existsSync(arg) &&
        flag === "--type" &&
        ["feed", "scraper", "resource", "spider"].includes(kind),
    );
    fs.cpSync(path.join(root, "templates", kind), arg, { recursive: true });
    const file = path.join(arg, "manifest.json");
    write(file, json({ ...read(file), id: arg, name: arg }));
    break;
  }
  case "keygen": {
    const pair = crypto.generateKeyPairSync("ed25519");
    fs.writeFileSync(
      arg || "publisher.pem",
      pair.privateKey.export({ type: "pkcs8", format: "pem" }),
      { flag: "wx", mode: 0o600 },
    );
    console.log(b64(raw(pair.publicKey)));
    break;
  }
  case "verify":
  case "inspect": {
    const m = verify(
      fs.readFileSync(arg),
      process.env.FOLIO_PUBLIC_KEY || keys.signing,
      process.env.FOLIO_DECRYPT_KEY
        ? crypto.createPrivateKey(
            fs.readFileSync(process.env.FOLIO_DECRYPT_KEY),
          )
        : undefined,
    );
    console.log(cmd === "inspect" ? json(m) : "OK " + m.id + " " + m.version);
    break;
  }
  case "validate":
  case "test":
  case "build":
    prepare(directory, out, selected, cmd);
    break;
  case "registry": {
    assert(arg === "build");
    const dest = path.resolve("registry");
    const previous = fs.existsSync(dest + "/repo.json")
      ? registry(dest, process.env.FOLIO_PUBLIC_KEY || keys.signing)
      : undefined;
    const entries = fs
      .readdirSync(out)
      .filter((x) => x.endsWith(".public.json"))
      .map((x) => read(path.join(out, x)));
    assert(entries.length);
    for (const entry of entries) {
      const file = path.join(out, entry.id + "-" + entry.version + ".folio");
      const data = fs.readFileSync(file);
      const pub = verify(data, process.env.FOLIO_PUBLIC_KEY || keys.signing);
      const { sha256, size, sourceDigest, packageURL, ...fields } = entry;
      assert.deepEqual(fields, pub);
      assert.equal(sha256, hash(data));
      assert.equal(size, data.length);
      const url = new URL(packageURL);
      assert(
        url.protocol === "https:" &&
          url.origin === new URL(process.env.FOLIO_REPO_URL!).origin,
      );
    }
    generate(dest, entries, (previous?.revision ?? 0) + 1, previous);
    break;
  }
  case "check-release": {
    const releases = registry(path.resolve(arg, "registry"));
    const list = prepare(directory, out, undefined, "test");
    const changes = changedPlugins(list, releases);
    if (lifecycleChanged(releases)) changes.push("[lifecycle]");
    console.log("Changed plugins:", changes.join(", "));
    break;
  }
  case "publish":
    await publish(directory, out, selected);
    break;
  case "rotate": {
    publicKey(arg);
    const from = b64(raw(crypto.createPublicKey(signingKey())));
    console.log(
      json({
        from,
        to: arg,
        signature: b64(
          crypto.sign(null, Buffer.from("FolioRotate:" + arg), signingKey()),
        ),
      }),
    );
    break;
  }
  case "site": {
    assert(["build", "dev"].includes(arg));
    const result = spawnSync(
      process.execPath,
      [path.join(root, "node_modules/astro/bin/astro.mjs"), arg],
      { cwd: path.join(root, "website"), stdio: "inherit" },
    );
    process.exitCode = result.status ?? 1;
    break;
  }
  default:
    throw Error(
      "init | keygen | validate | test | build | verify | inspect | publish | registry build | site dev/build",
    );
}
