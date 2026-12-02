export default function Guide() {
  return (
    <div className="guide">
      <h1>How to read this</h1>
      <p className="lead">New to data protection? Read <a href="/start">Start here</a> first: it explains every term in plain English. This page is a key to every screen. The app follows the DPDPA Implementation Playbook; part references (C.2, E.1 and so on) point to the playbook section a rule comes from.</p>

      <div className="panel">
        <strong>The workflow in one line:</strong> scope the client → map the register → reconcile it → test obligations and controls → read the gaps → fix in order of score.
        <ol className="small" style={{ marginBottom: 0 }}>
          <li><a href="#scoping">Scoping</a> decides which add-on modules (overlays) apply.</li>
          <li><a href="#register">Register</a> records where personal data comes from, goes to and sits.</li>
          <li>The <a href="#gate">Phase 3 gate</a> stays shut until every flow is checked against the client's own records.</li>
          <li><a href="#testing">Testing</a> and <a href="#controls">Controls</a> record results with evidence.</li>
          <li>The <a href="#gaps">gap register</a> is generated from those results and scored.</li>
        </ol>
      </div>

      <h2 id="dashboard">Dashboard</h2>
      <p>The sidebar follows the order of an engagement: <strong>1 Set up</strong>, <strong>2 Map</strong>, <strong>3 Assess</strong>, <strong>4 Results</strong>. Each stage shows ✓ done, ● in progress or ○ not started, with a one-line note. <strong>Next steps</strong> at the top of the dashboard lists what to do now, most pressing first, each linking to where it's done.</p>
      <ul>
        <li><strong>Gap counts</strong> by band (Critical, High, Medium, Low). Click one to see those gaps.</li>
        <li><strong>Phase 3 gate</strong>: open or blocked, and what is blocking it.</li>
        <li><strong>Assessment coverage</strong>: how many tests that apply have no result yet, and how many obligations are met on paper but held open by a weak control.</li>
        <li><strong>Scoping checks</strong>: where what the client declared at scoping does not match what the register shows.</li>
      </ul>

      <h2 id="scoping">Scoping (Part B)</h2>
      <p>Sixteen factual questions asked at the start. Answers switch on <strong>overlays</strong>: add-on modules for things like children's data, health data or cross-border transfers. Each active overlay shows the answer that switched it on.</p>
      <ul>
        <li><strong>"Unknown"</strong> switches the children's module on (it applies unless ruled out). For other modules it only flags them to confirm in discovery.</li>
        <li><strong>Drafts</strong>: answers are kept on every save. Overlays only change once every question is answered.</li>
      </ul>

      <h2 id="profile">Client profile and engagements</h2>
      <p>Each client is a separate engagement. <strong>Client profile</strong> holds the display name, legal name, CIN, address, sector, DPO, engagement team and dates; every change is logged. On <strong>Engagements</strong> you can start, open, archive and restore engagements. Archived ones leave the sidebar. Only the partner can delete, only once archived, and the file is moved aside rather than erased.</p>

      <h2 id="register">Register (Part D)</h2>
      <p>The register opens <strong>by activity</strong>: each processing activity with its flows underneath and an "Add flow" button. An activity's data categories, silos and systems are worked out from its flows, so they are recorded once. Flows recorded before their purpose is settled sit in <strong>Not yet assigned</strong> and block Phase 3 until each is assigned. <strong>All flows</strong> lists every flow in one table for reconciliation.</p>
      <table className="key"><tbody>
        <tr><th>Processing activity</th><td>One purpose (e.g. payroll). This is what the law is tested against.</td></tr>
        <tr><th>Flow</th><td>One movement of personal data into, within or out of a silo. Every flow belongs to one activity.</td></tr>
        <tr><th>System</th><td>Where the data sits (database, SaaS tool). Security controls are tested here. Only the technical reviewer edits systems.</td></tr>
        <tr><th>Counterparty</th><td>Anyone outside the organisation: processors, other fiduciaries, authorities, group entities.</td></tr>
      </tbody></table>
      <p className="small"><strong>Flow types</strong> (C.2): 1a in from the person · 1b in from a third party · 2 in from another silo · 3a out to a processor · 3b out to another fiduciary · 3c to government or under legal obligation · 3d cross-border · 4 out to another silo · 6 where people send rights requests, complaints or consent withdrawals. (Type 5, retention and erasure, was retired in v0.12: retention is recorded on the processing activity, with a flow noting only an exception such as backups.)</p>
      <p className="small"><strong>Validation</strong>: <em>silo-reported</em> (what the department said), <em>reconciled</em> (checked against IT inventory, vendor payments, live forms and contracts), <em>unmatched</em> (did not check out; recorded as a finding). Editing a flow resets it to silo-reported.</p>

      <h2 id="gate">Phase 3 gate</h2>
      <p>Testing should not start on an unchecked map. The gate is <strong>blocked</strong> while any flow is silo-reported or any system has no confirmed data classification. <strong>Red flags</strong> (an activity with no system, a system with no purpose, no lawful basis) don't block the gate; they are findings in their own right.</p>

      <h2 id="obligations">Obligations view</h2>
      <p>The whole Act, one row per obligation, for this client. Rows that don't apply are greyed out with the reason, so it's visible that nothing was skipped.</p>
      <table className="key"><tbody>
        <tr><th>Once, company-wide</th><td>Tested once for the organisation: security policy, breach response, rights requests, grievances, SDF duties, consent manager, records, contact point.</td></tr>
        <tr><th>Per activity</th><td>Tested for each processing activity it applies to: notice, consent, withdrawal, legitimate use, accuracy, retention, children's data, processors, cross-border.</td></tr>
        <tr><th><span className="state state-gap">Gap</span></th><td>Not met, partially met or unknown somewhere it applies.</td></tr>
        <tr><th><span className="state state-met">Met</span></th><td>Met everywhere it applies. "Held open" means a paired technical control is still below target.</td></tr>
        <tr><th><span className="state state-untested">Not tested / partly tested</span></th><td>No result yet for some or all of the places it applies.</td></tr>
        <tr><th>Unsettled</th><td>A known grey area in the law. Record the reading you adopt as an open question.</td></tr>
      </tbody></table>

      <h2 id="silos">Silo view</h2>
      <p>For each department: the activities and flows it runs, the obligations attached to them, and the gaps on its activities and systems. Hand this to a department head. Company-wide duties are run centrally and shown on the obligations view.</p>

      <h2 id="sector">Sector rules</h2>
      <p>Rules from sector regulators (RBI, SEBI, IRDAI, health regulators, UIDAI, TRAI/DoT, CERT-In), imported from the intake sheet. A rule applies when one of its overlays is on: <strong>sector overlays</strong> switch on from the client's licences (scoping B17), <strong>activity overlays</strong> from what it does in any sector, such as using Aadhaar or sending commercial SMS (B18). Core rules, such as CERT-In incident reporting, apply to everyone. From library v1.3.0 a rule can also name the licences it binds (e.g. investment adviser only): it then applies only to clients holding one of them, so an adviser is not asked to test AIF or KRA rules. From v1.4.0, rules for a particular business (digital lending, microfinance, credit cards, payment apps, account aggregator data sharing, Aadhaar, promotional SMS) apply only if the client does it (scoping B19, or B18 for Aadhaar and SMS) and only to the processing activities tagged with it in the register. Rules with no "last verified" date are left out until someone verifies them, unless the partner includes them on the Sector rules page.</p>
      <ul>
        <li>A rule is tested once for the company, per activity, or per system, as the sheet says. Per-system rules are recorded by the technical reviewer.</li>
        <li>Every activity or system is in scope until a reviewer marks it <strong>not applicable</strong>, with a reason that is logged. Rules can't be skipped silently.</li>
        <li><strong>Register hints</strong> point at facts already recorded: copies held outside India for a storage rule, an activity on a ground other than consent where the rule expects consent, or an activity's retention that falls short of a rule's minimum or runs past its maximum. They inform the result; they don't decide it.</li>
        <li><strong>Stricter / same / tension</strong> says how the rule relates to the DPDPA obligation it overlaps. Where a rule is stricter, the client meets the stricter one. Tension goes to an open question.</li>
        <li>Rules marked <strong>draft</strong> or <strong>recommendation</strong> give advisory gaps, left out of the risk counts. A rule not verified in 180 days is flagged.</li>
      </ul>

      <h2 id="assess">Assessment</h2>
      <p><strong>Assessment</strong> lists every subject: the company as a whole, each processing activity and each system, with progress for each. Open one and every test that applies to it is on that page: DPDPA obligations, sector rules and, for systems, technical controls. Record each in place; <strong>Next</strong> takes you to the following subject. Systems are recorded by the technical reviewer. The obligations overview, sector rules overview and controls grid show the same results across subjects.</p>

      <h2 id="testing">Recording a result</h2>
      <p>Where results are recorded. Choose a status and, ideally, attach evidence by reference (where the artefact is kept; the app never stores the file).</p>
      <table className="key"><tbody>
        <tr><th>Tier 1</th><td>System-generated record: configuration export, log, ticket, access listing. Strongest.</td></tr>
        <tr><th>Tier 2</th><td>Executed document: signed contract, approved policy, minutes.</td></tr>
        <tr><th>Tier 3</th><td>Walkthrough: one case traced in front of the reviewer.</td></tr>
        <tr><th>Tier 4</th><td>Client statement: email, questionnaire, interview. Can open an issue, never close one.</td></tr>
      </tbody></table>
      <p className="small">A result of met or partially met with only tier 4 evidence (or none) is counted as <strong>not met</strong>.</p>

      <h2 id="controls">Controls grid</h2>
      <p>Every system against every technical control (DP-T01 to DP-T22). A cell reads <strong>score/target</strong>: "2/3" means scored 2 against a target of 3. "–/3" means not tested yet.</p>
      <div className="legend">
        <span className="l-ok">at or above target</span><span className="l-near">score 3, one below target</span>
        <span className="l-bad">score 2 or below, under target</span><span className="l-un">not tested</span><span className="l-na">does not apply to this system</span>
      </div>
      <table className="key"><tbody>
        <tr><th>0 Absent</th><td>Nothing produced after a documented request.</td></tr>
        <tr><th>1 Ad hoc</th><td>Done informally, no record.</td></tr>
        <tr><th>2 Documented</th><td>Written procedure or setting exists, but coverage has gaps.</td></tr>
        <tr><th>3 Operating</th><td>Working across all systems in scope, with records produced.</td></tr>
        <tr><th>4 Monitored</th><td>Failures are detected, alerted and closed.</td></tr>
      </tbody></table>
      <p className="small"><strong>*</strong> after a score means the recorded score was reduced by the evidence cap: no evidence caps at 0, tier 4 at 1, tier 2 or 3 at 2; tier 1 is needed for 3 or 4. <strong>Targets</strong> are higher for systems holding children's, financial, health, biometric or government ID data, and some overlays raise them further.</p>

      <h2 id="gaps">Gap register</h2>
      <p>Generated from results; nothing is typed in. Each gap is scored <strong>likelihood × impact</strong>, each from 1 to 4. Open "Why this score" on any row to see the reasoning.</p>
      <p>Before the register is final, the team holds the <a href="/workshop">scoring workshop</a>: it goes through each gap with its finding and evidence, and sets an escalator where the impact is worse than the base score shows (data actually exposed; a failure across a whole channel). Each escalator needs a reason; the partner signs the workshop off.</p>
      <table className="key"><tbody>
        <tr><th>Likelihood</th><td>From the obligation status and the weakest paired control: 1 remote, 2 possible, 3 likely, 4 almost certain (obligation not met and a control absent, or status unknown).</td></tr>
        <tr><th>Impact</th><td>From the data: 1 business contacts only and small, 2 ordinary personal data, 3 financial, health, biometric or government ID, 4 children's data. Raised by escalators.</td></tr>
        <tr><th>Escalators</th><td>Processor with no contract (to 3); failure across a whole channel (to 3); data exposed to an unauthorised party (to 4); systemic, meaning an obligation failing for every activity it applies to (to 4).</td></tr>
        <tr><th><span className="band-Critical">Critical 12–16</span></th><td>Tell the client's governing body; interim mitigation before the report; fix in 0–30 days.</td></tr>
        <tr><th><span className="band-High">High 8–11</span></th><td>Owner at the scoring workshop; 30–90 days.</td></tr>
        <tr><th><span className="band-Medium">Medium 4–7</span></th><td>Scheduled with a named owner; 90–180 days.</td></tr>
        <tr><th><span className="band-Low">Low 1–3</span></th><td>Accepted and reviewed at reassessment; 180–365 days.</td></tr>
        <tr><th>Adjust impact</th><td>On each gap, the engagement team can mark a channel-wide failure or an unauthorised exposure. The impact and "why this score" update, and the change is logged.</td></tr>
        <tr><th>Provisional</th><td>A paired control hasn't been tested, so the score may move.</td></tr>
        <tr><th>Held open</th><td>An obligation met on paper whose paired control is below target. The gap is recorded against the control.</td></tr>
      </tbody></table>

      <h2 id="questions">Open questions</h2>
      <p>For anything not yet certain: an unsettled reading of the law, a fact the client hasn't confirmed, or a decision the client hasn't made. Each records the <strong>assumption</strong> scoring uses meanwhile. Gaps linked to an open question say so. Legal interpretation questions are resolved by the partner. When one is resolved, recheck the linked gaps.</p>

      <h2 id="roles">Roles</h2>
      <table className="key"><tbody>
        <tr><th>Partner</th><td>Accountable; signs off scope, register and roadmap; resolves legal interpretation questions.</td></tr>
        <tr><th>Associate</th><td>Interviews, flow records, obligation testing.</td></tr>
        <tr><th>Technical reviewer</th><td>System records and every technical control score. Nobody else can set or raise those.</td></tr>
        <tr><th>Engagement manager</th><td>Register integrity and consistent scoring.</td></tr>
        <tr><th>Client lead</th><td>Confirms facts and produces evidence; does not record test results.</td></tr>
      </tbody></table>
      <p className="muted small">Choose your name under "Working as" in the sidebar; your role comes from the engagement team on the client profile. Admins keep the team list on the <a href="/team">Team</a> page, which also shows exactly what each role can do. There's no sign-in yet, so this is honour-based on a shared computer. Every change is recorded in the change log with the person's name and role.</p>
    </div>
  );
}
