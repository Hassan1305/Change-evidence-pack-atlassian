# Judge setup

This guide gets Change Evidence Pack running on your own Jira site in about 15 minutes. All demo data is fake.

**[Watch the demo (5 min)](https://youtu.be/oFd66f42QUE)**

**[Install Change Evidence Pack](https://developer.atlassian.com/console/install/a1abef58-eb29-43ae-8a81-e48ae0b674c2?signature=AYABeMfHt0FgfruBOQL6SsJFQPUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBGw3KcW2uIuuTKasVp21T3wAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDMYmzW1QQZgXKNm44QIBEIA7dLVpuyNLlh8x2FRgra%2Fb0eUiMRe8pllk3wh%2FKgBB6WN61IRaSQHbbfivQpCZpP6Ola6gNo%2FWffTfvoIAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGZupMNtdD9dvBRlD8e0wlNAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMxZZjASURpiesiH22AgEQgDstW9UbPGN97TYk198WLFp9VvUDRP1qdQNQr227xBXQCtoR6c42jVVVqdk5%2BrItsDGdyvOE%2Fz8Sp0TLhQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAe3jkI7XfTp3vTrUokG3visAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzJ6E9FmVYz2CmJyggCARCAO%2BggJCuYiXzWkkP7RAPwPJZa27ZPrtM7sgO4QydE9k8kIj%2Bvx0G5lcobSITAWi702h2aFyU3xo2vpH7NAgAAAAAMAAAQAAAAAAAAAAAAAAAAAMtq7jOG%2BQ%2FTdKGRylf0Qf3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIgYoUojMgVKoI768yVu262GUQr89%2FLaMqEQO6rrym1EOinFxegl%2FaNhKdC41ixfG2iVKrV6h18W%2BJjF8G2P2R4dHE%3D&product=jira)**

## What you need

- A Jira Cloud site where you are a site admin. A free or developer site works.
- Jira Service Management on that site (the app reads JSM approval records).
- For optional seeding: an Atlassian API token for your account.
- To install from source instead of the link: Forge CLI 15 and Node 24.

## 1. Install the app

Using the link:

1. Open the [install link](https://developer.atlassian.com/console/install/a1abef58-eb29-43ae-8a81-e48ae0b674c2?signature=AYABeMfHt0FgfruBOQL6SsJFQPUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBGw3KcW2uIuuTKasVp21T3wAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDMYmzW1QQZgXKNm44QIBEIA7dLVpuyNLlh8x2FRgra%2Fb0eUiMRe8pllk3wh%2FKgBB6WN61IRaSQHbbfivQpCZpP6Ola6gNo%2FWffTfvoIAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGZupMNtdD9dvBRlD8e0wlNAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMxZZjASURpiesiH22AgEQgDstW9UbPGN97TYk198WLFp9VvUDRP1qdQNQr227xBXQCtoR6c42jVVVqdk5%2BrItsDGdyvOE%2Fz8Sp0TLhQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAe3jkI7XfTp3vTrUokG3visAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzJ6E9FmVYz2CmJyggCARCAO%2BggJCuYiXzWkkP7RAPwPJZa27ZPrtM7sgO4QydE9k8kIj%2Bvx0G5lcobSITAWi702h2aFyU3xo2vpH7NAgAAAAAMAAAQAAAAAAAAAAAAAAAAAMtq7jOG%2BQ%2FTdKGRylf0Qf3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIgYoUojMgVKoI768yVu262GUQr89%2FLaMqEQO6rrym1EOinFxegl%2FaNhKdC41ixfG2iVKrV6h18W%2BJjF8G2P2R4dHE%3D&product=jira).
2. Choose your site and select Jira as the product.
3. Accept the permissions. The scopes are listed in the README with the reason for each.

From source (alternative):

```
git clone https://github.com/Hassan1305/Change-evidence-pack-atlassian.git
cd Change-evidence-pack-atlassian
npm ci
forge login
forge register
forge deploy
forge install -p Jira
```

`forge register` is not needed with the install link. From source it is required, because it creates your own app id in `manifest.yml` and you cannot deploy to ours.

## 2. Create a JSM project with the Change work type

1. In Jira, go to Projects > Create project.
2. Choose Service management, then the IT service management template.
3. Name it "Payments Platform Changes" and use the key CHG. The template includes the Change work type.

Or use the script (see step 4).

## 3. Wire the approval steps in the change workflow

The app reads JSM approval records. They exist only if the workflow has approval steps.

1. Open the CHG project, then Project settings > Workflows (or Work types > Change > Workflow).
2. Edit the Change workflow.
3. Select the **Peer review** status. In the side panel choose Properties or Update approval.
4. Set the approvers field to **Change managers** (a new project starts with "Approvers").
5. Set the "approved" transition to **Approve** (this is the step people often miss).
6. Select the **CAB** status. Add or update the approval, and set the approvers field to **CAB**.
7. Publish the workflow.

Check: open a Change, move it to Peer review, and confirm an approval request appears with the Change managers. The seed script does not configure the workflow, so finish this step before seeding. The exact menu names vary a little between Jira versions, so verify in your workflow editor.

## 4. Optional: seed fake demo data

Skip this if you already have Change issues.

```
cp .env.example .env
# edit .env: JIRA_SITE, JIRA_EMAIL, JIRA_API_TOKEN
node --env-file=.env scripts/create-project.mjs
node --env-file=.env scripts/add-demo-agents.mjs   # only on Atlassian demo sites with sample users
node --env-file=.env scripts/seed.mjs --reset
```

Notes:

- `create-project.mjs` creates project CHG.
- `add-demo-agents.mjs` adds Atlassian sample users to the project role so they can be assignees. Do not run it on a real site.
- `seed.mjs --reset` deletes the issues in CHG (up to 100 per run), then creates 12 fake changes covering every check. **Never run it on a real project.**
- The seed script is written for an Atlassian demo site that has the standard sample users (Alana Grant, Mitch Davis and others). It also uses that site's issue type, request type, custom field and component values. On any other site use the quick test below.

Expected result. Jira assigns the keys: the ones below come from our demo site, where numbering started at CHG-18. In a new project it normally starts at CHG-1, so match the changes in order, not by key. The sampled keys differ too, because the sample is drawn from a hash of the keys.

| Change | Expected finding |
| --- | --- |
| CHG-18, 19, 20, 21 | Clean |
| CHG-22 | Emergency override, no approval, resolved |
| CHG-23 | No approval, still implementing |
| CHG-24 | Approver is the implementer |
| CHG-25 | No rollback plan |
| CHG-26 | No test plan (exception). Linked code and deployment shows "Not verifiable" when the app cannot read the development panel, listed under "need a manual check", not as an exception |
| CHG-27 | Scope changed after CAB approval |
| CHG-28 | Work started about 30 hours before approval |
| CHG-29 | Declined (skipped) |

### Quick test without seeding (any site)

1. In CHG, create a work item of type **Change** and choose a **Request type**, for example "Upgrade or change a managed system". Fill in **Test plan**, leave **Backout plan** empty, and assign it to yourself.
2. Open it and click the **Change evidence** button under the title. The panel appears below the details. Expected: "Approval recorded" and "Rollback plan recorded" are exceptions, and "Testing recorded" passes.
3. Open **Change Evidence Pack** in the project sidebar, set a period that includes today, and click **Build change list**. The checks run on the sample automatically.
4. Fill in **Backout plan** and reload the change. The rollback exception is gone.
5. Finish the approval steps in section 3, then create a **new** change (approvals are only requested on changes that enter Peer review after the workflow is published). Choose a request type and add yourself to **Change managers**. New changes start in Peer review, so click **Approve**. The approval appears in the panel with the approver and the time. If you are also the assignee, "Approver is not the implementer" is reported as an exception, which is correct.

## 5. Enable MCP (optional, Preview)

1. Go to Jira Settings > Apps > Connected apps (or admin.atlassian.com > Apps).
2. Open Change Evidence Pack > Details.
3. Turn on **Expose tools to MCP-compatible apps**.
4. The MCP URL for the hosted demo app is `https://mcp.atlassian.com/forge/a1abef58-eb29-43ae-8a81-e48ae0b674c2`. If you installed a copy built from source, the URL contains your own app id. Verify in the app details.
5. Example with Claude Code:

```
claude mcp add --transport http change-evidence https://mcp.atlassian.com/forge/a1abef58-eb29-43ae-8a81-e48ae0b674c2
```

Then run `/mcp` in Claude Code and authenticate (OAuth 2.1). Ask: "Which changes in Q4 2026 for project CHG had no approval?" Expected: CHG-22 and CHG-23.

## 6. Connect the Teamwork Graph connector (optional)

1. Go to Connected apps > Change Evidence Pack > Connections.
2. Choose Connect, then Install.
3. Open Jira, trigger an update on a Change, or click "Remind owners now" on the project page. The sweep pushes the documents.
4. In Rovo Search, look for the source "Change Evidence Pack". Search "Change evidence: CHG-24".

Documents can take a few minutes to appear.

## 7. Two-minute tour

1. Open the CHG project, then **Change Evidence Pack** in the sidebar.
2. Set the period 2026-10-01 to 2026-12-31, standard SOC 2 CC8.1, sample size 5, seed `Q4-2026`. Click **Build change list**. Expected with the demo site keys: CHG-18, 22, 27, 24, 23. Read the rule sentence.
3. Click **Run checks on all**. Note CHG-22 to CHG-28 with the control labels.
4. Open **CHG-24** and look at the **Change evidence** panel. See both approval steps, the timeline, and the failed check "Approver is not the implementer".
5. Back on the project page, click **Export pack**. A new Task (label `evidence-pack`) appears with the PDF attached. Open it (about 10 pages for 5 changes).
6. Click **Remind owners now**. After a few seconds, open CHG-25 and see the comment mentioning the assignee with the control and the fix. A second click does not repeat it for 7 days.
7. Open Rovo chat, choose **Change Evidence Auditor**, and ask: "Who approved CHG-24 and when? Any concerns?" Expected: both approval steps and the segregation of duties concern.

## Troubleshooting

- **Panel does not show:** it appears only on the Change issue type.
- **No approvals in evidence:** the workflow approval steps are not wired (step 3).
- **Reminder comments missing:** the same check is not repeated within 7 days. Without an assignee, the requester is mentioned.
- **No pull requests shown:** the seed data uses remote links. On your own data, link PRs through the development panel or add web links.
- **Large export times out:** keep the sample at 20 or fewer.
