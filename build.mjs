import { transformSync } from "esbuild";
import fs from "node:fs";
for (const name of [
  "cli/index",
  "cli/publish",
  "verifier/index",
  "packager/index",
]) {
  const stem = "packages/" + name;
  const input = fs
    .readFileSync(stem + ".ts", "utf8")
    .replaceAll('.ts"', '.js"');
  fs.writeFileSync(
    stem + ".js",
    transformSync(input, { loader: "ts", target: "node24" }).code,
    { mode: 0o755 },
  );
}
