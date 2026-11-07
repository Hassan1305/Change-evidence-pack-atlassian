// Control references used to label each check. Wording verified on 2026-11-07.
//
// DORA text is quoted verbatim from EUR-Lex (primary source). ISO/IEC 27001:2022 and the AICPA
// Trust Services Criteria are paywalled or gated, so their wording comes from reputable secondary
// sources that reproduce the control text; the "source" field says which.
export const CONTROLS = {
  iso27001: {
    standard: 'ISO/IEC 27001:2022',
    id: 'A.8.32',
    title: 'Change management',
    text: 'Changes to information processing facilities and information systems shall be subject to change management procedures.',
    source: 'Secondary (ISMS.online, UpGuard reproduce Annex A); ISO text is paywalled',
    url: 'https://www.isms.online/iso-27001/annex-a-2022/8-32-change-management-2022/',
  },
  soc2: {
    standard: 'SOC 2 (AICPA TSC 2017, 2022 points of focus)',
    id: 'CC8.1',
    title: 'Change management',
    text: 'The entity authorizes, designs, develops or acquires, configures, documents, tests, approves, and implements changes to infrastructure, data, software, and procedures to meet its objectives.',
    source: 'Secondary (Cyberday reproduces the criterion); AICPA PDF is behind a login',
    url: 'https://www.cyberday.ai/requirement/soc-2-cc8-1-change-management-procedures',
  },
  dora: {
    standard: 'DORA, Regulation (EU) 2022/2554',
    id: 'Art. 9(4)(e)',
    title: 'ICT change management',
    text: 'implement documented policies, procedures and controls for ICT change management ... in order to ensure that all changes to ICT systems are recorded, tested, assessed, approved, implemented and verified in a controlled manner;',
    source: 'Primary (EUR-Lex)',
    url: 'https://eur-lex.europa.eu/eli/reg/2022/2554/oj',
  },
  doraRts: {
    standard: 'DORA RTS, Delegated Regulation (EU) 2024/1774',
    id: 'Art. 17(1)(e)',
    title: 'ICT change management',
    text: 'the identification of fall-back procedures and responsibilities, including procedures and responsibilities for aborting changes or recovering from changes not successfully implemented;',
    source: 'Primary (EUR-Lex)',
    url: 'https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj',
  },
};

// Short labels for the UI, e.g. "ISO 27001 A.8.32".
export function controlLabel(key) {
  const c = CONTROLS[key];
  const short = { iso27001: 'ISO 27001', soc2: 'SOC 2', dora: 'DORA', doraRts: 'DORA RTS' }[key];
  return `${short} ${c.id}`;
}
