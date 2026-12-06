# CHANGELOG — IT Task List Management

All notable changes to this project are recorded here. Versions use one digit after the decimal point (… v1.8, v1.9, v2.0).

## [v4.1] — 2026-12-06
### Fixed
- Upload error «You do not have permission to call DriveApp.Folder.createFolder» (seen by Mohamed Saleh). Cause: the platform account's Google authorization did not include **write** access to Google Drive (the consent was partial or had been withdrawn). Fix on the owner side: run `setupAttachments` once and grant **all** permissions.
### Added
- Clear Arabic message for users when Drive authorization is missing, instead of Google's technical text.
- Automatic e-mail to the owner with the fix steps when this happens (at most once every 6 hours); `Audit` entry `driveAuthError` with the user and file.
- `setupAttachments` now **proves write access** by creating and trashing a test folder, and shows «صلاحية Drive تعمل ✓»; it fails visibly if Drive write access is still missing. `Audit`: `driveAuthOk`.

## [v4.0] — 2026-12-02
### Changed
- **Only admins («تحكم كامل») can change the due date of an existing task.** The server refuses a different due date from editors with «تغيير تاريخ الاستحقاق متاح لصلاحية «تحكم كامل» فقط»; in the form the field is locked for editors with the note «تغيير الاستحقاق للمسؤول فقط». Editors still set the due date when **creating** a task (required field). The due date can never be blanked.
### Added
- A due-date change adds «تاريخ الاستحقاق: old ← new» to the task's update log and a `changeDueDate` entry (old → new, who) to `Audit`.

## [v3.9] — 2026-12-02
### Added
- **Weekly automatic overdue reminder — every Sunday at 09:00 (Asia/Riyadh).** Same e-mail as the bulk reminder: one message per assignee with all of his/her overdue tasks and the note «تذكير أسبوعي تلقائي». Replies go to the admin who switched it on.
- After each run, a **summary e-mail** to that admin: who received how many tasks, who was skipped and why, and how many overdue tasks have no assignee.
- On/off control (admins only) at the top of the «تذكير جماعي للمتأخرة» window, with who switched it on, since when, and the last run with sent/skipped counts.
- Server: `apiGetWeeklyReminder`, `apiSetWeeklyReminder` (admins only), trigger `sendWeeklyOverdueReminder` (time-based, `onWeekDay(SUNDAY).atHour(9)`, Google runs it within that hour). Switching on twice keeps a single trigger; other triggers (daily digest) are untouched. State kept in Script Properties.
- Per task: counters + update-log line «تذكير أسبوعي تلقائي بالمتأخرة إلى …»; `Audit`: `weeklyReminderOn/Off` and one `weeklyReminder` entry per recipient.
### Changed
- The manual bulk reminder and the weekly run share one sending routine (same skips: no e-mail, reminded in the last 5 minutes, no assignee; daily e-mail quota respected).

## [v3.8] — 2026-12-02
### Added
- **«تذكير جماعي للمتأخرة» · Bulk overdue reminder** (task list toolbar, admins only, with the number of overdue assigned tasks). One e-mail per assignee listing **all** of his/her overdue tasks (ID, task, due date, days late, priority, progress).
- Preview window before sending: summary (overdue tasks, assignees, without e-mail, overdue without assignee), one block per assignee with a checkbox and the task list, «تحديد الكل / إلغاء التحديد», notes for all messages (≤ 1,000 chars), CC me, and a confirmation. After sending: who received how many tasks, and who was skipped and why.
- Server calls `apiPreviewBulkReminder`, `apiSendBulkReminder` (admins only). People without an e-mail are skipped; tasks reminded in the last 5 minutes are left out; one failed recipient does not stop the others; the Google daily e-mail quota is checked.
- Per task: `LastReminderAt` / `LastReminderBy` / `ReminderCount` updated and a line «تذكير جماعي بالمتأخرة إلى …» added to the update log. `Audit`: one `sendBulkReminder` entry per recipient with the task IDs.

## [v3.7] — 2026-12-02
### Added
- **Reminder e-mail to the assignee, per task.** 🔔 button on every open task with an assignee (task list row and task form). It opens a window showing the recipient (name + e-mail), due date / days late, status, priority and progress, with an optional **notes** box (up to 1,000 characters) that is added to the e-mail, and a «إرسال نسخة إليّ · CC me» option.
- E-mail: bilingual RTL HTML + plain text; subject «تذكير بمهمة · Task reminder — {title} ({ID})»; sender name «ITOC — نظام إدارة المهام»; **Reply-To = the person who sent the reminder**; button to open the platform.
- Server call `apiSendReminder` (editors and admins; viewers refused). Recipient e-mail comes from the `Team` tab, then the `AllowedUsers` name column. Closed tasks (completed/cancelled) and tasks without an assignee are refused; one reminder per task every 5 minutes (prevents double sends).
- New server-owned columns in `Tasks`: `LastReminderAt`, `LastReminderBy`, `ReminderCount` (added automatically). The bell shows the count; its tooltip and the window show the last reminder.
- Each reminder adds a line to the task's update log («تذكير بالبريد إلى …» with the notes) and to `Audit` (`sendReminder`, recipient, CC).

## [v3.6] — 2026-11-15
### Added
- **Access levels** (column `role` in `AllowedUsers`), enforced on the server for every call and reflected on screen:
  - `admin` — **تحكم كامل**: everything, incl. deleting tasks, Team edits and the permissions panel.
  - `editor` — **إضافة وتعديل**: add/edit tasks, upload attachments, delete own uploads. No task deletion, no Team or permission changes.
  - `viewer` — **اطلاع فقط**: read everything, open tasks read-only, download attachments, export. No changes.
- **«الصلاحيات» panel** (admins only; hidden for others and refused by the server): list with level, status, last sign-in (from `AccessLog`) and notes; search and filters; add user (university e-mail only), change level, suspend/reactivate, remove. Changes apply immediately and are written to `Audit` (e.g. `viewer → editor`).
- Safeguards: the owner always keeps full control and cannot be removed; an admin cannot downgrade, suspend or remove himself; adding an e-mail that is already listed is refused.
- Header shows the signed-in user's level; read-only notice on task view for viewers.
- `AllowedUsers` role column gets a dropdown (admin / editor / viewer).
### Changed
- Legacy role value `user` is treated as `editor` (no change for existing team members).
- Deleting a task is now admin-only (was available to all listed users).
- Team member edits are admin-only.

## [v3.5] — 2026-11-15
### Added
- **Click a number → see its tasks.** Every number is now clickable and opens a window listing exactly the tasks behind it, with the current filters applied:
  - Summary «المؤشرات العامة»: Total, Open, Completed, Overdue, Review, Progress, Closed, On-time (period + sector filters).
  - Dashboard KPI tiles (sector filter).
  - Every number in «الأداء حسب عضو الفريق» and «الأداء حسب القطاع» (narrowed to that member / sector).
- Definitions: Open = not completed/cancelled · Overdue = open and past due date · Progress = all non-cancelled tasks · Closed/Completed = completed · On-time = completed on or before the due date.
- In the window: ID, task (with paperclip count), sector, assignee, priority, due date (days late), status, progress; overdue first. Click a row to open the task; «تصدير هذه القائمة» exports the list (CSV/Excel). Close with ×, Esc or a click outside. Keyboard: Tab to a number, Enter to open.

## [v3.4] — 2026-11-15
### Added
- **Task attachments** — section «5. المرفقات · Attachments» in the task form: drag & drop or click to choose, download, delete. On a new task, chosen files are queued and upload right after the first save.
- Files are stored in Google Drive in a folder next to the Sheet (`ICTD Task Register — المرفقات (Attachments)`), one sub-folder per task (named with the Task ID). They are **not shared** — downloads go through the platform, so the access list applies.
- New sheet `Attachments`: AttachmentID · TaskID · FileName · MimeType · Size · FileId · UploadedBy · UploadedByName · UploadedAt.
- Server calls `apiUploadAttachment`, `apiDownloadAttachment`, `apiDeleteAttachment` (each checks the signed-in account). Limits: 10 MB per file, 20 files per task, common work file types only (checked in the browser and on the server).
- Every upload / deletion adds a line to the task's update log and to `Audit`.
- Delete rights: the uploader or an admin. Deleted files go to the Drive trash (recoverable for 30 days).
- Deleting a task moves its attachments and folder to the Drive trash.
- Paperclip count next to each task in the task list and on Kanban cards.
- `setupAttachments` (also in the sheet menu) — run once from the editor to allow Google Drive access and create the folder; menu item «فتح مجلد المرفقات».
- Workflow (autodeploy v1.6): a commit message containing `[push-only]` pushes the code without changing the live version (used when a new Google permission must be approved first).

## [v3.3] — 2026-11-03
### Added
- **Automatic Apps Script update from GitHub** (same mechanism as the SOP platform): `.github/workflows/deploy-apps-script.yml` (clasp 2.4.2) pushes `apps-script/` to the project bound to the Task Register Sheet and moves the existing web-app deployment to a new version on every change — same /exec URL. Guide: `AUTODEPLOY.md`.
- Server files now live in the repo under `apps-script/` (`Code.gs`, `Index.html`, `Logos.html`, `Denied.html`).
- The workflow defaults to this platform's live deployment ID, so only two secrets are needed: `CLASPRC_JSON`, `SCRIPT_ID`.
- **Safety check (autodeploy v1.5):** before pushing any file, the workflow confirms that the project behind `SCRIPT_ID` owns this platform's web-app deployment; otherwise it stops with «SCRIPT_ID points to a different Apps Script project» and pushes nothing.
### Changed
- Repository layout matches the platform repo: sign-in page at the root (`index.html`, `assets/`), server code in `apps-script/`.
- `DEFAULT_ALLOWED` in `Code.gs` is empty (the repo is public); the access list lives only in the `AllowedUsers` tab.
- README: automatic update section; older manual update steps kept for reference.

## [v3.2] — 2026-10-24
### Changed
- **GitHub sign-in page (`github-landing/index.html`)** now matches the ICTD Daily Check Report sign-in page exactly: Secure Access Kit layout (logo band, purple→blue line, centred card, plain purple footer with ITOC credit and version).
- Title «الدخول إلى نظام إدارة المهام» and subtitle «IT Task List Management — متاح لفريق الإدارة التنفيذية للاتصالات وتقنية المعلومات فقط», same pattern as the Daily Check Report.
### Not changed
- Apps Script files (`Code.gs`, `Index`, `Denied`, `Logos`) are identical to v3.1 — no redeploy needed. The platform itself keeps the SRU Brand Kit look.

## [v3.1] — 2026-10-24
Applies the **SRU Brand Kit** (`ictsru.github.io/brand`, live v1.1). All three pages now **link** to the shared Brand files, so a later Brand update reaches this platform without a code change.
### Changed
- **App (`Index.html`):** white brand bar `.sru-brandbar` with 40 px SRU (right) / ICTD (left) logos; purple header band uses the **SRU Tech Background · Network** (`.sru-tech-bg`); new footer `.sru-footer .sru-tech-bg-dark` with the «For Support» box (Dial * or servicedesk@sr.edu.sa), copyright/version note and the 32 px ITOC badge linked to the ITOC forms hub.
- **Access-denied page (`Denied.html`)** and **GitHub sign-in page (`github-landing/index.html`)**: same brand bar, tech-background band and footer.
- Logos and favicon load from `ictsru.github.io/brand/logos/`.
- Printing: header band prints with dark text on white (Brand removes the pattern in print); a one-line version note is printed instead of the footer.
### Added
- Resilience: if the Brand site can't be reached, logos fall back to the embedded copies (`Logos.html`) or `github-landing/assets/`, and a small built-in style keeps the brand bar and footer laid out in plain purple.
### Fixed
- Code comment for the CCCU → DSSC legacy mapping said "v3.0"; corrected to v1.4.

## [v3.0] — 2026-10-23
Applies **SRU Secure Access Kit v1.4** — the platform is now limited to signed-in Sulaiman Al Rajhi University accounts.
### Changed (deployment model)
- The app now runs **inside the Apps Script Web App** (`apps-script/Index.html`), deployed as *Execute as: Me · Who has access: Anyone within Sulaiman Al Rajhi University*. Same Web App URL.
- GitHub Pages now hosts only the branded **sign-in landing page** (`github-landing/`): no data, no API calls.
- Data access moved from public `doGet`/`doPost` JSON endpoints to `google.script.run` functions (`apiList`, `apiSaveTask`, `apiDeleteTask`, `apiSaveMember`, `apiDeleteMember`). The old JSON API and `API_KEY` are removed.
### Added
- **Access list** `AllowedUsers` (email, name, role, active, notes) seeded with the ICTD team; checked on page load **and on every server call** (`requireSruUser_`). Owner always allowed.
- **Access log** `AccessLog`: every sign-in with date, time, day (Asia/Riyadh), e-mail, result (دخول / مرفوض / غير مدرج), version; 30-min de-duplication.
- `Denied.html` page for non-university accounts and accounts not on the list.
- **Signed-in identity:** the header shows the user's name and e-mail; update-log entries, «أُسندت بواسطة» default and `CreatedBy` use the signed-in account. New column `UpdatedBy` (e-mail, set by the server) and `By` column in `Audit`.
- Sheet menu: setup, access list, 30-day sign-in summary, purge old logs, daily reminder, show Web App URL.
- `setup()` now also creates `AllowedUsers` / `AccessLog` and fills blank Team e-mails from the access list (existing values are kept).
- Reminder e-mails include a link to the platform.
### Removed
- Browser-only demo mode and the hidden Settings page (URL / API key / "your name" are no longer needed). JSON backup moved to the Summary page.
### Fixed
- Manager daily summary used the old completion rate as «نسبة الإنجاز»; it now reports progress and completion separately (same definitions as the app).

## [v2.1] — 2026-10-06
### Fixed
- Summary «نسبة الإنجاز» showed 0 % until a task was closed as Completed, ignoring the progress entered in each task. It now reflects actual progress: average Progress % of all non-cancelled tasks (completed = 100 %).
### Changed
- Former completion rate renamed «نسبة الإكمال · Completed %» (completed tasks ÷ total); separate «متوسط التقدّم» column merged into «نسبة الإنجاز».
- Dashboard: new KPI tile «نسبة الإنجاز · Progress».
- «في الموعد» shows — instead of 0 % when no task is completed yet.
- Short legend under the member table explaining the three measures.

## [v2.0] — 2026-10-06
### Changed
- **Settings page hidden** from the navigation menu; the connection is pinned in `CONFIG.API_URL`, so team members no longer see or change it.
- Administrators can still open Settings by adding `#settings` to the page address (e.g. `…/index.html#settings`).
- Demo-mode banner no longer links to Settings.
- Consolidated release of v1.0 – v1.9 (names list, sectors NOC/SOC/DSSC/AAU/ITOC/ICTD, Google Sheets link, logos, mobile/extension, one-line bold labels, «أخرى» free-text).

## [v1.9] — 2026-10-06
### Added
- Choosing **«أخرى · Other»** in Category or Source opens a required text field to specify it (hidden and cleared otherwise).
- Source list gains an «أخرى · Other» option.
- New columns `CategoryOther` and `SourceOther` (added automatically to the `Tasks` sheet by `Code.gs`); the specified text shows in the task list, search and CSV export as «أخرى: …».

## [v1.8] — 2026-10-06
### Changed
- Every form field label now sits on **one line**: Arabic title + required mark (*) + English title, so all fields in a row align at the same height.
- All titles and labels in **bold** (field labels, English sub-labels, section and page titles, KPI and summary captions).
- Uniform 40px height for text, date and select fields; shortened long English sub-labels.

## [v1.7] — 2026-10-06
### Added
- Team: **Mobile** (رقم الجوال, format 05XXXXXXXX or +9665XXXXXXXX) and **Extension** (الرقم الداخلي) fields in the member form and team table; email and mobile are clickable (mailto / tel).
- `Code.gs`: `Team` sheet gets `Mobile` and `Extension` columns automatically (existing sheets are upgraded in place); numbers are stored as text to keep leading zeros.
### Fixed
- Blank gap in the team table's email column (cell display style).

## [v1.6] — 2026-10-06
### Added
- Official logos: Sulaiman Alrajhi University (header right), ICTD (header left), ITOC (footer bottom-left, linked to the ITOC forms hub).
- Logos embedded in `index.html` as data URIs so the page shows them even when opened alone; source files kept in `assets/` (ITOC resized to 400×160).

## [v1.5] — 2026-10-06
### Changed
- `CONFIG.API_URL` set to the production Apps Script Web App linked to the Google Sheet «سجل مهام تقنية المعلومات - ICTD Task Register»; the app now opens connected for every user (demo mode only if the URL is cleared).
- README records the Sheet ID and Web App URL.
- «العودة للوضع التجريبي» now works even with a pinned URL (per-browser demo flag).

## [v1.4] — 2026-10-06
### Changed
- Sector **CCCU** replaced by **DSSC** (code `DSSC`) in all sector lists, filters, dashboard and summary.
- Records saved earlier with sector `CCCU` are shown as DSSC automatically.

## [v1.3] — 2026-10-06
### Added
- New sector **ICTD** (code `ICTD`) in all sector lists, filters, dashboard chart and summary tables.

## [v1.2] — 2026-10-06
### Changed
- Sector «العمليات · Operation» replaced by **ITOC** (code `ITOC`) in all sector lists, filters, dashboard and summary.
- Records saved earlier with sector `Operation` are shown as ITOC automatically.

## [v1.1] — 2026-10-06
### Changed
- All name dropdowns (Assigned To, Assigned By, Reviewer, assignee filter, Team form, Settings "your name") now use the official ICTD names list (`TEAM_NAMES`, 14 names) with the placeholder «اختر الاسم».
- Team tab lists every official name; role, sector and email are added per name (one record per name).
- Demo data uses the official names; demo storage keys renamed so v1.0 sample data is not reused.
### Added
- `Code.gs` `setup()` seeds the official names into the `Team` sheet (skips names already present).

## [v1.0] — 2026-10-06
### Added
- Single-page app `index.html` (Arabic RTL, bilingual labels, SRU identity: Cairo font, purple/blue tokens, official header band, ITOC footer link).
- **Register / Edit** form in 4 sections: task details, assignment & schedule, tracking & progress, review & sign-off.
- Auto Task ID (`TSK-YYYYMMDD-NNNN` from the server; local ID in demo mode).
- Automatic **update log** recording status changes, re-assignment, review decisions and free-text notes with date and user name.
- **Task List** with search, 6 filters, table and Kanban board views, inline status change, CSV export (Excel-compatible, UTF-8 BOM).
- **Dashboard**: 6 KPI tiles, 4 charts (status, sector, member workload, open-by-priority), overdue and due-in-7-days lists.
- **Summary report** with period/sector filters, per-member and per-sector performance tables, risk list, print/PDF.
- **Team** management (name, role, sector, email, active).
- **Settings**: Apps Script URL, optional API key, user name, JSON backup, demo data.
- Google Apps Script backend `Code.gs`: `setup()`, `doGet` (list / get / stats / ping), `doPost` (saveTask / deleteTask / saveMember / deleteMember), script lock, audit log, formula-injection guard.
- Daily email automation: `installDailyReminder()` / `sendDailyDigest()` (07:00 Riyadh, weekends skipped).
- Browser-only demo mode with sample data when no backend URL is configured.
