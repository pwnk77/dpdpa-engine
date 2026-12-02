# Version history

Changes to the tool itself: its screens, rules and libraries. Changes to a client's data (flows, results, scores) are recorded separately, in each engagement's Change log.

To record a change you make yourself, add an entry at the top of "Your own changes" with the date, what you changed and which files. For a change to the sector rules, note the date of the sheet you imported.

## Your own changes

### 2026-12-01: lawful basis names
- Lawful bases shown with their names, e.g. "s. 7(i) Employment purposes", instead of the section alone.
- Files: `src/bases.ts` (new), `app/register/forms.tsx`, `app/register/page.tsx`, `app/assessment/page.tsx`, `src/gaps.ts`. Included from v0.8 onwards.

## Releases

### v0.19 (2026-12-03): fixes before sharing (library v1.4.0)
- Now called Everything TMT's DPDPA Playbook, with a "not legal advice" notice on the home page and in the sidebar, and a credit line.
- Business activities: new scoping question B19 (digital lending, microfinance, credit cards, payment apps, account aggregator data sharing) and tags on each processing activity. Rules for a business (sheet column "Business activity") apply only to clients that do it, and only to activities tagged with it and the systems they use. Aadhaar and promotional SMS rules follow B18 the same way. Engagements that haven't answered B19 see rules as before.
- Rules with no "last verified" date are left out of an assessment by default. The partner or engagement manager can include them from the Sector rules page; the page lists which are left out.
- Fix: a sector rule gap linked to obligations that don't apply to that activity (e.g. RBI011 on a system linked to cross-border transfer for an activity that sends nothing abroad).
- Fix: company-wide gaps counted children's data as in scope whenever any one flow was "unknown". Now only confirmed children's data sets their impact to 4; an unknown flow is named in the reasons so it gets resolved. Activity-level gaps stay cautious.
- Licensing and sharing: code under AGPL-3.0 (LICENSE), rule library and playbook text under CC BY-NC-SA 4.0 (LICENSE-CONTENT.txt), a NOTICE file, a README for installing, updating and backing up, and data/ kept out of git.

### v0.18 (2026-12-03): attach evidence files
- Attach a file to any piece of evidence: screenshots, PDFs, Word, Excel, text and email files, up to 25 MB each. The box is on every test (assessment pages, sector rule pages and control pages), with a reminder to redact personal data that isn't needed.
- Files are kept on your machine in data/evidence/<engagement>/, so the update command's backups include them. Images, PDFs and text open in the app; Word and Excel download. Only people who can see the engagement can open its files.
- Each file is fingerprinted (SHA-256) at upload. If it's later edited or replaced, the evidence line says "changed since upload"; if it's gone, "file missing".
- Removing evidence, clearing a result, deleting an engagement or clearing all data moves files aside rather than erasing them.
- The home page shows how many evidence files each engagement holds.
- Files over 25 MB or of other types are refused with a message; "where the evidence is" still works for evidence that should stay in a document system.

### v0.17 (2026-12-03): home page
- The app now opens on a home page: what the tool does, who you're working as, and a card for each engagement you can see, showing its four stages, its gap count (critical and high called out) and your roles on it. "Continue" or "Open" takes you to that engagement's dashboard.
- Start a new engagement straight from the home page, plus links to Start here, How to read this, Team and roles, and What's new.
- The dashboard moved to /dashboard. "Home" and "Dashboard" are both at the top of the sidebar, and the "DPDPA Playbook" name links home.

### v0.16.2 (2026-12-02): safe updates
- New command: `npm run update -- ~/Downloads/<new zip>`, run from inside the app folder. It backs up `data/` to a dated folder in `dpdpa-backups` next to the app, copies the new version's code in, and runs `npm install`. It never deletes anything and never touches `data/`.

### v0.16.1 (2026-12-02): original look restored
- The Everything TMT styling from v0.16 is undone: the app is back to its earlier colours and system fonts. Nothing else changed.

### v0.15 (2026-12-02): scoring workshop
- New page, Results → Scoring workshop. Every gap is shown with its finding, evidence, score reasons and its score before any manual escalator.
- Escalators (data exposed to an unauthorised party; failure across a whole channel) are set here with a required reason, and record who set them and when. Automatic escalators (processor without a contract, systemic) are shown but can't be changed.
- Suggestions, never automatic: "consider unauthorised exposure" where the finding or evidence mentions exposure, a breach, a leak or public access; "consider channel-wide failure" where one requirement has a gap on two or more subjects.
- The partner signs off the workshop. After that only the partner can change escalators; a change marks the sign-off as out of date until the partner signs again. All logged.
- The gap register shows escalators read-only with their reasons and links to the workshop. The dashboard's next steps include holding (or re-signing) the workshop.
- Older escalators carry over without a reason; they show "no reason recorded".

### v0.14.1 (2026-12-02): clear a result
- "Clear this result" under any recorded item takes it back to untested, removing its evidence, finding and escalators. The change log records what it was. Technical results are cleared by the technical reviewer; client leads can't clear results.

### v0.14 (2026-12-02): findings stay with the result
- Each result now has a "Finding" box: what the assessor saw and what needs fixing. It is saved with the result, shown on the item beside the gap, and filled in again when the form reopens.
- Recorded evidence is shown in a box under the item, with the finding. The tier box opens on the last evidence's tier.
- Fix: evidence was only saved when "Evidence location" was filled, so a result with just "What it shows" lost its evidence and was capped as if it had none. Either box now saves it.
- An item recorded with no evidence says so, and that the result is capped until evidence is added.

### v0.13.1 (2026-12-02): obligations page names the activities
- The Obligations overview now lists, for each per-activity obligation that applies, which activities it applies to, each linking to that activity's assessment page.

### v0.13 (2026-12-02): rules by licence (library v1.3.0)
- Scoping question B17 now lists specific licences: commercial, small finance, payments and urban co-operative banks, AIFIs, NBFCs by layer, account aggregators, credit information companies, payment system operators; stock brokers, DPs, AMCs, KRAs, RTAs, investment advisers, research analysts, portfolio managers, AIFs, MIIs; insurers and insurance intermediaries; plus telecom, healthcare and virtual assets as before.
- Sector rules can name the licences they bind (sheet column "Licence codes"). A rule with licences applies only to a client holding one of them, whatever its overlay; a rule without them follows its overlay as before. "No listed licence" marks a rule that binds entities scoping doesn't ask about.
- Library v1.3.0: 82 of 111 rules carry licence codes, from the sheet on 2026-12-02. CICs and AIFIs switch on the Banks module.
- Moving an engagement to v1.3.0 means answering B17 again: the old broad options ("RBI bank", "SEBI intermediary") are no longer valid. Until it is answered, rules follow their overlays, so nothing drops out unnoticed.
- The importer reads "Licence codes" and refuses labels it doesn't know. The sector rule page shows which licences a rule binds.

### v0.12 (2026-12-02): retention on processing activities
- Each processing activity now records its retention once: how long (days, months or years) or "kept while the purpose lasts", what starts the clock, any law that requires keeping it longer (and for how long), what happens then (deleted, anonymised, archived, media destroyed) and a note.
- Flows no longer carry retention. A flow records only an exception, e.g. backups or a vendor's copy kept differently.
- Existing files: retention typed on flows is moved into the activity's retention note when the engagement opens, with the deletion method carried across where all its flows agree. Re-enter it as a period on the activity.
- Flow type 5 (kept and deleted) is retired. It can't be chosen for new flows; existing type 5 flows show a notice and a red flag: record retention on the activity, then delete the flow.
- Before testing, an activity with no retention recorded is a red flag on the register.
- Sector rules with a structured retention period are compared with each activity's retention: shorter than a minimum, longer than a maximum, data a rule says must not be stored, no fixed period where a rule sets one, and clocks that start at different points. Company-wide rules are checked against every activity and list only real conflicts.
- The activity's retention, any flow exceptions and these comparisons appear beside OB-08 on the activity's assessment page, and on the sector rule's page as register hints. Hints inform the result; they never decide it.

### v0.11 (2026-12-02): library v1.2.0; importer reads retention and frequency
- Library v1.2.0, imported from the sheet exported on 2026-12-02 (`data-import/sector-rules-2026-12-02.csv`): 111 sector rules, now filed under the playbook's own obligation numbers. In v1.1.0 most sector rules sat under the wrong DPDPA obligation (e.g. security rules under OB-08, retention under OB-10). Move each engagement across from Engagements.
- 16 new rules: SEBI019–023 (adviser, analyst, PMS, AIF and VCF record retention), RBI038–043 (digital channel opt-in, app permissions, remote wipe, media disposal, vendor exit, backups), RBI044–048 (VA, PT, DR drills, IS audit, board policy review). Many citations are marked unverified in the sheet.
- New engagements start on v1.2.0. The upgrade notice lists what each newer version brings.
- The sector rules importer reads three new sheet columns when present: "Suggested DPDPA obligation (playbook numbering)", "Retention period (structured)" and "How often (structured)". Older exports without them still import.
- Retention is read as kind (min, max, policy, none), period, "rolling" and what starts the clock. Frequency as an interval (every N days, months or years; quarterly, half-yearly, annually) plus event triggers. A cell it cannot read stops the import and names the row.
- `--use-suggested` takes the obligation from the suggestion column where filled, instead of column K. Without it, the importer uses K and says how many rules differ.
- `--from <version>` creates a new library version as a copy of an existing one, so a live library is never changed under an engagement (Part L.3).
- New warnings, for a person to check: a rule about keeping data filed outside OB-08; an OB-08 rule about keeping data with no structured period; OB-07 or OB-10 rules whose wording doesn't fit; a recurring requirement with no "How often"; citations marked unverified or to be confirmed.
- The sector rule page shows retention and frequency.
- Not yet used in testing: comparing activity retention and checking evidence age against frequency come with the retention work on activities.

### v0.10.1 (2026-12-02): clear all data
- Admins can clear every engagement from the Team page, optionally resetting the team too. Confirmed by typing CLEAR ALL DATA.
- Files are moved to `data/_cleared/<date-time>/`, not erased; delete that folder to remove the data for good. A fresh demo is recreated.

### v0.10 (2026-12-02): people and roles
- A firm-wide team list (Team page): names, emails, admin flag, active or inactive. Admins manage it; people are deactivated, never deleted.
- Roles are given per engagement, on the client profile ("Engagement team"). One person can hold different roles on different clients, or two roles on one.
- The sidebar's "Working as" picks a person; their role comes from the engagement team. Someone with two roles switches between them.
- Only an engagement's team can change it. People only see engagements they're on; admins see all but must join the team to make changes. The demo is visible to everyone.
- The change log records the person's name and role.
- What each role can do is fixed by the playbook and shown as a table on the Team page.
- Refusals now appear on the page you were on.
- Existing engagements: the first admin becomes their partner. Rename "Admin (rename me)" on the Team page.
- No sign-in yet: choosing a name is honour-based. Sign-in needs the tool on a server.

### v0.9.2 (2026-12-02): version history
- This page, and the `CHANGELOG.md` file behind it.
- The version number appears at the foot of the sidebar.

### v0.9.1 (2026-12-02): plain-English guide
- "Start here" page for non-lawyers and non-technical users: the six core ideas, the four stages, roles, what to do when unsure, and an A–Z glossary of 49 terms, using one running example.

### v0.9 (2026-12-01): assessment by subject
- Assessment works as a queue: the company as a whole, each processing activity and each system, each with progress and gaps.
- One page per subject holds every test that applies: DPDPA obligations, sector rules and, for systems, technical controls. Next takes you to the following subject.
- The old testing page redirects to the queue. Overviews stay as reports.
- After any save, the page returns to the item you were working on.
- Work items are coloured by outcome: met, gap, or not recorded.

### v0.8 (2026-12-01): easier to use
- Sidebar grouped by stage (Set up, Map, Assess, Results) with progress marks.
- Next steps on the dashboard, in plain words.
- Edit and Delete on every register row, with a confirm step. One-click flow checking.
- Plain words first, codes in brackets, across labels and messages.
- An empty register no longer counts as ready for testing. Client leads can't delete register records.

### v0.7 (2026-12-01): register restructure and client management
- Flows nested under their activity. An activity's data categories, silos and systems are worked out from its flows.
- Flows can be recorded before their activity is decided; they block testing until linked.
- Client profile page. Archive, restore and delete engagements.
- Open questions can be edited. Evidence can be removed. Impact escalators can be set from each gap.

### v0.6.1 (2026-12-01): flow names
- Every flow has a name, e.g. "Bank details for salary".

### v0.6 (2026-12-01): sector rules (library v1.1.0)
- 95 sector rules from the Sector Rules Intake sheet: RBI, SEBI, IRDAI, health, UIDAI, TRAI/DoT, CERT-In.
- Scoping questions B17 (licences) and B18 (activities) switch on 8 sector and 3 activity modules.
- Importer for the sheet (`npm run import-rules`).
- Sector rules screens, register hints, advisory gaps for draft and recommended rules, freshness flags.
- Systems record backup and replica regions. Engagements can be moved to the new library.

### v0.5 (2026-11-30): company-wide obligations and new views
- Obligations tested once for the company (security, breach, rights, grievance, SDF, consent manager, records, contact point) or per activity.
- OB-17 (s. 8(9) contact details) added; OB-11 widened to persons with disability with a lawful guardian.
- Obligations overview (the whole Act) and silo view.
- Open questions register. "How to read this" guide.

### v0.4.1 (2026-11-30): scoping drafts
- Scoping keeps answers on every save; unanswered questions are marked in place.

### v0.4 (2026-11-30): several clients
- One engagement per client: create, switch, rename.
- Edit and delete register records. Counterparties.
- Change log of every edit to a client's data.

### v0.3 (2026-11-30): first web app
- Dashboard, scoping, register, obligation testing, technical controls grid, gap register.
- Role switch in place of login; every write checked by the engine's rules.

### v0.2 (2026-11-29): scoping questionnaire
- Part B: 16 questions that switch modules on, raise follow-ups and seed the silo list; checks scoping against the register after discovery.

### v0.1 (2026-11-29): engine
- Obligation, control and module libraries (Parts E, F, H) as versioned files.
- Scoring with the three spec fixes: atomic results and derived gaps, weakest-link likelihood, impact from register fields plus escalators.
- Evidence caps, role locks, library version pinning, and the Phase 3 gate.
