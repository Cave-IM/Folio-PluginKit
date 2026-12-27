import * as c from "node:crypto";
import { crc32 } from "node:zlib";
import { strict as assert } from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import { Ajv } from "ajv";
import vm from "node:vm";
import { isDeepStrictEqual } from "node:util";

export const keys = JSON.parse(
  fs.readFileSync(new URL("../../keys.json", import.meta.url), "utf8"),
);
export const hash = (input: Uint8Array | string) =>
  c.createHash("sha256").update(input).digest("hex");
export const b64 = (data: Buffer) => data.toString("base64");
const bytes = (s: string) => Buffer.from(s, "base64");
export const raw = (key: c.KeyObject) =>
  key.export({ format: "der", type: "spki" }).subarray(-32);
export function publicKey(base64: string, alg = "ed25519") {
  const prefix =
    alg === "ed25519" ? "302a300506032b6570032100" : "302a300506032b656e032100";
  assert.equal(bytes(base64).length, 32);
  return c.createPublicKey({
    key: Buffer.concat([Buffer.from(prefix, "hex"), bytes(base64)]),
    type: "spki",
    format: "der",
  });
}
export function signingKey() {
  const key = c.createPrivateKey(
    process.env.FOLIO_SIGNING_PEM ||
      fs.readFileSync(process.env.FOLIO_SIGNING_KEY!),
  );
  assert.equal(key.asymmetricKeyType, "ed25519");
  return key;
}
const validate = new Ajv({ allErrors: true }).compile<Record<string, any>>(
  JSON.parse(
    fs.readFileSync(
      new URL("../schema/manifest.schema.json", import.meta.url),
      "utf8",
    ),
  ),
);
export function check(m: any) {
  assert(validate(m), JSON.stringify(validate.errors));
  if (m.capabilities?.includes("resourceSearch")) {
    const [major, minor] = m.minimumAppVersion.split(".").map(Number);
    assert(
      major > 1 || (major === 1 && minor >= 2),
      "resourceSearch requires Folio 1.2.0",
    );
    if (m.capabilities.includes("magnetResolver")) {
      assert(
        m.capabilities.includes("resourceStream") &&
          m.capabilities.includes("resourceEndpoint"),
      );
    }
  }
  const { minimumPluginAPI, maximumPluginAPI } = m as any;
  assert(
    maximumPluginAPI === undefined || maximumPluginAPI >= minimumPluginAPI,
    "invalid API range",
  );
  assert(!(m as any).dependencies.includes((m as any).id));
}
export function metadata(m: any) {
  check(m);
  const {
    id,
    name,
    version,
    kind,
    runtime,
    summary,
    minimumPluginAPI,
    dependencies,
    capabilities,
    nsfw,
    systemImage,
  } = m;
  return {
    id,
    name,
    version,
    kind,
    runtime,
    summary,
    minimumPluginAPI,
    dependencies,
    capabilities,
    nsfw,
    ...(m.maximumPluginAPI !== undefined
      ? { maximumPluginAPI: m.maximumPluginAPI }
      : {}),
    ...(m.minimumAppVersion ? { minimumAppVersion: m.minimumAppVersion } : {}),
    ...(Array.isArray(m.mediaCategories)
      ? { mediaCategories: m.mediaCategories }
      : {}),
    ...(m.mediaKind ? { mediaKind: m.mediaKind } : {}),
    systemImage: systemImage ?? "puzzlepiece",
    author: { name: m.author.name },
    permissions: { network: m.permissions.network },
    description: m.description ?? "",
    changelog: m.changelog ?? "",
    icon: m.icon ?? "",
    screenshots: m.screenshots ?? [],
  };
}
function safe(name: string) {
  assert(
    /^[a-zA-Z0-9._/-]{1,180}$/.test(name) &&
      name.split("/").every((x) => x && x !== "." && x !== ".."),
    "unsafe path",
  );
}
// STORE only. The iOS reader accepts this exact ZIP subset, with no descriptors, links or extra fields.
function zip(files: Map<string, Buffer>) {
  assert(files.size <= 128);
  const local: Buffer[] = [],
    directory: Buffer[] = [];
  let offset = 0;
  for (const [name, data] of files) {
    safe(name);
    const n = Buffer.from(name),
      h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(33, 12);
    h.writeUInt32LE(crc32(data), 14);
    h.writeUInt32LE(data.length, 18);
    h.writeUInt32LE(data.length, 22);
    h.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(20, 4);
    h.copy(central, 6, 4);
    central.writeUInt32LE(offset, 42);
    local.push(h, n, data);
    directory.push(central, n);
    offset += h.length + n.length + data.length;
  }
  const table = Buffer.concat(directory),
    end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(files.size, 8);
  end.writeUInt16LE(files.size, 10);
  end.writeUInt32LE(table.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, table, end]);
}
function unpack(data: Buffer) {
  const files = new Map<string, Buffer>();
  let pos = 0;
  while (data.readUInt32LE(pos) === 0x04034b50) {
    const start = pos + 30,
      body = start + data.readUInt16LE(pos + 26),
      end = body + data.readUInt32LE(pos + 18);
    const name = data.toString("ascii", start, body);
    safe(name);
    assert(end <= data.length && !files.has(name) && files.size < 128);
    files.set(name, data.subarray(body, end));
    pos = end;
  }
  assert(zip(files).equals(data), "invalid archive");
  return files;
}
function seal(key: Buffer, data: Buffer) {
  const iv = c.randomBytes(12),
    cipher = c.createCipheriv("aes-256-gcm", key, iv);
  return Buffer.concat([
    iv,
    cipher.update(data),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
}
function open(key: Buffer, data: Buffer) {
  const cipher = c.createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
  cipher.setAuthTag(data.subarray(-16));
  return Buffer.concat([cipher.update(data.subarray(12, -16)), cipher.final()]);
}
function derive(secret: c.KeyObject, peer: string) {
  const shared = c.diffieHellman({
    privateKey: secret,
    publicKey: publicKey(peer, "x25519"),
  });
  return Buffer.from(
    c.hkdfSync("sha256", shared, "Folio V2", "package-key", 32),
  );
}
const magic = Buffer.from("FOLIO2\r\n");
export function pack(
  files: Map<string, Buffer>,
  m: any,
  signer: c.KeyObject,
  recipient = keys.distribution,
) {
  const pair = c.generateKeyPairSync("x25519"),
    key = c.randomBytes(32);
  const signingPublicKey = b64(raw(c.createPublicKey(signer)));
  const header = Buffer.from(
    JSON.stringify({
      manifest: metadata(m),
      signingPublicKey,
      keyId: hash(bytes(signingPublicKey)),
      ephemeral: b64(raw(pair.publicKey)),
      wrapped: b64(seal(derive(pair.privateKey, recipient), key)),
    }),
  );
  assert(header.length <= 65536);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(header.length);
  const payload = seal(key, zip(files));
  assert(
    isDeepStrictEqual(unpack(open(key, payload)), files),
    "encrypted payload round trip failed",
  );
  const message = Buffer.concat([magic, length, header, payload]);
  assert(message.length + 64 <= 8388608);
  return Buffer.concat([message, c.sign(null, message, signer)]);
}
export function verify(
  data: Buffer,
  expected = keys.signing,
  secret?: c.KeyObject,
) {
  assert(data.length <= 8388608 && data.subarray(0, 8).equals(magic));
  const end = 12 + data.readUInt32BE(8);
  assert(end <= 65548 && end + 92 < data.length);
  assert(
    c.verify(
      null,
      data.subarray(0, -64),
      publicKey(expected),
      data.subarray(-64),
    ),
    "untrusted signature",
  );
  const h = JSON.parse(data.toString("utf8", 12, end));
  assert(h.signingPublicKey === expected && h.keyId === hash(bytes(expected)));
  if (secret) {
    const key = open(derive(secret, h.ephemeral), bytes(h.wrapped));
    const files = unpack(open(key, data.subarray(end, -64)));
    const m = JSON.parse(files.get("manifest.json")!.toString());
    assert(isDeepStrictEqual(metadata(m), h.manifest));
    assert(files.has("main.js"));
  }
  return h.manifest;
}
export function compile(dir: string) {
  const m = JSON.parse(
    fs.readFileSync(path.join(dir, "manifest.json"), "utf8"),
  );
  check(m);
  safe(m.entry);
  const root = fs.realpathSync(dir);
  const read = (name: string) => {
    safe(name);
    const file = path.join(root, name);
    assert(
      fs.realpathSync(file) === file &&
        fs.statSync(file).size <= 8 * 1024 * 1024,
    );
    return fs.readFileSync(file);
  };
  for (const [key, file] of [
    ["description", "README.md"],
    ["changelog", "CHANGELOG.md"],
  ]) {
    if (fs.existsSync(path.join(dir, file))) m[key] = read(file).toString();
  }
  check(m);
  read(m.entry);
  const sdk = fileURLToPath(new URL("../sdk/spider.js", import.meta.url));
  const result = buildSync({
    alias: { "folio-pluginkit/spider": sdk },
    entryPoints: [path.join(root, m.entry)],
    bundle: true,
    write: false,
    platform: "neutral",
    format: "iife",
    globalName: "FolioExports",
    target: "es2020",
    metafile: true,
    legalComments: "none",
    logLevel: "silent",
  });
  const packageFile = path.join(root, "package.json");
  const modules = path.join(root, "node_modules");
  const declared = fs.existsSync(packageFile)
    ? Object.keys(JSON.parse(read("package.json").toString()).dependencies ?? {})
    : [];
  const allowed = declared.map((name) => {
    assert(/^(?:@[a-z0-9_-]+\/)?[a-z0-9_-][a-z0-9._-]*$/i.test(name));
    return path.join(modules, name) + path.sep;
  });
  for (const name of Object.keys(result.metafile.inputs)) {
    const file = fs.realpathSync(name);
    if (file === sdk) {
      const [major, minor] = (m.minimumAppVersion ?? "0.0").split(".").map(Number);
      assert(major > 1 || (major === 1 && minor >= 3), "Spider SDK requires Folio 1.3.0");
      continue;
    }
    if (file.startsWith(modules + path.sep)) {
      assert(allowed.some((dir) => file.startsWith(dir)), "undeclared plugin dependency");
      continue;
    }
    assert(
      file.startsWith(root + path.sep) ||
        file.startsWith(path.resolve(root, "../../shared") + path.sep),
      "import outside plugin",
    );
  }
  assert(
    Object.values(result.metafile.outputs).every((o) => !o.imports.length),
  );
  const code =
    result.outputFiles[0].text + "\nObject.assign(globalThis,FolioExports);\n";
  const files = new Map([
    ["manifest.json", Buffer.from(JSON.stringify(m))],
    ["main.js", Buffer.from(code)],
  ]);
  const assets = path.join(root, "assets");
  if (fs.existsSync(assets)) {
    for (const f of fs.readdirSync(assets, {
      recursive: true,
      withFileTypes: true,
    })) {
      assert(!f.isSymbolicLink());
      if (f.isFile()) {
        const name = path.relative(root, path.join(f.parentPath, f.name));
        files.set(name, read(name));
      }
    }
  }
  const art = new Map<string, Buffer>();
  for (const name of [m.icon, ...(m.screenshots ?? [])].filter(Boolean)) {
    assert(/^(assets|screenshots)\/[\w.-]+\.(png|jpg|webp)$/.test(name));
    art.set(name, read(name));
  }
  const fingerprint = hash(zip(new Map([...files, ...art])));
  return { m, files, art, fingerprint, code };
}
export function smoke(m: any, code: string) {
  const context = vm.createContext(
    { manifest: m },
    { codeGeneration: { strings: false, wasm: false } },
  );
  vm.runInContext(code, context, { timeout: 1000 });
  let hooks =
    m.kind === "feed" ? ["getFeedItems", "getCategories"] : ["scrape"];
  if (m.capabilities?.includes("resourceSearch")) {
    hooks = ["searchResources"];
    if (m.capabilities.includes("resourceStream"))
      hooks.push("listPlayback", "resolvePlayback");
    if (m.capabilities.includes("resourceSites"))
      hooks.push("parseSubscription", "probeSite");
    if (m.capabilities.includes("magnetResolver")) hooks.push("resolveMagnet");
  }
  for (const hook of hooks)
    assert.equal(typeof context[hook], "function", hook);
  for (const hook of ["search", "getWork", "getPerson", "getArtwork"]) {
    if (m.capabilities?.includes(hook)) {
      assert.equal(m.kind, "scraper", hook);
      assert.equal(typeof context[hook], "function", hook);
    }
  }
}
