# Repository report

Answers "what is going on in my public repositories" on a schedule, so nobody
has to ask. It keeps **one** issue titled *Lagebericht der oeffentlichen
Repositorys*, writes into that same issue on a repeat run, and closes it itself
once there is nothing left to do. A quiet week produces no notification at all.

## What it reports

Only things that need a person:

| Kind | Why it is a finding |
|---|---|
| `Meldung` | An open Dependabot advisory, with the patched version — or an explicit note that **none exists**, which is the case that needs a decision rather than a merge. |
| `Code-Scanning` | Open code scanning alerts. A repository without CodeQL is not reported; absence is a choice, not a gap. |
| `Pull Request` | Open for three days or more. Dependabot's own merges land within minutes, so anything still open has been held back on purpose or is stuck. |
| `Freigabe` | Workflow runs sitting in `action_required` on a `dependabot/*` branch. The auto-merge automation cannot get past that gate: it counts a non-green check as "still open" and keeps its hands off, correctly. On 2026-12-12 this cost nine days on a CVE fix. |
| `CI` | The newest run per workflow on the default branch is red. Older red runs with a green one after them are not reported. |
| `Einstellung` | Secret scanning, push protection or branch protection differ from what every repository is expected to carry. This is how two repositories without push protection were found. |
| `Abfrage gescheitert` | A query failed, so that state is **unknown rather than fine**. The predecessor of this script swallowed such errors and would have reported a repository with open advisories as clean. |

## The token

`GITHUB_TOKEN` is scoped to this repository alone. Reading another
repository's Dependabot alerts with it returns 403 — which the script would
correctly report as a failed query, not as "no alerts". So the survey needs a
fine-grained personal access token, read-only.

Create it at **Settings → Developer settings → Personal access tokens →
Fine-grained tokens → Generate new token**:

- **Resource owner**: your own account
- **Repository access**: *All repositories* (the point is to catch a repository
  nobody remembered to add)
- **Repository permissions**, all **Read-only**:
  - `Metadata` (mandatory, GitHub sets it itself)
  - `Dependabot alerts`
  - `Code scanning alerts`
  - `Pull requests`
  - `Actions`
  - `Administration` — needed for branch protection and the secret-scanning
    status. This is the widest one; without it those two checks come back as
    `Abfrage gescheitert` and everything else still works.
- **Expiration**: whatever you are willing to renew. The workflow fails loudly
  with a pointer to this file when the secret is missing or expired, so an
  expired token is noisy rather than silent.

Then store it here as a repository secret named **`REPO_REPORT_TOKEN`**
(Settings → Secrets and variables → Actions → New repository secret).

No write permission anywhere. The issue is written by this repository's own
`GITHUB_TOKEN` in a separate step, so the far-reaching token can never change
anything.

## Exceptions

`report.mjs` carries an `AUSNAHMEN` list in the same shape as `scripts/audit.mjs`
in `frank-trauernicht-de`: a reason and a date per entry, and a note on the run
log once an exception stops matching, so it can be removed. Without that list
the report would repeat a deliberately chosen state every week until nobody
reads it — which is the one way this tool can fail.

## Running it by hand

```bash
GH_TOKEN=<token> node tools/repo-report/report.mjs bericht.md
cat bericht.md
```

The renderer has an offline test; it must stay in milliseconds, because that is
what proves importing the module surveys nothing:

```bash
node tools/repo-report/report.test.mjs
```
