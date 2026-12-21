// The Thunderbird versions the add-on is tested against: the current ESR,
// the newest release up to the cap (strict_max_version) and the beta when the
// cap covers it. CI tests these for the manifest's cap; a release candidate
// tests them for its new cap (thunderbird-candidate.mjs).
// Run directly, it prints them for the manifest's cap as GitHub Actions
// outputs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const major = v => parseInt(v, 10);

async function get(name) {
  const response = await fetch(`https://product-details.mozilla.org/1.0/${name}`);
  if (!response.ok) {
    throw new Error(`product-details: ${response.status} for ${name}`);
  }
  return response.json();
}

// The newest version on each channel. Throws rather than return a gap.
export async function channels() {
  const v = await get("thunderbird_versions.json");
  const out = {
    latest: v.LATEST_THUNDERBIRD_VERSION,
    beta: v.LATEST_THUNDERBIRD_DEVEL_VERSION,
    esr: v.THUNDERBIRD_ESR,
  };
  if (Object.values(out).some(x => !/^\d+\.\d/.test(x ?? ""))) {
    throw new Error(`product-details: unexpected versions ${JSON.stringify(out)}`);
  }
  return out;
}

export async function targets(cap, { esr, beta } = {}) {
  if (!esr || !beta) {
    ({ esr, beta } = await channels());
  }
  const { releases } = await get("thunderbird.json");
  const parts = v => v.split(".").map(Number);
  // Release-channel builds only: the list also holds ESR builds without the
  // esr suffix, which archive.mozilla.org has under another name.
  const release = Object.values(releases)
    .filter(r => ["major", "stability"].includes(r.category))
    .map(r => r.version)
    .filter(v => /^\d+\.\d+(\.\d+)?$/.test(v) && major(v) <= cap)
    .sort((a, b) => {
      const [x, y] = [parts(a), parts(b)];
      return x[0] - y[0] || x[1] - y[1] || (x[2] ?? 0) - (y[2] ?? 0);
    })
    .at(-1);
  if (!release) {
    throw new Error(`product-details: no release up to ${cap}`);
  }
  return { esr, release, beta: major(beta) <= cap && major(beta) > major(release) ? beta : "" };
}

export function output(values) {
  const lines = Object.entries(values).map(([k, v]) => `${k}=${v}`).join("\n") + "\n";
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, lines);
  }
  console.log(lines.trim());
}

if (process.argv[1] && import.meta.url == pathToFileURL(process.argv[1]).href) {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "src", "manifest.json"), "utf8"));
  output(await targets(major(manifest.browser_specific_settings.gecko.strict_max_version)));
}
