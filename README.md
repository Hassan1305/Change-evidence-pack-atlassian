<p align="center">
  <a href="https://youtu.be/oFd66f42QUE">
    <img src="docs/images/hero.jpg" alt="Change Evidence Pack: audit-ready change evidence for Jira Service Management, covering DORA, SOC 2 and ISO 27001" width="860">
  </a>
</p>

# Change Evidence Pack

**Audit-ready change evidence, straight from Jira Service Management.**
Draw a sample anyone can re-run, check every change against ISO 27001, SOC 2 and DORA, and export the whole pack as one PDF.

![Atlassian Forge](https://img.shields.io/badge/Atlassian-Forge-0052CC?logo=atlassian&logoColor=white)
![Codegeist 2026](https://img.shields.io/badge/Codegeist-2026-6554C0)
![No egress](https://img.shields.io/badge/egress-none-1F845A)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

**[▶ Watch the demo (5 min)](https://youtu.be/oFd66f42QUE)** · **[Install on your Jira site](https://developer.atlassian.com/console/install/a1abef58-eb29-43ae-8a81-e48ae0b674c2?signature=AYABeMfHt0FgfruBOQL6SsJFQPUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBGw3KcW2uIuuTKasVp21T3wAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDMYmzW1QQZgXKNm44QIBEIA7dLVpuyNLlh8x2FRgra%2Fb0eUiMRe8pllk3wh%2FKgBB6WN61IRaSQHbbfivQpCZpP6Ola6gNo%2FWffTfvoIAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGZupMNtdD9dvBRlD8e0wlNAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMxZZjASURpiesiH22AgEQgDstW9UbPGN97TYk198WLFp9VvUDRP1qdQNQr227xBXQCtoR6c42jVVVqdk5%2BrItsDGdyvOE%2Fz8Sp0TLhQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAe3jkI7XfTp3vTrUokG3visAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzJ6E9FmVYz2CmJyggCARCAO%2BggJCuYiXzWkkP7RAPwPJZa27ZPrtM7sgO4QydE9k8kIj%2Bvx0G5lcobSITAWi702h2aFyU3xo2vpH7NAgAAAAAMAAAQAAAAAAAAAAAAAAAAAMtq7jOG%2BQ%2FTdKGRylf0Qf3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIgYoUojMgVKoI768yVu262GUQr89%2FLaMqEQO6rrym1EOinFxegl%2FaNhKdC41ixfG2iVKrV6h18W%2BJjF8G2P2R4dHE%3D&product=jira)** · **[Judge setup](docs/judge-setup.md)** · [Control wording](docs/controls.md) · [Privacy](docs/privacy.md)

Built for change managers and auditors at banks, insurers, payment firms and other financial entities under DORA, and for any team facing SOC 2 or ISO 27001 change-management audits. When the app cannot read a source, it says "not verifiable" and asks for a manual check. It never invents an exception.

| A sample anyone can re-run | Exceptions name their control | Evidence on each change |
| --- | --- | --- |
| ![Project page with period, standard, sample size and seed, and the sampling rule](docs/images/project-page.jpg) | ![Exceptions list with the control behind each finding](docs/images/exceptions.jpg) | ![Evidence panel on a change with a failed segregation of duties check](docs/images/issue-panel.jpg) |
| **Owners hear about gaps** | **One PDF for the auditor** | **Or just ask Rovo** |
| ![Internal note that names the missing item, the control and the fix](docs/images/owner-note.jpg) | ![Exported PDF with quoted control wording and sources](docs/images/pdf-pack.jpg) | ![Rovo agent listing changes without approval](docs/images/rovo-agent.jpg) |

## The problem

Auditors for ISO 27001, SOC 2 and DORA sample changes, for example 20 from a quarter, and ask for full evidence on each one. Who requested it, who approved it and when, who implemented it, what was tested, how to roll back, and which code and deployment it maps to. Teams spend days on screenshots and CSV exports.

The Atlassian Community thread ["How do you prepare change management evidence from Jira for ..."](https://community.atlassian.com/forums/Jira-questions/How-do-you-prepare-change-management-evidence-from-Jira-for/qaq-p/3268057) has 15 replies and no whole solution. Existing Marketplace apps each cover one slice (history, approvals, checklists, exports). We did not find one that builds the full pack, checks it, and flags gaps.

## What the app does

1. **Project page "Change Evidence Pack".** Pick a period, a standard (ISO 27001 A.8.32, SOC 2 CC8.1, DORA Art. 9(4)(e)), a sample size and a seed. The app lists all Change issues created in the period (days counted in UTC, so the list does not depend on the viewer's time zone) and draws a reproducible sample: it ranks `sha256("<seed>:<key>")` ascending and takes the first N. The rule is shown in plain words so an auditor can re-run it, together with the population size and a SHA-256 fingerprint of the sorted population keys.
2. **Issue panel "Change evidence".** On each Change issue: who requested, approved and implemented it (with timestamps), structured JSM approval records (step, approver, decision, requested, decided), an ordered timeline merged from the changelog, approvals, comments and recorded start/finish, linked pull requests and deployments, the implementation, test and rollback plans, and check results.
3. **Seven automatic checks**, each labelled with the controls it supports:
   - Approval recorded (fails when a step was declined and not approved afterwards, or when a step is still pending after work started)
   - Approval before work started (60 second tolerance, because Jira date-time fields have minute precision)
   - Approver is not the implementer
   - Approval still valid after scope changes (description, summary, Implementation plan, Change type or Change risk edited after the last approval)
   - Testing recorded (Test plan field)
   - Rollback plan recorded (Backout plan field, DORA RTS Art. 17(1)(e))
   - Code change and deployment linked (completed changes only; reported as "not verifiable" when the development panel or remote links cannot be read)

   Declined and Canceled changes are skipped. An exceptions list on the project page covers the sample or the population (at most 50 changes per run). All times are shown in UTC.
4. **PDF export.** Built with pdf-lib: cover and plain-language summary, exceptions first, control mapping with quoted wording and sources, then one section per sampled change. The PDF is attached to a new "Evidence pack" Task in the project (label `evidence-pack`), so the pack itself stays in the audit trail.
5. **Rovo agent "Change Evidence Auditor".** Five actions: `list-changes-in-period`, `find-change-exceptions` (optional `checkId`), `get-change-evidence`, `draw-audit-sample`, `describe-controls`. Example: "Which changes in Q4 2026 for project CHG had no approval?" returns CHG-22 and CHG-23 with the controls.
6. **Continuous collection.** A daily scheduled trigger, a trigger on `avi:jira:updated:issue` (Change issues) and a "Remind owners now" button. The button runs through the Forge async events queue (consumer timeout 600 seconds), stores the result in KVS and the page polls it. The app posts one internal comment per change that lists each missing item and mentions the assignee, with the control label and a concrete fix. It repeats a given check on a given change at most once per 7 days (issue property `change-evidence-pack`). A nudge arrives within about 8 seconds of an update.
7. **MCP server (rovo:mcp, Preview).** The same five actions as MCP tools, so tools such as Claude Code can ask audit questions. OAuth 2.1. A site admin must enable "Expose tools to MCP-compatible apps" for the app.
8. **Teamwork Graph connector.** Pushes a short entry for each change (key, summary, status and the pass or exception result of each check) and for each exported pack as `atlassian:document` into Teamwork Graph during the sweep, on change update and on export. Rovo Search then shows a "Change Evidence Pack" source, for example "Change evidence: CHG-24".

## How it meets the Forge requirement

The app is built entirely on Forge and runs on Atlassian infrastructure. It makes no calls outside Atlassian.

| Module | Use |
| --- | --- |
| `jira:projectPage` | Sampling, exceptions, export, remind button |
| `jira:issuePanel` | Per-change evidence view (shown on Change issues) |
| `rovo:agent` | Change Evidence Auditor |
| `action` (x5) | Agent and MCP tools |
| `rovo:mcp` | Same tools exposed over MCP (Preview) |
| `scheduledTrigger` | Daily reminder sweep |
| `trigger` | Reacts to Change issue updates |
| `consumer` | Async queue consumer for the on-demand sweep |
| `graph:connector` | Evidence documents in Teamwork Graph |
| `function` | Resolver, actions, trigger and connector handlers |

Products and platform services: Jira, Jira Service Management, Rovo, Teamwork Graph, Forge storage (KVS), Forge async events.

Runtime is `nodejs24.x`. The app has no egress, so it is eligible for Runs on Atlassian.

## Controls

Full wording and mapping in [docs/controls.md](docs/controls.md).

| Control | Reference | Source | Status |
| --- | --- | --- | --- |
| ISO/IEC 27001:2022 A.8.32 Change management | [ISMS.online](https://www.isms.online/iso-27001/annex-a-2022/8-32-change-management-2022/) | Secondary, ISO text is paywalled | Secondary |
| SOC 2 CC8.1 Change management | [Cyberday](https://www.cyberday.ai/requirement/soc-2-cc8-1-change-management-procedures) | Secondary, AICPA PDF needs a login | Secondary |
| DORA Art. 9(4)(e) | [EUR-Lex 2022/2554](https://eur-lex.europa.eu/eli/reg/2022/2554/oj) | EUR-Lex | Primary |
| DORA RTS Art. 17(1)(e) | [EUR-Lex 2024/1774](https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj) | EUR-Lex | Primary |

The PDF labels each source as primary or secondary.

## Architecture

```mermaid
flowchart LR
  A["Jira and JSM<br/>changelog, approvals, plans, links"] --> B["Evidence record"]
  B --> C["Seven checks<br/>ISO 27001, SOC 2, DORA"]
  C --> D["Project page and issue panel"]
  C --> E["PDF pack on a Jira task"]
  C --> F["Rovo agent and MCP tools"]
  C --> G["Owner reminders"]
  C --> H["Teamwork Graph and Rovo Search"]
```

```
manifest.yml                  Forge modules, scopes, runtime
src/index.js                  Exports every function handler
src/controls.js               Control wording, sources, labels
src/checks.js                 The seven checks (pure functions over an evidence record)
src/sampling.js               SHA-256 reproducible sampling and the rule sentence
src/adf.js                    Atlassian Document Format to text
src/jira/client.js            Jira REST client (as user or as app), retries on 429
src/validate.js               Shape checks for project keys, issue keys and dates
src/time.js                   UTC conversion and labels
src/jira/changes.js           Lists Change issues in a period
src/jira/fields.js            Resolves custom field ids by name
src/jira/evidence.js          Builds one evidence record (people, approvals, timeline, plans)
src/jira/links.js             Pull requests and deployments from the dev panel and remote links
src/pdf/pack.js               Renders the PDF (the resolver attaches it to an Evidence pack Task)
src/resolvers/index.js        Backend for the project page and the issue panel
src/frontend/index.jsx        Project page UI (UI Kit)
src/frontend/evidence.jsx     Issue panel UI (UI Kit)
src/agent/actions.js          Five actions used by the Rovo agent and MCP
src/reminders.js              Paged sweep, internal comments, 7 day cooldown
src/queue.js                  Async queue for "Remind owners now"
src/triggers.js               Scheduled and issue-updated handlers
src/graph/sync.js             Teamwork Graph connector and document sync
scripts/                      Demo project and fake data seeding
test/                         Unit tests for the checks and the sampling (npm test)
docs/                         Judge setup, control wording, privacy policy, explainer page
```

## Setup

Short version. The step-by-step guide is in [docs/judge-setup.md](docs/judge-setup.md).

Judges with an install link: open the [install link](https://developer.atlassian.com/console/install/a1abef58-eb29-43ae-8a81-e48ae0b674c2?signature=AYABeMfHt0FgfruBOQL6SsJFQPUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBGw3KcW2uIuuTKasVp21T3wAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDMYmzW1QQZgXKNm44QIBEIA7dLVpuyNLlh8x2FRgra%2Fb0eUiMRe8pllk3wh%2FKgBB6WN61IRaSQHbbfivQpCZpP6Ola6gNo%2FWffTfvoIAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGZupMNtdD9dvBRlD8e0wlNAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMxZZjASURpiesiH22AgEQgDstW9UbPGN97TYk198WLFp9VvUDRP1qdQNQr227xBXQCtoR6c42jVVVqdk5%2BrItsDGdyvOE%2Fz8Sp0TLhQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAe3jkI7XfTp3vTrUokG3visAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzJ6E9FmVYz2CmJyggCARCAO%2BggJCuYiXzWkkP7RAPwPJZa27ZPrtM7sgO4QydE9k8kIj%2Bvx0G5lcobSITAWi702h2aFyU3xo2vpH7NAgAAAAAMAAAQAAAAAAAAAAAAAAAAAMtq7jOG%2BQ%2FTdKGRylf0Qf3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIgYoUojMgVKoI768yVu262GUQr89%2FLaMqEQO6rrym1EOinFxegl%2FaNhKdC41ixfG2iVKrV6h18W%2BJjF8G2P2R4dHE%3D&product=jira), choose a Jira site, then follow the judge guide to wire approvals and (optionally) seed demo data.

Developers on their own dev site (Forge CLI 15, Node 24):

```
npm ci
forge login
forge register        # required: creates your own app id in manifest.yml
forge deploy
forge install -p Jira
forge tunnel          # optional, for live development
```

## Demo data scripts

All data is fake. Copy `.env.example` to `.env` and fill in the site, email and an API token.

```
node --env-file=.env scripts/create-project.mjs        # creates JSM project CHG "Payments Platform Changes"
node --env-file=.env scripts/add-demo-agents.mjs       # Atlassian demo sites only: adds sample users to the project
node --env-file=.env scripts/seed.mjs --reset          # 12 fake changes, CHG-18 to CHG-29, covering every check
```

The seed script only works on an Atlassian demo site with the standard sample users. On any other site, use the [quick test without seeding](docs/judge-setup.md#quick-test-without-seeding-any-site).

**`--reset` deletes the issues in CHG first (up to 100 per run). Never run it on a real project.** Jira assigns the keys, so in a new project they normally start at CHG-1, not CHG-18.

## Security and data notes

- All demo data is fake. People are Atlassian sample users. Bitbucket URLs are fictional (`example-payments`).
- No external AI key and no external service. The agent runs on Atlassian Rovo, the checks are plain code.
- Eligible for Runs on Atlassian. The app declares no egress.
- The `.env` file used by the scripts is gitignored. Use a throwaway API token on a dev site.
- "Remind owners now" and its result are limited to the project you are in, and Jira is asked first whether you may comment in (or browse) that project. The sweep itself then runs as the app.
- Teamwork Graph documents are visible to everyone in the site, including people who cannot open the change in Jira. The app does not sync users or groups into the graph, so it cannot narrow this. For that reason a document holds only the change key, summary, status and the pass or exception result of each check. It holds no comments, no plan text, no timeline and no names. Do not connect the connector if change keys and summaries must stay restricted.
- Scopes, and why:

| Scope | Why |
| --- | --- |
| `read:jira-work` | Read changes, changelogs, comments, links |
| `write:jira-work` | Create the Evidence pack Task, attach the PDF, post reminder comments |
| `read:jira-user` | Show names of requesters, approvers, implementers |
| `read:servicedesk-request` | Read JSM approval records |
| `storage:app` | Store reminder results and the graph connection id (KVS) |
| `read:object:jira`, `write:object:jira`, `delete:object:jira` | Teamwork Graph connector objects |

## Known limits

- Approvals must be configured as JSM approval steps on the change workflow. The IT service management template ships Peer review and CAB statuses. The Peer review approval step needs its "approved" transition set to Approve. The CAB step can use the CAB field. See the judge guide.
- The period rule is "changes raised (created) in the period".
- When the app cannot read the Jira development panel, the "Code change and deployment linked" check reports "not verifiable" (listed for a manual check, not counted as an exception) unless web links cover both the pull request and the deployment.
- A Bitbucket event listener cannot live in this app, because Forge does not allow Bitbucket workspace scopes together with Jira site scopes. Linked pull requests therefore come from the Jira development panel or remote links.
- Exporting a large sample (more than 20 changes) may approach the 25 second function limit. Running the checks is capped at 50 changes per call.
- The daily sweep checks at most 300 changes per run, newest first.
- The PDF uses the standard PDF fonts. Characters outside Western European alphabets (for example Polish ł, Cyrillic, Chinese) print as "?".
- The development panel is read through an internal Jira API. If Jira refuses it, the linked-change check says "not verifiable" unless remote links supply the pull request and deployment.
- `rovo:mcp` is in Preview. Behaviour may change.
- Source wording for ISO 27001 and SOC 2 is secondary. Check it against your licensed copy.

## Team

Built by [Hassan Nawaz Khan](https://github.com/Hassan1305) and [Bilal Walker](https://github.com/BilalWalker) for Atlassian Codegeist 2026.

## Licence

MIT. See [LICENSE](LICENSE).
