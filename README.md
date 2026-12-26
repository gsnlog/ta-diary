# TA & Diary

[Open TA & Diary on GitHub Pages](https://gsnlog.github.io/ta-diary/)

An installable G.54 weekly diary and monthly Travelling Allowance journal for one employee per browser profile. The site is static. GitHub hosts the application files. Entries stay in browser storage until you deliberately share, export or sync them.

## Publish the app

1. Extract `TA-Diary-GitHub-Pages.zip` and upload the **contents** to the root of your GitHub repository on the `main` branch. The root should contain `index.html`, `sw.js`, `icons/` and `vendor/`. Keep the folder names intact. Do not upload the ZIP itself, backup files, personal reports or development output.
2. In the repository open **Settings → Pages**. Choose **Deploy from a branch**, select **main** and **/(root)**, then save. See [GitHub Pages publishing instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
3. Open the HTTPS address shown by GitHub on each device. Use the same URL each time. Wait for **Available offline** at the bottom. Test once with the internet off.
4. Use **Install app** in Chrome or Edge on PC or Android. On iPhone or iPad use Safari → Share → Add to Home Screen. Install before entering real data because some platforms give an installed app separate storage.

To preview from the source workspace on a Windows PC with Python 3, run **Start TA and Diary.cmd**. The preview uses [127.0.0.1 on port 8134](http://127.0.0.1:8134/). Local preview data and hosted data are separate. Use a backup to transfer records. Opening the HTML file directly does not provide an installable app.

## Record work and travel

- In **TA profile**, choose **Railway header** and select **Save TA details**. Southern Railway is the default, including for older backups. Select Indian Railway to change the bilingual heading in TA and Diary PDFs, printouts and Excel files. The saved profile applies to every month.
- In **Weekly Diary**, select the month and press **Load diary**. Use the week index to jump to any Sunday–Saturday block. Dates shared between adjacent months use the same record.
- Choose travel, HQ, rest, national holiday, leave or another day type. For a remark without travel, type in the remark area without adding a movement. Use **Add movement** for up to 12 legs. **Copy day** and **Paste day** transfer movements between dates. The controls on each movement also copy or paste a single leg.
- Use **Daily Progress** for the default work description. Edit the diary remark separately or clear the override to use the original progress text.
- In **Daily Progress**, optionally enter **Reports submitted**. Choose **Apply progress**, then **Save diary**. This entry appears in the last column of the G.54 form and does not create a TA claim. Each weekly heading uses the Saturday ending date.
- For train travel, type a five-digit train number, then choose the departure and arrival stations. Check the scheduled times and edit them as needed. For longer trips, select **Multi-day Movement** and set an arrival date. Complete the destination and arrival time on the arrival date.
- Open **Readiness checklist** to review missing information. Use **Save diary** for all changed dates. Unsaved changes can be recovered from a local draft for up to seven days. Reports and backups include saved records only.
- **TA Journal** shows the selected calendar month's ordinary and enhanced rate days. The calculation follows the reference project's elapsed-time bands. Up to six hours counts as 0.30 days, over six through twelve as 0.70 and over twelve as 1.00. You can select manual ordinary or enhanced days. These are rate-day totals. No monetary pay rates are assumed.
- Multi-day journeys appear across the travel dates. Automatic days belong to the departure date. Check each subsequent date and enter a manual rate where needed.

## Download a report

Load the month and save any changes. From either **Weekly Diary** or **TA Journal**, select one of the four buttons to download a separate file. All four work offline after the updated app has finished loading online.

| Report | Excel workbook | PDF document |
| --- | --- | --- |
| Weekly Diary | **Diary Excel** · one sheet per week | **Diary PDF** · A4 landscape |
| Travelling Allowance Journal | **TA Excel** · monthly claims and totals | **TA PDF** · A4 portrait |

Filenames include the selected month, for example `Weekly-Diary-2026-12.pdf` and `TA-Journal-2026-12.xlsx`. The printer icon uses the same form layout as the PDF. Choose A4 and turn off browser headers and footers when printing.

Each TA page repeats the railway heading, staff details, claim period, column headings, certificates and signature lines. When the month spans two pages, the first page total appears as **Brought forward** on page two. The last total includes the entire month. The G.54 Diary fits each Sunday–Saturday week on one landscape page. As in the original forms, dense entries use smaller type to fit. Check legibility before submitting.

This version keeps the same storage keys and accepts backups from the previous PWA. To refresh an installed copy, save your changes, close all tabs and installed windows for this app, then reopen online. Keep site data intact.

## Train timetables

Open **Timetables** to search by train number, name, station code or station name. [Download the CSV](./timetable.csv) for the same 1,354 scheduled stops across 78 numbers and 292 station codes. The offline snapshot was checked on 26 December 2026 using the schedule linked from each [ConfirmTkt running status page](https://www.confirmtkt.com/train-running-status/12083). See the source links in each entry for updates. The app does not fetch live delays or cancellations. Check the service for your travel date, especially where a note flags a change in running days.

The original 77 numbers are included. The [Tiruchchirappalli to Mayiladuturai service](https://www.confirmtkt.com/train-schedule/16834) previously listed under 16234 is included under [its corrected number 16834](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2034437&lang=2&reg=48). The [Maveli Express](https://www.confirmtkt.com/train-schedule/16234) uses 16234 [from 1 January 2027](https://udayavani.com/karnataka/mangaluru-vande-bharat-express-train-numbers-change-january-2027-743585?lang=en). Existing diary entries retain their saved train numbers and times.

The **Local** timetable works offline. **Auto** uses local data first. The optional **API** setting requires a public HTTPS timetable service configured in `config.js` as `timetableApi`. The app appends the train number to that URL and expects JSON with the same route structure as `trains.json`. Never include a private service key in the public site.

## Transfer records using Gmail or another file service

1. Choose **Backup & sync → Download backup**. Keep an independent copy outside the browser. Use **Share file** where supported or attach the JSON file in Gmail yourself. You can also put it in a private Drive, OneDrive or other cloud folder.
2. On the other device, save the attachment, open the app and select **Backup & sync → Import backup**. Choose the JSON file and review the incoming record count and name.
3. **Merge backup** keeps unique days and brings across newer edits and deletions. When both devices changed the same record independently, select which version to keep. **Replace from file** discards local-only records after confirmation. Make a separate backup first.
4. Transfer a fresh file after editing. A mailed attachment is a snapshot. Existing Android ZIP files and SQLite databases have a different format.

Records are stored in localStorage, subject to browser quotas. Clearing site data, removing a browser profile or losing the device can erase entries. Avoid private browsing. Backups contain unencrypted personal and pay details. Only use trusted devices and private destinations. Keep personal files out of the public site. Other pages hosted on the same web origin can access its storage, so use an origin you control.

## Optional Google Drive sync for site owners

The deployment works without Google services. To enable manual two-way sync with a single private app file, use the same OAuth client on both devices.

1. In a Google Cloud project, enable the Drive API. Configure the OAuth consent screen and permitted users. Create a **Web application** OAuth client. Register the exact HTTPS origin, for example `https://yourname.github.io` without the repository path. For a local test also register `http://127.0.0.1:8134`.
2. In `config.js` set `googleClientId` to the **public client ID**. Never include a client secret. Increment the cache version in `sw.js`, publish the changed files and close existing tabs and app windows to allow the update to activate.
3. Choose **Backup & sync → Connect Google Drive → Sign in with Google**. Use the same Google account on both devices. Review the incoming copy before confirming. Sync again on the other device. Sync before and after editing, one device at a time. There is no automatic background sync.
4. The app uses the [Google Identity token flow](https://developers.google.com/identity/oauth2/web/guides/use-token-model) and the [Drive application data folder](https://developers.google.com/workspace/drive/api/guides/appdata). The Drive copy is hidden from the normal Drive file list. The access token is held in memory. **Sign out** forgets that token and leaves local records in place. Access can also be revoked in your Google account. Keep file backups in case a sync fails or simultaneous writes overlap.

## Maintenance

No build or npm install is required to run the published site. Increment `cacheName` in `sw.js` for each release and keep the precache list in sync with static files. Close all app windows after updating and reopen online. Keep the publication URL stable. The source workspace also contains these checks.

- `node --test tests/model.test.mjs` runs date, allowance, validation and merge tests with Node 24.
- `npm install --no-save --ignore-scripts exceljs@4.4.0 playwright-core@1.59.1` installs test dependencies. Set `CHROME_PATH` to a Chromium executable, then run `node tests/browser.mjs`. The test uses isolated browser profiles, a loopback server and simulated Google endpoints.
- `python package-release.py` generates the verified site-only ZIP from the source workspace.

The design, railway fields, rate logic, certificates, PDF layouts and local train catalogue were adapted from the supplied Asset Management project. This standalone app uses its own browser storage. It does not connect to the original Flask or SQLite service. Bundled Bootstrap Icons, ExcelJS, pdfmake, Carlito and Noto Sans Devanagari have license files in `vendor/`. The pdfmake 0.2.20 bundle includes a small change to skip missing font positioning anchors when rendering Hindi. The Adobe core font metrics are distributed with `vendor/Adobe-AFM-readme.txt`.
