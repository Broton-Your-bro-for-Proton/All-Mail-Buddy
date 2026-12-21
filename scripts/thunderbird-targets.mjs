// Prints the Thunderbird versions CI tests against as GitHub Actions outputs:
// the current ESR and the newest release the manifest's strict_max_version
// allows. A newer release is the candidate's job (thunderbird-candidate.mjs).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "src", "manifest.json"), "utf8"));
const cap = parseInt(manifest.browser_specific_settings.gecko.strict_max_version, 10);

const base = "https://product-details.mozilla.org/1.0";
const { THUNDERBIRD_ESR: esr } = await (await fetch(`${base}/thunderbird_versions.json`)).json();
const { releases } = await (await fetch(`${base}/thunderbird.json`)).json();
const parts = v => v.split(".").map(Number);
const release = Object.values(releases)
  .map(r => r.version)
  .filter(v => /^\d+\.\d+(\.\d+)?$/.test(v) && parseInt(v, 10) <= cap)
  .sort((a, b) => {
    const [x, y] = [parts(a), parts(b)];
    return x[0] - y[0] || x[1] - y[1] || (x[2] ?? 0) - (y[2] ?? 0);
  })
  .at(-1);

const lines = `esr=${esr}\nrelease=${release}\n`;
if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT, lines);
}
console.log(lines.trim());
