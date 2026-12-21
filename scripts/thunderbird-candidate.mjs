// Release candidates for the daily thunderbird-update run.
//
//   node scripts/thunderbird-candidate.mjs version
//     Prints the candidate's version when main needs one: a Thunderbird
//     release or beta is above strict_max_version, or src/ differs from the
//     latest release (CHANGED=true). Takes the version a PR set when it is
//     above the latest release (RELEASED), otherwise the next patch version.
//   node scripts/thunderbird-candidate.mjs test
//     Finds the highest cap whose e2e suite passes and prepares the candidate
//     for it: first the beta's major (its release comes about four weeks
//     later, so users never wait for support), then the release's major, then
//     the current cap. A cap that fails keeps users on the safe side of it,
//     and a lowered cap stays lowered. Each step tests the current ESR, the
//     newest release and the beta the cap covers. Writes the manifest,
//     package.json and the README's tested versions and prints the results.
//     Fails when no candidate passes although one was due.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { channels, major, output, root, targets } from "./thunderbird-targets.mjs";

const files = {
  manifest: path.join(root, "src", "manifest.json"),
  package: path.join(root, "package.json"),
  readme: path.join(root, "README.md"),
};
const originals = Object.fromEntries(Object.entries(files).map(([k, f]) => [k, fs.readFileSync(f, "utf8")]));

const released = process.env.RELEASED ?? "";
if (!/^\d+\.\d+\.\d+$/.test(released)) {
  throw new Error(`RELEASED must be the latest released version, got "${released}"`);
}
const changed = process.env.CHANGED == "true";
const { latest, beta, esr } = await channels();
const manifest = JSON.parse(originals.manifest);
const cap = major(manifest.browser_specific_settings.gecko.strict_max_version);

const parts = v => v.split(".").map(Number);
const above = (a, b) => {
  const [x, y] = [parts(a), parts(b)];
  return (x[0] - y[0] || x[1] - y[1] || x[2] - y[2]) > 0;
};
const [a, b, c] = parts(released);
const version = above(manifest.version, released) ? manifest.version : `${a}.${b}.${c + 1}`;

// Caps to try, highest first. The current cap only helps when src/ changed.
const levels = [...new Set([major(beta), major(latest), cap])]
  .filter(level => level > cap || (level == cap && changed))
  .sort((x, y) => y - x);

if (process.argv[2] == "version") {
  if (levels.length) {
    output({ version });
  }
  process.exit(0);
}

const results = new Map();
function passes(tb) {
  if (!results.has(tb)) {
    const run = args => spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" }).status == 0;
    const binary = path.join(".cache", "thunderbird", tb, "core", "thunderbird.exe");
    console.log(`e2e against Thunderbird ${tb}`);
    // A failed download is no reason to lower the cap: fail the run instead.
    if (!run(["scripts/fetch-thunderbird.mjs", tb])) {
      throw new Error(`Could not download Thunderbird ${tb}`);
    }
    results.set(tb, run(["test/e2e/run.mjs", binary]));
  }
  return results.get(tb);
}

function prepare(level, tested) {
  const names = [`${tested.esr.replace(/esr$/, "")} ESR`, tested.release, tested.beta].filter(Boolean);
  const list = `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  // Edits the text in place so the files keep their own formatting.
  const setVersion = text => text.replace(/("version": )"[^"]+"/, `$1"${version}"`);
  fs.writeFileSync(
    files.manifest,
    setVersion(originals.manifest).replace(/("strict_max_version": )"[^"]+"/, `$1"${level}.*"`)
  );
  fs.writeFileSync(files.package, setVersion(originals.package));
  fs.writeFileSync(
    files.readme,
    originals.readme
      .replace(/(badge\/Thunderbird-\d+%20to%20)\d+/, `$1${level}`)
      .replace(/(Built and tested against Thunderbird ).*/, `$1${list}.`)
  );
  return list;
}

for (const level of levels) {
  const tested = await targets(level, { esr, beta });
  // The add-on under test carries the cap, or Thunderbird refuses to load it.
  const list = prepare(level, tested);
  if ([tested.esr, tested.release, tested.beta].filter(Boolean).every(passes)) {
    output({ version, major: level, raise: level > cap, tested: list, failed: [...results].filter(([, ok]) => !ok).map(([tb]) => tb).join(" ") });
    process.exit(0);
  }
}
for (const [k, f] of Object.entries(files)) {
  fs.writeFileSync(f, originals[k]);
}
if (levels.length) {
  console.error(`No candidate passed. Failed: ${[...results].filter(([, ok]) => !ok).map(([tb]) => tb).join(" ")}`);
  process.exit(1);
}
