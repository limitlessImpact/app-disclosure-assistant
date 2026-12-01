# APP Disclosure Assistant

A free, open-source, browser-only drafting aid that helps Australian organisations understand and prepare **APP 1.7–1.9 automated decision-making privacy policy disclosures**, which commence on **10 December 2026** under the *Privacy Act 1988* (Cth).

It is for any Australian organisation that may be an **APP entity** — agencies and organisations above the small-business turnover threshold, or caught by an official small-business exception. It is **not** limited to any one sector (including the NDIS sector, which is used only as one of several illustrative worked examples).

> **This is a conservative drafting aid only. It is not legal advice and is not a determination of compliance.**
>
> **This tool is not OAIC, NDIA, or Australian Government endorsed.**
>
> **Built with AI assistance by The Steward, for Limitless Impact.**

Every legal statement in this tool is traceable to the official sources listed below and in [`REFERENCES.md`](REFERENCES.md), which is the legal source of truth for this project. Anything uncertain is marked **[VERIFY WITH LEGAL COUNSEL]**. Nothing here should be relied on without independent legal advice.

## Who this is for

Any person preparing, or reviewing, the APP 1.7–1.9 section of an Australian organisation's privacy policy: privacy officers, in-house counsel, compliance leads, founders of small and medium organisations, and anyone advising them. It assumes no prior familiarity with the amendment, but it is not a substitute for legal advice.

## Official sources

- [*Privacy and Other Legislation Amendment Act 2024* (Cth), authorised text (C2024A00128)](https://www.legislation.gov.au/C2024A00128/asmade) — inserts APP 1.7, 1.8 and 1.9.
- [OAIC Australian Privacy Principles Guidelines, Chapter 1 (version 2.0, 30 September 2026)](https://www.oaic.gov.au/privacy/australian-privacy-principles/australian-privacy-principles-guidelines/chapter-1-app-1-open-and-transparent-management-of-personal-information)
- [OAIC APP 1.7–1.9 Transparency Obligation Flowchart (PDF)](https://www.oaic.gov.au/__data/assets/pdf_file/0019/269011/OAIC-APP-1.7-1.9-Transparency-Obligation-Flowchart_v4.pdf)
- [OAIC APP 1.7–1.9 Transparency Obligation Fact Sheet (PDF)](https://www.oaic.gov.au/__data/assets/pdf_file/0021/269013/APP-1.7-1.9-Transparency-Obligation-Fact-Sheet.PDF)
- [OAIC "Small business" guidance](https://www.oaic.gov.au/privacy/privacy-guidance-for-organisations-and-government-agencies/organisations/small-business)
- [OAIC Chapter B: Key concepts](https://www.oaic.gov.au/privacy/australian-privacy-principles/australian-privacy-principles-guidelines/chapter-b-key-concepts)
- [OAIC media release, 30 September 2026](https://www.oaic.gov.au/news/media-centre/new-resources-on-transparency-for-use-of-ai-and-automated-decision-making)

See [`REFERENCES.md`](REFERENCES.md) for the full verification log, exact quoted text, and the rules this project follows about what it may and may not say.

## The five steps

1. **Applicability screener** — a conservative, non-binding read on whether your organisation is likely to be an APP entity (agency test, $3 million annual-turnover test, the official small-business exceptions, and the State/Territory authority carve-out).
2. **Automated decision inventory** — add every computer program or tool that might inform or make a decision about a person. Each item is classified against the three APP 1.7(a)–(c) conditions (personal information used; the program makes the decision or does something substantially and directly related to making it; a reasonably expected significant effect on rights or interests).
3. **Draft privacy-policy disclosure** — a plain-English draft, with a structured table, that updates live as you edit Steps 1–2. It always carries a "review before publishing" banner listing everything flagged for legal counsel.
4. **Worked examples** — five realistic, clearly labelled **FICTIONAL** scenarios (e-commerce fraud screening, recruitment triage, health/disability intake, tenancy screening, and credit scoring) that you can load with one click to see the tool in action, or use as a starting point.
5. **Export and local save** — print, export to Markdown, copy to clipboard, export/import JSON, and optional save/load in this browser's local storage, with a one-click delete of any locally saved data.

## Privacy design

- No tracking, no analytics, no cookies, no accounts, no sign-up, no server.
- No external fonts, CDNs, or third-party scripts — only system fonts and the files in this repository.
- No network calls, no AI model calls, and no telemetry at runtime. The JavaScript is deterministic.
- Nothing you type ever leaves your browser. Export and local-save are opt-in and entirely under your control.

## Running locally

This is a static site with no build step. Either:

- Open `index.html` directly in a modern browser, or
- Serve the folder with any static file server, for example:

```sh
python3 -m http.server 8000
# then open http://localhost:8000/
```

## Deploying with GitHub Pages

1. Push this repository to GitHub.
2. In the repository settings, enable **GitHub Pages** for the branch containing these files (typically the root of `main`, or a `/docs` folder — adjust paths if you move the files).
3. GitHub Pages will serve `index.html` at the resulting Pages URL (expected to be `https://limitlessimpact.github.io/app-disclosure-assistant/`).
4. Update `sitemap.xml`, `robots.txt`, and the canonical/Open Graph URLs in `index.html` if you deploy to a different URL.

## Contributing

Issues and pull requests are welcome, especially:

- Corrections against the official sources in `REFERENCES.md`.
- Accessibility improvements.
- Additional, clearly labelled **FICTIONAL** worked examples.

Please do not submit changes that introduce legal claims not supported by `REFERENCES.md`, or that could be read as OAIC, NDIA, or Australian Government endorsement.

## Licence

Released under the [MIT License](LICENSE), copyright © 2026 Limitless Impact.

---

### Related optional resource

A separate, optional **A$19 editable workbook** — an inventory spreadsheet, a drafting worksheet, checklists, and worked examples — is planned for sale on Payhip. It is a paid companion product, not a requirement: this free tool is fully usable on its own, start to finish, without it. The listing URL will be added here once the workbook is published.

---

Built with AI assistance by The Steward, for Limitless Impact.
