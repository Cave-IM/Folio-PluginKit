import fs from "node:fs";
import crypto from "node:crypto";
import { marked } from "marked";
import sanitize from "sanitize-html";
const read = (name: string) => fs.readFileSync("../" + name);
const defaultKey = JSON.parse(read("keys.json").toString()).signing;
const key = Buffer.from(process.env.FOLIO_PUBLIC_KEY || defaultKey, "base64");
export const official =
  crypto.createHash("sha256").update(key).digest("hex") ===
  "7f0fb237b3ff4d53de7351a8b7edb01bea6a499880d6bcb6ac5e155047ef2e6b";
const data = read("registry/repo.json");
const publicKey = crypto.createPublicKey({
  format: "der",
  type: "spki",
  key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), key]),
});
if (!crypto.verify(null, data, publicKey, read("registry/repo.sig")))
  throw Error("Invalid registry");
const signed = JSON.parse(data.toString());
// Keep unlisted releases available to installed clients via the signed index.
const unlisted = new Set([
  "resource_archive",
  "resource_tvbox", // Built into Folio since 1.4.1.
  "resource_wanou", // Available through TVBox subscriptions.
  // Public channels now use resource_telegram.
  "resource_quarkshare",
  "resource_gotopan",
  "resource_lsp115",
]);
export const repo = official
  ? {
      ...signed,
      plugins: signed.plugins.filter(
        (plugin: { id: string }) => !unlisted.has(plugin.id),
      ),
    }
  : signed;
const registry = new URL(repo.repository);
if (
  repo.signingPublicKey !== key.toString("base64") ||
  repo.keyId !== crypto.createHash("sha256").update(key).digest("hex") ||
  registry.protocol !== "https:" ||
  registry.username ||
  registry.password ||
  registry.search ||
  registry.hash ||
  !registry.pathname.endsWith("/repo.json")
)
  throw Error("Invalid publisher or registry URL");
export const packageURL = (p: { packageURL: string }) => {
  const url = new URL(p.packageURL, registry);
  if (
    url.origin !== registry.origin ||
    url.username ||
    url.password ||
    url.hash
  )
    throw Error("Invalid package URL");
  return url.href;
};
export const base = import.meta.env.BASE_URL.replace(/\/?$/, "/");
export const git = "https://github.com/Cave-IM/Folio-PluginKit";
export const markdown = (s: string) =>
  sanitize(marked.parse(s, { async: false }));
export const docs = fs
  .readdirSync("../docs")
  .filter((x) => x.endsWith(".md"))
  .map((file) => {
    const text = read("docs/" + file).toString();
    return {
      title: text.split("\n")[0].slice(2),
      id: file.slice(0, -3),
      html: markdown(text),
    };
  });
export const art = (p: any, file: string) =>
  new URL("assets/", registry).href + p.id + "-" + p.version + "/" + file;
export const category = (p: any) =>
  p.capabilities?.includes("resourceSearch") ? "resource" : p.kind;
export const label = (p: any) =>
  category(p) === "resource"
    ? "资源搜索"
    : p.kind === "feed"
      ? "在线片库"
      : "刮削源";

export const revoked = (p: any) =>
  repo.revoked.includes(p.sha256) ||
  repo.revoked.includes(p.signingKeyId ?? repo.keyId);
export const requirement = (p: any) => {
  const range =
    p.maximumPluginAPI && p.maximumPluginAPI !== p.minimumPluginAPI
      ? "–" + p.maximumPluginAPI
      : "";
  return (
    "Plugin API " +
    p.minimumPluginAPI +
    range +
    (p.minimumAppVersion ? " · Folio ≥ " + p.minimumAppVersion : "")
  );
};
