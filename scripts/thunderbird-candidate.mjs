// Decides whether main needs a release candidate and prepares it:
// - a Thunderbird release or beta above strict_max_version raises the cap to
//   its major version. The beta of a version comes about four weeks before
//   the release, so the add-on supports a version before it ships;
// - src/ that differs from the latest release (CHANGED=true) ships as is.
// Takes the version a PR set when it is above the latest release (RELEASED),
// otherwise the next patch version, brings the README's tested versions up to
// date and prints the versions to test as GitHub Actions outputs. Prints
// nothing when there is nothing to release.
import fs from "node:fs";
import path from "node:path";
import { channels, major, output, root, targets } from "./thunderbird-targets.mjs";

const manifestFile = path.join(root, "src", "manifest.json");
const packageFile = path.join(root, "package.json");
const readmeFile = path.join(root, "README.md");

const released = process.env.RELEASED ?? "";
if (!/^\d+\.\d+\.\d+$/.test(released)) {
  throw new Error(`RELEASED must be the latest released version, got "${released}"`);
}

const { latest, beta, esr } = await channels();
const newest = major(beta) > major(latest) ? beta : latest;
const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
const cap = major(manifest.browser_specific_settings.gecko.strict_max_version);
const raise = major(newest) > cap;
const changed = process.env.CHANGED == "true";
if (!raise && !changed) {
  process.exit(0);
}
const newCap = raise ? major(newest) : cap;

const parts = v => v.split(".").map(Number);
const above = (a, b) => {
  const [x, y] = [parts(a), parts(b)];
  return (x[0] - y[0] || x[1] - y[1] || x[2] - y[2]) > 0;
};
const [a, b, c] = parts(released);
const version = above(manifest.version, released) ? manifest.version : `${a}.${b}.${c + 1}`;
const tested = await targets(newCap, { esr, beta });

// Edits the text in place so the files keep their own formatting.
const setVersion = text => text.replace(/("version": )"[^"]+"/, `$1"${version}"`);
fs.writeFileSync(
  manifestFile,
  setVersion(fs.readFileSync(manifestFile, "utf8")).replace(
    /("strict_max_version": )"[^"]+"/,
    `$1"${newCap}.*"`
  )
);
fs.writeFileSync(packageFile, setVersion(fs.readFileSync(packageFile, "utf8")));
const names = [`${tested.esr.replace(/esr$/, "")} ESR`, tested.release, tested.beta].filter(Boolean);
const list = `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
fs.writeFileSync(
  readmeFile,
  fs
    .readFileSync(readmeFile, "utf8")
    .replace(/(badge\/Thunderbird-\d+%20to%20)\d+/, `$1${newCap}`)
    .replace(/(Built and tested against Thunderbird ).*/, `$1${list}.`)
);

output({ ...tested, tested: list, version, major: newCap, raise });
