# TA & Diary

[Open TA & Diary on GitHub Pages](https://gsnlog.github.io/ta-diary/)

An installable G.54 weekly diary and monthly Travelling Allowance journal. GitHub hosts the application files. Entries stay in browser storage until you deliberately share, export or sync them.

[About](./about.html) · [Privacy Policy](./privacy.html) · [Terms & Conditions](./terms.html)

### Account profiles and deletion

- Open the **Profiles** button (two people) or choose **Profile → Manage profiles** in Weekly Diary. Select **New profile**, enter a profile name or employee name and choose **Create profile**. A profile name labels the diary in the app. Reports use the employee name.
- Save diary changes before switching. Select a profile, then choose **Edit active profile** to change names, employee details or railway. Each profile has its own diary, TA journal, drafts, private trains and sync history. You can create, switch and edit profiles offline, including under a connected account. Anyone with access to this browser can read local records.
- Existing records and the original Drive backup remain under **Original profile**. When connecting a device diary, verify the Google email and choose whether to move it. If the original backup belongs to someone else, choose **Move local diary as a new profile instead**. A move takes effect on confirmation. Drafts stay on the device.
- Use **Sync → Device to Drive** for the active profile. On another device choose **Sync → Browse Drive profiles**, sign in, select the matching profile, review and confirm. The short ID distinguishes profiles with similar names. Repeat for each profile you want offline. **Switch account** opens a local copy for a different Google account. **Sign out** returns to device-only profiles.
- **Delete active profile** removes the selected profile from this browser. To remove its Drive copy too, first use **Sync → Delete personal data → Delete Drive backup**. Each action requires typing DELETE. Remove other device and file copies separately. Deleting the last connected profile on this device returns you to local diaries.

## Accessibility and phone controls

Open **Accessibility settings** in the toolbar or **Menu → Accessibility** on a narrow screen. Adjust scale from 50% to 150%, switch on higher contrast or larger controls, reduce motion, or underline links. **Reset defaults** returns to 100%. Settings stay in this browser across profiles and work offline. Printed reports keep their original size.

At 640 CSS pixels wide or less, the top menu opens a side panel. On phones in portrait or landscape, the week list scrolls away and a compact bar with **Weeks**, **Save diary** and **Export** appears at the bottom once the main actions scroll out of view. The week picker includes every week that overlaps the month. TA Journal offers a floating Export button when its regular exports scroll away.

## Publish the app

1. Extract `TA-Diary-GitHub-Pages.zip` and upload the **contents** to the root of your GitHub repository on the `main` branch. The root should contain `index.html`, `sw.js`, `icons/` and `vendor/`. Keep the folder names intact. Do not upload the ZIP itself, backup files, personal reports or development output.
2. In the repository open **Settings → Pages**. Select **GitHub Actions**. Include the hidden `.github/workflows/timetable.yml` and `scripts/` from the ZIP. Include the `train-sources/` folder. When upgrading, remove the old combined timetable files from the repository root. Run **Build timetable and publish Pages**. See [GitHub Pages publishing instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
3. Open the HTTPS address shown by GitHub on each device. Use the same URL each time. Wait for **Available offline** at the bottom. Test once with the internet off.
4. Use **Install app** in Chrome or Edge on PC or Android. On iPhone or iPad use Safari → Share → Add to Home Screen. Install before entering real data because some platforms give an installed app separate storage.

To preview from the source workspace on a Windows PC with Python 3, run **Start TA and Diary.cmd**. The preview uses [127.0.0.1 on port 8134](http://127.0.0.1:8134/). Local preview data and hosted data are separate. Use a backup to transfer records. Opening the HTML file directly does not provide an installable app.

## Record work and travel

- In **TA profile**, choose **Railway header** and select **Save TA details**. Southern Railway is the default, including for older backups. Select Indian Railway to change the bilingual heading in TA and Diary PDFs, printouts and Excel files. The saved profile applies to every month.
- In **Weekly Diary**, select the month and press **Load diary**. Use the week index to jump to any Sunday–Saturday block. Dates shared between adjacent months use the same record.
- Choose travel, HQ, rest, national holiday, leave or another day type. For a remark without travel, type in the remark area without adding a movement. Use **Add movement** for up to 12 legs. **Copy day** and **Paste day** transfer movements between dates. The controls on each movement also copy or paste a single leg.
- Enter work directly on the day or open **Progress/Remark** and edit **Work done**. Both show the same text. Clearing it clears both. For older records with separate values, the diary remark is shown first.
- In **Progress/Remark**, optionally enter **Reports submitted**. Choose **Apply progress**, then **Save diary**. This entry appears in the last column of the G.54 form and does not create a TA claim. Each weekly heading uses the Saturday ending date.
- For train travel, type a five-digit train number, then choose the departure and arrival stations. Check the scheduled times and edit them as needed. For longer trips, select **Multi-day Movement** and set an arrival date. Complete the destination and arrival time on the arrival date.
- Open **Readiness checklist** to review missing information. Use **Save diary** for all changed dates. Unsaved changes can be recovered from a local draft for up to seven days. Reports and backups include saved records only.
- In **TA profile → Rates**, choose **Ordinary** or **Enhanced**. Both use the first departure and final arrival, including stops. Up to six hours earns 0.30 points, over six through twelve earns 0.70 and over twelve earns 1.00. Each date contributes to one column. A manual entry overrides that day’s calculation. Use the calculator button to restore it.
- Your selection is the default for new entries in the profile. Changing it moves the current month’s points, including manual values, to the selected category. Review and select **Save diary** to keep that change. Older diaries keep their saved categories until you change them. **TA Journal** and exports show separate totals. On small screens, scroll sideways within the table to see the rates and edit a date.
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

Open the **Timetables** page from the desktop navigation or the mobile side menu to search by train number, name, station code or station name. Select **Scheduled from origin today (IST)** to filter by the scheduled departure day in India. The filter cannot detect delays or cancellations. Choose **RailRadar** beside a train to open its running status and details in a new tab. This needs an internet connection and sends the train number to RailRadar. The app does not import or store RailRadar results.

**Timetables > Add train** saves a private train. Enter a five-digit number, running days and stops in order. Use day 2 for an arrival after midnight. Find your train by number to edit or delete it. Private trains take priority if a later public update adds the same number. They stay in this browser profile until you share a backup or confirm Drive sync. They are excluded from the GitHub catalogue. Use separate browser profiles on shared devices.

**Automatic updates.** While online the app checks the version at launch, on reconnect, when returning to the foreground after a minute, and every 30 minutes while visible. Use **Sync** to check the app and public timetable immediately, or **Timetables > Sync now** for the timetable alone. A closed app checks when next opened. The first sync saves all listed routes in browser storage. Later updates fetch only changed routes. The app checks their hashes before replacing the saved timetable. If an update fails, the previous copy remains usable. Existing diary times stay unchanged.

### January 2027 timetable

The 78 services use the existing [ConfirmTkt](https://www.confirmtkt.com/train-schedule) timetable saved on 26 December 2026. The January update covers specific changes. The check date records the most recent review of a service, which may cover only some stops.

From 1 January, use 56837/56838 for Tiruchchirappalli–Karur, 56839/56840 and 56841/56842 for Salem–Karur. Search by the former numbers 76809/76810, 76821/76822 or 76823/76824 to find the replacements. Existing diary entries keep their numbers. See the [Salem Division report](https://www.mirrornow.in/coimbatore-news/salem-railway-division-renumbering-passenger-trains-january-2027-article-156601197) and [January timetable changes](https://indianexpress.com/article/india/southern-railway-new-timetable-january-2027-74-trains-speed-up-11023892/).

Selected corrections cover the [Danishpet stop on 16087](https://www.ixigo.com/trains/16087), [16834 departure](https://tamil.abplive.com/news/trichy/trichy-division-new-train-schedule-time-change-memu-mayiladuthurai-karaikal-283141), and timings on [17236](https://www.railyatri.in/live-train-status/17236-), [16232](https://www.confirmtkt.com/train-running-status/16232), [16845](https://www.confirmtkt.com/train-schedule/16845-erode-sengottai-express) and [76814](https://www.confirmtkt.com/train-schedule/76814-Salem---Cuddalore-Port-Demu). Check your date and route on [NTES](https://enquiry.indianrail.gov.in/mntes/).

### Updating the public catalogue

The individual sources in the repository and the routes served by Pages are public. Only include schedules you can redistribute for offline use. The app has no combined timetable export.

1. On GitHub edit the corresponding file under `train-sources/`, named with the five-digit train number (for example `12083.csv`). In the local authoring workspace, `package-release.py` splits the single local master `timetable.csv` into these files. Use UTF-8 CSV and keep the header names. Import train numbers as text in Excel to preserve leading zeros. Keep one row per stop and repeat the train details consistently. Never add staff information or private schedules to this file.
2. Use consecutive sequences from 1, journey days from 1 to 9, increasing distances and 24-hour HH:MM times. Leave the origin arrival and final departure blank. Use YYYY-MM-DD dates and running days such as Daily or "Mon, Wed, Fri". Travel time and halt minutes are recalculated for JSON.
3. Commit the CSV. [GitHub Actions](https://github.com/gsnlog/ta-diary/actions/workflows/timetable.yml) validates the sources and deploys individual route files with a version manifest to Pages. A validation error stops deployment. Check the workflow log, fix the indicated row and commit again. Run `python scripts/build_timetable.py` for a local check.

The original 77 numbers are included. The [Tiruchchirappalli to Mayiladuturai service](https://www.confirmtkt.com/train-schedule/16834) previously listed under 16234 is included under [its corrected number 16834](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2034437&lang=2&reg=48). The [Maveli Express](https://www.confirmtkt.com/train-schedule/16234) uses 16234 [from 1 January 2027](https://udayavani.com/karnataka/mangaluru-vande-bharat-express-train-numbers-change-january-2027-743585?lang=en). Existing diary entries retain their saved train numbers and times.

Enter a five-digit train number for automatic lookup in this profile’s private trains and the downloaded public timetable, even offline. If there is no match, enter stations and times manually.

## Transfer records using Gmail or another file service

1. Choose **Sync → Download backup** for each profile. Keep independent copies outside the browser. Use **Share file** where supported or attach the JSON file in Gmail yourself. You can also put it in a private Drive, OneDrive or other cloud folder.
2. On the other device, save the attachment, open the matching profile and select **Sync → Import backup**. Choose the JSON file and review the incoming record count and name.
3. **Merge backup** keeps unique days and brings across newer edits and deletions. When both devices changed the same record independently, select which version to keep. **Replace from file** discards local-only records after confirmation. Make a separate backup first.
4. Transfer a fresh file after editing. A mailed attachment is a snapshot. Existing Android ZIP files and SQLite databases have a different format.

Records are stored in localStorage, subject to browser quotas. Clearing site data, removing a browser profile or losing the device can erase entries. Avoid private browsing. Backups contain unencrypted personal and pay details. Only use trusted devices and private destinations. Keep personal files out of the public site. Other pages hosted on the same web origin can access its storage, so use an origin you control.

## Google Drive sync

The [hosted app](https://gsnlog.github.io/ta-diary/) already has a Google Web client ID. Open **Sync**, choose a direction and sign in. Check the email, profile, additions, changes and removals before confirming. **Cancel** leaves the copies unchanged.

- **Device to Drive** uploads the saved profile, all months and private trains. This replaces the matching Drive backup. On the first upload the local profile becomes available under your Google account. If another profile already occupies its place, the app creates a separate backup.
- **Drive to device** replaces the selected account profile on this device. The backup in Drive stays unchanged. Use **Browse Drive profiles** to download a different profile.
- **Merge both copies** keeps each whole saved device date, even over newer Drive dates. It restores missing or cleared dates from Drive and offers conflict review for TA details and private trains.

One-way sync removes any records present only at the destination. Save a file backup first if those records matter. Unsaved drafts stay local. No sync runs in the background.

### Set up Drive on another host

1. In a Google Cloud project, enable the Drive API. Configure the OAuth consent screen and permitted users. Create a **Web application** OAuth client. Register the exact HTTPS origin, for example `https://yourname.github.io` without the repository path. For a local test also register `http://127.0.0.1:8134`.
2. Add the Drive app data scope `https://www.googleapis.com/auth/drive.appdata` and your test accounts. Replace `googleClientId` in `config.js` with your own public Web client ID ending in `.apps.googleusercontent.com`. Never include a client secret. Leaving the ID empty enables **Sync → Set up Drive on this device** for per-device configuration. Increment the cache version in `sw.js`, publish the changed files and close existing tabs and app windows to allow the update to activate.
3. Choose **Sync → Device to Drive → Sign in with Google**. Use the same Google account on both devices. Sync from the device with the entries you want to keep. Review the date list before confirming. There is no automatic background sync.
4. The app uses the [Google Identity token flow](https://developers.google.com/identity/oauth2/web/guides/use-token-model) and the [Drive application data folder](https://developers.google.com/workspace/drive/api/guides/appdata). The Drive copy is hidden from the normal Drive file list. The access token is held in memory. **Sign out** forgets that token and leaves local records in place. Access can also be revoked in your Google account. Keep file backups in case a sync fails or simultaneous writes overlap.

## Maintenance

No build or npm install is required to run the published site. Increment `cacheName` in `sw.js` for each app release (CSV-only changes use the generated version) and keep the precache list in sync with static files. Close all app windows after updating and reopen online. Keep the publication URL stable. The source workspace also contains these checks.

- `node --test tests/model.test.mjs` runs date, allowance, validation and merge tests with Node 24.
- `node tests/access.mjs` checks responsive navigation, floating actions, scale and offline preferences.
- `node tests/accounts.mjs` tests profile management, offline isolation, Google account checks and cross-device sync using simulated Drive files.
- `npm install --no-save --ignore-scripts exceljs@4.4.0 playwright-core@1.59.1` installs test dependencies. Set `CHROME_PATH` to a Chromium executable, then run `node tests/browser.mjs`. The test uses isolated browser profiles, a loopback server and simulated Google endpoints.
- `python package-release.py` generates the verified site-only ZIP from the source workspace.

The design, railway fields, rate logic, certificates, PDF layouts and local train catalogue were adapted from the supplied Asset Management project. This standalone app uses its own browser storage. It does not connect to the original Flask or SQLite service. Bundled Bootstrap Icons, ExcelJS, pdfmake, Carlito and Noto Sans Devanagari have license files in `vendor/`. The pdfmake 0.2.20 bundle includes a small change to skip missing font positioning anchors when rendering Hindi. The Adobe core font metrics are distributed with `vendor/Adobe-AFM-readme.txt`.
