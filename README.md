# Change Evidence Pack

A Forge app for Jira Service Management that builds the whole audit evidence pack for sampled change requests, checks it automatically, and keeps it complete during the quarter. Built for Atlassian Codegeist 2026, category Specialized Industries (finance and regulated teams).

- Install link: INSTALL_LINK_TBD
- Demo video: YOUTUBE_LINK_TBD
- Judge setup: [docs/judge-setup.md](docs/judge-setup.md)

## The problem

Auditors for ISO 27001, SOC 2 and DORA sample changes, for example 20 from a quarter, and ask for full evidence on each one. Who requested it, who approved it and when, who implemented it, what was tested, how to roll back, and which code and deployment it maps to. Teams spend days on screenshots and CSV exports.

The Atlassian Community thread ["How do you prepare change management evidence from Jira for ..."](https://community.atlassian.com/forums/Jira-questions/How-do-you-prepare-change-management-evidence-from-Jira-for/qaq-p/3268057) has 15 replies and no whole solution. Existing Marketplace apps each cover one slice (history, approvals, checklists, exports). Nothing builds the full pack, checks it, and flags gaps.

## What the app does

1. **Project page "Change Evidence Pack".** Pick a period, a standard (ISO 27001 A.8.32, SOC 2 CC8.1, DORA Art. 9(4)(e)), a sample size and a seed. The app lists all Change issues created in the period and draws a reproducible sample: it ranks `sha256("<seed>:<key>")` ascending and takes the first N. The rule is shown in plain words so an auditor can re-run it.
2. **Issue panel "Change evidence".** On each Change issue: who requested, approved and implemented it (with timestamps), structured JSM approval records (step, approver, decision, requested, decided), an ordered timeline merged from the changelog, approvals, comments and recorded start/finish, linked pull requests and deployments, the implementation, test and rollback plans, and check results.
3. **Seven automatic checks**, each labelled with the controls it supports:
   - Approval recorded
   - Approval before work started (60 second tolerance, because Jira date-time fields have minute precision)
   - Approver is not the implementer
   - Approval still valid after scope changes (description, summary, Implementation plan, Change type or Change risk edited after the last approval)
   - Testing recorded (Test plan field)
   - Rollback plan recorded (Backout plan field, DORA RTS Art. 17(1)(e))
   - Code change and deployment linked (completed changes only)

   Declined and Canceled changes are skipped. An exceptions list on the project page covers the sample or the whole population.
4. **PDF export.** Built with pdf-lib: cover and plain-language summary, exceptions first, control mapping with quoted wording and sources, then one section per sampled change. The PDF is attached to a new "Evidence pack" Task in the project (label `evidence-pack`), so the pack itself stays in the audit trail.
5. **Rovo agent "Change Evidence Auditor".** Five actions: `list-changes-in-period`, `find-change-exceptions` (optional `checkId`), `get-change-evidence`, `draw-audit-sample`, `describe-controls`. Example: "Which changes in Q4 2026 for project CHG had no approval?" returns CHG-22 and CHG-23 with the controls.
6. **Continuous collection.** A daily scheduled trigger, a trigger on `avi:jira:updated:issue` (Change issues) and a "Remind owners now" button. The button runs through the Forge async events queue (consumer timeout 600 seconds), stores the result in KVS and the page polls it. The app posts one comment per missing item that mentions the assignee, with the control label and a concrete fix. It repeats a given check on a given change at most once per 7 days (issue property `change-evidence-pack`). A nudge arrives within about 8 seconds of an update.
7. **MCP server (rovo:mcp, Preview).** The same five actions as MCP tools, so tools such as Claude Code can ask audit questions. OAuth 2.1. A site admin must enable "Expose tools to MCP-compatible apps" for the app.
8. **Teamwork Graph connector.** Pushes each change's evidence record and each exported pack as `atlassian:document` into Teamwork Graph during the sweep, on change update and on export. Rovo Search then shows a "Change Evidence Pack" source, for example "Change evidence: CHG-24".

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

```
manifest.yml                  Forge modules, scopes, runtime
src/index.js                  Exports every function handler
src/controls.js               Control wording, sources, labels
src/checks.js                 The seven checks (pure functions over an evidence record)
src/sampling.js               SHA-256 reproducible sampling and the rule sentence
src/adf.js                    Atlassian Document Format to text
src/jira/client.js            Jira REST client (as user or as app)
src/jira/changes.js           Lists Change issues in a period
src/jira/fields.js            Resolves custom field ids by name
src/jira/evidence.js          Builds one evidence record (people, approvals, timeline, plans)
src/jira/links.js             Pull requests and deployments from the dev panel and remote links
src/pdf/pack.js               PDF export and attaching it to an Evidence pack Task
src/resolvers/index.js        Backend for the project page and the issue panel
src/frontend/index.jsx        Project page UI (UI Kit)
src/frontend/evidence.jsx     Issue panel UI (UI Kit)
src/agent/actions.js          Five actions used by the Rovo agent and MCP
src/reminders.js              Sweep, comments, 7 day cooldown
src/queue.js                  Async queue for "Remind owners now"
src/triggers.js               Scheduled and issue-updated handlers
src/graph/sync.js             Teamwork Graph connector and document sync
scripts/                      Demo project and fake data seeding
docs/                         Judge setup, demo script, submission text, controls, Marketplace checklist
```

## Setup

Short version. The step-by-step guide is in [docs/judge-setup.md](docs/judge-setup.md).

Judges with an install link: open INSTALL_LINK_TBD, choose a Jira site, then follow the judge guide to wire approvals and (optionally) seed demo data.

Developers on their own dev site (Forge CLI 15, Node 24):

```
npm install
forge login
forge register        # only if you are not using the existing app id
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

`--reset` deletes every CHG issue first.

## Security and data notes

- All demo data is fake. People are Atlassian sample users. Bitbucket URLs are fictional (`example-payments`).
- No external AI key and no external service. The agent runs on Atlassian Rovo, the checks are plain code.
- Eligible for Runs on Atlassian. The app declares no egress.
- The `.env` file used by the scripts is gitignored. Use a throwaway API token on a dev site.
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
- A Bitbucket event listener cannot live in this app, because Forge does not allow Bitbucket workspace scopes together with Jira site scopes. Linked pull requests therefore come from the Jira development panel or remote links.
- Exporting a large sample (more than 20 changes) may approach the 25 second function limit.
- `rovo:mcp` is in Preview. Behaviour may change.
- Source wording for ISO 27001 and SOC 2 is secondary. Check it against your licensed copy.

## Licence

MIT. See `license` in `package.json`.
