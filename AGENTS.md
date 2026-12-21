# Agent notes

- Language for code, comments, UI source texts, commits and docs: American English.
- The UI is translated into the store's 56 languages (`LOCALES` in `src/lib/i18n.js`). English is the key in `t("...")`; each language has `src/locales/<code>.json` and `src/_locales/<code>/messages.json`. The experiment gets the catalog with its config. Every new UI text gets an entry in every catalog; `npm test` fails otherwise (`scripts/i18n-keys.mjs`, `test/i18n.test.js`). The diagnostics log stays English.

## README style

- Centered icon on top, title, bold tagline, one badge row (at most six).
- Every `##` heading starts with an emoji. Fixed ones: ✨ Features,
  📦 Installation, 🚀 Usage, ⚙️ Configuration, 🖼️ Screenshots,
  🩺 Troubleshooting, 💬 Support, 🙏 Credits, 📄 License. Other sections get
  a fitting emoji of their own, never one twice per file.
- Install path first, features as bullets, configuration as a table, one
  screenshot when there is a UI, GitHub alerts for warnings.
- Badges are static shields.io badges; keep their values (Thunderbird
  version, status) in sync with the manifest.

## Releases

- Releases are automatic. A merged change to `src/` reaches users through
  the next thunderbird-update run, which builds and tests a release
  candidate, and the agent run, which publishes it through `release.yml`.
  A version set in a PR above the latest release is kept; otherwise the
  patch version goes up.
- Installed copies update from `updates.json` on `main` (the manifest's
  `update_url`).

## Upstream automation

| Upstream | Kind | Intake | Release |
|---|---|---|---|
| Thunderbird (product-details.mozilla.org) | Dependency (host application) | `.github/workflows/thunderbird-update.yml`, daily on Windows, candidate PR from `automation/release-<version>-<commit>` to `main` when a Thunderbird release or beta is above `strict_max_version` or `src/` differs from the latest release | Automatic through `.github/workflows/release.yml` |

- No gap for users: a candidate raises the cap to the highest major whose
  e2e suite passes, the beta's first. The beta comes about four weeks before
  its release, so a version is usually supported before it ships. A major
  whose beta or release fails stays above the cap, which disables the add-on
  there instead of letting it act on the wrong message, and a lowered cap
  stays lowered. Once a major is supported, the daily CI run on its later
  betas and its release is the guard: a failure there reaches the agent run.
- Protected features: everything the add-on does in All Mail is proven by
  `test/e2e/run.mjs`, run on the exact candidate against the current ESR,
  the newest release and the beta the cap covers; `npm test` covers the
  pure logic.
- CI: `.github/workflows/ci.yml` runs `npm test` and the e2e suite against
  the current ESR, the newest release `strict_max_version` allows and the
  beta it covers, on every PR and daily on `main`. Its
  `check` job is the required status check. A PR opened with the workflow
  token starts no workflow, so thunderbird-update and the agent start CI
  with `gh workflow run ci.yml --ref <branch>`; `release.yml` waits for it.
- A candidate PR changes only `src/manifest.json`, `package.json`,
  `updates.json` and the tested versions in `README.md`.
- Agent run: `.github/workflows/update-agent.yml`, daily, only when a
  candidate, a failed intake or CI run, an unreleased version or a
  Thunderbird release or beta above `strict_max_version` without a candidate
  waits. It
  repairs add-on code, merges its own fix PRs and releases only through
  `release.yml`.
- Recovery: run `release.yml` again with the same `pr` and `run_id`.
- Pause: repository variable `UPDATE_AGENT=false`.
- Releases made by this automation need no confirmation. Everything else
  that touches the release path does.
