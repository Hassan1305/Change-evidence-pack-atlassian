---
name: change-evidence-auditor
description: Answer change management audit questions (ISO 27001 A.8.32, SOC 2 CC8.1, DORA Art. 9(4)(e)) from Jira Service Management using the Change Evidence Pack MCP tools. Use when asked which changes had no approval, who approved a change and when, whether a change has a test or rollback plan, or to draw an audit sample.
---

# Change Evidence Auditor

Use this skill with the Change Evidence Pack MCP server. Connect it first:

```
claude mcp add --transport http change-evidence https://mcp.atlassian.com/forge/a1abef58-eb29-43ae-8a81-e48ae0b674c2
```

Then run `/mcp` and authenticate. The site admin must have enabled "Expose tools to MCP-compatible apps" for the app in Atlassian admin, Connected apps.

## Tools

| Tool | Use it for | Inputs |
| --- | --- | --- |
| `list-changes-in-period` | Every Change work item raised in a period | `projectKey`, `start`, `end` (YYYY-MM-DD) |
| `find-change-exceptions` | Changes that fail a check: no approval, approval after work started, approver is implementer, stale approval, no test plan, no rollback plan, no linked change | `projectKey`, `start`, `end`, optional `checkId` |
| `get-change-evidence` | One change: who requested, approved and implemented it, approval records, plans, check results, timeline, linked code | `issueKey` |
| `draw-audit-sample` | Reproducible sample by SHA-256 ranking with a seed | `projectKey`, `start`, `end`, `sampleSize`, `seed` |
| `describe-controls` | Control wording and sources | none |

`checkId` values: `no-approval`, `approval-after-work-started`, `approver-is-implementer`, `stale-approval`, `no-test-plan`, `no-rollback-plan`, `no-linked-change`.

## How to answer

1. Convert periods to ISO dates. Q1 is 01-01 to 03-31, Q2 is 04-01 to 06-30, Q3 is 07-01 to 09-30, Q4 is 10-01 to 12-31. If the year is missing, use the current year.
2. Ask for the project key once if it is not given. Keys look like `CHG`.
3. When the question names a kind of problem, pass it as `checkId` so only that check is reported.
4. Report exceptions first, then the clean changes. For each exception give the change key, what is missing, and the control label returned by the tool.
5. Quote approvals as records: step, approver, decision, time. Say plainly when there is no approval record, or when an emergency override bypassed approval.
6. Never invent change keys, people, dates or approvals. Only report what the tools return.

## Examples

- "Which Q3 changes in CHG had no approval?" → `find-change-exceptions` with `checkId: no-approval`.
- "Who approved CHG-24 and when?" → `get-change-evidence` with `issueKey: CHG-24`, then list the approval records.
- "Draw 10 changes for Q4 with seed Q4-2026" → `draw-audit-sample`, then state the rule the tool returns so the auditor can reproduce it.
