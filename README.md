# Everything TMT's DPDPA Playbook

An open-source tool for running a Digital Personal Data Protection Act, 2023 (DPDPA) assessment: map an organisation's personal data, test it against the Act, the DPDP Rules 2025 and sector regulators' rules, and turn what you find into a scored gap register.

Built by Siddharth Aiyar for [Everything TMT](https://everything-tmt.in).

> **Not legal advice.** The tool organises and scores an assessment; it does not replace professional judgement. Its rule library can be incomplete or out of date. Check each rule against its source before relying on a result. Rules no one has verified are left out by default.

## What it does

1. **Set up**: client profile and scoping questions (sector, licences, what the business does, children's and health data, cross-border transfers). The answers switch on the modules and sector rules that apply.
2. **Map**: a register of processing activities, the data flows under each, the systems they run on and the counterparties they reach, with retention recorded per activity.
3. **Assess**: test each DPDPA obligation, technical control and sector rule per company, activity or system, with evidence (attach screenshots, PDFs, Word or Excel files) and findings.
4. **Results**: a gap register scored on likelihood and impact, a scoring workshop for escalators with partner sign-off, and open questions for anything unsettled.

Everything runs on your own computer. Client data and evidence files stay in the `data/` folder and never leave the machine.

## Install

You need [Node.js](https://nodejs.org) 20 or later.

```
git clone <this repository>
cd dpdpa-engine
npm install
npm run dev
```

Open http://localhost:3000. A fictional demo client is created on first run.

## Update

From inside the app folder:

```
git pull && npm install
```

or, if you installed from a zip:

```
npm run update -- ~/Downloads/<new zip>
```

The update command backs up `data/` to a dated folder in `../dpdpa-backups/` first, copies the new code in, and never deletes anything.

## Where your data lives

| Folder | What's in it |
| --- | --- |
| `data/engagements/` | One JSON file per engagement: scoping, register, results, change log |
| `data/evidence/<engagement>/` | Uploaded evidence files, each fingerprinted at upload |
| `data/team.json` | People and admins |
| `data/_cleared/`, `_deleted/` | Anything cleared or deleted, kept aside rather than erased |

`data/` is excluded from git. Back it up like any other confidential client material, and redact personal data in evidence that isn't needed to prove a point.

## The rule library

`library/v<version>/` holds the obligations, controls, overlays, scoping questions and sector rules as YAML. Each engagement is pinned to the library version it started on; a partner can move it to a newer one.

Sector rules are maintained in an intake sheet and imported with:

```
npm run import-rules -- path/to/rules.csv <version> [--from <existing version>]
```

The importer reads structured retention periods, frequencies, licence codes and business activities, and warns where a rule's wording doesn't fit the obligation it is filed under.

## Limits of this pilot

- No real sign-in: "Working as" in the sidebar stands in for it. Run it for yourself or a trusted team, not on a public server.
- Data is stored unencrypted on disk.
- Sector rule citations need checking against the source; see the "Last verified" column on each rule.

## For developers

```
npm test          # engine tests (vitest)
npm run typecheck
npm run build
```

Next.js 15 (App Router, server actions), TypeScript, a file-based store. The scoring engine in `src/` has no web dependencies. `CHANGELOG.md` records every change.

## Licence

- **Code** (everything except the content below): [GNU AGPL-3.0](LICENSE). You can use, change and share it; if you offer a modified version to others, including as a hosted service, you must publish your source under the same licence.
- **Content** (`library/`, `data-import/` and the playbook text in the app's guides): [CC BY-NC-SA 4.0](LICENSE-CONTENT.txt). You can use and adapt it with credit, not commercially, and must share adaptations under the same terms.

See [NOTICE](NOTICE) for attribution.
