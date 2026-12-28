# Early Career Financial Strategy

A plain-English guide for people in their 20s who want the option to retire between 55 and 60, with four interactive calculators. Updated for 2027.

**Site:** https://rusk2ua.github.io/early-career-financial-strategy/

Version: 2026.12.22.4

## What's here

- **Guides:** debt and savings, accounts, investing, work and pay, retiring early, and the 2027 numbers with sources
- **Calculators:** paycheck and budget, growth and the cost of waiting, pay off debt or invest, and retire-early target
- **Privacy:** calculators run in the browser and never send what you type. The site counts visits and downloads as anonymous totals only (`docs/js/count.js`), results download as a PDF or CSV, and every calculator has a Reset button

## Turn on the site

In the repo, open **Settings > Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then branch `main` and folder `/docs`, and save.

## Change something

Edit the text in `src/pages/`, a yearly figure in `src/figures.json`, or a link in `src/sources.json`, and commit to `main`. You can do this on github.com. GitHub then rebuilds the pages, runs the tests and updates the live site, usually within a few minutes. Progress shows under the **Actions** tab.

If a test fails, the site stays as it was and GitHub emails you. The failed run says what to fix.

Don't edit `docs/*.html` or `docs/js/figures.js` by hand, because the build overwrites them. Styles are in `docs/css/`, calculator code is in `docs/js/`, and all of the math is in `docs/js/calc.js`. Those publish as soon as you commit them.

The rebuild adds its own commit to `main`, so run `git pull --rebase` before you work on a local copy. To build and test on your computer, you need Node 20 or later: run `node tools/build.js`, then `npm test`.

To preview locally, run `python3 -m http.server -d docs` and open http://localhost:8000. Opening the files directly won't run the calculators.

### Planning assumptions

Retirement targets assume Social Security pays 70% of today's formula and that full benefits start at 68, a year later than now. These are cautious guesses, not current law. Change the site's examples with `ssPlanPct` and `ssPlanAge` in `src/figures.json`. The calculator's starting values are in `src/pages/target.html`, and the explanation is in `src/pages/retire-early.html`.

### Each fall

The IRS usually publishes new limits in October and November. Update `src/figures.json` and the links in `src/sources.json`, then search `src/pages/` for the old year. A few figures are typed into the text: savings rates, median pay, the 2026 column on the numbers page, student loan rules and fund fees.

## What has and hasn't been tested

Tested: the tax, growth, target and debt math, internal links, that no page loads anything from another site, and that nothing is written to browser storage. Pages, downloads and Reset were checked in Chrome at desktop and phone widths.

Not tested: Safari and Firefox, screen readers, and state tax, which is a single rate the reader enters.

## Host on AWS

`deploy/deploy.sh site` publishes `main` to payfutureyou.com, and `deploy/deploy.sh preview` publishes another branch to preview.payfutureyou.com behind a password. Both are a private S3 bucket behind CloudFront. Each also has a stats page at `/stats`, with anonymous totals from one small Lambda and a table. Give someone a login with `deploy/invite.sh`. Commits to `main` don't reach AWS until you run the script.

You need the AWS CLI (2.32 or later), the AWS SAM CLI, a sign-in to the right account (`aws login --profile payfutureyou`), and a `deploy/.env` file with `ACCOUNT_ID` and `ALERT_EMAIL`. The other settings are at the top of the script.

## PDF export

`docs/js/pdf.js` builds the PDFs in the browser with a copy of [jsPDF](https://github.com/parallax/jsPDF) 4.2.1 kept in `docs/js/vendor/`. It loads only when someone asks for a PDF. The links in each PDF come from `src/sources.json`, which also fills the list on the 2027 numbers page. If the fonts ever change, run `python3 tools/fonts.py`.

## License

MIT. See [LICENSE](LICENSE). The Bricolage Grotesque and Instrument Sans fonts are under the SIL Open Font License, in `docs/fonts/LICENSE.txt`. jsPDF is MIT licensed, in `docs/js/vendor/jspdf-LICENSE.txt`.

This is general education, not personal financial advice.
