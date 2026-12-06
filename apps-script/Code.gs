/**
 * =====================================================================
 *  IT Task List Management · إدارة مهام تقنية المعلومات — v4.1
 *  Sulaiman Al Rajhi University · ICTD · IT Operations Center (ITOC)
 *  Built on: SRU Secure Access Kit v1.4 · Look: SRU Brand Kit (linked from ictsru.github.io/brand)
 * ---------------------------------------------------------------------
 *  Files:  Code.gs · Index.html · Logos.html · Denied.html
 *  Attachments (v3.4): Google Drive folder next to the Sheet (one sub-folder per task) + sheet "Attachments".
 *          First time only: run  setupAttachments  from the editor and allow Google Drive access.
 *  Sheet:  «سجل مهام تقنية المعلومات - ICTD Task Register»
 *  Deploy: automatic — push apps-script/** to GitHub (ICTSRU/ittask) ▸ Actions ▸ Deploy Apps Script
 *          (manual fallback: Deploy ▸ Manage deployments ▸ ✏️ ▸ Version: New version)
 *          Execute as: Me  ·  Who has access: Anyone within Sulaiman Al Rajhi University
 *  Access: only active e-mails in sheet "AllowedUsers" (ACCESS_MODE = 'LIST')
 *  Log:    every sign-in → sheet "AccessLog"
 *  First run: select  setup  ▸ Run (creates Tasks/Team/Audit/AllowedUsers tabs)
 * =====================================================================
 */

/* ▼▼▼ CONFIG — Secure Access Kit ▼▼▼ */
const APP_NAME       = 'إدارة مهام تقنية المعلومات';
const APP_NAME_EN    = 'IT Task List Management';
const APP_VERSION    = '4.1';
const ALLOWED_DOMAIN = 'sr.edu.sa';
const FAVICON_URL    = 'https://ictsru.github.io/ITOC/assets/itoc-logo.png';

/* Access log */
const LOG_ENABLED        = true;
const LOG_SPREADSHEET_ID = '';            // '' = this spreadsheet
const SHEET_LOG          = 'AccessLog';
const LOG_TIMEZONE       = 'Asia/Riyadh';
const LOG_DEDUP_MINUTES  = 30;            // same user within N min = one entry (0 = every open)
const LOG_RETENTION_DAYS = 180;
/* Access list */
const ACCESS_MODE           = 'LIST';     // 'LIST' = AllowedUsers only · 'DOMAIN' = any @sr.edu.sa
const ACCESS_SPREADSHEET_ID = '';
const SHEET_ACCESS          = 'AllowedUsers';
const OWNER_EMAILS          = ['m.elmahdy@sr.edu.sa'];   // always allowed
const ACCESS_CACHE_SECONDS  = 120;

/* Default access list — added to AllowedUsers by setupAccessList() (existing rows are kept).
   v3.3: left empty because this file is published in the public GitHub repo (ICTSRU/ittask).
   The real list (e-mail, name, role, active) lives only in the AllowedUsers tab of the Sheet — manage people there.
   Format if ever needed: ['name@sr.edu.sa', 'Name as in TEAM_NAMES', 'admin'|'user', 'notes'] */
const DEFAULT_ALLOWED = [];
/* ▲▲▲ CONFIG — Secure Access Kit ▲▲▲ */

/* ▼▼▼ CONFIG — Task register ▼▼▼ */
const MANAGER_EMAIL = '';                 // receives the daily summary digest ('' = skip)
const TIMEZONE      = 'Asia/Riyadh';
const SHEET_TASKS   = 'Tasks';
const SHEET_TEAM    = 'Team';
const SHEET_AUDIT   = 'Audit';
const TASK_HEADERS = ['TaskID','Title','Description','Sector','Category','Priority','Source','TicketRef',
  'AssignedTo','AssignedBy','StartDate','DueDate','Status','Progress','CompletedDate','Reviewer',
  'ReviewDate','ReviewResult','ReviewNotes','UpdateLog','CreatedAt','UpdatedAt','CreatedBy',
  'CategoryOther','SourceOther',          // v1.9: free text when «أخرى» is selected
  'UpdatedBy',                            // v3.0: signed-in e-mail of the last editor (set by the server)
  'LastReminderAt','LastReminderBy','ReminderCount'];  // v3.7: reminder e-mails (set by the server only)
/* v3.7 — reminder e-mail to the assignee */
const REMINDER_COOLDOWN_MIN = 5;          // same task: at most one reminder every N minutes (prevents double sends)
const REMINDER_NOTES_MAX    = 1000;       // characters
const REMINDER_SENDER_NAME  = 'ITOC — نظام إدارة المهام · IT Task List';
const TEAM_HEADERS  = ['MemberID','Name','Role','Sector','Email','Active','Mobile','Extension'];
const AUDIT_HEADERS = ['Timestamp','Action','RecordID','Summary','By'];
/* v3.4 — task attachments */
const SHEET_FILES   = 'Attachments';
const FILE_HEADERS  = ['AttachmentID','TaskID','FileName','MimeType','Size','FileId','UploadedBy','UploadedByName','UploadedAt'];
const ATTACH_FOLDER_NAME = 'ICTD Task Register — المرفقات (Attachments)';
const PROP_ATTACH_FOLDER = 'ATTACH_FOLDER_ID';
const MAX_FILE_MB        = 10;   // per file (google.script.run payload stays well inside its limit)
const MAX_FILES_PER_TASK = 20;
const ALLOWED_EXT = ['pdf','png','jpg','jpeg','gif','webp','bmp','doc','docx','xls','xlsx','csv','ppt','pptx',
  'txt','log','json','xml','zip','rar','7z','msg','eml','vsd','vsdx','drawio'];
const TEAM_NAMES = ['Dr. Nasser Abounar','Mohamed ElMahdy','Mohamed Nawaz','Mohamed Omar','Mohamed Saleh',
  'Ammar Alrowedan','Nayed Alrashidi','Abd Alazez Alawaji','Azzam Alaqeel','Asma Alolayan',
  'Shath Albusyli','Inshrah Almutairi','عاطف النادي','سراج'];
const DATE_FIELDS  = ['StartDate','DueDate','CompletedDate','ReviewDate'];
const OPEN_EXCLUDE = ['completed','cancelled'];
/* ▲▲▲ CONFIG — Task register ▲▲▲ */

const LOG_HEADERS    = ['timestamp', 'date', 'time', 'day', 'email', 'result', 'version'];
const DAYS_AR_       = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const ACCESS_HEADERS = ['email', 'name', 'role', 'active', 'notes'];
/* v3.6 — access levels (column "role" in AllowedUsers). Legacy value "user" = editor. */
const ROLES = { admin: 3, editor: 2, viewer: 1 };          // admin = تحكم كامل · editor = إضافة وتعديل · viewer = اطلاع فقط
function normRole_(r) {
  r = String(r || '').trim().toLowerCase();
  if (r === 'user' || r === 'edit' || r === 'إضافة وتعديل') return 'editor';
  if (r === 'view' || r === 'read' || r === 'اطلاع فقط') return 'viewer';
  if (r === 'تحكم كامل') return 'admin';
  return ROLES[r] ? r : 'editor';
}

/* ============================== Web app ============================== */

function doGet() {
  const email = currentEmail_();
  const status = accessStatus_(email);
  if (status !== 'ok') {
    logAccess_(email || '(unknown)', status === 'list' ? 'not-listed' : 'denied');
    const d = HtmlService.createTemplateFromFile('Denied');
    d.appName = APP_NAME; d.appNameEn = APP_NAME_EN;
    d.userEmail = email || '';
    d.reason = status;
    return d.evaluate().setTitle(APP_NAME + ' | غير مصرح')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  logAccess_(email, 'granted');

  const t = HtmlService.createTemplateFromFile('Index');
  t.appName   = APP_NAME;
  t.appNameEn = APP_NAME_EN;
  t.version   = APP_VERSION;
  t.userEmail = email;
  t.dataJson  = safeJson_(getInitialData_(email));   // tasks + team + signed-in user, no extra round trip
  const out = t.evaluate().setTitle(APP_NAME_EN + ' | ' + APP_NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  if (FAVICON_URL) out.setFaviconUrl(FAVICON_URL);
  return out;
}

function getInitialData_(email) {
  return {
    ok: true,
    tasks: readAll_(SHEET_TASKS, TASK_HEADERS),
    team: readAll_(SHEET_TEAM, TEAM_HEADERS),
    attachments: publicAttachments_(),
    me: whoAmI_(email)
  };
}

function publicAttachments_() {
  return readAll_(SHEET_FILES, FILE_HEADERS).map(function (a) { delete a.FileId; return a; });
}

/* ================ Server calls from the page (google.script.run) ================
 *  EVERY function below starts with requireSruUser_() / requireRole_() — the page check alone is not enough.
 *  v3.6 levels: viewer = read + download · editor = add/edit tasks, upload, delete own files · admin = everything. */

function apiList() {
  const email = requireSruUser_();
  return getInitialData_(email);
}

function apiSaveTask(task) {
  const me = requireRole_('editor');
  const email = me.email;
  return withLock_(function () {
    const t = sanitize_(task, TASK_HEADERS);
    t.UpdatedBy = email;                                 // authoritative: set by the server, not the browser
    return { ok: true, task: saveTask_(t, me) };
  });
}

function apiDeleteTask(id) {
  const email = requireRole_('admin').email;
  return withLock_(function () {
    id = String(id || '');
    deleteRow_(SHEET_TASKS, TASK_HEADERS, 'TaskID', id);
    const removed = removeTaskAttachments_(id);           // files go to Drive trash (recoverable for 30 days)
    audit_('deleteTask', id, removed ? removed + ' attachment(s) moved to Drive trash' : '', email);
    return { ok: true };
  });
}

/* ===================== Reminder e-mail (v3.7) ===================== */

/** E-mail a reminder about one task to its assignee. opts = {notes, ccMe}. Editors and admins. */
function apiSendReminder(taskId, opts) {
  const me = requireRole_('editor');
  opts = opts || {};
  taskId = String(taskId || '');
  const notes = String(opts.notes || '').trim().slice(0, REMINDER_NOTES_MAX);
  const t = readAll_(SHEET_TASKS, TASK_HEADERS).filter(function (x) { return x.TaskID === taskId; })[0];
  if (!t) throw new Error('المهمة غير موجودة · Task not found');
  if (OPEN_EXCLUDE.indexOf(t.Status) !== -1) throw new Error('المهمة مغلقة (مكتملة أو ملغاة) — لا يُرسل لها تذكير · Task is closed');
  if (!t.AssignedTo) throw new Error('لا يوجد مُسند إليه لهذه المهمة · No assignee');
  const to = assigneeEmail_(t.AssignedTo);
  if (!to) throw new Error('لا يوجد بريد إلكتروني لـ «' + t.AssignedTo + '» — أضفه في تبويب «فريق العمل» · No e-mail for the assignee');

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_(SHEET_TASKS, TASK_HEADERS);
    const idx = findRow_(sh, TASK_HEADERS.indexOf('TaskID'), taskId);
    const col = function (h) { return TASK_HEADERS.indexOf(h) + 1; };
    const last = String(sh.getRange(idx, col('LastReminderAt')).getDisplayValue() || '');
    if (last) {
      const lastMs = new Date(last.replace(' ', 'T') + ':00+03:00').getTime();
      const mins = (Date.now() - lastMs) / 60000;
      if (mins >= 0 && mins < REMINDER_COOLDOWN_MIN)
        throw new Error('أُرسل تذكير لهذه المهمة قبل ' + Math.max(1, Math.round(mins)) + ' دقيقة — حاول بعد ' + REMINDER_COOLDOWN_MIN + ' دقائق · A reminder was just sent');
    }

    const appUrl = ScriptApp.getService().getUrl() || '';
    const cc = opts.ccMe && me.email && me.email !== to ? me.email : '';
    const mail = {
      to: to,
      subject: 'تذكير بمهمة · Task reminder — ' + t.Title + ' (' + t.TaskID + ')',
      htmlBody: reminderHtml_(t, me, notes, appUrl),
      body: reminderText_(t, me, notes, appUrl),
      name: REMINDER_SENDER_NAME,
      replyTo: me.email
    };
    if (cc) mail.cc = cc;
    MailApp.sendEmail(mail);

    const now = stamp_();
    const count = (parseInt(sh.getRange(idx, col('ReminderCount')).getValue(), 10) || 0) + 1;
    sh.getRange(idx, col('LastReminderAt')).setNumberFormat('@').setValue(now);
    sh.getRange(idx, col('LastReminderBy')).setValue(me.name || me.email);
    sh.getRange(idx, col('ReminderCount')).setValue(count);
    appendTaskLog_(taskId, me.name, 'تذكير بالبريد إلى ' + t.AssignedTo + (notes ? ' — ملاحظات: ' + notes.replace(/\s+/g, ' ').slice(0, 200) : ''), me.email);
    audit_('sendReminder', taskId, 'to ' + to + (cc ? ' · cc ' + cc : '') + (notes ? ' · with notes' : ''), me.email);
    return { ok: true, to: to, at: now, count: count };
  } finally {
    lock.releaseLock();
  }
}

/* ============ Bulk reminder for overdue tasks (v3.8, admins only) ============ */

/** Overdue open tasks grouped by assignee: [{assignee, email, tasks:[…]}] + tasks without an assignee. */
function overdueGroups_() {
  const today = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
  const od = readAll_(SHEET_TASKS, TASK_HEADERS).filter(function (t) { return OPEN_EXCLUDE.indexOf(t.Status) < 0 && t.DueDate && t.DueDate < today; });
  const by = {}, noAssignee = [];
  od.forEach(function (t) {
    if (!t.AssignedTo) { noAssignee.push(t.TaskID); return; }
    (by[t.AssignedTo] = by[t.AssignedTo] || []).push(t);
  });
  const groups = Object.keys(by).map(function (name) {
    const tasks = by[name].sort(function (a, b) { return a.DueDate.localeCompare(b.DueDate); }).map(function (t) {
      const f = reminderFacts_(t);
      return { TaskID: t.TaskID, Title: t.Title, DueDate: t.DueDate, late: f.late, priority: f.priority, status: f.status, Progress: t.Progress || '0', LastReminderAt: t.LastReminderAt || '' };
    });
    return { assignee: name, email: assigneeEmail_(name), tasks: tasks };
  }).sort(function (a, b) { return b.tasks.length - a.tasks.length || a.assignee.localeCompare(b.assignee); });
  return { groups: groups, noAssignee: noAssignee, today: today };
}

function apiPreviewBulkReminder() {
  requireRole_('admin');
  const g = overdueGroups_();
  return { ok: true, groups: g.groups, noAssignee: g.noAssignee };
}

/** opts = {assignees:[names], notes, ccMe}. One e-mail per assignee listing all of his/her overdue tasks. */
function apiSendBulkReminder(opts) {
  const me = requireRole_('admin');
  opts = opts || {};
  const wanted = (opts.assignees || []).map(String);
  if (!wanted.length) throw new Error('اختر مستلمًا واحدًا على الأقل · Select at least one assignee');
  return bulkSend_(me, wanted, opts.notes, !!opts.ccMe, '');
}

/** Shared core (button + weekly schedule). me = sender {email,name}; wanted = assignee names or null for all. */
function bulkSend_(me, wanted, notesIn, ccMe, logTag) {
  const notes = String(notesIn || '').trim().slice(0, REMINDER_NOTES_MAX);
  const opts = { ccMe: ccMe };
  const appUrl = ScriptApp.getService().getUrl() || '';
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const g = overdueGroups_();
    const sh = sheet_(SHEET_TASKS, TASK_HEADERS);
    const col = function (h) { return TASK_HEADERS.indexOf(h) + 1; };
    const sent = [], skipped = [];
    let quotaLeft = 9999;
    try { quotaLeft = MailApp.getRemainingDailyQuota(); } catch (e) {}
    g.groups.filter(function (x) { return !wanted || wanted.indexOf(x.assignee) !== -1; }).forEach(function (grp) {
      if (!grp.email) { skipped.push({ assignee: grp.assignee, reason: 'لا يوجد بريد' }); return; }
      // tasks reminded in the last few minutes are left out (prevents double sends)
      const tasks = grp.tasks.filter(function (t) {
        if (!t.LastReminderAt) return true;
        const mins = (Date.now() - new Date(t.LastReminderAt.replace(' ', 'T') + ':00+03:00').getTime()) / 60000;
        return !(mins >= 0 && mins < REMINDER_COOLDOWN_MIN);
      });
      if (!tasks.length) { skipped.push({ assignee: grp.assignee, reason: 'أُرسل تذكير قبل قليل' }); return; }
      if (quotaLeft < 1) { skipped.push({ assignee: grp.assignee, reason: 'انتهت حصة البريد اليومية' }); return; }
      const mail = {
        to: grp.email,
        subject: 'تذكير بالمهام المتأخرة · Overdue tasks — ' + tasks.length + (tasks.length === 1 ? ' مهمة' : ' مهام'),
        htmlBody: bulkReminderHtml_(grp.assignee, tasks, me, notes, appUrl),
        body: bulkReminderText_(grp.assignee, tasks, me, notes, appUrl),
        name: REMINDER_SENDER_NAME,
        replyTo: me.email
      };
      if (opts.ccMe && me.email !== grp.email) mail.cc = me.email;
      try { MailApp.sendEmail(mail); quotaLeft--; }
      catch (e) { skipped.push({ assignee: grp.assignee, reason: String(e.message || e) }); return; }
      const now = stamp_();
      tasks.forEach(function (t) {
        const idx = findRow_(sh, TASK_HEADERS.indexOf('TaskID'), t.TaskID);
        if (idx < 0) return;
        const count = (parseInt(sh.getRange(idx, col('ReminderCount')).getValue(), 10) || 0) + 1;
        sh.getRange(idx, col('LastReminderAt')).setNumberFormat('@').setValue(now);
        sh.getRange(idx, col('LastReminderBy')).setValue(me.name || me.email);
        sh.getRange(idx, col('ReminderCount')).setValue(count);
        appendTaskLog_(t.TaskID, me.name, (logTag || 'تذكير جماعي بالمتأخرة') + ' إلى ' + grp.assignee + (notes ? ' — ملاحظات: ' + notes.replace(/\s+/g, ' ').slice(0, 200) : ''), me.email);
      });
      audit_(logTag ? 'weeklyReminder' : 'sendBulkReminder', grp.assignee, 'to ' + grp.email + ' · ' + tasks.length + ' task(s): ' + tasks.map(function (t) { return t.TaskID; }).join(', ') + (mail.cc ? ' · cc ' + mail.cc : ''), me.email);
      sent.push({ assignee: grp.assignee, email: grp.email, tasks: tasks.length });
    });
    return { ok: true, sent: sent, skipped: skipped, noAssignee: g.noAssignee.length };
  } finally {
    lock.releaseLock();
  }
}

/* ============ Weekly automatic overdue reminder (v3.9) ============ */
const WEEKLY_HANDLER = 'sendWeeklyOverdueReminder';
const WEEKLY_PROP    = 'WEEKLY_REMINDER';          // JSON {by, byName, since, lastRun, lastSent, lastSkipped}
const WEEKLY_HOUR    = 9;                          // 09:00 Asia/Riyadh (Google runs it within that hour)
const WEEKLY_NOTE    = 'تذكير أسبوعي تلقائي من نظام إدارة المهام — نرجو تحديث حالة المهام المتأخرة ونسبة إنجازها.';

function weeklyState_() {
  let st = {};
  try { st = JSON.parse(PropertiesService.getScriptProperties().getProperty(WEEKLY_PROP) || '{}'); } catch (e) {}
  st.on = ScriptApp.getProjectTriggers().some(function (tr) { return tr.getHandlerFunction() === WEEKLY_HANDLER; });
  st.schedule = 'كل يوم أحد الساعة 9:00 صباحًا (توقيت الرياض)';
  return st;
}
function saveWeekly_(st) {
  const keep = { by: st.by || '', byName: st.byName || '', since: st.since || '', lastRun: st.lastRun || '', lastSent: st.lastSent || 0, lastSkipped: st.lastSkipped || 0 };
  PropertiesService.getScriptProperties().setProperty(WEEKLY_PROP, JSON.stringify(keep));
}

function apiGetWeeklyReminder() {
  requireRole_('admin');
  return { ok: true, weekly: weeklyState_() };
}

/** on = true → Sunday 09:00 trigger (replaces any existing); false → removed. */
function apiSetWeeklyReminder(on) {
  const me = requireRole_('admin');
  ScriptApp.getProjectTriggers().forEach(function (tr) { if (tr.getHandlerFunction() === WEEKLY_HANDLER) ScriptApp.deleteTrigger(tr); });
  const st = weeklyState_();
  if (on) {
    ScriptApp.newTrigger(WEEKLY_HANDLER).timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(WEEKLY_HOUR).inTimezone(TIMEZONE).create();
    st.by = me.email; st.byName = me.name; st.since = stamp_();
  }
  saveWeekly_(st);
  audit_(on ? 'weeklyReminderOn' : 'weeklyReminderOff', 'weekly', on ? 'Sunday ' + WEEKLY_HOUR + ':00 ' + TIMEZONE : '', me.email);
  return { ok: true, weekly: weeklyState_() };
}

/** Run by the Sunday trigger (no signed-in user): reminds every assignee with an e-mail, then e-mails a summary to the admin who switched it on. */
function sendWeeklyOverdueReminder() {
  const st = weeklyState_();
  const ownerEmail = String(st.by || OWNER_EMAILS[0] || '').toLowerCase();
  const me = whoAmI_(ownerEmail);
  const r = bulkSend_(me, null, WEEKLY_NOTE, false, 'تذكير أسبوعي تلقائي بالمتأخرة');
  st.lastRun = stamp_(); st.lastSent = r.sent.length; st.lastSkipped = r.skipped.length;
  saveWeekly_(st);
  try {
    if (ownerEmail) MailApp.sendEmail({
      to: ownerEmail, name: REMINDER_SENDER_NAME,
      subject: 'ملخص التذكير الأسبوعي بالمتأخرة · Weekly reminder summary — ' + st.lastRun.slice(0, 10),
      htmlBody: weeklySummaryHtml_(r)
    });
  } catch (e) { console.warn('weekly summary mail failed: ' + e); }
  return r;
}

function weeklySummaryHtml_(r) {
  const li = function (x) { return '<li>' + x + '</li>'; };
  const appUrl = ScriptApp.getService().getUrl() || '';
  return '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:620px;border:1px solid #e4dcef;border-top:4px solid #501e8c;border-radius:6px;padding:16px 18px">' +
    '<h3 style="margin:0 0 10px;color:#3a1464">ملخص التذكير الأسبوعي بالمهام المتأخرة</h3>' +
    (r.sent.length ? '<p style="margin:0 0 4px"><b style="color:#1a7f4b">أُرسلت ' + r.sent.length + ' رسالة:</b></p><ul style="margin:0 0 10px">' +
      r.sent.map(function (x) { return li(esc_(x.assignee) + ' — ' + x.tasks + ' مهمة'); }).join('') + '</ul>'
      : '<p style="margin:0 0 10px">لا توجد مهام متأخرة تحتاج تذكيرًا هذا الأسبوع ✓</p>') +
    (r.skipped.length ? '<p style="margin:0 0 4px"><b style="color:#a86400">لم تُرسل ' + r.skipped.length + ':</b></p><ul style="margin:0 0 10px">' +
      r.skipped.map(function (x) { return li(esc_(x.assignee) + ' — ' + esc_(x.reason)); }).join('') + '</ul>' : '') +
    (r.noAssignee ? '<p style="margin:0 0 10px;color:#6b5a80">' + r.noAssignee + ' مهمة متأخرة بلا مُسند إليه — تحتاج إسنادًا.</p>' : '') +
    (appUrl ? '<p style="margin:12px 0 0"><a href="' + appUrl + '" style="background:#501e8c;color:#fff;text-decoration:none;padding:8px 14px;border-radius:4px;display:inline-block">فتح نظام إدارة المهام</a></p>' : '') +
    '<p style="margin:12px 0 0;font-size:11px;color:#6b5a80">لإيقاف التذكير الأسبوعي: قائمة المهام ← «تذكير جماعي للمتأخرة» ← إيقاف.</p></div>';
}

function bulkReminderHtml_(name, tasks, me, notes, appUrl) {
  const th = function (x) { return '<th style="padding:7px 8px;text-align:right;color:#3a1464;background:#f0ebf8;font-size:12px">' + x + '</th>'; };
  const td = function (x, st) { return '<td style="padding:7px 8px;border-top:1px solid #e4dcef;font-size:13px;' + (st || '') + '">' + x + '</td>'; };
  return '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:680px;border:1px solid #e4dcef;border-top:4px solid #b42318;border-radius:6px;overflow:hidden">' +
    '<div style="background:#3a1464;color:#fff;padding:14px 18px;font-size:16px;font-weight:bold">⏰ تذكير بالمهام المتأخرة · Overdue tasks</div>' +
    '<div style="padding:16px 18px">' +
    '<p style="margin:0 0 10px">مرحباً ' + esc_(name) + '،</p>' +
    '<p style="margin:0 0 12px">يذكّرك <b>' + esc_(me.name || me.email) + '</b> بأن لديك <b style="color:#b42318">' + tasks.length + '</b> ' + (tasks.length === 1 ? 'مهمة متأخرة' : 'مهام متأخرة') + ' عن موعد الاستحقاق:</p>' +
    '<table style="border-collapse:collapse;width:100%"><tr>' + th('الرقم') + th('المهمة') + th('الاستحقاق') + th('التأخير') + th('الأولوية') + th('الإنجاز') + '</tr>' +
    tasks.map(function (t) {
      return '<tr>' + td('<span dir="ltr">' + esc_(t.TaskID) + '</span>', 'color:#6b5a80;white-space:nowrap') + td('<b>' + esc_(t.Title) + '</b>') +
        td('<span dir="ltr">' + esc_(t.DueDate) + '</span>', 'white-space:nowrap') + td(t.late + ' يوم', 'color:#b42318;font-weight:bold;white-space:nowrap') +
        td(esc_(t.priority || '—')) + td(esc_(t.Progress) + '%') + '</tr>';
    }).join('') + '</table>' +
    (notes ? '<div style="margin:14px 0 0;padding:12px 14px;border-right:4px solid #0a6eaa;background:#e6f3fa;border-radius:4px"><div style="font-size:12px;color:#0a6eaa;font-weight:bold;margin-bottom:4px">ملاحظات · Notes</div>' + esc_(notes).replace(/\n/g, '<br>') + '</div>' : '') +
    '<p style="margin:14px 0 0">نرجو تحديث حالة هذه المهام ونسبة إنجازها، أو تعديل موعد الاستحقاق بالتنسيق مع المسؤول.</p>' +
    (appUrl ? '<p style="margin:14px 0 0"><a href="' + appUrl + '" style="background:#501e8c;color:#fff;text-decoration:none;padding:9px 16px;border-radius:4px;display:inline-block">فتح نظام إدارة المهام · Open the platform</a></p>' : '') +
    '<p style="margin:14px 0 0;font-size:12px;color:#6b5a80">للرد اضغط «رد» وسيصل ردّك إلى ' + esc_(me.name || me.email) + ' · Reply goes to <span dir="ltr">' + esc_(me.email) + '</span></p>' +
    '</div><div style="background:#f0ebf8;color:#6b5a80;font-size:11px;padding:8px 18px">رسالة من نظام إدارة مهام تقنية المعلومات — ITOC · جامعة سليمان الراجحي</div></div>';
}

function bulkReminderText_(name, tasks, me, notes, appUrl) {
  return 'تذكير بالمهام المتأخرة · Overdue tasks\n\nمرحباً ' + name + '،\nيذكّرك ' + (me.name || me.email) + ' بأن لديك ' + tasks.length + ' مهام متأخرة:\n\n' +
    tasks.map(function (t, i) { return (i + 1) + '. ' + t.Title + ' (' + t.TaskID + ') — الاستحقاق ' + t.DueDate + ' — متأخرة ' + t.late + ' يوم — ' + t.Progress + '%'; }).join('\n') + '\n' +
    (notes ? '\nملاحظات:\n' + notes + '\n' : '') + (appUrl ? '\nفتح النظام: ' + appUrl + '\n' : '');
}

/** Assignee e-mail: Team tab (by name) → AllowedUsers name column. */
function assigneeEmail_(name) {
  const n = String(name || '').trim().toLowerCase();
  const ok = function (e) { e = String(e || '').trim().toLowerCase(); return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : ''; };
  const m = readAll_(SHEET_TEAM, TEAM_HEADERS).filter(function (x) { return String(x.Name).trim().toLowerCase() === n && x.Active !== 'No'; })[0];
  if (m && ok(m.Email)) return ok(m.Email);
  try {
    const sh = accessSheet_(false);
    if (sh && sh.getLastRow() > 1) {
      const r = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues()
        .filter(function (x) { return String(x[1]).trim().toLowerCase() === n && (x[3] === true || String(x[3]).toUpperCase() === 'TRUE'); })[0];
      if (r && ok(r[0])) return ok(r[0]);
    }
  } catch (e) { /* ignore */ }
  return '';
}

function reminderFacts_(t) {
  const today = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
  const late = t.DueDate && t.DueDate < today ? Math.round((new Date(today) - new Date(t.DueDate)) / 864e5) : 0;
  const st = { new: 'جديدة', assigned: 'مُسندة', in_progress: 'قيد التنفيذ', on_hold: 'معلّقة', under_review: 'قيد المراجعة' }[t.Status] || t.Status;
  const pr = { critical: 'حرجة', high: 'عالية', medium: 'متوسطة', low: 'منخفضة' }[t.Priority] || t.Priority;
  return { late: late, status: st, priority: pr };
}

function reminderHtml_(t, me, notes, appUrl) {
  const f = reminderFacts_(t);
  const row = function (k, v) { return '<tr><td style="padding:6px 10px;color:#6b5a80;white-space:nowrap">' + k + '</td><td style="padding:6px 10px;color:#241436"><b>' + v + '</b></td></tr>'; };
  return '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:620px;border:1px solid #e4dcef;border-top:4px solid #501e8c;border-radius:6px;overflow:hidden">' +
    '<div style="background:#3a1464;color:#fff;padding:14px 18px;font-size:16px;font-weight:bold">🔔 تذكير بمهمة · Task reminder</div>' +
    '<div style="padding:16px 18px">' +
    '<p style="margin:0 0 10px">مرحباً ' + esc_(t.AssignedTo) + '،</p>' +
    '<p style="margin:0 0 12px">يذكّرك <b>' + esc_(me.name || me.email) + '</b> بالمهمة التالية المسندة إليك:</p>' +
    '<table style="border-collapse:collapse;font-size:14px;width:100%;background:#f7f5fb;border-radius:4px">' +
    row('المهمة', esc_(t.Title)) + row('الرقم', '<span dir="ltr">' + esc_(t.TaskID) + '</span>') +
    row('الاستحقاق', '<span dir="ltr">' + esc_(t.DueDate || '—') + '</span>' + (f.late ? ' <span style="color:#b42318">(متأخرة ' + f.late + ' يوم)</span>' : '')) +
    row('الأولوية', esc_(f.priority || '—')) + row('الحالة', esc_(f.status || '—')) + row('نسبة الإنجاز', esc_(t.Progress || '0') + '%') +
    '</table>' +
    (notes ? '<div style="margin:14px 0 0;padding:12px 14px;border-right:4px solid #0a6eaa;background:#e6f3fa;border-radius:4px"><div style="font-size:12px;color:#0a6eaa;font-weight:bold;margin-bottom:4px">ملاحظات · Notes</div>' + esc_(notes).replace(/\n/g, '<br>') + '</div>' : '') +
    (appUrl ? '<p style="margin:16px 0 0"><a href="' + appUrl + '" style="background:#501e8c;color:#fff;text-decoration:none;padding:9px 16px;border-radius:4px;display:inline-block">فتح نظام إدارة المهام · Open the platform</a></p>' : '') +
    '<p style="margin:14px 0 0;font-size:12px;color:#6b5a80">للرد اضغط «رد» وسيصل ردّك إلى ' + esc_(me.name || me.email) + ' · Reply goes to <span dir="ltr">' + esc_(me.email) + '</span></p>' +
    '</div><div style="background:#f0ebf8;color:#6b5a80;font-size:11px;padding:8px 18px">رسالة من نظام إدارة مهام تقنية المعلومات — ITOC · جامعة سليمان الراجحي</div></div>';
}

function reminderText_(t, me, notes, appUrl) {
  const f = reminderFacts_(t);
  return 'تذكير بمهمة · Task reminder\n\nمرحباً ' + t.AssignedTo + '،\nيذكّرك ' + (me.name || me.email) + ' بالمهمة التالية:\n\n' +
    'المهمة: ' + t.Title + '\nالرقم: ' + t.TaskID + '\nالاستحقاق: ' + (t.DueDate || '—') + (f.late ? ' (متأخرة ' + f.late + ' يوم)' : '') +
    '\nالأولوية: ' + f.priority + '\nالحالة: ' + f.status + '\nنسبة الإنجاز: ' + (t.Progress || '0') + '%\n' +
    (notes ? '\nملاحظات:\n' + notes + '\n' : '') + (appUrl ? '\nفتح النظام: ' + appUrl + '\n' : '');
}

/* ========================= Attachments (v3.4) ========================= */

/** Upload one file to a task. file = {name, mime, b64}. Returns the new attachment record. */
function apiUploadAttachment(taskId, file) {
  const email = requireRole_('editor').email;
  taskId = String(taskId || '');
  file = file || {};
  const name = safeFileName_(file.name);
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (name.indexOf('.') < 0 || ALLOWED_EXT.indexOf(ext) < 0) throw new Error('نوع الملف غير مسموح · File type not allowed: .' + ext);
  const bytes = Utilities.base64Decode(String(file.b64 || ''));
  if (!bytes.length) throw new Error('الملف فارغ · Empty file');
  if (bytes.length > MAX_FILE_MB * 1024 * 1024) throw new Error('حجم الملف أكبر من ' + MAX_FILE_MB + ' ميجابايت · File larger than ' + MAX_FILE_MB + ' MB');
  if (findRow_(sheet_(SHEET_TASKS, TASK_HEADERS), TASK_HEADERS.indexOf('TaskID'), taskId) < 0) throw new Error('المهمة غير موجودة — احفظ المهمة أولاً · Task not found');
  const count = readAll_(SHEET_FILES, FILE_HEADERS).filter(function (a) { return a.TaskID === taskId; }).length;
  if (count >= MAX_FILES_PER_TASK) throw new Error('الحد الأقصى ' + MAX_FILES_PER_TASK + ' مرفقًا لكل مهمة · Max attachments per task reached');

  const me = whoAmI_(email);
  const mime = String(file.mime || '') || 'application/octet-stream';
  let driveFile;
  try { driveFile = taskFolder_(taskId).createFile(Utilities.newBlob(bytes, mime, name)); }
  catch (e) { throw driveError_(e, me, 'upload ' + taskId + ' · ' + name); }
  try { driveFile.setDescription('Task ' + taskId + ' · uploaded by ' + email + ' · ' + APP_NAME_EN); } catch (e) {}

  return withLock_(function () {
    const a = {
      AttachmentID: 'ATT-' + Utilities.getUuid().slice(0, 8).toUpperCase(),
      TaskID: taskId, FileName: name, MimeType: mime, Size: String(bytes.length),
      FileId: driveFile.getId(), UploadedBy: email, UploadedByName: me.name, UploadedAt: stamp_()
    };
    sheet_(SHEET_FILES, FILE_HEADERS).appendRow(FILE_HEADERS.map(function (h) { return clean_(a[h]); }));
    appendTaskLog_(taskId, me.name, 'إرفاق ملف: ' + name, email);
    audit_('uploadAttachment', taskId, name + ' (' + a.AttachmentID + ')', email);
    delete a.FileId;
    return { ok: true, attachment: a };
  });
}

/** Returns {name, mime, b64} — files are read through the platform (access list applies), never shared publicly. */
function apiDownloadAttachment(attId) {
  requireSruUser_();
  const a = findAttachment_(attId);
  const blob = DriveApp.getFileById(a.FileId).getBlob();
  return { ok: true, name: a.FileName, mime: a.MimeType || blob.getContentType(), b64: Utilities.base64Encode(blob.getBytes()) };
}

/** Uploader or an admin may delete. The Drive file goes to trash (recoverable for 30 days). */
function apiDeleteAttachment(attId) {
  const me = requireRole_('editor');                     // editors: own uploads only · admins: any
  const email = me.email;
  return withLock_(function () {
    const a = findAttachment_(attId);
    if (a.UploadedBy.toLowerCase() !== email && me.role !== 'admin') throw new Error('الحذف متاح لمن رفع الملف أو للمسؤول فقط · Only the uploader or an admin can delete');
    try { DriveApp.getFileById(a.FileId).setTrashed(true); } catch (e) { console.warn('trash failed: ' + e); }
    deleteRow_(SHEET_FILES, FILE_HEADERS, 'AttachmentID', a.AttachmentID);
    appendTaskLog_(a.TaskID, me.name, 'حذف مرفق: ' + a.FileName, email);
    audit_('deleteAttachment', a.TaskID, a.FileName + ' (' + a.AttachmentID + ')', email);
    return { ok: true };
  });
}

function findAttachment_(attId) {
  const a = readAll_(SHEET_FILES, FILE_HEADERS).filter(function (x) { return x.AttachmentID === String(attId || ''); })[0];
  if (!a) throw new Error('المرفق غير موجود · Attachment not found');
  return a;
}

function removeTaskAttachments_(taskId) {
  const list = readAll_(SHEET_FILES, FILE_HEADERS).filter(function (a) { return a.TaskID === taskId; });
  list.forEach(function (a) {
    try { DriveApp.getFileById(a.FileId).setTrashed(true); } catch (e) { console.warn('trash failed: ' + e); }
    try { deleteRow_(SHEET_FILES, FILE_HEADERS, 'AttachmentID', a.AttachmentID); } catch (e) {}
  });
  if (list.length) {
    try { const it = attachRoot_().getFoldersByName(taskId); while (it.hasNext()) it.next().setTrashed(true); } catch (e) {}
  }
  return list.length;
}

/** Root folder: created next to the Sheet on first use; its ID is kept in Script Properties. */
function attachRoot_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty(PROP_ATTACH_FOLDER);
  if (id) {
    try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* recreate below */ }
  }
  let parent = DriveApp.getRootFolder();
  try { const ps = DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId()).getParents(); if (ps.hasNext()) parent = ps.next(); } catch (e) {}
  const folder = parent.createFolder(ATTACH_FOLDER_NAME);
  folder.setDescription('Task attachments for ' + APP_NAME_EN + ' — managed by the platform; do not rename task folders.');
  props.setProperty(PROP_ATTACH_FOLDER, folder.getId());
  return folder;
}

function taskFolder_(taskId) {
  const root = attachRoot_();
  const it = root.getFoldersByName(taskId);
  return it.hasNext() ? it.next() : root.createFolder(taskId);
}

/** Adds a line at the top of the task's update log (same format as the page). */
function appendTaskLog_(taskId, name, text, email) {
  const sh = sheet_(SHEET_TASKS, TASK_HEADERS);
  const idx = findRow_(sh, TASK_HEADERS.indexOf('TaskID'), taskId);
  if (idx < 0) return;
  const logCol = TASK_HEADERS.indexOf('UpdateLog') + 1;
  const old = String(sh.getRange(idx, logCol).getValue() || '');
  const line = '[' + stamp_() + ' · ' + (name || email) + '] ' + text;
  sh.getRange(idx, logCol).setValue(clean_(line + (old ? '\n' + old : '')));
  sh.getRange(idx, TASK_HEADERS.indexOf('UpdatedAt') + 1).setValue(stamp_());
  sh.getRange(idx, TASK_HEADERS.indexOf('UpdatedBy') + 1).setValue(email);
}

function safeFileName_(n) {
  n = String(n || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/^[.\s]+/, '').trim();
  if (n.length > 120) { const dot = n.lastIndexOf('.'); const ext = dot > 0 ? n.slice(dot) : ''; n = n.slice(0, 120 - ext.length) + ext; }
  return n || 'file';
}

/** v4.1 — Drive authorization problems: clear message for the user + throttled e-mail alert to the owner. */
function isAuthError_(e) {
  return /permission|authori[sz]ation|Required permissions|insufficient|access denied|ليس لديك إذن/i.test(String((e && e.message) || e));
}
function driveError_(e, me, what) {
  if (!isAuthError_(e)) return e;
  const msg = String((e && e.message) || e);
  audit_('driveAuthError', what, msg.slice(0, 300), me && me.email);
  try {
    const cache = CacheService.getScriptCache();
    if (!cache.get('drive_auth_alert')) {
      cache.put('drive_auth_alert', '1', 6 * 3600);                 // at most one alert every 6 hours
      const owner = String(OWNER_EMAILS[0] || '');
      if (owner) MailApp.sendEmail({
        to: owner, name: REMINDER_SENDER_NAME,
        subject: '⚠ إجراء مطلوب: صلاحية Google Drive لمنصة إدارة المهام · Drive authorization needed',
        htmlBody: '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:620px;border:1px solid #e4dcef;border-top:4px solid #b42318;border-radius:6px;padding:16px 18px">' +
          '<h3 style="margin:0 0 10px;color:#b42318">تعذّر رفع مرفق بسبب صلاحية Google Drive</h3>' +
          '<p>حاول <b>' + esc_((me && (me.name || me.email)) || '—') + '</b> رفع مرفق، ورفضت Google الإنشاء في Drive لأن حساب المنصة لا يملك صلاحية التعديل في Drive حاليًا.</p>' +
          '<p><b>الحل (دقيقة واحدة):</b></p><ol>' +
          '<li>افتح ملف الشيت ← Extensions ← Apps Script.</li>' +
          '<li>اختر الدالة <b dir="ltr">setupAttachments</b> ثم اضغط <b>Run</b>.</li>' +
          '<li>في نافذة الصلاحيات اختر حسابك، ثم <b>حدّد جميع الصلاحيات (Select all)</b> وخصوصًا Google Drive، ثم <b>Continue / Allow</b>.</li>' +
          '<li>انتظر رسالة «صلاحية Drive تعمل ✓» في الشيت.</li></ol>' +
          '<p style="font-size:12px;color:#6b5a80">التفاصيل التقنية: <span dir="ltr">' + esc_(msg) + '</span></p></div>'
      });
    }
  } catch (x) { /* alert is best-effort */ }
  return new Error('تعذّر حفظ الملف: المنصة لا تملك صلاحية التعديل في Google Drive حاليًا. تم إبلاغ مسؤول المنصة لإعادة التفعيل — حاول لاحقًا. · Drive authorization missing (the platform owner has been notified)');
}

/** Run once from the editor (Select function ▸ setupAttachments ▸ Run): allows Google Drive access and creates the folder + sheet.
 *  v4.1: also proves WRITE access by creating and trashing a test folder. */
function setupAttachments() {
  sheet_(SHEET_FILES, FILE_HEADERS);
  const folder = attachRoot_();
  const test = folder.createFolder('_permission-test_' + Date.now());   // fails here if Drive write access is missing
  test.setTrashed(true);
  CacheService.getScriptCache().remove('drive_auth_alert');
  const msg = 'صلاحية Drive تعمل ✓ — مجلد المرفقات جاهز: ' + folder.getName() + '\n' + folder.getUrl();
  console.log(msg);
  audit_('driveAuthOk', 'setupAttachments', folder.getId(), currentEmail_() || OWNER_EMAILS[0]);
  try { SpreadsheetApp.getActive().toast('صلاحية Drive تعمل ✓ — يمكن رفع المرفقات الآن', APP_NAME_EN, 10); } catch (e) {}
  return folder.getUrl();
}

function showAttachmentsFolder() {
  const ui = SpreadsheetApp.getUi();
  ui.alert('مجلد المرفقات', attachRoot_().getUrl(), ui.ButtonSet.OK);
}

function apiSaveMember(member) {
  const email = requireRole_('admin').email;
  return withLock_(function () {
    return { ok: true, member: saveMember_(sanitize_(member, TEAM_HEADERS), email) };
  });
}

function apiDeleteMember(id) {
  const email = requireRole_('admin').email;
  return withLock_(function () {
    deleteRow_(SHEET_TEAM, TEAM_HEADERS, 'MemberID', String(id || ''));
    audit_('deleteMember', id, '', email);
    return { ok: true };
  });
}

/* =================== Permissions panel (v3.6, admins only) =================== */

/** All rows of AllowedUsers + last sign-in from AccessLog. */
function apiListUsers() {
  requireRole_('admin');
  return { ok: true, users: listUsers_(), owners: OWNER_EMAILS.map(function (e) { return e.toLowerCase(); }) };
}

/** Add or update one user: {email, name, role, active, notes, originalEmail?}. */
function apiSaveUser(u) {
  const me = requireRole_('admin');
  u = u || {};
  const email = String(u.email || '').trim().toLowerCase();
  const original = String(u.originalEmail || '').trim().toLowerCase();
  if (!/^[a-z0-9._%+-]+@sr\.edu\.sa$/.test(email)) throw new Error('البريد يجب أن يكون بريدًا جامعيًا صحيحًا name@sr.edu.sa');
  const role = normRole_(u.role);
  const active = u.active === true || String(u.active).toLowerCase() === 'true';
  const owners = OWNER_EMAILS.map(function (e) { return e.toLowerCase(); });
  if ((owners.indexOf(email) !== -1 || owners.indexOf(original) !== -1) && (role !== 'admin' || !active || (original && original !== email)))
    throw new Error('لا يمكن تغيير صلاحية مالك المنصة أو إيقافه · The platform owner always keeps full control');
  if ((email === me.email || original === me.email) && (role !== 'admin' || !active))
    throw new Error('لا يمكنك خفض صلاحيتك أو إيقاف حسابك بنفسك · You cannot downgrade or deactivate yourself');
  return withLock_(function () {
    const sh = accessSheet_(true);
    const rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues() : [];
    const findIdx = function (e) { for (let i = 0; i < rows.length; i++) if (String(rows[i][0]).trim().toLowerCase() === e) return i + 2; return -1; };
    // add (no originalEmail) must never overwrite an existing row; edit targets the row of originalEmail
    const target = original ? findIdx(original) : -1;
    if (original && target < 0) throw new Error('المستخدم غير موجود · User not found');
    const dup = findIdx(email);
    if (dup > 0 && dup !== target) throw new Error('هذا البريد مضاف مسبقًا · This e-mail is already on the list');
    const before = target > 0 ? rows[target - 2] : null;
    const row = [email, clean_(u.name || ''), role, active, clean_(u.notes || '')];
    if (target > 0) sh.getRange(target, 1, 1, 5).setValues([row]); else sh.appendRow(row);
    roleValidation_(sh);
    CacheService.getScriptCache().remove('acl_v1');           // takes effect immediately
    audit_(target > 0 ? 'updateUser' : 'addUser', email,
      before ? (normRole_(before[2]) + (before[3] === true ? '' : ' (inactive)') + ' → ' + role + (active ? '' : ' (inactive)')) : role + (active ? '' : ' (inactive)'),
      me.email);
    return { ok: true, users: listUsers_() };
  });
}

function apiDeleteUser(email) {
  const me = requireRole_('admin');
  email = String(email || '').trim().toLowerCase();
  if (OWNER_EMAILS.map(function (e) { return e.toLowerCase(); }).indexOf(email) !== -1) throw new Error('لا يمكن حذف مالك المنصة · The owner cannot be removed');
  if (email === me.email) throw new Error('لا يمكنك حذف حسابك بنفسك · You cannot remove yourself');
  return withLock_(function () {
    const sh = accessSheet_(true);
    const rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues() : [];
    let idx = -1;
    for (let i = 0; i < rows.length; i++) if (String(rows[i][0]).trim().toLowerCase() === email) { idx = i + 2; break; }
    if (idx < 0) throw new Error('المستخدم غير موجود · User not found');
    sh.deleteRow(idx);
    CacheService.getScriptCache().remove('acl_v1');
    audit_('removeUser', email, '', me.email);
    return { ok: true, users: listUsers_() };
  });
}

function listUsers_() {
  const sh = accessSheet_(false);
  if (!sh || sh.getLastRow() < 2) return [];
  const last = {};
  try {
    const lg = getLogSheet_();
    if (lg.getLastRow() > 1) {
      lg.getRange(2, 1, lg.getLastRow() - 1, 6).getValues().forEach(function (r) {
        const e = String(r[4] || '').toLowerCase();
        if (r[5] === 'دخول' && e) { const t = r[0] instanceof Date ? Utilities.formatDate(r[0], TIMEZONE, 'yyyy-MM-dd HH:mm') : String(r[1] || '') + ' ' + String(r[2] || '').slice(0, 5); if (!last[e] || t > last[e]) last[e] = t; }
      });
    }
  } catch (e) { /* log is optional */ }
  return sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues()
    .filter(function (r) { return String(r[0]).trim(); })
    .map(function (r) {
      const e = String(r[0]).trim().toLowerCase();
      return { email: e, name: String(r[1] || ''), role: normRole_(r[2]), active: r[3] === true || String(r[3]).toUpperCase() === 'TRUE', notes: String(r[4] || ''), lastSignIn: last[e] || '' };
    });
}

/** Dropdown on the role column of AllowedUsers (admin / editor / viewer). */
function roleValidation_(sh) {
  try {
    const rule = SpreadsheetApp.newDataValidation().requireValueInList(['admin', 'editor', 'viewer'], true).setAllowInvalid(true)
      .setHelpText('admin = تحكم كامل · editor = إضافة وتعديل · viewer = اطلاع فقط').build();
    sh.getRange(2, 3, Math.max(sh.getMaxRows() - 1, 1), 1).setDataValidation(rule);
    sh.getRange('C1').setNote('admin = تحكم كامل · editor = إضافة وتعديل · viewer = اطلاع فقط (القيمة القديمة user = editor)');
  } catch (e) { /* cosmetic */ }
}

/* ============================ Task logic ============================ */

function saveTask_(t, me) {
  if (!t.Title) throw new Error('عنوان المهمة مطلوب · Title is required');
  const now = stamp_();
  const sh = sheet_(SHEET_TASKS, TASK_HEADERS);
  if (!t.TaskID) t.TaskID = newTaskId_();
  t.UpdatedAt = now;
  const rowIdx = findRow_(sh, TASK_HEADERS.indexOf('TaskID'), t.TaskID);
  if (rowIdx < 0) {
    t.CreatedAt = now;
    t.CreatedBy = me.name;                               // creator = signed-in user
    t.LastReminderAt = ''; t.LastReminderBy = ''; t.ReminderCount = '';
    sh.appendRow(TASK_HEADERS.map(function (h) { return clean_(t[h]); }));
    audit_('createTask', t.TaskID, t.Title, me.email);
  } else {
    const existing = sh.getRange(rowIdx, 1, 1, TASK_HEADERS.length).getValues()[0];
    // v4.0: only admins may change the due date of an existing task
    const di = TASK_HEADERS.indexOf('DueDate');
    const oldDue = existing[di] instanceof Date ? Utilities.formatDate(existing[di], TIMEZONE, 'yyyy-MM-dd') : String(existing[di] || '').trim();
    const newDue = t.hasOwnProperty('DueDate') ? String(t.DueDate || '').trim() : oldDue;
    if (newDue !== oldDue) {
      if (me.role !== 'admin') throw new Error('تغيير تاريخ الاستحقاق متاح لصلاحية «تحكم كامل» فقط · Only admins can change the due date');
      if (!newDue) throw new Error('تاريخ الاستحقاق مطلوب · Due date is required');
      audit_('changeDueDate', t.TaskID, (oldDue || '—') + ' → ' + newDue, me.email);
    }
    const merged = TASK_HEADERS.map(function (h, i) {
      if (h === 'CreatedAt' || h === 'CreatedBy') return existing[i] || clean_(t[h]);
      if (h === 'LastReminderAt' || h === 'LastReminderBy' || h === 'ReminderCount') return existing[i];   // only apiSendReminder writes these
      return t.hasOwnProperty(h) ? clean_(t[h]) : existing[i];
    });
    sh.getRange(rowIdx, 1, 1, TASK_HEADERS.length).setValues([merged]);
    audit_('updateTask', t.TaskID, (t.Status || '') + ' · ' + (t.Progress || 0) + '%', me.email);
  }
  return t;
}

function saveMember_(m, email) {
  if (!m.Name) throw new Error('الاسم مطلوب · Name is required');
  const sh = sheet_(SHEET_TEAM, TEAM_HEADERS);
  if (!m.MemberID) {
    const same = readAll_(SHEET_TEAM, TEAM_HEADERS).filter(function (x) { return x.Name === m.Name; })[0];
    m.MemberID = same ? same.MemberID : 'MBR-' + Utilities.getUuid().slice(0, 8).toUpperCase();
  }
  const row = TEAM_HEADERS.map(function (h) {
    let v = clean_(m[h]);
    if ((h === 'Mobile' || h === 'Extension') && /^\d+$/.test(v)) v = "'" + v;   // keep leading zeros
    return v;
  });
  const idx = findRow_(sh, 0, m.MemberID);
  if (idx < 0) sh.appendRow(row); else sh.getRange(idx, 1, 1, row.length).setValues([row]);
  audit_('saveMember', m.MemberID, m.Name, email);
  return m;
}

function newTaskId_() {
  // TSK-YYYYMMDD-NNNN (sequence restarts daily)
  const day = Utilities.formatDate(new Date(), TIMEZONE, 'yyyyMMdd');
  const prefix = 'TSK-' + day + '-';
  let max = 0;
  readAll_(SHEET_TASKS, TASK_HEADERS).forEach(function (r) {
    if (r.TaskID.indexOf(prefix) === 0) { const n = parseInt(r.TaskID.slice(prefix.length), 10); if (n > max) max = n; }
  });
  return prefix + ('000' + (max + 1)).slice(-4);
}

/** Display name of the signed-in user: Team sheet (by e-mail) → AllowedUsers name → e-mail. */
function whoAmI_(email) {
  email = String(email || '').toLowerCase();
  let name = '', role = 'viewer';
  try {
    const m = readAll_(SHEET_TEAM, TEAM_HEADERS).filter(function (x) { return String(x.Email).trim().toLowerCase() === email; })[0];
    if (m) name = m.Name;
  } catch (e) { /* ignore */ }
  try {
    const sh = accessSheet_(false);
    if (sh && sh.getLastRow() > 1) {
      const r = sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues()
        .filter(function (x) { return String(x[0]).trim().toLowerCase() === email; })[0];
      if (r) { if (!name && r[1] && r[1] !== 'Owner') name = String(r[1]); role = normRole_(r[2]); }
    }
  } catch (e) { /* ignore */ }
  if (!name) {
    const d = DEFAULT_ALLOWED.filter(function (x) { return x[0] === email; })[0];
    name = d && d[1] ? d[1] : email;
  }
  if (OWNER_EMAILS.indexOf(email) !== -1) role = 'admin';
  return { email: email, name: name, role: role };
}

/* ============================== Setup =============================== */

/** Run once from the editor: creates/updates all tabs, seeds team names, e-mails and the access list. */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone(TIMEZONE);
  ensureSheet_(ss, SHEET_TASKS, TASK_HEADERS);
  ensureSheet_(ss, SHEET_TEAM, TEAM_HEADERS);
  ensureSheet_(ss, SHEET_AUDIT, AUDIT_HEADERS);

  // Team: add missing official names; fill a blank Email from DEFAULT_ALLOWED (existing values are never overwritten)
  const team = sheet_(SHEET_TEAM, TEAM_HEADERS);
  const existing = readAll_(SHEET_TEAM, TEAM_HEADERS);
  const emailByName = {};
  DEFAULT_ALLOWED.forEach(function (r) { if (r[1]) emailByName[r[1]] = r[0]; });
  TEAM_NAMES.forEach(function (n, i) {
    const row = existing.filter(function (m) { return m.Name === n; })[0];
    if (!row) {
      team.appendRow(['MBR-' + ('00' + (i + 1)).slice(-3), n, '', '', emailByName[n] || '', 'Yes', '', '']);
    } else if (!row.Email && emailByName[n]) {
      const idx = findRow_(team, 0, row.MemberID);
      if (idx > 0) team.getRange(idx, TEAM_HEADERS.indexOf('Email') + 1).setValue(emailByName[n]);
    }
  });

  // Tasks: keep date columns as plain text so they round-trip cleanly
  const sh = ss.getSheetByName(SHEET_TASKS);
  DATE_FIELDS.concat(['CreatedAt', 'UpdatedAt']).forEach(function (f) {
    sh.getRange(2, TASK_HEADERS.indexOf(f) + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@');
  });
  sh.setColumnWidth(TASK_HEADERS.indexOf('Title') + 1, 280);
  sh.setColumnWidth(TASK_HEADERS.indexOf('UpdateLog') + 1, 360);

  setupAccessList();
  getLogSheet_();
  setupAttachments();
  return 'Setup complete';
}

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  const first = sh.getRange(1, 1, 1, headers.length).getValues()[0];
  if (first.join('') === '') {
    sh.getRange(1, 1, 1, headers.length).setValues([headers])
      .setFontWeight('bold').setBackground('#501e8c').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  } else {
    // upgrade in place: add any new columns at the end of the header row
    headers.forEach(function (h, i) {
      if (String(first[i] || '') === '') {
        sh.getRange(1, i + 1).setValue(h).setFontWeight('bold').setBackground('#501e8c').setFontColor('#ffffff');
      }
    });
  }
  return sh;
}

/* ============================== Access ============================== */

function currentEmail_() {
  return String(Session.getActiveUser().getEmail() || '').toLowerCase();
}
function isAllowed_(email) {
  return !!email && email.endsWith('@' + ALLOWED_DOMAIN);
}
/** Signed-in, listed AND at least the given level ('viewer' < 'editor' < 'admin'). Returns {email, name, role}. */
function requireRole_(min) {
  const email = requireSruUser_();
  const me = whoAmI_(email);
  if ((ROLES[me.role] || 0) < (ROLES[min] || 99)) {
    throw new Error(min === 'admin' ? 'هذا الإجراء متاح لصلاحية «تحكم كامل» فقط · Admins only'
                                    : 'صلاحيتك «اطلاع فقط» — لا يمكنك التعديل · View-only access');
  }
  return me;
}

function requireSruUser_() {
  const email = currentEmail_();
  const status = accessStatus_(email);
  if (status === 'domain') throw new Error('غير مصرح — الدخول لمنسوبي الجامعة فقط');
  if (status === 'list') throw new Error('غير مصرح — حسابك غير مضاف إلى قائمة المصرّح لهم');
  return email;
}

/** 'ok' | 'domain' (not @sr.edu.sa) | 'list' (not on the active list) */
function accessStatus_(email) {
  if (!isAllowed_(email)) return 'domain';
  if (ACCESS_MODE !== 'LIST') return 'ok';
  if (OWNER_EMAILS.map(function (e) { return e.toLowerCase(); }).indexOf(email) !== -1) return 'ok';
  return allowedEmails_().indexOf(email) !== -1 ? 'ok' : 'list';
}

function allowedEmails_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('acl_v1');
  if (hit) return JSON.parse(hit);
  let list = [];
  try {
    const sh = accessSheet_(false);
    if (sh && sh.getLastRow() > 1) {
      list = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues()
        .filter(function (r) { return r[0] && r[3] !== false && String(r[3]).toUpperCase() !== 'FALSE'; })
        .map(function (r) { return String(r[0]).trim().toLowerCase(); });
    }
  } catch (e) { console.error('allowedEmails_ failed: ' + e); }
  cache.put('acl_v1', JSON.stringify(list), ACCESS_CACHE_SECONDS);
  return list;
}

function accessSheet_(create) {
  const ss = ACCESS_SPREADSHEET_ID ? SpreadsheetApp.openById(ACCESS_SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_ACCESS);
  if (!sh && create) {
    sh = ss.insertSheet(SHEET_ACCESS);
    sh.getRange(1, 1, 1, ACCESS_HEADERS.length).setValues([ACCESS_HEADERS])
      .setFontWeight('bold').setFontColor('#ffffff').setBackground('#501e8c');
    sh.setFrozenRows(1);
    sh.setRightToLeft(true);
    [260, 200, 100, 70, 260].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
    sh.getRange(2, 4, 300, 1).insertCheckboxes();
    sh.getRange('A1').setNote('البريد الجامعي كاملًا — name@sr.edu.sa');
    sh.getRange('C1').setNote('admin = تحكم كامل · editor = إضافة وتعديل · viewer = اطلاع فقط');
    sh.getRange('D1').setNote('ألغِ العلامة لإيقاف الوصول دون حذف الصف');
  }
  return sh;
}

/** Creates the AllowedUsers tab and adds the team list (existing rows and their active state are kept). */
function setupAccessList() {
  const sh = accessSheet_(true);
  const n = Math.max(sh.getLastRow() - 1, 0);
  const data = n ? sh.getRange(2, 1, n, 5).getValues() : [];
  const kept = data.filter(function (r) { return String(r[0]).trim(); })
    .map(function (r) { return [String(r[0]).trim(), r[1], r[2], r[3] === true || String(r[3]).toUpperCase() === 'TRUE', r[4]]; });
  const have = kept.map(function (r) { return r[0].toLowerCase(); });

  // team list first (so each person keeps their real name), then any owner not already listed
  const seed = DEFAULT_ALLOWED.concat(OWNER_EMAILS.map(function (e) { return [e, 'Owner', 'admin', 'owner']; }));
  let added = 0;
  seed.forEach(function (r) {
    const e = String(r[0]).trim().toLowerCase();
    if (e && have.indexOf(e) === -1) {
      kept.push([e, r[1] || '', normRole_(r[2] || 'editor'), true, r[3] || 'added by setupAccessList']);
      have.push(e); added++;
    }
  });

  if (n) sh.getRange(2, 1, n, 5).clearContent();
  const rows = Math.max(n, kept.length, 50);
  sh.getRange(2, 4, rows, 1).insertCheckboxes();
  if (kept.length) sh.getRange(2, 1, kept.length, 5).setValues(kept);
  roleValidation_(sh);

  CacheService.getScriptCache().remove('acl_v1');
  console.log('AllowedUsers ready: ' + kept.length + ' entries (' + added + ' added).');
  try { SpreadsheetApp.getActive().toast('قائمة المصرّح لهم جاهزة: ' + kept.length + ' بريدًا (أُضيف ' + added + ').', SHEET_ACCESS, 8); } catch (e) {}
}

/* ============================ Access log ============================ */

function logAccess_(email, result) {
  if (!LOG_ENABLED) return;
  try {
    if (LOG_DEDUP_MINUTES > 0 && result === 'granted') {
      const cache = CacheService.getScriptCache();
      const key = 'log_' + email;
      if (cache.get(key)) return;
      cache.put(key, '1', LOG_DEDUP_MINUTES * 60);
    }
    const now = new Date();
    const f = function (p) { return Utilities.formatDate(now, LOG_TIMEZONE, p); };
    getLogSheet_().appendRow([now, f('yyyy-MM-dd'), f('HH:mm:ss'), DAYS_AR_[Number(f('u')) % 7],
      email, result === 'granted' ? 'دخول' : (result === 'not-listed' ? 'غير مدرج' : 'مرفوض'), APP_VERSION]);
  } catch (e) {
    console.error('logAccess_ failed: ' + e);
  }
}

function getLogSheet_() {
  const ss = LOG_SPREADSHEET_ID ? SpreadsheetApp.openById(LOG_SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No spreadsheet: bind the script to a Sheet or set LOG_SPREADSHEET_ID');
  let sh = ss.getSheetByName(SHEET_LOG);
  if (!sh) {
    sh = ss.insertSheet(SHEET_LOG);
    sh.getRange(1, 1, 1, LOG_HEADERS.length).setValues([LOG_HEADERS])
      .setFontWeight('bold').setFontColor('#ffffff').setBackground('#3a1464');
    sh.setFrozenRows(1);
    sh.setRightToLeft(true);
    sh.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm:ss');
    [170, 100, 80, 80, 260, 80, 70].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  }
  return sh;
}

function showLogSummary() {
  const sh = getLogSheet_();
  const ui = SpreadsheetApp.getUi();
  const last = sh.getLastRow();
  if (last < 2) { ui.alert('سجل الدخول', 'لا توجد سجلات بعد.', ui.ButtonSet.OK); return; }
  const since = new Date(Date.now() - 30 * 864e5);
  const rows = sh.getRange(2, 1, last - 1, LOG_HEADERS.length).getValues()
    .filter(function (r) { return r[0] instanceof Date && r[0] >= since && r[5] === 'دخول'; });
  const users = {};
  rows.forEach(function (r) { users[r[4]] = (users[r[4]] || 0) + 1; });
  const top = Object.keys(users).sort(function (a, b) { return users[b] - users[a]; }).slice(0, 10)
    .map(function (u, i) { return (i + 1) + '. ' + u + ' — ' + users[u]; }).join('\n');
  ui.alert('سجل الدخول — آخر 30 يومًا — ' + APP_NAME,
    'عدد الزيارات: ' + rows.length + '\nعدد المستخدمين: ' + Object.keys(users).length + '\n\nالأكثر دخولًا:\n' + (top || '—'),
    ui.ButtonSet.OK);
}

function purgeOldLogs() {
  const sh = getLogSheet_();
  const last = sh.getLastRow();
  let removed = 0;
  if (last > 1) {
    const cutoff = new Date(Date.now() - LOG_RETENTION_DAYS * 864e5);
    const stamps = sh.getRange(2, 1, last - 1, 1).getValues();
    for (let i = stamps.length - 1; i >= 0; i--) {
      if (stamps[i][0] instanceof Date && stamps[i][0] < cutoff) { sh.deleteRow(i + 2); removed++; }
    }
  }
  SpreadsheetApp.getActive().toast('حُذف ' + removed + ' سجل أقدم من ' + LOG_RETENTION_DAYS + ' يومًا.', APP_NAME_EN, 6);
}

/** One sheet menu for the whole project (kit items + task-register items). */
function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu(APP_NAME_EN)
      .addItem('إعداد الجداول والفريق والصلاحيات (setup)', 'setup')
      .addItem('إعداد قائمة المصرّح لهم (AllowedUsers)', 'setupAccessList')
      .addSeparator()
      .addItem('ملخص سجل الدخول (30 يومًا)', 'showLogSummary')
      .addItem('حذف سجلات الدخول القديمة', 'purgeOldLogs')
      .addSeparator()
      .addItem('تفعيل التذكير اليومي بالمهام (07:00)', 'installDailyReminder')
      .addSeparator()
      .addItem('تفعيل المرفقات وصلاحية Drive (setupAttachments)', 'setupAttachments')
      .addItem('فتح مجلد المرفقات', 'showAttachmentsFolder')
      .addItem('عرض رابط المنصة', 'showWebAppUrl')
      .addToUi();
  } catch (e) { /* standalone: no sheet UI */ }
}

function showWebAppUrl() {
  const ui = SpreadsheetApp.getUi();
  ui.alert('رابط ' + APP_NAME, ScriptApp.getService().getUrl() || 'لم يُنشر بعد: Deploy ▸ New deployment ▸ Web app', ui.ButtonSet.OK);
}

/* ===================== Daily reminder (automation) ===================== */

/** Run once: e-mails overdue / due-in-3-days digests every working day at 07:00 Riyadh time. */
function installDailyReminder() {
  ScriptApp.getProjectTriggers().forEach(function (tr) {
    if (tr.getHandlerFunction() === 'sendDailyDigest') ScriptApp.deleteTrigger(tr);
  });
  ScriptApp.newTrigger('sendDailyDigest').timeBased().everyDays(1).atHour(7).inTimezone(TIMEZONE).create();
  try { SpreadsheetApp.getActive().toast('تم تفعيل التذكير اليومي (07:00)', APP_NAME_EN, 6); } catch (e) {}
  return 'Daily reminder installed (07:00 ' + TIMEZONE + ')';
}

function sendDailyDigest() {
  const dow = Number(Utilities.formatDate(new Date(), TIMEZONE, 'u')); // 1=Mon … 7=Sun
  if (dow === 5 || dow === 6) return;                                   // skip Fri/Sat
  const today = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
  const soon = Utilities.formatDate(new Date(Date.now() + 3 * 86400000), TIMEZONE, 'yyyy-MM-dd');
  const all = readAll_(SHEET_TASKS, TASK_HEADERS);
  const tasks = all.filter(function (t) { return OPEN_EXCLUDE.indexOf(t.Status) < 0 && t.DueDate; });
  const appUrl = ScriptApp.getService().getUrl() || '';

  readAll_(SHEET_TEAM, TEAM_HEADERS).forEach(function (m) {
    if (!m.Email || m.Active === 'No') return;
    const mine = tasks.filter(function (t) { return t.AssignedTo === m.Name; });
    const overdue = mine.filter(function (t) { return t.DueDate < today; });
    const dueSoon = mine.filter(function (t) { return t.DueDate >= today && t.DueDate <= soon; });
    if (!overdue.length && !dueSoon.length) return;
    MailApp.sendEmail({
      to: m.Email,
      subject: 'تذكير المهام · Task reminder — ' + overdue.length + ' متأخرة / ' + dueSoon.length + ' قريبة الاستحقاق',
      htmlBody: digestHtml_(m.Name, overdue, dueSoon, appUrl)
    });
  });

  if (MANAGER_EMAIL) {
    const s = stats_(all);
    MailApp.sendEmail({
      to: MANAGER_EMAIL,
      subject: 'ملخص المهام اليومي · Daily task summary — ' + today,
      htmlBody: '<div dir="rtl" style="font-family:Tahoma,Arial">' +
        '<h3 style="color:#501e8c">ملخص المهام اليومي</h3>' +
        '<p>الإجمالي: <b>' + s.total + '</b> · المفتوحة: <b>' + s.open + '</b> · المتأخرة: <b style="color:#b42318">' + s.overdue +
        '</b> · بانتظار المراجعة: <b>' + s.review + '</b> · نسبة الإنجاز: <b>' + s.progress + '%</b> · نسبة الإكمال: <b>' + s.rate + '%</b></p>' +
        table_(tasks.filter(function (t) { return t.DueDate < today; }), 'المهام المتأخرة') +
        (appUrl ? '<p><a href="' + appUrl + '">فتح نظام إدارة المهام</a></p>' : '') + '</div>'
    });
  }
}

function digestHtml_(name, overdue, dueSoon, appUrl) {
  return '<div dir="rtl" style="font-family:Tahoma,Arial">' +
    '<p>مرحباً ' + esc_(name) + '،</p><p>هذا ملخص مهامك المفتوحة التي تحتاج متابعة:</p>' +
    table_(overdue, 'مهام متأخرة') + table_(dueSoon, 'مستحقة خلال 3 أيام') +
    (appUrl ? '<p><a href="' + appUrl + '">فتح نظام إدارة المهام</a> (بحساب الجامعة)</p>' : '') +
    '<p style="color:#6b5a80;font-size:12px">رسالة آلية من نظام إدارة مهام تقنية المعلومات — ITOC</p></div>';
}

function table_(rows, title) {
  if (!rows.length) return '';
  return '<h4 style="color:#3a1464">' + title + ' (' + rows.length + ')</h4>' +
    '<table cellpadding="6" style="border-collapse:collapse;font-size:13px">' +
    '<tr style="background:#f0ebf8"><th>الرقم</th><th>المهمة</th><th>المُسند إليه</th><th>الاستحقاق</th><th>الإنجاز</th></tr>' +
    rows.map(function (t) {
      return '<tr><td>' + esc_(t.TaskID) + '</td><td>' + esc_(t.Title) + '</td><td>' + esc_(t.AssignedTo) +
        '</td><td>' + esc_(t.DueDate) + '</td><td>' + esc_(t.Progress) + '%</td></tr>';
    }).join('') + '</table>';
}

/** Same definitions as the app: progress = average Progress (completed = 100), rate = completed ÷ total. */
function stats_(tasks) {
  const today = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
  const s = { total: tasks.length, open: 0, overdue: 0, review: 0, completed: 0, cancelled: 0 };
  let progSum = 0, progN = 0;
  tasks.forEach(function (t) {
    const open = OPEN_EXCLUDE.indexOf(t.Status) < 0;
    if (open) s.open++;
    if (open && t.DueDate && t.DueDate < today) s.overdue++;
    if (t.Status === 'under_review') s.review++;
    if (t.Status === 'completed') s.completed++;
    if (t.Status === 'cancelled') s.cancelled++;
    if (t.Status !== 'cancelled') { progSum += t.Status === 'completed' ? 100 : (Number(t.Progress) || 0); progN++; }
  });
  const base = s.total - s.cancelled;
  s.rate = base ? Math.round(s.completed / base * 100) : 0;
  s.progress = progN ? Math.round(progSum / progN) : 0;
  return s;
}

/* =========================== Sheet helpers =========================== */

function sheet_(name, headers) {
  return ensureSheet_(SpreadsheetApp.getActiveSpreadsheet(), name, headers);
}

function readAll_(name, headers) {
  const sh = sheet_(name, headers);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const values = sh.getRange(2, 1, last - 1, headers.length).getValues();
  return values.filter(function (r) { return String(r[0]).trim() !== ''; }).map(function (r) {
    const o = {};
    headers.forEach(function (h, i) {
      let v = r[i];
      if (v instanceof Date) v = Utilities.formatDate(v, TIMEZONE, DATE_FIELDS.indexOf(h) >= 0 ? 'yyyy-MM-dd' : 'yyyy-MM-dd HH:mm');
      o[h] = v === null || v === undefined ? '' : String(v);
    });
    return o;
  });
}

function findRow_(sh, colIdx, id) {
  const last = sh.getLastRow();
  if (last < 2 || !id) return -1;
  const ids = sh.getRange(2, colIdx + 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return -1;
}

function deleteRow_(name, headers, key, id) {
  const sh = sheet_(name, headers);
  const idx = findRow_(sh, headers.indexOf(key), id);
  if (idx < 0) throw new Error('السجل غير موجود · Record not found: ' + id);
  sh.deleteRow(idx);
}

function audit_(action, id, summary, by) {
  try { sheet_(SHEET_AUDIT, AUDIT_HEADERS).appendRow([stamp_(), action, id, summary, by || '']); } catch (e) { /* non-blocking */ }
}

/** Keep only known fields, as strings. */
function sanitize_(obj, headers) {
  const o = {};
  obj = obj || {};
  headers.forEach(function (h) { if (Object.prototype.hasOwnProperty.call(obj, h)) o[h] = obj[h] == null ? '' : String(obj[h]); });
  return o;
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

// Prevent spreadsheet formula injection from user input
function clean_(v) {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s.slice(0, 50000);
}

function stamp_() { return Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd HH:mm'); }
function esc_(s) { return String(s || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function include(name) { return HtmlService.createHtmlOutputFromFile(name).getContent(); }
function safeJson_(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}
