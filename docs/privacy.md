# Privacy policy: Change Evidence Pack

Last updated: 8 November 2026

Change Evidence Pack is an Atlassian Forge app. It runs entirely on Atlassian infrastructure and makes no network calls outside Atlassian.

## What the app reads

- Jira work items of type Change in projects where it is installed: fields, changelog, comments, remote links, development panel data.
- Jira Service Management approval records for those work items.
- Jira user display names and account ids for requesters, approvers and assignees.

## What the app writes

- Comments on Change work items when evidence is missing (reminders).
- An issue property named `change-evidence-pack` on Change work items, holding the time of the last reminder per check.
- A Task work item per exported pack, with the PDF attached.
- Documents in the Atlassian Teamwork Graph, one per Change work item and one per exported pack, when a site admin has connected the Teamwork Graph connector. These are visible to everyone in the site.

## What the app stores

- Forge Key Value Store: the Teamwork Graph connection id and the result of the last reminder sweep. No user content is stored outside Jira.

## What the app does not do

- It does not send data to any third party service.
- It does not use any external AI service. Rovo features run on Atlassian.
- It does not store email addresses, passwords or tokens.

## Data deletion

- Uninstalling the app removes its Forge storage.
- Disconnecting the Teamwork Graph connector removes the ingested documents (handled by Atlassian).
- Comments, issue properties, attachments and pack work items remain in Jira under your control.

## Contact

Open an issue at https://github.com/Hassan1305/Change-evidence-pack-atlassian/issues
