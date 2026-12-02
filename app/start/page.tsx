// Plain-English guide for people with no legal or technical background.
// One running example (a café chain) is used throughout so the ideas connect.

const GLOSSARY: [string, string, string][] = [
  ["Activity (processing activity)", "One reason the company uses people's information. Everything the law asks is checked per reason.", "\"Running the loyalty programme\" is one activity. \"Paying staff\" is another."],
  ["Advisory", "A gap against a rule that is only a draft or a recommendation. Worth fixing, but not counted in the risk totals.", ""],
  ["Assumption", "What we treat as true while a question is still open, so work can continue.", "\"We assume the app vendor stores data in India until they confirm.\""],
  ["Breach", "Personal information reaching someone who shouldn't have it, or being lost or changed by mistake. The law says the company must tell the Data Protection Board and the people affected.", "A laptop with the customer list is stolen."],
  ["CERT-In", "India's government cyber-security agency. It has its own rules, such as reporting cyber incidents quickly and keeping system logs.", ""],
  ["Change log", "A record of every change anyone made in this tool, with who and when.", ""],
  ["Checked (a flow)", "We confirmed the flow really happens by comparing it with the company's own records: its list of IT systems, vendor payments, website forms and contracts.", "The café says it sends emails through a mailing tool; we find the tool on its vendor payment list."],
  ["Children's data", "Information about anyone under 18. It needs a parent's verifiable consent and extra care; tracking children and targeting ads at them is not allowed.", ""],
  ["Consent", "The person's clear yes to a specific use of their information, given freely after being told what it's for. They must be able to take it back as easily as they gave it.", "A tick-box, not pre-ticked, saying \"Send me offers by email\"."],
  ["Control (technical control)", "A safeguard in the company's IT that protects information: locks, logs, backups and so on. Checked system by system by the technical reviewer.", "Encrypting the loyalty database so a stolen copy can't be read."],
  ["Counterparty", "Any organisation outside the company that information goes to or comes from.", "The mailing tool provider, the payroll company, the tax department."],
  ["Cross-border transfer", "Sending information to, or storing it in, another country. Some sectors must keep certain data in India.", "Customer emails kept on a server in Singapore."],
  ["Data principal", "The person the information is about. The law's word for customers, employees, app users and so on.", "A loyalty member, a barista."],
  ["Data fiduciary", "The company that decides why and how information is used. It is responsible under the law. Here, that's the client.", "Chai & Co."],
  ["DPDPA", "The Digital Personal Data Protection Act, 2023: India's law on how organisations must handle people's personal information. The DPDP Rules, 2025 fill in the detail.", ""],
  ["Engagement", "One client's project in this tool. Each client is kept separate.", ""],
  ["Escalator", "Something that makes a gap more serious than the data alone suggests, such as data already exposed to the wrong people.", ""],
  ["Evidence", "Proof that something is really in place. We record where it is kept, not the file itself.", "A screenshot of the privacy notice, a signed contract, a system log."],
  ["Evidence tier", "How strong the proof is. Tier 1, a record produced by a system, is strongest. Tier 4, someone simply saying so, can never prove that something is done.", ""],
  ["Flow", "One movement of personal information: coming into the company, moving between its teams, going out to someone else, or being kept and later deleted.", "\"Customer phone number collected at the counter\" is one flow. \"Phone numbers sent to the SMS vendor\" is another."],
  ["Gap", "Something the law or a rule requires that isn't fully in place yet. Every gap gets a score so the most serious are fixed first.", ""],
  ["Grievance", "A complaint from a person about how their information was handled. The company must have a way to receive and answer these.", ""],
  ["Impact", "How much harm a gap could cause, from 1 (little) to 4 (severe). Higher for sensitive information such as health or financial details, and highest for children's data.", ""],
  ["IRDAI", "The insurance regulator. Its rules apply to insurers and insurance intermediaries.", ""],
  ["Lawful basis", "The legal reason the company is allowed to use the information for a purpose. Either the person's consent, or one of the situations the law lists where consent isn't needed (\"legitimate uses\").", "Paying staff uses the employment ground; marketing emails need consent."],
  ["Legitimate use", "A situation the law lists (section 7) where information may be used without asking for consent, such as for employment, to meet a legal duty, or in a medical emergency.", ""],
  ["Library", "The tool's built-in list of everything to check: legal obligations, technical controls, sector rules. It is versioned so a client's results always match the rules they were checked against.", ""],
  ["Likelihood", "How likely a gap is to lead to a problem, from 1 (remote) to 4 (almost certain), based on what was found when testing.", ""],
  ["Module (overlay)", "An extra set of checks that switches on only when it's relevant, based on the scoping answers.", "The children's module switches on if the café's app may have users under 18."],
  ["Notice", "The message telling people what information is collected, why, and how to use their rights. It must be given before or when information is collected.", "The privacy note on the loyalty sign-up screen."],
  ["Obligation", "Something the DPDPA requires the company to do.", "Give a notice; delete information once it's no longer needed."],
  ["Open question", "Something not yet certain: an unclear point of law, a fact the client hasn't confirmed, or a decision they haven't made. Recorded with the assumption used meanwhile.", ""],
  ["Processor", "An outside company that handles information on the client's behalf, following its instructions. The client stays responsible and must have a contract with it.", "The mailing tool, the payroll company, a cloud host."],
  ["Purpose", "Why the information is used. The law cares about the purpose more than anything else, because consent, notice and how long information can be kept all depend on it.", ""],
  ["RBI", "The Reserve Bank of India, which regulates banks, lending companies and payment firms. Some of its rules require payment data to stay in India.", ""],
  ["Ready for testing", "The point where the map of information is complete and checked, so testing can start. Called the \"Phase 3 gate\" in the playbook.", ""],
  ["Register", "The map of the company's personal information: its activities, flows, systems and outside organisations.", ""],
  ["Retention", "How long information is kept. The law says to delete it once its purpose is served, unless another law requires keeping it longer.", "Keeping payslips for the period tax law requires, then deleting them."],
  ["Rights", "What people can ask of the company: to know what's held about them, to correct or delete it, to complain, and to name someone to act for them.", ""],
  ["Ruled out", "A reviewer has decided a sector rule doesn't apply to a particular activity or system, and written down why.", ""],
  ["Scoping", "The first questions about the client, such as its sector, licences and whether it handles children's or health data. The answers decide which modules apply.", ""],
  ["SEBI", "The securities market regulator. Its rules apply to brokers, depositories, investment advisers and similar firms.", ""],
  ["Sector rule", "A rule from a sector regulator (RBI, SEBI, IRDAI and others) that applies on top of the DPDPA.", ""],
  ["Significant Data Fiduciary (SDF)", "A company the government designates because of how much or how sensitive the data it handles is. It has extra duties, such as audits and impact assessments.", ""],
  ["Silo", "A team or department, such as HR, Sales or Marketing. Discovery is done silo by silo.", ""],
  ["System", "Any place information is kept or handled: a database, an app, a spreadsheet, a cloud tool.", "The loyalty app's database; the HR software."],
  ["Target", "The control score a system should reach, from 0 to 4. Higher for systems holding sensitive data.", ""],
  ["TRAI / DoT", "The telecom regulator and the Department of Telecommunications. Their rules cover telecom companies and anyone sending marketing SMS or calls.", ""],
  ["UIDAI", "The authority that runs Aadhaar. Its rules apply to anyone collecting or checking Aadhaar numbers.", ""],
];

export default function Start() {
  return (
    <div className="guide">
      <h1>Start here: a plain-English guide</h1>
      <p className="lead">For anyone using this tool without a legal or technical background. It explains what the tool does, the handful of ideas behind it, what each step involves, and every word you'll meet. For a key to the screens, colours and scores, see <a href="/guide">How to read this</a>.</p>

      <div className="panel">
        <strong>In one sentence:</strong> this tool is a health check for how a company handles people's personal information. It maps what information the company has and where it goes, checks that against what the law requires, and lists what needs fixing, most serious first.
      </div>

      <h2 id="example">The example used on this page</h2>
      <p><strong>Chai &amp; Co</strong> is a café chain. It has a loyalty app where customers sign up with their name, phone number and email. It sends offers by SMS and email through outside tools, accepts card payments, and employs 200 staff whose salaries are paid through a payroll company.</p>

      <h2 id="ideas">The six ideas you need</h2>
      <table className="key"><tbody>
        <tr><th>1. Personal information</th><td>Anything that identifies a person or can be linked to them: name, phone number, email, address, photo, salary, health details, location. The law calls it <em>personal data</em>. Chai &amp; Co's customer phone numbers and staff bank details are both personal data.</td></tr>
        <tr><th>2. Processing activity</th><td><strong>One reason the company uses personal information.</strong> The law checks everything per reason, because what's allowed depends on why. Chai &amp; Co has several: running the loyalty programme, sending marketing offers, taking card payments, paying staff. Each is one activity. A good test: can you describe it in one sentence of a privacy notice? If not, it's more than one.</td></tr>
        <tr><th>3. Flow</th><td><strong>One movement of personal information.</strong> Each activity has several flows: information coming in, moving between teams, going out to an outside company, and being kept and deleted. For "sending marketing offers": customers give their phone number in the app (in), Marketing sends the list to the SMS company (out), and the list is kept until people unsubscribe (kept and deleted). That's three flows under one activity.</td></tr>
        <tr><th>4. System</th><td><strong>Anywhere the information sits:</strong> the app's database, the HR software, the SMS company's platform, even a shared spreadsheet. Each flow says which systems it uses. Security is checked system by system.</td></tr>
        <tr><th>5. Test</th><td><strong>One check of one requirement</strong> against one activity, one system, or the company as a whole. "Does the loyalty sign-up show a proper privacy notice?" is a test. So is "Is the app database encrypted?". Each test records a result and the proof behind it.</td></tr>
        <tr><th>6. Gap</th><td><strong>A requirement that isn't fully met yet.</strong> The tool scores each gap by how likely it is to cause a problem and how much harm it could do, so the company fixes the most serious ones first.</td></tr>
      </tbody></table>
      <p className="small">How they fit together: the company has several <strong>activities</strong> (reasons). Each activity has several <strong>flows</strong> (movements). Each flow uses one or more <strong>systems</strong> (places). <strong>Tests</strong> check activities, systems and the company against the law. Failed tests become <strong>gaps</strong>.</p>

      <h2 id="steps">What happens, step by step</h2>
      <p>The sidebar follows these four stages. Each shows ✓ when done, ● when in progress, ○ when not started. The dashboard's <strong>Next steps</strong> box always says what to do now.</p>
      <ol>
        <li><strong>Set up.</strong> Fill in the client's details (<a href="/profile">Client profile</a>) and answer the <a href="/scoping">scoping</a> questions: what sector, which licences, whether there's children's or health information, whether data goes abroad. The answers switch on the extra checks that apply. For Chai &amp; Co, "sends marketing SMS" switches on the telecom marketing rules.</li>
        <li><strong>Map.</strong> Interview each team about what information they collect, why, where it goes and where it's kept. Record each reason as an activity and each movement as a flow on the <a href="/register">Register</a>. If the reason isn't clear yet, record the flow anyway and link it to an activity later. Then <strong>check</strong> each flow against the company's own records (IT list, vendor payments, website forms, contracts) and click "Mark checked". Testing can't start until every flow is checked and linked.</li>
        <li><strong>Assess.</strong> On <a href="/assess">Assessment</a>, go through each subject: the company as a whole, then each activity, then each system. Each page lists every test that applies, with what to look at and what counts as proof. Record the result and where the proof is kept. If a rule genuinely doesn't apply to something, mark it "Doesn't apply here" and say why.</li>
        <li><strong>Results.</strong> The <a href="/gaps">Gap register</a> lists everything not yet in place, most serious first, with the reasons behind each score. Anything uncertain goes in <a href="/questions">Open questions</a> with the assumption used meanwhile.</li>
      </ol>

      <h2 id="roles">What you do, depending on your role</h2>
      <p className="small">Choose your name under "Working as" in the sidebar. Your role comes from the engagement's team list (on the client profile), so you can be partner on one client and associate on another. If you hold two roles on one engagement, switch between them in the sidebar. The tool only lets each role do its own part, and the change log records your name and role.</p>
      <table className="key"><tbody>
        <tr><th>Associate</th><td>Runs interviews, records activities and flows, checks flows against records, and records results for legal requirements.</td></tr>
        <tr><th>Technical reviewer</th><td>Records systems and confirms what data each holds, and scores every technical safeguard. Nobody else can set those scores.</td></tr>
        <tr><th>Client lead</th><td>Someone at the client who confirms facts and supplies proof. They can view everything but don't record results.</td></tr>
        <tr><th>Engagement manager</th><td>Keeps the register accurate and scoring consistent.</td></tr>
        <tr><th>Partner</th><td>Responsible for the engagement. Signs off, settles unclear points of law, decides who is on the engagement team, and moves engagements to new versions of the rules.</td></tr>
        <tr><th>Admin</th><td>Not a role on an engagement but a setting on a person. Admins keep the firm's team list and can open every engagement (they can view it, but only change it once they're on its team).</td></tr>
      </tbody></table>

      <h2 id="unsure">When you're not sure</h2>
      <ul>
        <li><strong>Don't know the answer?</strong> Choose "unknown". The tool treats it cautiously (for example, "unknown" on children's data switches the children's checks on) and flags it for follow-up. Never guess "no".</li>
        <li><strong>Someone says it's done but has nothing to show?</strong> Record it with "Tier 4 client statement". The tool will still count it as not done until real proof turns up. That's deliberate.</li>
        <li><strong>The law itself is unclear?</strong> Raise an <a href="/questions">open question</a>, say what you're assuming for now, and carry on.</li>
        <li><strong>Made a mistake?</strong> Most things can be edited or deleted, and every change is in the <a href="/log">change log</a>.</li>
        <li><strong>Lost?</strong> Go back to the <a href="/dashboard">Dashboard</a> and follow Next steps.</li>
      </ul>

      <h2 id="glossary">Every word, A to Z</h2>
      <div className="tablewrap"><table>
        <thead><tr><th style={{ width: 220 }}>Word</th><th>What it means</th><th style={{ width: 300 }}>Example</th></tr></thead>
        <tbody>{GLOSSARY.map(([w, m, ex]) => (
          <tr key={w} id={w.split(" ")[0].toLowerCase()}><td><strong>{w}</strong></td><td className="small">{m}</td><td className="small muted">{ex}</td></tr>
        ))}</tbody>
      </table></div>
      <p className="muted small" style={{ marginTop: 10 }}>Codes you'll see in brackets, such as OB-01, DP-T09 or RBI011, are reference numbers from the playbook and the rule library. You don't need to know them; the words beside them say what they are.</p>
    </div>
  );
}
