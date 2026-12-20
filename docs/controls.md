# Control references

Wording below is copied from `src/controls.js` (verified 2026-11-07). The PDF export prints the same text and source labels.

## Primary and secondary sources

- **Primary:** the official legal text. DORA and the DORA RTS are quoted verbatim from EUR-Lex.
- **Secondary:** ISO/IEC 27001:2022 is paywalled and the AICPA Trust Services Criteria PDF is behind a login. The wording comes from reputable sites that reproduce it. Check against your licensed copy before relying on it in an audit.

## ISO/IEC 27001:2022 A.8.32 Change management

- Status: secondary
- Source: Secondary (ISMS.online, UpGuard reproduce Annex A); ISO text is paywalled
- URL: https://www.isms.online/iso-27001/annex-a-2022/8-32-change-management-2022/

> Changes to information processing facilities and information systems shall be subject to change management procedures.

## SOC 2 CC8.1 Change management

Standard: SOC 2 (AICPA TSC 2017, 2022 points of focus)

- Status: secondary
- Source: Secondary (Cyberday reproduces the criterion); AICPA PDF is behind a login
- URL: https://www.cyberday.ai/requirement/soc-2-cc8-1-change-management-procedures

> The entity authorizes, designs, develops or acquires, configures, documents, tests, approves, and implements changes to infrastructure, data, software, and procedures to meet its objectives.

## DORA Art. 9(4)(e) ICT change management

Standard: DORA, Regulation (EU) 2022/2554

- Status: primary
- Source: Primary (EUR-Lex)
- URL: https://eur-lex.europa.eu/eli/reg/2022/2554/oj

> implement documented policies, procedures and controls for ICT change management ... in order to ensure that all changes to ICT systems are recorded, tested, assessed, approved, implemented and verified in a controlled manner;

## DORA RTS Art. 17(1)(e) ICT change management

Standard: DORA RTS, Delegated Regulation (EU) 2024/1774

- Status: primary
- Source: Primary (EUR-Lex)
- URL: https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj

> the identification of fall-back procedures and responsibilities, including procedures and responsibilities for aborting changes or recovering from changes not successfully implemented;

## Check to control mapping

| Check (id) | Controls | Evidence that satisfies it |
| --- | --- | --- |
| Approval recorded (`no-approval`) | ISO 27001 A.8.32, SOC 2 CC8.1, DORA Art. 9(4)(e) | At least one JSM approval record with decision "approved", no step that was declined and not approved afterwards, and no step still pending once work has started. An emergency override does not count. |
| Approval before work started (`approval-after-work-started`) | ISO 27001 A.8.32, SOC 2 CC8.1, DORA Art. 9(4)(e) | Every approval completed before the recorded start date, or before the move to an implementing status. 60 second tolerance. |
| Approver is not the implementer (`approver-is-implementer`) | ISO 27001 A.8.32, SOC 2 CC8.1, DORA Art. 9(4)(e) | No approver with decision "approved" is the assigned implementer. |
| Approval still valid after scope changes (`stale-approval`) | ISO 27001 A.8.32, SOC 2 CC8.1, DORA Art. 9(4)(e) | No edit to description, summary, Implementation plan, Change type or Change risk after the last approval. |
| Testing recorded (`no-test-plan`) | ISO 27001 A.8.32, SOC 2 CC8.1, DORA Art. 9(4)(e) | The Test plan field has text. |
| Rollback plan recorded (`no-rollback-plan`) | ISO 27001 A.8.32, SOC 2 CC8.1, DORA RTS Art. 17(1)(e) | The Backout plan field has text. |
| Code change and deployment linked (`no-linked-change`) | ISO 27001 A.8.32, SOC 2 CC8.1, DORA Art. 9(4)(e) | At least one pull request or commit and one deployment linked (development panel or remote link). Applies to completed changes only. Reported as "not verifiable" when a link is missing and the development panel or remote links could not be read. |

Notes:

- Declined and Canceled changes are marked "not implemented" and pass all checks.
- A check that does not apply (for example approval order when there is no approval) is shown as passed with "Not applicable". The missing approval is reported by the first check.
- The checks are evidence aids. They do not replace the auditor's judgement.
