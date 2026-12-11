/**
 * Бэкенд для сайта продавцов и руководителей (Google Apps Script).
 *
 * ДОСТУП выдаётся автоматически по вкладке «Доступ» (A — роль, B — ФИО):
 *   новичок, ПТТ            -> личный кабинет продавца (+ рейтинг)
 *   РТТ, УТТ (и ТМ)         -> вид руководителя салона + калькулятор бонуса
 * Кого нет в списке — не войдёт. Список можно менять в любой момент: права проверяются при каждом запросе.
 * PIN (4 цифры) сотрудник придумывает сам при первом входе. PIN хранится только в виде хеша в свойствах скрипта.
 * Сброс PIN: в колонке C напротив сотрудника поставьте любой знак (например «да») — при следующем входе он задаст новый PIN.
 * В колонке D скрипт сам отмечает «PIN задан».
 *
 * САЛОНЫ руководителей (РТТ/УТТ) берутся из таблицы «KPI ОСС текущий месяц» (ссылка на вкладке «Ссылки»),
 * лист «Сотрудники по салонам» (A — менеджер, B — магазин). Для продавцов оттуда же подставляется ТТ, если в «До сотрудника» её нет.
 *
 * КАЖДЫЙ МЕСЯЦ: если таблица новая — поменяйте SPREADSHEET_ID ниже и обновите ссылку «Kpi ОСС текущий месяц» на вкладке «Ссылки»,
 * затем «Развернуть → Управление развертываниями → Изменить → Новая версия».
 */
const CONFIG = {
  SPREADSHEET_ID: '1F9giGlGwB2laFTTx4t9rwk1ZJc_Tmkv4IstY715HpSY',
  SHEET_SCHEDULE:'График',                    // плановые и оставшиеся смены
  KPI_BIND_SHEET:'закрепление',               // лист в KPI ОСС: привязка ТМ / УТТ / РТТ к салонам (регистр не важен)
  SHEET_SUMMARY: 'общий свод',                // страница «Общий свод» для РТТ / УТТ (ищется в этой книге, затем в KPI ОСС)
  SHEET_INCOME:  'Доход сотрудника',
  SHEET_ACCESS:  'Доступ',
  SHEET_SALONS:  'Детали продаж салоны',
  SHEET_LINKS:   'Ссылки',
  SHEET_NEWS:    'Новости',
  SHEET_ATT_COM: 'Комментарии аттачмент',   // создаётся автоматически: чек, автор, комментарий, статус, кто подтвердил
  SHEET_MANUAL_VMR: 'Ручные замеры ВМР',   // создаётся автоматически: ежедневные самооценки РТТ/УТТ по чек-листу ВМР
  SHEET_NEWS_READ: 'Прочтения новостей',   // создаётся автоматически: ID новости, ключ, ФИО, роль, когда прочитал                   // создаётся автоматически: ID, Дата, Автор, Роль, Заголовок, Текст, Статус, Модератор
  LINK_KPI_KEY:  'kpi осс текущий месяц',     // название строки на вкладке «Ссылки» (регистр не важен)
  KPI_SHEET:     'Сотрудники по салонам',     // лист в KPI ОСС: A — менеджер, B — магазин
  SELLER_ROLES:  ['новичок', 'птт', 'сп'],
  MANAGER_ROLES: ['ртт', 'утт', 'тм'],
  TOKEN_TTL: 6 * 3600,
  MAX_FAILS: 5,                               // неверных PIN подряд до блокировки на 10 минут
};
const METRICS = [
  { key: 'sim',  label: 'Сим' },
  { key: 'smart', label: 'Смарты' },
  { key: 'acc',  label: 'Аксессуары' },
  { key: 'serv', label: 'Услуги' },
  { key: 'ins',  label: 'Страховки' },
];
const SALON_DIRS = { 'телефоны': 'phones', 'аксессуары': 'acc', 'услуги': 'serv', 'сим': 'sim', 'страховки': 'ins' };
const DIR_LABELS = { phones: 'Телефоны', acc: 'Аксессуары', serv: 'Услуги', sim: 'Сим', ins: 'Страховки' };
const DIR_UNITS  = { phones: '₽', acc: '₽', serv: '₽', sim: 'шт', ins: '₽' };
const DIR_ORDER  = ['phones', 'acc', 'serv', 'sim', 'ins'];

/* ---------- скорость: книга открывается один раз, тяжёлые чтения — в кэше (gzip, кусками) ---------- */
const TTL_ = 21600;                                 // кэш данных: 6 ч (максимум CacheService); warmCache() обновляет его после выгрузки продаж (08:20 и 15:20)
const CACHE_EPOCH = 'e15-approved-fixes';
let SS_ = null, FRESH_ = false, KB_ = undefined, MEM_ = {}, AUTH_LIVE_ = false, AUTH_SHOPS_ = null;
function userScopeSignature_(user, shops, access) {
  return JSON.stringify([
    user.key, norm_(user.roleTitle), !!user.manager,
    (shops || []).map(norm_).sort(),
    (access || []).map(function (a) { return [a.key, norm_(a.roleTitle), !!a.manager]; }).sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; })
  ]);
}
function userDataKey_(ss, user, access) {
  const shops = (kpiShops_(ss, access) || {})[user.key] || [];
  const revision = PropertiesService.getScriptProperties().getProperty('TARIFFS_REV') || '';
  const nearRev = user.manager && shops.some(function (name) { return nearKukmorOwner_(name); }) ? '|near-kukmor2' : '';
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, userScopeSignature_(user, shops, access) + '|' + revision + (user.manager ? '|analytics-forecast-v1' : '|avatar-keys-v2') + nearRev);
  return 'u:scope2:' + digest.map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
}
function ss_() { return SS_ || (SS_ = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID)); }
function freshAllowed_(action) {
  if (action === 'import_checks') return true;
  try { const c = CacheService.getScriptCache(), k = 'fresh:' + action; if (c.get(k)) return false; c.put(k, '1', 180); } catch (e) {}
  return true;
}
function softDrop_(req) {                                   // «Обновить» во время чужого пересчёта: сбрасываем только личный ответ, общие модели уже пересчитываются
  try { if (req.action === 'data' && req.token) { const ss = ss_(), user = sessionUser_(ss, req.token); if (user) cacheDrop_(userDataKey_(ss, user, readAccessRaw_(ss))); } } catch (e) {}
}
function cacheDrop_(key) { try { CacheService.getScriptCache().remove('c:' + CACHE_EPOCH + ':' + key); } catch (e) {} }
function cachePut_(key, ttl, val) {              // записать значение в тот же кэш, что читает cached_ (gzip, кусками)
  key = CACHE_EPOCH + ':' + key;
  try {
    const c = CacheService.getScriptCache(), b64 = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(val), 'text/plain', 'v.json')).getBytes());
    const SZ = 90000, n = Math.ceil(b64.length / SZ), o = {};
    for (let i = 0; i < n; i++) o['c:' + key + ':' + i] = b64.substr(i * SZ, SZ);
    o['c:' + key] = String(n);
    c.putAll(o, ttl);
  } catch (e) {}
}
function cached_(key, ttl, fn) {
  const rawKey = key;
  key = CACHE_EPOCH + ':' + key;
  const c = CacheService.getScriptCache();
  // пересчёт «с нуля» (FRESH_) раньше пересчитывал одну и ту же модель при КАЖДОМ обращении внутри запуска — отсюда тайм-ауты 6 минут.
  // Теперь каждая модель считается один раз за запуск, дальше берётся из памяти (копия через JSON — как из кэша).
  if (FRESH_ && MEM_[key] !== undefined) { try { return JSON.parse(MEM_[key]); } catch (e) {} }
  if (!FRESH_) {
    try {
      const n = Number(c.get('c:' + key) || 0);
      if (n > 0) {
        const ks = []; for (let i = 0; i < n; i++) ks.push('c:' + key + ':' + i);
        const parts = c.getAll(ks); let s = '';
        for (let i = 0; i < n && s !== null; i++) s = parts[ks[i]] == null ? null : s + parts[ks[i]];
        if (s !== null) return JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(s), 'application/x-gzip')).getDataAsString());
      }
    } catch (e) {}
  }
  const val = fn();
  cachePut_(rawKey, ttl, val);
  if (FRESH_) { try { const js = JSON.stringify(val); if (js !== undefined) MEM_[key] = js; } catch (e) {} }
  return val;
}

// v58b: legacy report quarantine when the new guest policy is enabled.
function q34LegacyReportBlocked_(action){
 if(!['tm_sheets','tm_report','daily_sheet_plan','cards_get','dl_bonus','pulse_data','bonus_audit_get','grants_get','grants_set','data','data_warning','vmr_mine','vmr_manual_get','vmr_manual_save','vmr_coach_get','vmr_coach_assign','attach','attach_tasks','receipt_dashboard','receipt_quality','att_comment','att_confirm','avatar_self','avatar_admin','avatar_admin_get','avatar_list','avatar_set','avatar_delete','links_get','links_set','auth_log','tariffs_get','tariffs_set','recon_get','maint','news_list','news_add','news_read','news_file','news_moderate','notif_list','import_checks'].includes(action))return false;
 return PropertiesService.getScriptProperties().getProperty('Q34_GUEST_ENABLED')==='1';
}
// v58h2h: strict-session dispatch is deny by default, not a feature readiness claim.
function q34SessionRouteAllowed_(action){
 return ["q34_session_login","q34_session_logout","q34_session_revoke_all","q34_news_get","q34_news_mark_read","q34_notification_get","q34_avatar_self_get","q34_avatar_rating_get","q34_avatar_admin_get","q34_avatar_admin_list","q34_avatar_set","q34_avatar_delete","q34_source_registry_get","q34_pulse_get","q34_auth_activity_get","q34_manager_roster_get","q34_discrepancy_get","q34_management_month_get","q34_selected_report_get","q34_reconciliation_get","q34_scope_get","q34_daily_get","q34_kpi_get","q34_team_get","q34_data_get","q34_rating_get","q34_seller_rating_get","q34_seller_rating_photos_get","q34_personal_get","q34_point_get","q34_motivation_get","q34_grant_get","q34_grant_issue","q34_grant_revoke","q34_vmr_get","q34_vmr_manual_get","q34_vmr_manual_save","q34_vmr_coach_get","q34_vmr_coach_assign","q34_vmr_inbox_get","q34_vmr_analytics_get","q34_receipt_analytics_get","q34_receipt_tasks_get","q34_receipt_history_get","q34_receipt_inbox_get","q34_receipt_comment_save","q34_receipt_decision_save","q34_tariff_catalog_get","rut_calculator_get","rut_calculator_scenario","sp_dov_get","sp_dov_save","sp_dov_history"].includes(action);
}
function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e.parameter && e.parameter.payload) || e.postData.contents);   // payload — отправка формой (автовыгрузка из DataLens)
    const strictSession=q34SessionMode_();
    FRESH_ = !strictSession && !!req.fresh && !/^avatar_/.test(req.action); MEM_ = {}; AUTH_LIVE_ = false; AUTH_SHOPS_ = null;
    if (FRESH_ && !q34LegacyReportBlocked_(req.action) && !freshAllowed_(req.action)) { FRESH_ = false; softDrop_(req); }   // не чаще раза в 3 минуты на всех: одновременные полные пересчёты упираются в лимит 6 минут
    if (q34LegacyReportBlocked_(req.action)) out = {error:'territory_route_pending'};
    else if (strictSession && !q34SessionRouteAllowed_(req.action)) out = {error:'session_route_pending'};
    else if (req.action === 'q34_session_login') out = q34SessionLogin_(req);
    else if (req.action === 'q34_session_logout' || req.action === 'q34_session_revoke_all') out = q34SessionEnd_(req);
    else if (req.action === 'start') out = start_(req);
    else if (req.action === 'setpin') out = setpin_(req);
    else if (req.action === 'login') out = login_(req);
    else if (req.action === 'data') out = data_(req);
    else if (req.action === 'data_warning') out = dataWarningRequest_(req);
    else if (req.action === 'q34_news_get') out = q34NewsRoute_(req);
    else if (req.action === 'q34_news_mark_read') out = q34NewsMarkRoute_(req);
    else if (req.action === 'q34_notification_get') out = q34NotificationRoute_(req);
    else if (req.action === 'q34_avatar_self_get') out = q34AvatarSelfRoute_(req);
    else if (req.action === 'q34_avatar_rating_get') out = q34RatingAvatarRoute_(req);
    else if (req.action === 'q34_avatar_admin_get' || req.action === 'q34_avatar_admin_list') out = q34AvatarAdminRoute_(req);
    else if (req.action === 'q34_avatar_set' || req.action === 'q34_avatar_delete') out = q34AvatarWriteRoute_(req);
    else if (/^avatar_(self|admin|admin_get|list|set|delete)$/.test(req.action)) out = avatarRequest_(req);
    else if (req.action === 'q34_source_registry_get') out = q34SourceRegistryRoute_(req);
    else if (req.action === 'links_get') out = linksGet_(req);
    else if (req.action === 'tm_sheets') out = tmSheets_(req);
    else if (req.action === 'daily_sheet_plan') out = dailySheetRequest_(req);
    else if (req.action === 'tm_report') out = tmReport_(req);
    else if (req.action === 'cards_get') out = cardsGet_(req);
    else if (req.action === 'recon_get') out = reconGet_(req);
    else if (req.action === 'q34_pulse_get') out = q34PulseRoute_(req);
    else if (req.action === 'pulse_data') out = pulseData_(req);
    else if (req.action === 'maint') out = maintReq_(req);
    else if (req.action === 'news_list') out = newsList_(req);
    else if (req.action === 'news_add') out = newsAdd_(req);
    else if (req.action === 'news_read') out = newsRead_(req);
    else if (req.action === 'news_file') out = newsFileGet_(req);
    else if (req.action === 'news_moderate') out = newsModerate_(req);
    else if (req.action === 'links_set') out = linksSet_(req);
    else if (req.action === 'q34_auth_activity_get') out = q34AuthLogRoute_(req);
    else if (req.action === 'q34_manager_roster_get') out = q34ManagerRosterRoute_(req);
    else if (req.action === 'q34_discrepancy_get') out = q34DiscrepancyRoute_(req);
    else if (req.action === 'q34_management_month_get') out = q34ManagementMonthRoute_(req);
    else if (req.action === 'q34_selected_report_get') out = q34SelectedReportRoute_(req);
    else if (req.action === 'q34_reconciliation_get') out = q34ReconciliationRoute_(req);
    else if (req.action === 'auth_log') out = authLogGet_(req);
    else if (req.action === 'grants_get') out = grantsGet_(req);
    else if (req.action === 'q34_scope_get') out = q34ScopeRoute_(req);
    else if (req.action === 'q34_daily_get') out = q34DailyRoute_(req);
    else if (req.action === 'q34_kpi_get') out = q34KpiRoute_(req);
    else if (req.action === 'q34_team_get') out = q34TeamRoute_(req);
    else if (req.action === 'q34_data_get' || req.action === 'q34_rating_get') out = q34DataRoute_(req);
    else if (req.action === 'q34_seller_rating_get') out = q34SellerRatingRoute_(req);
    else if (req.action === 'q34_seller_rating_photos_get') out = q34SellerRatingPhotosRoute_(req);
    else if (req.action === 'q34_personal_get' || req.action === 'q34_motivation_get') out = q34PersonalRoute_(req);
    else if (req.action === 'q34_point_get') out = q34PointRoute_(req);
    else if (['q34_grant_get','q34_grant_issue','q34_grant_revoke'].includes(req.action)) out = q34AdminRoute_(req);
    else if (req.action === 'dl_bonus') out = dlBonusGet_(req);
    else if (req.action === 'grants_set') out = grantsSet_(req);
    else if (req.action === 'import_checks') out = importChecks_(req);
    else if (req.action === 'q34_vmr_get') out = q34VmrRoute_(req);
    else if (req.action === 'q34_vmr_manual_get') out = q34VmrManualRoute_(req);
    else if (req.action === 'q34_vmr_manual_save') out = q34VmrManualSave_(req);
    else if (req.action === 'q34_vmr_coach_get' || req.action === 'q34_vmr_coach_assign') out = q34VmrCoachRoute_(req);
    else if (req.action === 'q34_vmr_inbox_get') out = q34VmrInboxRoute_(req);
    else if (req.action === 'q34_vmr_analytics_get') out = q34VmrAnalyticsRoute_(req);
    else if (req.action === 'vmr_mine') out = vmrMine_(req);
    else if (req.action === 'vmr_manual_get') out = vmrManualGet_(req);
    else if (req.action === 'vmr_manual_save') out = vmrManualSave_(req);
    else if (req.action === 'vmr_coach_get') out = vmrCoachGet_(req);
    else if (req.action === 'vmr_coach_assign') out = vmrCoachAssign_(req);
    else if (req.action === 'q34_receipt_analytics_get') out = q34ReceiptRoute_(req);
    else if (req.action === 'q34_receipt_tasks_get' || req.action === 'q34_receipt_history_get' || req.action === 'q34_receipt_inbox_get') out = q34ReceiptTasksRoute_(req);
    else if (req.action === 'q34_receipt_comment_save' || req.action === 'q34_receipt_decision_save') out = q34ReceiptWriteRoute_(req);
    else if (req.action === 'attach') out = attachReport_(req);
    else if (req.action === 'attach_tasks') out = attTaskReport_(req);
    else if (req.action === 'receipt_dashboard') out = receiptDashReport_(req);
    else if (req.action === 'receipt_quality') out = receiptQualityReport_(req);
    else if (req.action === 'att_comment') out = attComment_(req);
    else if (req.action === 'att_confirm') out = attConfirm_(req);
    else if (req.action === 'notif_list') out = notifList_(req);
    else if (req.action === 'q34_tariff_catalog_get') out = q34TariffCatalogRoute_(req);
    else if (req.action === 'tariffs_get') out = tariffsGet_(req);
    else if (req.action === 'bonus_audit_get') out = bonusAuditGet_(req);
    else if (req.action === 'rut_calculator_get' || req.action === 'rut_calculator_scenario') out = rutCalculatorRoute_(req);
    else if (req.action === 'sp_dov_get' || req.action === 'sp_dov_save' || req.action === 'sp_dov_history') out = spDovRoute_(req);
    else if (req.action === 'tariffs_set') out = tariffsSet_(req);
    else out = { error: 'bad_request' };
  } catch (err) { out = { error: 'server', message: String(err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
function doGet(e) {
  if (e && e.parameter && e.parameter.release === '1') {
    return ContentService.createTextOutput(JSON.stringify({release:ACTIVE_RELEASE_NOTICE_.backend,build:'journal-warm-2026-12-07-v1'})).setMimeType(ContentService.MimeType.JSON);
  }
  return ContentService.createTextOutput('ok');
}

/* ---------- доступ и роли ---------- */
function readAccess_(ss) { return cached_('access', 300, function () { return readAccessRaw_(ss); }); }
function readAccessRaw_(ss) {
  const sh = ss.getSheetByName(CONFIG.SHEET_ACCESS);
  const rows = sh.getDataRange().getDisplayValues(), out = [];
  for (let i = 0; i < rows.length; i++) {
    const role = norm_(rows[i][0]), name = String(rows[i][1] || '').trim();
    if (!name) continue;
    const mgr = CONFIG.MANAGER_ROLES.indexOf(role) >= 0, sel = CONFIG.SELLER_ROLES.indexOf(role) >= 0;
    if (!mgr && !sel) continue;                       // «Доступ», «Всего (…)», «Итого» и пр. пропускаем
    out.push({ name: name, key: norm_(name), manager: mgr, roleTitle: String(rows[i][0]).trim().toUpperCase(),
      row: i + 1, reset: String(rows[i][2] || '').trim() !== '' });
  }
  return out;
}
function findUser_(list, login) {
  const toks = function (s) {
    return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^0-9a-zа-я\- ]+/g, ' ')
      .replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  };
  const t = toks(login);
  if (!t.length) return { status: 'none' };
  if (list.some(function (a) { return a.key === norm_(login); })) {
    const ex = list.filter(function (a) { return a.key === norm_(login); });
    if (ex.length === 1) return { status: 'ok', user: ex[0] };
  }
  const items = list.map(function (a) { return { user: a, p: toks(a.name) }; });
  const pick = function (rule) {
    const m = items.filter(rule);
    if (m.length === 1) return { status: 'ok', user: m[0].user };
    return m.length ? { status: 'ambiguous' } : null;
  };
  const like = function (x, p) {           // точное слово или инициал из списка («И.» ~ «Иван»)
    return p.indexOf(x) >= 0 || p.some(function (y) { return y.length === 1 && x.indexOf(y) === 0; });
  };
  return pick(function (it) { return t.every(function (x, i) { return it.p[i] === x; }); })                 // «Фамилия Имя» — начало ФИО
      || pick(function (it) { return t.every(function (x) { return it.p.indexOf(x) >= 0; }); })           // те же слова в любом порядке
      || pick(function (it) { return t.every(function (x) { return like(x, it.p); }); })                  // инициалы вместо полного имени
      || pick(function (it) { return t.length >= 2 && it.p[0] === t[0] && it.p[1] === t[1]; })             // лишнее слово (отчество) не из списка
      || (t.length === 1 ? pick(function (it) { return it.p[0] === t[0]; }) : null)                       // только фамилия, если она одна
      || { status: 'none' };
}
function salt_() {
  const P = PropertiesService.getScriptProperties();
  let s = P.getProperty('salt');
  if (!s) { s = Utilities.getUuid(); P.setProperty('salt', s); }
  return s;
}
function hash_(user, pin) {
  const raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt_() + '|' + user.key + '|' + pin);
  return raw.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}
function hasPin_(user) { return !user.reset && !!PropertiesService.getScriptProperties().getProperty('pin:' + user.key); }
function lockKey_(user) { return 'f:' + user.key; }
function isLocked_(user) { return Number(CacheService.getScriptCache().get(lockKey_(user)) || 0) >= CONFIG.MAX_FAILS; }
function fail_(user) {
  const c = CacheService.getScriptCache();
  c.put(lockKey_(user), String(Number(c.get(lockKey_(user)) || 0) + 1), 600);
}
function newToken_(user) {
  const token = Utilities.getUuid();
  CacheService.getScriptCache().put('t:' + token, JSON.stringify({ key: user.key }), CONFIG.TOKEN_TTL);
  CacheService.getScriptCache().remove(lockKey_(user));
  return { token: token, role: user.manager ? 'manager' : 'seller', roleTitle: user.roleTitle, canLinks: user.roleTitle === 'ТМ' };
}

// шаг 1: что показать после ввода фамилии — ввод PIN или создание PIN
function start_(req) {
  const ss = ss_();
  const f = findUser_(readAccess_(ss), req.login);
  if (f.status === 'ambiguous') return { error: 'ambiguous' };
  if (f.status === 'none') return { error: 'no_access' };
  if (isLocked_(f.user)) return { error: 'locked' };
  return { status: hasPin_(f.user) ? 'enter' : 'set' };
}
// первый вход: сотрудник сам задаёт PIN
function setpin_(req) {
  const ss = ss_();
  const f = findUser_(readAccess_(ss), req.login);
  if (f.status === 'ambiguous') return { error: 'ambiguous' };
  if (f.status !== 'ok') return { error: 'no_access' };
  const pin = String(req.pin || '');
  if (!/^\d{4}$/.test(pin)) return { error: 'bad_pin_format' };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (hasPin_(f.user)) return { error: 'already_set' };
    PropertiesService.getScriptProperties().setProperty('pin:' + f.user.key, hash_(f.user, pin));
    const sh = ss.getSheetByName(CONFIG.SHEET_ACCESS);
    sh.getRange(f.user.row, 3).clearContent();                                   // снять отметку «сбросить PIN»
    cacheDrop_('access');
    sh.getRange(f.user.row, 4).setValue('PIN задан ' + Utilities.formatDate(new Date(), 'Europe/Moscow', 'dd.MM.yyyy HH:mm'));
  } finally { lock.releaseLock(); }
  authLog_(f.user, 'PIN задан', req.dev);
  return newToken_(f.user);
}
function login_(req) {
  const ss = ss_();
  const f = findUser_(readAccess_(ss), req.login);
  if (f.status === 'ambiguous') return { error: 'ambiguous' };
  if (f.status !== 'ok') return { error: 'no_access' };
  if (isLocked_(f.user)) return { error: 'locked' };
  if (!hasPin_(f.user)) return { error: 'need_pin' };
  const stored = PropertiesService.getScriptProperties().getProperty('pin:' + f.user.key);
  if (hash_(f.user, String(req.pin || '').trim()) !== stored) { fail_(f.user); authLog_(f.user, 'ошибка PIN', req.dev); return { error: 'bad_credentials' }; }
  authLog_(f.user, 'вход', req.dev);
  return newToken_(f.user);
}

function dataWarning_(ss) {
  const sm=salesModel_(ss), ng=sm.noGroup, og=sm.otherGroups||[], cr=creditRows_(ss), cw=cr.src==='error'?cr.err:'';
  return ((ng&&ng.n)||og.length||cw)?{noGroup:ng,other:og,credits:cw}:null;
}
function dataWarningRequest_(req) {
  const ss=ss_(), user=sessionUser_(ss,req.token);
  if(!user)return {error:'auth'};
  if(user.roleTitle!=='ТМ'||!user.manager)return {error:'forbidden'};
  return {ok:true,warning:dataWarning_(ss)};
}
function data_(req) {
  const raw = CacheService.getScriptCache().get('t:' + req.token);
  if (!raw) return { error: 'auth' };
  const key = JSON.parse(raw).key;
  const ss = ss_();
  const access = readAccessRaw_(ss);
  const user = access.filter(function (a) { return a.key === key; })[0];
  if (!user) return { error: 'auth' };                // убрали из списка «Доступ» — доступ закрыт сразу
  AUTH_LIVE_ = true; AUTH_SHOPS_ = null;
  // VMR watch runs on the authenticated background poll or the scheduled warmer.
  // Never perform it synchronously in the first work-screen response.
  try { const vk = 'vis:' + key, cc = CacheService.getScriptCache(); if (!cc.get(vk)) { cc.put(vk, '1', 3600); authLog_(user, 'визит', req.dev); } } catch (e) {}
  const accessRevision = userDataKey_(ss, user, access);
  const out0 = cached_(accessRevision, TTL_, function () {
    const d = user.manager ? managerData_(ss, user, access) : sellerData_(ss, user, access);
    d.leaders = leaders_(ss, access); d.updated = new Date().toISOString(); return d;
  });
  const lead = leadersLive_(ss, access), out = Object.assign({}, out0, { leaders: lead, accessRevision: accessRevision, calcRevision: PropertiesService.getScriptProperties().getProperty('TARIFFS_REV') || '' });
  // Never reuse a cached SP bonus or history after DOV edits, role changes or source changes.
  delete out.spBonus;
  if(user.roleTitle==='СП'&&!user.manager)out.spBonus=spLive_(ss,user,readScheduleRaw_(ss).cal,access);
  if(user.roleTitle==='ТМ'){
    if(req.deferWarnings===true)out.warningDeferred=true;
    else try{const warning=dataWarning_(ss);if(warning)out.dataWarn=warning;}catch(e){}
  }          // сторож: чеки без группы          // звания — всегда свежие, вне кэша личных данных
  const g = user.manager && user.roleTitle !== 'ТМ' && PropertiesService.getScriptProperties().getProperty('Q34_GUEST_ENABLED')!=='1' ? grantActive_(ss, user) : null;     // временный доступ к отчётам — вне кэша данных
  if (!g) return out;
  const res = Object.assign({}, out, { guest: { until: new Date(g.until).toISOString(), sections: g.secs } });
  if (['dayres', 'dayplan', 'analytics'].some(function (k) { return g.secs.indexOf(k) >= 0; })) {      // «вид ТМ»: данные по всей сети ТМ
    const tmU = access.filter(function (a) { return a.roleTitle === 'ТМ' && a.manager; })[0];
    if (tmU) res.tmData = cached_(userDataKey_(ss, tmU, access), TTL_, function () { const d = managerData_(ss, tmU, access); d.leaders = leaders_(ss, access); d.updated = new Date().toISOString(); return d; }); if (res.tmData) res.tmData = Object.assign({}, res.tmData, { leaders: lead });
  }
  return res;
}
// Обновление кэша: не по таймеру, а сразу после выгрузки продаж (importChecks_ ставит разовый запуск через минуту → warmAfterImport_).
// installTrigger() — один раз: убирает старый триггер «каждые 30 минут» и сразу обновляет кэш.
function installTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (['warmCache', 'warmMore_', 'warmHourly_'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('warmHourly_').timeBased().everyHours(1).create();     // раз в час: догреваем кэш (в пределах лимита 6 минут)
  scheduleMore_(1);
  installEditTrigger();
}
function warmHourly_() { warm_(false,true); }
// Правка таблицы вручную → через минуту полный пересчёт кэша (серия правок = один пересчёт). Триггер ставится один раз: installTrigger() или installEditTrigger().
function onBookEdit_(e) {
  // Отметка до общего дебаунса: две ручные вставки подряд должны
  // инвалидировать снимок журнала независимо друг от друга.
  receiptQualityNoteSheetEdit_(e);
  try {
    const c = CacheService.getScriptCache();
    if (c.get('edit:pending')) return;
    c.put('edit:pending', '1', 120);
    scheduleWarm_();
  } catch (e) {}
}
function installEditTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'onBookEdit_') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('onBookEdit_').forSpreadsheet(CONFIG.SPREADSHEET_ID).onEdit().create();
  try { const kid = kpiSpreadsheetIdRaw_(ss_()); if (kid) ScriptApp.newTrigger('onBookEdit_').forSpreadsheet(kid).onEdit().create(); } catch (e) { Logger.log('KPI: ' + e); }
}
function warmMore_() { warm_(false); }
function scheduleMore_(min) {                                   // продолжение прогрева, если за один запуск не успели всех
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'warmMore_') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('warmMore_').timeBased().after((min || 1) * 60000).create();
}
function warmAfterImport_() { try { CacheService.getScriptCache().remove('edit:pending'); } catch (e) {} warm_(true,true); }
function scheduleWarm_() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'warmAfterImport_') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('warmAfterImport_').timeBased().after(60000).create();
}
// Суммы и количество в выгрузке чеков иногда лежат текстом («1 393,00») — SUM и сводные таблицы их не видят.
// Переводим такие ячейки колонок J:K в числа (формулы не трогаем); запускается из warmCache перед пересчётом.
function fixAmounts_(ss) {
  const sh = sheetByName_(ss, RAW_.SHEET); if (!sh) return 0;
  const lr = sh.getLastRow(); if (lr < 2) return 0;
  const rg = sh.getRange(2, 10, lr - 1, 2), v = rg.getValues(), f = rg.getFormulas();
  let n = 0;
  const out = v.map(function (row, i) {
    return row.map(function (x, j) {
      if (f[i][j]) return f[i][j];                                    // формулу оставляем как есть
      if (typeof x === 'string' && x.trim() !== '') { const q = num_(x); if (q !== null) { n++; return q; } }
      return x;
    });
  });
  if (n) { rg.setValues(out); SpreadsheetApp.flush(); }
  return n;
}
function fixAmounts() { return fixAmounts_(ss_()); }                // можно запустить вручную
function warmCache() { warm_(true); }
// fresh=true — пересчёт с нуля (после загрузки чеков); false — только то, чего нет в кэше. Лимит Apps Script — 6 минут: после 4,5 мин останавливаемся и планируем продолжение.
function warm_(fresh,prepareJournal) {
  FRESH_ = !!fresh; MEM_ = {};
  const T0 = Date.now(), ss = ss_();
  try { const fx = fixAmounts_(ss); if (fx) Logger.log('Суммы текстом → числа: ' + fx); } catch (e) { Logger.log('fixAmounts_: ' + e); }
  try { readAccess_(ss); readSalonSheet_(ss); readMonthPlan_(ss); readPlan_(ss); readIncome_(ss); readSchedule_(ss); } catch (e) {}
  try { kpiShopsDrop_(); } catch (e) {}
  const access = readAccess_(ss);
  try { kpiShops_(ss, access); kpiGrades_(ss); } catch (e) {}
  Object.keys(TM_REPORTS).forEach(function (k) { try { tmReportRaw_(ss, k); } catch (e) {} });
  try { maintain_(ss); } catch (e) {}
  try { salesModel_(ss); detailsGrid_(ss); incomeModel_(ss); scheduleHours_(ss); } catch (e) {}      // расчёты по чекам (вместо сводных таблиц)
  try { cardsAll_(ss); } catch (e) {}
  try { dlBonusFull_(ss); } catch (e) {}                              // «Бонус»: считаем заранее, при открытии вкладки — из кэша
  let cut = false;
  access.forEach(function (u) {                                   // готовые ответы для руководителей и продавцов (в пределах лимита времени)
    if (Date.now() - T0 > 270000) { cut = true; if (fresh) cacheDrop_(userDataKey_(ss, u, access)); return; }
    try { cached_(userDataKey_(ss, u, access), TTL_, function () { const d = u.manager ? managerData_(ss, u, access) : sellerData_(ss, u, access); d.updated = new Date().toISOString(); return d; }); } catch (e) {}
  });
  FRESH_ = false; MEM_ = {};
  if (cut) scheduleMore_(1);
  // All existing reports had their usual time budget. Do not compete for it.
  if (prepareJournal && !cut && Date.now()-T0<180000) prepareReceiptQualityJournal();

}
function kpiShopsDrop_() { CacheService.getScriptCache().remove('kpiShops2'); CacheService.getScriptCache().remove('kpiGrades'); }

/* ---------- новости: ТМ публикует сам, остальные предлагают → модерация ТМ ---------- */
const NEWS_HEAD = ['ID', 'Дата', 'Автор', 'Роль', 'Заголовок', 'Текст', 'Статус', 'Модератор', 'Вложения'];
const ST_PUB = 'опубликовано', ST_MOD = 'на модерации', ST_REJ = 'отклонено';
function newsSheet_(ss) {
  let sh = ss.getSheetByName(CONFIG.SHEET_NEWS);
  if (!sh) { sh = ss.insertSheet(CONFIG.SHEET_NEWS); sh.getRange(1, 1, 1, 9).setValues([NEWS_HEAD]); sh.setFrozenRows(1); }
  return sh;
}
function safeCell_(t) { t = String(t); return /^[=+\-@]/.test(t) ? "'" + t : t; }
const NEWS_MUST_DAYS_ = 14;                                    // «обязательные» — опубликованные за последние 14 дней
function newsReadSheet_(ss) {
  let sh = ss.getSheetByName(CONFIG.SHEET_NEWS_READ);
  if (!sh) { sh = ss.insertSheet(CONFIG.SHEET_NEWS_READ); sh.getRange(1, 1, 1, 5).setValues([['ID новости', 'Ключ', 'ФИО', 'Роль', 'Прочитано']]); sh.setFrozenRows(1); }
  return sh;
}
function newsDate_(t) {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{2}):(\d{2}))?/.exec(String(t || ''));
  return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4] || 0), Number(m[5] || 0)) : null;
}
/* Скорость новостей: лента и «кто прочитал» лежат в кэше (кэш листа новостей — 2 мин, сбрасывается при любой правке; прочтения обновляются на месте) */
const NEWS_BASE_TTL_ = 120, NEWS_READS_TTL_ = 21600;
function newsBase_(ss) {
  return cached_('news:base', NEWS_BASE_TTL_, function () {
    const v = newsSheet_(ss).getDataRange().getDisplayValues(), out = [];
    for (let i = 1; i < v.length; i++) { if (v[i][0]) out.push(v[i].slice(0, 9)); }
    return out;
  });
}
function newsReads_(ss) {                                  // { id: [ {k: ключ, n: имя, r: роль, t: когда} ] }
  return cached_('news:reads', NEWS_READS_TTL_, function () {
    const rv = newsReadSheet_(ss).getDataRange().getDisplayValues(), m = {};
    for (let i = 1; i < rv.length; i++) { const id = String(rv[i][0]); if (id) (m[id] = m[id] || []).push({ k: String(rv[i][1]), n: rv[i][2], r: rv[i][3], t: rv[i][4] }); }
    return m;
  });
}
function newsDrop_() { cacheDrop_('news:base'); cacheDrop_('news:reads'); }
function newsGateView_(v,reads,u,tm,now) {
  const items=[], published=[], limit=now-NEWS_MUST_DAYS_*86400000;
  let visible=0,pending=false;
  // Exactly the same 120 visible records consumed by the ordinary news list.
  for(let i=v.length-1;i>=0&&visible<120;i--){
    const r=v[i];if(!r[0])continue;
    const id=r[0], status=norm_(r[6]),mine=norm_(r[2])===u.key;
    if(status!==ST_PUB&&!tm&&!mine)continue;
    visible++;
    if(status!==ST_PUB){if(tm&&status==='на модерации')pending=true;continue;}
    published.push(id);
    const dt=newsDate_(r[1]);
    if(!dt||dt.getTime()<limit||(reads[id]||[]).some(function (x){return x.k===u.key;}))continue;
    let files=[];try{if(r[8])files=JSON.parse(r[8]);}catch(e){}
    items.push({id:id,date:r[1],author:short_(r[2]),role:r[3],title:r[4],text:r[5],status:status,mine:mine,files:files,read:false,must:true});
  }
  return {gateOnly:true,items:items,published:published,pending:pending};
}
// v59f1: protected, fresh, read-only news candidate. No legacy sheet creation or broadcast.
function q34NewsDate_(s){
 if(typeof s!=='string'||!/^\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}$/.test(s))return null;
 const [d,m,y,h,min]=s.split(/[. :]/),iso=y+'-'+m+'-'+d+'T'+h+':'+min+':00+03:00',t=Date.parse(iso);
 if(!Number.isFinite(t))return null;
 const expected=y+'-'+m+'-'+d+'T'+h+':'+min+':00.000Z';
 return new Date(t+10800000).toISOString()===expected?t:null;
}
function q34NewsProject_(news,reads,u,now){
 const str=(s,a,b)=>typeof s==='string'&&s.length>=a&&s.length<=b&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s);
 const idOK=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,120}$/.test(s);
 if(!u||!str(u.name,1,160)||norm_(u.name)!==u.key||!['ТМ','РТТ','УТТ','СП','ПТТ','НОВИЧОК'].includes(u.roleTitle)||!Number.isFinite(now)||!Array.isArray(news)||!Array.isArray(reads)||news.length>10001||reads.length>60001||JSON.stringify(news[0])!==JSON.stringify(NEWS_HEAD)||JSON.stringify(reads[0])!==JSON.stringify(['ID новости','Ключ','ФИО','Роль','Прочитано']))return null;
 const own=new Set(),ids=new Set(),items=[];
 for(const r of reads.slice(1)){
  if(!Array.isArray(r)||r.length!==5)return null;
  if(r.every(v=>v===''))continue;
  if(r[1]!==u.key)continue;
  const t=q34NewsDate_(r[4]);
  if(!idOK(r[0])||norm_(r[2])!==u.key||!['ТМ','РТТ','УТТ','СП','ПТТ','НОВИЧОК'].includes(r[3])||t===null||t>now||own.has(r[0]))return null;
  own.add(r[0]);
 }
 let visible=0,pending=0;
 for(let i=news.length-1;i>=1;i--){
  const r=news[i];if(!Array.isArray(r)||r.length!==9)return null;
  if(r.every(v=>v===''))continue;
  if(!idOK(r[0])||ids.has(r[0]))return null;ids.add(r[0]);
  const status=norm_(r[6]),mine=norm_(r[2])===u.key;
  if(!['опубликовано','на модерации','отклонено'].includes(status))return null;
  if(status!=='опубликовано'&&u.roleTitle!=='ТМ'&&!mine)continue;
  if(visible>=120)continue;
  visible++;
  if(status!=='опубликовано'){if(u.roleTitle==='ТМ'&&status==='на модерации')pending++;continue;}
  const t=q34NewsDate_(r[1]);
  if(t===null||t>now||!str(r[2],1,160)||!str(r[3],1,80)||!str(r[4],1,200)||!str(r[5],1,5000))return null;
  let attachmentCount=0;
  if(r[8]!==''){
   let files;try{files=JSON.parse(r[8]);}catch(e){return null;}
   if(!Array.isArray(files)||files.length>3)return null;
   attachmentCount=files.length;
  }
  items.push({id:r[0],revision:q34NewsRevision_(r),date:r[1],author:short_(r[2]),role:r[3],title:r[4],text:r[5],read:own.has(r[0]),must:t>=now-14*86400000,attachmentCount});
 }
 return {format:'q34-news-v1',profile:{name:u.name,role:u.roleTitle,manager:u.manager},asOf:new Date(now).toISOString(),items,mandatory:items.filter(x=>x.must&&!x.read).map(x=>x.id),unread:items.filter(x=>!x.read).length,moderationPending:u.roleTitle==='ТМ'?pending:null,readTrackingAvailable:true,canMarkRead:false,attachmentsAvailable:false,canModerate:false,canPublish:false,deliveryConfirmed:false};
}
function q34NewsRead_(ss,u,now){
 const sh=ss.getSheetByName(CONFIG.SHEET_NEWS),rs=ss.getSheetByName(CONFIG.SHEET_NEWS_READ);
 if(!sh||!rs||sh.getLastRow()<1||sh.getLastRow()>10001||rs.getLastRow()<1||rs.getLastRow()>60001||sh.getLastColumn()<9||rs.getLastColumn()<5)return null;
 const news=sh.getRange(1,1,sh.getLastRow(),9).getDisplayValues(),reads=rs.getRange(1,1,rs.getLastRow(),5).getDisplayValues();
 const out=q34NewsProject_(news,reads,u,now);
 return out?{out,news,own:reads.slice(1).filter(r=>r[1]===u.key)}:null;
}
function q34NewsRoute_(req){
 try{
  if(req?.action!=='q34_news_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
  if(Object.keys(req).some(k=>!['action','token'].includes(k)))return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>['Q34_GUEST_ENABLED','Q34_SYSTEM_ENABLED','Q34_NEWS_ENABLED'].every(k=>props.getProperty(k)==='1');
  if(!enabled())return {error:'feature_disabled'};
  const ss=ss_(),now=Date.now(),first=q34SystemActor_(ss,req.token);if(first.error)return {error:first.error};
  const fp=q34SystemActorFingerprint_(first),a=q34NewsRead_(ss,first.user,now);if(!a)return {error:'source_unavailable'};
  const second=q34SystemActor_(ss,req.token);if(second.error)return {error:second.error};
  if(q34SystemActorFingerprint_(second)!==fp)return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  const b=q34NewsRead_(ss,second.user,now);if(!b||JSON.stringify(a)!==JSON.stringify(b))return {error:'source_changed'};
  const last=q34SystemActor_(ss,req.token);if(last.error)return {error:last.error};
  if(q34SystemActorFingerprint_(last)!==fp)return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  return {ok:true,...b.out,canMarkRead:props.getProperty('Q34_NEWS_WRITE_ENABLED')==='1'};
 }catch(e){return {error:'source_unavailable'};}
}
function q34NewsRevision_(row){
 return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify(row)).map(b=>('0'+(b&255).toString(16)).slice(-2)).join('');
}
function q34NewsMarkPlan_(snapshot,entries,u,when){
 if(!snapshot?.out||!Array.isArray(entries)||!entries.length||entries.length>50||new Set(entries.map(x=>x?.id)).size!==entries.length)return {error:'bad_request'};
 const rows=[];
 for(const x of entries){
  if(!x||Object.keys(x).length!==2||typeof x.id!=='string'||!/^[a-zA-Z0-9_-]{1,120}$/.test(x.id)||typeof x.revision!=='string'||!/^[a-f0-9]{64}$/.test(x.revision))return {error:'bad_request'};
  const n=snapshot.out.items.find(r=>r.id===x.id);
  if(!n||n.revision!==x.revision)return {error:'revision_changed'};
  if(!n.read)rows.push([x.id,u.key,u.name,u.roleTitle,when]);
 }
 return {rows};
}
function q34NewsMarkRoute_(req){
 let lock=null,held=false,attempted=false;
 try{
  if(req?.action!=='q34_news_mark_read'||typeof req.token!=='string'||!req.token)return {error:'auth'};
  if(Object.keys(req).some(k=>!['action','token','entries'].includes(k)))return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>['Q34_GUEST_ENABLED','Q34_SYSTEM_ENABLED','Q34_NEWS_ENABLED','Q34_NEWS_WRITE_ENABLED'].every(k=>props.getProperty(k)==='1');
  if(!enabled())return {error:'feature_disabled'};
  const ss=ss_(),first=q34SystemActor_(ss,req.token);if(first.error)return {error:first.error};
  const fp=q34SystemActorFingerprint_(first);
  lock=LockService.getScriptLock();if(!lock.tryLock(10000))return {error:'busy'};held=true;
  const now=Date.now(),when=Utilities.formatDate(new Date(now),'Europe/Moscow','dd.MM.yyyy HH:mm');
  const second=q34SystemActor_(ss,req.token);if(second.error)return {error:second.error};
  if(q34SystemActorFingerprint_(second)!==fp)return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  const a=q34NewsRead_(ss,second.user,now);if(!a)return {error:'source_unavailable'};
  const plan=q34NewsMarkPlan_(a,req.entries,second.user,when);if(plan.error)return plan;
  const b=q34NewsRead_(ss,second.user,now);if(!b||JSON.stringify(a)!==JSON.stringify(b))return {error:'source_changed'};
  const last=q34SystemActor_(ss,req.token);if(last.error)return {error:last.error};
  if(q34SystemActorFingerprint_(last)!==fp)return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  if(plan.rows.length){
   const sh=ss.getSheetByName(CONFIG.SHEET_NEWS_READ);
   if(!sh||sh.getLastRow()+plan.rows.length>60001)return {error:'source_unavailable'};
   attempted=true;
   sh.getRange(sh.getLastRow()+1,1,plan.rows.length,5).setNumberFormat('@').setValues(plan.rows.map(r=>r.map(safeCell_)));
   SpreadsheetApp.flush();cacheDrop_('news:reads');
  }
  const check=q34NewsRead_(ss,last.user,Date.now()),end=q34SystemActor_(ss,req.token);
  if(!check||end.error||q34SystemActorFingerprint_(end)!==fp||!enabled()||req.entries.some(x=>!check.out.items.some(n=>n.id===x.id&&n.revision===x.revision&&n.read)))return {error:attempted?'write_status_unknown':'source_changed'};
  return {ok:true,entries:req.entries.map(x=>({id:x.id,revision:x.revision})),saved:plan.rows.length,readbackConfirmed:true,deliveryConfirmed:false};
 }catch(e){return {error:attempted?'write_status_unknown':'source_unavailable'};}
 finally{if(held)try{lock.releaseLock();}catch(e){}}
}
function q34NotificationProject_(grid,u,now,releaseId){
 const head=['ID','Время','Кому','Тип','Заголовок','Текст','Вкладка'];
 if(!Array.isArray(grid)||grid.length>10001||JSON.stringify(grid[0])!==JSON.stringify(head)||!u||norm_(u.name)!==u.key||!Number.isFinite(now))return null;
 const validId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,120}$/.test(x);
 const text=(x,max)=>typeof x==='string'&&x.length>0&&x.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x);
 const seen=new Map(),items=[],limit=now-30*86400000;
 // Scan bounded existing rows to keep the already stored active release visible.
 for(let i=grid.length-1;i>=1;i--){
  const r=grid[i];if(!Array.isArray(r)||r.length!==7)return null;
  if(r[2]!=='*'&&r[2]!==u.key||!['news','release'].includes(r[3]))continue;
  if(r[6]!=='news'||!validId(r[0])||r[3]==='release'&&(r[2]!=='*'||!r[0].startsWith('rel-'))||!text(r[4],200)||!text(r[5],1500))return null;
  const t=Date.parse(r[1]);if(!Number.isFinite(t)||new Date(t).toISOString()!==r[1]||t>now)return null;
  if(t<limit)continue;
  const sig=JSON.stringify(r);
  if(seen.has(r[0])){if(seen.get(r[0])!==sig)return null;continue;}
  seen.set(r[0],sig);
  items.push({id:r[0],at:r[1],kind:r[3],title:r[4],text:r[5],tab:'news',delivery:'in_app_only'});
 }
 items.sort((a,b)=>b.at.localeCompare(a.at)||a.id.localeCompare(b.id));
 const out=items.slice(0,40),release=items.find(r=>r.id===releaseId&&r.kind==='release');
 if(release&&!out.some(r=>r.id===release.id)){out.pop();out.push(release);out.sort((a,b)=>b.at.localeCompare(a.at)||a.id.localeCompare(b.id));}
 return {format:'q34-notification-v1',profile:{name:u.name,role:u.roleTitle,manager:u.manager},asOf:new Date(now).toISOString(),items:out,truncated:items.length>40,sourceStatus:'partial_observed',readTrackingAvailable:false,unread:null,deliveryConfirmed:false};
}
function q34NotificationRead_(ss,u,now){
 const sh=ss.getSheetByName(NOTIF_SHEET);
 if(!sh||sh.getLastRow()<1||sh.getLastRow()>10001||sh.getLastColumn()<7)return null;
 const grid=sh.getRange(1,1,sh.getLastRow(),7).getValues().map(r=>r.map(x=>x instanceof Date?x.toISOString():String(x??'')));
 return q34NotificationProject_(grid,u,now,'rel-'+ACTIVE_RELEASE_NOTICE_.id);
}
function q34NotificationRoute_(req){
 try{
  if(req?.action!=='q34_notification_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
  if(Object.keys(req).some(k=>!['action','token'].includes(k)))return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>['Q34_GUEST_ENABLED','Q34_SYSTEM_ENABLED','Q34_NOTIFICATION_ENABLED'].every(k=>props.getProperty(k)==='1');
  if(!enabled())return {error:'feature_disabled'};
  const ss=ss_(),now=Date.now(),first=q34SystemActor_(ss,req.token);if(first.error)return {error:first.error};
  const fp=q34SystemActorFingerprint_(first),a=q34NotificationRead_(ss,first.user,now);if(!a)return {error:'source_unavailable'};
  const second=q34SystemActor_(ss,req.token);if(second.error)return {error:second.error};
  if(q34SystemActorFingerprint_(second)!==fp)return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  const b=q34NotificationRead_(ss,second.user,now);if(!b||JSON.stringify(a)!==JSON.stringify(b))return {error:'source_changed'};
  const last=q34SystemActor_(ss,req.token);if(last.error)return {error:last.error};
  if(q34SystemActorFingerprint_(last)!==fp)return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  return {ok:true,...b};
 }catch(e){return {error:'source_unavailable'};}
}
function newsList_(req) {
  const ss = ss_();
  const u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  const tm = u.roleTitle === 'ТМ';
  if(req.gateOnly===true)return newsGateView_(newsBase_(ss),newsReads_(ss),u,tm,Date.now());
  const v = newsBase_(ss), items = [], reads = newsReads_(ss), mineRead = {}, readers = {};
  Object.keys(reads).forEach(function (id) {
    reads[id].forEach(function (x) { if (x.k === u.key) mineRead[id] = x.t; });
    if (tm) readers[id] = reads[id].map(function (x) { return { n: short_(x.n), r: x.r, t: x.t }; });
  });
  const limit = Date.now() - NEWS_MUST_DAYS_ * 86400000;
  for (let i = 0; i < v.length; i++) {
    const r = v[i]; if (!r[0]) continue;
    const st = norm_(r[6]), mine = norm_(r[2]) === u.key;
    if (st !== ST_PUB && !tm && !mine) continue;               // чужие предложения видит только ТМ
    let files = []; try { files = r[8] ? JSON.parse(r[8]) : []; } catch (e) {}
    const dt = newsDate_(r[1]), it = { id: r[0], date: r[1], author: short_(r[2]), role: r[3], title: r[4], text: r[5], status: st, mine: mine, files: files,
      read: !!mineRead[r[0]], must: st === ST_PUB && !!dt && dt.getTime() >= limit };
    if (tm && st === ST_PUB) it.readers = (readers[r[0]] || []).sort(function (a, b) { return a.t < b.t ? 1 : -1; });
    items.push(it);
  }
  items.reverse();
  return { canModerate: tm, items: items.slice(0, 120) };
}
function newsRead_(req) {
  const ss = ss_();
  const u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  const ids = (Array.isArray(req.ids) ? req.ids : []).map(String).slice(0, 50);
  if (!ids.length) return { ok: true };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const pub = {}; newsBase_(ss).forEach(function (r) { if (norm_(r[6]) === ST_PUB) pub[String(r[0])] = 1; });
    const reads = newsReads_(ss), have = {};
    Object.keys(reads).forEach(function (id) { if (reads[id].some(function (x) { return x.k === u.key; })) have[id] = 1; });
    const when = Utilities.formatDate(new Date(), 'Europe/Moscow', 'dd.MM.yyyy HH:mm'), add = [];
    ids.forEach(function (id) { if (pub[id] && !have[id]) { add.push([id, u.key, u.name, u.roleTitle, when]); have[id] = 1; (reads[id] = reads[id] || []).push({ k: u.key, n: u.name, r: u.roleTitle, t: when }); } });
    if (add.length) { const sh = newsReadSheet_(ss), rg = sh.getRange(sh.getLastRow() + 1, 1, add.length, 5); rg.setNumberFormat('@'); rg.setValues(add); cachePut_('news:reads', NEWS_READS_TTL_, reads); }
    return { ok: true, saved: add.length };
  } finally { lock.releaseLock(); }
}
function newsAdd_(req) {
  const ss = ss_();
  const u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  const title = String(req.title || '').trim(), text = String(req.text || '').trim();
  if (title.length < 3 || title.length > 100 || text.length < 1 || text.length > 1500) return { error: 'bad_value' };
  const tm = u.roleTitle === 'ТМ';
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = newsSheet_(ss);
    if (!tm) {
      const v = sh.getDataRange().getDisplayValues();
      const pend = v.filter(function (r, i) { return i > 0 && norm_(r[2]) === u.key && norm_(r[6]) === ST_MOD; }).length;
      if (pend >= 5) return { error: 'too_many' };
    }
    const row = sh.getLastRow() + 1;
    const id = Utilities.getUuid().slice(0, 8);
    const when = Utilities.formatDate(new Date(), 'Europe/Moscow', 'dd.MM.yyyy HH:mm');
    const meta = saveFiles_(ss, id, req.files);
    if (meta === null) return { error: 'bad_file' };
    if (!sh.getRange(1, 9).getValue()) sh.getRange(1, 9).setValue('Вложения');
    const rg = sh.getRange(row, 1, 1, 9); rg.setNumberFormat('@');
    rg.setValues([[id, when, u.name, u.roleTitle, safeCell_(title), safeCell_(text), tm ? ST_PUB : ST_MOD, tm ? u.name : '', meta.length ? JSON.stringify(meta) : '']]);
    if (tm) { const rs = newsReadSheet_(ss), rr = rs.getRange(rs.getLastRow() + 1, 1, 1, 5); rr.setNumberFormat('@'); rr.setValues([[id, u.key, u.name, u.roleTitle, when]]); }
    if (tm) notifyMany_(ss, [{ to: '*', kind: 'news', title: '🚀 Скорее беги в приложение!', text: 'Там новая штука появилась 👀', tab: 'news' }]);
    newsDrop_();
    return { ok: true, status: tm ? ST_PUB : ST_MOD };
  } finally { lock.releaseLock(); }
}
function newsModerate_(req) {
  const ss = ss_();
  const u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  if (u.roleTitle !== 'ТМ') return { error: 'forbidden' };
  const d = String(req.decision || '');
  if (['approve', 'reject', 'delete'].indexOf(d) < 0) return { error: 'bad_request' };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = newsSheet_(ss), v = sh.getDataRange().getDisplayValues();
    for (let i = 1; i < v.length; i++) if (String(v[i][0]) === String(req.id)) {
      if (d === 'delete') { sh.deleteRow(i + 1); dropFiles_(ss, String(req.id)); }
      else { sh.getRange(i + 1, 7).setValue(d === 'approve' ? ST_PUB : ST_REJ); sh.getRange(i + 1, 8).setValue(u.name); if (d === 'approve') notifyMany_(ss, [{ to: '*', kind: 'news', title: '🚀 Скорее беги в приложение!', text: 'Там новая штука появилась 👀', tab: 'news' }]); }
      newsDrop_();
      return { ok: true };
    }
    return { error: 'not_found' };
  } finally { lock.releaseLock(); }
}

/* ---------- «Бонус ТМ»: листы KPI ОСС целиком (только для ТМ), разбор — на стороне страницы ---------- */
const TM_SHEETS = [['Экономические KPI', 400, 116], ['я ЛИСТ', 250, 12], ['Операторские РДО ММБ', 300, 106]];
// Only a requested RDO forecast gets its raw ratio; displayed metadata and old clients are unchanged.
function tmRawForecastCells_(range, display) {
  const clean=function(v){return String(v==null?'':v).trim();};
  // Accept the two observed RDO header layouts. This only selects percentage
  // columns for raw precision; it does not establish row identity or source dates.
  const headers=[];
  display.forEach(function(r,i){
    if(!Array.isArray(r))return;
    const legacy=clean(r[0]).toUpperCase()==='ТМ' && /оператор/i.test(clean(r[2])) && /код тт/i.test(clean(r[3])) && /название тт/i.test(clean(r[4]));
    const count=function(re){return r.filter(function(v){return re.test(clean(v));}).length;};
    const current=count(/^Салоны$/i)===1 && count(/^Прогноз GI$/i)===1 && count(/^(?:%\s*прогноз|прогноз\s*%)$/i)>0;
    if(legacy||current)headers.push(i);
  });
  if(headers.length!==1)return display;
  const header=headers[0];
  const cols=[];
  display[header].forEach(function(v,i){if(/^(?:%\s*прогноз|прогноз\s*%)$/i.test(clean(v)))cols.push(i);});
  if(!cols.length)return display;
  const raw=range.getValues();
  for(let i=header+1;i<display.length;i++)cols.forEach(function(j){
    const n=raw[i]&&raw[i][j];
    if(/%\s*$/.test(clean(display[i][j])) && typeof n==='number' && Number.isFinite(n))display[i][j]=n;
  });
  return display;
}
function tmSheets_(req) {
  const ss = ss_();
  const u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  if (u.roleTitle !== 'ТМ') return { error: 'forbidden' };
  const book = kpiBook_(ss);
  if (!book) return { error: 'no_kpi' };
  const tables = [];
  TM_SHEETS.forEach(function (t) {
    const sh = sheetByName_(book, t[0]);
    if (!sh) return;
    const rows = Math.min(t[1], sh.getLastRow()), cols = Math.min(t[2], sh.getLastColumn());
    if (rows > 0 && cols > 0) {
      const range=sh.getRange(1,1,rows,cols), display=range.getDisplayValues();
      tables.push(req.rawForecasts===true&&t[0]==='Операторские РДО ММБ'?tmRawForecastCells_(range,display):display);
    }
  });
  return tables.length ? { me: u.name, tables: tables } : { error: 'no_kpi' };
}


/* ---------- временный доступ к отчётам (выдаёт только ТМ) ----------
   Открываются отчёты ТМ: «Отчёты», «Сотрудники ДЛ», «План на день», полная «Аналитика» и «ВМР».
   НЕ открываются: «Бонус ТМ», «Входы», «Ссылки», «Weekly Pulse», «Доступы». Хранится на листе «Гостевой доступ». */
const GRANTS_SHEET = 'Гостевой доступ';
const GRANT_SECS_ = ['reports', 'dl', 'dayplan', 'dayres', 'cards', 'analytics', 'vmr'];           // разделы, которые ТМ отмечает галочками
const GRANT_DEF_ = ['reports', 'dl', 'dayplan', 'analytics', 'vmr'];                               // старые доступы (без отметки) — как раньше
function grantsSheet_(ss) {
  let sh = ss.getSheetByName(GRANTS_SHEET);
  if (!sh) {
    sh = ss.insertSheet(GRANTS_SHEET);
    sh.getRange(1, 1, 1, 8).setValues([['Ключ', 'ФИО', 'Должность', 'Доступ до', 'Выдал', 'Когда выдан', 'Статус', 'Разделы']]).setFontWeight('bold');
    sh.setFrozenRows(1); sh.getRange('D:D').setNumberFormat('dd.MM.yyyy HH:mm'); sh.getRange('F:F').setNumberFormat('dd.MM.yyyy HH:mm');
  }
  return sh;
}
function grantsAll_(ss) {
  const cc = CacheService.getScriptCache(), hit = cc.get('grants:v1');
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  const sh = grantsSheet_(ss), out = [];
  if (sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues().forEach(function (r, i) {
      if (!r[0]) return;
      const until = r[3] instanceof Date ? r[3].getTime() : Date.parse(r[3]), when = r[5] instanceof Date ? r[5].getTime() : Date.parse(r[5]);
      out.push({ row: i + 2, key: String(r[0]), name: String(r[1]), role: String(r[2]), until: isNaN(until) ? 0 : until, by: String(r[4]), when: isNaN(when) ? 0 : when, status: String(r[6] || ''),
        secs: (function () { const a = String(r[7] || '').split(',').map(function (x) { return x.trim(); }).filter(function (x) { return GRANT_SECS_.indexOf(x) >= 0; }); return a.length ? a : GRANT_DEF_; })() });
    });
  }
  try { cc.put('grants:v1', JSON.stringify(out), 120); } catch (e) {}
  return out;
}
function grantActive_(ss, u) {
  const now = Date.now();
  const m = grantsAll_(ss).filter(function (g) { return g.key === u.key && norm_(g.status) !== 'отозван' && g.until > now; });
  return m.length ? m.sort(function (a, b) { return b.until - a.until; })[0] : null;
}
function grantHas_(ss, u, sec) { if (u.roleTitle === 'ТМ') return true; const g = u.manager ? grantActive_(ss, u) : null; return !!(g && g.secs.indexOf(sec) >= 0); }
function repAllowed_(ss, u, sec) { return u.roleTitle === 'ТМ' || (sec ? grantHas_(ss, u, sec) : !!(u.manager && grantActive_(ss, u))); }
function grantsGet_(req) {
  const ss = ss_(), u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  if (u.roleTitle !== 'ТМ') return { error: 'forbidden' };
  const now = Date.now();
  const people = readAccess_(ss).filter(function (a) { return a.manager && a.roleTitle !== 'ТМ'; })
    .map(function (a) { return { key: a.key, name: a.name, role: a.roleTitle }; })
    .sort(function (a, b) { return a.name.localeCompare(b.name, 'ru'); });
  const list = grantsAll_(ss).slice().sort(function (a, b) { return b.when - a.when; }).slice(0, 80)
    .map(function (g) { return { key: g.key, name: g.name, role: g.role, until: new Date(g.until).toISOString(), by: g.by, when: g.when ? new Date(g.when).toISOString() : '', active: norm_(g.status) !== 'отозван' && g.until > now, revoked: norm_(g.status) === 'отозван', sections: g.secs }; });
  return { people: people, grants: list, now: new Date(now).toISOString() };
}
function grantsSet_(req) {
  const ss = ss_(), u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  if (u.roleTitle !== 'ТМ') return { error: 'forbidden' };
  const target = readAccess_(ss).filter(function (a) { return a.key === String(req.key || ''); })[0];
  if (!target || !target.manager || target.roleTitle === 'ТМ') return { error: 'bad_request' };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = grantsSheet_(ss), now = Date.now();
    if (!sh.getRange(1, 8).getValue()) sh.getRange(1, 8).setValue('Разделы').setFontWeight('bold');
    const secs = (Array.isArray(req.sections) ? req.sections : []).filter(function (x) { return GRANT_SECS_.indexOf(x) >= 0; });
    if (!req.revoke && !secs.length) return { error: 'bad_request' };
    CacheService.getScriptCache().remove('grants:v1');
    const act = grantsAll_(ss).filter(function (g) { return g.key === target.key && norm_(g.status) !== 'отозван' && g.until > now; });
    if (req.revoke) {
      act.forEach(function (g) { sh.getRange(g.row, 4).setValue(new Date(now)); sh.getRange(g.row, 7).setValue('отозван'); });
      CacheService.getScriptCache().remove('grants:v1');
      return { ok: true };
    }
    let until;
    if (req.untilDate) {                                              // «до даты включительно»: до конца этого дня по Москве
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(req.untilDate))) return { error: 'bad_request' };
      until = Date.parse(req.untilDate + 'T23:59:59+03:00');
      if (isNaN(until) || until <= now || until > now + 120 * 864e5) return { error: 'bad_date' };
    } else {
      const dn = Number(req.days);
      if (!(dn > 0)) return { error: 'bad_request' };
      until = now + Math.min(60, dn) * 864e5;
    }
    if (act.length) { sh.getRange(act[0].row, 4).setValue(new Date(until)); sh.getRange(act[0].row, 5).setValue(u.name); sh.getRange(act[0].row, 6).setValue(new Date(now)); sh.getRange(act[0].row, 8).setValue(secs.join(',')); }
    else sh.appendRow([target.key, target.name, target.roleTitle, new Date(until), u.name, new Date(now), 'активен', secs.join(',')]);
    CacheService.getScriptCache().remove('grants:v1');
    try { notifyMany_(ss, [{ to: target.key, kind: 'access', title: '🔓 Открыт доступ к отчётам', text: 'До ' + Utilities.formatDate(new Date(until), 'Europe/Moscow', 'dd.MM.yyyy HH:mm') + ' вам доступны отчёты ТМ (Отчёты, Сотрудники ДЛ и др.).', tab: 'reports' }]); } catch (e) {}
    return { ok: true, until: new Date(until).toISOString() };
  } finally { lock.releaseLock(); }
}

/* ---------- ссылки: редактировать может только ТМ ---------- */

// v58h2g: opt-in strict sessions, isolated namespace and server-side expiry.
// Epoch provisioning and account recovery are separate SYSTEM operations.
function q34SessionMode_(){
 return PropertiesService.getScriptProperties().getProperty('Q34_SESSION_ENABLED')==='1';
}
function q34SessionEnabled_(props){
 return props.getProperty('Q34_SESSION_ENABLED')==='1'&&props.getProperty('Q34_GUEST_ENABLED')==='1'&&props.getProperty('Q34_SYSTEM_ENABLED')==='1';
}
function q34SessionUuid_(v){return typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);}
function q34SessionEpochKey_(key){return 'q34:session-epoch:v1:'+key;}
function q34SessionAccount_(ss,props,key){
 if(typeof key!=='string'||!key||key!==norm_(key)||key.length>160)return null;
 const access=readAccessRaw_(ss),m=access.filter(u=>u.key===key);
 if(m.length!==1)return null;
 const u=m[0];
 if(u.reset!==false||norm_(u.name)!==key||!Number.isSafeInteger(u.row)||u.row<1||!(u.manager===true&&['ТМ','РТТ','УТТ'].includes(u.roleTitle)||u.manager===false&&['СП','ПТТ','НОВИЧОК'].includes(u.roleTitle)))return null;
 const epoch=props.getProperty(q34SessionEpochKey_(key)),pin=props.getProperty('pin:'+key),salt=props.getProperty('salt');
 if(!q34SessionUuid_(epoch)||typeof pin!=='string'||!/^[a-f0-9]{64}$/.test(pin)||typeof salt!=='string'||!salt)return null;
 const stamp=tariffRevision_(['q34-session-v1',epoch,key,u.name,u.row,u.roleTitle,u.manager,pin,salt]);
 return {user:u,access,epoch,pin,salt,stamp};
}
function q34SessionRecord_(raw,now){
 if(typeof raw!=='string'||!raw||!Number.isFinite(now))return null;
 let r;try{r=JSON.parse(raw);}catch(e){return null;}
 if(!r||Object.keys(r).sort().join('|')!=='expires|issued|key|stamp|version'||r.version!==1||typeof r.key!=='string'||!r.key||r.key!==norm_(r.key)||typeof r.stamp!=='string'||!/^[a-f0-9]{64}$/.test(r.stamp)||!Number.isSafeInteger(r.issued)||!Number.isSafeInteger(r.expires)||r.issued>now||r.expires<=now||r.expires-r.issued!==CONFIG.TOKEN_TTL*1000)return null;
 return r;
}
function q34SessionValidate_(ss,token,context){
 try{
  if(!q34SessionUuid_(token))return null;
  const props=PropertiesService.getScriptProperties();if(!q34SessionEnabled_(props))return null;
  const cache=CacheService.getScriptCache(),key='q34:session:v1:'+token,raw=cache.get(key),r=q34SessionRecord_(raw,Date.now());
  if(!r)return null;
  const account=q34SessionAccount_(ss,props,r.key);
  if(!account||account.stamp!==r.stamp||cache.get(key)!==raw||!q34SessionEnabled_(props)||r.expires<=Date.now())return null;
  if(context)context.access=account.access;AUTH_LIVE_=true;
  return account.user;
 }catch(e){return null;}
}
function q34SessionPinMatch_(account,pin){
 const hash=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,account.salt+'|'+account.user.key+'|'+pin).map(b=>('0'+(b&255).toString(16)).slice(-2)).join('');
 let diff=0;for(let i=0;i<64;i++)diff|=hash.charCodeAt(i)^account.pin.charCodeAt(i);
 return diff===0;
}
function q34SessionFailureState_(raw,now){
 if(raw===null||raw==='')return {count:0,until:0};
 let s;try{s=JSON.parse(raw);}catch(e){return null;}
 if(!s||Object.keys(s).sort().join('|')!=='count|until'||!Number.isSafeInteger(s.count)||s.count<1||s.count>CONFIG.MAX_FAILS||!Number.isSafeInteger(s.until)||s.until>now+600000)return null;
 return s.until<=now?{count:0,until:0}:s;
}
function q34SessionLogin_(req){
 let lock=null,locked=false;
 try{
  if(req?.action!=='q34_session_login'||Object.keys(req).some(k=>!['action','login','pin'].includes(k))||typeof req.login!=='string'||!req.login.trim()||req.login.length>160||typeof req.pin!=='string'||!/^\d{4}$/.test(req.pin))return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties();if(!q34SessionEnabled_(props))return {error:'feature_disabled'};
  const key=norm_(req.login),ss=ss_();
  lock=LockService.getScriptLock();locked=lock.tryLock(10000);if(!locked)return {error:'busy'};
  if(!q34SessionEnabled_(props))return {error:'feature_disabled'};
  const a=q34SessionAccount_(ss,props,key);if(!a)return {error:'bad_credentials'};
  const now=Date.now(),fkey='q34:session-fail:v1:'+key,fail=q34SessionFailureState_(props.getProperty(fkey),now);
  if(!fail||fail.count>=CONFIG.MAX_FAILS)return {error:'locked'};
  if(!q34SessionPinMatch_(a,req.pin)){
   props.setProperty(fkey,JSON.stringify({count:fail.count+1,until:now+600000}));
   return {error:'bad_credentials'};
  }
  const b=q34SessionAccount_(ss,props,key);
  if(!b||a.stamp!==b.stamp||!q34SessionEnabled_(props))return {error:'scope_changed'};
  const token=Utilities.getUuid(),issued=Date.now(),cache=CacheService.getScriptCache(),ck='q34:session:v1:'+token;
  if(!q34SessionUuid_(token)||cache.get(ck)!==null)return {error:'source_unavailable'};
  const raw=JSON.stringify({version:1,key,stamp:b.stamp,issued,expires:issued+CONFIG.TOKEN_TTL*1000});
  cache.put(ck,raw,CONFIG.TOKEN_TTL);
  if(cache.get(ck)!==raw)return {error:'source_unavailable'};
  props.deleteProperty(fkey);
  return {ok:true,token,role:b.user.manager?'manager':'seller',roleTitle:b.user.roleTitle,expires:new Date(issued+CONFIG.TOKEN_TTL*1000).toISOString()};
 }catch(e){return {error:'source_unavailable'};}
 finally{if(locked)try{lock.releaseLock();}catch(e){}}
}
function q34SessionEnd_(req){
 let lock=null,locked=false;
 try{
  if(!['q34_session_logout','q34_session_revoke_all'].includes(req?.action)||!q34SessionUuid_(req.token)||Object.keys(req).some(k=>!['action','token'].includes(k)))return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties();if(!q34SessionEnabled_(props))return {error:'feature_disabled'};
  const ss=ss_(),first=q34SessionValidate_(ss,req.token);if(!first)return {error:'auth'};
  const a=q34SessionAccount_(ss,props,first.key);if(!a)return {error:'auth'};
  lock=LockService.getScriptLock();locked=lock.tryLock(10000);if(!locked)return {error:'busy'};
  const second=q34SessionValidate_(ss,req.token),b=second&&q34SessionAccount_(ss,props,second.key);
  if(!b||a.stamp!==b.stamp)return {error:'scope_changed'};
  if(!q34SessionEnabled_(props))return {error:'feature_disabled'};
  const all=req.action==='q34_session_revoke_all';
  if(all){
   const epoch=Utilities.getUuid(),key=q34SessionEpochKey_(b.user.key);
   if(!q34SessionUuid_(epoch)||epoch===b.epoch)return {error:'source_unavailable'};
   props.setProperty(key,epoch);
   if(props.getProperty(key)!==epoch)return {error:'write_unconfirmed'};
  }
  const cache=CacheService.getScriptCache(),key='q34:session:v1:'+req.token;
  cache.remove(key);
  if(cache.get(key)!==null)return {error:'write_unconfirmed'};
  return {ok:true,allSessions:all};
 }catch(e){return {error:'write_unconfirmed'};}
 finally{if(locked)try{lock.releaseLock();}catch(e){}}
}

function sessionUser_(ss, token, context) {
  if(q34SessionMode_())return q34SessionValidate_(ss,token,context);
  const raw = CacheService.getScriptCache().get('t:' + token);
  if (!raw) return null;
  const key = JSON.parse(raw).key, access = readAccessRaw_(ss);
  const user = access.filter(function (a) { return a.key === key; })[0] || null;
  if (user) {
    AUTH_LIVE_ = true;
    if (context) context.access = access;
  }
  return user;
}

// v58h2d: strict read-only source registry candidate. Never resolves a client
// supplied URL or changes the legacy production source.
function q34SourceId_(value){
 if(typeof value!=='string'||value!==value.trim()||value.length>500)return null;
 if(/^[A-Za-z0-9_-]{25,180}$/.test(value))return value;
 const m=/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]{25,180})(?:\/edit)?\/?(?:\?(?:gid=\d+|usp=(?:sharing|drivesdk))(?:&(?:gid=\d+|usp=(?:sharing|drivesdk)))?)?(?:#gid=\d+)?$/.exec(value);
 return m?m[1]:null;
}
function q34KpiLinkStrict_(grid,label){
 if(!Array.isArray(grid)||grid.length>500||typeof label!=='string'||!label.trim())return null;
 const matches=grid.filter(r=>Array.isArray(r)&&norm_(r[0])===norm_(label));
 if(matches.length!==1)return null;
 return q34SourceId_(matches[0][1]);
}
function q34SourceRegistryParse_(raw){
 if(typeof raw!=='string'||!raw||raw.length>4000)return null;
 let v;try{v=JSON.parse(raw);}catch(e){return null;}
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join('|')!=='environment|period|sources|version'||v.version!==1||v.environment!=='audit'||typeof v.period!=='string'||!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(v.period)||!v.sources||typeof v.sources!=='object'||Array.isArray(v.sources)||Object.keys(v.sources).sort().join('|')!=='BONUS|DATA|KPI|SYSTEM')return null;
 const slots=['DATA','SYSTEM','BONUS','KPI'],ids=slots.map(k=>v.sources[k]);
 if(ids.some(id=>typeof id!=='string'||!/^[A-Za-z0-9_-]{25,180}$/.test(id)||id===CONFIG.SPREADSHEET_ID)||new Set(ids).size!==ids.length)return null;
 return {version:1,environment:'audit',period:v.period,sources:Object.fromEntries(slots.map((k,i)=>[k,ids[i]]))};
}
function q34SourceLinksRead_(ss){
 const tabs=ss.getSheets().filter(sh=>norm_(sh.getName())===norm_(CONFIG.SHEET_LINKS));
 if(tabs.length!==1)return null;
 const sh=tabs[0],n=sh.getLastRow();if(n<1||n>500||sh.getLastColumn()<2)return null;
 const r=sh.getRange(1,1,n,2),grid=r.getDisplayValues();
 const current=q34KpiLinkStrict_(grid,CONFIG.LINK_KPI_KEY),previous=q34KpiLinkStrict_(grid,'kpi осс прошлый месяц');
 return {sheetId:sh.getSheetId(),grid,current,previous};
}
function q34SourceRegistryRead_(ss,props){
 const links=q34SourceLinksRead_(ss);if(!links)return null;
 const raw=props.getProperty('Q34_SOURCE_REGISTRY_JSON'),config=q34SourceRegistryParse_(raw);
 const state=raw===null||raw===''?'unconfigured':config?'configured_candidate':'invalid';
 // Configuration presence is not live connectivity, schema or data freshness.
 const slots=['DATA','SYSTEM','BONUS','KPI'].map(name=>({name,configured:!!config,connectionVerified:false,writeAllowed:false,period:name==='SYSTEM'?null:config?.period??null}));
 return {links,raw,out:{format:'q34-source-registry-v1',state,environment:config?'audit':null,period:config?.period??null,slots,legacyKpi:{current:links.current?'valid_unique_link':'invalid_or_missing',previous:links.previous?'valid_unique_link':'invalid_or_missing',distinct:links.current&&links.previous?links.current!==links.previous:null,matchesCandidate:config&&links.current?config.sources.KPI===links.current:null},activeSourceChanged:false,globalWriteAllowed:false}};
}
function q34SourceRegistryRoute_(req){
 try{
  if(req?.action!=='q34_source_registry_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
  if(Object.keys(req).some(k=>!['action','token'].includes(k)))return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>['Q34_GUEST_ENABLED','Q34_SYSTEM_ENABLED','Q34_SOURCE_REGISTRY_ENABLED'].every(k=>props.getProperty(k)==='1');
  if(!enabled())return {error:'feature_disabled'};
  const ss=ss_(),first=q34SystemActor_(ss,req.token);if(first.error)return {error:first.error};if(first.user.roleTitle!=='ТМ'||first.user.manager!==true)return {error:'forbidden'};
  const fp=q34SystemActorFingerprint_(first),a=q34SourceRegistryRead_(ss,props);if(!a)return {error:'source_unavailable'};
  const second=q34SystemActor_(ss,req.token);if(second.error)return {error:second.error};
  if(q34SystemActorFingerprint_(second)!==fp)return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  const b=q34SourceRegistryRead_(ss,props);if(!b||JSON.stringify(a)!==JSON.stringify(b))return {error:'source_changed'};
  const last=q34SystemActor_(ss,req.token);if(last.error)return {error:last.error};
  if(q34SystemActorFingerprint_(last)!==fp)return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  if(props.getProperty('Q34_SOURCE_REGISTRY_JSON')!==b.raw)return {error:'source_changed'};
  return {ok:true,...b.out};
 }catch(e){return {error:'source_unavailable'};}
}

function linksGet_(req) {
  const ss = ss_();
  const u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  if (u.roleTitle !== 'ТМ') return { error: 'forbidden' };
  const sh = ss.getSheetByName(CONFIG.SHEET_LINKS);
  const v = sh.getDataRange().getDisplayValues(), out = [];
  for (let i = 0; i < v.length; i++) if (String(v[i][0]).trim()) out.push({ row: i + 1, name: String(v[i][0]).trim(), value: String(v[i][1] || '') });
  return { links: out };
}
function linksSet_(req) {
  const ss = ss_();
  const u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  if (u.roleTitle !== 'ТМ') return { error: 'forbidden' };
  const sh = ss.getSheetByName(CONFIG.SHEET_LINKS);
  const row = Number(req.row), val = String(req.value === undefined ? '' : req.value).trim();
  if (!(row >= 1 && row <= sh.getLastRow()) || !String(sh.getRange(row, 1).getDisplayValue()).trim()) return { error: 'bad_request' };
  if (val.length > 500 || /^[=+@-]/.test(val)) return { error: 'bad_value' };      // без формул
  sh.getRange(row, 2).setValue(val);
  CacheService.getScriptCache().removeAll(['kpiShops']); cacheDrop_('kpi:id');
  return { ok: true };
}

/* ---------- привязка салонов из KPI ОСС ---------- */
function kpiSpreadsheetId_(ss) { return cached_('kpi:id', 600, function () { const id = kpiSpreadsheetIdRaw_(ss); return { id: id || '' }; }).id || null; }
function kpiSpreadsheetIdRaw_(ss) {
  const sh = ss.getSheetByName(CONFIG.SHEET_LINKS);
  if (!sh) return null;
  const v = sh.getDataRange().getDisplayValues();
  for (let i = 0; i < v.length; i++) {
    if (norm_(v[i][0]) === CONFIG.LINK_KPI_KEY) {
      const m = /\/d\/([\w-]{20,})/.exec(String(v[i][1])) || /^([\w-]{25,})$/.exec(String(v[i][1]).trim());
      return m ? m[1] : null;
    }
  }
  return null;
}
// { 'название салона': 'грейд' } из листа «Сопоставления» (KPI ОСС): E — салон, J — «3 грейд»
// RUT-1a. December 2026 motivation, slides 4 and 6.
// Keep salon grade and sales category distinct. A confirmed norm is required;
// these functions do not infer it from the month or a different employee.
function rutGradeKey_(grade){
 const k=kpiHeaderKey_(grade).replace(/\s*\+\s*$/,'+');
 const keys={'3':'3','3 грейд':'3','грейд 3':'3','2':'2','2 грейд':'2','грейд 2':'2','1':'1','1 грейд':'1','грейд 1':'1','ф':'Ф','флагман':'Ф','ф+':'Ф+','флагман+':'Ф+'};
 return Object.prototype.hasOwnProperty.call(keys,k)?keys[k]:null;
}
function rutQuarterGrade_(sim,turnover,reserve){
 if(!Number.isSafeInteger(sim)||sim<0||!Number.isFinite(turnover))return null;
 const points=sim*5000+turnover;
 if(!Number.isFinite(points)||!Number.isSafeInteger(sim*5000))return null;
 if(points>=4000000&&typeof reserve!=='boolean')return {points,grade:null};
 const grade=points>=4000000&&reserve===true?'Ф+':points>=3400000?'Ф':points>=1800000?'1':points>=1200000?'2':'3';
 return {points,grade};
}
function rutSalesCategory_(value){
 const k=kpiHeaderKey_(value);
 if(k==='стандарт')return 'standard';
 if(k==='дота1'||k==='дота 1')return 'dota1';
 if(k==='дота2'||k==='дота 2')return 'dota2';
 return null;
}
function rutBasePay_(input){
 const x=input||{},grade=rutGradeKey_(x.grade),category=rutSalesCategory_(x.category),issues=[];
 const fixedRates={'3':25000,'2':28000,'1':31000,'Ф':34000,'Ф+':37000},caps={standard:9000,dota1:12000,dota2:15000};
 const fixed=grade?fixedRates[grade]:null,cap=category?caps[category]:null;
 const hours=Number.isFinite(x.hours)&&x.hours>=0?x.hours:null,norm=Number.isFinite(x.normHours)&&x.normHours>0?x.normHours:null;
 if(fixed===null)issues.push('Грейд РТТ/УТТ не подтверждён');
 if(hours===null||norm===null)issues.push('Факт или норма часов не подтверждены');
 // Category of the entire calculation must be explicitly confirmed, never
 // guessed from the first assigned salon or multiplied by salon count.
 if(cap===null)issues.push('Категория для лимита продаж не подтверждена');
 const gross=Number.isFinite(x.salesGross)?x.salesGross:null;
 if(gross===null||gross<0)issues.push('Бонус продаж отсутствует или отрицательный итог требует подтверждения');
 const calculated=fixed!==null&&hours!==null&&norm!==null?fixed*hours/norm:null;
 const salary=Number.isFinite(calculated)?calculated:null;
 const sales=cap!==null&&gross!==null&&gross>=0?Math.min(gross,cap):null;
 // Before black-list and intensive adjustments. Never label this final pay.
 const total=salary!==null&&sales!==null&&Number.isFinite(salary+sales)?salary+sales:null;
 return {grade,category,fixed,cap,hours,normHours:norm,salary,salesGross:gross,sales,subtotalBeforeModifiers:total,issues};
}
// RUT-2. December 2026 motivation, slide 9. Detailed line budgets are
// provisional because the slide's headline conflicts with their sum.
// Inputs are confirmed facts or a separately labelled scenario.
// Phone fact must already exclude buyback, not Trade-In.
// Caller verifies salon, period, source dates and underlying denominators.
function rutEcoBoundary_(v,edges){
 if(!Number.isFinite(v))return null;
 for(const edge of edges)if(Math.abs(v-edge)<=Number.EPSILON*8*Math.max(1,Math.abs(edge)))return edge;
 return v;
}
function rutEcoEfficiency_(pct){
 const p=rutEcoBoundary_(pct,[75,85,120]);
 if(p===null)return null;
 return p>=120?1.2:p>=85?p/100:p>=75?.75:0;
}
function rutEcoCreditFactor_(pct){
 const p=rutEcoBoundary_(pct,[100,110]);
 if(p===null)return null;
 return p>=110?1.1:p>=100?1:.8;
}
function rutEcoAttachFactor_(ratio){
 const v=rutEcoBoundary_(ratio,[2.3,3.6]);
 if(v===null||v<0)return null;
 return v>=3.6?1.1:v>=2.3?1:.8;
}
function rutEcoMetric_(pair,kind){
 const p=pair?.plan,f=pair?.fact;
 if(!Number.isFinite(p)||p<0||!Number.isFinite(f))return null;
 if(kind==='units'&&(!Number.isSafeInteger(p)||!Number.isSafeInteger(f)||f<0))return null;
 if(kind==='share'&&p>1)return null; // shares are fractions, not percentage points
 const pct=p===0?100:f/p*100;
 return Number.isFinite(pct)?pct:null;
}
function rutEconomy_(input){
 const x=input||{},grade=rutGradeKey_(x.grade),issues=[];
 const budgets={'3':[3000,2500,7000,3500],'2':[5000,2500,7500,4500],'1':[6000,3000,8500,5000],'Ф':[7500,3000,9500,5500],'Ф+':[8500,3500,11000,6500]};
 const b=grade?budgets[grade]:null;
 if(!b)issues.push('Экономика РТТ/УТТ: грейд не подтверждён');
 const creditPct=rutEcoMetric_(x.creditShare,'share'),creditFactor=rutEcoCreditFactor_(creditPct),attachFactor=rutEcoAttachFactor_(x.attachment);
 const pAcc=rutEcoMetric_(x.accessories,'money'),pServ=rutEcoMetric_(x.services,'money');
 const accserv=pAcc!==null&&pServ!==null?{plan:x.accessories.plan+x.services.plan,fact:x.accessories.fact+x.services.fact}:null;
 const specs=[
   ['phones','Телефоны, руб',b?.[0]??null,rutEcoMetric_(x.phonesNet,'money'),creditFactor],
   ['creditApps','Выполнение плана по заявкам на кредит',b?.[1]??null,rutEcoMetric_(x.creditApps,'units'),creditFactor],
   ['accserv','Аксессуары + услуги, руб',b?.[2]??null,rutEcoMetric_(accserv,'money'),attachFactor],
   ['insuranceShare','Страховки, %',b?.[3]??null,rutEcoMetric_(x.insuranceShare,'share'),attachFactor],
   ['combo','Выполнение плана по Комбо, шт',2000,rutEcoMetric_(x.combo,'units'),1]
 ];
 const rows=specs.map(([id,label,budget,pct,factor])=>{
   const efficiency=id==='combo'?(pct===null?null:pct>=100?1:0):rutEcoEfficiency_(pct);
   const v=budget!==null&&efficiency!==null&&(factor!==null||efficiency===0)?(efficiency===0?0:budget*factor*efficiency):null;
   const earned=Number.isFinite(v)?v:null;
   if(earned===null)issues.push('Экономика РТТ/УТТ: не подтверждены данные — '+label);
   return {id,label,budget,pct,factor,efficiency,earned};
 });
 const budget=b?b.reduce((a,v)=>a+v,2000):null;
 const confirmedSubtotal=rows.reduce((a,r)=>a+(r.earned??0),0);
 const complete=rows.every(r=>r.earned!==null);
 // Black-list and intensive adjustments belong to the separate total.
 return {grade,budget,creditPct,creditFactor,attachFactor,rows,complete,confirmedSubtotal,earnedBeforeModifiers:complete?confirmedSubtotal:null,issues};
}
// RUT-3: manual administrative awards only, slide 11, December 2026.
// Detailed per-salon budgets are provisional: the slide example conflicts.
function rutAdmin_(input){
 const x=input||{},grade=rutGradeKey_(x.grade),issues=[];
 const common=[
   ['recommend','Выполнение плана по рекомендациям (дошедшие на ПД)',3000],
   ['card','Доля продаж по карте ≤ 25%',1000],
   ['dov','Чек-лист ДОВ',2000],
   ['testing','Ежемесячное тестирование',1000]
 ];
 const byBrand={
   'т2':[['photo','Фотоотчёт Теле2 ≥ 100%',2000,-1000],['service','Выполнение критериев получения бонуса за сервис',2000],['txv','Доля проверок ТхВ от WS ≥ 40%',1000],['focus','Фокусные процедуры Т2',2000]],
   'мтс':[['photo','Фотоотчёт МТС ≥ 90% / тайный покупатель МТС ≥ 89%',2000,-1000],['inactive','Доля неактивных SIM ≤ 5%',2000],['credit','Выполнение плана заявок на кредит',1000]],
   'мф':[['photo','Фотоотчёт МФ ≥ 80%',2000,-1000],['mystery','Тайный покупатель и АВК МФ ≥ 89%',2000],['credit','Выполнение плана заявок на кредит',1000]],
   'блн':[['photo','Фотоотчёт Билайн ≥ 80%',2000],['inactive','Доля неактивных SIM ≤ 5%',2000],['credit','Выполнение плана заявок на кредит',1000]]
 };
 const rows=[],manual=x.manual&&typeof x.manual==='object'&&!Array.isArray(x.manual)?x.manual:{};
 let valid=!!grade;
 if(!grade)issues.push('Административный блок: грейд не подтверждён');
 if(grade==='Ф+')common.push(['training','Бонус за проведение тренинга по технике продаж',3000]);
 const add=(prefix,spec,salon=null,brand=null)=>{
   const [key,label,budget,penalty]=spec,id=prefix+':'+key;
   const allowed=penalty===undefined?[0,budget]:[penalty,budget];
   const provided=Object.prototype.hasOwnProperty.call(manual,id),v=provided?manual[id]:null;
   const earned=allowed.includes(v)?v:null;
   if(earned===null)issues.push('Административный блок: '+(v==null?'ручное значение не заполнено — ':'недопустимая сумма — ')+label+(salon?' / '+salon:''));
   rows.push({id,label,salon,brand,budget,allowed,earned,source:'manual'});
 };
 const shops=Array.isArray(x.salons)?x.salons:[],seen=new Set();
 if(shops.length<1||shops.length>3){valid=false;issues.push('Административный блок: необходимо подтвердить от одного до трёх салонов');}
 for(const s of shops){
   const code=typeof s?.code==='string'?s.code.trim():'',name=typeof s?.name==='string'?s.name.trim():'',brand=kpiBrand_(s?.brand);
   if(!code||!name||!Object.prototype.hasOwnProperty.call(byBrand,brand)||seen.has(code)){
     valid=false;issues.push('Административный блок: салон или бренд отсутствует либо повторяется');continue;
   }
   seen.add(code);
   const prefix='common:'+encodeURIComponent(code);
   common.forEach(([key,label,total])=>add(prefix,[key,label,total/shops.length],name));
   byBrand[brand].forEach(spec=>add('salon:'+encodeURIComponent(code)+':'+brand,spec,name,brand));
 }
 const complete=valid&&rows.every(r=>r.earned!==null);
 // Sum in units of 1/n ruble before converting the total to rubles.
 const divisor=shops.length||1;
 const sumRows=field=>rows.reduce((sum,row)=>sum+Math.round((row[field]??0)*divisor),0)/divisor;
 const budget=valid?sumRows('budget'):null;
 const confirmedSubtotal=sumRows('earned');
 return {grade,budget,rows,complete,confirmedSubtotal,earnedBeforeModifiers:complete?confirmedSubtotal:null,issues,
   budgetProvisional:true,source:'manual'};
}
// RUT-4. December 2026 motivation, slide 13. Use the tabular budget/tier
// provisionally, not the contradictory narrative example. No guessed KPIs.
// Each input must be verified by the source adapter or explicitly a scenario.
// Composite KPI percent is supplied only after its official formula is confirmed.
function rutOperatorTier_(done,total){
 if(!Number.isSafeInteger(done)||!Number.isSafeInteger(total)||total<1||total>15||done<0||done>total)return null;
 return 10*done>=9*total?1:10*done>=8*total?.8:10*done>=6*total?.5:10*done>=4*total?.2:0;
}
function rutOperator_(input){
 const x=input||{},issues=[],rows=[],seen=new Set();
 const byBrand={
   'т2':[['digitalSub','ЦС, руб × Подписки','composite'],['shpd','ШПД Т2 (ДИТ и РТК), шт','units'],['goldFtp','ЗН и абонементы × ФТП','composite'],['mnp','MNP','units'],['control','Контр план ТТ (ВН)','composite']],
   'мтс':[['convergent','Конвергент','units'],['progress','ФТП 2 Прогресс','units'],['super','ФТП 1 Супер','units'],['abonPromo','Абон × Акции','composite'],['mnp','MNP','units']],
   'мф':[['ftp','ФТП','units'],['mnp','MNP','units'],['abon','Абонементы','units']],
   'блн':[['hb','HB++ (доля > 25%)','share'],['revenue','Выручка 1М','money'],['active','Актив с 1 по 15','units']]
 };
 const shops=Array.isArray(x.salons)?x.salons:[],validCount=shops.length>=1&&shops.length<=3;
 let valid=validCount;
 if(!validCount)issues.push('Операторский блок: необходимо подтвердить 1–3 салона');
 for(const s of validCount?shops:[]){
   const code=typeof s?.code==='string'?s.code.trim():'',name=typeof s?.name==='string'?s.name.trim():'',brand=kpiBrand_(s?.brand);
   if(!code||!name||!Object.prototype.hasOwnProperty.call(byBrand,brand)||seen.has(code)){
     valid=false;issues.push('Операторский блок: салон или бренд отсутствует либо повторяется');continue;
   }
   seen.add(code);
   for(const [key,label,kind] of byBrand[brand]){
     const m=s.metrics&&Object.prototype.hasOwnProperty.call(s.metrics,key)?s.metrics[key]:null;
     let pct=null,closed=null;
     if(m?.verified===true){
       if(kind==='share'){
         const share=m.share;
         if(Number.isFinite(share)&&share>=0&&share<=1){pct=share*100;closed=share>.25;}
       }else if(kind==='composite'){
         if(Number.isFinite(m.pct)&&m.pct>=0){pct=m.pct;closed=pct>=100;}
       }else{
         const p=m.plan,f=m.fact;
         if(Number.isFinite(p)&&p>=0&&Number.isFinite(f)&&(kind!=='units'||Number.isSafeInteger(p)&&Number.isSafeInteger(f)&&f>=0)){
           const value=p===0?100:f/p*100;
           if(Number.isFinite(value)){pct=value;closed=p===0||f>=p;}
         }
       }
     }
     if(closed===null)issues.push('Операторский блок: не подтверждён '+label+' / '+name);
     rows.push({id:'salon:'+encodeURIComponent(code)+':'+brand+':'+key,key,code,salon:name,brand,label,kind,pct,closed});
   }
 }
 const total=valid?rows.length:null,done=rows.filter(r=>r.closed===true).length,unknown=rows.filter(r=>r.closed===null).length;
 const budget=valid?({1:15000,2:18000,3:21000})[shops.length]:null;
 const low=valid?rutOperatorTier_(done,total):null,high=valid?rutOperatorTier_(done+unknown,total):null;
 const complete=valid&&unknown===0;
 const tier=complete?low:null;
 return {budget,budgetProvisional:!valid,rows,total,done,unknown,complete,tier,
   pct:complete?done/total*100:null,
   pctLow:valid?done/total*100:null,pctHigh:valid?(done+unknown)/total*100:null,
   earnedLow:low===null?null:budget*low,earnedHigh:high===null?null:budget*high,
   earnedBeforeModifiers:complete?budget*tier:null,issues};
}
// RUT-5: December 2026 motivation, slide 15. Use only confirmed outcomes.
// Q12–Q14: two independent decade penalties per salon, denominator = all
// managed salons, clamp after summation. Retain raw result for review.
function rutBlacklist_(input){
 const x=input||{},shops=Array.isArray(x.salons)?x.salons:[],n=shops.length,seen=new Set(),rows=[],issues=[];
 let valid=n>=1&&n<=3;
 const pct=v=>Number.isFinite(v)&&v>=0?v:null;
 const choice=(v,yes,no)=>v===true?yes:v===false?no:null;
 const add=(id,label,delta,min,max,code=null)=>{rows.push({id,label,code,delta,min:delta===null?min:delta,max:delta===null?max:delta});if(delta===null)issues.push('ЧС: не подтверждён '+label+(code?' / '+code:''));};
 if(!valid)issues.push('ЧС: подтвердить 1–3 салона');
 for(const s of shops){
   const code=typeof s?.code==='string'?s.code.trim():'',brand=kpiBrand_(s?.brand);
   if(!code||!brand||seen.has(code)){valid=false;issues.push('ЧС: неопознанный или повторный салон');continue;}
   seen.add(code);
   const p=pct(s.simPct),v=pct(s.vmrPct);
   const sim=p===null?null:p<90?-.15/n:p<100?-.10/n:0;
   add(code+':sim','План SIM',sim,-.15/n,0,code);
   for(const d of [1,2]){
     const failed=s['decade'+d+'Failed'];
     add(code+':dec'+d,'Невыполнение '+d+' декады SIM',choice(failed,-.025/n,0),-.025/n,0,code);
   }
   add(code+':vmr','ВМР',v===null?null:v<(brand==='мф'?90:80)?-.10/n:0,-.10/n,0,code);
   if(brand==='т2')add(code+':q2m','Q2М прошлого месяца',choice(s.q2mPassed,0,-.05/n),-.05/n,0,code);
   const field={ 'т2':'simConversionPct','мтс':'tnpsPct','мф':'mfYotaRevenuePct','блн':'active15Pct' }[brand];
   const k=pct(s[field]);
   add(code+':key','Ключевой KPI '+brand,k===null?null:k<(brand==='мф'?95:100)?-.10/n:0,-.10/n,0,code);
 }
 add('extra','Лимит Экстра по всем салонам',choice(x.extraExceeded,-.025,0),-.025,0);
 const total=pct(x.simTotalPct),quality=pct(x.quality4mPct);
 add('sim110','SIM 110%+',total===null?null:total>=110?.05:0,0,.05);
 add('quality4m','Качество SIM 4М без Экстра',quality===null||quality>100?null:quality>60?.05:0,0,.05);
 add('vmr90','ВМР 90%+ два месяца подряд',choice(x.vmr90twoMonths,.05,0),0,.05);
 const complete=valid&&rows.every(r=>r.delta!==null);
 const sum=(key)=>Math.round((1+rows.reduce((a,r)=>a+r[key],0))*1e12)/1e12;
 const clamp=v=>Math.min(1.15,Math.max(.575,v));
 const raw=complete?sum('delta'):null;
 if(raw!==null&&raw!==clamp(raw))issues.push('ЧС: исходный коэффициент за пределами диапазона презентации');
 return {rows,complete,coefficientProvisional:true,raw,coefficient:raw===null?null:clamp(raw),
   rawLow:valid?sum('min'):null,rawHigh:valid?sum('max'):null,
   low:valid?clamp(sum('min')):null,high:valid?clamp(sum('max')):null,issues};
}
function rutIntensive_(applicable,pct){
 if(applicable===false)return 1;
 if(applicable!==true||!Number.isFinite(pct)||pct<0||pct>100)return null;
 return pct<80?.8:1;
}
// Owner decisions Q12/Q15: personal sales and salary are outside the modifiers.
// Apply the nonnegative floor to the combined economy/admin/operator bonus only.
// Unknown inputs still block a complete scenario.
function rutApplyModifiers_(input){
 const x=input||{},issues=[];
 const keys=['economic','administrative','operator'];
 const valid=keys.every(k=>Number.isFinite(x[k])&&(k==='administrative'||x[k]>=0));
 const rawBonus=valid?keys.reduce((a,k)=>a+x[k],0):null;
 const bonus=Number.isFinite(rawBonus)?Math.max(0,rawBonus):null;
 const sales=Number.isFinite(x.sales)&&x.sales>=0?x.sales:null;
 const salary=Number.isFinite(x.salary)&&x.salary>=0?x.salary:null;
 const chs=x.blacklist?.complete===true&&Number.isFinite(x.blacklist.coefficient)&&x.blacklist.coefficient>=.575&&x.blacklist.coefficient<=1.15?x.blacklist.coefficient:null;
 const intensive=rutIntensive_(x.intensiveApplicable,x.intensivePct);
 if(!valid||!Number.isFinite(bonus))issues.push('Не подтверждены все бонусные составляющие');
 if(sales===null)issues.push('Личные продажи не подтверждены');
 if(salary===null)issues.push('Оклад не подтверждён');
 if(chs===null)issues.push('ЧС не подтверждён');
 if(intensive===null)issues.push('Управленческий интенсив не подтверждён');
 const adjusted=valid&&Number.isFinite(bonus)&&bonus>=0&&chs!==null&&intensive!==null?bonus*chs*intensive:null;
 const result=salary!==null&&sales!==null&&Number.isFinite(adjusted)&&Number.isFinite(salary+sales+adjusted)?salary+sales+adjusted:null;
 return {salary,sales,rawBonusBeforeFloor:Number.isFinite(rawBonus)?rawBonus:null,bonusBeforeModifiers:Number.isFinite(bonus)?bonus:null,chs,intensive,bonusAfterModifiers:Number.isFinite(adjusted)?adjusted:null,scenarioTotal:result,provisional:true,issues};
}
// RUT-6a: aggregate complete, scoped salon inputs, never average percentages.
// Team target weighting by planned turnover is provisional pending payroll confirmation.
function rutEconomicAggregate_(shops){
 const issues=[],out={phonesNet:null,creditApps:null,accessories:null,services:null,insuranceShare:null,creditShare:null,attachment:null,issues,provisional:true};
 if(!Array.isArray(shops)||shops.length<1||shops.length>3){issues.push('Экономика: подтвердить 1–3 салона');return out;}
 const seen=new Set(),date=shops[0]?.date;
 for(const s of shops){
   if(typeof s?.code!=='string'||!s.code.trim()||seen.has(s.code.trim())||!kpiBrand_(s.brand)||!date||s.date!==date||kpiReportDate_([[date]])!==date){
     issues.push('Экономика: неоднозначная точка или разные даты');return out;
   }
   seen.add(s.code.trim());
 }
 const sum=(values)=>values.every(Number.isFinite)&&Number.isFinite(values.reduce((a,v)=>a+v,0))?values.reduce((a,v)=>a+v,0):null;
 const pair=(key,kind)=>{
   const a=shops.map(s=>s[key]);
   if(a.some(v=>rutEcoMetric_(v,kind)===null)){issues.push('Экономика: неполные данные — '+key);return null;}
   const plan=sum(a.map(v=>v.plan)),fact=sum(a.map(v=>v.fact));
   return rutEcoMetric_({plan,fact},kind)===null?null:{plan,fact};
 };
 const ratio=(numerator,denominator)=>Number.isFinite(numerator)&&Number.isFinite(denominator)&&denominator>0&&Number.isFinite(numerator/denominator)?numerator/denominator:null;
 const shares=(key,planNumerator,planDenominator,factNumerator,factDenominator)=>{
   const p=sum(shops.map(planNumerator)),pd=sum(shops.map(planDenominator)),f=sum(shops.map(factNumerator)),fd=sum(shops.map(factDenominator));
   const plan=ratio(p,pd),fact=ratio(f,fd);
   if(plan===null||plan<0||plan>1||fact===null){issues.push('Экономика: не подтверждены числитель или знаменатель — '+key);return null;}
   return {plan,fact};
 };
 out.phonesNet=pair('phonesNet','money');
 out.accessories=pair('accessories','money');out.services=pair('services','money');
 out.creditApps=pair('creditApps','units');out.combo=pair('combo','units');
 // Insurance target uses planned phone turnover; actual uses net phone turnover.
 out.insuranceShare=shares('insuranceShare',s=>s.insurance?.plan,s=>s.phonesNet?.plan,s=>s.insurance?.fact,s=>s.phonesNet?.fact);
 // Explicit credit share target is weighted by planned total turnover.
 out.creditShare=shares('creditShare',s=>Number.isFinite(s.creditSharePlan)&&s.creditSharePlan>=0&&s.creditSharePlan<=1&&Number.isFinite(s.turnover?.plan)&&s.turnover.plan>=0?s.creditSharePlan*s.turnover.plan:null,s=>s.turnover?.plan,s=>s.creditRevenue,s=>s.turnover?.fact);
 const counts=shops.map(s=>s.attachment?.smartphones);
 const validAttach=shops.every(s=>Number.isSafeInteger(s.attachment?.smartphones)&&s.attachment.smartphones>0&&Number.isFinite(s.attachment.ratio)&&s.attachment.ratio>=0);
 if(validAttach)out.attachment=ratio(sum(shops.map(s=>s.attachment.smartphones*s.attachment.ratio)),sum(counts));
 if(out.attachment===null)issues.push('Экономика: неполный первичный аттачмент');
 return out;
}
// Exact source mapping. Does not publish or certify payroll; source cutoffs are
// required and missing facts remain unknown. Buyback is never Trade-in.
function rutEconomicSourceRow_(plan,eco,attachment,salon,calendar){
 const p=kpiResultRow_(plan,kpiResultIdentity_(plan,'plan'),salon),e=kpiResultRow_(eco,kpiResultIdentity_(eco,'eco'),salon);
 if(!p||!e||!calendar?.date||!Number.isInteger(calendar.day)||kpiResultGeneralDate_(eco)!==calendar.date)return null;
 const ps=kpiResultIdentity_(plan,'plan'),es=kpiResultIdentity_(eco,'eco'),h=es.start-2,ph=plan[ps.start-1],eh=eco[h];
 const pi=kpiUniqueColumn_(ph,['Бренд']),ei=kpiUniqueColumn_(eh,['Бренд']);
 const brand=pi===null?'':kpiBrand_(p.row[pi]);
 if(!brand||ei===null||brand!==kpiBrand_(e.row[ei])||(p.code&&p.code!==e.code))return null;
 const cols=kpiHeaderGroups_(eco[h-1],eh),read=(i,share=false)=>{
   if(i===null||i<0)return null;const v=e.row[i];
   if(typeof v!=='number'&&typeof v!=='string'||!share&&typeof v==='string'&&/%/.test(v))return null;
   const n=pctVal_(v);return Number.isFinite(n)?n:null;
 };
 const idx=(group,leaf)=>{
   const own=cols.filter(c=>c.group===kpiHeaderKey_(group));
   return new Set(own.map(c=>c.block)).size===1?kpiGroupIndex_(own,[group],[leaf]):-1;
 };
 const money=kpiResultMoney_(plan,eco,p.row,e.row).values;
 const buyback=read(idx('Сумма выкуп',''));
 const phonesNet={plan:money.phones.plan,fact:Number.isFinite(money.phones.fact)&&Number.isFinite(buyback)&&buyback>=0?money.phones.fact-buyback:null};
 const sum=values=>values.every(Number.isFinite)&&Number.isFinite(values.reduce((a,v)=>a+v,0))?values.reduce((a,v)=>a+v,0):null;
 const planTotal=sum(['phones','acc','serv','ins'].map(k=>money[k].plan));
 const factTotal=sum(['phones','acc','serv','ins'].map(k=>money[k].fact));
 const sourcePlan=read(idx('Итого','План, руб')),sourceFact=read(idx('Итого','Факт, руб'));
 const reconcile=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-6*Math.max(1,Math.abs(a))?a:null;
 const a=kpiResultAttachment_(eco,e.row,attachment,salon),apps=kpiResultCreditApps_(eco,e.row),appsCal=kpiResultEconomicCalendar_('credApp',eco,calendar);
 // Date alone does not establish primary application data. Retain the report
 // observation separately; do not promote lookup-generated zero to a verified fact.
 const creditAppsReported={plan:apps.plan,fact:apps.fact,date:appsCal?.date??null};
 return {code:e.code,brand,date:calendar.date,phonesNet,accessories:money.acc,services:money.serv,insurance:money.ins,
   turnover:{plan:reconcile(planTotal,sourcePlan),fact:reconcile(factTotal,sourceFact)},
   creditSharePlan:read(idx('Кредиты','Доля кредитов,план'),true),
   creditRevenue:money.credRev.fact,
   creditApps:{plan:apps.plan,fact:null},creditAppsReported,
   combo:kpiResultCombo_(plan,eco,p.row,e.row),
   attachment:{smartphones:a.smartphones,ratio:a.fact},buyback};
}
// RUT-6b: verified source snapshots, never final payroll outcomes.
// Missing lookup keys or incompatible dates do not become zero.
function rutOperatorPrimary_(grid,kind,key,calendar){
 if(!Array.isArray(grid)||!key)return null;
 const h=grid[2]||[],t2=kind==='t2Mnp';
 if(t2){
   if(kpiHeaderKey_(grid[1]?.[0])!=='mnp по тт'||kpiHeaderKey_(h[0])!=='код тт'||kpiHeaderKey_(h[1])!=='портации факт'||kpiHeaderKey_(h[2])!=='заявки факт')return null;
 }else if(kind==='blnRevenue'){
   if(kpiHeaderKey_(grid[0]?.[0])!=='выручка 1м'||!/^sum из(?: |$)/.test(kpiHeaderKey_(h[1])))return null;
 }else return null;
 const day=kpiOperatorDateDay_(t2?grid[0]?.[2]:grid[1]?.[1],calendar);
 if(day===null)return null;
 const normalize=t2?v=>String(v??'').trim():norm_;
 const row=kpiRowUnique_(grid,3,0,key,normalize),v=row?.[1];
 if(!Number.isFinite(v)||(t2&&(!Number.isSafeInteger(v)||v<0)))return null;
 return {fact:v,date:String(day).padStart(2,'0')+calendar.date.slice(2)};
}
function rutOperatorSourceRow_(plan,op,primary,salon,calendar){
 const ps=kpiResultIdentity_(plan,'plan'),os=kpiResultIdentity_(op,'op');
 const p=kpiResultRow_(plan,ps,salon),o=kpiResultRow_(op,os,salon);
 if(!p||!o||!calendar?.date||kpiOperatorDateDay_(calendar.date,calendar)!==calendar.day||kpiResultGeneralDate_(op)!==calendar.date)return null;
 const h=os.start-2,ph=plan[ps.start-1],oh=op[h];
 const pi=kpiUniqueColumn_(ph,['Бренд']),oi=kpiUniqueColumn_(oh,['Бренд']),brand=pi===null?'':kpiBrand_(p.row[pi]);
 if(!brand||oi===null||brand!==kpiBrand_(o.row[oi])||(p.code&&p.code!==o.code))return null;
 // Brand section markers in the first report row disambiguate duplicated KPI titles.
 const cols=kpiHeaderGroups_(op[h-1],oh,op[0]||[]),issues=[],metrics={},observed={};
 const number=i=>i!=null&&i>=0&&Number.isFinite(o.row[i])?o.row[i]:null;
 const idx=(group,leaf)=>{
   let own=cols.filter(c=>c.group===kpiHeaderKey_(group));
   const blocks=new Set(own.map(c=>c.block));
   if(blocks.size>1)own=own.filter(c=>c.operator===brand);
   // Never select the other brand's section, even when it is the only one.
   if(own.some(c=>c.operator&&c.operator!==brand)&&group==='Выручка 1М')return -1;
   return new Set(own.map(c=>c.block)).size===1?kpiGroupIndex_(own,[group],[leaf]):-1;
 };
 const reportPair=(group,pLeaf,fLeaf)=>({plan:number(idx(group,pLeaf)),fact:number(idx(group,fLeaf))});
 const put=(key,pair,kind,verified,date=null)=>{
   const m=pair||{},valid=rutEcoMetric_(m,kind)!==null;
   observed[key]={plan:m.plan??null,fact:m.fact??null,date};
   metrics[key]={...observed[key],verified:valid&&verified===true&&!!date};
   if(!metrics[key].verified)issues.push('Операторский KPI не подтверждён: '+key);
 };
 const sims=kpiResultSim_(plan,op,p.row,o.row).values;
 const simPct=rutEcoMetric_(sims.simT,'units'),d1=rutEcoMetric_(sims.sim1,'units'),d2=rutEcoMetric_(sims.sim2,'units');
 const decade1Failed=calendar.day>=10&&d1!==null?d1<100:null;
 const decade2Failed=calendar.day>=20&&d2!==null?d2<100:null;
 // Current monthly percentages are observations; do not apply final penalties before closure.
 const blacklistSnapshot={code:o.code,brand,simPct:calendar.day===calendar.dim?simPct:null,decade1Failed,decade2Failed,active15Pct:null,vmrPct:null,q2mPassed:null,simConversionPct:null,tnpsPct:null,mfYotaRevenuePct:null};
 if(['т2','мтс','мф'].includes(brand)){
   const m=kpiResultMnp_(plan,op,p.row,o.row),v=brand==='т2'?rutOperatorPrimary_(primary?.t2Mnp,'t2Mnp',o.code,calendar):null;
   const linked=brand==='т2'?kpiOperatorDateDay_(op[0]?.[idx('MNP','Прогноз,%')],calendar):null;
   put('mnp',m,'units',!!v&&v.fact===m.fact&&Number(v.date.slice(0,2))===linked,v?.date??null);
 }
 if(brand==='т2')put('shpd',kpiResultShpd_(plan,op,p.row,o.row),'units',false);
 else if(brand==='мтс'){
   put('convergent',kpiResultShpd_(plan,op,p.row,o.row),'units',false);
   put('super',reportPair('МТС Супер','План всего','Факт всего'),'units',false);
 }else if(brand==='мф')put('abon',reportPair('Абон МФ + Yota','План, шт','Факт'),'units',false);
 else if(brand==='блн'){
   const active=kpiResultFirstHalfSim_(plan,op,p.row,o.row);
   // Previously audited report calculation; label as report observation, not primary.
   put('active',active,'units',false,calendar.date);
   const rev=reportPair('Выручка 1М','План всего','Факт всего'),v=rutOperatorPrimary_(primary?.blnRevenue,'blnRevenue',salon,calendar);
   put('revenue',rev,'money',!!v&&Number.isFinite(rev.fact)&&Math.abs(v.fact-rev.fact)<1e-8,v?.date??null);
   const share=number(idx('НВ++','Доля, %'));
   observed.hb={share,date:null};
   metrics.hb={share,verified:false,date:null};
   issues.push('HB++: дата числителя и знаменателя не подтверждена');
 }
 return {code:o.code,name:salon,brand,date:calendar.date,snapshotOnly:true,metrics,observed,sim:sims,simPct,blacklistSnapshot,issues};
}
// RUT-6c: strictly scoped portfolio snapshot. Caller must obtain salon names
// from authorized server-side assignments, not from arbitrary client input.
// Missing or conflicting source identities invalidate the portfolio, not just
// the affected salon. No payroll total or automatic administrative awards.
function rutPortfolioSource_(input){
 const x=input||{},names=x.salons,issues=[],date=x.calendar?.date;
 const out={valid:false,date:date??null,snapshotOnly:true,economic:null,operator:null,blacklist:null,salons:[],issues};
 if(!Array.isArray(names)||names.length<1||names.length>3||names.some(n=>typeof n!=='string'||!n.trim())||new Set(names.map(norm_)).size!==names.length){
   issues.push('РТТ/УТТ: подтвердить уникальные 1–3 закреплённых салона');return out;
 }
 if(![x.plan,x.eco,x.op].every(g=>Array.isArray(g)&&g.length>0&&g.every(Array.isArray))){
   issues.push('РТТ/УТТ: обязательный источник отсутствует или некорректен');return out;
 }
 const eco=[],op=[],codes=new Set();
 for(const name of names){
   const e=rutEconomicSourceRow_(x.plan,x.eco,x.attachment,name,x.calendar);
   const o=rutOperatorSourceRow_(x.plan,x.op,x.primary,name,x.calendar);
   if(!e||!o||!e.code||e.code!==o.code||e.brand!==o.brand||e.date!==date||o.date!==date||codes.has(e.code)){
     issues.push('РТТ/УТТ: источники не согласованы — '+name);return out;
   }
   codes.add(e.code);eco.push(e);op.push(o);
 }
 out.valid=true;
 out.salons=op.map(s=>({code:s.code,name:s.name,brand:s.brand,date:s.date}));
 out.economic=rutEconomicAggregate_(eco);
 out.operator=rutOperator_({salons:op});
 out.blacklist=rutBlacklist_({salons:op.map(s=>s.blacklistSnapshot)});
 // "valid" means identity/date scope only, not completeness or final accrual.
 issues.push(...out.economic.issues,...op.flatMap(s=>s.issues),...out.operator.issues,...out.blacklist.issues);
 return out;
}
// RUT-6d: only the current authenticated manager's exact, complete assignments.
// The live mapping has two Salon columns (E and G); they must agree.
// Code in this mapping is often empty; the two detail reports must still agree.
// Do not use surname, employee fallback, guest access, or a client-supplied list.
function rutAssignedSalons_(user,grid){
 const fail=reason=>({valid:false,salons:[],issues:[reason]});
 if(!user||user.manager!==true||!['РТТ','УТТ'].includes(user.roleTitle)||typeof user.key!=='string'||!norm_(user.key))return fail('РТТ/УТТ: доступ не подтверждён');
 if(!Array.isArray(grid)||!Array.isArray(grid[0]))return fail('РТТ/УТТ: сопоставления отсутствуют');
 const h=grid[0],nameCols=h.map((v,i)=>kpiHeaderKey_(v)==='салон'?i:-1).filter(i=>i>=0);
 const owner=kpiUniqueColumn_(h,['Руководитель']),code=kpiUniqueColumn_(h,['Код ТТ']),brand=kpiUniqueColumn_(h,['Бренд']);
 if(nameCols.length!==2||owner===null||code===null||brand===null||[owner,code,brand].some(i=>i<0))return fail('РТТ/УТТ: неоднозначная схема сопоставлений');
 const key=norm_(user.key),rows=grid.slice(1).filter(Array.isArray),own=rows.filter(r=>norm_(r[owner])===key);
 if(own.length<1||own.length>3)return fail('РТТ/УТТ: необходимо подтвердить полный портфель из 1–3 салонов');
 const seen=new Set(),out=[];
 for(const r of own){
   const name=String(r[nameCols[0]]??'').trim(),n=norm_(name),alt=norm_(r[nameCols[1]]),b=kpiBrand_(r[brand]),c=String(r[code]??'').trim();
   if(!n||n!==alt||!b||seen.has(n)||rows.filter(q=>nameCols.some(i=>norm_(q[i])===n)).length!==1)return fail('РТТ/УТТ: неоднозначное закрепление салона');
   if(c&&(/^#|^(?:nan|null|undefined|[-–—])$/i.test(c)||rows.filter(q=>String(q[code]??'').trim()===c).length!==1))return fail('РТТ/УТТ: неоднозначный код закрепления');
   seen.add(n);out.push({name,brand:b,code:c||null});
 }
 return {valid:true,salons:out,issues:[]};
}
// Internal server adapter only; no route or live payroll change.
// Q16: monthly scenario based on actual hours, not the weighted KPI hours.
function rutWorkedCategory_(hours,assignments,salons,key,bookName,date){
 const months='январь февраль март апрель май июнь июль август сентябрь октябрь ноябрь декабрь'.split(' ');
 const period=String(bookName||'').trim().toLowerCase().match(/^kpi осс (\S+) (\d{2}|\d{4})(?:\s*\([^)]*\))?$/i);
 const parts=String(date||'').split('.');
 if(!period||months.indexOf(period[1])+1!==Number(parts[1])||(period[2].length===2?'20':'')+period[2]!==parts[2])return null;
 const headers=(hours?.[0]||[]).map(kpiHeaderKey_);
 if(headers.slice(0,5).join('|')!=='магазин|сотрудник|факт|магазин ут|итого')return null;
 const totals=new Map(),scope=new Map(salons.map(s=>[norm_(s.name),s]));
 let reported=null,sum=0;
 for(const row of hours.slice(1)){
   if(norm_(row[1])!==key)continue;
   const name=norm_(row[3]),hoursWorked=row[2],employeeTotal=row[4];
   if(!Number.isFinite(hoursWorked)||hoursWorked<0||!Number.isFinite(employeeTotal)||employeeTotal<0)return null;
   if(reported!==null&&reported!==employeeTotal)return null;
   reported=employeeTotal;
   if(hoursWorked===0)continue;
   if(!scope.has(name))return null;
   totals.set(name,(totals.get(name)||0)+hoursWorked);
   sum+=hoursWorked;
 }
 if(!sum||Math.abs(sum-reported)>1e-8)return null;
 const ranked=[...totals].sort((a,b)=>b[1]-a[1]);
 if(ranked.length>1&&Math.abs(ranked[0][1]-ranked[1][1])<1e-8)return null;
 const salon=scope.get(ranked[0][0]),h=assignments[0]||[];
 const label=kpiUniqueColumn_(h,['Категория']),owner=kpiUniqueColumn_(h,['Руководитель']),name=h.findIndex(v=>kpiHeaderKey_(v)==='салон');
 if(label===null||owner===null||name<0)return null;
 const rows=assignments.slice(1).filter(r=>norm_(r[owner])===key&&norm_(r[name])===ranked[0][0]);
 if(rows.length!==1||!rutSalesCategory_(rows[0][label]))return null;
 return {salon:salon.name,category:rows[0][label],hours:ranked[0][1]};
}
function rutAssignedPortfolio_(user,assignments,input){
 const a=rutAssignedSalons_(user,assignments);
 const fail=issues=>({valid:false,date:null,snapshotOnly:true,economic:null,operator:null,blacklist:null,salons:[],issues});
 if(!a.valid)return fail(a.issues);
 const result=rutPortfolioSource_({...input,salons:a.salons.map(s=>s.name)});
 if(!result.valid)return result;
 if(result.salons.some(s=>{const assigned=a.salons.find(r=>norm_(r.name)===norm_(s.name));return !assigned||assigned.brand!==s.brand||(assigned.code!==null&&assigned.code!==s.code);}))return fail(['РТТ/УТТ: код или бренд закрепления не совпадает с отчётами']);
 result.workedCategory=rutWorkedCategory_(input.hoursGrid,assignments,result.salons,user.key,input.bookName,result.date);
 return result;
}
// RUT-6e: extract only the exact primary summary block, never customer rows.
// BLN has two "Выручка 1М" titles; only the pivot with SUM header is valid.
function rutPrimaryBlock_(heads,kind){
 const key=kpiHeaderKey_,h=heads?.[2]||[],hits=[];
 const t2=kind==='t2Mnp';
 if(!t2&&kind!=='blnRevenue')return null;
 const titles=heads?.[t2?1:0]||[];
 for(let i=0;i<titles.length;i++){
   if(t2?key(titles[i])==='mnp по тт'&&key(h[i])==='код тт'&&key(h[i+1])==='портации факт'&&key(h[i+2])==='заявки факт':key(titles[i])==='выручка 1м'&&/^sum из(?: |$)/.test(key(h[i+1])))hits.push(i);
 }
 return hits.length===1?{start:hits[0]+1,width:t2?3:2}:null;
}
function rutFreshGrid_(book,name,display=false){
 const sh=book&&sheetByName_(book,name);
 if(!sh)return [];
 const range=sh.getDataRange();
 if(display)return range.getDisplayValues();
 const tz=book.getSpreadsheetTimeZone()||Session.getScriptTimeZone();
 return range.getValues().map((row,i)=>row.map(v=>v instanceof Date?i<3?Utilities.formatDate(v,tz,'dd.MM.yyyy'):'':v));
}
function rutReadPrimary_(book,name,kind){
 const sh=book&&sheetByName_(book,name);
 if(!sh||sh.getLastRow()<3||sh.getLastColumn()<2)return [];
 const spec=rutPrimaryBlock_(sh.getRange(1,1,3,sh.getLastColumn()).getDisplayValues(),kind);
 if(!spec)return [];
 const tz=book.getSpreadsheetTimeZone()||Session.getScriptTimeZone();
 return sh.getRange(1,spec.start,sh.getLastRow(),spec.width).getValues().map((row,i)=>row.map(v=>v instanceof Date?i<3?Utilities.formatDate(v,tz,'dd.MM.yyyy'):'':v));
}
// Server-only request adapter for the future deployment. Not registered in doPost.
// No request-supplied roles, owner, dates, sheet IDs, or salon lists are accepted.
function rutSnapshotRequest_(req){
 const fail=error=>({error,snapshotOnly:true});
 try{
   if(typeof req?.token!=='string'||!req.token)return fail('auth');
   const ss=ss_(),ctx={},user=sessionUser_(ss,req.token,ctx);
   if(!user)return fail('auth');
   if(!user.manager||!['РТТ','УТТ'].includes(user.roleTitle)||!Array.isArray(ctx.access)||ctx.access.filter(a=>a.key===user.key).length!==1)return fail('forbidden');
   const id=kpiSpreadsheetIdRaw_(ss);
   if(!id)return fail('source_unavailable');
   const book=SpreadsheetApp.openById(id);
   const assignments=rutFreshGrid_(book,'Сопоставления',true);
   const scope=rutAssignedSalons_(user,assignments);
   if(!scope.valid)return {valid:false,snapshotOnly:true,salons:[],issues:scope.issues};
   const plan=rutFreshGrid_(ss,'План'),eco=rutFreshGrid_(book,'Экономические KPI'),op=rutFreshGrid_(book,'Операторские таргеты');
   const today=Utilities.formatDate(new Date(),ss.getSpreadsheetTimeZone()||Session.getScriptTimeZone(),'dd.MM.yyyy');
   const calendar=kpiResultCalendar_(eco,op,true,true,readScheduleRaw_(ss).cal,today);
   if(!calendar.date||!calendar.day||calendar.issues.length)return {valid:false,snapshotOnly:true,salons:[],issues:calendar.issues};
   const brands=new Set(scope.salons.map(s=>s.brand)),primary={};
   if(brands.has('т2'))primary.t2Mnp=rutReadPrimary_(book,'Т2','t2Mnp');
   if(brands.has('блн'))primary.blnRevenue=rutReadPrimary_(book,'Билайн','blnRevenue');
   const attachment=rutFreshGrid_(book,'Аттачмент');
   const time=book.getSheetByName('Рабочее время сотрудников');
   const hoursGrid=time&&time.getLastRow()?time.getRange(1,1,time.getLastRow(),5).getValues():[];
   // Re-check current access and assignments before returning results.
   const check={},current=sessionUser_(ss,req.token,check);
   if(!current||current.key!==user.key||current.roleTitle!==user.roleTitle||!Array.isArray(check.access)||check.access.filter(a=>a.key===user.key).length!==1)return fail('auth');
   if(kpiSpreadsheetIdRaw_(ss)!==id)return fail('source_changed');
   const fresh=rutFreshGrid_(book,'Сопоставления',true),next=rutAssignedSalons_(current,fresh);
   if(!next.valid||JSON.stringify(next.salons)!==JSON.stringify(scope.salons))return fail('scope_changed');
   return rutAssignedPortfolio_(current,fresh,{plan,eco,op,calendar,primary,attachment,hoursGrid,bookName:book.getName()});
 }catch(e){return fail('source_unavailable');}
}
// RUT-7a: build a read-only calculator scenario from an authorized server snapshot.
// Never accept replacement economics, operator results, blacklist or salons from the client.
// Grade, hours, sales aggregate, admin and intensive are explicitly manual scenario inputs.
function rutCalculatorScenario_(snapshot,manual){
 const x=manual&&typeof manual==='object'&&!Array.isArray(manual)?manual:{};
 const fail=reason=>({valid:false,provisional:true,payrollConfirmed:false,scenarioTotal:null,issues:[reason]});
 if(snapshot?.valid!==true||snapshot.snapshotOnly!==true||!Array.isArray(snapshot.salons)||snapshot.salons.length<1||snapshot.salons.length>3||!snapshot.economic||!snapshot.operator||!snapshot.blacklist)return fail('РТТ/УТТ: серверный снимок не подтверждён');
 if(typeof snapshot.date!=='string'||kpiReportDate_([[snapshot.date]])!==snapshot.date||x.date!==snapshot.date)return fail('РТТ/УТТ: ручной сценарий должен относиться к дате снимка');
 const seen=new Set();
 for(const salon of snapshot.salons){
   if(typeof salon?.code!=='string'||!salon.code.trim()||seen.has(salon.code)||typeof salon.name!=='string'||!salon.name.trim()||!kpiBrand_(salon.brand)||salon.date!==snapshot.date)return fail('РТТ/УТТ: состав портфеля не подтверждён');
   seen.add(salon.code);
 }
 const base=rutBasePay_({grade:x.grade,category:snapshot.workedCategory?.category,hours:x.hours,normHours:x.normHours,salesGross:x.salesGross});
 const economic=rutEconomy_({...snapshot.economic,grade:x.grade});
 const administrative=rutAdmin_({grade:x.grade,salons:snapshot.salons,manual:x.admin});
 const operator=snapshot.operator,blacklist=snapshot.blacklist;
 const totals=rutApplyModifiers_({salary:base.salary,sales:base.sales,economic:economic.complete?economic.earnedBeforeModifiers:null,administrative:administrative.complete?administrative.earnedBeforeModifiers:null,operator:operator.complete===true?operator.earnedBeforeModifiers:null,blacklist,intensiveApplicable:x.intensiveApplicable,intensivePct:x.intensivePct});
 const blocks=[
   {id:'salary',label:'Оклад',amount:base.salary,source:'manual_scenario'},
   {id:'sales',label:'Личные продажи',amount:base.sales,source:'manual_scenario'},
   {id:'economic',label:'Экономический блок',amount:economic.complete?economic.earnedBeforeModifiers:null,source:'snapshot'},
   {id:'administrative',label:'Административный блок',amount:administrative.complete?administrative.earnedBeforeModifiers:null,source:'manual'},
   {id:'operator',label:'Операторский блок',amount:operator.complete===true?operator.earnedBeforeModifiers:null,source:'snapshot'}
 ];
 const issues=[...new Set([...(Array.isArray(snapshot.issues)?snapshot.issues:[]),...base.issues,...economic.issues,...administrative.issues,...(Array.isArray(operator.issues)?operator.issues:[]),...(Array.isArray(blacklist.issues)?blacklist.issues:[]),...totals.issues])];
 return {valid:true,date:snapshot.date,snapshotOnly:true,provisional:true,payrollConfirmed:false,scenarioComplete:totals.scenarioTotal!==null,
   salons:snapshot.salons,workedCategory:snapshot.workedCategory||null,blocks,base:{grade:base.grade,category:base.category,fixed:base.fixed,cap:base.cap,hours:base.hours,normHours:base.normHours,salary:base.salary,sales:base.sales},
   economic,administrative,operator,blacklist,totals,scenarioTotal:totals.scenarioTotal,issues};
}
// No public route yet. Rebuild the snapshot on the server for every scenario.
function rutCalculatorRequest_(req){
 const snapshot=rutSnapshotRequest_({token:req?.token});
 if(snapshot?.error)return snapshot;
 if(snapshot?.valid!==true)return {valid:false,provisional:true,payrollConfirmed:false,scenarioTotal:null,issues:Array.isArray(snapshot?.issues)?snapshot.issues:['РТТ/УТТ: источник недоступен']};
 const scope=rutCalculatorScope_(snapshot);
 if(req?.scope!==undefined&&req.scope!==scope)return {error:'scope_changed',snapshotOnly:true};
 return {...rutCalculatorScenario_(snapshot,req?.scenario),scope};
}
function rutCalculatorScope_(snapshot){
 return JSON.stringify([snapshot.date,snapshot.salons.map(s=>[s.code,s.name,s.brand]).sort((a,b)=>a[0].localeCompare(b[0]))]);
}
function rutCalculatorGet_(req){
 const snapshot=rutSnapshotRequest_({token:req?.token});
 if(snapshot?.error||snapshot?.valid!==true)return snapshot;
 const initial=rutCalculatorScenario_(snapshot,{date:snapshot.date});
 return {...initial,scope:rutCalculatorScope_(snapshot),adminSchema:rutAdmin_({grade:'Ф+',salons:snapshot.salons,manual:{}}).rows.map(r=>({id:r.id,label:r.label,salon:r.salon,allowed:r.allowed}))};
}
function rutCalculatorRoute_(req){
 // Opt-in only on the separate deployment. Default production is disabled.
 const props=PropertiesService.getScriptProperties();
 if(props.getProperty('RUT_CALCULATOR_ENABLED')!=='1')return {error:'feature_disabled'};
 if(props.getProperty('Q34_GUEST_ENABLED')==='1')return q34RutCalculatorRoute_(req,props);
 if(req.action==='rut_calculator_get')return rutCalculatorGet_(req);
 if(req.action!=='rut_calculator_scenario'||typeof req.scope!=='string')return {error:'bad_request'};
 return rutCalculatorRequest_(req);
}
function kpiGrades_(ss) {
  const cache = CacheService.getScriptCache(), hit = cache.get('kpiGrades');
  if (hit) return JSON.parse(hit);
  const out = {}, book = kpiBook_(ss), sh = book && sheetByName_(book, 'Сопоставления');
  if (sh) {
    const v = sh.getDataRange().getDisplayValues();
    let ci = 4, cg = 9;
    for (let c = 0; c < (v[0] || []).length; c++) { const h = norm_(v[0][c]); if (h === 'салон' && ci === 4) ci = c; if (h.indexOf('грейд') >= 0) cg = c; }
    for (let r = 1; r < v.length; r++) {
      const n = norm_(v[r][ci]), g = String(v[r][cg] || '').trim();
      if (n && g) out[n] = /флагман/i.test(g) ? (/\+/.test(g) ? 'Ф+' : 'Ф') : (/^\d/.test(g) ? g.charAt(0) : '');
    }
  }
  try { cache.put('kpiGrades', JSON.stringify(out), 600); } catch (e) {}
  return out;
}
function sheetByName_(book, name) {
  const t = norm_(name);
  return book.getSheets().filter(function (x) { return norm_(x.getName()) === t; })[0] || null;
}
function kpiBook_(ss) { if (KB_ === undefined) { const id = kpiSpreadsheetId_(ss); KB_ = id ? SpreadsheetApp.openById(id) : null; } return KB_; }

// { 'фио в нижнем регистре': ['Салон 1', 'Салон 2'] } — салоны руководителя.
// Источники (KPI ОСС), по порядку:
//  1) лист «Сопоставления»: E — салон, «Руководитель» — ФИО РТТ/УТТ (привязка по ФИО), «РДО / ТМ / ВрИО ТМ / Партнер» — ФАМИЛИЯ ТМ
//     (ТМ привязан к салонам только по фамилии: в таблице имя и отчество у него не указаны);
//  2) лист «закрепление» (если когда-нибудь появится);
//  3) «Сотрудники по салонам» (A — сотрудник, B — магазин) — только для тех, кого нет в источниках выше (ТТ продавцов).
// Q34: strict territory index for the new site. No fallback to a global TM or partial name.
function q34Territory_(grid,access){
 const fail=reason=>({valid:false,shops:[],issues:[reason]});
 if(!Array.isArray(grid)||!Array.isArray(grid[0])||!Array.isArray(access))return fail('missing_source');
 const h=grid[0],names=h.map((v,i)=>kpiHeaderKey_(v)==='салон'?i:-1).filter(i=>i>=0);
 const owner=kpiUniqueColumn_(h,['РДО / ТМ / ВрИО ТМ / Партнер']),code=kpiUniqueColumn_(h,['Код ТТ']),brand=kpiUniqueColumn_(h,['Бренд']);
 if(names.length!==2||[owner,code,brand].some(x=>x===null||x<0))return fail('ambiguous_schema');
 const tms=access.filter(u=>u?.manager===true&&u.roleTitle==='ТМ'&&typeof u.key==='string'&&norm_(u.key)===u.key&&u.key);
 const rows=grid.slice(1).filter(Array.isArray),shops=[],issues=[];
 const known=v=>{const x=norm_(v);return !!x&&!x.startsWith('#')&&!['nan','null','undefined','-','—'].includes(x);};
 for(const r of rows){
   const name=String(r[names[0]]??'').trim(),key=norm_(name),alt=norm_(r[names[1]]),tm=norm_(r[owner]),c=String(r[code]??'').trim(),b=kpiBrand_(r[brand]);
   if(!key&&!alt)continue;
   if(!known(key)||key!==alt||!b||rows.filter(q=>names.some(i=>norm_(q[i])===key)).length!==1){issues.push('ambiguous_salon');continue;}
   const matches=tms.filter(u=>u.key===tm||(!tm.includes(' ')&&u.key.split(' ')[0]===tm));
   if(!known(tm)||matches.length!==1||access.filter(u=>u?.key===matches[0]?.key).length!==1){issues.push('owner_unconfirmed');continue;}
   const confirmedCode=known(c)&&rows.filter(q=>String(q[code]??'').trim()===c).length===1?c:null;
   shops.push({name,key,code:confirmedCode,brand:b,owner:matches[0].key});
 }
 return {valid:true,shops,issues};
}
function q34UserScope_(index,access,user,work){
 if(index?.valid!==true||!Array.isArray(index.shops)||!Array.isArray(access)||!user?.key)return null;
 const matches=access.filter(u=>u?.key===user.key);
 if(matches.length!==1||matches[0].roleTitle!==user.roleTitle||matches[0].manager!==user.manager)return null;
 let owner;
 if(user.roleTitle==='ТМ'&&user.manager===true)owner=user.key;
 else if(user.roleTitle==='СП'&&user.manager===false&&work?.salonKey&&norm_(work.salon)===work.salonKey&&Number.isFinite(work.hours)&&work.hours>0){
   const own=index.shops.filter(s=>s.key===work.salonKey);
   if(own.length!==1)return null;
   owner=own[0].owner;
 }else return null;
 const shops=index.shops.filter(s=>s.owner===owner);
 return shops.length?{owner,shops}:null;
}
function q34GuestScope_(index,access,user,work,grant,now,section){
 // Start with aggregate salon reports only. No personal data, admin or inherited legacy grants.
 const allowed=['dayres','dayplan'];
 if(!allowed.includes(section)||user?.roleTitle!=='СП'||user.manager!==false||!Number.isFinite(now)||!grant||grant.target!==user.key||grant.revoked!==false||!Number.isFinite(grant.until)||grant.until<=now||!Array.isArray(grant.sections)||!grant.sections.length||grant.sections.some(x=>!allowed.includes(x))||!grant.sections.includes(section))return null;
 const scope=q34UserScope_(index,access,user,work);
 if(!scope||grant.owner!==scope.owner||!Array.isArray(grant.shopKeys)||!grant.shopKeys.length||new Set(grant.shopKeys).size!==grant.shopKeys.length)return null;
 const shops=scope.shops.filter(s=>grant.shopKeys.includes(s.key));
 if(shops.length!==grant.shopKeys.length)return null;
 return {owner:scope.owner,shops,until:grant.until,section};
}
// v56: separate, disabled-by-default read-only guest authorization. No report payloads.
function q34GrantKey_(bookId,target){
 return 'q34:grant:v1:'+encodeURIComponent(bookId)+':'+encodeURIComponent(target);
}
function q34GrantRead_(props,bookId,target){
 const raw=props.getProperty(q34GrantKey_(bookId,target));
 if(!raw)return null;
 const g=q34AdminState_(raw,bookId,target);
 return g&&g.revision>0?g:null;
}
function q34FreshContext_(ss,token){
 const ctx={},user=sessionUser_(ss,token,ctx);
 if(!user)return {error:'auth'};
 if(!Array.isArray(ctx.access)||ctx.access.filter(x=>x.key===user.key).length!==1)return {error:'forbidden'};
 if(!(user.roleTitle==='СП'&&user.manager===false||user.roleTitle==='ТМ'&&user.manager===true))return {error:'forbidden'};
 const id=kpiSpreadsheetIdRaw_(ss);if(!id)return {error:'source_unavailable'};
 const book=SpreadsheetApp.openById(id);
 if(!/^kpi осс декабрь (?:20)?26(?:\s*\([^)]*\))?$/i.test(book.getName().trim()))return {error:'source_unavailable'};
 const cal=readScheduleRaw_(ss).cal;
 if(cal?.year!==2026||cal.month!==12)return {error:'source_unavailable'};
 const index=q34Territory_(rutFreshGrid_(book,'Сопоставления',true),ctx.access);
 let work=null;
 if(user.roleTitle==='СП'){
   const sh=sheetByName_(book,'Рабочее время сотрудников');
   if(!sh||sh.getLastRow()<2)return {error:'scope_unavailable'};
   const h=sh.getRange(1,1,sh.getLastRow(),5).getValues();
   work=pttHoursSummary_(h[0],h.slice(1),user.key);
 }
 const scope=q34UserScope_(index,ctx.access,user,work);
 if(!scope||kpiSpreadsheetIdRaw_(ss)!==id)return {error:'scope_unavailable'};
 return {user,access:ctx.access,index,work,scope,bookId:id,period:'2026-12'};
}
function q34Authorize_(context,props,section,now){
 if(context?.error||!context?.user||!['dayres','dayplan'].includes(section)||!Number.isFinite(now))return null;
 const {index,access,user,work,bookId}=context;
 if(user.roleTitle==='ТМ'&&user.manager===true){
   const scope=q34UserScope_(index,access,user,null);
   return scope?{...scope,section,until:null,revision:null}:null;
 }
 if(user.roleTitle!=='СП'||user.manager!==false)return null;
 const g=q34GrantRead_(props,bookId,user.key),scope=q34GuestScope_(index,access,user,work,g,now,section);
 return scope?{...scope,revision:g.revision}:null;
}
function q34ScopeFingerprint_(ctx,scope){
 return JSON.stringify([ctx.bookId,ctx.period,ctx.user.key,ctx.user.roleTitle,ctx.user.manager,ctx.work?.salonKey??null,scope.owner,scope.section,scope.until,scope.revision,scope.shops.map(s=>[s.key,s.code,s.brand]).sort((a,b)=>a[0].localeCompare(b[0]))]);
}
function q34ScopeRoute_(req){
 try{
   if(req?.action!=='q34_scope_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
   if(!['dayres','dayplan'].includes(req.section))return {error:'forbidden'};
   const props=PropertiesService.getScriptProperties();
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   const ss=ss_(),first=q34FreshContext_(ss,req.token);
   if(first.error)return {error:first.error};
   const a=q34Authorize_(first,props,req.section,Date.now());
   if(!a)return {error:'forbidden'};
   const second=q34FreshContext_(ss,req.token);
   if(second.error)return {error:second.error};
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   const b=q34Authorize_(second,props,req.section,Date.now());
   if(!b||q34ScopeFingerprint_(first,a)!==q34ScopeFingerprint_(second,b))return {error:'scope_changed'};
   // Do not return actor names, other employees, grant history, source IDs or report data.
   return {ok:true,section:b.section,period:second.period,until:b.until===null?null:new Date(b.until).toISOString(),salons:b.shops.map(s=>({name:s.name,code:s.code,brand:s.brand})),scopeOnly:true};
 }catch(e){return {error:'source_unavailable'};}
}
// v57: TM-only grant administration, one atomic revisioned record per target and KPI book.
function q34AdminTarget_(ss,ctx,target){
 if(ctx?.error||ctx.user?.roleTitle!=='ТМ'||ctx.user.manager!==true||typeof target!=='string'||!target||norm_(target)!==target)return null;
 const hits=ctx.access.filter(u=>u.key===target);
 if(hits.length!==1||hits[0].roleTitle!=='СП'||hits[0].manager!==false)return null;
 const book=SpreadsheetApp.openById(ctx.bookId),sh=sheetByName_(book,'Рабочее время сотрудников');
 if(!sh||sh.getLastRow()<2)return null;
 const h=sh.getRange(1,1,sh.getLastRow(),5).getValues(),work=pttHoursSummary_(h[0],h.slice(1),target);
 const scope=q34UserScope_(ctx.index,ctx.access,hits[0],work);
 if(!scope||scope.owner!==ctx.user.key||kpiSpreadsheetIdRaw_(ss)!==ctx.bookId)return null;
 return {target,work,scope};
}
function q34AdminState_(raw,bookId,target){
 if(raw==null)return {revision:0,history:[]};
 let g;try{g=JSON.parse(raw);}catch(e){return null;}
 if(!g||g.bookId!==bookId||g.period!=='2026-12'||g.target!==target||!Number.isSafeInteger(g.revision)||g.revision<1||!Array.isArray(g.history)||g.history.length!==g.revision||g.history.length>40)return null;
 const valid=h=>h&&typeof h.owner==='string'&&!!h.owner&&typeof h.revoked==='boolean'&&Number.isSafeInteger(h.until)&&Array.isArray(h.sections)&&h.sections.length>0&&new Set(h.sections).size===h.sections.length&&h.sections.every(s=>['dayres','dayplan'].includes(s))&&Array.isArray(h.shopKeys)&&h.shopKeys.length>0&&new Set(h.shopKeys).size===h.shopKeys.length&&h.shopKeys.every(s=>typeof s==='string'&&!!s&&norm_(s)===s);
 if(!valid(g))return null;
 for(let i=0;i<g.history.length;i++){
   const h=g.history[i];
   if(!valid(h)||h.revision!==i+1||!Number.isSafeInteger(h.at)||h.actor!==h.owner||!['issue','revoke'].includes(h.action)||h.revoked!==(h.action==='revoke'))return null;
 }
 const last=g.history[g.history.length-1];
 if(['owner','until','revoked','sections','shopKeys'].some(k=>JSON.stringify(g[k])!==JSON.stringify(last[k])))return null;
 return g;
}
function q34AdminChange_(state,ctx,target,req,now){
 if(!state||!Number.isSafeInteger(req.revision)||req.revision!==state.revision)return {error:'revision_conflict'};
 if(!Number.isSafeInteger(now)||!ctx?.user?.key||target?.scope?.owner!==ctx.user.key)return {error:'forbidden'};
 const owner=ctx.user.key,action=req.action==='q34_grant_issue'?'issue':req.action==='q34_grant_revoke'?'revoke':null;
 if(!action)return {error:'bad_request'};
 let until,sections,shopKeys,revoked;
 if(action==='revoke'){
   if(!state.revision||state.owner!==owner)return {error:'forbidden'};
   if(state.revoked)return {ok:true,unchanged:true,state};
   ({until,sections,shopKeys}=state);revoked=true;
 }else{
   until=req.until;sections=req.sections;shopKeys=req.shopKeys;revoked=false;
   if(!Number.isSafeInteger(until)||until<=now||until>now+60*86400000||!Array.isArray(sections)||!sections.length||new Set(sections).size!==sections.length||sections.some(s=>!['dayres','dayplan'].includes(s))||!Array.isArray(shopKeys)||!shopKeys.length||new Set(shopKeys).size!==shopKeys.length||shopKeys.some(k=>typeof k!=='string'||!target.scope.shops.some(s=>s.key===k)))return {error:'bad_scope'};
   sections=sections.slice().sort();shopKeys=shopKeys.slice().sort();
 }
 if(state.history.length>=40)return {error:'history_limit'};
 const revision=state.revision+1,record={owner,until,sections,shopKeys,revoked,revision,at:now,actor:owner,action};
 const next={bookId:ctx.bookId,period:ctx.period,target:target.target,owner,until,sections,shopKeys,revoked,revision,history:[...state.history,record]};
 const bytes=x=>encodeURIComponent(JSON.stringify(x)).replace(/%[0-9A-F]{2}/g,'x').length;
 if(bytes(next)>7500)return {error:'history_limit'};
 // Reserve enough room for a later revocation.
 if(action==='issue'){
   const revoke={...record,revision:revision+1,at:Number.MAX_SAFE_INTEGER,revoked:true,action:'revoke'};
   if(revision>=40||bytes({...next,revision:revision+1,revoked:true,history:[...next.history,revoke]})>7500)return {error:'history_limit'};
 }
 return {ok:true,state:next};
}
function q34AdminResponse_(state,ctx,target,now){
 const own=state.owner===ctx.user.key,available=new Set(target.scope.shops.map(s=>s.key));
 return {ok:true,target:target.target,period:ctx.period,revision:state.revision,availableSalons:target.scope.shops.map(s=>({key:s.key,name:s.name,code:s.code,brand:s.brand})),grant:own?{until:state.until,sections:state.sections,shopKeys:state.shopKeys,revoked:state.revoked,active:!state.revoked&&state.until>now&&state.shopKeys.every(k=>available.has(k))}:null,history:state.history.filter(h=>h.owner===ctx.user.key).map(h=>({revision:h.revision,action:h.action,at:h.at,actor:h.actor,until:h.until,sections:h.sections,shopKeys:h.shopKeys})),historyLimit:40};
}
function q34AdminRoute_(req){
 try{
   if(!['q34_grant_get','q34_grant_issue','q34_grant_revoke'].includes(req?.action)||typeof req.token!=='string'||!req.token)return {error:'auth'};
   const keys=req.action==='q34_grant_issue'?['action','token','target','revision','until','sections','shopKeys']:req.action==='q34_grant_revoke'?['action','token','target','revision']:['action','token','target'];
   if(Object.keys(req).length!==keys.length||keys.some(k=>!Object.prototype.hasOwnProperty.call(req,k)))return {error:'bad_request'};
   const props=PropertiesService.getScriptProperties();
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   const ss=ss_(),first=q34FreshContext_(ss,req.token);
   if(first.error)return {error:first.error};
   if(first.user.roleTitle!=='ТМ'||first.user.manager!==true)return {error:'forbidden'};
   const a=q34AdminTarget_(ss,first,req.target);
   if(!a)return {error:'forbidden'};
   const lock=LockService.getScriptLock();if(!lock.tryLock(10000))return {error:'busy'};
   try{
     const second=q34FreshContext_(ss,req.token);
     if(second.error||second.user.key!==first.user.key||second.user.roleTitle!=='ТМ'||second.user.manager!==true||second.bookId!==first.bookId||second.period!==first.period)return {error:'scope_changed'};
     if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
     const b=q34AdminTarget_(ss,second,req.target);
     const fp=x=>JSON.stringify([x.target,x.work.salonKey,x.scope.owner,x.scope.shops.map(s=>[s.key,s.name,s.code,s.brand]).sort((a,b)=>a[0].localeCompare(b[0]))]);
     if(!b||fp(a)!==fp(b))return {error:'scope_changed'};
     const key=q34GrantKey_(second.bookId,b.target),state=q34AdminState_(props.getProperty(key),second.bookId,b.target);
     if(!state)return {error:'state_invalid'};
     const now=Date.now();
     if(req.action==='q34_grant_get')return q34AdminResponse_(state,second,b,now);
     const result=q34AdminChange_(state,second,b,req,now);
     if(!result.ok)return result;
     // A write acknowledgment is based on persisted state, not the in-memory proposal.
     const encoded=JSON.stringify(result.state);
     if(!result.unchanged)props.setProperty(key,encoded);
     const persisted=props.getProperty(key);
     if(persisted!==encoded)return {error:'source_unavailable'};
     const saved=q34AdminState_(persisted,second.bookId,b.target);
     if(!saved)return {error:'source_unavailable'};
     // Any failure after dispatch is deliberately an unknown outcome, not a pre-write rejection.
     const final=q34FreshContext_(ss,req.token);
     if(final.error||final.user.key!==second.user.key||final.user.roleTitle!=='ТМ'||final.user.manager!==true||final.bookId!==second.bookId||final.period!==second.period||props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'source_unavailable'};
     const target=q34AdminTarget_(ss,final,req.target);
     if(!target||fp(b)!==fp(target)||props.getProperty(key)!==persisted)return {error:'source_unavailable'};
     return q34AdminResponse_(saved,final,target,Date.now());
   }finally{lock.releaseLock();}
 }catch(e){return {error:'source_unavailable'};}
}
// v58c: TM-only KPI projection. Never return spreadsheet rows, totals or forecasts from the network.
function q34KpiProject_(ctx,kind,plan,grid,today){
 if(ctx?.user?.roleTitle!=='ТМ'||ctx.user.manager!==true||ctx.period!=='2026-12'||!['eco','op'].includes(kind))return null;
 const scope=q34UserScope_(ctx.index,ctx.access,ctx.user,null);
 const ps=kpiResultIdentity_(plan,'plan'),gs=kpiResultIdentity_(grid,kind);
 const date=kpiResultGeneralDate_(grid);
 if(!scope||!ps||!gs||!date||!/^\d{2}\.12\.2026$/.test(date)||kpiReportDate_([[today]])!==today)return null;
 const time=x=>{const [d,m,y]=x.split('.').map(Number);return Date.UTC(y,m-1,d);};
 if(time(date)>time(today))return null;
 const identity=(g,s,local)=>{
   const h=g[s.start-(local?1:2)],tm=kpiUniqueColumn_(h,['ТМ']),brand=kpiUniqueColumn_(h,['Бренд']);
   return tm===null||brand===null?null:{tm,brand};
 };
 const pi=identity(plan,ps,true),gi=identity(grid,gs,false);
 if(!pi||!gi)return null;
 const own=(row,ids,shop)=>{
   const name=norm_(row[ids.tm]),hits=ctx.access.filter(u=>u.manager===true&&u.roleTitle==='ТМ'&&(u.key===name||(!name.includes(' ')&&u.key.split(' ')[0]===name)));
   return !!name&&hits.length===1&&hits[0].key===ctx.user.key&&kpiBrand_(row[ids.brand])===shop.brand;
 };
 const shops=[],unavailable=[];
 const number=v=>Number.isFinite(v)?v:null;
 for(const shop of scope.shops){
   const p=kpiResultRow_(plan,ps,shop.name),g=kpiResultRow_(grid,gs,shop.name);
   if(!shop.code||!p||!g||g.code!==shop.code||(p.code&&p.code!==shop.code)||!own(p.row,pi,shop)||!own(g.row,gi,shop)){
     unavailable.push({name:shop.name,code:shop.code,reason:'identity_unconfirmed'});continue;
   }
   let metrics;
   if(kind==='eco'){
     const money=kpiResultMoney_(plan,grid,p.row,g.row).values;
     metrics={...money,creditApps:kpiResultCreditApps_(grid,g.row),sellOut:kpiResultSellOut_(grid,g.row),combo:kpiResultCombo_(plan,grid,p.row,g.row),...kpiResultServiceUnits_(grid,g.row).values,insuranceShare:kpiResultInsuranceShare_(grid,g.row,money)};
   }else{
     metrics={...kpiResultSim_(plan,grid,p.row,g.row).values,mnp:kpiResultMnp_(plan,grid,p.row,g.row),shpd:kpiResultShpd_(plan,grid,p.row,g.row)};
   }
   const safe={};
   const ids=kind==='eco'?['phones','acc','serv','ins','credRev','creditApps','sellOut','combo','bp','packages','insuranceShare']:['sim1','sim2','simT','mnp','shpd'];
   for(const id of ids){
     const x=metrics[id],unit=id==='insuranceShare'?'percent':['phones','acc','serv','ins','credRev'].includes(id)?'rub':'count';
     safe[id]={plan:number(x?.plan),fact:number(x?.fact),unit,sourceStatus:'observed'};
   }
   shops.push({name:shop.name,code:shop.code,brand:shop.brand,metrics:safe});
 }
 return {ok:true,format:'q34-kpi-v1',kind,period:ctx.period,asOf:date,shops,unavailable,payrollConfirmed:false};
}
function q34KpiRoute_(req){
 try{
   if(req?.action!=='q34_kpi_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
   if(!['eco','op'].includes(req.kind))return {error:'bad_request'};
   const props=PropertiesService.getScriptProperties();
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   const ss=ss_(),first=q34FreshContext_(ss,req.token);
   if(first.error)return {error:first.error};
   if(first.user.roleTitle!=='ТМ'||first.user.manager!==true)return {error:'forbidden'};
   const a=q34UserScope_(first.index,first.access,first.user,null);
   if(!a)return {error:'forbidden'};
   const book=SpreadsheetApp.openById(first.bookId),plan=rutFreshGrid_(ss,'План'),grid=rutFreshGrid_(book,req.kind==='eco'?'Экономические KPI':'Операторские таргеты');
   const today=Utilities.formatDate(new Date(),ss.getSpreadsheetTimeZone()||Session.getScriptTimeZone(),'dd.MM.yyyy');
   const out=q34KpiProject_(first,req.kind,plan,grid,today);
   if(!out)return {error:'source_unavailable'};
   const second=q34FreshContext_(ss,req.token);
   if(second.error)return {error:second.error};
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   if(second.user.roleTitle!=='ТМ'||second.user.manager!==true)return {error:'scope_changed'};
   const b=q34UserScope_(second.index,second.access,second.user,null);
   if(!b||q34ScopeFingerprint_(first,{...a,section:req.kind,until:null,revision:null})!==q34ScopeFingerprint_(second,{...b,section:req.kind,until:null,revision:null}))return {error:'scope_changed'};
   return out;
 }catch(e){return {error:'source_unavailable'};}
}
// v58d: team data uses current-month hours and a strict whole-person territory check.
function q34TeamRoster_(ctx,hours){
 if(ctx?.user?.roleTitle!=='ТМ'||ctx.user.manager!==true||ctx.period!=='2026-12'||!Array.isArray(hours)||!Array.isArray(hours[0]))return null;
 const scope=q34UserScope_(ctx.index,ctx.access,ctx.user,null);
 if(!scope||hours[0].slice(0,5).map(kpiHeaderKey_).join('|')!=='магазин|сотрудник|факт|магазин ут|итого')return null;
 const byKey=new Map(scope.shops.map(s=>[s.key,s])),rows=hours.slice(1),out=[];
 for(const u of ctx.access){
   if(u.manager!==false||!['СП','ПТТ'].includes(u.roleTitle)||!u.key||norm_(u.name)!==u.key||ctx.access.filter(x=>x.key===u.key).length!==1)continue;
   const own=rows.filter(r=>Array.isArray(r)&&norm_(r[1])===u.key),work=pttHoursSummary_(hours[0],own,u.key);
   if(!work||!byKey.has(work.salonKey))continue;
   if(own.some(r=>r[2]>0&&!byKey.has(norm_(r[3]))))continue;
   const salon=byKey.get(work.salonKey);
   out.push({key:u.key,name:u.name,role:u.roleTitle,salon:salon.name,code:salon.code,hours:work.hours,mainHours:work.salonHours,salonCount:work.salonCount});
 }
 return out.sort((a,b)=>a.key.localeCompare(b.key));
}
function q34TeamSales_(ctx,roster,grid,today,tz,rates,excl,scorer){
 if(!Array.isArray(grid)||!Array.isArray(grid[0])||grid[0].slice(0,11).map(kpiHeaderKey_).join('|')!==['Группа','Номенклатура','Характеристика','ТМ','Торговая точка','Продавец','Номер чека','Дата время чека','Тип оплаты','Количество','Сумма'].map(kpiHeaderKey_).join('|')||kpiReportDate_([[today]])!==today||!Array.isArray(roster))return null;
 const scope=q34UserScope_(ctx.index,ctx.access,ctx.user,null);if(!scope)return null;
 const allowed=new Set(scope.shops.map(s=>s.key)),eligible=new Set(roster.map(r=>r.key)),items=new Map(),bad=new Set();
 const dateKey=d=>{const [a,b,c]=d.split('.').map(Number);return c*10000+b*100+a;};
 for(const r of grid.slice(1)){
   const key=norm_(r[5]);if(!eligible.has(key))continue;
   const d=dstr_(r[7],tz);
   if(!d||kpiReportDate_([[d]])!==d){bad.add(key);continue;}
   if(!d.endsWith('.12.2026'))continue;
   const sal=norm_(r[4]),owner=norm_(r[3]),owners=ctx.access.filter(u=>u.manager===true&&u.roleTitle==='ТМ'&&(u.key===owner||(!owner.includes(' ')&&u.key.split(' ')[0]===owner)));
   if(dateKey(d)>dateKey(today)||!allowed.has(sal)||owners.length!==1||owners[0].key!==ctx.user.key||!String(r[1]??'').trim()||!Number.isFinite(r[9])||!Number.isFinite(r[10])){bad.add(key);continue;}
   const list=items.get(key)||[];
   list.push({g:String(r[0]??'').trim(),n:String(r[1]).trim(),tm:String(r[3]).trim(),s:String(r[4]).trim(),e:String(r[5]).trim(),d,q:r[9],k:r[10],p:String(r[8]??'').trim(),c:String(r[6]??'').trim()});items.set(key,list);
 }
 return roster.map(u=>{
   const list=items.get(u.key)||[];
   let estimate=null;
   // rowBonus_ currently includes legacy TM-specific flags. Do not extrapolate those
   // rates to other territories; estimates are never an official payroll amount.
   if(!bad.has(u.key)&&list.length&&rates?.fil?.[u.key]===1&&list.every(r=>r.tm===RAW_.TM&&['Стандарт','Дота1','Дота2'].includes(rates.grade?.[norm_(r.s)]))){
     let sum=0,ok=true;
     for(const r of list){
       try{const flags=saleFlags_(r,excl||{}),v=(scorer||rowBonus_)(r,flags,rates);if(!Number.isFinite(v)){ok=false;break;}sum+=v;if(!Number.isFinite(sum)){ok=false;break;}}catch(e){ok=false;break;}
     }
     if(ok)estimate=sum;
   }
   return {name:u.name,role:u.role,salon:u.salon,code:u.code,hours:u.hours,mainHours:u.mainHours,salonCount:u.salonCount,salesBonusEstimate:estimate,sourceStatus:estimate===null?'unconfirmed':'provisional',payrollConfirmed:false};
 });
}
function q34TeamHoursRead_(book){
 const sh=sheetByName_(book,'Рабочее время сотрудников');
 return sh&&sh.getLastRow()>=2?sh.getRange(1,1,sh.getLastRow(),5).getValues():[];
}
function q34TeamRoute_(req){
 try{
   if(req?.action!=='q34_team_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
   const props=PropertiesService.getScriptProperties();
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   const ss=ss_(),first=q34FreshContext_(ss,req.token);
   if(first.error)return {error:first.error};
   if(first.user.roleTitle!=='ТМ'||first.user.manager!==true)return {error:'forbidden'};
   const a=q34UserScope_(first.index,first.access,first.user,null);
   const book=SpreadsheetApp.openById(first.bookId),roster=q34TeamRoster_(first,q34TeamHoursRead_(book));
   if(!a||!roster)return {error:'source_unavailable'};
   const sh=sheetByName_(ss,RAW_.SHEET),tz=ss.getSpreadsheetTimeZone()||'Europe/Moscow';
   const today=Utilities.formatDate(new Date(),tz,'dd.MM.yyyy');
   let rates=null,excl={};
   try{
     rates=ratesBook_(ss);
     const es=sheetByName_(ss,RAW_.EXCL);
     if(!es)rates=null;
     else es.getRange(1,1,es.getLastRow(),2).getValues().slice(1).forEach(r=>{const k=lcase_(String(r[0]??'').trim());if(k&&!Object.prototype.hasOwnProperty.call(excl,k))excl[k]=r[1]===''||r[1]===null?'':Number(r[1]);});
   }catch(e){rates=null;}
   const rows=sh&&sh.getLastRow()>=1?q34TeamSales_(first,roster,sh.getRange(1,1,sh.getLastRow(),11).getValues(),today,tz,rates,excl):null;
   if(!rows)return {error:'source_unavailable'};
   const second=q34FreshContext_(ss,req.token);
   if(second.error)return {error:second.error};
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   if(second.user.roleTitle!=='ТМ'||second.user.manager!==true)return {error:'scope_changed'};
   const b=q34UserScope_(second.index,second.access,second.user,null);
   if(!b||q34ScopeFingerprint_(first,{...a,section:'team',until:null,revision:null})!==q34ScopeFingerprint_(second,{...b,section:'team',until:null,revision:null}))return {error:'scope_changed'};
   const again=q34TeamRoster_(second,q34TeamHoursRead_(SpreadsheetApp.openById(second.bookId)));
   if(!again||JSON.stringify(again)!==JSON.stringify(roster))return {error:'scope_changed'};
   return {ok:true,format:'q34-team-v1',period:first.period,rows,payrollConfirmed:false};
 }catch(e){return {error:'source_unavailable'};}
}
// v58e-b: minimal identity/territory and provisional local turnover, not a legacy data DTO.
function q34DataProject_(ctx){
 if(ctx?.period!=='2026-12'||!ctx.user||!Array.isArray(ctx.access))return null;
 const u=ctx.user,a=q34UserScope_(ctx.index,ctx.access,u,ctx.work);
 if(!a||typeof u.name!=='string'||norm_(u.name)!==u.key)return null;
 const tm=u.roleTitle==='ТМ'&&u.manager===true;
 if(!tm&&!(u.roleTitle==='СП'&&u.manager===false))return null;
 return {ok:true,format:'q34-data-v1',period:ctx.period,profile:{name:u.name,role:u.roleTitle,manager:u.manager},
   shops:tm?a.shops.filter(x=>x.code!==null&&typeof x.code==='string'&&x.code.trim()).map(x=>({name:x.name,code:x.code,brand:x.brand})):[],
   incomplete:true,payrollConfirmed:false};
}
// v58e-b2: exactly the seven production LEAD_T/RT_TABS categories.
function q34RatingNominations_(observed,simReady){
 const spec=[
  ['all','Общий','👑','Звезда команды','rub'],
  ['smart','Телефоны','📱','Король смартфонов','rub'],
  ['acc','Аксессуары','🎧','Волшебник комплекта','rub'],
  ['screen','Защита экрана','🖥️','Повелитель экранов','count'],
  ['serv','Услуги','🛠️','Золотые руки','rub'],
  ['ins','Страховки','🛡️','Рыцарь защиты','rub'],
  ['sim','Сим','📡','Человек-антенна','count']
 ];
 return spec.map(([id,tab,icon,title,unit])=>{
   const available=observed.length>0&&(id!=='sim'||simReady);
   const ranked=available?observed.filter(u=>Number.isFinite(u[id])&&(id==='all'||u[id]>0)).map(u=>({name:u.name,score:u[id]})).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name)):[];
   let place=0;
   const rows=ranked.map((r,i)=>{if(!i||r.score!==ranked[i-1].score)place=i+1;return {place,name:r.name,score:r.score};});
   const tied=rows.length>1&&rows[0].score===rows[1].score;
   // No actual title is assigned from an incomplete territorial snapshot.
   const candidate=rows.length&&rows[0].score>0&&!tied?rows[0].name:null;
   return {id,tab,icon,title,unit,sourceStatus:available?'partial_observed':'unavailable',rows,leaderCandidate:candidate,leaderConfirmed:false,tieUnresolved:tied};
 });
}
// v59h2a4d8c: private, pure compatibility projection on the SAME observed
// population. Evidence must be produced by a verified full legacy DL snapshot,
// not from the seller roster denominator or the visible top-24. Not a route,
// not a title award, not connected to the public v1 contract.
function q34SellerLegacyCompatibility_(observed,evidence){
 const dirs=['smart','acc','serv','ins','sim'],facts=[...dirs,'screen'];
 const owns=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 if(!Array.isArray(observed)||!Array.isArray(evidence)||!observed.length||observed.length>60000||evidence.length!==observed.length)return null;
 const inputs=new Map(),seen=new Set();
 for(const x of observed){
  if(!x||typeof x.name!=='string'||!x.name.trim()||x.name!==x.name.trim()||!norm_(x.name)||inputs.has(x.name)||seen.has(norm_(x.name))||!facts.every(k=>owns(x,k)&&Number.isFinite(x[k]))||!Number.isFinite(x.all)||x.all!==x.smart+x.acc+x.serv+x.ins)return null;
  inputs.set(x.name,x);seen.add(norm_(x.name));
 }
 const rows=[],used=new Set();
 for(const e of evidence){
  if(!e||!inputs.has(e.name)||used.has(e.name)||!e.fact||!e.plan||!owns(e,'place')||!(e.place===null||Number.isFinite(e.place)&&e.place>=1&&e.place<=60000&&Number.isInteger(e.place*2)))return null;
  const x=inputs.get(e.name),metrics={};
  if(!facts.every(k=>owns(e.fact,k)&&Number.isFinite(e.fact[k])&&e.fact[k]===x[k]))return null;
  for(const k of dirs){
   if(!owns(e.plan,k)||!(e.plan[k]===null||Number.isFinite(e.plan[k])&&e.plan[k]>=0))return null;
   const fact=Math.round(e.fact[k]),pct=e.plan[k]>0?e.fact[k]/e.plan[k]*100:0;
   if(!Number.isFinite(fact)||!Number.isFinite(pct))return null;
   metrics[k]={fact,pct};
  }
  const total=['smart','acc','serv','ins'].reduce((sum,k)=>sum+metrics[k].fact,0);
  if(!Number.isFinite(total))return null;
  rows.push({name:e.name,place:e.place,metrics,total,screen:e.fact.screen});used.add(e.name);
 }
 // dlModel_ returns rows ordered by DL place (null last), then full name.
 // The stable sorts in sellerData_/ratingsFor_ inherit this exact order.
 rows.sort((a,b)=>(a.place===null?1e9:a.place)-(b.place===null?1e9:b.place)||(a.name<b.name?-1:1));
 const nominations=['all','smart','acc','screen','serv','ins','sim'].map(id=>{
  const list=rows.slice().filter(r=>id==='all'||(id==='screen'?r.screen:r.metrics[id].fact)>0);
  if(id==='all')list.sort((a,b)=>a.total!==b.total?b.total-a.total:(a.place||9999)-(b.place||9999));
  else if(id==='screen')list.sort((a,b)=>b.screen-a.screen);
  else list.sort((a,b)=>b.metrics[id].fact-a.metrics[id].fact||b.metrics[id].pct-a.metrics[id].pct);
  return {id,leaderConfirmed:false,rows:list.map((r,i)=>({name:r.name,place:i+1,score:Math.round(id==='all'?r.total:id==='screen'?r.screen:r.metrics[id].fact)}))};
 });
 return {basis:'legacy-common-observed-v1',provisional:true,payrollConfirmed:false,nominations};
}
// v59h2a4d8d: offline full-population DL evidence. The private caller must
// establish completeness, exact identities, legacy display-value semantics and
// source revisions before constructing this snapshot. No client or route uses it.
function q34SellerLegacyEvidence_(snapshot){
 const dirs=['smart','acc','serv','ins','sim'],roles=['СП','ПТТ','НОВИЧОК','РТТ','УТТ'];
 const owns=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),nonneg=v=>Number.isFinite(v)&&v>=0;
 const identity=v=>typeof v==='string'&&v.trim()===v&&!!norm_(v)&&!norm_(v).startsWith('#');
 if(!snapshot||snapshot.period!=='2026-12'||!['roster','allocations','salons','metrics'].every(k=>Array.isArray(snapshot[k])&&snapshot[k].length>0&&snapshot[k].length<=60000))return null;
 const people=new Map(),salons=new Map(),den=new Map(),facts=new Map();
 for(const r of snapshot.roster){
  if(!r||!identity(r.name)||!roles.includes(r.role)||people.has(norm_(r.name)))return null;
  people.set(norm_(r.name),{name:r.name,role:r.role,weights:new Map()});
 }
 for(const s of snapshot.salons){
  if(!s||!identity(s.name)||salons.has(norm_(s.name))||!s.plan||!dirs.every(k=>owns(s.plan,k)&&(s.plan[k]===null||nonneg(s.plan[k]))))return null;
  salons.set(norm_(s.name),s);
 }
 for(const a of snapshot.allocations){
  if(!a||!identity(a.name)||!identity(a.salon)||!Number.isFinite(a.weight)||a.weight<=0)return null;
  const k=norm_(a.name),s=norm_(a.salon),p=people.get(k);
  if(!p||p.name!==a.name||!salons.has(s)||salons.get(s).name!==a.salon)return null;
  p.weights.set(s,(p.weights.get(s)||0)+a.weight);
  den.set(s,(den.get(s)||0)+a.weight);
  if(!Number.isFinite(den.get(s)))return null;
 }
 if([...people.values()].some(p=>!p.weights.size)||den.size!==salons.size)return null;
 for(const m of snapshot.metrics){
  if(!m||!identity(m.name)||!people.has(norm_(m.name))||people.get(norm_(m.name)).name!==m.name||facts.has(norm_(m.name))||
   !(m.fact===null?m.factState==='unobserved_no_work'&&m.shiftWorked===0:m.fact&&m.factState===undefined&&[...dirs,'screen'].every(k=>owns(m.fact,k)&&Number.isFinite(m.fact[k])))||
   !nonneg(m.shiftPlan)||!nonneg(m.shiftWorked)||!Number.isFinite(m.attachment)||!Number.isSafeInteger(m.creditCount)||m.creditCount<0)return null;
  facts.set(norm_(m.name),m);
 }
 if(facts.size!==people.size)return null;
 const rows=[];
 for(const [k,p] of people){
  const m=facts.get(k),plan={},forecast={};
  for(const d of dirs){
   let total=0,any=false;
   for(const [s,w] of p.weights){
    const v=salons.get(s).plan[d];if(v>0){total+=v*w/den.get(s);any=true;}
   }
   if(!Number.isFinite(total))return null;
   plan[d]=any?total:null;
   forecast[d]=plan[d]>0&&m.shiftWorked>0&&m.shiftPlan>0?m.fact[d]/m.shiftWorked*m.shiftPlan/plan[d]:null;
   if(forecast[d]!==null&&!Number.isFinite(forecast[d]))return null;
  }
  rows.push({name:p.name,role:p.role,rated:['СП','ПТТ','НОВИЧОК'].includes(p.role),fact:m.fact===null?null:Object.fromEntries([...dirs,'screen'].map(d=>[d,m.fact[d]])),...(m.fact===null?{factState:'unobserved_no_work'}:{}),plan,forecast,attachment:m.attachment,creditCount:m.creditCount,score:null,place:null});
 }
 for(const d of dirs){
  const a=rows.map(r=>r.rated?r.forecast[d]:null);
  for(let i=0;i<rows.length;i++){const r=rows[i];(r.ranks||(r.ranks={}))[d]=a[i]===null?null:dlRankAvg_(a,i,true);}
 }
 for(const r of rows){
  if(!r.rated||dirs.some(d=>r.ranks[d]===null))continue;
  r.score=dirs.reduce((s,d)=>s+r.ranks[d],0)-r.attachment-r.creditCount;
  if(!Number.isFinite(r.score))return null;
 }
 const scores=rows.map(r=>r.score);
 rows.forEach((r,i)=>{r.place=r.score===null?null:dlRankAvg_(scores,i,false);});
 rows.sort((a,b)=>(a.place===null?1e9:a.place)-(b.place===null?1e9:b.place)||(a.name<b.name?-1:1));
 return {basis:'legacy-full-dl-evidence-v1',period:snapshot.period,provisional:true,payrollConfirmed:false,rows};
}
// d8e: private offline adapter for two independently read, bounded source bundles.
// The caller must establish full range coverage and trusted source identity; this
// does NOT confer access, prove freshness, or constitute a transactional snapshot.
function q34SellerLegacySourceModel_(b){
 const roles=['СП','ПТТ','НОВИЧОК','РТТ','УТТ'],dirs=['smart','acc','serv','ins','sim'];
 const blank=v=>v===''||v===null, empty=r=>r.every(blank);
 const shape=(g,w)=>Array.isArray(g)&&g.length<=60000&&g.every(r=>Array.isArray(r)&&r.length===w&&r.every(v=>v===null||typeof v==='string'||Number.isFinite(v)));
 const same=(a,x)=>JSON.stringify(a)===JSON.stringify(x);
 const id=v=>typeof v==='string'&&v.trim()&&!v.trim().startsWith('#')&&norm_(v);
 const display=(v,percent=false)=>{
  if(typeof v!=='string')return null;
  const s=v.trim().replace(/\s/g,'');
  if(!/^[+-]?\d+(?:[,.]\d+)?%?$/.test(s)||(!percent&&s.endsWith('%')))return null;
  const n=num_(s);return Number.isFinite(n)?(s.endsWith('%')?n/100:n):null;
 };
 const date=(v,encoding)=>{
  if(encoding==='sheet-serial-v1'){
   if(!Number.isFinite(v)||v<1||v>100000)return null;
   const d=new Date(Date.UTC(1899,11,30)+Math.floor(v)*86400000);
   return [pad2_(d.getUTCDate()),pad2_(d.getUTCMonth()+1),d.getUTCFullYear()].join('.');
  }
  if(encoding!=='legacy-display-date-v1'||typeof v!=='string'||!/^\d{1,2}\.\d{2}\.\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?$/.test(v.trim()))return null;
  const d=dstr_(v,'Europe/Moscow');return kpiReportDate_([[d]])===d?d:null;
 };
 const stamp=d=>{const [a,m,y]=d.split('.').map(Number);return y*10000+m*100+a;};
 if(!b||b.schema!=='legacy-dl-source-v1'||b.period!=='2026-12'||b.tz!=='Europe/Moscow'||kpiReportDate_([[b.asOf]])!==b.asOf||!b.asOf.endsWith('.12.2026')||
  !['sheet-serial-v1','legacy-display-date-v1'].includes(b.salesDateEncoding)||!(b.unmatchedSalesPolicy===undefined||b.unmatchedSalesPolicy==='quarantine-no-legacy-match-v1')||!Array.isArray(b.scopeSalons)||!b.scopeSalons.length||
  !shape(b.access,2)||!shape(b.allocations,9)||!shape(b.shifts,3)||!shape(b.plans,14)||!shape(b.attachment,2)||!shape(b.sales,11)||!shape(b.sim,2)||!shape(b.localCredits,4)||!shape(b.credits,4))return null;
 const planHead=['Регион','ТМ','Бренд','Зона','Салон','SIM-карты итого за вычетом некорр ПД','SIM-карты 1 декада','SIM-карты 2 декада','Телефоны','Аксесс','Защита экрана шт','Носим электроника руб','Услуги','Страховки'];
 const salesHead=['Группа','Номенклатура','Характеристика','ТМ','Торговая точка','Продавец','Номер чека','Дата время чека','Тип оплаты','Количество','Сумма'];
 const creditHead=['Наименование ТТ','Дата оформления','ФИО сотрудника полностью','суммаКДиз1с'];
 if(!same(b.access[0],['Доступ','Сотрудник'])||!same(b.plans[0],planHead)||!same(b.attachment[0],['Сотрудник','Аттачмент'])||!same(b.sales[0],salesHead)||!same(b.credits[0],creditHead)||
  !same(b.allocations[0],['','Сотрудник','Салон','Часы план','Смены план','Часы факт','Смены факт','Учитывается','Итог план по часам'])||!same(b.shifts[0],['Сотрудник','смен','Смены факт']))return null;
 if(b.creditSource==='local-v1'){if(!same(b.localCredits,b.credits))return null;}
 else if(b.creditSource==='linked-december-v1'){if(b.localCredits.length!==0)return null;}
 else return null;
 const exclusions=q34RatingExclusionsSchema_(b.sim,b.simSchema);if(!exclusions)return null;
 const scope=new Map(),people=new Map(),allocations=[],plans=new Map(),shifts=new Map(),att=new Map(),creditCounts=new Map(),sales=new Map();
 for(const n of b.scopeSalons){const k=id(n);if(!k||scope.has(k))return null;scope.set(k,n.trim());}
 for(const r of b.access.slice(1)){
  const role=String(r[0]??'').trim().toUpperCase();if(!roles.includes(role))continue;
  const k=id(r[1]);if(!k||people.has(k))return null;
  people.set(k,{name:r[1].trim(),role});
 }
 if(!people.size)return null;
 const allocated=new Set();
 for(const r of b.allocations.slice(1)){
  if(empty(r))continue;
  const role=String(r[0]??'').trim().toUpperCase();if(!roles.includes(role)){if(people.has(norm_(r[1])))return null;continue;}
  const k=id(r[1]),s=id(r[2]),use=display(r[7]),weight=display(r[8]);
  if(!k||!people.has(k)||people.get(k).role!==role||!s||!scope.has(s)||![0,1].includes(use))return null;
  if(use===0)continue;
  if(weight===null||weight<0)return null;if(weight===0)continue;
  allocations.push({name:people.get(k).name,salon:scope.get(s),weight});allocated.add(k);
 }
 if(allocated.size!==people.size)return null;
 for(const r of b.plans.slice(1)){
  if(empty(r))continue;const s=id(r[4]),local=norm_(r[1])===norm_(RAW_.TM);
  if(!s||!scope.has(s)){if(local&&[5,8,9,12,13].some(i=>display(r[i],true)>0))return null;continue;}
  if(!local||plans.has(s))return null;
  const p={smart:display(r[8],true),acc:display(r[9],true),serv:display(r[12],true),ins:display(r[13],true),sim:display(r[5],true)};
  // A nonpositive plan could invoke the old "Цели" fallback; it is not evidence.
  if(!dirs.every(k=>p[k]>0&&Number.isFinite(p[k])))return null;
  plans.set(s,{name:scope.get(s),plan:p});
 }
 if(plans.size!==scope.size)return null;
 for(const r of b.shifts.slice(1)){
  const k=norm_(r[0]);if(!people.has(k))continue;
  const p=display(r[1]),w=display(r[2]);if(p===null||w===null||p<0||w<0)return null;
  const sum=shifts.get(k)||{shiftPlan:0,shiftWorked:0};sum.shiftPlan+=p;sum.shiftWorked+=w;
  if(!Number.isFinite(sum.shiftPlan)||!Number.isFinite(sum.shiftWorked))return null;shifts.set(k,sum);
 }
 for(const r of b.attachment.slice(1)){
  const k=norm_(r[0]);if(!people.has(k))continue;
  const n=display(r[1]);if(n===null||att.has(k))return null;att.set(k,n);
 }
 if(shifts.size!==people.size||att.size!==people.size)return null;
 for(const r of b.credits.slice(1)){
  if(empty(r))continue;
  const d=date(r[1],'legacy-display-date-v1'),k=id(r[2]);
  if(!k||!d||!d.endsWith('.12.2026')||stamp(d)>stamp(b.asOf)||!Number.isFinite(r[3]))return null;
  if(people.has(k)){if(!scope.has(norm_(r[0])))return null;creditCounts.set(k,(creditCounts.get(k)||0)+1);}
 }
 const quarantined=new Set();let quarantineRows=0;
 const looseKeys=new Set([...people.keys()].map(looseName_));
 for(const r of b.sales.slice(1)){
  if(empty(r))continue;
  const d=date(r[7],b.salesDateEncoding);if(!d||stamp(d)>stamp(b.asOf))return null;
  if(!d.endsWith('.12.2026'))continue;
  const k=id(r[5]),s=id(r[4]),n=id(r[1]);
  if(!k||!s||!scope.has(s)||!n||String(r[3]??'').trim()!==RAW_.TM||!Number.isFinite(r[9])||!Number.isFinite(r[10]))return null;
  if(!people.has(k)){
   if(b.unmatchedSalesPolicy!=='quarantine-no-legacy-match-v1'||looseKeys.has(looseName_(k)))return null;
   quarantined.add(k);quarantineRows++;continue;
  }
  const sale={g:String(r[0]??'').trim(),n:r[1].trim(),tm:RAW_.TM},f=saleFlags_(sale,{}),v=sales.get(k)||{smart:0,acc:0,serv:0,ins:0,sim:0,screen:0};
  if(isPhoneRow_(sale)&&f.tm)v.smart+=r[10];
  if(sale.g==='Аксессуары'&&f.tm)v.acc+=r[10];
  if(sale.g==='Услуги'&&f.serv)v.serv+=r[10];
  if(sale.g==='Страхование и защита')v.ins+=r[10];
  if(f.screen)v.screen+=r[9];
  const flag=Object.prototype.hasOwnProperty.call(exclusions,lcase_(sale.n))?exclusions[lcase_(sale.n)]:0;
  if(sale.g==='Сим-карты'&&(flag===0||flag===''))v.sim+=r[9];
  if(!Object.values(v).every(Number.isFinite))return null;sales.set(k,v);
 }
 // No rows is not observed zero. A verified zero-work row has null forecast/place,
 // but remains in the full plan denominator. Other missing observations block.
 if([...people.keys()].some(k=>!sales.has(k)&&shifts.get(k).shiftWorked!==0))return null;
 const metrics=[...people].map(([k,p])=>({name:p.name,fact:sales.has(k)?sales.get(k):null,...(!sales.has(k)?{factState:'unobserved_no_work'}:{}),...shifts.get(k),attachment:att.get(k),creditCount:creditCounts.get(k)||0}));
 const evidence=q34SellerLegacyEvidence_({period:b.period,roster:[...people.values()],allocations,salons:[...plans.values()],metrics});
 if(!evidence)return null;
 return b.unmatchedSalesPolicy==='quarantine-no-legacy-match-v1'?{...evidence,shadowOnly:true,identityCoverage:{quarantinedRows:quarantineRows,quarantinedNames:quarantined.size,unobservedNoWork:metrics.filter(m=>m.fact===null).length}}:evidence;
}
function q34SellerLegacySourcePair_(first,second){
 // Validate both before comparing, avoiding JSON's NaN/null or undefined/omitted coercions.
 const a=q34SellerLegacySourceModel_(first),b=q34SellerLegacySourceModel_(second);
 if(!a||!b||JSON.stringify(first)!==JSON.stringify(second)||JSON.stringify(a)!==JSON.stringify(b))return null;
 return a;
}
// d8g: private aggregate-only cross-check. Never authorize or serve a rating.
// Both inputs must already be produced by trusted, independently checked readers.
function q34SellerLegacyScopedAudit_(rank,evidence,roster){
 if(!rank||rank.ok!==true||rank.format!=='q34-rating-v1'||rank.period!=='2026-12'||rank.sourceStatus!=='partial_observed'||rank.provisional!==true||rank.payrollConfirmed!==false||
  !evidence||evidence.basis!=='legacy-full-dl-evidence-v1'||evidence.period!==rank.period||evidence.provisional!==true||evidence.payrollConfirmed!==false||
  !Array.isArray(evidence.rows)||!Array.isArray(roster)||!Array.isArray(rank.rows)||!Array.isArray(rank.nominations)||rank.nominations.length!==7)return null;
 const byName=new Map(),keys=new Set();
 for(const r of evidence.rows){if(!r||typeof r.name!=='string'||!norm_(r.name)||keys.has(norm_(r.name)))return null;byName.set(r.name,r);keys.add(norm_(r.name));}
 const peers=[],seen=new Set();
 for(const u of roster){
  if(!u||!['СП','ПТТ'].includes(u.role)||typeof u.name!=='string'||norm_(u.name)!==u.key||seen.has(u.key))return null;
  const r=byName.get(u.name);if(!r||r.role!==u.role)return null;seen.add(u.key);
  if(r.fact===null){if(r.factState!=='unobserved_no_work'||r.place!==null)return null;continue;}
  peers.push(r);
 }
 if(!peers.length||peers.length!==rank.rows.length)return null;
 const observed=peers.map(r=>({...r.fact,name:r.name,all:r.fact.smart+r.fact.acc+r.fact.serv+r.fact.ins}));
 const legacy=q34SellerLegacyCompatibility_(observed,peers);if(!legacy)return null;
 const expected=q34RatingNominations_(observed,true);
 // Exact existing candidate nomination contract (including availability, ordering,
 // and leader status). In particular, do not accept SIM unavailable as zero.
 if(JSON.stringify(expected)!==JSON.stringify(rank.nominations))return null;
 const all=expected[0].rows.map(r=>({place:r.place,name:r.name,turnover:r.score}));
 if(JSON.stringify(all)!==JSON.stringify(rank.rows))return null;
 const categories=legacy.nominations.map((n,i)=>{
  const raw=expected[i].rows,by=new Map(raw.map(r=>[r.name,r])),legacyNames=new Set(n.rows.map(r=>r.name));
  return {id:n.id,rawCount:raw.length,legacyCount:n.rows.length,placeChanges:n.rows.filter(r=>by.has(r.name)&&by.get(r.name).place!==r.place).length,scoreChanges:n.rows.filter(r=>by.has(r.name)&&by.get(r.name).score!==r.score).length,legacyOnly:n.rows.filter(r=>!by.has(r.name)).length,rawOnly:raw.filter(r=>!legacyNames.has(r.name)).length};
 });
 return {basis:'legacy-scoped-audit-v1',provisional:true,servingReady:false,payrollConfirmed:false,shadowOnly:evidence.shadowOnly===true,observedCount:peers.length,categories};
}
// d8h: offline versioned compatibility candidate. Trusted private callers must
// establish full source provenance and authorized roster before calling.
// No route, serving flag, photo request or shadow-data projection is permitted.
function q34SellerLegacyAuditProjection_(ctx,rank,roster,first,second,ownerScope){
 const u=ctx?.scope?.user,o=ctx?.scope?.owner;
 if(!u||!o||u.manager!==false||u.reset===true||!['СП','ПТТ'].includes(u.roleTitle)||
  ctx.user?.key!==u.key||ctx.user?.name!==u.name||ctx.user?.roleTitle!==u.roleTitle||ctx.user?.manager!==false||
  !Array.isArray(ctx.access)||ctx.access.filter(x=>x.key===o.key&&x.name===o.name&&x.manager===true&&x.roleTitle==='ТМ').length!==1||
  !Array.isArray(roster)||roster.filter(r=>r?.key===u.key&&r.name===u.name&&r.role===u.roleTitle).length!==1||
  roster.some(r=>!r||ctx.access.filter(x=>x.key===r.key&&x.name===r.name&&x.roleTitle===r.role&&x.manager===false).length!==1)||
  !Array.isArray(ctx.scope.shops)||!ctx.scope.shops.length||ownerScope?.owner!==o.key||!Array.isArray(ownerScope.shops)||
  !Array.isArray(first?.scopeSalons)||rank?.asOf!==first.asOf||
  ctx.period!==first.period||first.unmatchedSalesPolicy!==undefined||second?.unmatchedSalesPolicy!==undefined)return null;
 // ownerScope is the separately verified q34SellerRatingOwner_().scope,
 // not the seller's smaller personal work-shop scope.
 const shops=ownerScope.shops;
 if(shops.some(s=>!s||s.owner!==o.key||typeof s.code!=='string'||!s.code.trim())||
  new Set(shops.map(s=>s.code)).size!==shops.length||
  ctx.scope.shops.some(s=>!s||!shops.some(t=>t.code===s.code&&t.name===s.name&&t.owner===s.owner)))return null;
 const salons=shops.map(s=>norm_(s.name)),source=first.scopeSalons.map(norm_);
 if(!salons.length||salons.some(s=>!s)||new Set(salons).size!==salons.length||
  JSON.stringify(salons.slice().sort())!==JSON.stringify(source.slice().sort()))return null;
 const evidence=q34SellerLegacySourcePair_(first,second);
 if(!evidence||evidence.shadowOnly===true||!q34SellerLegacyScopedAudit_(rank,evidence,roster))return null;
 const byName=new Map(evidence.rows.map(r=>[r.name,r]));
 const peers=roster.map(r=>byName.get(r.name)).filter(r=>r.fact!==null);
 const observed=peers.map(r=>({...r.fact,name:r.name,all:r.fact.smart+r.fact.acc+r.fact.serv+r.fact.ins}));
 const compatible=q34SellerLegacyCompatibility_(observed,peers);if(!compatible||compatible.nominations.some(n=>n.rows.some(r=>!Number.isSafeInteger(r.score))))return null;
 // Reuse existing short-name collision and visible top-24 + own projection.
 // The ordinal legacy positions are NOT v1 competition positions.
 const privateRank={...rank,nominations:compatible.nominations.map((n,i)=>({...rank.nominations[i],rows:n.rows,tieUnresolved:n.rows.length>1&&n.rows[0].score===n.rows[1].score}))};
 const out=q34SellerRatingProject_(ctx,privateRank,roster);if(!out)return null;
 return {...out,format:'q34-seller-rating-legacy-audit-v1',basis:'legacy-common-observed-v1',auditOnly:true,servingReady:false,productionReady:false,
  nominations:out.nominations.map(({tieUnresolved,...n})=>({...n,equalDisplayedLeaders:tieUnresolved}))};
}
// Existing A:B SIM exclusions, first row is a header. Do not equate missing or
// conflicting exclusions with an empty list; fail closed for the SIM nomination.
function q34RatingExclusions_(grid){
 if(!Array.isArray(grid)||!Array.isArray(grid[0])||grid[0].length!==2||grid[0].some(v=>typeof v!=='string'||!v.trim()||v.trim().startsWith('#'))||norm_(grid[0][0])===norm_(grid[0][1]))return null;
 const out=Object.create(null);
 for(const r of grid.slice(1)){
   if(!Array.isArray(r)||r.length!==2)return null;
   const name=typeof r[0]==='string'?lcase_(r[0].trim()):'';
   const raw=r[1],value=raw===''||raw===null?'':raw===0||raw==='0'?0:raw===1||raw==='1'?1:null;
   if(!name){if((r[0]===''||r[0]===null)&&value==='')continue;return null;}
   if(name.startsWith('#')||value===null)return null;
   if(Object.prototype.hasOwnProperty.call(out,name)&&out[name]!==value)return null;
   out[name]=value;
 }
 return out;
}
function q34RatingExclusionsRead_(ss){
 try{
   const sh=sheetByName_(ss,RAW_.EXCL);
   if(!sh||sh.getLastRow()<1||sh.getLastColumn()<2)return null;
   return q34RatingExclusions_(sh.getRange(1,1,sh.getLastRow(),2).getValues());
 }catch(e){return null;}
}
function q34RatingExclusionsSchema_(grid,schema){
 if(schema==='named-columns-v1')return q34RatingExclusions_(grid);
 if(schema!=='legacy-exclusion-a1-v1'||!Array.isArray(grid)||grid.length<1||grid.length>60000||!Array.isArray(grid[0])||grid[0].length!==2||grid[0][0]!=='Исключение'||grid[0][1]!=='')return null;
 return q34RatingExclusions_([['Номенклатура','Исключение'],...grid.slice(1)]);
}
function q34RatingProject_(ctx,hours,grid,today,tz,excl){
 const scope=q34UserScope_(ctx?.index,ctx?.access,ctx?.user,null);
 if(!scope||ctx.user.roleTitle!=='ТМ'||ctx.user.manager!==true||ctx.period!=='2026-12')return null;
 const base={ok:true,format:'q34-rating-v1',period:ctx.period,kind:'turnover',provisional:true,payrollConfirmed:false};
 // Only the local legacy turnover rule is verified; do not extend it to another TM.
 const local=ctx.access.filter(u=>u.manager===true&&u.roleTitle==='ТМ'&&u.key.split(' ')[0]===norm_(RAW_.TM));
 if(local.length!==1||local[0].key!==ctx.user.key)return {...base,sourceStatus:'unavailable',rows:[],nominations:q34RatingNominations_([],false)};
 const roster=q34TeamRoster_(ctx,hours);
 if(!roster||!Array.isArray(grid)||!Array.isArray(grid[0])||grid[0].slice(0,11).map(kpiHeaderKey_).join('|')!==['Группа','Номенклатура','Характеристика','ТМ','Торговая точка','Продавец','Номер чека','Дата время чека','Тип оплаты','Количество','Сумма'].map(kpiHeaderKey_).join('|')||kpiReportDate_([[today]])!==today||!today.endsWith('.12.2026'))return null;
 const allowed=new Set(scope.shops.filter(s=>typeof s.code==='string'&&s.code.trim()).map(s=>s.key));
 const eligible=new Map(roster.filter(u=>hours.slice(1).every(r=>norm_(r[1])!==u.key||r[2]===0||allowed.has(norm_(r[3])))).map(u=>[u.key,u]));
 const bad=new Set(),sums=new Map();
 const simReady=excl!==null&&typeof excl==='object'&&!Array.isArray(excl)&&Object.values(excl).every(x=>x===0||x===1||x==='');
 const stamp=d=>{const [a,b,c]=d.split('.').map(Number);return c*10000+b*100+a;};
 for(const r of grid.slice(1)){
   if(!Array.isArray(r))continue;
   const key=norm_(r[5]);if(!eligible.has(key))continue;
   const d=dstr_(r[7],tz);
   if(!d||kpiReportDate_([[d]])!==d){bad.add(key);continue;}
   if(!d.endsWith('.12.2026'))continue;
   if(stamp(d)>stamp(today)||!allowed.has(norm_(r[4]))||String(r[3]??'').trim()!==RAW_.TM||!String(r[1]??'').trim()||!Number.isFinite(r[9])||!Number.isFinite(r[10])){bad.add(key);continue;}
   const sale={g:String(r[0]??'').trim(),n:String(r[1]).trim(),tm:RAW_.TM};
   const f=saleFlags_(sale,{});
   const value=sums.get(key)||{smart:0,acc:0,screen:0,serv:0,ins:0,sim:0};
   if(isPhoneRow_(sale)&&f.tm)value.smart+=r[10];
   if(sale.g==='Аксессуары'&&f.tm)value.acc+=r[10];
   if(sale.g==='Услуги'&&f.serv)value.serv+=r[10];
   if(sale.g==='Страхование и защита')value.ins+=r[10];
   if(f.screen)value.screen+=r[9];
   if(simReady&&sale.g==='Сим-карты'){
     const n=lcase_(sale.n),flag=Object.prototype.hasOwnProperty.call(excl,n)?excl[n]:0;
     if(flag===0||flag==='')value.sim+=r[9];
   }
   if(!Object.values(value).every(Number.isFinite)||!Number.isFinite(value.smart+value.acc+value.serv+value.ins)){bad.add(key);continue;}
   sums.set(key,value);
 }
 const observed=[...eligible.values()].filter(u=>sums.has(u.key)&&!bad.has(u.key)).map(u=>{
   const v=sums.get(u.key);return {name:u.name,...v,all:v.smart+v.acc+v.serv+v.ins};
 });
 const rows=observed.map(u=>({name:u.name,turnover:u.all})).sort((a,b)=>b.turnover-a.turnover||a.name.localeCompare(b.name));
 // Preserve the v1 preliminary overall list until the original tie-break source is verified.
 let place=0;
 return {...base,sourceStatus:rows.length?'partial_observed':'unavailable',asOf:today,rows:rows.map((r,i)=>{if(!i||r.turnover!==rows[i-1].turnover)place=i+1;return {place,name:r.name,turnover:r.turnover};}),nominations:q34RatingNominations_(observed,simReady)};
}
function q34DataRoute_(req){
 try{
   if(!['q34_data_get','q34_rating_get'].includes(req?.action)||typeof req.token!=='string'||!req.token)return {error:'auth'};
   const props=PropertiesService.getScriptProperties();
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   const ss=ss_(),first=q34FreshContext_(ss,req.token);
   if(first.error)return {error:first.error};
   const profile=q34DataProject_(first);if(!profile)return {error:'forbidden'};
   const rating=req.action==='q34_rating_get';
   if(rating&&first.user.roleTitle!=='ТМ')return {error:'forbidden'};
   const a=q34UserScope_(first.index,first.access,first.user,first.work);
   let out=profile,hours=null,roster=null,exclusions=null;
   if(rating){
     hours=q34TeamHoursRead_(SpreadsheetApp.openById(first.bookId));roster=q34TeamRoster_(first,hours);
     const sh=sheetByName_(ss,RAW_.SHEET),tz=ss.getSpreadsheetTimeZone()||'Europe/Moscow';
     if(!roster||!sh||sh.getLastRow()<1)return {error:'source_unavailable'};
     const today=Utilities.formatDate(new Date(),tz,'dd.MM.yyyy');
     exclusions=q34RatingExclusionsRead_(ss);
     out=q34RatingProject_(first,hours,sh.getRange(1,1,sh.getLastRow(),11).getValues(),today,tz,exclusions);
     if(!out)return {error:'source_unavailable'};
   }
   const second=q34FreshContext_(ss,req.token);
   if(second.error)return {error:second.error};
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   const b=q34UserScope_(second.index,second.access,second.user,second.work);
   if(!a||!b||q34ScopeFingerprint_(first,{...a,section:req.action,until:null,revision:null})!==q34ScopeFingerprint_(second,{...b,section:req.action,until:null,revision:null})||JSON.stringify(q34DataProject_(second))!==JSON.stringify(profile))return {error:'scope_changed'};
   if(rating){
     const again=q34TeamHoursRead_(SpreadsheetApp.openById(second.bookId));
     // Compare full hour inputs, not merely the primary salon or total.
     if(JSON.stringify(again)!==JSON.stringify(hours)||JSON.stringify(q34TeamRoster_(second,again))!==JSON.stringify(roster)||JSON.stringify(q34RatingExclusionsRead_(ss))!==JSON.stringify(exclusions))return {error:'scope_changed'};
   }
   return out;
 }catch(e){return {error:'source_unavailable'};}
}

// v59h2a4a: dedicated seller-facing ranking, no TM login or privilege grant.
// Only a verified owner scope is passed to the existing internal calculation.
function q34SellerRatingOwner_(ctx,index,hours,mapping){
 const u=ctx?.scope?.user,o=ctx?.scope?.owner;
 if(ctx?.period!=='2026-12'||!u||!o||u.manager!==false||u.reset===true||!['СП','ПТТ'].includes(u.roleTitle)||!Array.isArray(ctx.access)||ctx.user?.key!==u.key||ctx.user?.roleTitle!==u.roleTitle||ctx.user?.manager!==false||!Array.isArray(ctx.ownHours))return null;
 const matches=ctx.access.filter(x=>x.key===o.key);
 if(matches.length!==1||matches[0].manager!==true||matches[0].roleTitle!=='ТМ'||norm_(matches[0].name)!==matches[0].key)return null;
 const fresh=q34PersonalScope_(u,ctx.access,index,mapping,hours);
 if(!fresh||q34PersonalFingerprint_({...ctx,scope:fresh,ownHours:hours.slice(1).filter(r=>Array.isArray(r)&&norm_(r[1])===u.key)})!==q34PersonalFingerprint_(ctx))return null;
 const owner={user:matches[0],access:ctx.access,index,period:ctx.period,bookId:ctx.bookId};
 const scope=q34UserScope_(index,ctx.access,owner.user,null);
 if(!scope||scope.owner!==o.key||scope.shops.some(s=>s.owner!==o.key||typeof s.code!=='string'||!s.code.trim())||new Set(scope.shops.map(s=>s.code)).size!==scope.shops.length)return null;
 const roster=q34TeamRoster_(owner,hours);
 if(!roster||!roster.some(x=>x.key===u.key&&x.name===u.name&&x.role===u.roleTitle))return null;
 return {owner,scope,roster};
}
function q34SellerRatingProject_(ctx,rank,roster){
 const u=ctx?.scope?.user;
 if(!u||u.manager!==false||!['СП','ПТТ'].includes(u.roleTitle)||rank?.ok!==true||rank.format!=='q34-rating-v1'||rank.period!==ctx.period||rank.sourceStatus!=='partial_observed'||!Array.isArray(rank.nominations)||rank.nominations.length!==7||!Array.isArray(roster))return null;
 const names=new Map(),shorts=new Set();
 for(const x of roster){
  if(typeof x.name!=='string'||!x.name.trim()||norm_(x.name)!==x.key||names.has(x.name))return null;
  const label=short_(x.name),k=norm_(label);if(!k||shorts.has(k))return null;
  shorts.add(k);names.set(x.name,{label,me:x.key===u.key});
 }
 if(![...names.values()].some(x=>x.me))return null;
 const nominations=[];
 for(const n of rank.nominations){
  if(!Array.isArray(n.rows)||n.rows.length>roster.length||new Set(n.rows.map(r=>r.name)).size!==n.rows.length||n.rows.some(r=>!names.has(r.name)))return null;
  const visible=n.rows.slice(0,24),own=n.rows.find(r=>names.get(r.name).me);
  if(own&&!visible.includes(own))visible.push(own);
  const rows=visible.map(r=>({name:names.get(r.name).label,me:names.get(r.name).me,score:r.score,place:r.place}));
  nominations.push({id:n.id,tab:n.tab,icon:n.icon,title:n.title,unit:n.unit,sourceStatus:n.sourceStatus,leaderConfirmed:false,tieUnresolved:n.tieUnresolved,totalObserved:n.rows.length,shown:rows.length,ownObserved:!!own,rows});
 }
 return {ok:true,format:'q34-seller-rating-v1',period:ctx.period,asOf:rank.asOf,profile:{name:u.name,role:u.roleTitle,manager:false},scope:'own_verified_territory',kind:'turnover',provisional:true,payrollConfirmed:false,sourceStatus:'partial_observed',nominations};
}
// Seller-only explicit SIM schema. Missing property preserves the old named-column
// parser; an unknown configured version must never fall back to another schema.
function q34SellerRatingSchemaConfig_(props){
 const raw=props.getProperty('Q34_SELLER_RATING_SIM_SCHEMA');
 return raw==null?null:raw;
}
function q34SellerRatingExclusionsSnapshot_(ss,config){
 const schema=config===null?'named-columns-v1':config;
 const snap={config,schema,ids:[],shape:null,grid:null,exclusions:null,state:'unavailable'};
 try{
  const sheets=ss.getSheets().filter(s=>norm_(s.getName())===norm_(RAW_.EXCL));
  snap.ids=sheets.map(s=>s.getSheetId());
  if(sheets.length!==1)return snap;
  const sh=sheets[0],n=sh.getLastRow(),cols=sh.getLastColumn();
  snap.shape=[n,cols];
  if(!Number.isInteger(n)||n<1||n>60000||!Number.isInteger(cols)||cols<2)return snap;
  const grid=sh.getRange(1,1,n,2).getValues();
  snap.grid=grid;
  if(!Array.isArray(grid)||grid.length!==n)return snap;
  snap.exclusions=q34RatingExclusionsSchema_(grid,schema);
  if(snap.exclusions!==null)snap.state='parsed';
  return snap;
 }catch(e){snap.exclusions=null;snap.state='unavailable';return snap;}
}
function q34SellerRatingRead_(ss,ctx){
 if(!ctx||ctx.error)return null;
 const book=SpreadsheetApp.openById(ctx.bookId),mapping=rutFreshGrid_(book,'Сопоставления',true),index=q34Territory_(mapping,ctx.access),hours=q34TeamHoursRead_(book);
 const scoped=q34SellerRatingOwner_(ctx,index,hours,mapping);if(!scoped)return null;
 const sheets=ss.getSheets().filter(s=>norm_(s.getName())===norm_(RAW_.SHEET));
 if(sheets.length!==1)return null;
 const sh=sheets[0],n=sh.getLastRow(),tz=ss.getSpreadsheetTimeZone()||'Europe/Moscow';
 if(n<1||n>60000||sh.getLastColumn()<11)return null;
 const props=PropertiesService.getScriptProperties(),config=q34SellerRatingSchemaConfig_(props);
 const sim=q34SellerRatingExclusionsSnapshot_(ss,config);
 const excl=sim.exclusions,today=Utilities.formatDate(new Date(),tz,'dd.MM.yyyy'),grid=sh.getRange(1,1,n,11).getValues();
 if(q34SellerRatingSchemaConfig_(props)!==config)return null;
 const rank=q34RatingProject_(scoped.owner,hours,grid,today,tz,excl);
 const out=q34SellerRatingProject_(ctx,rank,scoped.roster);if(!out)return null;
 // Compare the exact source inputs privately; none are returned to the seller.
 const names=new Set(scoped.roster.map(x=>x.key)),visible=grid.slice(1).filter(r=>Array.isArray(r)&&names.has(norm_(r[5])));
 return {out,photoRoster:scoped.roster.map(x=>({key:x.key,name:x.name,role:x.role})),signature:q34VmrCoachHash_([ctx.bookId,today,tz,sh.getSheetId(),sim,grid[0],visible,hours,scoped.scope.shops,scoped.roster])};
}
function q34SellerRatingRoute_(req){
 try{
  if(req?.action!=='q34_seller_rating_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
  if(Object.keys(req).some(k=>!['action','token'].includes(k)))return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>props.getProperty('Q34_GUEST_ENABLED')==='1'&&props.getProperty('Q34_SELLER_RATING_ENABLED')==='1';
  if(!enabled())return {error:'feature_disabled'};
  const config=q34SellerRatingSchemaConfig_(props);
  const ss=ss_(),first=q34PersonalContext_(ss,req.token);if(first.error)return {error:first.error};
  const allowed=c=>c?.user?.manager===false&&['СП','ПТТ'].includes(c.user.roleTitle)&&c.user.reset!==true;
  if(!allowed(first))return {error:'forbidden'};
  const f=q34PersonalFingerprint_(first),a=q34SellerRatingRead_(ss,first);if(!a)return {error:'source_unavailable'};
  const second=q34PersonalContext_(ss,req.token);if(second.error)return {error:second.error};
  if(!allowed(second)||q34PersonalFingerprint_(second)!==f)return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  if(q34SellerRatingSchemaConfig_(props)!==config)return {error:'source_changed'};
  const b=q34SellerRatingRead_(ss,second);if(JSON.stringify(a)!==JSON.stringify(b))return {error:'source_changed'};
  const last=q34PersonalContext_(ss,req.token);if(last.error)return {error:last.error};
  if(!allowed(last)||q34PersonalFingerprint_(last)!==f)return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  if(q34SellerRatingSchemaConfig_(props)!==config)return {error:'source_changed'};
  return b.out;
 }catch(e){return {error:'source_unavailable'};}
}


 // v59h2a4c1: photos of visible ranking peers only, no arbitrary name/key lookup.
 function q34SellerRatingPhotoSelection_(ctx,read,nomination){
  if(ctx?.user?.manager!==false||ctx.user.reset!==false||!['СП','ПТТ'].includes(ctx.user.roleTitle)||!read?.out||read.out.profile?.name!==ctx.user.name||read.out.profile?.role!==ctx.user.roleTitle||read.out.scope!=='own_verified_territory'||!Array.isArray(read.photoRoster)||!Array.isArray(ctx.access))return null;
  const n=read.out.nominations?.find(x=>x.id===nomination);if(!n||!Array.isArray(n.rows)||n.rows.length>25)return null;
  const result=[],seen=new Set();
  for(const r of n.rows){
   const hits=read.photoRoster.filter(x=>short_(x.name)===r.name);
   if(hits.length!==1)return null;
   const p=hits[0];if(seen.has(p.key)||norm_(p.name)!==p.key||r.me!==(p.key===ctx.user.key))return null;seen.add(p.key);
   if(r.me)continue;
   const matches=ctx.access.filter(x=>x.key===p.key);
   if(matches.length!==1||matches[0].name!==p.name||matches[0].manager!==false||matches[0].roleTitle!==p.role||!['СП','ПТТ'].includes(p.role))return null;
   result.push({name:r.name,account:p.key,role:p.role,active:matches[0].reset===false});
  }
  return result.length<=24?result:null;
 }
 function q34SellerRatingPhotosRead_(ss,ctx,props,secret,nomination){
  const read=q34SellerRatingRead_(ss,ctx);if(!read)return null;
  const selection=q34SellerRatingPhotoSelection_(ctx,read,nomination);if(!selection)return null;
  const entries=[];
  for(const row of selection){
   if(!row.active){entries.push({name:row.name,avatar:'',state:'unavailable',pointer:null});continue;}
   const key=q34AvatarKeyRead_(secret,row.account);if(!key)return null;
   const pointer=props.getProperty(AVATAR_POINTER_PREFIX_+key),s=avatarStatus_(props,key);
   if(props.getProperty(AVATAR_POINTER_PREFIX_+key)!==pointer||s.hasAvatar!==!!pointer||s.missing===s.hasAvatar||s.unavailable!==(s.hasAvatar&&!s.avatar)||typeof s.avatar!=='string'||s.avatar&&!avatarDecode_(s.avatar))return null;
   entries.push({name:row.name,avatar:s.avatar,state:s.avatar?'ready':s.missing?'missing':'unavailable',pointer:pointer??null});
  }
  return {read,selection,entries};
 }
 function q34SellerRatingPhotosRoute_(req){
  try{
   if(req?.action!=='q34_seller_rating_photos_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
   if(Object.keys(req).some(k=>!['action','token','nomination'].includes(k))||!['all','smart','acc','screen','serv','ins','sim'].includes(req.nomination))return {error:'bad_request'};
   const props=PropertiesService.getScriptProperties(),enabled=()=>['Q34_GUEST_ENABLED','Q34_SYSTEM_ENABLED','Q34_SELLER_RATING_ENABLED','Q34_SELLER_RATING_PHOTOS_ENABLED'].every(k=>props.getProperty(k)==='1');
   if(!enabled())return {error:'feature_disabled'};
   const secret=props.getProperty(AVATAR_SECRET_PROP_);if(typeof secret!=='string'||secret.length<32)return {error:'source_unavailable'};
   const config=q34SellerRatingSchemaConfig_(props);
   const valid=()=>enabled()&&props.getProperty(AVATAR_SECRET_PROP_)===secret,ss=ss_();
   const allowed=c=>c?.user?.manager===false&&c.user.reset===false&&['СП','ПТТ'].includes(c.user.roleTitle);
   const first=q34PersonalContext_(ss,req.token);if(first.error)return {error:first.error};if(!allowed(first))return {error:'forbidden'};
   const fp=q34PersonalFingerprint_(first),a=q34SellerRatingPhotosRead_(ss,first,props,secret,req.nomination);if(!a)return {error:'source_unavailable'};
   const second=q34PersonalContext_(ss,req.token);if(second.error)return {error:second.error};
   if(!allowed(second)||q34PersonalFingerprint_(second)!==fp)return {error:'scope_changed'};if(!valid())return {error:'feature_disabled'};
   if(q34SellerRatingSchemaConfig_(props)!==config)return {error:'source_changed'};
   const b=q34SellerRatingPhotosRead_(ss,second,props,secret,req.nomination);if(!b||JSON.stringify(a)!==JSON.stringify(b))return {error:'source_changed'};
   const last=q34PersonalContext_(ss,req.token);if(last.error)return {error:last.error};
   if(!allowed(last)||q34PersonalFingerprint_(last)!==fp)return {error:'scope_changed'};if(!valid())return {error:'feature_disabled'};
   if(q34SellerRatingSchemaConfig_(props)!==config)return {error:'source_changed'};
   const selected=q34SellerRatingPhotoSelection_(last,b.read,req.nomination);
   if(!selected||JSON.stringify(selected)!==JSON.stringify(b.selection))return {error:'scope_changed'};
   return {ok:true,format:'q34-seller-rating-photos-v1',period:b.read.out.period,nomination:req.nomination,ranking:b.read.out,avatars:b.entries.map(({pointer,...r})=>r),provisional:true};
  }catch(e){return {error:'source_unavailable'};}
 }

// v58e-c1: personal scope, independent of guest grants and legacy data.
function q34PersonalScope_(user,access,index,mapping,hours){
 if(!user?.key||typeof user.name!=='string'||norm_(user.name)!==user.key||!Array.isArray(access)||index?.valid!==true)return null;
 const matches=access.filter(u=>u.key===user.key);
 if(matches.length!==1||matches[0].manager!==user.manager||matches[0].roleTitle!==user.roleTitle)return null;
 const isSeller=user.manager===false&&['СП','ПТТ'].includes(user.roleTitle);
 const isManager=user.manager===true&&['РТТ','УТТ'].includes(user.roleTitle);
 if(!isSeller&&!isManager)return null;
 let work=null,shops=[];
 if(isSeller){
   if(!Array.isArray(hours)||!Array.isArray(hours[0]))return null;
   work=pttHoursSummary_(hours[0],hours.slice(1),user.key);
   if(!work)return null;
   const keys=[...new Set(hours.slice(1).filter(r=>Array.isArray(r)&&norm_(r[1])===user.key&&r[2]>0).map(r=>norm_(r[3])))];
   for(const k of keys){
     const m=index.shops.filter(s=>s.key===k&&typeof s.code==='string'&&s.code.trim());
     if(m.length!==1)return null;shops.push(m[0]);
   }
 }else{
   const assigned=rutAssignedSalons_(user,mapping);
   if(!assigned.valid)return null;
   for(const s of assigned.salons){
     const m=index.shops.filter(x=>x.key===norm_(s.name)&&x.brand===s.brand&&typeof x.code==='string'&&x.code.trim()&&s.code===x.code);
     if(m.length!==1)return null;shops.push(m[0]);
   }
 }
 if(!shops.length||new Set(shops.map(s=>s.owner)).size!==1)return null;
 const owner=shops[0].owner,owners=access.filter(u=>u.key===owner);
 if(owners.length!==1||owners[0].manager!==true||owners[0].roleTitle!=='ТМ')return null;
 shops.sort((a,b)=>a.key.localeCompare(b.key));
 return {user,owner:owners[0],shops,work};
}
function q34PersonalContext_(ss,token){
 const ctx={},user=sessionUser_(ss,token,ctx);
 if(!user)return {error:'auth'};
 if(!Array.isArray(ctx.access)||ctx.access.filter(u=>u.key===user.key).length!==1)return {error:'forbidden'};
 if(!(user.manager===false&&['СП','ПТТ'].includes(user.roleTitle)||user.manager===true&&['РТТ','УТТ'].includes(user.roleTitle)))return {error:'forbidden'};
 const id=kpiSpreadsheetIdRaw_(ss);if(!id)return {error:'source_unavailable'};
 const book=SpreadsheetApp.openById(id),cal=readScheduleRaw_(ss).cal;
 if(!/^kpi осс декабрь (?:20)?26(?:\s*\([^)]*\))?$/i.test(book.getName().trim())||cal?.year!==2026||cal.month!==12)return {error:'source_unavailable'};
 const mapping=rutFreshGrid_(book,'Сопоставления',true),index=q34Territory_(mapping,ctx.access);
 const hours=user.manager?null:q34TeamHoursRead_(book),scope=q34PersonalScope_(user,ctx.access,index,mapping,hours);
 if(!scope||kpiSpreadsheetIdRaw_(ss)!==id)return {error:'scope_unavailable'};
 return {user,access:ctx.access,scope,bookId:id,period:'2026-12',ownHours:hours?hours.slice(1).filter(r=>Array.isArray(r)&&norm_(r[1])===user.key):null};
}
function q34PersonalFingerprint_(ctx){
 const a=ctx.scope;
 return JSON.stringify([ctx.bookId,ctx.period,a.user.key,a.user.name,a.user.roleTitle,a.user.manager,a.owner.key,a.shops.map(s=>[s.key,s.name,s.code,s.brand]),a.work,ctx.ownHours]);
}
function q34PersonalProject_(ctx,estimate){
 const a=ctx?.scope;if(!a||ctx.period!=='2026-12')return null;
 const u=a.user,w=a.work;
 return {ok:true,format:'q34-personal-v1',period:ctx.period,profile:{name:u.name,role:u.roleTitle,manager:u.manager},
  shops:a.shops.map(s=>({name:s.name,code:s.code,brand:s.brand})),
  work:w?{hours:w.hours,mainHours:w.salonHours,mainSalon:w.salon,salonCount:w.salonCount}:null,
  salesBonusEstimate:u.manager?null:(Number.isFinite(estimate)?estimate:null),
  sourceStatus:u.manager||!Number.isFinite(estimate)?'unconfirmed':'provisional',incomplete:true,payrollConfirmed:false};
}
// v58e-c5: strict read-only personal sales inputs; no shared rate cache or guessed zero.
function q34SalesRateValue_(v){
 const t=String(v??'').trim().replace(/\s/g,'').replace(',','.');
 if(!/^[+-]?\d+(?:\.\d+)?%?$/.test(t))return null;
 const n=Number(t.replace('%',''))/(t.endsWith('%')?100:1);
 return Number.isFinite(n)?n:null;
}
function q34SalesRates_(grid,tariffs,schedule,products,key){
 if(!Array.isArray(grid)||!Array.isArray(grid[0])||!Array.isArray(tariffs)||!Array.isArray(tariffs[0])||!Array.isArray(schedule)||!products?.phones||!products?.accessories)return null;
 const cats=grid[0].slice(1,4).map(v=>String(v??'').trim());
 if(cats.length!==3||new Set(cats).size!==3||!['Стандарт','Дота1','Дота2'].every(c=>cats.includes(c)))return null;
 const out={rates:Object.create(null),grade:Object.create(null),tariffs:Object.create(null),fil:Object.create(null),products,season:{status:'missing'}};
 if(lcase_(String(grid[0][4]??'').trim())==='коэфф сезонности'&&lcase_(String(grid[1]?.[0]??'').trim())==='экономический блок')out.season=bonusSeasonConfig_(grid[1][4]);
 for(const r of grid.slice(2,40)){
   if(!Array.isArray(r))return null;
   const label=lcase_(String(r[0]??'').trim());if(!label)continue;
   const values=Object.fromEntries(cats.map((c,i)=>[c,q34SalesRateValue_(r[i+1])]));
   if(Object.prototype.hasOwnProperty.call(out.rates,label)&&JSON.stringify(out.rates[label])!==JSON.stringify(values))out.rates[label]=null;
   else out.rates[label]=values;
 }
 for(const r of grid.slice(1)){
   const k=norm_(r[6]),cat=String(r[8]??'').trim();if(!k)continue;
   if(Object.prototype.hasOwnProperty.call(out.grade,k)&&out.grade[k]!==cat)out.grade[k]=null;
   else out.grade[k]=['Стандарт','Дота1','Дота2'].includes(cat)?cat:null;
 }
 for(const r of tariffs.slice(1)){
   const k=lcase_(String(r[0]??'').trim());if(!k)continue;
   const v={grp:String(r[1]??'').trim(),abon:String(r[2]??'').trim()};
   if(Object.prototype.hasOwnProperty.call(out.tariffs,k)&&JSON.stringify(out.tariffs[k])!==JSON.stringify(v))out.tariffs[k]=null;
   else out.tariffs[k]=v;
 }
 const own=schedule.filter(r=>norm_(r.name)===key);
 if(own.length&&own.every(r=>r.use===1))out.fil[key]=1;
 return out;
}
function q34StrictSaleBonus_(r,f,T){
 if(!r||!f||!T||!Number.isFinite(r.k)||!Number.isFinite(r.q)||!bonusDecember_(r.d))return null;
 const cat=T.grade?.[norm_(r.s)];
 if(!['Стандарт','Дота1','Дота2'].includes(cat))return null;
 const rate=label=>Number.isFinite(T.rates?.[lcase_(label)]?.[cat]);
 const g=r.g,name=String(r.n??'').trim(),n=lcase_(name);
 if(!name||name.startsWith('#'))return null;
 // Preserve existing explicit exclusions; do not treat an unclassified line as zero.
 if(g==='Услуги'&&f.M==='цуп')return 0;
 if(g==='Сим-карты'){
   if(f.excl===1)return 0;
   if(f.excl!==0||r.q!==1||r.k<0)return null;
   const tariff=T.tariffs?.[n];
   if(!tariff?.grp||!rate(tariff.grp)||/экстра/i.test(tariff.grp+' '+name))return null;
   if(tariff.grp===GOLD_&&tariff.abon&&tariff.abon!==tariff.grp&&!rate(tariff.abon))return null;
 }else{
   if(g==='Финансовые продукты')return null; // Q26/Q28 and financial classification still open.
   if(!['Услуги','Аксессуары','Страхование и защита','Телефоны и планшеты','нет'].includes(g))return null;
   if(T.season?.status!=='source'||!Number.isFinite(T.season.months?.[11])||T.season.months[11]<=0)return null;
   if(g==='Услуги'&&(f.serv!==1||!rate('Услуги | Настройки')))return null;
   if(g==='Аксессуары'&&(!T.products?.accessories||!rate(T.products.accessories[bonusProductKey_(name,false)]?'Носимая электроника Premium 4%':'Аксессуары и носимая электроника 10%')))return null;
   if(g==='Страхование и защита'&&(/ренессанс|комбо/i.test(name)||!rate('Страхование остальное / КСЖ /')))return null;
   if(g==='Телефоны и планшеты'||g==='нет'){
     if(!isPhoneRow_(r)||/trade[ -]?in|трейд|выкуп/i.test(name)||bonusPayment_(r.p)===null||!T.products?.phones)return null;
     const key=bonusProductKey_(name,true);
     if(T.products.phones[key]===null||!rate(bonusProductRate_(r,f,T)))return null;
   }
 }
 const value=rowBonus_(r,f,T);
 return Number.isFinite(value)?value:null;
}
function q34PersonalSalesRead_(ss,ctx){
 try{
   const sh=sheetByName_(ss,RAW_.SHEET),excl=q34RatingExclusionsRead_(ss);
   if(!sh||sh.getLastRow()<1||excl===null||Object.prototype.hasOwnProperty.call(excl,'hasOwnProperty'))return {estimate:null,signature:null};
   const grid=sh.getRange(1,1,sh.getLastRow(),11).getValues(),key=ctx.user.key;
   // Compare own source rows, not other employees' records or a total alone.
   const own=[grid[0],...grid.slice(1).filter(r=>Array.isArray(r)&&norm_(r[5])===key)];
   const rates=q34SalesRates_(rutFreshGrid_(ss,RAW_.RATES,true),rutFreshGrid_(ss,RAW_.TARIFFS,true),scheduleBlock_(ss,true),bonusCatalogRead_(),key);
   const tz=ss.getSpreadsheetTimeZone()||'Europe/Moscow',today=Utilities.formatDate(new Date(),tz,'dd.MM.yyyy');
   const estimate=rates?q34PersonalSales_(ctx,own,today,tz,rates,{...excl},q34StrictSaleBonus_):null;
   return {estimate,signature:JSON.stringify([today,own,rates,excl])};
 }catch(e){return {estimate:null,signature:null};}
}
function q34PersonalSales_(ctx,grid,today,tz,rates,excl,scorer){
 const a=ctx?.scope;if(!a||a.user.manager||!a.work||ctx.period!=='2026-12'||!excl||!today.endsWith('.12.2026'))return null;
 // Reuse the audited team calculation, but constrain BOTH its territory and roster
 // to the authenticated seller's actual worked shops; never aggregate another person.
 const team={user:a.owner,access:ctx.access,index:{valid:true,shops:a.shops},period:ctx.period};
 const w=a.work,main=a.shops.find(s=>s.key===w.salonKey);
 if(!main)return null;
 const result=q34TeamSales_(team,[{key:a.user.key,name:a.user.name,role:a.user.roleTitle,salon:main.name,code:main.code,hours:w.hours,mainHours:w.salonHours,salonCount:w.salonCount}],grid,today,tz,rates,excl,scorer);
 return result?.length===1&&Number.isFinite(result[0].salesBonusEstimate)?result[0].salesBonusEstimate:null;
}
// v58e-c2: read-only motivation projection. A provisional estimate is not payroll.
function q34PersonalProtection_(ctx,estimate,rateGrid,gradeGrid){
 const fail={grade:null,rate:null,hours:null,protectedHours:null,minimum:null,topUpIfEligible:null,baseIfEligible:null,base:null};
 const a=ctx?.scope,w=a?.work;if(!a||a.user.roleTitle!=='ПТТ'||!w||!Array.isArray(rateGrid)||!Array.isArray(gradeGrid)||!Array.isArray(gradeGrid[1]))return fail;
 const main=a.shops.find(x=>x.key===w.salonKey);
 if(!main||!Array.isArray(rateGrid[0])||rateGrid[0].length<13)return fail;
 const grade=sellerGradeMap_(gradeGrid[1],gradeGrid.slice(2))[a.user.key];
 if(!['A','B','C'].includes(grade))return fail;
 const rows=rateGrid.slice(1).filter(r=>Array.isArray(r)&&norm_(r[6])===main.key);
 if(rows.length!==1)return {...fail,grade};
 const raw=rows[0][10+['A','B','C'].indexOf(grade)];
 const str=String(raw??'').replace(/\s/g,'').replace(',','.');
 const rate=/^\d+(?:\.\d+)?$/.test(str)?Number(str):null;
 if(!Number.isFinite(rate)||rate<0||!Number.isFinite(w.hours)||w.hours<=0)return {...fail,grade};
 const protectedHours=Math.min(w.hours,180),minimum=protectedHours*rate;
 const topUp=bonusProtection_(estimate,w.hours,rate,true);
 return {grade,rate,hours:w.hours,protectedHours,minimum,topUpIfEligible:topUp,baseIfEligible:topUp===null?null:estimate+topUp,base:topUp===0?estimate:null};
}
function q34PersonalDov_(ctx,props){
 const a=ctx?.scope,w=a?.work,shop=a?.shops.find(x=>x.key===w?.salonKey);
 const fail=status=>({status,value:null});
 if(!shop||a.user.roleTitle!=='СП'||ctx.period!=='2026-12')return fail('scope_unavailable');
 if(props.getProperty('SP_DOV_ENABLED')!=='1')return fail('disabled');
 const scope={bookId:ctx.bookId,period:ctx.period,code:shop.code,salonKey:shop.key};
 const state=spDovState_(props.getProperty(spDovKey_(scope)),scope);
 if(!state)return fail('state_invalid');
 if(state.pct===null)return fail('missing');
 // Do not inherit a recorded value from another territorial manager.
 if(state.history.some(h=>h.actor!==a.owner.key))return fail('owner_unconfirmed');
 return {status:'recorded',value:{period:ctx.period,salonKey:shop.key,pct:state.pct}};
}
// v58e-c3: semantic observations for PTT, with primary cross-checks where established.
// Missing or ambiguous sources never become a passed KPI.
function q34PttOperatorInputs_(ctx,x,eco,op){
 const a=ctx?.scope,w=a?.work,shop=a?.shops.find(s=>s.key===w?.salonKey);
 const brand=shop?.brand,operator=({'т2':'Т2','блн':'БЛН','мф':'МФ','мтс':'МТС'})[brand];
 const result={operator:operator||null,conversion:null,creditClosed:null,focus:[null,null,null],observations:{conversion:null,creditShare:null,focus:[null,null,null]},asOf:null};
 if(!operator||a.user.roleTitle!=='ПТТ'||ctx.period!=='2026-12'||eco?.shops?.length!==1||op?.shops?.length!==1||eco.asOf!==op.asOf)return result;
 const exact=p=>p?.name===shop.name&&p.code===shop.code&&p.brand===brand;
 if(!exact(eco.shops[0])||!exact(op.shops[0]))return result;
 if(!Array.isArray(x?.eco)||!Array.isArray(x?.op))return result;
 const es=kpiResultIdentity_(x.eco,'eco'),os=kpiResultIdentity_(x.op,'op');
 const er=kpiResultRow_(x.eco,es,shop.name),orr=kpiResultRow_(x.op,os,shop.name);
 if(!er||!orr||er.code!==shop.code||orr.code!==shop.code)return result;
 const calendar=kpiResultCalendar_(x.eco,x.op,true,true,{year:2026,month:12,dim:31},x.today);
 if(!calendar?.date||calendar.issues?.length||calendar.date!==eco.asOf)return result;
 result.asOf=calendar.date;
 const eh=es.start-2,oh=os.start-2;
 const ec=kpiHeaderGroups_(x.eco[eh-1]||[],x.eco[eh]||[]),oc=kpiHeaderGroups_(x.op[oh-1]||[],x.op[oh]||[]);
 const ep=(g,p,f,fg,scale)=>kpiReadPair_(ec,er.row,g,[p],[f],null,fg,scale);
 const p=(g,pl,f,fg,scale)=>kpiReadPair_(oc,orr.row,g,[pl],[f],null,fg,scale);
 const credit=ep('Кредиты','Доля План %','Дол Факт, %',null,100);
 const conversion=p('Конв без Экстра план','План,%','Факт,%','Конв без Экстра',100);
 const percent=m=>m&&m.plan<=100&&m.fact<=100?m:null;
 result.observations.creditShare=percent(credit);
 result.observations.conversion=percent(conversion);
 // A summary observation can inform the provisional scenario, not certify payroll.
 result.conversion=result.observations.conversion;
 if(result.observations.creditShare)result.creditClosed=credit.fact>=credit.plan;
 const mnp=op.shops[0].metrics?.mnp;
 const mnpMetric=pttMetric_(mnp?.plan,mnp?.fact);
 let primary=null;
 if(brand==='т2')primary=rutOperatorPrimary_(x.primary?.t2Mnp,'t2Mnp',shop.code,calendar);
 if(brand==='блн')primary=spBlnMnp_(x.primary?.blnMnp,shop.name,calendar);
 const date=primary&&mnpMetric?kpiResultOperatorCalendar_('mnp',brand,x.op,orr.row,x.primary?.headers,calendar,mnpMetric.fact):null;
 const verifiedMnp=primary&&date&&primary.date===date.date&&primary.date===calendar.date&&primary.fact===mnpMetric?.fact&&Number.isSafeInteger(primary.fact)?mnpMetric:null;
 const revenue=brand==='блн'?p('Выручка 1М','План всего','Факт всего'):null;
 const revPrimary=brand==='блн'?rutOperatorPrimary_(x.primary?.blnRevenue,'blnRevenue',shop.name,calendar):null;
 const verifiedRevenue=revenue&&revPrimary&&revPrimary.date===calendar.date&&revPrimary.fact===revenue.fact?revenue:null;
 if(brand==='блн'){
   result.observations.focus=[p('50% плана сим с 1 по 15','План всего','Факт,шт'),revenue,mnpMetric];
   result.focus=[null,verifiedRevenue,verifiedMnp];
 }else if(brand==='т2'){
   const digital=p('Цифровые сервисы','План всего','Факт обор РТК'),sub=p('Подписки ( Wink, Eset, Абон Mixx)','План всего','Факт всего');
   const shpd=op.shops[0].metrics?.shpd;
   result.observations.focus=[pttMetric_(shpd?.plan,shpd?.fact),pttProductMetric_(digital,sub),null];
 }else if(brand==='мф'){
   result.observations.focus=[p('Абон МФ + Yota','План, шт','Факт'),null,mnpMetric];
 }else if(brand==='мтс'){
   result.observations.focus=[p('tNPS','План всего','Факт всего'),null,pttProductMetric_(p('Абонементы','План всего','Факт всего'),mnpMetric)];
 }
 // No confirmed personal eligible SIM, activation deadline, FTP or PA source here.
 return result;
}
function q34PersonalMotivation_(ctx,estimate,inputs){
 const a=ctx?.scope,w=a?.work,shop=a?.shops.find(x=>x.key===w?.salonKey);
 if(!shop||a.user.manager||ctx.period!=='2026-12')return null;
 const x=inputs||{},team={user:a.owner,access:ctx.access,index:{valid:true,shops:[shop]},period:ctx.period};
 const eco=q34KpiProject_(team,'eco',x.plan,x.eco,x.today),op=q34KpiProject_(team,'op',x.plan,x.op,x.today);
 const coherent=eco?.shops.length===1&&op?.shops.length===1&&eco.asOf===op.asOf;
 if(a.user.roleTitle==='СП'){
   let data={period:ctx.period,work:w,salonKey:w.salonKey};
   if(coherent){
     const cal=kpiResultCalendar_(x.eco,x.op,true,true,{year:2026,month:12,dim:31},x.today);
     const observed=spSource_(w,x.plan,x.eco,x.op,cal,x.primary);
     if(observed.code===shop.code&&observed.salonKey===shop.key)data=observed;
   }
   const dov=x.dov;
   if(dov?.status==='recorded'&&dov.value?.period===ctx.period&&dov.value?.salonKey===shop.key)data.dov=dov.value;
   const result=spBonus_(data);
   return {role:'СП',additional:{...result,provisional:true,dovStatus:dov?.status||'unconfirmed',dovPct:data.dov?.pct??null},payrollConfirmed:false};
 }
 if(a.user.roleTitle!=='ПТТ')return null;
 const protection=q34PersonalProtection_(ctx,estimate,x.rates,x.grades);
 // Only a scoped economic observation is available; personal SIM, conversion,
 // focus and credit exception are not confirmed by the present source contract.
 const m=coherent?eco.shops[0].metrics:null,metric=id=>m?pttMetric_(m[id]?.plan,m[id]?.fact):null;
 const acc=metric('acc'),serv=metric('serv');
 const remaining=q34PttOperatorInputs_(ctx,x,eco,op);
 const input={phones:metric('phones'),accserv:acc&&serv?pttMetric_(acc.plan+serv.plan,acc.fact+serv.fact):null,insurance:metric('insuranceShare'),
  operator:remaining.operator,conversion:remaining.conversion,creditClosed:remaining.creditClosed,focus:remaining.focus};
 const result=pttMultiplier_(input,protection.base);
 const conditional=pttMultiplier_(input,protection.baseIfEligible);
 return {role:'ПТТ',protection:{...protection,eligibilityConfirmed:false,provisional:true},multiplier:{...result,provisional:true,sourceStatus:coherent?'partial_observed':'unconfirmed',conditionalAdjusted:conditional.adjusted,observations:remaining.observations,operator:remaining.operator,operatorAsOf:remaining.asOf,personalSimStatus:'unconfirmed'},payrollConfirmed:false};
}
function q34PersonalMotivationRead_(ss,ctx,estimate){
 const a=ctx.scope,book=SpreadsheetApp.openById(ctx.bookId);
 const today=Utilities.formatDate(new Date(),ss.getSpreadsheetTimeZone()||'Europe/Moscow','dd.MM.yyyy');
 const inputs={today,plan:rutFreshGrid_(ss,'План'),eco:rutFreshGrid_(book,'Экономические KPI'),op:rutFreshGrid_(book,'Операторские таргеты')};
 if(a.user.roleTitle==='СП'){
   inputs.dov=q34PersonalDov_(ctx,PropertiesService.getScriptProperties());
   // Primary adapters are read-only; only spSource_'s scoped verified outcome is used.
   inputs.primary={t2Mnp:rutReadPrimary_(book,'Т2','t2Mnp'),blnMnp:spReadBlnMnp_(book),headers:readOperatorDateHeaders_(book)};
 }else if(a.user.roleTitle==='ПТТ'){
   inputs.rates=rutFreshGrid_(ss,RAW_.RATES,true);
   inputs.grades=rutFreshGrid_(book,'Показатели сотрудников',true);
   inputs.primary={t2Mnp:rutReadPrimary_(book,'Т2','t2Mnp'),blnMnp:spReadBlnMnp_(book),blnRevenue:rutReadPrimary_(book,'Билайн','blnRevenue'),headers:readOperatorDateHeaders_(book)};
 }
 return q34PersonalMotivation_(ctx,estimate,inputs);
}
function q34PersonalRoute_(req){
 try{
   if(!['q34_personal_get','q34_motivation_get'].includes(req?.action)||typeof req.token!=='string'||!req.token)return {error:'auth'};
   const props=PropertiesService.getScriptProperties();
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   const ss=ss_(),first=q34PersonalContext_(ss,req.token);
   if(first.error)return {error:first.error};
   const motivation=req.action==='q34_motivation_get';
   if(motivation&&first.user.manager)return {error:'forbidden'};
   const sales=first.user.manager?null:q34PersonalSalesRead_(ss,first);
   const estimate=sales?.estimate??null;
   const second=q34PersonalContext_(ss,req.token);
   if(second.error)return {error:second.error};
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   if(q34PersonalFingerprint_(first)!==q34PersonalFingerprint_(second))return {error:'scope_changed'};
   const profile=q34PersonalProject_(second,estimate);
   if(!motivation){
     if(sales&&JSON.stringify(q34PersonalSalesRead_(ss,second))!==JSON.stringify(sales))return {error:'source_changed'};
     const final=q34PersonalContext_(ss,req.token);
     if(final.error)return {error:final.error};
     if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
     if(q34PersonalFingerprint_(second)!==q34PersonalFingerprint_(final))return {error:'scope_changed'};
     return profile;
   }
   const detail=q34PersonalMotivationRead_(ss,second,estimate);
   if(sales&&JSON.stringify(q34PersonalSalesRead_(ss,second))!==JSON.stringify(sales))return {error:'source_changed'};
   const third=q34PersonalContext_(ss,req.token);
   if(third.error)return {error:third.error};
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   if(q34PersonalFingerprint_(second)!==q34PersonalFingerprint_(third))return {error:'scope_changed'};
   if(!detail)return {error:'source_unavailable'};
   return {...profile,format:'q34-motivation-v1',motivation:detail};
 }catch(e){return {error:'source_unavailable'};}
}

// v59h2a1: own main salon only; independent read-only candidate, OFF by default.
function q34PointShop_(ctx){
 const a=ctx?.scope,u=a?.user,w=a?.work;
 if(ctx?.period!=='2026-12'||!u||u.manager!==false||!['СП','ПТТ'].includes(u.roleTitle)||u.reset===true||!w||!Number.isFinite(w.hours)||!Number.isFinite(w.salonHours)||w.salonHours<=0||w.hours<w.salonHours||!Array.isArray(a.shops)||w.salonCount!==a.shops.length||norm_(w.salon)!==w.salonKey)return null;
 const matches=a.shops.filter(s=>s.key===w.salonKey&&norm_(s.name)===s.key&&typeof s.code==='string'&&s.code.trim()&&typeof s.brand==='string'&&s.brand.trim());
 return matches.length===1?matches[0]:null;
}
function q34PointProject_(ctx,model){
 const shop=q34PointShop_(ctx);
 if(!shop||model?.status!=='ok'||model.format!=='inputs-v1'||model.period!=='12.2026'||!Number.isInteger(model.day)||model.day<1||model.day>31||dailySheetDate_(model.asOf)?.day!==model.day||dailySheetDate_(model.asOf)?.key!==model.period||!Array.isArray(model.shops)||model.shops.length!==1)return null;
 const r=model.shops[0];if(norm_(r?.name)!==shop.key||norm_(r?.label)!==shop.key)return null;
 const directions=[];
 for(const id of ['phones','acc','serv','sim','ins']){
  const v=r.directions?.[id],valid=Array.isArray(v)&&v.length===4&&Number.isFinite(v[0])&&v[0]>0&&Array.isArray(v[2])&&v[2].length===model.day;
  const actual=valid?v[2].map(x=>Number.isFinite(x)?x:null):Array(model.day).fill(null),observedDays=actual.filter(x=>x!==null).length;
  const sum=actual.reduce((n,x)=>n+(x??0),0),observedSubtotal=observedDays&&Number.isFinite(sum)?sum:null;
  const complete=observedDays===model.day&&observedSubtotal!==null,plan=valid?v[0]:null,fact=complete?observedSubtotal:null,pct=fact!==null&&plan!==null&&Number.isFinite(fact/plan*100)?fact/plan*100:null;
  directions.push({id,unit:id==='sim'?'count':'rub',plan,fact,pct,observedSubtotal,observedDays,actual,complete});
 }
 return {ok:true,format:'q34-point-v1',period:ctx.period,asOf:model.asOf,day:model.day,profile:{name:ctx.scope.user.name,role:ctx.scope.user.roleTitle,manager:false},shop:{name:shop.name,code:shop.code,brand:shop.brand},directions,sourceStatus:directions.every(x=>x.complete&&x.plan!==null)?'observed':'partial',provisional:true,payrollConfirmed:false};
}
function q34PointRead_(ss,ctx){
 const shop=q34PointShop_(ctx);if(!shop)return null;
 const names=['Цели','общий свод','Детали продаж салоны'],all=ss.getSheets(),sheets=[];
 for(const name of names){const hits=all.filter(s=>norm_(s.getName())===norm_(name));if(hits.length!==1)return null;sheets.push(hits[0]);}
 if(new Set(sheets.map(s=>s.getSheetId())).size!==3)return null;
 const model=q34DailyRead_(ss,{shops:[shop]}),out=q34PointProject_(ctx,model);if(!out)return null;
 return {out,sheetIds:sheets.map(s=>s.getSheetId())};
}
function q34PointRoute_(req){
 try{
  if(req?.action!=='q34_point_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
  if(Object.keys(req).some(k=>!['action','token'].includes(k)))return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>props.getProperty('Q34_GUEST_ENABLED')==='1'&&props.getProperty('Q34_POINT_ENABLED')==='1';
  if(!enabled())return {error:'feature_disabled'};
  const ss=ss_(),first=q34PersonalContext_(ss,req.token);if(first.error)return {error:first.error};
  if(!q34PointShop_(first))return {error:'forbidden'};
  const f=q34PersonalFingerprint_(first),a=q34PointRead_(ss,first);if(!a)return {error:'source_unavailable'};
  const second=q34PersonalContext_(ss,req.token);if(second.error)return {error:second.error};
  if(!q34PointShop_(second)||q34PersonalFingerprint_(second)!==f)return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  const b=q34PointRead_(ss,second);if(JSON.stringify(a)!==JSON.stringify(b))return {error:'source_changed'};
  const last=q34PersonalContext_(ss,req.token);if(last.error)return {error:last.error};
  if(!q34PointShop_(last)||q34PersonalFingerprint_(last)!==f)return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  return b.out;
 }catch(e){return {error:'source_unavailable'};}
}

// v58e-c4: use the same calculator core on the new personal/territorial policy.
function q34RutPortfolioMatch_(ctx,salons,date){
 const a=ctx?.scope;
 if(!a||a.user.manager!==true||!['РТТ','УТТ'].includes(a.user.roleTitle)||ctx.period!=='2026-12'||typeof date!=='string'||!date.endsWith('.12.2026')||kpiReportDate_([[date]])!==date||!Array.isArray(salons)||salons.length!==a.shops.length||new Set(salons.map(s=>s?.code)).size!==salons.length)return false;
 return a.shops.every(s=>salons.filter(v=>v?.code===s.code&&v.name===s.name&&v.brand===s.brand&&v.date===date).length===1);
}
function q34RutSnapshot_(ss,ctx){
 const fail=reason=>({error:reason,snapshotOnly:true});
 const a=ctx?.scope;
 if(!a||a.user.manager!==true||!['РТТ','УТТ'].includes(a.user.roleTitle))return fail('forbidden');
 const book=SpreadsheetApp.openById(ctx.bookId);
 const mapping=rutFreshGrid_(book,'Сопоставления',true);
 const current=q34PersonalScope_(ctx.user,ctx.access,q34Territory_(mapping,ctx.access),mapping,null);
 if(!current||q34PersonalFingerprint_({...ctx,scope:current})!==q34PersonalFingerprint_(ctx))return fail('scope_changed');
 const plan=rutFreshGrid_(ss,'План'),eco=rutFreshGrid_(book,'Экономические KPI'),op=rutFreshGrid_(book,'Операторские таргеты');
 const today=Utilities.formatDate(new Date(),ss.getSpreadsheetTimeZone()||Session.getScriptTimeZone(),'dd.MM.yyyy');
 const calendar=kpiResultCalendar_(eco,op,true,true,readScheduleRaw_(ss).cal,today);
 if(!calendar?.date||calendar.issues?.length||!calendar.date.endsWith('.12.2026'))return fail('source_unavailable');
 const team={user:a.owner,access:ctx.access,index:{valid:true,shops:a.shops},period:ctx.period};
 for(const [kind,grid] of [['eco',eco],['op',op]]){
   const p=q34KpiProject_(team,kind,plan,grid,today);
   if(p?.asOf!==calendar.date||!Array.isArray(p.shops)||p.shops.length!==a.shops.length||a.shops.some(s=>!p.shops.some(v=>v.code===s.code&&v.name===s.name&&v.brand===s.brand)))return fail('scope_unavailable');
 }
 const brands=new Set(a.shops.map(s=>s.brand)),primary={};
 if(brands.has('т2'))primary.t2Mnp=rutReadPrimary_(book,'Т2','t2Mnp');
 if(brands.has('блн'))primary.blnRevenue=rutReadPrimary_(book,'Билайн','blnRevenue');
 const hours=q34TeamHoursRead_(book),ownHours=hours.length?[hours[0],...hours.slice(1).filter(r=>Array.isArray(r)&&norm_(r[1])===ctx.user.key)]:[];
 const attachment=rutFreshGrid_(book,'Аттачмент');
 const snapshot=rutAssignedPortfolio_(ctx.user,mapping,{plan,eco,op,calendar,primary,attachment,hoursGrid:ownHours,bookName:book.getName()});
 if(snapshot?.valid!==true||!q34RutPortfolioMatch_(ctx,snapshot.salons,snapshot.date))return fail('scope_unavailable');
 return snapshot;
}
function q34RutCalculatorRoute_(req,props){
 const fail=error=>({error,snapshotOnly:true});
 try{
   if(typeof req?.token!=='string'||!req.token)return fail('auth');
   if(!['rut_calculator_get','rut_calculator_scenario'].includes(req.action))return fail('bad_request');
   if(req.action==='rut_calculator_scenario'&&typeof req.scope!=='string')return fail('bad_request');
   const enabled=()=>props.getProperty('RUT_CALCULATOR_ENABLED')==='1'&&props.getProperty('Q34_GUEST_ENABLED')==='1';
   if(!enabled())return fail('feature_disabled');
   const ss=ss_(),first=q34PersonalContext_(ss,req.token);
   if(first.error)return fail(first.error);
   if(!first.user.manager||!['РТТ','УТТ'].includes(first.user.roleTitle))return fail('forbidden');
   const snapshot=q34RutSnapshot_(ss,first);
   if(snapshot?.error)return snapshot;
   if(snapshot?.valid!==true||!q34RutPortfolioMatch_(first,snapshot.salons,snapshot.date))return fail('scope_unavailable');
   const scope=rutCalculatorScope_(snapshot),scenario=req.action==='rut_calculator_scenario';
   if(scenario&&req.scope!==scope)return fail('scope_changed');
   const out=rutCalculatorScenario_(snapshot,scenario?req.scenario:{date:snapshot.date});
   if(!out.valid)return {...out,scope};
   const second=q34PersonalContext_(ss,req.token);
   if(second.error)return fail(second.error);
   if(!enabled())return fail('feature_disabled');
   if(q34PersonalFingerprint_(first)!==q34PersonalFingerprint_(second)||!q34RutPortfolioMatch_(second,snapshot.salons,snapshot.date))return fail('scope_changed');
   // A second scoped read prevents returning a scenario against changed KPI or worked-category inputs.
   const again=q34RutSnapshot_(ss,second);
   if(again?.error||JSON.stringify(again)!==JSON.stringify(snapshot))return fail('source_changed');
   const third=q34PersonalContext_(ss,req.token);
   if(third.error)return fail(third.error);
   if(!enabled())return fail('feature_disabled');
   if(q34PersonalFingerprint_(second)!==q34PersonalFingerprint_(third))return fail('scope_changed');
   return {...out,scope,scopePolicy:'q34-personal-v1',...(scenario?{}:{adminSchema:rutAdmin_({grade:'Ф+',salons:snapshot.salons,manual:{}}).rows.map(r=>({id:r.id,label:r.label,salon:r.salon,allowed:r.allowed}))})};
 }catch(e){return fail('source_unavailable');}
}
// v58f1: Weekly Pulse read-only semantic contract. No raw grid or foreign totals.
function q34PulsePeriod_(v){
 const m=/^(\d{2})\.(\d{2})\.(\d{2}|\d{4})\s*[-–—]\s*(\d{2})\.(\d{2})\.(\d{2}|\d{4})$/.exec(String(v??'').trim());
 if(!m)return null;
 const date=(d,m,y)=>{const a=d+'.'+m+'.'+(y.length===2?'20':'')+y;return kpiReportDate_([[a]])===a?a:null;};
 const start=date(m[1],m[2],m[3]),end=date(m[4],m[5],m[6]);
 const stamp=d=>d.split('.').reverse().join('');
 return start&&end&&stamp(start)<=stamp(end)?{start,end,label:start+' – '+end}:null;
}
function q34PulseInventory_(ctx,grid,today){
 const a=q34UserScope_(ctx?.index,ctx?.access,ctx?.user,null);
 if(!a||ctx.user.roleTitle!=='ТМ'||ctx.user.manager!==true||ctx.period!=='2026-12'||kpiReportDate_([[today]])!==today||!today.endsWith('.12.2026'))return null;
 const unavailable={sourceStatus:'unavailable',periods:[],shops:[]};
 if(!Array.isArray(grid)||!grid.every(Array.isArray))return unavailable;
 const hits=grid.slice(0,10).map((r,i)=>({i,s:kpiUniqueColumn_(r,['Салоны/Неделя']),t:kpiUniqueColumn_(r,['ТМ'])})).filter(h=>h.s!==null&&h.t!==null);
 if(hits.length!==1)return unavailable;
 const h=hits[0],head=grid[h.i],stamp=d=>d.split('.').reverse().join('');
 const columns=head.map((v,i)=>({i,p:q34PulsePeriod_(v)})).filter(c=>c.p&&stamp(c.p.start)<=stamp(today));
 if(!columns.length||new Set(columns.map(c=>c.p.label)).size!==columns.length)return unavailable;
 columns.sort((a,b)=>stamp(a.p.start).localeCompare(stamp(b.p.start))||stamp(a.p.end).localeCompare(stamp(b.p.end)));
 for(let i=1;i<columns.length;i++)if(stamp(columns[i].p.start)<=stamp(columns[i-1].p.end))return unavailable;
 const chosen=columns.slice(-4),rows=grid.slice(h.i+1);
 const shops=a.shops.filter(s=>typeof s.code==='string'&&s.code.trim()).map(s=>{
   const matches=rows.filter(r=>norm_(r[h.s])===s.key);
   const row=matches.length===1?matches[0]:null,owner=row?norm_(row[h.t]):'';
   const owners=ctx.access.filter(u=>u.manager===true&&u.roleTitle==='ТМ'&&(u.key===owner||(!owner.includes(' ')&&u.key.split(' ')[0]===owner)));
   const valid=!!row&&!!owner&&owners.length===1&&owners[0].key===ctx.user.key;
   const values=chosen.map(c=>{const v=valid?row[c.i]:null;return v===1||v==='1'?1:v===0||v==='0'?0:null;});
   return {name:s.name,code:s.code,brand:s.brand,values,sourceStatus:valid?'observed':'unconfirmed'};
 });
 return {sourceStatus:shops.some(s=>s.values.some(v=>v!==null))?'partial_observed':'unavailable',periods:chosen.map(c=>c.p),shops};
}
// v58f2: explicit semantic fields for Weekly Pulse; never infer a column by offset.
function q34PulseEconomics_(ctx,grid,kpi,today){
 const unavailable={sourceStatus:'unavailable',asOf:null,shops:[],comparisonTotals:{l4l:null,m2m:null}};
 const a=q34UserScope_(ctx?.index,ctx?.access,ctx?.user,null);
 if(!a||ctx.user.roleTitle!=='ТМ'||ctx.user.manager!==true||ctx.period!=='2026-12'||!Array.isArray(kpi?.shops)||!Array.isArray(grid)||!grid.every(Array.isArray))return unavailable;
 const date=kpiResultGeneralDate_(grid);
 if(!date||!date.endsWith('.12.2026')||date!==kpi.asOf||kpiReportDate_([[today]])!==today||date.split('.').reverse().join('')>today.split('.').reverse().join(''))return unavailable;
 const spec=kpiResultIdentity_(grid,'eco');if(!spec)return unavailable;
 const h=spec.start-2,header=grid[h],tm=kpiUniqueColumn_(header,['ТМ']),brand=kpiUniqueColumn_(header,['Бренд']);
 if(tm===null||brand===null||!Array.isArray(grid[h-1]))return unavailable;
 const cols=kpiHeaderGroups_(grid[h-1],header);
 // These labels are candidate contracts from the existing presentation, not a claim
 // that the live sheet contains them. Ambiguous or absent labels yield null.
 const cell=(row,group,labels)=>{
   const c=kpiResolveColumn_(cols,group,labels);
   if(!c||!Number.isFinite(row[c.i]))return null;
   return {value:row[c.i],block:c.block,i:c.i};
 };
 const nonnegative=x=>Number.isFinite(x)&&x>=0?x:null;
 const count=x=>Number.isSafeInteger(x)&&x>=0?x:null;
 const share=x=>Number.isFinite(x)&&x>=0&&x<=1?x*100:null;
 const pair=(row,group,p,f,parse,unit)=>{
   const p0=cell(row,group,p),f0=cell(row,group,f);
   if(p0&&f0&&(p0.block!==f0.block||p0.i===f0.i))return {plan:null,fact:null,unit};
   return {plan:parse(p0?.value),fact:parse(f0?.value),unit};
 };
 const comparison=(row,group,baseLabels,currentLabels)=>{
   const b=cell(row,group,baseLabels),c=cell(row,group,currentLabels);
   if(!b||!c||b.block!==c.block||b.i===c.i)return null;
   const baseline=nonnegative(b.value),currentForecast=nonnegative(c.value);
   if(baseline===null||currentForecast===null)return null;
   const pct=baseline>0?(currentForecast/baseline-1)*100:null;
   return {baseline,currentForecast,changePct:Number.isFinite(pct)?pct:null,unit:'rub',forecast:true};
 };
 const shops=[],allowed=new Map(a.shops.filter(s=>s.code).map(s=>[s.code,s]));
 for(const p of kpi.shops){
   const shop=allowed.get(p?.code);
   if(!shop||p.name!==shop.name||p.brand!==shop.brand||kpi.shops.filter(q=>q.code===p.code).length!==1)continue;
   const hit=kpiResultRow_(grid,spec,shop.name);
   if(!hit||hit.code!==shop.code||kpiBrand_(hit.row[brand])!==shop.brand)continue;
   const owner=norm_(hit.row[tm]),owners=ctx.access.filter(u=>u.manager===true&&u.roleTitle==='ТМ'&&(u.key===owner||(!owner.includes(' ')&&u.key.split(' ')[0]===owner)));
   if(!owner||owners.length!==1||owners[0].key!==ctx.user.key)continue;
   const row=hit.row,credit=p.metrics?.credRev;
   const traffic=pair(row,'Трафик',['План, чел'],['Факт, чел'],count,'count');
   const conversion=pair(row,'Конв',['План, %'],['Факт, %'],share,'percent');
   const averagePhonePrice=nonnegative(cell(row,'Ср. цена',['Телефона, руб'])?.value);
   const creditPlan=nonnegative(credit?.plan),creditFact=nonnegative(credit?.fact);
   const creditPct=creditPlan!==null&&creditFact!==null?(creditPlan===0?100:creditFact/creditPlan*100):null;
   const l4l=comparison(row,'L4L',['Продажи прошлого года, ₽','Продажи прошлого года, руб'],['Прогноз месяца, ₽','Прогноз месяца, руб']);
   const m2m=comparison(row,'M2M',['Прогноз прошлого месяца, ₽','Прогноз прошлого месяца, руб'],['Прогноз месяца, ₽','Прогноз месяца, руб']);
   shops.push({name:shop.name,code:shop.code,brand:shop.brand,traffic,conversion,averagePhonePrice,credit:{plan:creditPlan,fact:creditFact,completionPct:Number.isFinite(creditPct)?creditPct:null},l4l,m2m});
 }
 const total=id=>{
   // No partial portfolio total disguised as the entire territory.
   if(!a.shops.length||shops.length!==a.shops.length||shops.some(s=>!s[id]||s[id].baseline<=0))return null;
   const baseline=shops.reduce((v,s)=>v+s[id].baseline,0),currentForecast=shops.reduce((v,s)=>v+s[id].currentForecast,0);
   const changePct=(currentForecast/baseline-1)*100;
   return [baseline,currentForecast,changePct].every(Number.isFinite)?{baseline,currentForecast,changePct,unit:'rub',forecast:true}:null;
 };
 const observed=shops.some(s=>[s.traffic.plan,s.traffic.fact,s.conversion.plan,s.conversion.fact,s.averagePhonePrice,s.credit.plan,s.credit.fact,s.l4l,s.m2m].some(v=>v!==null));
 return {sourceStatus:observed?'partial_observed':'unavailable',asOf:date,shops,comparisonTotals:{l4l:total('l4l'),m2m:total('m2m')}};
}
function q34PulseProject_(ctx,plan,eco,inventory,today){
 const a=q34UserScope_(ctx?.index,ctx?.access,ctx?.user,null);
 if(!a||ctx.user.roleTitle!=='ТМ'||ctx.user.manager!==true||ctx.period!=='2026-12')return null;
 const inv=q34PulseInventory_(ctx,inventory,today),kpi=q34KpiProject_(ctx,'eco',plan,eco,today);
 if(!inv)return null;
 return {ok:true,format:'q34-pulse-v1',period:ctx.period,inventory:inv,economics:kpi||{sourceStatus:'unavailable',shops:[]},economicDetails:q34PulseEconomics_(ctx,eco,kpi,today),manualSections:['sim_stock','cleaning','unregistered','topups','applications','credit_contracts','combo','sold_unregistered'],incomplete:true,payrollConfirmed:false};
}
function q34PulseRead_(ss,ctx){
 const book=SpreadsheetApp.openById(ctx.bookId),props=PropertiesService.getScriptProperties();
 const id=props.getProperty('INV_SPREADSHEET_ID')||INV_SPREADSHEET_ID;
 let inv=[];
 try{
   const sh=SpreadsheetApp.openById(id).getSheetByName('Лист1');
   if(sh)inv=sh.getDataRange().getDisplayValues();
 }catch(e){}
 const today=Utilities.formatDate(new Date(),ss.getSpreadsheetTimeZone()||'Europe/Moscow','dd.MM.yyyy');
 return {id,out:q34PulseProject_(ctx,rutFreshGrid_(ss,'План'),rutFreshGrid_(book,'Экономические KPI'),inv,today)};
}
function q34PulseRoute_(req){
 try{
   if(req?.action!=='q34_pulse_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
   const props=PropertiesService.getScriptProperties();
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   const ss=ss_(),first=q34FreshContext_(ss,req.token);
   if(first.error)return {error:first.error};
   if(first.user.roleTitle!=='ТМ'||first.user.manager!==true)return {error:'forbidden'};
   const fingerprint=c=>{const a=q34UserScope_(c.index,c.access,c.user,null);return a&&c.user.roleTitle==='ТМ'&&c.user.manager===true?q34ScopeFingerprint_(c,{...a,section:'pulse',until:null,revision:null}):null;};
   const f=fingerprint(first);if(!f)return {error:'forbidden'};
   const read=q34PulseRead_(ss,first);if(!read.out)return {error:'source_unavailable'};
   const second=q34FreshContext_(ss,req.token);if(second.error)return {error:second.error};
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   if(f!==fingerprint(second))return {error:'scope_changed'};
   const again=q34PulseRead_(ss,second);
   if(JSON.stringify(read)!==JSON.stringify(again))return {error:'source_changed'};
   const final=q34FreshContext_(ss,req.token);if(final.error)return {error:final.error};
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   if(f!==fingerprint(final))return {error:'scope_changed'};
   return read.out;
 }catch(e){return {error:'source_unavailable'};}
}
// v58g1: strict read-only official VMR contract; manual and coaching follow separately.
function q34VmrHeader_(grid){
 if(!Array.isArray(grid)||!grid.every(Array.isArray))return null;
 const fields={tt:['тт','торговая точка','салон','название тт'],fio:['фио сотрудника','фио','сотрудник'],date:['дата проверки','дата'],score:['оценка','итоговая оценка','общая оценка','результат проверки'],tm:['тм','территориальный менеджер'],scene:['сценарий']};
 const clean=v=>String(v??'').replace(/\uFEFF/g,'').toLowerCase().replace(/ё/g,'е').replace(/[()%:,;]/g,' ').replace(/\s+/g,' ').trim();
 const hits=[];
 for(let i=0;i<Math.min(grid.length,30);i++){
   const h=grid[i].map(clean),columns={};
   for(const [key,labels] of Object.entries(fields)){
     const found=h.map((x,j)=>labels.includes(x)?j:-1).filter(j=>j>=0);
     columns[key]=found.length===1?found[0]:-1;
   }
   if(['tt','fio','date','score','tm'].every(k=>columns[k]>=0)){
     const criteria={};
     for(const key of VMR_COACH_OFFICIAL_KEYS_){
       const found=grid[i].map((v,j)=>new RegExp('^'+key.replace('.','\\.')+'\\.?\\s').test(String(v??'').trim())?j:-1).filter(j=>j>=0);
       if(found.length===1)criteria[key]=found[0];
     }
     hits.push({row:i,columns,criteria});
   }
 }
 return hits.length===1?hits[0]:null;
}
function q34VmrScope_(ss,token){
 const state={},user=sessionUser_(ss,token,state);
 if(!user)return {error:'auth'};
 if(!Array.isArray(state.access)||state.access.filter(u=>u.key===user.key).length!==1)return {error:'forbidden'};
 if(user.manager===true&&user.roleTitle==='ТМ'){
   const c=q34FreshContext_(ss,token);if(c.error)return c;
   if(c.user.key!==user.key||c.user.manager!==true||c.user.roleTitle!=='ТМ')return {error:'scope_changed'};
   return {user:c.user,access:c.access,owner:c.user,shops:c.scope.shops,bookId:c.bookId,period:c.period};
 }
 const c=q34PersonalContext_(ss,token);if(c.error)return c;
 if(c.user.key!==user.key||c.user.manager!==user.manager||c.user.roleTitle!==user.roleTitle)return {error:'scope_changed'};
 return {user:c.user,access:c.access,owner:c.scope.owner,shops:c.scope.shops,bookId:c.bookId,period:c.period};
}
function q34VmrFingerprint_(c){
 return JSON.stringify([c.bookId,c.period,c.user.key,c.user.name,c.user.roleTitle,c.user.manager,c.owner.key,c.shops.map(s=>[s.key,s.name,s.code,s.brand]).sort((a,b)=>a[0].localeCompare(b[0]))]);
}
function q34VmrOfficial_(ctx,grid,today,internal=false){
 if(!ctx?.user||!ctx.owner||!Array.isArray(ctx.shops)||!Array.isArray(ctx.access)||ctx.period!=='2026-12'||!/^2026-12-\d{2}$/.test(today)||q34VmrDate_(today)!==today)return null;
 const h=q34VmrHeader_(grid);
 if(!h)return {sourceStatus:'unavailable',rows:[],incomplete:true};
 const rows=[],c=h.columns,allowed=new Map(ctx.shops.filter(s=>s.code).map(s=>[s.key,s]));
 for(const r of grid.slice(h.row+1)){
   const shop=allowed.get(norm_(r[c.tt])),key=norm_(r[c.fio]),owner=norm_(r[c.tm]);
   if(!shop||!key||!owner||(!ctx.user.manager&&key!==ctx.user.key))continue;
   const owners=ctx.access.filter(u=>u.manager===true&&u.roleTitle==='ТМ'&&(u.key===owner||(!owner.includes(' ')&&u.key.split(' ')[0]===owner)));
   const persons=ctx.access.filter(u=>u.key===key&&norm_(u.name)===key);
   if(owners.length!==1||owners[0].key!==ctx.owner.key||persons.length!==1)continue;
   const date=q34VmrDate_(r[c.date]);
   if(!date||!date.startsWith('2026-12-')||date>today)continue;
   const raw=String(r[c.score]??'').trim().replace(/\s*%$/,'').replace(',','.');
   const score=/^\d+(?:\.\d+)?$/.test(raw)?Number(raw):NaN;
   if(!Number.isFinite(score)||score<0||score>100)continue;
   const answers={};
   for(const [key,i] of Object.entries(h.criteria)){
     const v=r[i];if(v===0||v==='0')answers[key]=0;else if(v===1||v==='1')answers[key]=1;
   }
   // Only the existing categorical scenario label, never links or free text.
   const scene=String(r[c.scene]??'').trim();
   const scenario=/^[\p{L}\p{N} ()+.,–—-]{1,80}$/u.test(scene)?scene:null;
   rows.push({source:'official',date,name:persons[0].name,shop:shop.name,code:shop.code,score,scenario,answers,...(internal?{reviewRef:q34VmrCoachHash_(['official',shop.code,ctx.owner.key,persons[0].key,date,scene,score,answers]),targetKey:persons[0].key}:{})});
 }
 return {sourceStatus:'partial_observed',rows,incomplete:true};
}
function q34VmrRead_(ss,ctx,internal=false){
 const props=PropertiesService.getScriptProperties(),id=props.getProperty('VMR_SPREADSHEET_ID')||VMR_SPREADSHEET_ID;
 const today=Utilities.formatDate(new Date(),ss.getSpreadsheetTimeZone()||'Europe/Moscow','yyyy-MM-dd');
 let sh=null,source='external';
 try{sh=SpreadsheetApp.openById(id).getSheetByName('Лист1');}catch(e){}
 if(!sh){sh=ss.getSheetByName('отчет по вмр ММБ');source='main';}
 if(!sh)return {id,source,out:{sourceStatus:'unavailable',rows:[],incomplete:true}};
 const n=sh.getLastRow(),w=sh.getLastColumn();
 if(n<1||w<1||n>6000||w>130)return {id,source,out:{sourceStatus:'unavailable',rows:[],incomplete:true}};
 const grid=sh.getRange(1,1,n,w).getDisplayValues();
 const out=q34VmrOfficial_(ctx,grid,today,internal===true);
 return {id,source,out,...(internal==='analytics'?{coverage:q34VmrCoverage_(ctx,grid,today)}:{})};
}
function q34VmrRoute_(req){
 try{
   if(req?.action!=='q34_vmr_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
   const props=PropertiesService.getScriptProperties();
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   const ss=ss_(),first=q34VmrScope_(ss,req.token);if(first.error)return {error:first.error};
   const f=q34VmrFingerprint_(first),read=q34VmrRead_(ss,first);
   if(!read.out)return {error:'source_unavailable'};
   const second=q34VmrScope_(ss,req.token);if(second.error)return {error:second.error};
   if(f!==q34VmrFingerprint_(second))return {error:'scope_changed'};
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   if(JSON.stringify(read)!==JSON.stringify(q34VmrRead_(ss,second)))return {error:'source_changed'};
   const last=q34VmrScope_(ss,req.token);if(last.error)return {error:last.error};
   if(f!==q34VmrFingerprint_(last))return {error:'scope_changed'};
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   return {ok:true,format:'q34-vmr-v1',period:first.period,...read.out,manualAvailable:false,coachingAvailable:false};
 }catch(e){return {error:'source_unavailable'};}
}
// v58g2: strict calendar and read-only manual VMR, never a payroll input.
function q34VmrDate_(value){
 const v=String(value??'').trim();
 const iso=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v),ru=/^(\d{1,2})\.(\d{2})\.(\d{4})(?: \d{2}:\d{2}(?::\d{2})?)?$/.exec(v);
 if(!iso&&!ru)return '';
 const [y,m,d]=iso?iso.slice(1).map(Number):[Number(ru[3]),Number(ru[2]),Number(ru[1])];
 if(y<1900||y>2200)return '';
 const dt=new Date(Date.UTC(y,m-1,d));
 return dt.getUTCFullYear()===y&&dt.getUTCMonth()+1===m&&dt.getUTCDate()===d?dt.toISOString().slice(0,10):'';
}
function q34VmrManualScore_(answers){
 if(!answers||typeof answers!=='object'||Array.isArray(answers))return null;
 const clean={};let total=0,done=0;
 for(const k of MANUAL_VMR_SCORED.concat(['4','6.3','10','12'])){
   if(!Object.prototype.hasOwnProperty.call(answers,k))continue;
   const value=answers[k];
   if(value!==0&&value!==1&&value!==null)return null;
   clean[k]=value;
   if(MANUAL_VMR_SCORED.includes(k)&&value!==null){total++;done+=value;}
 }
 if(!total)return null;
 return {answers:clean,score:Math.round((done/total*100+(clean['12']===1?7:0))*100)/100};
}
function q34VmrManualProject_(ctx,grid,mapping,hours,today,internal=false){
 const unavailable={sourceStatus:'unavailable',rows:[],incomplete:true,bonusEligible:false};
 if(!ctx?.user||!ctx.owner||!Array.isArray(ctx.shops)||!Array.isArray(ctx.access)||ctx.period!=='2026-12'||q34VmrDate_(today)!==today||!today.startsWith('2026-12-'))return null;
 if(!Array.isArray(grid)||!grid.every(Array.isArray)||!Array.isArray(grid[0])||grid[0].slice(0,11).map(kpiHeaderKey_).join('|')!==MANUAL_VMR_HEAD.map(kpiHeaderKey_).join('|'))return unavailable;
 const index=q34Territory_(mapping,ctx.access);if(!index.valid)return unavailable;
 const allowed=new Map(ctx.shops.filter(s=>s.code&&s.owner===ctx.owner.key&&index.shops.some(v=>v.key===s.key&&v.code===s.code&&v.owner===s.owner&&v.brand===s.brand)).map(s=>[s.key,s]));
 const unique=key=>{const a=ctx.access.filter(u=>u.key===key&&norm_(u.name)===key);return a.length===1?a[0]:null;};
 const scopes=new Map();
 const scopeFor=u=>{
   if(!u)return null;
   if(!scopes.has(u.key)){
     const a=u.manager===true&&u.roleTitle==='ТМ'?{shops:index.shops.filter(s=>s.owner===u.key)}:q34PersonalScope_(u,ctx.access,index,mapping,hours);
     scopes.set(u.key,a);
   }
   return scopes.get(u.key);
 };
 const hasShop=(u,shop)=>scopeFor(u)?.shops.some(s=>s.key===shop.key&&s.code===shop.code&&s.owner===shop.owner)===true;
 const body=grid.slice(1),ids=new Map(),rows=[];
 for(const r of body){const id=String(r[0]??'').trim();if(id)ids.set(id,(ids.get(id)||0)+1);}
 for(const r of body){
   const id=String(r[0]??'').trim(),shop=allowed.get(norm_(r[4])),author=unique(String(r[1]??''));
   if(!id||ids.get(id)!==1||!shop||!author||author.manager!==true||!['ТМ','РТТ','УТТ'].includes(author.roleTitle)||norm_(r[2])!==author.key||String(r[3])!==author.roleTitle||!hasShop(author,shop))continue;
   const date=q34VmrDate_(r[5]);if(!date||!date.startsWith('2026-12-')||date>today)continue;
   let meta;try{meta=JSON.parse(String(r[7]??''));}catch(e){continue;}
   if(!meta||typeof meta!=='object'||Array.isArray(meta))continue;
   if(meta.q34&&(meta.q34.code!==shop.code||meta.q34.owner!==shop.owner))continue;
   const fio=norm_(meta.fio),targetKey=String(meta.targetKey??'');
   const target=targetKey?unique(targetKey):fio?unique(fio):null;
   if((targetKey||fio)&&(!target||fio!==target.key||!hasShop(target,shop)))continue;
   if(author.roleTitle==='ТМ'&&!target)continue;
   const mine=author.key===ctx.user.key,received=target?.key===ctx.user.key;
   if(!ctx.user.manager&&!received)continue;
   const result=q34VmrManualScore_(meta.answers||meta);
   const raw=String(r[6]??'').trim().replace(/\s*%$/,'').replace(',','.');
   const score=/^\d+(?:\.\d+)?$/.test(raw)?Number(raw):NaN;
   if(!result||!Number.isFinite(score)||score!==result.score)continue;
   // Do not return old comments, pictures, arbitrary scenario text, or storage IDs.
   rows.push({source:'manual',date,shop:shop.name,code:shop.code,author:author.name,recipient:target?.name??null,score,answers:result.answers,mine,received:!!received,bonusEligible:false,...(internal?{notice:q34VmrNoticeMeta_(meta,id,author.key,target?.key||'',r[9],today)}:{}),...(internal&&target?{reviewRef:q34VmrCoachHash_(['manual',shop.code,ctx.owner.key,target.key,id,meta.q34?.revision??null,date,score,result.answers]),targetKey:target.key}:{}),...(mine&&meta.q34?.code===shop.code&&meta.q34?.owner===shop.owner&&Number.isSafeInteger(meta.q34.revision)&&meta.q34.revision>0?{revision:meta.q34.revision}:{})});
 }
 return {sourceStatus:'partial_observed',rows,incomplete:true,bonusEligible:false};
}
function q34VmrManualRead_(ss,ctx,internal=false){
 const book=SpreadsheetApp.openById(ctx.bookId),mapping=rutFreshGrid_(book,'Сопоставления',true),hours=q34TeamHoursRead_(book);
 const sh=ss.getSheetByName(CONFIG.SHEET_MANUAL_VMR),today=Utilities.formatDate(new Date(),ss.getSpreadsheetTimeZone()||'Europe/Moscow','yyyy-MM-dd');
 const grid=sh&&sh.getLastRow()<=6000&&sh.getLastColumn()>=11?sh.getRange(1,1,sh.getLastRow(),11).getDisplayValues():[];
 return q34VmrManualProject_(ctx,grid,mapping,hours,today,internal);
}
function q34VmrManualRoute_(req){
 try{
   if(req?.action!=='q34_vmr_manual_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
   const props=PropertiesService.getScriptProperties();
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   const ss=ss_(),first=q34VmrScope_(ss,req.token);if(first.error)return {error:first.error};
   const f=q34VmrFingerprint_(first),out=q34VmrManualRead_(ss,first);
   if(!out)return {error:'source_unavailable'};
   const second=q34VmrScope_(ss,req.token);if(second.error)return {error:second.error};
   if(f!==q34VmrFingerprint_(second))return {error:'scope_changed'};
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   if(JSON.stringify(out)!==JSON.stringify(q34VmrManualRead_(ss,second)))return {error:'source_changed'};
   const last=q34VmrScope_(ss,req.token);if(last.error)return {error:last.error};
   if(f!==q34VmrFingerprint_(last))return {error:'scope_changed'};
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   return {ok:true,format:'q34-vmr-manual-v1',period:first.period,...out,canSend:false};
 }catch(e){return {error:'source_unavailable'};}
}
// v58g3: scoped, versioned manual VMR write candidate. No production notifications.
function q34VmrWriteTarget_(ctx,mapping,hours,req,today){
 const fail=error=>({error});
 if(!ctx?.user||ctx.user.manager!==true||!['ТМ','РТТ','УТТ'].includes(ctx.user.roleTitle)||ctx.period!=='2026-12')return fail('forbidden');
 if(typeof req?.requestId!=='string'||!/^([a-f0-9]{32})$/.test(req.requestId)||!Number.isSafeInteger(req.revision)||req.revision<0)return fail('bad_request');
 if(typeof req.code!=='string'||!req.code.trim()||typeof req.targetKey!=='string')return fail('bad_target');
 if(typeof req.date!=='string'||!/^\d{2}\.\d{2}\.\d{4}$/.test(req.date)||q34VmrDate_(today)!==today)return fail('bad_date');
 const date=q34VmrDate_(req.date);
 if(!date||!date.startsWith('2026-12-')||date>today)return fail('bad_date');
 const index=q34Territory_(mapping,ctx.access);
 if(!index.valid)return fail('scope_unavailable');
 const matches=ctx.shops.filter(s=>s.code===req.code&&s.owner===ctx.owner.key&&index.shops.some(v=>v.key===s.key&&v.code===s.code&&v.brand===s.brand&&v.owner===s.owner));
 if(matches.length!==1)return fail('bad_target');
 const shop=matches[0];
 const target=ctx.access.filter(u=>u.key===req.targetKey&&norm_(u.name)===u.key);
 let recipient=null;
 if(req.targetKey){
   if(target.length!==1||target[0].key===ctx.user.key)return fail('bad_target');
   recipient=target[0];
   const a=recipient.manager===true&&recipient.roleTitle==='ТМ'?{shops:index.shops.filter(s=>s.owner===recipient.key)}:q34PersonalScope_(recipient,ctx.access,index,mapping,hours);
   if(!a?.shops.some(s=>s.code===shop.code&&s.key===shop.key&&s.owner===shop.owner))return fail('bad_target');
 }else if(ctx.user.roleTitle==='ТМ')return fail('bad_target');
 const result=q34VmrManualScore_(req.answers);
 if(!result)return fail('bad_value');
 const comment=typeof req.comment==='string'?req.comment.trim():'';
 if(comment.length<3||comment.length>1000)return fail('bad_comment');
 const scen=typeof req.scen==='string'?req.scen.trim():'',act=typeof req.act==='string'?req.act.trim():'';
 if(scen.length>80||act.length>500)return fail('bad_request');
 const img=req.img===undefined?'':req.img;
 if(typeof img!=='string'||img&&(img.length>45000||!/^data:image\/(?:jpeg|png|webp);base64,(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(img)||img.endsWith(',')))return fail('bad_image');
 // Delivery is a separate future operation; intent is restricted to the verified recipient.
 return {author:{key:ctx.user.key,name:ctx.user.name,role:ctx.user.roleTitle},shop:{key:shop.key,name:shop.name,code:shop.code,owner:shop.owner},recipient:recipient?{key:recipient.key,name:recipient.name}:null,date:req.date,score:result.score,answers:result.answers,comment,scen,act,img,requestId:req.requestId,revision:req.revision};
}
function q34VmrWriteHash_(target){
 const {requestId,revision,...payload}=target;
 return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify(payload)).map(b=>('0'+((b+256)%256).toString(16)).slice(-2)).join('');
}
function q34VmrWritePlan_(grid,target,when,newId){
 const fail=error=>({error});
 if(!target||target.error)return fail('bad_target');
 if(!Array.isArray(grid)||!grid.every(Array.isArray)||grid[0]?.slice(0,11).map(kpiHeaderKey_).join('|')!==MANUAL_VMR_HEAD.map(kpiHeaderKey_).join('|'))return fail('schema_unavailable');
 const hash=q34VmrWriteHash_(target),body=grid.slice(1),ids=new Set(),matches=[];
 const duplicates=[];
 for(let i=0;i<body.length;i++){
   const r=body[i],id=String(r[0]??'');
   if(id){if(ids.has(id))return fail('state_invalid');ids.add(id);}
   if(String(r[1])!==target.author.key)continue;
   let m;try{m=JSON.parse(String(r[7]??''));}catch(e){return fail('state_invalid');}
   if(!m||typeof m!=='object'||Array.isArray(m))return fail('state_invalid');
   const tuple=String(r[5])===target.date&&norm_(r[4])===target.shop.key&&norm_(m.fio)===norm_(target.recipient?.name)&&String(m.targetKey??'')===(target.recipient?.key||'');
   const receipts=m.q34?.receipts;
   if(m.q34&&(!Array.isArray(receipts)||!Number.isSafeInteger(m.q34.revision)||m.q34.revision<1||receipts.length!==m.q34.revision||receipts.length>40||new Set(receipts.map(x=>x.id)).size!==receipts.length||receipts.some((x,j)=>!x||!/^([a-f0-9]{32})$/.test(x.id)||!/^([a-f0-9]{64})$/.test(x.hash)||x.revision!==j+1)))return fail('state_invalid');
   const previous=Array.isArray(receipts)?receipts.find(x=>x.id===target.requestId):null;
   if(previous){
     if(!tuple||m.q34.code!==target.shop.code||m.q34.owner!==target.shop.owner||previous.hash!==hash)return fail('request_conflict');
     duplicates.push(previous.revision);
   }
   if(manualVmrRequestIds_(r[7]).includes(target.requestId))return fail('request_conflict');
   if(tuple)matches.push({row:i+2,r,m});
   // Legacy target without stored key cannot be silently overwritten or duplicated.
   else if(String(r[5])===target.date&&norm_(r[4])===target.shop.key&&norm_(m.fio)===norm_(target.recipient?.name))return fail('legacy_review_required');
 }
 if(matches.length>1||duplicates.length>1)return fail('state_invalid');
 const prev=matches[0],old=prev?.m.q34;
 if(prev&&(!old||old.code!==target.shop.code||old.owner!==target.shop.owner||String(prev.r[2])!==target.author.name||String(prev.r[3])!==target.author.role))return fail('legacy_review_required');
 if(duplicates.length===1)return {duplicate:true,revision:duplicates[0]};
 if((old?.revision||0)!==target.revision)return fail('revision_conflict');
 if((old?.revision||0)>=40)return fail('history_full');
 const id=prev?String(prev.r[0]):newId;
 if(!id||(!prev&&ids.has(id)))return fail('state_invalid');
 const revision=target.revision+1;
 const receipts=[...(old?.receipts||[]),{id:target.requestId,hash,revision}];
 const meta={scen:target.scen,fio:target.recipient?.name||'',act:target.act,answers:target.answers,targetKey:target.recipient?.key||'',q34:{revision,code:target.shop.code,owner:target.shop.owner,receipts,notificationStatus:'pending_review'}};
 const values=[id,target.author.key,target.author.name,target.author.role,target.shop.name,target.date,String(target.score),JSON.stringify(meta),target.comment,when,target.img].map(safeCell_);
 return {row:prev?.row||grid.length+1,values,revision,duplicate:false};
}
function q34VmrWriteRead_(ss,ctx,req){
 const book=SpreadsheetApp.openById(ctx.bookId),mapping=rutFreshGrid_(book,'Сопоставления',true),hours=q34TeamHoursRead_(book);
 const today=Utilities.formatDate(new Date(),ss.getSpreadsheetTimeZone()||'Europe/Moscow','yyyy-MM-dd');
 return q34VmrWriteTarget_(ctx,mapping,hours,req,today);
}
function q34VmrManualSave_(req){
 const fail=error=>({error});
 let lock=null,held=false,written=false;
 try{
   if(req?.action!=='q34_vmr_manual_save'||typeof req.token!=='string'||!req.token)return fail('auth');
   const props=PropertiesService.getScriptProperties(),enabled=()=>props.getProperty('Q34_GUEST_ENABLED')==='1'&&props.getProperty('Q34_VMR_WRITE_ENABLED')==='1';
   if(!enabled())return fail('feature_disabled');
   const ss=ss_(),first=q34VmrScope_(ss,req.token);if(first.error)return fail(first.error);
   const target=q34VmrWriteRead_(ss,first,req);if(target.error)return target;
   lock=LockService.getScriptLock();if(!lock.tryLock(10000))return fail('busy');held=true;
   const second=q34VmrScope_(ss,req.token);if(second.error)return fail(second.error);
   if(!enabled())return fail('feature_disabled');
   if(q34VmrFingerprint_(first)!==q34VmrFingerprint_(second)||JSON.stringify(target)!==JSON.stringify(q34VmrWriteRead_(ss,second,req)))return fail('scope_changed');
   const sh=ss.getSheetByName(CONFIG.SHEET_MANUAL_VMR);
   if(!sh||sh.getLastRow()<1||sh.getLastRow()>6000||sh.getLastColumn()<11)return fail('schema_unavailable');
   const read=()=>sh.getRange(1,1,sh.getLastRow(),11).getDisplayValues(),grid=read();
   const plan=q34VmrWritePlan_(grid,target,Utilities.formatDate(new Date(),'Europe/Moscow','dd.MM.yyyy HH:mm'),Utilities.getUuid());
   if(plan.error)return plan;
   const last=q34VmrScope_(ss,req.token);if(last.error)return fail(last.error);
   if(!enabled())return fail('feature_disabled');
   if(q34VmrFingerprint_(second)!==q34VmrFingerprint_(last)||JSON.stringify(target)!==JSON.stringify(q34VmrWriteRead_(ss,last,req)))return fail('scope_changed');
   if(JSON.stringify(grid)!==JSON.stringify(read()))return fail('source_changed');
   if(!plan.duplicate){
     written=true;
     sh.getRange(plan.row,1,1,11).setNumberFormat('@').setValues([plan.values]);
     SpreadsheetApp.flush();
     cacheDrop_('manual:vmr');cacheDrop_('manual:vmr:snapshot');
   }
   return {ok:true,duplicate:plan.duplicate,revision:plan.revision,bonusEligible:false,notificationStatus:'pending_review'};
 }catch(e){return fail(written?'write_status_unknown':'source_unavailable');}
 finally{if(held)lock.releaseLock();}
}
// v58g4: coaching assignments from verified, scoped review snapshots.
function q34VmrCoachHash_(value){
 return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify(value)).map(b=>('0'+((b+256)%256).toString(16)).slice(-2)).join('');
}
function q34VmrCoachEligible_(r){
 const keys=r.source==='manual'?MANUAL_VMR_SCORED:r.source==='official'?VMR_COACH_OFFICIAL_KEYS_.filter(k=>k!=='6.3'&&k!=='12'):[];
 return Number.isFinite(r.score)&&r.score<80?keys.filter(k=>r.answers?.[k]===0):[];
}
function q34VmrCoachCompare_(entry,rows){
 // Same employee, exact shop and later date; day-level sources cannot establish
 // order inside one day. Never mark an ambiguous/missing criterion as passed.
 const after=entry.since>entry.baseDate?entry.since:entry.baseDate;
 const candidates=rows.filter(r=>r.targetKey===entry.target&&r.code===entry.code&&r.reviewRef!==entry.ref&&r.date>after).sort((a,b)=>a.date.localeCompare(b.date));
 if(!candidates.length)return {status:'awaiting_review',next:null};
 const day=candidates[0].date,first=candidates.filter(r=>r.date===day);
 const same=first.filter(r=>r.source===entry.source),chosen=same.length?same:first;
 if(chosen.length!==1)return {status:'ambiguous',next:{date:day}};
 const r=chosen[0],value=r.answers?.[entry.criterion],answer=value===0||value===1?value:null;
 return {status:answer===1?'criterion_passed':answer===0?'criterion_failed':'criterion_unknown',next:{date:r.date,source:r.source,score:r.score,criterionAnswer:answer}};
}
function q34VmrCoachProject_(ctx,rows,entries,today){
 if(!ctx?.user||!ctx.owner||ctx.period!=='2026-12'||q34VmrDate_(today)!==today||!Array.isArray(rows)||!Array.isArray(entries))return null;
 const shops=new Map(ctx.shops.filter(s=>s.code&&s.owner===ctx.owner.key).map(s=>[s.code,s]));
 const own=rows.filter(r=>shops.get(r.code)?.name===r.shop&&typeof r.reviewRef==='string'&&/^[a-f0-9]{64}$/.test(r.reviewRef)&&typeof r.targetKey==='string'&&r.targetKey&&(!ctx.user.manager?r.targetKey===ctx.user.key:true));
 const refs=new Map();for(const r of own)refs.set(r.reviewRef,(refs.get(r.reviewRef)||0)+1);
 const valid=own.filter(r=>refs.get(r.reviewRef)===1);
 const candidates=ctx.user.manager===true?valid.filter(r=>q34VmrCoachEligible_(r).length).map(r=>({reviewRef:r.reviewRef,source:r.source,date:r.date,shop:r.shop,code:r.code,person:r.name||r.recipient,score:r.score,criteria:q34VmrCoachEligible_(r)})):[];
 const items=[];
 for(const e of entries){
   if(e?.q34Version!==1||typeof e.id!=='string'||entries.filter(x=>x?.id===e.id).length!==1||e.owner!==ctx.owner.key||shops.get(e.code)?.name!==e.tt||(!ctx.user.manager&&e.target!==ctx.user.key))continue;
   const base=valid.find(r=>r.reviewRef===e.ref&&r.targetKey===e.target&&r.code===e.code&&r.source===e.source&&r.date===e.baseDate&&r.score===e.score);
   if(!base||!q34VmrCoachEligible_(base).includes(e.criterion)||typeof e.text!=='string'||e.text.length<5||e.text.length>600||q34VmrDate_(e.since)!==e.since||e.since<e.baseDate||e.since>today)continue;
   items.push({id:e.id,person:base.name||base.recipient,shop:e.tt,code:e.code,criterion:e.criterion,text:e.text,source:e.source,baseDate:e.baseDate,score:e.score,since:e.since,...q34VmrCoachCompare_(e,own)});
 }
 return {format:'q34-vmr-coach-v1',period:ctx.period,candidates,items:items.slice(-100).reverse(),truncated:items.length>100,incomplete:true,bonusEligible:false};
}
function q34VmrCoachPlan_(ctx,rows,entries,req,today,newId){
 if(ctx?.user?.manager!==true||!['ТМ','РТТ','УТТ'].includes(ctx.user.roleTitle))return {error:'forbidden'};
 if(typeof req.reviewRef!=='string'||!/^[a-f0-9]{64}$/.test(req.reviewRef)||typeof req.criterion!=='string'||typeof req.text!=='string')return {error:'bad_review'};
 const text=req.text.trim();if(text.length<5||text.length>600)return {error:'bad_text'};
 const project=q34VmrCoachProject_(ctx,rows,entries,today),candidate=project?.candidates.find(r=>r.reviewRef===req.reviewRef);
 if(!candidate)return {error:'bad_review'};
 if(!candidate.criteria.includes(req.criterion))return {error:'bad_criterion'};
 const base=rows.find(r=>r.reviewRef===candidate.reviewRef);
 const old=entries.filter(e=>e?.ref===base.reviewRef&&e.target===base.targetKey&&e.criterion===req.criterion);
 if(old.length>1)return {error:'state_invalid'};
 if(old.length){
   const e=old[0];
   if(e.q34Version!==1||e.owner!==ctx.owner.key||e.code!==base.code||e.by!==ctx.user.key||e.text!==text)return {error:'already_assigned'};
   return {duplicate:true,id:e.id};
 }
 if(!newId||entries.some(e=>e?.id===newId))return {error:'state_invalid'};
 return {duplicate:false,entry:{q34Version:1,id:newId,ref:base.reviewRef,tt:base.shop,code:base.code,owner:ctx.owner.key,source:base.source,person:base.name||base.recipient,target:base.targetKey,criterion:req.criterion,text,by:ctx.user.key,since:today,baseDate:base.date,score:base.score,notificationStatus:'pending_review'}};
}
function q34VmrCoachRead_(ss,ctx){
 const official=q34VmrRead_(ss,ctx,true),manual=q34VmrManualRead_(ss,ctx,true);
 if(!official.out||!manual)return null;
 const book=SpreadsheetApp.openById(ctx.bookId),mapping=rutFreshGrid_(book,'Сопоставления',true),hours=q34TeamHoursRead_(book),index=q34Territory_(mapping,ctx.access);
 if(!index.valid)return null;
 // For assignments and follow-up checks, confirm the employee's current shop,
 // not just the territory stamped on an old questionnaire.
 const scopes=new Map(),rows=[...official.out.rows,...manual.rows].filter(r=>{
   if(!r.targetKey)return false;
   if(!scopes.has(r.targetKey)){
     const people=ctx.access.filter(u=>u.key===r.targetKey);
     const u=people.length===1?people[0]:null;
     scopes.set(r.targetKey,u?.roleTitle==='ТМ'&&u.manager===true?{shops:index.shops.filter(s=>s.owner===u.key)}:u?q34PersonalScope_(u,ctx.access,index,mapping,hours):null);
   }
   return scopes.get(r.targetKey)?.shops.some(s=>s.code===r.code&&s.name===r.shop&&s.owner===ctx.owner.key)===true;
 });
 const sh=ss.getSheetByName(VMR_COACH_SHEET_);
 let entries=[],grid=[];
 if(sh){
   if(sh.getLastRow()<1||sh.getLastRow()>6000)return null;
   grid=sh.getRange(1,1,sh.getLastRow(),1).getDisplayValues();
   if(grid[0]?.[0]!=='Действие · JSON')return null;
   try{entries=grid.slice(1).map(r=>JSON.parse(r[0]));}catch(e){return null;}
 }
 const today=Utilities.formatDate(new Date(),ss.getSpreadsheetTimeZone()||'Europe/Moscow','yyyy-MM-dd');
 const noticeEntries=entries.filter(e=>{
   if(e?.q34Version!==1||typeof e.by!=='string'||e.by===e.target)return false;
   const authors=ctx.access.filter(u=>u.key===e.by&&u.manager===true&&['ТМ','РТТ','УТТ'].includes(u.roleTitle));
   if(authors.length!==1||ctx.access.filter(u=>u.key===e.by).length!==1)return false;
   const u=authors[0],scope=u.roleTitle==='ТМ'?{shops:index.shops.filter(s=>s.owner===u.key)}:q34PersonalScope_(u,ctx.access,index,mapping,hours);
   return scope?.shops.some(s=>s.code===e.code&&s.name===e.tt&&s.owner===e.owner)===true;
 });
 return {rows,entries,grid,today,officialId:official.id,officialSource:official.source,noticeEntries};
}
function q34VmrCoachRoute_(req){
 let lock=null,held=false,written=false;
 try{
   if(!['q34_vmr_coach_get','q34_vmr_coach_assign'].includes(req?.action)||typeof req.token!=='string'||!req.token)return {error:'auth'};
   const write=req.action==='q34_vmr_coach_assign',props=PropertiesService.getScriptProperties(),enabled=()=>props.getProperty('Q34_GUEST_ENABLED')==='1'&&(!write||props.getProperty('Q34_VMR_COACH_WRITE_ENABLED')==='1');
   if(!enabled())return {error:'feature_disabled'};
   const ss=ss_(),first=q34VmrScope_(ss,req.token);if(first.error)return {error:first.error};
   if(write&&first.user.manager!==true)return {error:'forbidden'};
   const fingerprint=q34VmrFingerprint_(first);
   if(write){lock=LockService.getScriptLock();if(!lock.tryLock(10000))return {error:'busy'};held=true;}
   const read=q34VmrCoachRead_(ss,first);if(!read)return {error:'source_unavailable'};
   const second=q34VmrScope_(ss,req.token);if(second.error)return {error:second.error};
   if(!enabled())return {error:'feature_disabled'};
   if(fingerprint!==q34VmrFingerprint_(second))return {error:'scope_changed'};
   if(JSON.stringify(read)!==JSON.stringify(q34VmrCoachRead_(ss,second)))return {error:'source_changed'};
   const last=q34VmrScope_(ss,req.token);if(last.error)return {error:last.error};
   if(!enabled())return {error:'feature_disabled'};
   if(fingerprint!==q34VmrFingerprint_(last))return {error:'scope_changed'};
   if(!write)return {ok:true,...q34VmrCoachProject_(last,read.rows,read.entries,read.today)};
   const plan=q34VmrCoachPlan_(last,read.rows,read.entries,req,read.today,Utilities.getUuid());if(plan.error)return plan;
   if(!plan.duplicate){
     const sh=ss.getSheetByName(VMR_COACH_SHEET_);
     if(!sh||!read.grid.length||sh.getLastRow()!==read.grid.length||JSON.stringify(sh.getRange(1,1,sh.getLastRow(),1).getDisplayValues())!==JSON.stringify(read.grid))return {error:'source_changed'};
     written=true;sh.getRange(sh.getLastRow()+1,1,1,1).setNumberFormat('@').setValues([[JSON.stringify(plan.entry)]]);SpreadsheetApp.flush();
   }
   return {ok:true,duplicate:plan.duplicate,id:plan.duplicate?plan.id:plan.entry.id,notificationStatus:'pending_review',bonusEligible:false};
 }catch(e){return {error:written?'write_status_unknown':'source_unavailable'};}
 finally{if(held)lock.releaseLock();}
}
// v58g5: current, recipient-scoped VMR event inbox. No push dispatch or delivery claim.
function q34VmrNoticeMeta_(meta,id,author,target,at,today){
 const q=meta?.q34,receipts=q?.receipts;
 if(q?.notificationStatus!=='pending_review'||!Number.isSafeInteger(q.revision)||q.revision<1||q.revision>40||!Array.isArray(receipts)||receipts.length!==q.revision||new Set(receipts.map(r=>r?.id)).size!==receipts.length||receipts.some((r,i)=>!r||!(/^[a-f0-9]{32}$/).test(r.id)||!(/^[a-f0-9]{64}$/).test(r.hash)||r.revision!==i+1))return null;
 const stamp=String(at??''),m=/^(\d{2})\.(\d{2})\.(\d{4}) ([01]\d|2[0-3]):([0-5]\d)$/.exec(stamp);
 if(!m)return null;
 const day=q34VmrDate_(m[1]+'.'+m[2]+'.'+m[3]);
 if(!day||!day.startsWith('2026-12-')||day>today)return null;
 return {ref:q34VmrCoachHash_(['manual_notice',q.owner,q.code,id]),revision:q.revision,author,target,day,at:day+'T'+m[4]+':'+m[5]+':00'};
}
function q34VmrInboxProject_(ctx,manual,coach,today){
 if(!ctx?.user||!ctx.owner||ctx.period!=='2026-12'||q34VmrDate_(today)!==today||!today.startsWith('2026-12-'))return null;
 const u=ctx.user,shops=new Map(ctx.shops.filter(s=>s.code&&s.owner===ctx.owner.key).map(s=>[s.code,s]));
 const isTm=u.manager===true&&u.roleTitle==='ТМ',isRut=u.manager===true&&['РТТ','УТТ'].includes(u.roleTitle);
 const events=[],digest=new Map();
 const add=(kind,ref,day,at,revision,title,text)=>events.push({id:q34VmrCoachHash_(['vmr_inbox_v1',u.key,kind,ref]),kind,day,at,revision,title,text,tab:'vmr',delivery:'in_app_only'});
 const rows=Array.isArray(manual?.rows)?manual.rows:[];
 const notices=rows.filter(r=>r.notice&&shops.get(r.code)?.name===r.shop&&typeof r.notice.ref==='string'&&/^[a-f0-9]{64}$/.test(r.notice.ref));
 for(const r of notices){
   const n=r.notice;
   if(notices.filter(x=>x.notice.ref===n.ref).length!==1||q34VmrDate_(n.day)!==n.day||n.day>today||!Number.isSafeInteger(n.revision)||n.revision<1||n.revision>40)continue;
   if(n.target===u.key&&r.received===true&&n.author!==u.key)add('manual_received',n.ref,n.day,n.at,n.revision,'Ручной замер ВМР','Откройте анкету в разделе ВМР.');
   else if(isRut&&n.author!==u.key&&Number.isFinite(r.score)&&r.score<80)add('manual_alert',n.ref,n.day,n.at,n.revision,'Ручной замер ВМР: требуется разбор','Откройте раздел ВМР.');
   // Latest confirmed version only. Previous-day summary is derived, not sent.
   if(n.day<today&&(isTm||isRut&&n.target!==u.key&&Number.isFinite(r.score)&&r.score<80)){
     if(!digest.has(n.day))digest.set(n.day,new Set());
     digest.get(n.day).add(n.ref);
   }
 }
 for(const [day,refs] of digest)add('manual_digest',day,day,day+'T23:59:59',null,'Сводка ручных замеров ВМР','Замеров за день: '+refs.size+'. Откройте раздел ВМР.');
 const project=coach&&q34VmrCoachProject_(ctx,coach.rows,coach.entries,today);
 if(project&&Array.isArray(coach.noticeEntries)){
   const visible=new Set(project.items.map(e=>e.id));
   for(const e of coach.noticeEntries){
     if(e?.q34Version!==1||e.owner!==ctx.owner.key||e.target!==u.key||e.by===u.key||!visible.has(e.id)||coach.noticeEntries.filter(x=>x?.id===e.id).length!==1||q34VmrDate_(e.since)!==e.since||e.since>today)continue;
     add('coach_assigned',q34VmrCoachHash_(['coach_notice',e.owner,e.code,e.id]),e.since,e.since+'T00:00:00',null,'Назначена отработка ВМР','Откройте раздел ВМР для просмотра задания.');
   }
 }
 const unique=events.filter(e=>events.filter(v=>v.id===e.id).length===1).sort((a,b)=>b.at.localeCompare(a.at)||a.id.localeCompare(b.id));
 return {ok:true,format:'q34-vmr-inbox-v1',period:ctx.period,items:unique.slice(0,40),truncated:unique.length>40,incomplete:true,manualStatus:manual?.sourceStatus||'unavailable',coachingStatus:project?'partial_observed':'unavailable',pushDelivered:false,bonusEligible:false};
}
function q34VmrInboxRead_(ss,ctx){
 const manual=q34VmrManualRead_(ss,ctx,true),coach=q34VmrCoachRead_(ss,ctx);
 const today=Utilities.formatDate(new Date(),ss.getSpreadsheetTimeZone()||'Europe/Moscow','yyyy-MM-dd');
 return q34VmrInboxProject_(ctx,manual,coach,today);
}
function q34VmrInboxRoute_(req){
 try{
   if(req?.action!=='q34_vmr_inbox_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
   const props=PropertiesService.getScriptProperties(),enabled=()=>props.getProperty('Q34_GUEST_ENABLED')==='1'&&props.getProperty('Q34_VMR_INBOX_ENABLED')==='1';
   if(!enabled())return {error:'feature_disabled'};
   const ss=ss_(),first=q34VmrScope_(ss,req.token);if(first.error)return {error:first.error};
   const f=q34VmrFingerprint_(first),out=q34VmrInboxRead_(ss,first);if(!out)return {error:'source_unavailable'};
   const second=q34VmrScope_(ss,req.token);if(second.error)return {error:second.error};
   if(!enabled())return {error:'feature_disabled'};
   if(f!==q34VmrFingerprint_(second))return {error:'scope_changed'};
   if(JSON.stringify(out)!==JSON.stringify(q34VmrInboxRead_(ss,second)))return {error:'source_changed'};
   const last=q34VmrScope_(ss,req.token);if(last.error)return {error:last.error};
   if(!enabled())return {error:'feature_disabled'};
   if(f!==q34VmrFingerprint_(last))return {error:'scope_changed'};
   return out;
 }catch(e){return {error:'source_unavailable'};}
}
// v58g6: separate official monthly store coverage from filtered learning analytics.
function q34VmrCoverage_(ctx,grid,today){
 const fail={state:'unavailable',ratio:null,payrollConfirmed:false,manualIncluded:false};
 if(ctx?.user?.roleTitle!=='ТМ'||ctx.user.manager!==true||ctx.period!=='2026-12'||q34VmrDate_(today)!==today||!today.startsWith('2026-12'))return null;
 const h=q34VmrHeader_(grid);
 if(!h||!Array.isArray(ctx.shops)||!ctx.shops.length||ctx.shops.some(s=>!s.code||s.owner!==ctx.user.key)||new Set(ctx.shops.map(s=>s.code)).size!==ctx.shops.length)return fail;
 const shops=new Map(ctx.shops.map(s=>[s.key,{name:s.name,code:s.code,count:0,sum:0}]));
 const c=h.columns,seen=new Set();let uncertain=false,lastCheck=null;
 for(const r of grid.slice(h.row+1)){
   const name=norm_(r[c.tt]),owner=norm_(r[c.tm]),shop=shops.get(name);
   if(!name&&!owner&&!String(r[c.score]??'').trim()&&!String(r[c.date]??'').trim())continue;
   const owners=ctx.access.filter(u=>u.manager===true&&u.roleTitle==='ТМ'&&(u.key===owner||(!owner.includes(' ')&&u.key.split(' ')[0]===owner)));
   const own=owners.length===1&&owners[0].key===ctx.user.key;
   const date=q34VmrDate_(r[c.date]);
   if(date&&!date.startsWith('2026-12-'))continue;
   if(date&&date>today)continue;
   if(!shop&&!own)continue;
   if(!shop||!own||!date){uncertain=true;continue;}
   const raw=String(r[c.score]??'').trim().replace(/\s*%$/,'').replace(',','.');
   const score=/^\d+(?:\.\d+)?$/.test(raw)?Number(raw):NaN;
   if(!Number.isFinite(score)||score<0||score>100){uncertain=true;continue;}
   // Duplicate identities cannot prove two independent checks. Do not silently drop one
   // and certify payroll. Employee roster is not the denominator of store coverage.
   const identity=JSON.stringify([shop.code,date,norm_(r[c.fio]),String(r[c.scene]??'').trim(),score]);
   if(seen.has(identity)){uncertain=true;continue;}seen.add(identity);
   shop.count++;shop.sum+=score;if(!lastCheck||date>lastCheck)lastCheck=date;
 }
 const stores=[...shops.values()].map(s=>({name:s.name,code:s.code,count:s.count,average:s.count?s.sum/s.count:null,passed:s.count?s.sum+1e-10>=80*s.count:false}));
 const total=stores.length,measured=stores.filter(s=>s.count>0).length,passed=stores.filter(s=>s.passed).length;
 return {state:uncertain?'identity_unconfirmed':measured?'provisional':'no_checks',total,measured,passed,stores,lastCheck,ratio:!uncertain&&measured?passed/total:null,period:ctx.period,payrollConfirmed:false,manualIncluded:false};
}
function q34VmrAnalytics_(ctx,official,manual,filter,today){
 if(!ctx?.user||!ctx.owner||ctx.period!=='2026-12'||q34VmrDate_(today)!==today||!today.startsWith('2026-12'))return null;
 const f=filter??{};
 if(typeof f!=='object'||Array.isArray(f)||Object.keys(f).some(k=>!['source','codes','from','to','person','quality'].includes(k)))return {error:'bad_filter'};
 if(f.source!==undefined&&!['all','official','manual'].includes(f.source)||f.quality!==undefined&&!['all','pass','low'].includes(f.quality))return {error:'bad_filter'};
 const allowed=new Map(ctx.shops.filter(s=>s.code&&s.owner===ctx.owner.key).map(s=>[s.code,s]));
 if(f.codes!==undefined&&(!Array.isArray(f.codes)||f.codes.length>allowed.size||new Set(f.codes).size!==f.codes.length||f.codes.some(c=>typeof c!=='string'||!allowed.has(c))))return {error:'bad_filter'};
 if(f.person!==undefined&&(typeof f.person!=='string'||f.person.length>160))return {error:'bad_filter'};
 for(const v of [f.from,f.to])if(v!==undefined&&(q34VmrDate_(v)!==v||!v.startsWith('2026-12-')||v>today))return {error:'bad_filter'};
 if(f.from&&f.to&&f.from>f.to)return {error:'bad_filter'};
 const rows=[...(official?.rows||[]),...(manual?.rows||[])].filter(r=>allowed.get(r.code)?.name===r.shop&&['official','manual'].includes(r.source)&&Number.isFinite(r.score)&&r.score>=0&&r.score<=(r.source==='manual'?107:100)&&q34VmrDate_(r.date)===r.date&&r.date.startsWith('2026-12-')&&r.date<=today);
 const person=r=>r.source==='official'?r.name:r.recipient;
 const visible=rows.filter(r=>ctx.user.manager===true||norm_(person(r))===ctx.user.key);
 if(f.person&&f.person!=='all'&&!visible.some(r=>person(r)===f.person))return {error:'bad_filter'};
 const selected=visible.filter(r=>(!f.source||f.source==='all'||r.source===f.source)&&(!f.codes?.length||f.codes.includes(r.code))&&(!f.from||r.date>=f.from)&&(!f.to||r.date<=f.to)&&(!f.person||f.person==='all'||person(r)===f.person)&&(!f.quality||f.quality==='all'||(f.quality==='pass'?r.score>=80:r.score<80)));
 const stats=list=>{
   const n=list.length,sum=list.reduce((a,r)=>a+r.score,0);
   return {count:n,average:n?sum/n:null,passed:list.filter(r=>r.score>=80).length,below:list.filter(r=>r.score<80).length};
 };
 const criteria={};
 for(const k of VMR_COACH_OFFICIAL_KEYS_){
   const known=selected.filter(r=>r.answers?.[k]===0||r.answers?.[k]===1);
   const passed=known.filter(r=>r.answers[k]===1).length;
   criteria[k]={count:known.length,passed,rate:known.length?passed/known.length*100:null};
 }
 return {format:'q34-vmr-analytics-v1',period:ctx.period,filter:f,total:stats(selected),official:stats(selected.filter(r=>r.source==='official')),manual:stats(selected.filter(r=>r.source==='manual')),shops:[...allowed.values()].filter(s=>!f.codes?.length||f.codes.includes(s.code)).map(s=>({name:s.name,code:s.code,...stats(selected.filter(r=>r.code===s.code))})),criteria,days:[...new Set(selected.map(r=>r.date))].sort().map(date=>({date,...stats(selected.filter(r=>r.date===date))})),officialStatus:official?.sourceStatus||'unavailable',manualStatus:manual?.sourceStatus||'unavailable',incomplete:true,payrollConfirmed:false};
}
function q34VmrAnalyticsRead_(ss,ctx,filter){
 const official=q34VmrRead_(ss,ctx,'analytics'),manual=q34VmrManualRead_(ss,ctx);
 const today=Utilities.formatDate(new Date(),ss.getSpreadsheetTimeZone()||'Europe/Moscow','yyyy-MM-dd');
 const analytics=q34VmrAnalytics_(ctx,official.out,manual,filter,today);
 return {id:official.id,source:official.source,out:analytics?.error?analytics:analytics?{...analytics,coverage:official.coverage??null}:null};
}
function q34VmrAnalyticsRoute_(req){
 try{
   if(req?.action!=='q34_vmr_analytics_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
   const props=PropertiesService.getScriptProperties();
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   const ss=ss_(),first=q34VmrScope_(ss,req.token);if(first.error)return {error:first.error};
   const f=q34VmrFingerprint_(first),read=q34VmrAnalyticsRead_(ss,first,req.filter);
   if(!read.out)return {error:'source_unavailable'};if(read.out.error)return read.out;
   const second=q34VmrScope_(ss,req.token);if(second.error)return {error:second.error};
   if(f!==q34VmrFingerprint_(second))return {error:'scope_changed'};
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   if(JSON.stringify(read)!==JSON.stringify(q34VmrAnalyticsRead_(ss,second,req.filter)))return {error:'source_changed'};
   const last=q34VmrScope_(ss,req.token);if(last.error)return {error:last.error};
   if(f!==q34VmrFingerprint_(last))return {error:'scope_changed'};
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   return {ok:true,...read.out};
 }catch(e){return {error:'source_unavailable'};}
}

/* v58h1b: separate read-only candidate, no raw receipt identifiers or comments. */
function q34ReceiptStats_(list){
 const devices={};for(const type of ['smart','key','mixed','unknown']){
  const rows=list.filter(r=>r.type===type),eligible=rows.filter(r=>r.eligible),phones=eligible.reduce((n,r)=>n+r.phones,0),adds=eligible.reduce((n,r)=>n+r.adds,0),only=rows.filter(r=>r.phoneOnly).length;
  devices[type]={checks:rows.length,phoneOnly:only,phoneOnlyRate:type==='smart'&&rows.length?only/rows.length:null,attachment:type==='smart'?{eligibleChecks:eligible.length,smartphones:phones,addOns:adds,withoutQualifiedAddOns:eligible.filter(r=>!r.adds).length,itemsPerSmartphone:phones?adds/phones:null,penetration:eligible.length?eligible.filter(r=>r.adds>0).length/eligible.length:null}:null,promotion:type==='key'?{known:0,applied:null,missed:null,unknown:rows.length,rate:null}:null};
 }
 return devices;
}
function q34ReceiptWeek_(day){const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);}
function q34ReceiptAnalytics_(ctx,grid,filter,today,tz,collect){
 const header=['Группа','Номенклатура','Характеристика','ТМ','Торговая точка','Продавец','Номер чека','Дата время чека','Тип оплаты','Количество','Сумма'];
 if(!ctx?.user||!ctx.owner||ctx.period!=='2026-12'||!Array.isArray(ctx.shops)||!ctx.shops.length||!Array.isArray(ctx.access)||q34VmrDate_(today)!==today||!today.startsWith('2026-12-')||!Array.isArray(grid)||!Array.isArray(grid[0])||grid[0].slice(0,11).map(kpiHeaderKey_).join('|')!==header.map(kpiHeaderKey_).join('|'))return null;
 const shops=new Map(ctx.shops.map(x=>[x.key,x])),codes=new Set(ctx.shops.map(x=>x.code));
 if(shops.size!==ctx.shops.length||codes.size!==ctx.shops.length||ctx.shops.some(s=>!s.code||s.owner!==ctx.owner.key||norm_(s.name)!==s.key))return null;
 const f=filter??{};if(typeof f!=='object'||Array.isArray(f)||Object.keys(f).some(k=>!['codes','from','to','device','week','manager'].includes(k)))return {error:'bad_filter'};
 if(f.codes!==undefined&&(!Array.isArray(f.codes)||!f.codes.length||new Set(f.codes).size!==f.codes.length||f.codes.some(c=>!codes.has(c))))return {error:'bad_filter'};
 if(f.device!==undefined&&!['all','smart','key','mixed','unknown'].includes(f.device))return {error:'bad_filter'};
 for(const v of [f.from,f.to])if(v!==undefined&&(typeof v!=='string'||q34VmrDate_(v)!==v||!v.startsWith('2026-12-')||v>today))return {error:'bad_filter'};
 if(f.from&&f.to&&f.from>f.to)return {error:'bad_filter'};
 if(f.week!==undefined&&(typeof f.week!=='string'||q34VmrDate_(f.week)!==f.week||q34ReceiptWeek_(f.week)!==f.week||f.week<q34ReceiptWeek_('2026-12-01')||f.week>q34ReceiptWeek_(today)))return {error:'bad_filter'};
 const managers=Array.isArray(ctx.managers)?ctx.managers:[];
 if(f.manager!==undefined&&(ctx.user.roleTitle!=='ТМ'||typeof f.manager!=='string'||managers.filter(m=>m.key===f.manager).length!==1))return {error:'bad_filter'};
 const managerCodes=f.manager===undefined?null:new Set(managers.find(m=>m.key===f.manager).codes),selected=new Set((f.codes??[...codes]).filter(c=>!managerCodes||managerCodes.has(c)));
 if(!selected.size)return {error:'bad_filter'};
 const groups=new Map(),unresolved=new Set(),people=new Map(),owners=ctx.access.filter(u=>u.manager===true&&u.roleTitle==='ТМ'),seller=ctx.user.manager===false;
 const person=k=>{if(!people.has(k)){const m=ctx.access.filter(u=>u.key===k&&norm_(u.name)===k);people.set(k,m.length===1&&m[0].manager===false&&['СП','ПТТ'].includes(m[0].roleTitle));}return people.get(k);};
 const validId=v=>{const t=String(v??'').trim();return t.length>0&&t.length<=180&&!/^(?:#|nan$|null$|undefined$|[-–—]$)/i.test(t)?t:'';};
 const number=v=>receiptQualityNumber_(v)?Number(String(v).replace(/\s/g,'').replace(',','.')):NaN;
 const timestamp=v=>v instanceof Date&&Number.isFinite(v.getTime())?String(v.getTime()):String(v??'').trim().match(/^\d{1,2}\.\d{2}\.\d{4}\s+(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/)?.[0]??null;
 for(const x of grid.slice(1)){
  if(!Array.isArray(x))continue;
  const shop=shops.get(norm_(x[4]));if(!shop||!selected.has(shop.code))continue;
  const day=receiptQualityDate_(x[7],tz),id=validId(x[6]),p=norm_(x[5]);
  if(day&&(!day.startsWith('2026-12-')||day>today||f.from&&day<f.from||f.to&&day>f.to||f.week&&q34ReceiptWeek_(day)!==f.week))continue;
  if(!day||!id){if(!seller||p===ctx.user.key)unresolved.add(shop.code);continue;}
  const k=JSON.stringify([shop.code,day,id]);if(!groups.has(k))groups.set(k,{code:shop.code,day,people:new Set(),times:new Set(),lines:new Set(),parts:[],bad:false});
  const g=groups.get(k);g.people.add(p);
  const own=norm_(x[3]),m=owners.filter(u=>u.key===own||(!own.includes(' ')&&u.key.split(' ')[0]===own));
  const q=number(x[9]),money=number(x[10]),t=timestamp(x[7]),n=String(x[1]??'').trim(),line=JSON.stringify(x.slice(0,11));
  if(!t||!n||!person(p)||m.length!==1||m[0].key!==ctx.owner.key||!Number.isFinite(q)||!Number.isFinite(money)||q<0||money<0||g.lines.has(line)){g.bad=true;continue;}
  g.times.add(t);g.lines.add(line);g.parts.push({g:String(x[0]??'').trim(),n,q,k:money});
 }
 const rows=[];for(const g of groups.values()){
  if(seller&&!g.people.has(ctx.user.key))continue;
  if(g.bad||g.people.size!==1||g.times.size!==1){unresolved.add(g.code);continue;}
  const sold=g.parts.filter(r=>r.q>0||r.k>0),ph=sold.filter(r=>r.q>0&&attTaskPhone_(r));if(!ph.length)continue;
  const types=new Set(ph.map(receiptDashType_)),type=types.has('unknown')?'unknown':types.size===1?[...types][0]:'mixed';
  if(f.device&&f.device!=='all'&&f.device!==type)continue;
  const smartphones=type==='smart'?ph.filter(attIsPhone_):[],eligible=smartphones.length>0;
  const adds=eligible?sold.filter(r=>r.q>0&&Object.prototype.hasOwnProperty.call(ATT_.GROUPS,r.g)&&r.k/r.q>=ATT_.ITEM_MIN).reduce((n,r)=>n+r.q,0):0;
  const item={code:g.code,day:g.day,type,eligible,phones:smartphones.reduce((n,r)=>n+r.q,0),adds,phoneOnly:sold.every(r=>ph.includes(r))};
  rows.push(item);
  if(typeof collect==='function'&&item.phoneOnly)collect(item,g,ph);
 }
 return {format:'q34-receipt-analytics-v1',period:ctx.period,filter:f,sourceStatus:'partial_observed',promotionSource:false,promotionEvidence:q34ReceiptPromoEvidence_(),incomplete:true,total:q34ReceiptStats_(rows),shops:ctx.shops.filter(s=>selected.has(s.code)).map(s=>({name:s.name,code:s.code,sourceIssues:unresolved.has(s.code),devices:q34ReceiptStats_(rows.filter(r=>r.code===s.code))})),weeks:[...new Set(rows.map(r=>q34ReceiptWeek_(r.day)))].sort().map(week=>({week,devices:q34ReceiptStats_(rows.filter(r=>q34ReceiptWeek_(r.day)===week))})),managers:ctx.user.roleTitle==='ТМ'?managers.map(m=>({key:m.key,name:m.name,role:m.role,codes:m.codes.filter(c=>selected.has(c))})).filter(m=>m.codes.length):[],sourceIssues:unresolved.size>0};
}
function q34ReceiptScope_(ss,token){
 const ctx=q34VmrScope_(ss,token);if(ctx.error)return ctx;
 const managers=[];
 if(ctx.user.roleTitle==='ТМ'){
  const mapping=rutFreshGrid_(SpreadsheetApp.openById(ctx.bookId),'Сопоставления',true);
  for(const u of ctx.access.filter(u=>u.manager===true&&['РТТ','УТТ'].includes(u.roleTitle))){
   if(ctx.access.filter(x=>x.key===u.key).length!==1)continue;
   const a=rutAssignedSalons_(u,mapping);if(!a.valid)continue;
   const own=a.salons.map(s=>ctx.shops.find(x=>x.key===norm_(s.name)&&x.code&&x.code===s.code&&x.brand===s.brand));
   if(own.every(Boolean))managers.push({key:u.key,name:u.name,role:u.roleTitle,codes:own.map(s=>s.code).sort()});
  }
 }
 if(kpiSpreadsheetIdRaw_(ss)!==ctx.bookId)return {error:'scope_changed'};
 return {...ctx,managers:managers.sort((a,b)=>a.key.localeCompare(b.key))};
}
function q34ReceiptRead_(ss,ctx,filter){
 const sheets=ss.getSheets().filter(x=>norm_(x.getName())===norm_(RAW_.SHEET));if(sheets.length!==1)return null;
 const sh=sheets[0],n=sh.getLastRow(),tz=ss.getSpreadsheetTimeZone()||'Europe/Moscow';if(n<1||n>60000||sh.getLastColumn()<11)return null;
 const today=Utilities.formatDate(new Date(),tz,'yyyy-MM-dd'),grid=sh.getRange(1,1,n,11).getValues();
 const out=q34ReceiptAnalytics_(ctx,grid,filter,today,tz);
 const keys=new Set(ctx.shops.map(s=>s.key)),visible=grid.slice(1).filter(r=>keys.has(norm_(r[4]))&&(ctx.user.manager===true||norm_(r[5])===ctx.user.key));
 return {out,signature:q34VmrCoachHash_([today,tz,sh.getSheetId(),grid[0],visible])};
}
function q34ReceiptRoute_(req){
 try{
  if(req?.action!=='q34_receipt_analytics_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
  if(Object.keys(req).some(k=>!['action','token','filter'].includes(k)))return {error:'bad_filter'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>props.getProperty('Q34_GUEST_ENABLED')==='1'&&props.getProperty('Q34_RECEIPT_ENABLED')==='1';
  if(!enabled())return {error:'feature_disabled'};
  const ss=ss_(),first=q34ReceiptScope_(ss,req.token);if(first.error)return {error:first.error};
  const fingerprint=c=>JSON.stringify([q34VmrFingerprint_(c),c.managers]),f=fingerprint(first),read=q34ReceiptRead_(ss,first,req.filter);
  if(!read?.out)return {error:'source_unavailable'};if(read.out.error)return read.out;
  const second=q34ReceiptScope_(ss,req.token);if(second.error)return {error:second.error};
  if(f!==fingerprint(second))return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  if(JSON.stringify(read)!==JSON.stringify(q34ReceiptRead_(ss,second,req.filter)))return {error:'source_changed'};
  const last=q34ReceiptScope_(ss,req.token);if(last.error)return {error:last.error};
  if(f!==fingerprint(last))return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  return {ok:true,...read.out};
 }catch(e){return {error:'source_unavailable'};}
}


// v58h1c: read-only list of phone-only receipts; no journal assumptions or writes.
function q34ReceiptTaskHash_(secret,value){
 return Utilities.computeHmacSha256Signature(JSON.stringify(value),secret).map(b=>('0'+((b+256)%256).toString(16)).slice(-2)).join('');
}

// v58h1d: signed, append-only receipt review projection; no production writes.
const Q34_RECEIPT_JOURNAL_SHEET_='Q34 Журнал разбора чеков';
const Q34_RECEIPT_JOURNAL_HEAD_=['Событие JSON','Подпись'];
const Q34_RECEIPT_REASONS_=Object.freeze({promoUnaware:'Не знал про акцию',promoForgot:'Забыл про акцию',refuse:'Клиент отказался'});
function q34ReceiptJournalParse_(grid,secret){
 if(typeof secret!=='string'||secret.length<32||!Array.isArray(grid)||JSON.stringify(grid[0])!==JSON.stringify(Q34_RECEIPT_JOURNAL_HEAD_)||grid.length>60001)return null;
 const result=new Map(),hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 const str=(v,min,max)=>typeof v==='string'&&v===v.trim()&&v.length>=min&&v.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v);
 for(const line of grid.slice(1)){
  if(!Array.isArray(line)||line.length!==2)return null;
  if(line[0]===''&&line[1]==='')continue;
  if(typeof line[0]!=='string'||line[0].length>5000||!hex(line[1]))return null;
  let e;try{e=JSON.parse(line[0]);}catch(_){return null;}
  if(!Array.isArray(e)||e.length!==15||q34ReceiptTaskHash_(secret,e)!==line[1])return null;
  const [version,kind,ref,revision,owner,code,period,employee,actor,role,at,reason,comment,decision,evidence]=e;
  if(version!==1||!['comment','decision'].includes(kind)||!hex(ref)||!hex(revision)||!str(owner,1,160)||norm_(owner)!==owner||!str(employee,1,160)||norm_(employee)!==employee||!str(actor,1,160)||norm_(actor)!==actor||!str(code,1,160)||!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(period)||!['ТМ','РТТ','УТТ','СП','ПТТ'].includes(role)||typeof at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(at)||!Number.isFinite(Date.parse(at))||new Date(at).toISOString()!==at)return null;
  if(role==='ТМ'&&actor!==owner||['СП','ПТТ'].includes(role)&&actor!==employee)return null;
  const key=JSON.stringify([ref,revision]),prev=result.get(key);
  if(kind==='comment'){
   if(prev||!Object.prototype.hasOwnProperty.call(Q34_RECEIPT_REASONS_,reason)||!str(comment,3,500)||decision!==''||evidence!=='')return null;
   result.set(key,{comment:e,decision:null});
  }else{
   if(!prev||prev.decision||role!=='ТМ'||actor!==owner||reason!==''||comment!==''||!['closed','violation'].includes(decision)||!str(evidence,decision==='violation'?3:0,500)||at<prev.comment[10]||[4,5,6,7].some(i=>e[i]!==prev.comment[i]))return null;
   prev.decision=e;
  }
 }
 return result;
}
function q34ReceiptReview_(task,ctx,journal){
 const initial={...task,reviewStatus:'unknown',review:null,violationConfirmed:false};
 if(!(journal instanceof Map))return initial;
 const k=JSON.stringify([task.ref,task.revision]),entry=journal.get(k);
 if(!entry){
  const prefix=JSON.stringify([task.ref]).slice(0,-1)+',';
  const stale=[...journal.keys()].some(key=>key.startsWith(prefix));
  return {...initial,reviewStatus:stale?'stale':'no_current_comment'};
 }
 const c=entry.comment,d=entry.decision;
 if(c[4]!==ctx.owner.key||c[5]!==task.code||c[6]!==ctx.period||c[7]!==norm_(task.employee))return null;
 return {...initial,reviewStatus:d?d[13]:'review',violationConfirmed:d?.[13]==='violation',review:{reason:c[11],reasonLabel:Q34_RECEIPT_REASONS_[c[11]],comment:c[12],commentAt:c[10],commentRole:c[9],decision:d?d[13]:null,evidence:d?d[14]:null,decisionAt:d?d[10]:null}};
}
function q34ReceiptJournalRead_(ss,secret){
 const sheets=ss.getSheets().filter(x=>norm_(x.getName())===norm_(Q34_RECEIPT_JOURNAL_SHEET_));
 if(sheets.length!==1)return null;
 const sh=sheets[0],n=sh.getLastRow();if(n<1||n>60001||sh.getLastColumn()!==2)return null;
 const range=sh.getRange(1,1,n,2);
 if(range.getFormulas().some(r=>r.some(Boolean)))return null;
 const grid=range.getValues(),journal=q34ReceiptJournalParse_(grid,secret);
 if(!journal)return null;
 return {journal,signature:q34ReceiptTaskHash_(secret,[sh.getSheetId(),grid])};
}


// v58h1g: derived internal inbox and historical revisions, never a delivery claim.

// v58h1h: frozen archive verification only; no route, deletion or historical access.
// The independent manifest must be held outside the archived sheet.
function q34ReceiptArchiveManifest_(grid,secret,archiveKey,bookId,period,closedAt){
 if(typeof secret!=='string'||secret.length<32||typeof archiveKey!=='string'||archiveKey.length<32||archiveKey===secret||typeof bookId!=='string'||!bookId.trim()||bookId.length>200||typeof period!=='string'||!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(period)||typeof closedAt!=='string'||!Number.isFinite(Date.parse(closedAt))||new Date(closedAt).toISOString()!==closedAt)return null;
 const [year,month]=period.split('-').map(Number),end=new Date(Date.UTC(year,month,1)).toISOString();
 if(closedAt<end)return null;
 const journal=q34ReceiptJournalParse_(grid,secret);if(!journal)return null;
 let count=0;
 for(const entry of journal.values()){
  for(const event of [entry.comment,entry.decision].filter(Boolean)){
   if(event[6]!==period||event[10]>closedAt)return null;
   count++;
  }
 }
 // Include order, blank rows and every signed byte, so removal and reordering
 // differ from the independently retained manifest, even with valid event HMACs.
 const digest=q34ReceiptTaskHash_(archiveKey,['q34-receipt-archive-grid-v1',bookId,period,grid]);
 const payload={format:'q34-receipt-archive-manifest-v1',bookId,period,closedAt,rows:grid.length-1,events:count,digest};
 return {...payload,signature:q34ReceiptTaskHash_(archiveKey,payload)};
}
function q34ReceiptArchiveVerify_(grid,secret,archiveKey,manifest,expectedBook,expectedPeriod){
 if(!manifest||typeof manifest!=='object'||Array.isArray(manifest)||manifest.bookId!==expectedBook||manifest.period!==expectedPeriod)return {ok:false,error:'archive_unverified'};
 const generated=q34ReceiptArchiveManifest_(grid,secret,archiveKey,expectedBook,expectedPeriod,manifest.closedAt);
 if(!generated||Object.keys(manifest).length!==Object.keys(generated).length||Object.keys(generated).some(k=>manifest[k]!==generated[k]))return {ok:false,error:'archive_unverified'};
 return {ok:true,format:generated.format,period:generated.period,events:generated.events,readAccessGranted:false,deletionAuthorized:false};
}
// A promotion source is a separately verified receipt-level relation, not
// a calendar, seller explanation, or signed TM decision.
function q34ReceiptPromoEvidence_(){
 return {sourceStatus:'unconfirmed',sourceAvailable:false,applied:null,missed:null,rate:null,automaticViolation:false};
}

function q34ReceiptHistoryView_(ctx,rows,journal,view,page,ref){
 if(!(journal instanceof Map)||!['history','inbox'].includes(view))return {error:'source_unavailable'};
 if(view==='history'&&ref===undefined||view==='inbox'&&ref!==undefined)return {error:'bad_filter'};
 const allowed=new Map(rows.map(r=>[r.ref,r]));
 if(view==='history'&&!allowed.has(ref))return {error:'not_found'};
 const events=[];
 for(const entry of journal.values()){
  const c=entry.comment,d=entry.decision,t=allowed.get(c[2]);
  if(!t||view==='history'&&t.ref!==ref)continue;
  if(c[4]!==ctx.owner.key||c[5]!==t.code||c[6]!==ctx.period||c[7]!==norm_(t.employee))return {error:'source_unavailable'};
  const current=c[3]===t.revision;
  if(view==='history'){
   events.push({ref:t.ref,revision:c[3],current,comment:{reason:c[11],reasonLabel:Q34_RECEIPT_REASONS_[c[11]],text:c[12],role:c[9],at:c[10]},decision:d?{result:d[13],evidence:d[14],at:d[10]}:null});
   continue;
  }
  if(!current)continue;
  // Only the owning TM receives another actor's pending comment. Only the
  // employee receives the final decision for their own receipt. No broadcast.
  if(ctx.user.roleTitle==='ТМ'&&ctx.user.key===ctx.owner.key&&!d&&c[8]!==ctx.user.key){
   events.push({id:t.ref+':'+t.revision+':comment',kind:'review_requested',ref:t.ref,revision:t.revision,code:t.code,shop:t.shop,employee:t.employee,at:c[10]});
  }else if(ctx.user.manager===false&&ctx.user.key===c[7]&&d){
   events.push({id:t.ref+':'+t.revision+':decision',kind:'review_decided',ref:t.ref,revision:t.revision,code:t.code,shop:t.shop,result:d[13],at:d[10]});
  }
 }
 const stamp=x=>view==='history'?(x.decision?.at??x.comment.at):x.at;
 events.sort((a,b)=>stamp(b).localeCompare(stamp(a))||a.ref.localeCompare(b.ref)||a.revision.localeCompare(b.revision));
 return {format:view==='history'?'q34-receipt-history-v1':'q34-receipt-inbox-v1',period:ctx.period,incomplete:true,sourceStatus:'current_scope_only',legacyHistoryIncluded:false,deliveryConfirmed:false,readTrackingAvailable:false,total:events.length,page,pages:Math.max(1,Math.ceil(events.length/50)),rows:events.slice((page-1)*50,page*50)};
}

function q34ReceiptTasks_(ctx,grid,filter,today,tz,secret,page,ref,journal,reviewFilter,view){
 if(typeof secret!=='string'||secret.length<32)return {error:'source_unavailable'};
 if(!Number.isSafeInteger(page)||page<1||page>1200||ref!==undefined&&(typeof ref!=='string'||!/^[a-f0-9]{64}$/.test(ref)))return {error:'bad_filter'};
 if(reviewFilter!==undefined&&(!['all','review','no_current_comment','closed','violation','stale'].includes(reviewFilter)||!(journal instanceof Map)))return {error:'bad_filter'};
 const tasks=[],shops=new Map((ctx?.shops||[]).map(s=>[s.code,s]));
 const result=q34ReceiptAnalytics_(ctx,grid,filter,today,tz,(item,g,ph)=>{
  const identity=JSON.parse([...g.lines][0]),raw=String(identity[6]??'').trim(),person=[...g.people][0];
  const base=['q34-receipt-task-v1',ctx.bookId,ctx.period,ctx.owner.key,item.code,item.day,raw,person];
  const id=q34ReceiptTaskHash_(secret,base),revision=q34ReceiptTaskHash_(secret,[base,[...g.lines].sort()]);
  const people=ctx.access.filter(u=>u.key===person&&norm_(u.name)===person);
  if(people.length!==1)return;
  tasks.push({ref:id,revision,code:item.code,shop:shops.get(item.code).name,date:item.day,type:item.type,employee:people[0].name,quantity:ph.reduce((sum,r)=>sum+r.q,0),phoneOnly:true,reviewStatus:'unknown',promotionStatus:'unknown',violationConfirmed:false});
 });
 if(!result||result.error)return result;
 tasks.sort((a,b)=>b.date.localeCompare(a.date)||a.code.localeCompare(b.code)||a.ref.localeCompare(b.ref));
 if(new Set(tasks.map(r=>r.ref)).size!==tasks.length)return {error:'source_unavailable'};
 const reviewed=journal instanceof Map?tasks.map(t=>q34ReceiptReview_(t,ctx,journal)):tasks;
 if(reviewed.some(t=>!t))return {error:'source_unavailable'};
 if(view!==undefined){if(reviewFilter!==undefined)return {error:'bad_filter'};return q34ReceiptHistoryView_(ctx,reviewed,journal,view,page,ref);}
 const selected=reviewFilter&&reviewFilter!=='all'?reviewed.filter(t=>t.reviewStatus===reviewFilter):reviewed;
 const detail=ref===undefined?null:selected.find(r=>r.ref===ref);
 if(ref!==undefined&&!detail)return {error:'not_found'};
 const repeated=journal instanceof Map&&ctx.user.manager===true?q34ReceiptRepeated_(reviewed):null;
 return {repeated,format:'q34-receipt-tasks-v1',period:ctx.period,incomplete:true,sourceStatus:result.sourceStatus,sourceIssues:result.sourceIssues,journalStatus:journal instanceof Map?'current_signed_only':'unavailable',reviewFilterAvailable:journal instanceof Map,legacyHistoryIncluded:false,total:selected.length,page,pages:Math.max(1,Math.ceil(selected.length/50)),...(ref===undefined?{rows:selected.slice((page-1)*50,page*50)}:{detail})};
}
function q34ReceiptTasksRead_(ss,ctx,req,secret,journalEnabled){
 const sheets=ss.getSheets().filter(x=>norm_(x.getName())===norm_(RAW_.SHEET));if(sheets.length!==1)return null;
 const sh=sheets[0],n=sh.getLastRow(),tz=ss.getSpreadsheetTimeZone()||'Europe/Moscow';if(n<1||n>60000||sh.getLastColumn()<11)return null;
 const today=Utilities.formatDate(new Date(),tz,'yyyy-MM-dd'),grid=sh.getRange(1,1,n,11).getValues();
 const state=journalEnabled?q34ReceiptJournalRead_(ss,secret):null;
 if(journalEnabled&&!state)return null;
 const view=req.action==='q34_receipt_history_get'?'history':req.action==='q34_receipt_inbox_get'?'inbox':undefined;
 const out=q34ReceiptTasks_(ctx,grid,req.filter,today,tz,secret,req.page??1,req.ref,state?.journal,req.review,view);
 const keys=new Set(ctx.shops.map(s=>s.key)),visible=grid.slice(1).filter(r=>keys.has(norm_(r[4])));
 return {out,journalSignature:state?.signature??null,signature:q34ReceiptTaskHash_(secret,[today,tz,sh.getSheetId(),grid[0],visible,state?.signature??null])};
}
function q34ReceiptTasksRoute_(req){
 try{
  if(!['q34_receipt_tasks_get','q34_receipt_history_get','q34_receipt_inbox_get'].includes(req?.action)||typeof req.token!=='string'||!req.token)return {error:'auth'};
  const extra=req.action!=='q34_receipt_tasks_get';
  if(Object.keys(req).some(k=>!['action','token','filter','page','ref',...(!extra?['review']:[])].includes(k))||req.action==='q34_receipt_history_get'&&req.ref===undefined||req.action==='q34_receipt_inbox_get'&&req.ref!==undefined)return {error:'bad_filter'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>props.getProperty('Q34_GUEST_ENABLED')==='1'&&props.getProperty('Q34_RECEIPT_ENABLED')==='1'&&props.getProperty('Q34_RECEIPT_TASKS_ENABLED')==='1';
  if(!enabled())return {error:'feature_disabled'};
  const secret=props.getProperty('Q34_RECEIPT_REF_SECRET');if(typeof secret!=='string'||secret.length<32)return {error:'source_unavailable'};
  const journalEnabled=props.getProperty('Q34_RECEIPT_JOURNAL_ENABLED')==='1';
  const extraEnabled=()=>!extra||journalEnabled&&props.getProperty('Q34_RECEIPT_HISTORY_ENABLED')==='1';
  if(!extraEnabled())return {error:'feature_disabled'};
  const validConfig=()=>enabled()&&extraEnabled()&&props.getProperty('Q34_RECEIPT_REF_SECRET')===secret&&(props.getProperty('Q34_RECEIPT_JOURNAL_ENABLED')==='1')===journalEnabled;
  const ss=ss_(),first=q34ReceiptScope_(ss,req.token);if(first.error)return {error:first.error};
  const fingerprint=c=>JSON.stringify([q34VmrFingerprint_(c),c.managers]),f=fingerprint(first),read=q34ReceiptTasksRead_(ss,first,req,secret,journalEnabled);
  if(!read?.out)return {error:'source_unavailable'};if(read.out.error)return read.out;
  const second=q34ReceiptScope_(ss,req.token);if(second.error)return {error:second.error};
  if(f!==fingerprint(second))return {error:'scope_changed'};if(!validConfig())return {error:'feature_disabled'};
  if(JSON.stringify(read)!==JSON.stringify(q34ReceiptTasksRead_(ss,second,req,secret,journalEnabled)))return {error:'source_changed'};
  const last=q34ReceiptScope_(ss,req.token);if(last.error)return {error:last.error};
  if(f!==fingerprint(last))return {error:'scope_changed'};if(!validConfig())return {error:'feature_disabled'};
  return {ok:true,...read.out};
 }catch(e){return {error:'source_unavailable'};}
}


// v58h1e: write candidate; separate flag and existing signed journal only.

// v58h1f: explicit TM decisions only, current receipt revisions, scoped to selected source filters.
function q34ReceiptRepeated_(rows){
 const people=new Map(),refs=new Set();
 for(const r of rows){
  if(r.reviewStatus!=='violation'||r.violationConfirmed!==true||r.review?.decision!=='violation'||refs.has(r.ref))continue;
  const key=norm_(r.employee);if(!key)continue;
  refs.add(r.ref);
  if(!people.has(key))people.set(key,{employee:r.employee,count:0,shops:new Set(),latest:null});
  const p=people.get(key);p.count++;p.shops.add(r.code);if(!p.latest||r.date>p.latest)p.latest=r.date;
 }
 return {basis:'current_signed_decisions',promotionSource:false,payrollConfirmed:false,minimum:2,confirmed:refs.size,employees:[...people.values()].filter(p=>p.count>=2).map(p=>({employee:p.employee,count:p.count,codes:[...p.shops].sort(),latest:p.latest})).sort((a,b)=>b.count-a.count||a.employee.localeCompare(b.employee))};
}

function q34ReceiptWriteInput_(req){
 const kind=req?.action==='q34_receipt_comment_save'?'comment':req?.action==='q34_receipt_decision_save'?'decision':null;
 const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 const str=(v,min,max)=>typeof v==='string'&&v===v.trim()&&v.length>=min&&v.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v);
 if(!kind||!hex(req.ref)||!hex(req.revision)||Object.keys(req).some(k=>!['action','token','ref','revision',...(kind==='comment'?['reason','comment']:['decision','evidence'])].includes(k)))return null;
 if(kind==='comment'&&(!Object.prototype.hasOwnProperty.call(Q34_RECEIPT_REASONS_,req.reason)||typeof req.reason!=='string'||!str(req.comment,3,500)))return null;
 if(kind==='decision'&&(!['closed','violation'].includes(req.decision)||!str(req.evidence,req.decision==='violation'?3:0,500)))return null;
 return {kind,ref:req.ref,revision:req.revision,reason:kind==='comment'?req.reason:'',comment:kind==='comment'?req.comment:'',decision:kind==='decision'?req.decision:'',evidence:kind==='decision'?req.evidence:''};
}
function q34ReceiptWritePlan_(ctx,task,journal,input,at){
 if(!ctx?.user||!ctx.owner||!(journal instanceof Map)||!task||task.ref!==input.ref)return {error:'not_found'};
 if(task.revision!==input.revision)return {error:'revision_changed'};
 const u=ctx.user,employee=norm_(task.employee),code=task.code;
 if(!ctx.shops.some(s=>s.code===code&&s.owner===ctx.owner.key)||!['ТМ','РТТ','УТТ','СП','ПТТ'].includes(u.roleTitle)||!employee||u.manager!==['ТМ','РТТ','УТТ'].includes(u.roleTitle)||(!u.manager&&u.key!==employee)||(u.roleTitle==='ТМ'&&u.key!==ctx.owner.key))return {error:'forbidden'};
 if(input.kind==='decision'&&(u.roleTitle!=='ТМ'||u.key!==ctx.owner.key))return {error:'forbidden'};
 const entry=journal.get(JSON.stringify([task.ref,task.revision]));
 if(entry&&[4,5,6,7].some((i,j)=>entry.comment[i]!==[ctx.owner.key,code,ctx.period,employee][j]))return {error:'source_unavailable'};
 const event=[1,input.kind,task.ref,task.revision,ctx.owner.key,code,ctx.period,employee,u.key,u.roleTitle,at,input.reason,input.comment,input.decision,input.evidence];
 const previous=entry?.[input.kind];
 if(previous){
  const same=event.every((v,i)=>i===10||v===previous[i]);
  return same?{repeat:true,event:previous}:{error:'conflict'};
 }
 if(input.kind==='decision'&&!entry?.comment)return {error:'comment_required'};
 if(entry?.decision)return {error:'conflict'};
 if(input.kind==='decision'&&at<entry.comment[10])return {error:'source_changed'};
 return {event};
}
function q34ReceiptWriteSnapshot_(ss,ctx,input,secret){
 const data=q34ReceiptTasksRead_(ss,ctx,{ref:input.ref},secret,true);
 if(!data?.out)return {error:'source_unavailable'};if(data.out.error)return {error:data.out.error};
 const state=q34ReceiptJournalRead_(ss,secret);if(!state)return {error:'source_unavailable'};
 if(data.journalSignature!==state.signature)return {error:'source_changed'};
 // Ensure the journal behind the projection still matches the independently read state.
 const task=data.out.detail,review=q34ReceiptReview_(task,ctx,state.journal);
 if(!review||JSON.stringify(review)!==JSON.stringify(task))return {error:'source_changed'};
 return {task,journal:state.journal,signature:data.signature,journalSignature:state.signature};
}
function q34ReceiptAppend_(ss,secret,expected,event){
 const sheets=ss.getSheets().filter(x=>norm_(x.getName())===norm_(Q34_RECEIPT_JOURNAL_SHEET_));
 if(sheets.length!==1)return {error:'source_unavailable'};
 const sh=sheets[0],state=q34ReceiptJournalRead_(ss,secret),n=sh.getLastRow();
 if(!state||state.signature!==expected||n<1||n>=60001||sh.getLastColumn()!==2)return {error:'source_changed'};
 const line=[JSON.stringify(event),q34ReceiptTaskHash_(secret,event)];
 const prior=sh.getRange(1,1,n,2).getValues();
 if(q34ReceiptTaskHash_(secret,[sh.getSheetId(),prior])!==expected)return {error:'source_changed'};
 if(!q34ReceiptJournalParse_([...prior,line],secret))return {error:'conflict'};
 // JSON begins with '[' and the signature is hexadecimal; neither is a formula.
 const key=JSON.stringify([event[2],event[3]]);
 if(n>=sh.getMaxRows())return {error:'journal_capacity'};
 const range=sh.getRange(n+1,1,1,2);
 if(range.getValues()[0].some(v=>v!=='')||range.getFormulas()[0].some(Boolean))return {error:'source_changed'};
 range.setValues([line]);SpreadsheetApp.flush();
 // The appended event alone is insufficient: another writer could remove,
 // reorder, or replace previously signed rows while the write is in flight.
 const expectedAfter=q34ReceiptTaskHash_(secret,[sh.getSheetId(),[...prior,line]]);
 const after=q34ReceiptJournalRead_(ss,secret),saved=after?.journal.get(key)?.[event[1]];
 return after?.signature===expectedAfter&&saved&&JSON.stringify(saved)===JSON.stringify(event)?{ok:true}:{error:'write_unconfirmed'};
}
function q34ReceiptWriteRoute_(req){
 let lock=null,locked=false,attempted=false;
 try{
  if(typeof req?.token!=='string'||!req.token)return {error:'auth'};
  const input=q34ReceiptWriteInput_(req);if(!input)return {error:'bad_value'};
  const props=PropertiesService.getScriptProperties(),flags=['Q34_GUEST_ENABLED','Q34_RECEIPT_ENABLED','Q34_RECEIPT_TASKS_ENABLED','Q34_RECEIPT_JOURNAL_ENABLED','Q34_RECEIPT_WRITE_ENABLED'];
  const enabled=()=>flags.every(k=>props.getProperty(k)==='1');if(!enabled())return {error:'feature_disabled'};
  const secret=props.getProperty('Q34_RECEIPT_REF_SECRET');if(typeof secret!=='string'||secret.length<32)return {error:'source_unavailable'};
  const valid=()=>enabled()&&props.getProperty('Q34_RECEIPT_REF_SECRET')===secret;
  const ss=ss_(),first=q34ReceiptScope_(ss,req.token);if(first.error)return {error:first.error};
  if(input.kind==='decision'&&first.user.roleTitle!=='ТМ')return {error:'forbidden'};
  const fp=c=>JSON.stringify([q34VmrFingerprint_(c),c.managers]),f=fp(first);
  lock=LockService.getScriptLock();locked=lock.tryLock(10000);if(!locked)return {error:'busy'};
  const second=q34ReceiptScope_(ss,req.token);if(second.error)return {error:second.error};
  if(fp(second)!==f)return {error:'scope_changed'};if(!valid())return {error:'feature_disabled'};
  const a=q34ReceiptWriteSnapshot_(ss,second,input,secret);if(a.error)return {error:a.error};
  const b=q34ReceiptWriteSnapshot_(ss,second,input,secret);if(b.error)return {error:b.error};
  if(a.signature!==b.signature||a.journalSignature!==b.journalSignature||JSON.stringify(a.task)!==JSON.stringify(b.task))return {error:'source_changed'};
  const last=q34ReceiptScope_(ss,req.token);if(last.error)return {error:last.error};
  if(fp(last)!==f)return {error:'scope_changed'};if(!valid())return {error:'feature_disabled'};
  const plan=q34ReceiptWritePlan_(last,b.task,b.journal,input,new Date().toISOString());
  if(plan.error)return plan;
  if(plan.repeat)return {ok:true,repeat:true,ref:input.ref,revision:input.revision,notificationDelivered:false};
  attempted=true;
  const written=q34ReceiptAppend_(ss,secret,b.journalSignature,plan.event);
  if(!written.ok)return written;
  return {ok:true,repeat:false,ref:input.ref,revision:input.revision,notificationDelivered:false};
 }catch(e){return {error:attempted?'write_unconfirmed':'source_unavailable'};}
 finally{if(locked)try{lock.releaseLock();}catch(e){}}
}

function kpiShops_(ss, access) {
  if (AUTH_LIVE_ && AUTH_SHOPS_) return AUTH_SHOPS_;
  const cache = CacheService.getScriptCache();
  const hit = (FRESH_ || AUTH_LIVE_) ? null : cache.get('kpiShops2');
  if (hit) return JSON.parse(hit);
  const book = kpiBook_(ss), map = {}, tmBy = {}, emp = {};
  const add = function (m, n, shop) { if (!n || !shop) return; (m[n] = m[n] || []); if (m[n].indexOf(shop) < 0) m[n].push(shop); };
  if (book) {
    const soz = sheetByName_(book, 'Сопоставления');
    if (soz) {
      const v = soz.getDataRange().getDisplayValues(), H = (v[0] || []).map(norm_);
      const iSalon = H.indexOf('салон'), iMgr = H.indexOf('руководитель');
      let iTm = -1; for (let c = 0; c < H.length; c++) if (H[c].indexOf('рдо') === 0 || /(^|\s)тм(\s|$)/.test(H[c])) { iTm = c; break; }
      for (let r = 1; r < v.length && iSalon >= 0; r++) {
        const shop = String(v[r][iSalon] || '').trim(); if (!shop) continue;
        if (iTm >= 0) { const sn = norm_(v[r][iTm]).split(' ')[0]; if (sn) add(tmBy, sn, shop); }
        if (iMgr >= 0) { const nm = norm_(v[r][iMgr]); if (nm) add(map, nm, shop); }
      }
    }
    const bind = sheetByName_(book, CONFIG.KPI_BIND_SHEET);
    if (bind && access) {
      const salonNames = Object.keys(readSalonSheet_(ss).salons);
      const mgrs = (access || []).filter(function (a) { return a.manager; });
      let cur = null;
      bind.getDataRange().getDisplayValues().forEach(function (row) {
        const who = [], shops = [];
        row.forEach(function (c) {
          const t = norm_(c); if (!t) return;
          const m = mgrs.filter(function (a) { return a.key === t; })[0] || mgrs.filter(function (a) { return a.key.indexOf(t + ' ') === 0; })[0];
          if (m) { if (who.indexOf(m.key) < 0) who.push(m.key); return; }
          const sl = salonNames.filter(function (k) { return norm_(k) === t; })[0];
          if (sl) shops.push(sl);
        });
        if (who.length) cur = who;
        if (cur && shops.length) cur.forEach(function (k) { shops.forEach(function (x) { add(map, k, x); }); });
      });
    }
    const sh = sheetByName_(book, CONFIG.KPI_SHEET);
    if (sh) {
      const v = sh.getRange(1, 1, sh.getLastRow(), 2).getDisplayValues();
      for (let i = 1; i < v.length; i++) {
        const n = norm_(v[i][0]), shop = String(v[i][1] || '').trim();
        if (!n || !shop || shop === 'nan' || n.indexOf('<object') === 0) continue;
        add(emp, n, shop);
      }
    }
  }
  Object.keys(emp).forEach(function (k) { if (!map[k]) map[k] = emp[k]; });
  // ТМ — только по фамилии: все его салоны из колонки «РДО / ТМ …» (+ те, что закреплены за ним как за РТТ/УТТ)
  (access || []).forEach(function (a) {
    if (a.roleTitle !== 'ТМ') return;
    const list = tmBy[a.key.split(' ')[0]];
    if (list && list.length) { const u = list.slice(); (map[a.key] || []).forEach(function (x) { if (u.indexOf(x) < 0) u.push(x); }); map[a.key] = u; }
  });
  try { cache.put('kpiShops2', JSON.stringify(map), TTL_); } catch (e) {}
  if (AUTH_LIVE_) AUTH_SHOPS_ = map;
  return map;
}

/* ---------- смены из листа «График» ---------- */
// { 'фио': { planned, done, left } } — смены = отметки I, II, III, IV, V… в колонках дней (с J), день берётся из строки с 1,2,3…
function readSchedule_(ss) { return cached_('sched', TTL_, function () { return readScheduleRaw_(ss); }); }
function readScheduleRaw_(ss) {
  const sh = ss.getSheetByName(CONFIG.SHEET_SCHEDULE), out = {}, cal = { today: 0, dim: 0, month: 0, year: 0 };
  if (!sh) return { people: out, cal: cal };
  const v = sh.getDataRange().getDisplayValues();
  const tz = ss.getSpreadsheetTimeZone() || 'Europe/Moscow';
  let dayRow = -1;
  for (let r = 0; r < Math.min(v.length, 10); r++) if (String(v[r][9]).trim() === '1' && String(v[r][10]).trim() === '2') { dayRow = r; break; }
  if (dayRow < 0) return { people: out, cal: cal };
  const month = Number(v[dayRow][4]) || Number(String(v[dayRow][4]).trim()), year = Number(v[dayRow][7]);
  const now = new Date();
  const cm = Number(Utilities.formatDate(now, tz, 'M')), cy = Number(Utilities.formatDate(now, tz, 'yyyy')), cd = Number(Utilities.formatDate(now, tz, 'd'));
  const today = (month && year) ? ((cy * 12 + cm) === (year * 12 + month) ? cd : ((cy * 12 + cm) > (year * 12 + month) ? 99 : 0)) : cd;
  cal.today = today; cal.dim = (month && year) ? new Date(year, month, 0).getDate() : 0; cal.month = month || 0; cal.year = year || 0;
  const shift = /^(i{1,3}|iv|v|vi{0,3}|ix|x)$/i, time = /^\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}$/;
  // блоки салонов: заголовок — строка с «№» в колонке C, название салона в A; ниже расшифровка смен (I — 10:00 - 19:00 …) именно этого салона
  const blocks = []; let cur = null;
  for (let r = 0; r < v.length; r++) {
    if (String(v[r][2]).trim() === '№' && String(v[r][0]).trim()) { cur = { salon: String(v[r][0]).trim(), legend: {} }; blocks.push(cur); v[r].blk = cur; continue; }
    if (cur && shift.test(String(v[r][2]).trim()) && time.test(String(v[r][4]).trim())) cur.legend[String(v[r][2]).trim().toUpperCase()] = String(v[r][4]).replace(/\s+/g, ' ').trim();
    v[r].blk = cur;
  }
  for (let r = dayRow + 1; r < v.length; r++) {
    const name = String(v[r][4] || '').trim();
    if (!/^\d+$/.test(String(v[r][2]).trim()) || name.split(' ').length < 2) continue;
    const blk = v[r].blk, o = out[norm_(name)] = out[norm_(name)] || { planned: 0, done: 0, left: 0, days: {} };
    for (let c = 9; c < v[r].length; c++) {
      const d = c - 8; if (d > 31) break;
      const code = String(v[r][c]).trim().replace(/\u0406/g, 'I').replace(/\u0425/g, 'X').replace(/\u0456/g, 'i').replace(/\u0445/g, 'x'); if (!code) continue;
      const isShift = shift.test(code);
      if (isShift || /^[^\d\s]{1,3}$/.test(code)) (o.days[d] = o.days[d] || []).push([blk ? blk.salon : '', code.toUpperCase(), isShift && blk ? (blk.legend[code.toUpperCase()] || '') : '']);
      if (!isShift) continue;
      o.planned++;
      if (d < today) o.done++; else o.left++;            // сегодняшняя смена ещё не попала в факт продаж — считаем её «осталось»
    }
  }
  return { people: out, cal: cal };
}
// График на 3 дня (сегодня, завтра, послезавтра): смена, время, точка; «З» (замена) или выход на другую точку → «Замена» и точка работы
const CODE_NAMES_ = { 'О': 'Отпуск', 'Б': 'Больничный', 'У': 'Уволен', 'Т': 'Тренинг', 'ГУ': 'Генуборка', 'И': 'Инвентаризация', 'С': 'Стажировка', 'М': 'Командировка' };
function sameSalon_(a, b) {
  const opOf = function (t) { const m = norm_(t).match(/(^|\s)(мтс|мф|блн|т2|тд)(\s|$)/); return m ? (m[2] === 'тд' ? 'т2' : m[2]) : ''; };
  if (opOf(a) && opOf(b) && opOf(a) !== opOf(b)) return false;                    // «Ямашева 71а МТС» ≠ «Ямашева 71а БЛН»
  const clean = function (t) { return norm_(t).replace(/\b(кзн|блн|тц|трц|тк)\b/g, ' ').replace(/\s+/g, ' ').trim(); };
  const x = clean(a), y = clean(b); if (!x || !y) return false;
  if (x === y) return true;
  const sh = x.length <= y.length ? x : y, lg = x.length <= y.length ? y : x;      // вхождение только целыми словами: «Зорге 7» ≠ «Зорге 75»
  return sh.length > 4 && (' ' + lg + ' ').indexOf(' ' + sh + ' ') >= 0;
}
function next3_(sched, person, mainSalon) {
  const cal = sched.cal; if (!cal.month || !cal.year) return [];
  const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'], out = [];
  // «сегодня» считаем в момент запроса (кэш графика живёт долго), по московскому времени
  const nowS = Utilities.formatDate(new Date(), 'Europe/Moscow', 'yyyy-M-d').split('-').map(Number);
  for (let i = 0; i < 3; i++) {
    const dt = new Date(Date.UTC(nowS[0], nowS[1] - 1, nowS[2] + i)), y = dt.getUTCFullYear(), m = dt.getUTCMonth() + 1, d = dt.getUTCDate();
    const o = { date: ('0' + d).slice(-2) + '.' + ('0' + m).slice(-2), wd: WD[dt.getUTCDay()], day: i === 0 ? 'сегодня' : (i === 1 ? 'завтра' : 'послезавтра') };
    if (y !== cal.year || m !== cal.month) { o.kind = 'nodata'; out.push(o); continue; }       // лист «График» — на другой месяц
    const e = (person && person.days && person.days[d]) || [];
    const isSh = function (x) { return /^(I|II|III|IV|V|VI|VII|VIII|IX|X)$/.test(x[1]); };
    const shifts = e.filter(isSh), zs = e.filter(function (x) { return x[1] === 'З'; });
    const oth = e.filter(function (x) { return x[1] !== 'З' && !isSh(x); });
    if (shifts.length) {
      const s0 = shifts[0]; o.kind = 'shift'; o.shift = s0[1]; o.time = s0[2]; o.salon = s0[0];
      if (zs.length || (mainSalon && !sameSalon_(s0[0], mainSalon))) { o.repl = true; o.from = zs.length ? zs[0][0] : mainSalon; }
    } else if (zs.length) { o.kind = 'repl'; o.repl = true; o.from = zs[0][0]; }
    else if (oth.length) { o.kind = 'other'; o.label = CODE_NAMES_[oth[0][1]] || ('Отметка «' + oth[0][1] + '» в графике'); }
    else o.kind = 'off';
    out.push(o);
  }
  return out;
}

/* ---------- «Общий свод» для РТТ / УТТ: лист как есть, только строки их салонов ---------- */
// В «общем своде» вместо «План на день» ставим «План на месяц»: по салону — из листа «План», по строке руководителя — сумма его салонов;
// если плана на месяц нет (например «Кредиты») — план на день × дни месяца.
// План на месяц: лист «План» приоритетнее «Целей»; «Цели» дополняют (строка ТМ — сумма салонов, считается в readGoalsTable_).
function planMonthMerged_(ss) {
  const mp = readMonthPlan_(ss), gt = readGoalsTable_(ss), out = {};
  Object.keys(mp).forEach(function (k) { out[k] = {}; Object.keys(mp[k]).forEach(function (d) { out[k][d] = mp[k][d]; }); });
  Object.keys(gt).forEach(function (k) { const o = out[k] = out[k] || {}; ['sim', 'phones', 'acc', 'serv', 'ins'].forEach(function (d) { if (!(o[d] > 0) && gt[k][d] > 0) o[d] = gt[k][d]; }); });
  return out;
}
function summaryMonthPlan_(ss, v, salonNames) {
  let hr = -1;
  for (let r = 0; r < Math.min(v.length, 10); r++) if (v[r].some(function (c) { return norm_(c) === 'факт'; })) hr = r;
  if (hr < 1) return v;
  const mp = planMonthMerged_(ss);
  const dirOf = function (c) {                                   // направление группы: ближайшая слева непустая ячейка строки над шапкой
    for (let i = c; i >= 0; i--) { const t = norm_(v[hr - 1][i]); if (t) return SALON_DIRS[t] || t; }
    return '';
  };
  const cols = [];
  v[hr].forEach(function (h, c) { if (/план на день/.test(norm_(h))) cols.push({ c: c, dir: dirOf(c) }); });
  if (!cols.length) return v;
  const out = v.map(function (r) { return r.slice(); });
  const sn = {}; (salonNames || []).forEach(function (n) { sn[norm_(n)] = true; });
  const sumOf = function (dir) { let t = 0, any = false; Object.keys(sn).forEach(function (k) { if (mp[k] && mp[k][dir] > 0) { t += mp[k][dir]; any = true; } }); return any ? t : null; };
  cols.forEach(function (x) { out[hr][x.c] = 'План на месяц'; });
  for (let r = hr + 1; r < out.length; r++) {
    const key = norm_(out[r][0]); if (!key) continue;
    cols.forEach(function (x) {
      const own = mp[key] && mp[key][x.dir] > 0 ? mp[key][x.dir] : null;
      let val = own;
      if (val === null && !mp[key] && salonNames && !sn[key]) val = sumOf(x.dir);       // строка руководителя
      out[r][x.c] = val !== null ? String(Math.round(val)) : '';                        // плана на месяц нет — пусто (раньше подставлялся «план на день × дни», а он включает отставание)
    });
  }
  return out;
}
function summaryPage_(ss, salonNames, surname) {
  const v0 = summaryGrid_(ss);                                  // «Общий свод» считаем на сайте
  const v = summaryMonthPlan_(ss, v0, salonNames);
  const want = salonNames.map(norm_), sn = norm_(surname);
  const hit = function (row) {
    const t = norm_(row[0]);                                   // название салона / фамилия руководителя — в первой колонке
    return !!t && (t === sn || want.some(function (w) { return t === w || (t.length > 6 && (t.indexOf(w) >= 0 || w.indexOf(t) >= 0)); }));
  };
  // шапка — все строки до последней строки заголовков (где есть «Факт»); остальное — данные
  let hr = -1;
  for (let r = 0; r < Math.min(v.length, 10); r++) if (v[r].some(function (c) { return norm_(c) === 'факт'; })) hr = r;
  if (hr < 0) hr = Math.min(3, v.length - 1);
  const head = v.slice(0, hr + 1), body = v.slice(hr + 1).filter(hit);
  let w = 0; head.concat(body).forEach(function (r) { for (let i = r.length; i > 0; i--) if (String(r[i - 1]).trim()) { w = Math.max(w, i); break; } });
  const trim = function (rows) { return rows.slice(0, 400).map(function (r) { return r.slice(0, w); }); };
  return { name: CONFIG.SHEET_SUMMARY, head: trim(head), rows: trim(body), found: body.length };
}

/* ---------- продавец ---------- */
// December 2026 PTT motivation, official presentation slide 11-12.
// Inputs are percentages of plan (100 = plan complete), not forecasts.
// Missing data stays null; bounds are indicative, not a payroll result.
const PTT_MULT_RULES_={
 sim:[[120,10],[110,5],[100,0],[90,-5],[75,-10],[0,-20]],
 conversion:[[110,5],[100,0],[85,-5],[0,-10]],
 phones:[[120,10],[100,5],[85,0],[70,-2.5],[0,-5]],
 accserv:[[120,10],[100,5],[85,0],[70,-5],[0,-10]],
 insurance:[[100,5],[85,0],[70,-5],[0,-10]]
};
const PTT_FOCUS_={'Т2':['ШПД Т2','ЦС × Подп','MNP × ПА'],'МФ':['Абон','ФТП','MNP'],'БЛН':['Актив 1–15','Выручка 1М','MNP'],'МТС':['tNPS','ФТП 1 × ФТП 2','Абон × MNP']};
function pttMetric_(plan,fact){
 if(!Number.isFinite(plan)||plan<0||!Number.isFinite(fact)||fact<0)return null;
 const pct=plan===0?100:fact/plan*100;
 return Number.isFinite(pct)?{plan,fact,pct}:null;
}
function pttProductMetric_(a,b){
 if(!a||!b||!Number.isFinite(a.pct)||!Number.isFinite(b.pct)||a.pct<0||b.pct<0)return null;
 const pct=a.pct*b.pct/100;
 return Number.isFinite(pct)?{plan:100,fact:pct,pct,parts:[a,b]}:null;
}
function pttMultiplier_(input,base){
 const labels={sim:'Личный план SIM',conversion:'Конверсия SIM салона',phones:'Телефоны, руб.',accserv:'Аксессуары + услуги, руб.',insurance:'Доля страхования'};
 const rows=Object.keys(PTT_MULT_RULES_).map(key=>{
   const m=input[key],pct=m&&Number.isFinite(m.pct)&&m.pct>=0?m.pct:null,scale=PTT_MULT_RULES_[key];
   let delta=pct===null?null:scale.find(x=>pct>=x[0])[1];
   // Credit-share exception applies below 70%; a missing credit share makes the result uncertain.
   const creditUnknown=key==='phones'&&pct!==null&&pct<70&&typeof input.creditClosed!=='boolean';
   if(key==='phones'&&pct!==null&&pct<70){delta=input.creditClosed===true?-2.5:input.creditClosed===false?-5:null;}
   const next=pct===null||m.plan===0?null:scale.filter(x=>x[0]>pct&&x[1]>(delta??-Infinity)).at(-1)||null;
   return {key,label:labels[key],plan:m?.plan??null,fact:m?.fact??null,pct,delta,min:creditUnknown?-5:scale.at(-1)[1],max:creditUnknown?-2.5:scale[0][1],next:next?next[0]:null,gap:next&&Number.isFinite(m?.plan)?Math.max(0,m.plan*next[0]/100-m.fact):null,nextDelta:next&&delta!==null?next[1]-delta:null};
 });
 const names=PTT_FOCUS_[input.operator]||[],focus=names.map((label,j)=>({label,metric:input.focus?.[j]??null}));
 const validFocus=x=>x.metric&&Number.isFinite(x.metric.pct)&&x.metric.pct>=0;
 const failed=focus.filter(x=>validFocus(x)&&x.metric.pct<100).length,unknown=3-focus.filter(validFocus).length;
 const penalty=n=>[0,-2.5,-5,-10][n];
 rows.push({key:'focus',label:'Фокусные KPI оператора',delta:unknown===0?penalty(failed):null,min:penalty(Math.min(3,failed+unknown)),max:penalty(failed),focus});
 const clamp=x=>Math.round(Math.max(.7,Math.min(1.4,1+x/100))*10000)/10000;
 const complete=rows.every(r=>r.delta!==null),low=clamp(rows.reduce((a,r)=>a+(r.delta??r.min),0)),high=clamp(rows.reduce((a,r)=>a+(r.delta??r.max),0));
 const coefficient=complete?low:null,validBase=Number.isFinite(base)?base:null;
 const rawLow=rows.reduce((a,r)=>a+(r.delta??r.min),0),rawHigh=rows.reduce((a,r)=>a+(r.delta??r.max),0);
 const gainRange=step=>{
   if(validBase===null||validBase<0)return {gain:null,gainLow:null,gainHigh:null};
   const pts=[rawLow,rawHigh,...[-30-step,-30,40-step,40].filter(x=>x>=rawLow&&x<=rawHigh)];
   const gs=pts.map(x=>Math.max(0,validBase*(clamp(x+step)-clamp(x))));
   return {gain:complete?Math.round(gs[0]*100)/100:null,gainLow:Math.round(Math.min(...gs)*100)/100,gainHigh:Math.round(Math.max(...gs)*100)/100};
 };
 const rec=rows.filter(r=>r.nextDelta>0&&r.gap!==null).map(r=>({label:r.label,target:r.next,gap:r.key==='sim'?Math.ceil(r.gap):r.gap,...gainRange(r.nextDelta),unit:r.key==='phones'||r.key==='accserv'?'₽':r.key==='sim'?'шт.':'п.п.'}));
 focus.filter(x=>validFocus(x)&&x.metric.pct<100).forEach(f=>{
   const step=penalty(failed-1)-penalty(failed),last=penalty(Math.max(0,failed+unknown-1))-penalty(failed+unknown);
   const g=gainRange(Math.min(step,last)),hi=gainRange(Math.max(step,last));
   rec.push({label:f.label,target:100,gap:100-f.metric.pct,gain:complete?g.gain:null,gainLow:g.gainLow,gainHigh:hi.gainHigh,unit:'п.п. выполнения'});
 });
 rec.sort((a,b)=>(b.gainHigh??0)-(a.gainHigh??0)||(a.gap??0)-(b.gap??0));
 return {version:'2026-12',coefficient,low,high,complete,base:validBase,adjusted:complete&&validBase!==null?validBase*coefficient:null,rows,recommendations:rec};
}
function pttWorkedSalon_(rows,key){const sums={};rows.forEach(x=>{if(norm_(x[1])!==key||!x[0]||!Number.isFinite(x[2])||x[2]<=0)return;const s=String(x[0]).trim();sums[s]=(sums[s]||0)+x[2];});const sorted=Object.entries(sums).sort((a,b)=>b[1]-a[1]);return sorted.length&&(!sorted[1]||sorted[0][1]>sorted[1][1])?sorted[0][0]:null;}
// Semantic KPI schema. Coordinates are discovered on each read; no guessing forecast as fact.
function kpiHeaderKey_(x){return String(x??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').replace(/\s*([,()%+\/])\s*/g,'$1').trim();}
function kpiUniqueColumn_(headers,names){
 const keys=names.map(kpiHeaderKey_), matches=[];
 headers.forEach((v,i)=>{if(keys.includes(kpiHeaderKey_(v)))matches.push(i);});
 return matches.length===1?matches[0]:null;
}
function kpiBrand_(v){const x=kpiHeaderKey_(v);return ({'мф':'мф','мегафон':'мф','блн':'блн','билайн':'блн','мтс':'мтс','т2':'т2','теле2':'т2','теле 2':'т2'})[x]||'';}
function kpiHeaderGroups_(top,leaf,operatorHeaders){
 const cols=[];let group='',operator='',block=-1;
 for(let i=0;i<Math.max(top.length,leaf.length);i++){
   const brand=kpiBrand_(operatorHeaders?.[i]);if(brand)operator=brand;
   const title=kpiHeaderKey_(top[i]);
   if(title){group=title;block=i;}
   cols.push({i,group,block,operator,leaf:kpiHeaderKey_(leaf[i])});
 }
 return cols;
}
function kpiResolveColumn_(cols,group,leaves,operator){
 const g=kpiHeaderKey_(group),ls=leaves.map(kpiHeaderKey_),o=kpiBrand_(operator);
 const candidates=cols.filter(c=>c.group===g&&ls.includes(c.leaf));
 // Repeated operator metrics require explicit section markers. Duplicate matches within a section are invalid.
 const selected=o?candidates.filter(c=>c.operator===o):candidates;
 return selected.length===1?selected[0]:null;
}
function kpiReadPair_(cols,row,group,planLabels,factLabels,operator,factGroup,scale){
 const p=kpiResolveColumn_(cols,group,planLabels,operator),f=kpiResolveColumn_(cols,factGroup||group,factLabels,operator);
 if(!p||!f||p.i===f.i||(!factGroup&&p.block!==f.block))return null;
 const a=row[p.i],b=row[f.i],m=scale||1;
 return pttMetric_(Number.isFinite(a)?a*m:null,Number.isFinite(b)?b*m:null);
}
function kpiReportDate_(headers){
 const dates=new Set();
 headers.forEach(r=>r.forEach(v=>{const m=String(v??'').trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);if(!m)return;const d=Number(m[1]),mo=Number(m[2]),y=Number(m[3]);const t=new Date(Date.UTC(y,mo-1,d));if(t.getUTCDate()===d&&t.getUTCMonth()===mo-1&&t.getUTCFullYear()===y)dates.add([String(d).padStart(2,'0'),String(mo).padStart(2,'0'),y].join('.'));}));
 return dates.size===1?[...dates][0]:null;
}
function kpiSalonRow_(rows,leaf,salon){
 const key=norm_(salon);if(!key)return null;
 const labels=['Салон','Салоны','Торговая точка'].map(kpiHeaderKey_);
 const matches=leaf.map((v,i)=>labels.includes(kpiHeaderKey_(v))?i:-1).filter(i=>i>=0);
 if(matches.length>1)return null;
 if(matches.length===1){const found=rows.filter(r=>norm_(r[matches[0]])===key);return found.length===1?found[0]:null;}
 // Economics has no salon label. Accept only one exact match in a column with no metric header.
 const found=[];
 rows.forEach(r=>r.forEach((v,i)=>{if(!kpiHeaderKey_(leaf[i])&&typeof v==='string'&&norm_(v)===key)found.push(r);}));
 return found.length===1?found[0]:null;
}
// Q31: one reconciled monthly fact-hours contract for seller salon and protection.
function pttHoursSummary_(headers,rows,key){
 if(!Array.isArray(headers)||!Array.isArray(rows)||!key||headers.slice(0,5).map(kpiHeaderKey_).join('|')!=='магазин|сотрудник|факт|магазин ут|итого')return null;
 const own=rows.filter(r=>Array.isArray(r)&&norm_(r[1])===key);
 if(!own.length)return null;
 const sums=Object.create(null),names=Object.create(null),mapping=Object.create(null);
 let hours=0;
 for(const r of own){
   const raw=norm_(r[0]),mapped=norm_(r[3]),fact=r[2];
   if(!raw||!Number.isFinite(fact)||fact<0||!Number.isFinite(r[4])||r[4]<0)return null;
   hours+=fact;if(!Number.isFinite(hours))return null;
   if(fact===0)continue;
   if(!mapped||/^(?:#|n\/a$|nan$|undefined$|null$|—$|-)$/.test(mapped)||mapped.startsWith('#'))return null;
   if(mapping[raw]&&mapping[raw]!==mapped)return null;
   mapping[raw]=mapped;
   sums[mapped]=(sums[mapped]||0)+fact;names[mapped]=names[mapped]||String(r[3]).trim();
 }
 if(own.some(r=>Math.abs(r[4]-hours)>1e-8))return null;
 const ranked=Object.keys(sums).sort((a,b)=>sums[b]-sums[a]);
 if(!ranked.length||ranked.length>1&&Math.abs(sums[ranked[0]]-sums[ranked[1]])<=1e-8)return null;
 const winner=ranked[0];
 return {salon:names[winner],salonKey:winner,hours,salonHours:sums[winner],salonCount:ranked.length};
}
function kpiPttHours_(headers,rows,key){
 if(Array.isArray(headers)&&headers.slice(0,5).map(kpiHeaderKey_).join('|')==='магазин|сотрудник|факт|магазин ут|итого')return pttHoursSummary_(headers,rows,key)?.salon??null;
 const store=kpiUniqueColumn_(headers,['Магазин']),fact=kpiUniqueColumn_(headers,['Факт']);
 if(store===null||fact===null)return null;
 // The sheet has several employee tables. Resolve the employee header only inside the fact-hours block.
 const boundaries=headers.map((v,i)=>['магазин ут','салон'].includes(kpiHeaderKey_(v))?i:-1).filter(i=>i>=0);
 const left=Math.max(-1,...boundaries.filter(i=>i<store)),right=Math.min(headers.length,...boundaries.filter(i=>i>store));
 if(fact<=left||fact>=right)return null;
 const emp=kpiUniqueColumn_(headers.slice(left+1,right),['Сотрудник']);
 if(emp===null)return null;
 return pttWorkedSalon_(rows.map(r=>[r[store],r[left+1+emp],r[fact]]),key);
}
// Only sales income enters the protection minimum and the PTT multiplier.
function pttProtectedSales_(earned,headers,rows,key,salon,book){
 const missing={base:null,topUpIfEligible:null,note:'Для защиты бонуса не подтверждены исходные данные'};
 const summary=pttHoursSummary_(headers,rows,key);
 if(!Number.isFinite(earned)||!summary||summary.salonKey!==norm_(salon)||!Array.isArray(book?.salons))return missing;
 const hours=summary.hours;
 const matches=book.salons.filter(s=>s.key===summary.salonKey);
 const grade=book.grade?.[key];
 if(matches.length!==1||!['A','B','C'].includes(grade))return missing;
 const rate=matches[0].rates[grade],topUp=bonusProtection_(earned,hours,rate,true);
 if(topUp===null)return missing;
 // No verified resignation source yet. A positive top-up is conditional.
 return {base:topUp===0?earned:null,topUpIfEligible:topUp,hours,rate,
   note:topUp>0?'Возможная доплата по защите: '+topUp.toLocaleString('ru-RU')+' ₽. Требуется подтвердить право на защиту.':null};
}
function pttLive_(ss,sess,base,cal){
 if(sess.roleTitle!=='ПТТ')return null;
 const input={},notes=[];
 let protectedBase=null;
 if(cal?.month!==12||cal?.year!==2026)return {version:'2026-12',complete:false,unavailable:'Для этого месяца правила мотивации ещё не подтверждены'};
 try{
  const time=sheetByName_(ss,'Рабочее время сотрудников'),eco=sheetByName_(ss,'Экономика'),op=sheetByName_(ss,'Оператор');
  if(!time||!eco||!op)throw Error('missing source');
  const read=(sh,headerRow)=>{const width=sh.getLastColumn();return {headers:sh.getRange(1,1,headerRow,width).getDisplayValues(),rows:sh.getLastRow()>headerRow?sh.getRange(headerRow+1,1,sh.getLastRow()-headerRow,width).getValues():[]};};
  const t=read(time,2),work=pttHoursSummary_(t.headers[1],t.rows,sess.key),salon=work?.salon??null;
  if(!salon)return {...pttMultiplier_(input,protectedBase),notes:['Не определён салон: проверьте заголовки и факт часов'],salon:null};
  const protection=pttProtectedSales_(base,t.headers[1],t.rows,sess.key,salon,salaryBook_(ss,true));
  protectedBase=protection.base;
  if(protection.note)notes.push(protection.note);
  input.operator=/блн|билайн/i.test(salon)?'БЛН':/мтс/i.test(salon)?'МТС':/т2|теле2/i.test(salon)?'Т2':/мф|мегафон/i.test(salon)?'МФ':'';
  const dateOK=x=>/^\d{2}\.12\.2026$/.test(String(x));
  const e=read(eco,5),o=read(op,6),eh=e.headers,oh=o.headers;
  const ed=kpiReportDate_([eh[3]]),od=kpiReportDate_([oh[1]]);
  const er=kpiSalonRow_(e.rows,eh[4],salon),or=kpiSalonRow_(o.rows,oh[5],salon);
  const ec=kpiHeaderGroups_(eh[3],eh[4]),oc=kpiHeaderGroups_(oh[4],oh[5],oh[1]);
  const record=(key,m,label)=>{if(!m)notes.push(label+': отсутствует однозначная пара план/факт или числовое значение');else input[key]=m;};
  if(dateOK(ed)&&er){
    const money=(g)=>kpiReadPair_(ec,er,g,['План, руб'],['Факт, руб']);
    record('phones',money('Тел, руб'),'Телефоны');
    const acc=money('Аксесс'),serv=money('Услуги');
    record('accserv',acc&&serv?pttMetric_(acc.plan+serv.plan,acc.fact+serv.fact):null,'Аксессуары + услуги');
    record('insurance',kpiReadPair_(ec,er,'Страховки',['План доля, %'],['Факт Доля,%'],null,null,100),'Доля страхования');
    const credit=kpiReadPair_(ec,er,'Кредиты',['Доля План %'],['Дол Факт, %']);
    if(credit)input.creditClosed=credit.fact>=credit.plan;else if(!input.phones||input.phones.pct<70)notes.push('Доля кредитов: план/факт не подтверждены');
  }else notes.push('Экономика: дата или точное сопоставление салона не подтверждены');
  if(dateOK(od)&&or){
    const pair=(g,p,f,brand,fg,scale)=>kpiReadPair_(oc,or,g,p,f,brand,fg,scale);
    record('conversion',pair('Конв без Экстра план',['План,%'],['Факт,%'],null,'Конв без Экстра',100),'Конверсия SIM');
    const mnp=pair('MNP',['План'],['Факт']);
    const opMetric=(label,p,f,brand)=>pair(label,[p],[f],brand);
    if(input.operator==='БЛН'){
      input.focus=[null,opMetric('Выручка 1М','План всего','Факт всего','БЛН'),mnp];
      if(pair('50% плана сим с 1 по 15',['План всего'],['Факт,шт']))notes.push('БЛН: найден показатель 50% плана SIM с 1 по 15; соответствие активированным SIM и закрытие периода не подтверждены. KPI пока не начисляется.');
    }
    if(input.operator==='Т2')input.focus=[null,pttProductMetric_(opMetric('Цифровые сервисы','План всего','Факт обор РТК'),opMetric('Подписки ( Wink, Eset, Абон Mixx)','План всего','Факт всего')),null];
    if(input.operator==='МФ')input.focus=[opMetric('Абон МФ + Yota','План, шт','Факт'),null,mnp];
    if(input.operator==='МТС')input.focus=[opMetric('tNPS','План всего','Факт всего'),null,pttProductMetric_(opMetric('Абонементы','План всего','Факт всего'),mnp)];
    const names=PTT_FOCUS_[input.operator]||[];names.forEach((name,i)=>{if(!input.focus?.[i])notes.push('Фокус '+name+': источник или условия не подтверждены');});
  }else notes.push('Оператор: дата или точное сопоставление салона не подтверждены');
  notes.push('Личный SIM: найден расчёт плана GI, но период и сверка плана ещё не подтверждены. Количество SIM в Показателях сотрудников не равно подтверждённым активациям без некорректных ПД и незавершённых MNP МТС.');
  const result=pttMultiplier_(input,protectedBase);
  if(protection.topUpIfEligible!==null){
    protection.baseIfEligible=base+protection.topUpIfEligible;
    protection.adjustedIfEligible=result.complete?protection.baseIfEligible*result.coefficient:null;
  }
  return {...result,protection,salon,work,operator:input.operator,asOf:ed,operatorAsOf:od,notes,provisional:true};
 }catch(e){return {...pttMultiplier_(input,protectedBase),notes:['Не удалось подтвердить источники данных мультипликатора']};}
}

// Q32/Q33: standalone senior seller bonus, never included in PTT or protected sales.
function spBonus_(input){
 const x=input||{},rows=[],work=x.work;
 const salon=typeof work?.salon==='string'&&work.salon.trim()&&typeof work.salonKey==='string'&&norm_(work.salon)===work.salonKey&&Number.isFinite(work.hours)&&work.hours>0?work.salon:null;
 const scoped=!!salon&&x.salonKey===work.salonKey&&/^2026-12$/.test(String(x.period||''));
 const add=(id,label,budget,passed,source)=>{
   const earned=scoped&&typeof passed==='boolean'?(passed?budget:0):null;
   rows.push({id,label,budget,earned,source,status:earned===null?'unknown':earned>0?'passed':'failed'});
 };
 const metric=(m,units)=>m?.verified===true&&m.closed===true&&Number.isFinite(m.plan)&&m.plan>=0&&Number.isFinite(m.fact)&&m.fact>=0&&(!units||(Number.isSafeInteger(m.plan)&&Number.isSafeInteger(m.fact)))?m.fact>=m.plan:null;
 const dov=x.dov,manual=!!dov&&dov.salonKey===work?.salonKey&&dov.period===x.period&&Number.isFinite(dov.pct)&&dov.pct>=0&&dov.pct<=100;
 const d1=metric(x.sim1,true),d2=metric(x.sim2,true);
 add('dov','Чек-лист ДОВ',1000,manual?dov.pct>=90:null,'manual');
 add('sim','Обе SIM-декады',1000,d1===false||d2===false?false:d1===true&&d2===true?true:null,'salon');
 add('services','Услуги',2000,metric(x.services,false),'salon');
 add('mnp','MNP',2000,metric(x.mnp,true),'salon');
 const complete=scoped&&rows.every(r=>r.earned!==null),subtotal=rows.reduce((sum,r)=>sum+(r.earned??0),0),upper=subtotal+rows.reduce((sum,r)=>sum+(r.earned===null?r.budget:0),0);
 return {period:x.period||null,salon,complete,earned:complete?subtotal:null,confirmedSubtotal:subtotal,upper,budget:6000,rows,provisional:!complete};
}
// Q32/Q33: read-only SP observation. Inputs are supplied by the server, not a request.
// v54: Beeline portations by exact unique salon name, not requests or masked lookup zeros.
function spBlnMnpBlock_(heads){
 const top=heads?.[1]||[],leaf=heads?.[2]||[],hits=[];
 for(let i=0;i<top.length;i++)if(kpiHeaderKey_(top[i])==='факт'&&kpiHeaderKey_(top[i+1])==='перенос номера'&&!kpiHeaderKey_(top[i+2])&&kpiHeaderKey_(leaf[i])===kpiHeaderKey_('Код ТТ (формула)')&&kpiHeaderKey_(leaf[i+1])==='код точки продаж'&&kpiHeaderKey_(leaf[i+2])==='кол-во портаций')hits.push(i);
 return hits.length===1?{start:hits[0]+1,width:3}:null;
}
function spBlnMnp_(grid,salon,calendar){
 if(!Array.isArray(grid)||!norm_(salon)||spBlnMnpBlock_(grid)?.start!==1)return null;
 const day=kpiOperatorDateDay_(grid[0]?.[2],calendar);
 if(day===null)return null;
 const row=kpiRowUnique_(grid,3,0,salon,norm_),fact=row?.[2];
 if(!Number.isSafeInteger(fact)||fact<0||!String(row[1]??'').trim()||String(row[1]).startsWith('#'))return null;
 return {fact,date:String(day).padStart(2,'0')+calendar.date.slice(2)};
}
function spReadBlnMnp_(book){
 try{
   const sh=sheetByName_(book,'Билайн');
   if(!sh||sh.getLastRow()<4||sh.getLastColumn()<3)return [];
   const block=spBlnMnpBlock_(sh.getRange(1,1,3,sh.getLastColumn()).getDisplayValues());
   if(!block)return [];
   const tz=book.getSpreadsheetTimeZone()||Session.getScriptTimeZone();
   return sh.getRange(1,block.start,sh.getLastRow(),3).getValues().map((row,i)=>row.map(v=>v instanceof Date?i<3?Utilities.formatDate(v,tz,'dd.MM.yyyy'):'':v));
 }catch(e){return [];}
}
function spSource_(work,plan,eco,op,calendar,primary){
 const period='2026-12',result={work,salonKey:work?.salonKey,period,observed:{},issues:[]};
 if(!work||!calendar?.date||calendar.issues?.length||!Number.isInteger(calendar.day)||calendar.dim!==31||!/^\d{2}\.12\.2026$/.test(calendar.date)||Number(calendar.date.slice(0,2))!==calendar.day||kpiReportDate_([[calendar.date]])!==calendar.date||kpiResultGeneralDate_(eco)!==calendar.date||kpiResultGeneralDate_(op)!==calendar.date){result.issues.push('Период и даты источников не подтверждены');return result;}
 const ps=kpiResultIdentity_(plan,'plan'),es=kpiResultIdentity_(eco,'eco'),os=kpiResultIdentity_(op,'op');
 const p=kpiResultRow_(plan,ps,work.salon),e=kpiResultRow_(eco,es,work.salon),o=kpiResultRow_(op,os,work.salon);
 if(!p||!e||!o||!e.code||e.code!==o.code||(p.code&&p.code!==e.code)){result.issues.push('Салон или код ТТ не подтверждены');return result;}
 const brandOf=(spec,grid,row,local)=>{const i=kpiUniqueColumn_(grid[spec.start-(local?1:2)],['Бренд']);return i===null?'':kpiBrand_(row[i]);};
 const brand=brandOf(ps,plan,p.row,true);
 if(!brand||brand!==brandOf(es,eco,e.row,false)||brand!==brandOf(os,op,o.row,false)){result.issues.push('Бренд салона не подтверждён');return result;}
 result.code=e.code;
 const sims=kpiResultSim_(plan,op,p.row,o.row).values,services=kpiResultMoney_(plan,eco,p.row,e.row).values.serv,mnp=kpiResultMnp_(plan,op,p.row,o.row);
 const mnpPrimary=brand==='т2'?rutOperatorPrimary_(primary?.t2Mnp,'t2Mnp',o.code,calendar):brand==='блн'?spBlnMnp_(primary?.blnMnp,work.salon,calendar):null;
 const mnpDate=mnpPrimary?(brand==='блн'?{date:mnpPrimary.date,day:Number(mnpPrimary.date.slice(0,2))}:kpiResultOperatorCalendar_('mnp',brand,op,o.row,primary?.headers,calendar,mnp.fact)):null;
 const put=(key,pair,units,closed,verified,date)=>{
   const valid=Number.isFinite(pair?.plan)&&pair.plan>=0&&Number.isFinite(pair?.fact)&&pair.fact>=0&&(!units||(Number.isSafeInteger(pair.plan)&&Number.isSafeInteger(pair.fact)));
   result[key]={plan:pair?.plan??null,fact:pair?.fact??null,verified:valid&&verified===true,closed:closed===true};
   result.observed[key]={...result[key],date:date||null};
 };
 // The summary may contain lookup-generated zeros. Keep SIM/services as observations until
 // primary completeness for the period is established; date alone is not confirmation.
 put('sim1',sims.sim1,true,calendar.day>=10,false,calendar.date);
 put('sim2',sims.sim2,true,calendar.day>=20,false,calendar.date);
 put('services',services,false,calendar.day===31,false,calendar.date);
 const mnpOK=!!mnpPrimary&&!!mnpDate&&mnpPrimary.fact===mnp.fact&&mnpPrimary.date===mnpDate.date;
 put('mnp',mnp,true,calendar.day===31&&mnpDate?.day===31,mnpOK,mnpDate?.date);
 result.issues.push('ДОВ: ручное значение не подключено','SIM: не подтверждена полнота корректировок декад','Услуги: полнота выручки не подтверждена; в декабрьском источнике выявлена повреждённая ссылка');
 if(!mnpOK)result.issues.push('MNP: первичный факт портаций не подтверждён');
 return result;
}
function spLive_(ss,sess,cal,access){
 if(sess?.roleTitle!=='СП'||sess.manager||!Array.isArray(access)||access.filter(a=>a.key===sess.key).length!==1)return null;
 const period='2026-12',fail=message=>({...spBonus_({period}),observed:{},issues:[message],payrollConfirmed:false});
 if(cal?.year!==2026||cal?.month!==12)return fail('Мотивация для этого месяца не подтверждена');
 try{
   const id=kpiSpreadsheetIdRaw_(ss);if(!id)return fail('Источник KPI не найден');
   const book=SpreadsheetApp.openById(id);
   if(!/^kpi осс декабрь (?:20)?26(?:\s*\([^)]*\))?$/i.test(book.getName().trim()))return fail('Месячная книга KPI не подтверждена');
   const time=sheetByName_(book,'Рабочее время сотрудников');
   if(!time||time.getLastRow()<2)return fail('Источник часов не найден');
   const hours=time.getRange(1,1,time.getLastRow(),5).getValues();
   const work=pttHoursSummary_(hours[0],hours.slice(1),sess.key);
   if(!work)return fail('Основной салон не определён');
   const plan=rutFreshGrid_(ss,'План'),eco=rutFreshGrid_(book,'Экономические KPI'),op=rutFreshGrid_(book,'Операторские таргеты');
   const today=Utilities.formatDate(new Date(),ss.getSpreadsheetTimeZone()||Session.getScriptTimeZone(),'dd.MM.yyyy');
   const calendar=kpiResultCalendar_(eco,op,true,true,cal,today);
   const primary={t2Mnp:rutReadPrimary_(book,'Т2','t2Mnp'),blnMnp:spReadBlnMnp_(book),headers:readOperatorDateHeaders_(book)};
   const data=spSource_(work,plan,eco,op,calendar,primary);
   if(kpiSpreadsheetIdRaw_(ss)!==id)return fail('Источник KPI изменился');
   const current=readAccessRaw_(ss).filter(a=>a.key===sess.key);
   if(current.length!==1||current[0].roleTitle!=='СП'||current[0].manager)return null;
   const manual=spDovForBonus_(data,id);
   if(manual.value){data.dov=manual.value;data.issues=data.issues.filter(x=>x!=='ДОВ: ручное значение не подключено');}
   return {...spBonus_(data),observed:data.observed,issues:data.issues,work,dovStatus:manual.status,dovPct:manual.value?.pct??null,payrollConfirmed:false};
 }catch(e){return fail('Источники мотивации СП не подтверждены');}
}
// Q33: restricted DOV administration, disabled unless explicitly enabled on the new deployment.
function spDovKey_(scope){
 return 'sp:dov:v1:'+encodeURIComponent(scope.bookId)+':'+scope.period+':'+encodeURIComponent(scope.code);
}
function spDovForBonus_(data,bookId){
 const fail=status=>({status,value:null});
 try{
   if(!data?.code||!data.work||data.work.salonKey!==data.salonKey||data.period!=='2026-12'||!bookId)return fail('scope_unavailable');
   const props=PropertiesService.getScriptProperties();
   if(props.getProperty('SP_DOV_ENABLED')!=='1')return fail('disabled');
   const scope={bookId,period:data.period,code:data.code,salonKey:data.salonKey};
   const state=spDovState_(props.getProperty(spDovKey_(scope)),scope);
   if(!state)return fail('state_invalid');
   if(state.pct===null)return fail('missing');
   return {status:'recorded',value:{period:scope.period,salonKey:scope.salonKey,pct:state.pct}};
 }catch(e){return fail('source_unavailable');}
}
function spDovState_(raw,scope){
 if(raw==null)return {revision:0,pct:null,history:[]};
 let x;try{x=JSON.parse(raw);}catch(e){return null;}
 if(!x||x.period!==scope.period||x.code!==scope.code||x.bookId!==scope.bookId||x.salonKey!==scope.salonKey||!Number.isSafeInteger(x.revision)||x.revision<1||!Array.isArray(x.history)||x.history.length!==x.revision||x.history.length>40)return null;
 const validPct=p=>p===null||Number.isFinite(p)&&p>=0&&p<=100;
 if(!validPct(x.pct))return null;
 let prev=null;
 for(let i=0;i<x.history.length;i++){
   const h=x.history[i];
   if(!h||h.revision!==i+1||h.before!==prev||!validPct(h.after)||typeof h.actor!=='string'||!h.actor||typeof h.at!=='string'||!Number.isFinite(Date.parse(h.at)))return null;
   prev=h.after;
 }
 return prev===x.pct?x:null;
}
function spDovChange_(state,scope,pct,revision,actor,at){
 if(!state||!Number.isSafeInteger(revision)||revision<0||revision!==state.revision)return {error:'revision_conflict'};
 if(pct!==null&&(!Number.isFinite(pct)||pct<0||pct>100))return {error:'bad_value'};
 if(typeof actor!=='string'||!actor||typeof at!=='string'||!Number.isFinite(Date.parse(at)))return {error:'bad_context'};
 if(state.pct===pct)return {ok:true,unchanged:true,state};
 if(state.history.length>=40)return {error:'history_limit'};
 const next={...scope,pct,revision:state.revision+1,history:[...state.history,{revision:state.revision+1,before:state.pct,after:pct,actor,at}]};
 if(encodeURIComponent(JSON.stringify(next)).replace(/%[0-9A-F]{2}/g,'x').length>7500)return {error:'history_limit'};
 return {ok:true,state:next};
}
function spDovScope_(ss,code){
 if(typeof code!=='string'||!code.trim()||code.length>80||code!==code.trim()||/^#|^(?:nan|null|undefined|[-–—])$/i.test(code))return null;
 const id=kpiSpreadsheetIdRaw_(ss);if(!id)return null;
 const book=SpreadsheetApp.openById(id);
 if(!/^kpi осс декабрь (?:20)?26(?:\s*\([^)]*\))?$/i.test(book.getName().trim()))return null;
 const cal=readScheduleRaw_(ss).cal;if(cal.year!==2026||cal.month!==12)return null;
 const plan=rutFreshGrid_(ss,'План'),eco=rutFreshGrid_(book,'Экономические KPI'),op=rutFreshGrid_(book,'Операторские таргеты');
 const es=kpiResultIdentity_(eco,'eco'),os=kpiResultIdentity_(op,'op'),ps=kpiResultIdentity_(plan,'plan');
 if(!es||!os||!ps)return null;
 const row=kpiRowUnique_(eco,es.start,es.code,code,v=>String(v??'').trim());
 if(!row)return null;
 const salon=String(row[es.salon]??'').trim(),p=kpiResultRow_(plan,ps,salon),e=kpiResultRow_(eco,es,salon),o=kpiResultRow_(op,os,salon);
 if(!p||!e||!o||e.code!==code||o.code!==code||(p.code&&p.code!==code))return null;
 const brand=(g,s,r,local)=>{const i=kpiUniqueColumn_(g[s.start-(local?1:2)],['Бренд']);return i===null?'':kpiBrand_(r[i]);};
 const b=brand(plan,ps,p.row,true);
 if(!b||b!==brand(eco,es,e.row,false)||b!==brand(op,os,o.row,false))return null;
 return {period:'2026-12',bookId:id,code,salonKey:norm_(salon),salon,brand:b};
}
// v58b: DOV administration is always territory-scoped, regardless of the guest flag.
function spDovTerritory_(ss,user,access,scope){
 if(user?.roleTitle!=='ТМ'||user.manager!==true||!scope?.bookId||!scope.code||!scope.salonKey||!scope.brand||scope.period!=='2026-12'||kpiSpreadsheetIdRaw_(ss)!==scope.bookId)return false;
 const book=SpreadsheetApp.openById(scope.bookId);
 const index=q34Territory_(rutFreshGrid_(book,'Сопоставления',true),access),allowed=q34UserScope_(index,access,user,null);
 const hits=allowed?.shops.filter(s=>s.key===scope.salonKey&&s.code===scope.code&&s.brand===scope.brand)||[];
 return hits.length===1&&kpiSpreadsheetIdRaw_(ss)===scope.bookId;
}
function spDovRoute_(req){
 try{
   const props=PropertiesService.getScriptProperties();
   if(props.getProperty('SP_DOV_ENABLED')!=='1')return {error:'feature_disabled'};
   if(!['sp_dov_get','sp_dov_save','sp_dov_history'].includes(req?.action)||typeof req.token!=='string'||!req.token)return {error:'auth'};
   const ss=ss_(),ctx={},user=sessionUser_(ss,req.token,ctx);
   const authorized=(u,c)=>!!u&&u.manager===true&&u.roleTitle==='ТМ'&&Array.isArray(c.access)&&c.access.filter(a=>a.key===u.key).length===1;
   if(!user)return {error:'auth'};
   if(!authorized(user,ctx))return {error:'forbidden'};
   if(req.period!=='2026-12'||typeof req.code!=='string')return {error:'bad_request'};
   if(req.action==='sp_dov_save'&&(!Object.prototype.hasOwnProperty.call(req,'pct')||req.pct!==null&&(!Number.isFinite(req.pct)||req.pct<0||req.pct>100)||!Number.isSafeInteger(req.revision)||req.revision<0))return {error:'bad_value'};
   const scope=spDovScope_(ss,req.code);if(!scope)return {error:'scope_unavailable'};
   if(!spDovTerritory_(ss,user,ctx.access,scope))return {error:'forbidden'};
   const lock=LockService.getScriptLock();if(!lock.tryLock(10000))return {error:'busy'};
   try{
     const check={},current=sessionUser_(ss,req.token,check);
     if(!current||current.key!==user.key||!authorized(current,check))return {error:'forbidden'};
     if(props.getProperty('SP_DOV_ENABLED')!=='1')return {error:'feature_disabled'};
     const again=spDovScope_(ss,req.code);
     if(!again||JSON.stringify(again)!==JSON.stringify(scope)||!spDovTerritory_(ss,current,check.access,again))return {error:'scope_changed'};
     const key=spDovKey_(scope);
     const state=spDovState_(props.getProperty(key),scope);if(!state)return {error:'state_invalid'};
     const response=s=>({ok:true,period:scope.period,code:scope.code,salon:scope.salon,pct:s.pct,revision:s.revision,payrollConfirmed:false});
     if(req.action==='sp_dov_get')return response(state);
     if(req.action==='sp_dov_history')return {...response(state),history:state.history.filter(h=>h.actor===current.key).map(h=>({revision:h.revision,before:h.before,after:h.after,actor:h.actor,at:h.at})),historyLimit:40};
     const next=spDovChange_(state,scope,req.pct,req.revision,current.key,new Date().toISOString());
     if(!next.ok)return next;
     if(!next.unchanged)props.setProperty(key,JSON.stringify(next.state));
     return response(next.state);
   }finally{lock.releaseLock();}
 }catch(e){return {error:'source_unavailable'};}
}
function sellerData_(ss, sess, access) {
  const allowed = {};
  access.forEach(function (a) { if (!a.manager) allowed[a.key] = true; });
  // в рейтинг попадают только продавцы из списка «Доступ» (руководители и посторонние — нет)
  const sellers = readPlan_(ss).filter(function (s) { return allowed[norm_(s.name)]; });
  const income = readIncome_(ss);

  sellers.forEach(function (s) {
    if (s.rating !== null && s.rating !== undefined) { s.score = s.rating; return; }
    const pcts = s.metrics.filter(function (m) { return m.planMonth > 0; }).map(function (m) { return m.pct; });
    s.score = pcts.length ? pcts.reduce(function (a, b) { return a + b; }, 0) / pcts.length : 0;
  });
  // общий рейтинг — по обороту (телефоны + аксессуары + услуги + страховки, ₽); при равенстве — по месту из таблицы
  const ranked = sellers.slice().sort(function (a, b) {
    const ta = turnover_(a), tb = turnover_(b);
    return ta !== tb ? tb - ta : (a.place || 9999) - (b.place || 9999);
  });
  const meKey = sess.key, avatarKeys = avatarRatingKeys_(access);
  const rating = ranked.map(function (s, i) {
    const key = norm_(s.name);
    const row = { place: i + 1, name: short_(s.name), score: Math.round(turnover_(s)), me: key === meKey };
    if (avatarKeys[key]) row.avatarKey = avatarKeys[key];
    return row;
  });
  const me = sellers.filter(function (s) { return norm_(s.name) === meKey; })[0];
  if (!me) return { error: 'no_data' };

  const inc = income.byName[meKey] || { days: [] };
  const sched = readSchedule_(ss), mySched = sched.people[meKey] || null;
  const worked = inc.days.filter(function (d) { return d.v !== null; });
  const total = worked.reduce(function (a, d) { return a + d.v; }, 0);
  // «Отработано смен» везде одно и то же число — по графику (смены до сегодняшнего дня); если графика нет — по дням с доходом
  const shifts = (mySched && mySched.done > 0) ? mySched.done : (worked.filter(function (d) { return d.v > 0; }).length || worked.length);
  return {
    role: 'seller', name: me.name, month: income.month || '', updated: new Date().toISOString(), lastCheck: lastCheck_(ss), grade: (function () { try { return salaryBook_(ss,income.month==='Декабрь 2026').grade[meKey] || ''; } catch (e) { return ''; } })(),
    place: rating.filter(function (r) { return r.me; })[0].place, total: rating.length,
    tt: me.tt || (kpiShops_(ss, access)[meKey] || []).join(' · '), hours: me.hours, metrics: me.metrics, quality: me.quality, score: Math.round(me.score),
    schedule: mySched ? { planned: mySched.planned, done: mySched.done, left: mySched.left } : null, cal: sched.cal,
    next3: next3_(sched, mySched, primarySalon_(ss, meKey, me.tt || (kpiShops_(ss, access)[meKey] || [])[0] || '')),
    pointRes: salonResults_(ss, primarySalon_(ss, meKey, me.tt || (kpiShops_(ss, access)[meKey] || [])[0] || '')),
    bonus: { total: total, shifts: shifts, avgDaily: shifts ? total / shifts : 0, days: worked, groups: inc.groups || null, groupsTotal: inc.gtotal === undefined ? null : inc.gtotal },
    pttMultiplier: pttLive_(ss,sess,worked.length&&income.month==='Декабрь 2026'?total:null,sched.cal),
    // SP bonus is attached outside the shared personal cache in data_.
    rating: rating, ratings: ratingsFor_(sellers, meKey, screenQty_(ss), avatarKeys),
  };
}


/* ---------- «Результаты торговой точки»: цели салона продавца ---------- */
// Основной салон продавца — где у него больше всего плановых часов («Свод графика»); при равенстве — колонка «Торговая точка».
function primarySalon_(ss, personKey, fallback) {
  try {
    const h = scheduleHours_(ss)[personKey]; if (!h) return fallback || '';            // часы по салонам считаем из «График» (раньше — сводная «Свод графика»)
    let best = '', bh = -1, tie = false;
    Object.keys(h).forEach(function (sl) { if (h[sl] > bh) { bh = h[sl]; best = sl; tie = false; } else if (h[sl] === bh && bh > 0) tie = true; });
    if (tie && fallback) return fallback;
    return bh > 0 ? best : (fallback || '');
  } catch (e) { return fallback || ''; }
}
// Универсальный шаблон «Результаты торговой точки» (как лист «Шаблон»): ПЛАН — основная таблица, лист «План»;
// ФАКТ — книга KPI ОСС («Экономические KPI» и «Операторские таргеты»); остаток / на день / вып.% / прогноз% — формулы шаблона.
// Колонки заданы буквами (проверены по факту на салоне КЗН Зорге 75 БЛН). eco = «Экономические KPI», op = «Операторские таргеты».
const RES_SPEC_ = [
  { title: 'Экономика', rows: [
    { id: 'phones', label: 'Телефоны руб', money: true },
    { id: 'acc',    label: 'Аксессуары',   money: true },
    { id: 'serv',   label: 'Услуги',       money: true },
    { id: 'accserv', label: 'АКС+Услуги',  sum: ['acc', 'serv'] },
    { id: 'ins',    label: 'Страховки',    money: true },
    { id: 'insShare', label: 'Страховки доля', insuranceShare: true, pctUnit: true },
    { id: 'ya',     label: 'ЯА',           yaUnits: true },
    { id: 'attach', label: 'Аттачмент, шт/смартфон', attachment: true, ratio: true },
    { id: 'credRev', label: 'Кредитная выручка', money: true },
    { id: 'credApp', label: 'Кредитная заявка',  creditApps: true },
    { id: 'sellout', label: 'Sell out', sellOut: true } ] },
  { title: '@OPER', rows: [
    { id: 'sim1', label: 'Сим декада 1', simUnits: true },
    { id: 'sim2', label: 'Сим декада 2', simUnits: true },
    { id: 'simT', label: 'Сим итого',    simUnits: true },
    { id: 'mnp',  label: 'МНП',          mnpUnits: true },
    { id: 'shpd', label: 'ШПД',          shpdUnits: true },
    { id: 'act',  label: 'SIM 1–15 Билайн', firstHalfSim: true } ] },
  { title: 'Фокусное направление', rows: [
    { id: 'combo', label: 'Комбо М, шт', comboUnits: true },
    { id: 'bp',    label: 'БП, шт', serviceUnits: true },
    { id: 'packages', label: 'Пакетные услуги, шт', serviceUnits: true } ] },
];
function colIdx_(L) { let n = 0; String(L).split('').forEach(function (ch) { n = n * 26 + ch.charCodeAt(0) - 64; }); return n - 1; }
function resNum_(v) { return typeof v === 'number' ? v : num_(v); }
function readResSheet_(book, name, key) {
  return cached_(key, TTL_, function () {
    const sh = book && sheetByName_(book, name); if (!sh) return [];
    return sh.getDataRange().getValues().map(function (r, i) { return r.map(function (c) { return (c instanceof Date) ? (i < 3 && (name === 'Экономические KPI' || name === 'Операторские таргеты') ? Utilities.formatDate(c, book.getSpreadsheetTimeZone() || Session.getScriptTimeZone(), 'dd.MM.yyyy') : '') : c; }); });
  });
}
// Resolve the detail identity columns independently of the KPI values.
function kpiResultIdentity_(grid,kind){
 const local=kind==='plan';
 const names=local?['Салон']:['Наименование ТТ','Название ТТ'];
 const h=kpiDetailHeader_(grid,[['ТМ'],['Бренд'],names]);
 if(h<0)return null;
 const header=grid[h],codeLabels=['Код','Код ТТ'];
 const codes=header.filter(x=>codeLabels.map(kpiHeaderKey_).includes(kpiHeaderKey_(x)));
 if(codes.length>1||(!local&&codes.length!==1))return null;
 return {start:h+(local?1:2),salon:kpiUniqueColumn_(header,names),code:kpiUniqueColumn_(header,codeLabels),requireCode:!local};
}
function kpiResultRow_(grid,spec,salon){
 if(!spec||!norm_(salon))return null;
 const row=kpiRowUnique_(grid,spec.start,spec.salon,salon);
 if(!row)return null;
 const key=v=>String(v??'').trim();
 const code=spec.code==null?'':key(row[spec.code]);
 // The local plan has no TT code; external detail reports must have a verified, nonempty code.
 if(spec.requireCode&&(!code||/^#|^(?:nan|null|undefined|[-–—])$/i.test(code)))return null;
 if(code&&!kpiRowUnique_(grid,spec.start,spec.code,code,key))return null;
 return {row,code};
}
function kpiResultRows_(plan,eco,op,salon){
 const p=kpiResultRow_(plan,kpiResultIdentity_(plan,'plan'),salon);
 let e=kpiResultRow_(eco,kpiResultIdentity_(eco,'eco'),salon);
 let o=kpiResultRow_(op,kpiResultIdentity_(op,'op'),salon);
 const issues=[];
 if(!p)issues.push('План: салон отсутствует или неоднозначен');
 if(!e)issues.push('Экономические KPI: салон или код ТТ отсутствует или неоднозначен');
 if(!o)issues.push('Операторские таргеты: салон или код ТТ отсутствует или неоднозначен');
 if(e&&o&&e.code&&o.code&&e.code!==o.code){e=null;o=null;issues.push('Коды ТТ в источниках не совпадают');}
 return {plan:p&&p.row,eco:e&&e.row,op:o&&o.row,issues};
}
// Plan comes from local Plan; actual comes from the named external KPI block.
// This isolated contract covers the five money metrics only.
function kpiResultMoney_(plan,eco,prow,erow){
 const specs={phones:['Телефоны','Тел, руб'],acc:['Аксесс','Аксесс'],serv:['Услуги','Услуги'],ins:['Страховки','Страховки'],credRev:['Кредитование','Кредиты']};
 const ps=kpiResultIdentity_(plan,'plan'),es=kpiResultIdentity_(eco,'eco');
 const ph=ps?plan[ps.start-1]:[],eh=es?es.start-2:-1;
 const cols=eh>0?kpiHeaderGroups_(eco[eh-1],eco[eh]):[];
 const out={values:{},issues:[]};
 const number=(row,i)=>{if(!row||i==null||i<0)return null;const v=row[i];if(typeof v!=='number'&&typeof v!=='string')return null;if(typeof v==='string'&&/%/.test(v))return null;const n=pctVal_(v);return Number.isFinite(n)?n:null;};
 Object.keys(specs).forEach(id=>{
   const [label,group]=specs[id],pi=kpiUniqueColumn_(ph,[label]),fi=kpiGroupIndex_(cols,[group],['Факт, руб']);
   const p=number(prow,pi),f=number(erow,fi);
   if(pi==null||pi<0)out.issues.push('План: '+label+' — столбец отсутствует или неоднозначен');
   else if(p===null)out.issues.push('План: '+label+' — значение отсутствует или некорректно');
   if(fi<0)out.issues.push('Экономические KPI: '+group+' — факт отсутствует или неоднозначен');
   else if(f===null)out.issues.push('Экономические KPI: '+group+' — значение факта отсутствует или некорректно');
   out.values[id]={plan:p,fact:f};
 });
 return out;
}
// Credit applications are counts, not rubles, credit contracts, share or forecasts.
function kpiResultCreditApps_(eco,erow){
 const es=kpiResultIdentity_(eco,'eco'),h=es?es.start-2:-1;
 const cols=h>0?kpiHeaderGroups_(eco[h-1],eco[h]):[];
 const pi=kpiGroupIndex_(cols,['Кредиты'],['План заявок']),fi=kpiGroupIndex_(cols,['Кредиты'],['Факт заявок']);
 const read=i=>{if(!erow||i<0)return null;const v=erow[i];if(typeof v!=='number'&&typeof v!=='string')return null;if(typeof v==='string'&&/%/.test(v))return null;const n=pctVal_(v);return Number.isSafeInteger(n)&&n>=0?n:null;};
 const plan=read(pi),fact=read(fi),issues=[];
 if(plan===null)issues.push('Экономические KPI: план кредитных заявок отсутствует или некорректен');
 if(fact===null)issues.push('Экономические KPI: факт кредитных заявок отсутствует или некорректен');
 return {plan,fact,issues};
}
// Sell_Out plan and fact must come from the same explicitly named KPI block.
// Do not substitute Kaspersky, Trade-In or a combined Sell_Out + TI block.
function kpiResultSellOut_(eco,erow){
 const es=kpiResultIdentity_(eco,'eco'),h=es?es.start-2:-1;
 const cols=h>0?kpiHeaderGroups_(eco[h-1],eco[h]):[];
 const own=cols.filter(c=>c.group===kpiHeaderKey_('Sell_Out'));
 const unique=new Set(own.map(c=>c.block)).size===1;
 const pi=unique?kpiGroupIndex_(own,['Sell_Out'],['План']):-1;
 const fi=unique?kpiGroupIndex_(own,['Sell_Out'],['Факт']):-1;
 const read=i=>{if(!erow||i<0)return null;const v=erow[i];if(typeof v!=='number'&&typeof v!=='string')return null;if(typeof v==='string'&&/%/.test(v))return null;const n=pctVal_(v);return Number.isSafeInteger(n)&&n>=0?n:null;};
 const plan=read(pi),fact=read(fi),issues=[];
 if(plan===null)issues.push('Экономические KPI: план Sell out отсутствует или некорректен');
 if(fact===null)issues.push('Экономические KPI: факт Sell out отсутствует или некорректен');
 return {plan,fact,issues};
}
// Combo units are distinct from the Combo share and its attainment/forecast.
// Keep the local monthly plan as the primary source; the exact external unit plan
// is a fallback only for missing local data. Record discrepancies explicitly.
function kpiResultCombo_(plan,eco,prow,erow){
 const ps=kpiResultIdentity_(plan,'plan'),es=kpiResultIdentity_(eco,'eco'),h=es?es.start-2:-1;
 const ph=ps?plan[ps.start-1]:[],cols=h>0?kpiHeaderGroups_(eco[h-1],eco[h]):[];
 const own=cols.filter(c=>c.group===kpiHeaderKey_('Комбо'));
 const unique=new Set(own.map(c=>c.block)).size===1;
 const pi=kpiUniqueColumn_(ph,['Комбо шт']);
 const ep=unique?kpiGroupIndex_(own,['Комбо'],['План шт Комбо']):-1;
 const fi=unique?kpiGroupIndex_(own,['Комбо'],['Факт шт Комбо']):-1;
 const read=(row,i)=>{if(!row||i==null||i<0)return null;const v=row[i];if(typeof v!=='number'&&typeof v!=='string')return null;if(typeof v==='string'&&/%/.test(v))return null;const n=pctVal_(v);return Number.isSafeInteger(n)&&n>=0?n:null;};
 const local=read(prow,pi),external=read(erow,ep),fact=read(erow,fi),issues=[];
 if(local===null)issues.push('План: Комбо шт — значение или столбец отсутствует или некорректен');
 if(local!==null&&external!==null&&local!==external)issues.push('Комбо шт: планы локального листа и KPI ОСС расходятся; используется локальный план');
 const value=local!==null?local:external;
 if(local===null&&external!==null)issues.push('Комбо шт: используется план KPI ОСС');
 if(value===null)issues.push('Комбо шт: подтверждённый план отсутствует');
 if(fact===null)issues.push('Экономические KPI: факт Комбо шт отсутствует или некорректен');
 return {plan:value,fact,issues};
}
// Separate unit counts: no confirmed rule permits adding BP and package services.
// Neither source contains a verified unit target for these rows.
function kpiResultServiceUnits_(eco,erow){
 const es=kpiResultIdentity_(eco,'eco'),h=es?es.start-2:-1;
 const cols=h>0?kpiHeaderGroups_(eco[h-1],eco[h]):[];
 const own=cols.filter(c=>c.group===kpiHeaderKey_('Услуги'));
 const unique=new Set(own.map(c=>c.block)).size===1;
 const read=i=>{if(!erow||i<0)return null;const v=erow[i];if(typeof v!=='number'&&typeof v!=='string')return null;if(typeof v==='string'&&/%/.test(v))return null;const n=pctVal_(v);return Number.isSafeInteger(n)&&n>=0?n:null;};
 const issues=[],values={};
 for(const [id,label,leaf] of [['bp','БП','БП,шт'],['packages','Пакетные услуги','Пакеты, шт']]){
   const i=unique?kpiGroupIndex_(own,['Услуги'],[leaf]):-1,fact=read(i);
   if(fact===null)issues.push('Экономические KPI: '+label+' — количество отсутствует или некорректно');
   values[id]={plan:null,fact};
 }
 return {values,issues};
}
// Insurance share uses the salon-specific ratio from the explicit KPI target.
// Remaining rubles are measured against CURRENT phone turnover, not a future forecast.
function kpiResultInsuranceShare_(eco,erow,money){
 const es=kpiResultIdentity_(eco,'eco'),h=es?es.start-2:-1;
 const cols=h>0?kpiHeaderGroups_(eco[h-1],eco[h]):[];
 const own=cols.filter(c=>c.group===kpiHeaderKey_('Страховки'));
 const unique=new Set(own.map(c=>c.block)).size===1;
 const pi=unique?kpiGroupIndex_(own,['Страховки'],['План доля, %']):-1;
 const raw=erow&&pi>=0?erow[pi]:null;
 const n=typeof raw==='number'||typeof raw==='string'?pctVal_(raw):null;
 const plan=Number.isFinite(n)&&n>=0&&n<=1?n*100:null;
 const phones=money.phones&&money.phones.fact,insurance=money.ins&&money.ins.fact;
 const fact=Number.isFinite(phones)&&phones>0&&Number.isFinite(insurance)?insurance/phones*100:null;
 const rest=plan!==null&&fact!==null?phones*(plan/100)-insurance:null;
 const issues=[];
 if(plan===null)issues.push('Экономические KPI: план доли страховок отсутствует или некорректен');
 if(fact===null)issues.push('Доля страховок: нет подтверждённой выручки страховок или положительной выручки телефонов');
 return {plan,fact,rest,issues};
}
// KPI OSS wraps the attachment lookup in IFERROR(...;0), so verify the primary
// attachment row and positive smartphone denominator before accepting its ratio.
// No verified salon target was found; do not infer a target from the old constant.
function kpiResultAttachment_(eco,erow,source,salon){
 const es=kpiResultIdentity_(eco,'eco'),h=es?es.start-2:-1;
 const cols=h>0?kpiHeaderGroups_(eco[h-1],eco[h]):[];
 const own=cols.filter(c=>c.group===kpiHeaderKey_('Аттачмент'));
 const fi=own.length===1?kpiGroupIndex_(own,['Аттачмент'],['']):-1;
 // The source has repeated smartphone headings in other sections. Resolve only
 // the primary TT block by the adjacent, explicitly named ratio column.
 const headers=source[0]||[],si=kpiUniqueColumn_(headers,['ТТ']);
 const sectionKeys=['ТТ','КУ','ФИО','Регион','Названия строк','Сотрудник'].map(kpiHeaderKey_);
 const end=si==null?-1:headers.findIndex((v,i)=>i>si&&sectionKeys.includes(kpiHeaderKey_(v)));
 const section=si==null?[]:headers.slice(si+1,end<0?headers.length:end);
 const relativeRatio=kpiUniqueColumn_(section,['Проник-е допов']),relativeCount=kpiUniqueColumn_(section,['Смартфоны']);
 const ri=relativeRatio==null?-1:si+1+relativeRatio,ni=relativeCount==null?-1:si+1+relativeCount;
 const row=si!=null?kpiRowUnique_(source,1,si,salon):null;
 const read=(r,i)=>{if(!r||i==null||i<0)return null;const v=r[i];if(typeof v!=='number'&&typeof v!=='string')return null;if(typeof v==='string'&&/%/.test(v))return null;const n=pctVal_(v);return Number.isFinite(n)&&n>=0?n:null;};
 const count=read(row,ni),primary=read(row,ri),reported=read(erow,fi);
 const valid=Number.isSafeInteger(count)&&count>0&&primary!==null&&reported!==null&&Math.abs(primary-reported)<1e-8;
 const issues=['Аттачмент: подтверждённый норматив не найден'];
 if(!valid)issues.push('Аттачмент: первичный источник отсутствует, неоднозначен или не совпадает с KPI ОСС');
 return {plan:null,fact:valid?primary:null,smartphones:valid?count:null,issues};
}
// Monthly SIM fact is the official net/adjusted total, not the sum of decades.
// Local monthly and decade plans retain their distinct meanings.
function kpiResultSim_(plan,op,prow,orow){
 const ps=kpiResultIdentity_(plan,'plan'),os=kpiResultIdentity_(op,'op'),h=os?os.start-2:-1;
 const ph=ps?plan[ps.start-1]:[],cols=h>0?kpiHeaderGroups_(op[h-1],op[h]):[];
 const specs={sim1:['SIM-карты 1 декада','1 декада'],sim2:['SIM-карты 2 декада','2 декада'],simT:['SIM-карты итого за вычетом некорр ПД','Итого']};
 const read=(row,i)=>{if(!row||i==null||i<0)return null;const v=row[i];if(typeof v!=='number'&&typeof v!=='string')return null;if(typeof v==='string'&&/%/.test(v))return null;const n=pctVal_(v);return Number.isSafeInteger(n)&&n>=0?n:null;};
 const values={},issues=[];
 for(const [id,[label,group]] of Object.entries(specs)){
   const own=cols.filter(c=>c.group===kpiHeaderKey_(group));
   const unique=new Set(own.map(c=>c.block)).size===1;
   const pi=kpiUniqueColumn_(ph,[label]),fi=unique?kpiGroupIndex_(own,[group],['Факт']):-1;
   const ep=unique?kpiGroupIndex_(own,[group],['План']):-1;
   const p=read(prow,pi),f=read(orow,fi),external=read(orow,ep);
   if(p===null)issues.push('План: '+label+' — отсутствует или некорректен');
   if(f===null)issues.push('Операторские таргеты: '+group+' — факт отсутствует или некорректен');
   if(p!==null&&external!==null&&p!==external)issues.push('SIM: '+group+' — планы расходятся; используется локальный план');
   values[id]={plan:p,fact:f};
 }
 return {values,issues};
}
// MNP is the completed portability count, never the number of submitted applications.
function kpiResultMnp_(plan,op,prow,orow){
 const ps=kpiResultIdentity_(plan,'plan'),os=kpiResultIdentity_(op,'op'),h=os?os.start-2:-1;
 const ph=ps?plan[ps.start-1]:[],cols=h>0?kpiHeaderGroups_(op[h-1],op[h]):[];
 const own=cols.filter(c=>c.group===kpiHeaderKey_('MNP'));
 const unique=new Set(own.map(c=>c.block)).size===1;
 const pi=kpiUniqueColumn_(ph,['MNP']),fi=unique?kpiGroupIndex_(own,['MNP'],['Факт']):-1;
 const ep=unique?kpiGroupIndex_(own,['MNP'],['План']):-1;
 const read=(row,i)=>{if(!row||i==null||i<0)return null;const v=row[i];if(typeof v!=='number'&&typeof v!=='string')return null;if(typeof v==='string'&&/%/.test(v))return null;const n=pctVal_(v);return Number.isSafeInteger(n)&&n>=0?n:null;};
 const p=read(prow,pi),f=read(orow,fi),external=read(orow,ep),issues=[];
 if(p===null)issues.push('План: MNP — отсутствует или некорректен');
 if(f===null)issues.push('Операторские таргеты: факт MNP отсутствует или некорректен');
 if(p!==null&&external!==null&&p!==external)issues.push('MNP: планы расходятся; используется локальный план');
 return {plan:p,fact:f,issues};
}
// Broadband is operator-specific. Never substitute Beeline connections for another brand.
function kpiResultShpd_(plan,op,prow,orow){
 const ps=kpiResultIdentity_(plan,'plan'),os=kpiResultIdentity_(op,'op'),h=os?os.start-2:-1;
 const ph=ps?plan[ps.start-1]:[],oh=h>=0?op[h]:[];
 const pb=kpiUniqueColumn_(ph,['Бренд']),ob=kpiUniqueColumn_(oh,['Бренд']);
 const brand=kpiBrand_(prow&&pb!=null?prow[pb]:null),actualBrand=kpiBrand_(orow&&ob!=null?orow[ob]:null);
 const specs={'т2':['ДИ Т2 + РТК','ДИ+РТК Т2','План всего','Факт Итого'],'блн':['ШПД Билайн','ШПД','План, шт','Подкл'],'мтс':[null,'Конвергент','План всего','Факт всего']};
 const sp=specs[brand],issues=[];
 if(!sp)return {plan:null,fact:null,issues:[brand==='мф'?'ШПД МФ: план домашнего интернета в KPI ОСС ссылается на ЯА, факт не подтверждён':'ШПД: отдельный источник для оператора '+(brand||'не определён')+' ещё не подтверждён']};
 const [label,group,planLeaf,factLeaf]=sp,cols=h>0?kpiHeaderGroups_(op[h-1],oh):[];
 const own=cols.filter(c=>c.group===kpiHeaderKey_(group));
 const unique=new Set(own.map(c=>c.block)).size===1;
 const pi=label?kpiUniqueColumn_(ph,[label]):-1,ep=unique?kpiGroupIndex_(own,[group],[planLeaf]):-1,fi=unique?kpiGroupIndex_(own,[group],[factLeaf]):-1;
 const read=(row,i)=>{if(!row||i==null||i<0)return null;const v=row[i];if(typeof v!=='number'&&typeof v!=='string')return null;if(typeof v==='string'&&/%/.test(v))return null;const n=pctVal_(v);return Number.isSafeInteger(n)&&n>=0?n:null;};
 const external=actualBrand===brand?read(orow,ep):null,f=actualBrand===brand?read(orow,fi):null;
 // MTS local 'ШПД' occurs twice; the confirmed operator block has its own unit plan.
 const p=brand==='мтс'?external:read(prow,pi);
 if(p===null)issues.push('План: '+(label||group)+' — отсутствует или некорректен');
 if(orow&&actualBrand!==brand)issues.push('ШПД: бренд в источниках отсутствует или не совпадает');
 if(f===null)issues.push('Операторские таргеты: '+group+' — факт отсутствует или некорректен');
 if(p!==null&&external!==null&&p!==external)issues.push('ШПД: планы расходятся; используется локальный план');
 return {plan:p,fact:f,issues,label:brand==='мтс'?'Конвергент МТС':null};
}
// First-half Beeline SIM sales from operator targets are not Gross AS 1-15.
// This result row is a sales KPI only; do not reuse it for PTT bonus eligibility.
function kpiResultFirstHalfSim_(plan,op,prow,orow){
 const ps=kpiResultIdentity_(plan,'plan'),os=kpiResultIdentity_(op,'op'),h=os?os.start-2:-1;
 const ph=ps?plan[ps.start-1]:[],oh=h>=0?op[h]:[];
 const pb=kpiUniqueColumn_(ph,['Бренд']),ob=kpiUniqueColumn_(oh,['Бренд']);
 const brand=kpiBrand_(prow&&pb!=null?prow[pb]:null),actualBrand=kpiBrand_(orow&&ob!=null?orow[ob]:null);
 if(brand!=='блн')return {plan:null,fact:null,issues:brand?[]:['SIM 1–15: бренд не определён']};
 const group='50% плана сим с 1 по 15',cols=h>0?kpiHeaderGroups_(op[h-1],oh):[];
 const own=cols.filter(c=>c.group===kpiHeaderKey_(group)),unique=new Set(own.map(c=>c.block)).size===1;
 const pi=kpiUniqueColumn_(ph,['Актив с 1 по 15']),ep=unique?kpiGroupIndex_(own,[group],['План всего']):-1,fi=unique?kpiGroupIndex_(own,[group],['Факт,шт']):-1;
 const read=(row,i)=>{if(!row||i==null||i<0)return null;const v=row[i];if(typeof v!=='number'&&typeof v!=='string')return null;if(typeof v==='string'&&/%/.test(v))return null;const n=pctVal_(v);return Number.isSafeInteger(n)&&n>=0?n:null;};
 const p=read(prow,pi),f=actualBrand===brand?read(orow,fi):null,external=actualBrand===brand?read(orow,ep):null,issues=[];
 if(p===null)issues.push('План: Актив с 1 по 15 — отсутствует или некорректен');
 if(orow&&actualBrand!==brand)issues.push('SIM 1–15: бренд в источниках отсутствует или не совпадает');
 if(f===null)issues.push('Операторские таргеты: SIM 1–15 — факт отсутствует или некорректен');
 if(p!==null&&external!==null&&p!==external)issues.push('SIM 1–15: планы расходятся; используется локальный план');
 return {plan:p,fact:f,issues};
}
// Yandex Adapter: operator-specific blocks; source lookup masks missing data as zero.
function readYaSource_(book){
 try{
   if(!book)return [];
   return cached_('res:ya:'+book.getId(),TTL_,function(){
     const sh=sheetByName_(book,'Т2');if(!sh||sh.getLastRow()<1)return [];
     const grid=sh.getRange(1,1,sh.getLastRow(),2).getValues();
     while(grid.length&&grid[grid.length-1].every(v=>v==null||v===''))grid.pop();
     return grid;
   });
 }catch(e){return [];}
}
function kpiResultYa_(plan,op,prow,orow,source,salon){
 const ps=kpiResultIdentity_(plan,'plan'),os=kpiResultIdentity_(op,'op'),h=os?os.start-2:-1;
 const ph=ps?plan[ps.start-1]:[],oh=h>=0?op[h]:[];
 const pb=kpiUniqueColumn_(ph,['Бренд']),ob=kpiUniqueColumn_(oh,['Бренд']);
 const brand=kpiBrand_(prow&&pb!=null?prow[pb]:null),actualBrand=kpiBrand_(orow&&ob!=null?orow[ob]:null);
 if(brand!=='т2'&&brand!=='блн')return {plan:null,fact:null,issues:brand?[]:['ЯА: бренд не определён']};
 const read=(row,i)=>{if(!row||i==null||i<0)return null;const v=row[i];if(typeof v!=='number'&&typeof v!=='string')return null;if(typeof v==='string'&&/%/.test(v))return null;const n=pctVal_(v);return Number.isSafeInteger(n)&&n>=0?n:null;};
 const cols=h>0?kpiHeaderGroups_(op[h-1],oh):[],group='ЯА',factLeaf=brand==='т2'?'Факт всего':'Факт,шт';
 const hits=cols.filter(c=>c.group===kpiHeaderKey_(group)&&c.leaf===kpiHeaderKey_(factLeaf));
 const own=hits.length===1?cols.filter(c=>c.block===hits[0].block):[];
 const pi=kpiUniqueColumn_(ph,['ЯА']),ep=kpiGroupIndex_(own,[group],['План всего']),fi=kpiGroupIndex_(own,[group],[factLeaf]);
 const p=read(prow,pi),external=actualBrand===brand?read(orow,ep):null,reported=actualBrand===brand?read(orow,fi):null,issues=[];
 if(p===null)issues.push('План: ЯА — отсутствует или некорректен');
 if(orow&&actualBrand!==brand)issues.push('ЯА: бренд в источниках отсутствует или не совпадает');
 if(p!==null&&external!==null&&p!==external)issues.push('ЯА: планы расходятся; используется локальный план');
 // Match the exact salon lookup used by KPI OSS, never substitute another TT or infer zero.
 const grid=source||[],sh=kpiDetailHeader_(grid,[['Код точки'],['Транзакции']]);
 let primary=null;
 if(sh>0&&grid[sh-1].some(v=>kpiHeaderKey_(v)===kpiHeaderKey_('Яндекс Адаптер'))){
   const si=kpiUniqueColumn_(grid[sh],['Код точки']),ni=kpiUniqueColumn_(grid[sh],['Транзакции']);
   let end=sh+1;while(end<grid.length&&grid[end].some(v=>v!=null&&String(v).trim()!==''))end++;
   primary=read(kpiRowUnique_(grid.slice(0,end),sh+1,si,salon),ni);
 }
 const fact=reported!==null&&primary!==null&&reported===primary?reported:null;
 if(fact===null)issues.push('ЯА: первичный факт отсутствует, неоднозначен или не совпадает с KPI ОСС');
 return {plan:p,fact,issues};
}
// Report time is data time, not the current shift/calendar day.
// The two source reports must agree when both contribute facts.
// "На дату:" in an individual KPI header is not the common report date.
function kpiResultGeneralDate_(grid){
 const headers=(grid||[]).slice(0,3).map(row=>row.map((v,i)=>/^на дату\s*:?$/.test(kpiHeaderKey_(row[i-1]))?'':v));
 return kpiReportDate_(headers);
}
function kpiResultCalendar_(eco,op,useEco,useOp,cal,today){
 const issues=[],ecoDate=kpiResultGeneralDate_(eco),opDate=kpiResultGeneralDate_(op);
 const dates=[...(useEco?[ecoDate]:[]),...(useOp?[opDate]:[])];
 const date=dates.length&&dates.every(d=>d&&d===dates[0])?dates[0]:null;
 const result={date:null,day:null,dim:null,left:null,ecoDate,opDate,issues};
 if(!date){issues.push('Календарь KPI: дата факта отсутствует или источники не совпадают');return result;}
 const [d,m,y]=date.split('.').map(Number),[td,tm,ty]=String(today||'').split('.').map(Number);
 if(kpiReportDate_([[today]])!==today||Date.UTC(y,m-1,d)>Date.UTC(ty,tm-1,td)){
   issues.push('Календарь KPI: дата факта позже текущей даты или дата сервера не подтверждена');return result;
 }
 result.date=date;
 if(!Number.isInteger(cal?.year)||!Number.isInteger(cal?.month)||cal.year<1900||cal.month<1||cal.month>12){
   issues.push('Календарь KPI: месяц плана не подтверждён графиком');return result;
 }
 if(cal.year!==y||cal.month!==m){
   issues.push('Календарь KPI: месяц графика и фактического отчёта не совпадают');return result;
 }
 result.day=d;result.dim=new Date(Date.UTC(y,m,0)).getUTCDate();result.left=result.dim-d;
 if(cal.dim&&cal.dim!==result.dim)issues.push('Календарь KPI: число дней графика не совпадает с календарным месяцем');
 return result;
}
// Zero target is valid (no required volume): confirmed facts receive 100%.
// Missing facts stay unknown. Keep signed differences and monetary returns.
function kpiResultProgress_(plan,fact,specialRest){
 const out={pct:null,rest:null};
 if(!Number.isFinite(plan)||plan<0||!Number.isFinite(fact))return out;
 const rest=specialRest===undefined?plan-fact:specialRest;
 if(Number.isFinite(rest))out.rest=rest;
 if(plan===0)out.pct=100;
 else {const pct=fact/plan*100;if(Number.isFinite(pct))out.pct=pct;}
 return out;
}
// The period ends on its own deadline, not at month end.
// Before a period starts no positive-target forecast exists, even with carryover.
// Read only the unique Date / SIM / cumulative-share block, never another
// traffic curve. Keep full dates before caching (Apps Script Date -> string).
function readSimSeasonSource_(book){
 try{
   if(!book)return [];
   return cached_('res:sim-season-v1:'+book.getId(),TTL_,function(){
     const sh=sheetByName_(book,'План по трафику и конверсии');if(!sh)return [];
     const header=sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0]||[];
     const hits=header.map((v,i)=>kpiHeaderKey_(v)==='дата'&&kpiHeaderKey_(header[i+1])==='сим'&&!kpiHeaderKey_(header[i+2])&&i+2<header.length?i:-1).filter(i=>i>=0);
     if(hits.length!==1)return [];
     const grid=sh.getRange(1,hits[0]+1,Math.min(33,sh.getLastRow()),3).getValues();
     const tz=book.getSpreadsheetTimeZone()||Session.getScriptTimeZone();
     return grid.map(r=>r.map(v=>v instanceof Date?Utilities.formatDate(v,tz,'dd.MM.yyyy'):v));
   });
 }catch(e){return [];}
}
// A forecast must use a complete, internally consistent curve for its own month.
function kpiResultSimSeason_(source,calendar){
 if(!calendar||!calendar.date||!Number.isInteger(calendar.day)||!Number.isInteger(calendar.dim))return null;
 const date=kpiReportDate_([[calendar.date]]);if(!date)return null;
 const [d,m,y]=date.split('.').map(Number),dim=new Date(Date.UTC(y,m,0)).getUTCDate();
 if(d!==calendar.day||dim!==calendar.dim)return null;
 const header=source?.[0]||[];
 if(kpiHeaderKey_(header[0])!=='дата'||kpiHeaderKey_(header[1])!=='сим'||kpiHeaderKey_(header[2]))return null;
 const byDay=new Map(),eps=1e-8;
 for(const row of source.slice(1)){
   if(row.every(v=>v==null||v===''))continue;
   let dt=row[0];
   if(typeof dt==='number'&&Number.isSafeInteger(dt)&&dt>=1&&dt<2958466){
     const x=new Date(Date.UTC(1899,11,30)+dt*86400000);
     dt=[String(x.getUTCDate()).padStart(2,'0'),String(x.getUTCMonth()+1).padStart(2,'0'),x.getUTCFullYear()].join('.');
   }
   const key=kpiReportDate_([[dt]]);if(!key)return null;
   const [day,mo,yr]=key.split('.').map(Number),w=row[1],cum=row[2];
   if(mo!==m||yr!==y||byDay.has(day)||!Number.isFinite(w)||w<0||w>1||!Number.isFinite(cum)||cum<0||cum>1+eps)return null;
   byDay.set(day,[w,cum]);
 }
 if(byDay.size!==dim)return null;
 let sum=0,factor=null;
 for(let i=1;i<=dim;i++){
   const pair=byDay.get(i);if(!pair)return null;
   sum+=pair[0];if(Math.abs(sum-pair[1])>eps)return null;
   if(i===d)factor=sum;
 }
 if(Math.abs(sum-1)>eps||!(factor>0))return null;
 return d===dim?1:factor;
}
// Read the actual monthly money curve (day/cumulative plus dated daily shares).
function readMoneySeasonSource_(book){
 try{
   if(!book)return [];
   return cached_('res:money-season-v1:'+book.getId(),TTL_,function(){
     const sh=sheetByName_(book,'План по трафику и конверсии');if(!sh)return [];
     const header=sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0]||[];
     const hits=header.map((v,i)=>kpiHeaderKey_(v)==='дата'&&!kpiHeaderKey_(header[i+1])&&!kpiHeaderKey_(header[i+2])&&kpiHeaderKey_(header[i+3])==='дата'&&kpiHeaderKey_(header[i+4])==='%'?i:-1).filter(i=>i>=0);
     if(hits.length!==1)return [];
     const tz=book.getSpreadsheetTimeZone()||Session.getScriptTimeZone();
     return sh.getRange(1,hits[0]+1,Math.min(33,sh.getLastRow()),5).getValues().map(r=>r.map(v=>v instanceof Date?Utilities.formatDate(v,tz,'dd.MM.yyyy'):v));
   });
 }catch(e){return [];}
}
function kpiResultMoneySeason_(source,calendar){
 if(!calendar||!calendar.date||!Number.isInteger(calendar.day)||!Number.isInteger(calendar.dim))return null;
 const date=kpiReportDate_([[calendar.date]]);if(!date)return null;
 const [d,m,y]=date.split('.').map(Number),dim=new Date(Date.UTC(y,m,0)).getUTCDate();
 if(d!==calendar.day||dim!==calendar.dim)return null;
 const h=source?.[0]||[];
 if(kpiHeaderKey_(h[0])!=='дата'||kpiHeaderKey_(h[1])||kpiHeaderKey_(h[2])||kpiHeaderKey_(h[3])!=='дата'||kpiHeaderKey_(h[4])!=='%')return null;
 const days=new Map(),eps=1e-8;
 for(const r of source.slice(1)){
   if(r.every(v=>v==null||v===''))continue;
   let dt=r[3];
   if(typeof dt==='number'&&Number.isSafeInteger(dt)&&dt>=1&&dt<2958466){
     const x=new Date(Date.UTC(1899,11,30)+dt*86400000);
     dt=[String(x.getUTCDate()).padStart(2,'0'),String(x.getUTCMonth()+1).padStart(2,'0'),x.getUTCFullYear()].join('.');
   }
   const key=kpiReportDate_([[dt]]);if(!key)return null;
   const [day,mo,yr]=key.split('.').map(Number),w=r[4],cum=r[1];
   if(mo!==m||yr!==y||r[0]!==day||days.has(day)||!Number.isFinite(w)||w<0||w>1||!Number.isFinite(cum)||cum<0||cum>1.005)return null;
   days.set(day,[w,cum]);
 }
 if(days.size!==dim)return null;
 let sum=0,factor=null;
 for(let i=1;i<=dim;i++){const pair=days.get(i);if(!pair)return null;sum+=pair[0];if(Math.abs(sum-pair[1])>eps)return null;if(i===d)factor=sum;}
 // Explicit 0.5 percentage-point tolerance for rounded source shares, never normalize mid-month.
 if(Math.abs(sum-1)>0.005+eps||!(factor>0)||factor>1)return null;
 return d===dim?1:factor;
}
// Credit applications have their own cutoff; Sell out has its own dated source.
// Locate the explicit label immediately left of the metric date, not arbitrary dates.
function kpiResultEconomicCalendar_(id,eco,calendar){
 if(!calendar||!calendar.date||!Number.isInteger(calendar.day)||!Number.isInteger(calendar.dim))return null;
 const es=kpiResultIdentity_(eco,'eco'),h=es?es.start-2:-1;
 if(h<1)return null;
 const cols=kpiHeaderGroups_(eco[h-1],eco[h]);
 let i=-1;
 if(id==='credApp'){
   const own=cols.filter(c=>c.group===kpiHeaderKey_('Кредиты'));
   if(new Set(own.map(c=>c.block)).size!==1)return null;
   const f=kpiGroupIndex_(own,['Кредиты'],['Факт заявок']);
   const hit=own.filter(c=>c.i>f&&c.leaf===kpiHeaderKey_('Прогн,%'));
   if(f>=0&&hit.length===1)i=hit[0].i;
 }else if(id==='sellout'){
   const own=cols.filter(c=>c.group===kpiHeaderKey_('Sell_Out'));
   if(new Set(own.map(c=>c.block)).size!==1)return null;
   i=kpiGroupIndex_(own,['Sell_Out'],['Остаток']);
 }
 if(i<1)return null;
 const matches=(eco||[]).slice(0,3).filter(r=>/^на дату\s*:?$/.test(kpiHeaderKey_(r[i-1])));
 if(matches.length!==1)return null;
 // Only full dates are accepted for these sources (not bare days or years).
 const date=kpiReportDate_([[matches[0][i]]]);if(!date)return null;
 const day=kpiOperatorDateDay_(date,calendar);if(day===null)return null;
 return {...calendar,date,day,left:calendar.dim-day};
}
function kpiResultForecast_(id,plan,pct,calendar,simSeason,moneySeason){
 if(!Number.isFinite(plan)||plan<0||!Number.isFinite(pct)||!calendar)return null;
 const {day,dim}=calendar;
 if(!Number.isInteger(day)||!Number.isInteger(dim)||dim<28||dim>31||day<1||day>dim)return null;
 if(id==='insShare'||id==='attach')return null;
 if(plan===0)return 100;
 if(id==='simT'){
   if(day===dim)return pct;
   if(!Number.isFinite(simSeason)||simSeason<=0||simSeason>1)return null;
   const value=pct/simSeason;return Number.isFinite(value)?value:null;
 }
 if(['phones','acc','serv','accserv','credRev'].includes(id)){
   if(day===dim)return pct;
   if(!Number.isFinite(moneySeason)||moneySeason<=0||moneySeason>1)return null;
   const value=pct/moneySeason;return Number.isFinite(value)?value:null;
 }
 const period=id==='sim1'?[1,10]:id==='sim2'?[11,20]:id==='act'?[1,15]:[1,dim];
 const [start,end]=period,elapsed=Math.min(day,end)-start+1;
 if(elapsed<=0)return null;
 const value=pct/elapsed*(end-start+1);
 return Number.isFinite(value)?value:null;
}
// Operator feeds have independent cutoffs. Read just their semantic header
// blocks; a missing/ambiguous/future source date is never today's date.
function readOperatorDateHeaders_(book){
 try{
   if(!book)return {};
   return cached_('res:operator-dates-v1:'+book.getId(),TTL_,function(){
     const read=(name,r,n)=>{try{
       const sh=sheetByName_(book,name);if(!sh||sh.getLastRow()<r+n-1)return [];
       const tz=book.getSpreadsheetTimeZone()||Session.getScriptTimeZone();
       return sh.getRange(r,1,n,sh.getLastColumn()).getValues().map(row=>row.map(v=>v instanceof Date?Utilities.formatDate(v,tz,'dd.MM.yyyy'):v));
     }catch(e){return [];}};
     return {t2:read('Т2',1,3),bln:read('Билайн',1,3),mf:read('Мегафон',19,2)};
   });
 }catch(e){return {};}
}
function kpiOperatorDateDay_(value,calendar){
 if(!calendar||!calendar.date||!Number.isInteger(calendar.day)||!Number.isInteger(calendar.dim))return null;
 const general=kpiReportDate_([[calendar.date]]);if(!general)return null;
 const [gd,m,y]=general.split('.').map(Number);
 if(gd!==calendar.day||calendar.dim!==new Date(Date.UTC(y,m,0)).getUTCDate())return null;
 let d=null;
 if(typeof value==='number'&&Number.isSafeInteger(value)&&value>=1&&value<=31)d=value;
 else if(typeof value==='string'&&/^\d{1,2}$/.test(value.trim()))d=Number(value.trim());
 else {
   const date=kpiReportDate_([[value]]);if(!date)return null;
   const [day,mo,yr]=date.split('.').map(Number);if(mo!==m||yr!==y)return null;d=day;
 }
 return Number.isInteger(d)&&d>=1&&d<=gd&&d<=calendar.dim?d:null;
}
function kpiOperatorHeaderDay_(grid,group,leaf,calendar){
 const cols=kpiHeaderGroups_(grid?.[1]||[],grid?.[2]||[]);
 const own=cols.filter(c=>c.group===kpiHeaderKey_(group));
 if(new Set(own.map(c=>c.block)).size!==1)return null;
 const i=kpiGroupIndex_(own,[group],[leaf]);
 return i>=0?kpiOperatorDateDay_(grid?.[0]?.[i],calendar):null;
}
function kpiResultOperatorCalendar_(id,brand,op,orow,heads,calendar,fact){
 if(!calendar||!calendar.date||!Number.isFinite(fact))return null;
 const spec=kpiResultIdentity_(op,'op'),h=spec?spec.start-2:-1;
 if(h<1||!orow)return null;
 const ob=kpiUniqueColumn_(op[h],['Бренд']);
 if(ob==null||kpiBrand_(orow[ob])!==brand)return null;
 const cols=kpiHeaderGroups_(op[h-1],op[h]),t2=heads?.t2||[],bln=heads?.bln||[],mf=heads?.mf||[];
 const find=(group,leaf)=>{
   const own=cols.filter(c=>c.group===kpiHeaderKey_(group));
   return new Set(own.map(c=>c.block)).size===1?kpiGroupIndex_(own,[group],[leaf]):-1;
 };
 const reportDay=(group,leaf,r)=>{const i=find(group,leaf);return i>=0?kpiOperatorDateDay_(op[r]?.[i],calendar):null;};
 let day=null;
 if(id==='ya'&&(brand==='т2'||brand==='блн')){
   day=kpiOperatorHeaderDay_(t2,'Яндекс Адаптер','Транзакции',calendar);
 }else if(id==='mnp'){
   if(brand==='т2'){
     const d=kpiOperatorHeaderDay_(t2,'MNP по ТТ','Заявки Факт',calendar);
     const f=kpiGroupIndex_(kpiHeaderGroups_(t2[1]||[],t2[2]||[]),['MNP по ТТ'],['Портации Факт']);
     const linked=reportDay('MNP','Прогноз,%',0);
     if(f>=0&&d!==null&&d===linked)day=d;
   }else if(brand==='блн'){
     const top=bln[1]||[],leaf=bln[2]||[];
     const hits=top.map((v,i)=>kpiHeaderKey_(v)==='факт'&&kpiHeaderKey_(top[i+1])==='перенос номера'&&!kpiHeaderKey_(top[i+2])&&kpiHeaderKey_(leaf[i+2])==='кол-во портаций'?i+2:-1).filter(i=>i>=0);
     if(hits.length===1)day=kpiOperatorDateDay_(bln[0]?.[hits[0]],calendar);
   }else if(brand==='мф'){
     const header=mf[1]||[],hits=header.map((v,i)=>kpiHeaderKey_(v)==='мнп факт'&&kpiHeaderKey_(header[i+1])==='sum'?i+1:-1).filter(i=>i>=0);
     if(hits.length===1)day=kpiOperatorDateDay_(mf[0]?.[hits[0]],calendar);
   }
   // MTS: no verified portation date in current source.
 }else if(id==='shpd'){
   if(brand==='т2'){
     const di=find('ДИ+РТК Т2','Алладин'),rtk=find('ДИ+РТК Т2','РТК'),raw=di>=0?orow[di]:null;
     const a=raw==null||raw===''?0:raw,b=rtk>=0?orow[rtk]:null;
     const dr=kpiOperatorHeaderDay_(t2,'Подключения РТК','Транзакции',calendar);
     const dd=kpiOperatorHeaderDay_(t2,'Подключения ДИ','Транзакции',calendar);
     const linked=reportDay('РТК подкл','Прогноз,%',1);
     if(di>=0&&rtk>=0&&Number.isSafeInteger(a)&&a>=0&&Number.isSafeInteger(b)&&b>=0&&a+b===fact&&dr!==null&&dr===linked&&(a===0||dd===dr))day=dr;
   }else if(brand==='блн')day=reportDay('ШПД','Прогноз,%',1);
   else if(brand==='мтс')day=reportDay('Конвергент','Прогноз,%',1);
 }
 if(day===null)return null;
 const date=String(day).padStart(2,'0')+calendar.date.slice(2);
 return {...calendar,date,day,left:calendar.dim-day};
}
// Signed remainder is diagnostic; daily need is nonnegative and period-specific.
// The average is a calendar-day target, not a shift schedule or a forecast.
function kpiResultDailyNeed_(id,plan,rest,calendar){
 if(!Number.isFinite(plan)||plan<0||!Number.isFinite(rest)||!calendar)return null;
 const {day,dim}=calendar;
 if(!Number.isInteger(day)||!Number.isInteger(dim)||dim<28||dim>31||day<1||day>dim)return null;
 // A share's money equivalent depends on future turnover. No fixed daily goal.
 if(['insShare','attach','bp','packages'].includes(id))return null;
 const [start,end]=id==='sim1'?[1,10]:id==='sim2'?[11,20]:id==='act'?[1,15]:[1,dim];
 const days=Math.max(0,end-Math.max(day,start-1));
 if(plan===0||rest<=0)return 0;
 if(days===0)return null;
 const rate=rest/days;
 if(!Number.isFinite(rate))return null;
 const units=['sim1','sim2','simT','act','mnp','shpd','ya','credApp','sellout','combo'];
 return units.includes(id)?Math.ceil(rate):rate;
}
function salonResults_(ss, salon) {
  if (!salon) return { found: false, salon: '' };
  try {
    const plan = readResSheet_(ss, 'План', 'res:plan'), kb = kpiBook_(ss);
    const grids = { eco: readResSheet_(kb, 'Экономические KPI', 'res:eco:date-v1'), op: readResSheet_(kb, 'Операторские таргеты', 'res:op:date-v1') };
    const identity = kpiResultRows_(plan, grids.eco, grids.op, salon), prow = identity.plan;
    if (!prow) return { found: false, salon: salon, schemaIssues: identity.issues };
    const frow = { eco: identity.eco, op: identity.op };
    const money = kpiResultMoney_(plan, grids.eco, prow, frow.eco);
    identity.issues.push(...money.issues);
    const insuranceShare = kpiResultInsuranceShare_(grids.eco, frow.eco, money.values);
    identity.issues.push(...insuranceShare.issues);
    const creditApps = kpiResultCreditApps_(grids.eco, frow.eco);
    identity.issues.push(...creditApps.issues);
    const sellOut = kpiResultSellOut_(grids.eco, frow.eco);
    identity.issues.push(...sellOut.issues);
    const comboUnits = kpiResultCombo_(plan, grids.eco, prow, frow.eco);
    identity.issues.push(...comboUnits.issues);
    const serviceUnits = kpiResultServiceUnits_(grids.eco, frow.eco);
    identity.issues.push(...serviceUnits.issues);
    const attachment = kpiResultAttachment_(grids.eco, frow.eco, readResSheet_(kb, 'Аттачмент', 'res:attach:'+ (kb&&typeof kb.getId==='function'?kb.getId():'')), salon);
    identity.issues.push(...attachment.issues);
    const simUnits = kpiResultSim_(plan, grids.op, prow, frow.op);
    identity.issues.push(...simUnits.issues);
    const mnpUnits = kpiResultMnp_(plan, grids.op, prow, frow.op);
    identity.issues.push(...mnpUnits.issues);
    const shpdUnits = kpiResultShpd_(plan, grids.op, prow, frow.op);
    identity.issues.push(...shpdUnits.issues);
    const firstHalfSim = kpiResultFirstHalfSim_(plan, grids.op, prow, frow.op);
    identity.issues.push(...firstHalfSim.issues);
    const yaUnits = kpiResultYa_(plan, grids.op, prow, frow.op, readYaSource_(kb), salon);
    identity.issues.push(...yaUnits.issues);
    const cal = readSchedule_(ss).cal, now = new Date();
    const today = Utilities.formatDate(now, typeof ss.getSpreadsheetTimeZone==='function' ? ss.getSpreadsheetTimeZone() : Session.getScriptTimeZone(), 'dd.MM.yyyy');
    const calendar = kpiResultCalendar_(grids.eco, grids.op, !!frow.eco, !!frow.op, cal, today);
    identity.issues.push(...calendar.issues);
    const {day,dim,left}=calendar;
    const planSpec=kpiResultIdentity_(plan,'plan');
    const brandCol=planSpec?kpiUniqueColumn_(plan[planSpec.start-1],['Бренд']):null;
    const brand=brandCol==null?'':kpiBrand_(prow[brandCol]);
    const needsOperatorDate=[mnpUnits,shpdUnits,yaUnits].some(x=>Number.isFinite(x.fact));
    const opHeads=day!=null&&needsOperatorDate?readOperatorDateHeaders_(kb):{};
    const monthlySim=simUnits.values.simT;
    let simSeason=null;
    if(day!=null&&day!==dim&&monthlySim.plan>0&&Number.isFinite(monthlySim.fact)){
      simSeason=kpiResultSimSeason_(readSimSeasonSource_(kb),calendar);
      if(simSeason===null)identity.issues.push('SIM: накопительная сезонность месяца отсутствует или некорректна');
    }
    let moneySeason=null;
    if(day!=null&&day!==dim&&Object.entries(money.values).some(([id,x])=>id!=='ins'&&x.plan>0&&Number.isFinite(x.fact))){
      moneySeason=kpiResultMoneySeason_(readMoneySeasonSource_(kb),calendar);
      if(moneySeason===null)identity.issues.push('Экономика: накопительная сезонность месяца отсутствует или некорректна');
    }
    const val = {};   // id -> { plan, fact }
    const out = [];
    RES_SPEC_.forEach(function (blk) {
      const rows = [];
      blk.rows.forEach(function (sp) {
        let p = null, f = null;
        if (sp.sum) {
          const a = sp.sum.map(function (i) { return val[i]; });
          if (a.every(function (x) { return x && x.fact != null; })) f = a.reduce(function (t, x) { return t + x.fact; }, 0);
          if (sp.sumPlanOwn) p = sp.plan ? resNum_(prow[colIdx_(sp.plan)]) : null;
          else if (a.every(function (x) { return x && x.plan != null; })) p = a.reduce(function (t, x) { return t + x.plan; }, 0);
        } else if (sp.insuranceShare) {
          p = insuranceShare.plan;
          f = insuranceShare.fact;
        } else if (sp.money) {
          p = money.values[sp.id].plan;
          f = money.values[sp.id].fact;
        } else if (sp.creditApps) {
          p = creditApps.plan;
          f = creditApps.fact;
        } else if (sp.sellOut) {
          p = sellOut.plan;
          f = sellOut.fact;
        } else if (sp.comboUnits) {
          p = comboUnits.plan;
          f = comboUnits.fact;
        } else if (sp.serviceUnits) {
          p = serviceUnits.values[sp.id].plan;
          f = serviceUnits.values[sp.id].fact;
        } else if (sp.attachment) {
          p = attachment.plan;
          f = attachment.fact;
        } else if (sp.simUnits) {
          p = simUnits.values[sp.id].plan;
          f = simUnits.values[sp.id].fact;
        } else if (sp.mnpUnits) {
          p = mnpUnits.plan;
          f = mnpUnits.fact;
        } else if (sp.shpdUnits) {
          p = shpdUnits.plan;
          f = shpdUnits.fact;
        } else if (sp.yaUnits) {
          p = yaUnits.plan;
          f = yaUnits.fact;
        } else if (sp.firstHalfSim) {
          p = firstHalfSim.plan;
          f = firstHalfSim.fact;
        } else {
          if (sp.plan) p = resNum_(prow[colIdx_(sp.plan)]);
          if (p == null && sp.planFact && frow[sp.planFact[0]]) p = resNum_(frow[sp.planFact[0]][colIdx_(sp.planFact[1])]);
          if (sp.planConst != null) p = sp.planConst;
          if (sp.fact && frow[sp.fact[0]]) f = resNum_(frow[sp.fact[0]][colIdx_(sp.fact[1])]);
          if (sp.pctUnit && f != null && Math.abs(f) <= 1.5) f = f * 100;   // доля из листа приходит дробью
        }
        val[sp.id] = { plan: p, fact: f };
        if (p == null && f == null) return;                                   // нет ни плана, ни факта — строку не показываем
        const unit = sp.ratio ? 'ratio' : (sp.pctUnit || sp.share) ? 'pct' : '';
        const row = { label: sp.shpdUnits && shpdUnits.label ? shpdUnits.label : sp.label, unit: unit, plan: p, fact: f, rest: null, perDay: null, pct: null, prog: null };
        if (Number.isFinite(p) && p < 0) identity.issues.push('Результаты ТТ: отрицательный план — '+row.label);
        const progress = kpiResultProgress_(p, f, sp.insuranceShare ? insuranceShare.rest : undefined);
        row.rest = progress.rest;
        row.pct = progress.pct;
        const operatorDate=['mnp','shpd','ya'].includes(sp.id),economicDate=['credApp','sellout'].includes(sp.id),separateDate=operatorDate||economicDate;
        const rowCalendar=operatorDate?kpiResultOperatorCalendar_(sp.id,brand,grids.op,frow.op,opHeads,calendar,f):economicDate?kpiResultEconomicCalendar_(sp.id,grids.eco,calendar):calendar;
        if(separateDate){
          row.factDate=rowCalendar?rowCalendar.date:null;
          if(Number.isFinite(p)&&p>0&&Number.isFinite(f)&&!rowCalendar)identity.issues.push('Дата факта не подтверждена: '+row.label);
        }
        row.perDay = kpiResultDailyNeed_(sp.id,p,row.rest,p===0?calendar:rowCalendar);
        // A waived target with confirmed fact does not depend on elapsed time.
        row.prog = kpiResultForecast_(sp.id,p,row.pct,p===0?calendar:rowCalendar,simSeason,moneySeason);
        rows.push(row);
      });
      if (rows.length) out.push({ title: blk.title === '@OPER' ? ('Операторка ' + (/блн/i.test(salon) ? 'БЛН' : /мтс/i.test(salon) ? 'МТС' : /т2|теле2/i.test(salon) ? 'Т2' : /мф|мегафон/i.test(salon) ? 'МФ' : '')).trim() : blk.title, rows: rows });
    });
    return { found: true, salon: salon, label: salon, daysPassed: day, daysTotal: dim, date: calendar.date, sourceDates: {eco:calendar.ecoDate,op:calendar.opDate},
             noFact: !frow.eco && !frow.op, schemaIssues: identity.issues, blocks: out, updated: new Date().toISOString() };
  } catch (e) { return { found: false, salon: salon, error: String(e && e.message || e) }; }
}

/* ---------- данные калькулятора бонуса РТТ/УТТ/ТМ: экономический и операторский блоки из KPI ОСС ---------- */
// «Экономические KPI» (экономика), «Операторские таргеты» (декады, HB++), «Операторские РДО ММБ» (прогноз SIM, Gross AS 1–15, выручка 1М).
// Колонки ищутся по заголовкам, а не по буквам — вставка столбцов в таблице не ломает привязку.
function pctVal_(v) {                                          // '54%' → 0.54 ; '1 762' → 1762 ; '#DIV/0!', '' → null
  if (typeof v === 'number') return v;
  let t = String(v == null ? '' : v).replace(/[\s ]/g, '').replace(',', '.');
  if (!t || t.charAt(0) === '#') return null;
  const p = /%$/.test(t); if (p) t = t.slice(0, -1);
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  const n = parseFloat(t); return p ? n / 100 : n;
}
// Shared KPI OSS contract: discover the detail header and resolve explicit semantic labels.
// Unknown, duplicated or renamed labels are not treated as zero or guessed from position.
function kpiDetailHeader_(grid,required){
 if(!Array.isArray(grid)||!Array.isArray(required))return -1;
 const hits=[];grid.forEach((row,i)=>{if(Array.isArray(row)&&required.every(aliases=>kpiUniqueColumn_(row,aliases)!==null))hits.push(i);});
 return hits.length===1?hits[0]:-1;
}
function kpiRowUnique_(grid,start,col,key,normalizer){
 if(col==null||col<0||!key)return null;
 const norm=normalizer||norm_,matches=grid.slice(start).filter(row=>norm(row[col])===norm(key));
 return matches.length===1?matches[0]:null;
}
function kpiGroupIndex_(cols,groups,leaves){
 const keys=groups.map(kpiHeaderKey_),ls=leaves.map(kpiHeaderKey_);
 const hits=cols.filter(c=>keys.includes(c.group)&&ls.includes(c.leaf));
 return hits.length===1?hits[0].i:-1;
}
function kpiLabeledIndex_(cols,groups,leaves,labels,names){
 const keys=groups.map(kpiHeaderKey_),ls=leaves.map(kpiHeaderKey_),ns=names.map(kpiHeaderKey_);
 const hits=cols.filter(c=>keys.includes(c.group)&&ls.includes(c.leaf)&&ns.includes(kpiHeaderKey_(labels[c.i])));
 return hits.length===1?hits[0].i:-1;
}
function ecoCols_(g){
 const h=kpiDetailHeader_(g,[['ТМ'],['Бренд'],['Наименование ТТ','Название ТТ']]);if(h<1)return null;
 const sub=g[h],tag=g[h+1]||[],cols=kpiHeaderGroups_(g[h-1],sub);
 const find=(gr,sb)=>kpiGroupIndex_(cols,Array.isArray(gr)?gr:[gr],[sb]);
 // Credit share attainment and credit application attainment have identical leaf labels.
 const cred=kpiLabeledIndex_(cols,['Кредиты'],['Выпол-е,%'],tag,['Доля кредитов']);
 return {h,start:h+2,salon:kpiUniqueColumn_(sub,['Наименование ТТ','Название ТТ']),brand:kpiUniqueColumn_(sub,['Бренд']),code:kpiUniqueColumn_(sub,['Код','Код ТТ']),manager:kpiUniqueColumn_(sub,['Руководитель']),
    telPlan:find('Тел, руб','План, руб'),telFact:find('Тел, руб','Факт, руб'),tel:find('Тел, руб','Прогн, %'),
    accPlan:find('Аксесс','План, руб'),acc:find('Акс + Усл','Прогн, %'),insPlan:find('Страховки','План, руб'),ins:find('Страховки','Вып доли %'),
    attach:find('Аттачмент',''),credPlan:find('Кредиты','План, руб'),cred,
    sellPlan:find(['Sell_Out + TI','Sell_Out'],'План'),sell:find(['Sell_Out + TI','Sell_Out'],'Выполнение'),
    comboPlan:find('Комбо','План шт Комбо'),combo:find('Комбо','Прогноз вып доли Комбо'),
    trPlan:find('Трафик','План, чел'),trFact:find('Трафик','Факт, чел'),trDev:find('Трафик','Откл, %'),
    cvPlan:find(['Конв','Конверсия'],'План, %'),cvFact:find(['Конв','Конверсия'],'Факт, %')};
}
function opColsTargets_(g){
 const h=kpiDetailHeader_(g,[['ТМ'],['Бренд'],['Наименование ТТ','Название ТТ']]);if(h<1)return null;
 const sub=g[h],tag=g[h+1]||[],cols=kpiHeaderGroups_(g[h-1],sub);
 const label=(g,s,t)=>kpiLabeledIndex_(cols,g,s,tag,t);
 return {h,start:h+2,salon:kpiUniqueColumn_(sub,['Наименование ТТ','Название ТТ']),
    dec1:label(['1 декада'],['Прогноз','Прогноз,%'],['1 декада']),
    dec2:label(['2 декада'],['Прогноз','Прогноз,%'],['2 декада']),
    sim:label(['Итого'],['Прогноз,%'],['Сим']),
    hb:kpiGroupIndex_(cols,['НВ++','HB++'],['Доля,%']),
    hbProg:label(['НВ++','HB++'],['Прогноз,%'],['HB++']),
    rev:label(['Выручка 1М'],['Прогноз,%'],['Выручка 1М БЛН']),top:sub};
}
function rdoCols_(g){
 // Some current RDO exports contain no code/operator header, only «Салоны».
 // Never infer an unlabelled code column; exact unique salon matching is the safe alternative.
 const h=kpiDetailHeader_(g,[['Салоны','Название ТТ','Наименование ТТ'],['Прогноз GI']]);if(h<1)return null;
 const sub=g[h],cols=kpiHeaderGroups_(g[h-1],sub);
 return {hdr:h,start:h+1,salon:kpiUniqueColumn_(sub,['Салоны','Название ТТ','Наименование ТТ']),
    code:kpiUniqueColumn_(sub,['Код ТТ','Код']),gi:kpiGroupIndex_(cols,['Факт SIM Gross (Активные)'],['Прогноз GI']),
    act:kpiGroupIndex_(cols,['Gross AS 1-15'],['% прогноз']),
    rev:kpiGroupIndex_(cols,['Выручка 1М'],['% прогноз'])};
}
function kpiPrefill_(ss,names){
 const out={stores:{},eco:null,asOf:'',schemaIssues:[]};
 const kb=kpiBook_(ss);if(!kb||!names||!names.length)return out;
 const eco=readResSheet_(kb,'Экономические KPI','res:eco'),tg=readResSheet_(kb,'Операторские таргеты','res:op'),rdo=readResSheet_(kb,'Операторские РДО ММБ','kpi:rdo');
 const ec=ecoCols_(eco),tc=opColsTargets_(tg),rc=rdoCols_(rdo);
 const check=(name,spec,keys)=>{if(!spec){out.schemaIssues.push(name+': header missing or ambiguous');return;}keys.forEach(k=>{if(spec[k]==null||spec[k]<0)out.schemaIssues.push(name+': '+k+' missing or ambiguous');});};
 check('eco',ec,['salon','brand','code','telPlan','telFact','tel','accPlan','acc','insPlan','ins','attach','credPlan','cred','sellPlan','sell','comboPlan','combo']);
 check('targets',tc,['salon','dec1','dec2','sim','hb','rev']);check('rdo',rc,['salon','gi','act','rev']);
 try{const sh=sheetByName_(kb,'Экономические KPI');if(sh)out.asOf=kpiReportDate_(sh.getRange(2,1,1,sh.getLastColumn()).getDisplayValues())||'';}catch(e){}
 if(!out.asOf)out.schemaIssues.push('eco: report date missing or ambiguous');
 const rows=[],unique=[...new Map(names.map(n=>[norm_(n),n])).values()];
 unique.forEach(n=>{
   const er=ec?kpiRowUnique_(eco,ec.start,ec.salon,n):null,tr=tc?kpiRowUnique_(tg,tc.start,tc.salon,n):null;
   const code=er&&ec.code!==null?String(er[ec.code]??'').trim():'';
   const rr=rc?(code&&rc.code!==null?kpiRowUnique_(rdo,rc.start,rc.code,code,v=>String(v??'').trim()):kpiRowUnique_(rdo,rc.start,rc.salon,n)):null;
   const get=(row,i)=>row&&i!=null&&i>=0?pctVal_(row[i]):null;
   const st={name:n,brand:er&&ec.brand!==null?String(er[ec.brand]??'').trim():'',code};
   st.sim=get(rr,rc&&rc.gi);if(st.sim==null)st.sim=get(tr,tc&&tc.sim);
   st.dec1=get(tr,tc&&tc.dec1);st.dec2=get(tr,tc&&tc.dec2);st.hb=get(tr,tc&&tc.hb);
   st.rev=get(rr,rc&&rc.rev);if(st.rev==null)st.rev=get(tr,tc&&tc.rev);
   st.act=get(rr,rc&&rc.act);out.stores[norm_(n)]=st;
   if(er)rows.push(er);
 });
 if(ec&&rows.length===unique.length){
   // A missing salon or value must not inflate the weighted team KPI by shrinking the denominator.
   const w=(vk,wk)=>{let sw=0,sv=0;for(const row of rows){const v=pctVal_(row[ec[vk]]),p=pctVal_(row[ec[wk]]);if(!Number.isFinite(p)||p<0)return null;if(p===0)continue;if(!Number.isFinite(v))return null;sw+=p;sv+=v*p;}return sw?sv/sw:null;};
   out.eco={tel:w('tel','telPlan'),sell:w('sell','sellPlan'),acc:w('acc','accPlan'),ins:w('ins','insPlan'),credit:w('cred','credPlan'),attach:w('attach','telFact'),combo:w('combo','comboPlan')};
 }else if(unique.length)out.schemaIssues.push('eco: incomplete or ambiguous salon matching');
 return out;
}

/* ---------- Weekly Pulse (ТМ): инвентаризации и блоки «Экономических KPI» (L4L, M2M, трафик, конверсия, средняя цена, кредит) ---------- */
// ID таблицы инвентаризаций можно переопределить в свойствах скрипта: INV_SPREADSHEET_ID.
const INV_SPREADSHEET_ID = '1TxmgRko5O3h5gSPKUT-AlBRP4xZKbmQ9tSGI9Sbuzzs';
function pulseData_(req) {
  const ss = ss_(), u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  if (u.roleTitle !== 'ТМ') return { error: 'forbidden' };
  return cached_('pulse:' + u.key, TTL_, function () {
    const out = { inv: null, eco: null };
    try {
      const id = PropertiesService.getScriptProperties().getProperty('INV_SPREADSHEET_ID') || INV_SPREADSHEET_ID;
      const sh = SpreadsheetApp.openById(id).getSheetByName('Лист1') || SpreadsheetApp.openById(id).getSheets()[0];
      const g = sh.getDataRange().getDisplayValues().filter(function (r) { return r.some(function (c) { return String(c).trim(); }); });
      out.inv = g.map(function (r) { return r.slice(0, 40); });
    } catch (e) { out.invErr = String(e && e.message || e); }
    try {
      const kb = kpiBook_(ss), eco = kb ? readResSheet_(kb, 'Экономические KPI', 'res:eco') : null;
      if (eco) {
        let hdr = -1; for (let r = 0; r < Math.min(eco.length, 60); r++) if (String(eco[r][0] || '').trim() === 'ТМ' && String(eco[r][3] || '').trim() === 'Бренд') { hdr = r; break; }
        if (hdr >= 0) {
          const grp = eco[hdr], sub = eco[hdr + 1] || [], cols = []; let cur = '';
          for (let i = 0; i < grp.length; i++) { if (String(grp[i] || '').trim()) cur = String(grp[i]).trim(); cols.push(cur + '|' + String(sub[i] || '').trim()); }
          const rows = [];
          for (let r = hdr + 2; r < eco.length; r++) { const nm = String(eco[r][7] || '').trim(); if (!nm || /^закрыт/i.test(nm)) continue; rows.push(eco[r].map(function (c) { return typeof c === 'number' ? c : String(c == null ? '' : c); })); }
          out.eco = { cols: cols, rows: rows, dim: Number(eco[1] && eco[1][0]) || 0, passed: Number(eco[1] && eco[1][4]) || 0, asOf: String((eco[1] && eco[1][7]) || '').trim() };
        }
      }
    } catch (e) { out.ecoErr = String(e && e.message || e); }
    return out;
  });
}

/* ---------- «Салоны рядом»: смежные салоны (тот же адрес, другой бренд: БЛН / МТС / МФ / Т2) + трафик, прогнозы — из KPI ОСС ---------- */
const NEAR_BRANDS_ = ['блн', 'мтс', 'мф', 'т2'];
function brandOf_(t) { const m = norm_(t).replace(/(^|\s)тд(?=\s|$)/g, ' т2').match(/(^|\s)(блн|мтс|мф|т2)(?=\s|$)/); return m ? m[2] : ''; }
function baseOf_(t) { return norm_(t).replace(/(^|\s)(блн|мтс|мф|т2|тд)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim(); }
// Explicit comparison for the assigned Ratmir BLN point, not a city-wide rule.
const NEAR_KUKMOR_ = {
  ownerName: 'Кукмор Ленина 30Б БЛН ТЦ Ратмир',
  peerName: 'Кукмор Ленина 19 Т2'
};
function nearKukmorOwner_(name) {
  return norm_(name) === norm_(NEAR_KUKMOR_.ownerName);
}
function nearSalons_(ss, names, additionalNearby) {
  const kb = kpiBook_(ss); if (!kb || !names || !names.length) return null;
  const eco = readResSheet_(kb, 'Экономические KPI', 'res:eco'), ec = ecoCols_(eco); if (!ec) return null;
  const hdr=ec.h;
  const dim = Number(eco[1] && eco[1][0]) || 0, passed = Number(eco[1] && eco[1][4]) || 0;   // A2 — дней в месяце, E2 — прошло дней
  const g = function (row, i) { return i != null && i >= 0 ? pctVal_(row[i]) : null; };
  const rows = [];
  for (let r = hdr + 2; r < eco.length; r++) {
    const nm = String(eco[r][ec.salon] || '').trim(); if (!nm || /^закрыт/i.test(nm) || nm === 'ТЦ' || nm === 'Стрит') continue;
    const br = brandOf_(String(eco[r][ec.brand] || '').trim()) || brandOf_(nm); if (!br) continue;
    rows.push({ name: nm, brand: br, base: baseOf_(nm), row: eco[r] });
  }
  const item = function (x) {
    const w = x.row, fact = g(w, ec.trFact), plan = g(w, ec.trPlan);
    return { name: x.name, brand: x.brand, code: String(w[ec.code] || '').trim(), mgr: String(w[ec.manager] || '').trim(),
      tr: { plan: plan, fact: fact, dev: g(w, ec.trDev), fc: (fact != null && passed > 0 && dim > 0) ? Math.round(fact / passed * dim) : null },
      cv: { plan: g(w, ec.cvPlan), fact: g(w, ec.cvFact) },
      fc: { tel: g(w, ec.tel), acc: g(w, ec.acc), ins: g(w, ec.ins), combo: g(w, ec.combo) } };
  };
  const out = [], seen = {};
  names.forEach(function (n) {
    const own = rows.filter(function (x) { return norm_(x.name) === norm_(n); })[0];
    const base = own ? own.base : baseOf_(n), ob = own ? own.brand : brandOf_(n);
    if (seen[base + '|' + ob]) return; seen[base + '|' + ob] = 1;
    const sameAddress = rows.filter(function (x) { return x.base === base && x.brand !== ob; });
    const near = sameAddress.map(item);
    // Keep this exception in the «Салоны рядом» report; reconBuild_ still uses only the same address.
    if (additionalNearby === true && own && nearKukmorOwner_(n)) {
      const owners = rows.filter(function (x) { return nearKukmorOwner_(x.name); });
      const peers = rows.filter(function (x) { return norm_(x.name) === norm_(NEAR_KUKMOR_.peerName); });
      // Ambiguous labels or an unverified brand must not expose another salon's data.
      if (owners.length === 1 && brandOf_(own.row[ec.brand]) === 'блн' &&
        peers.length === 1 && brandOf_(peers[0].row[ec.brand]) === 'т2') {
        near.push(Object.assign(item(peers[0]), { relation: 'nearby-address' }));
      }
    }
    if (!near.length) return;
    out.push({ salon: n, own: own ? item(own) : null, near: near });
  });
  return { groups: out, asOf: String((eco[1] && eco[1][7]) || '').trim(), dim: dim, passed: passed };
}

/* ---------- руководитель (РТТ / УТТ / ТМ) ---------- */
function managerData_(ss, sess, access) {
  const all = readSalonSheet_(ss);                         // { салон: { phones:{...}, acc:{...} ... } }
  const mplan = readMonthPlan_(ss);                        // { салон: { sim, phones, acc, serv, ins } } — план на МЕСЯЦ (лист «План»)
  const names = kpiShops_(ss, access)[sess.key] || [];             // салоны руководителя — из KPI ОСС
  const salons = [], unmatched = [];
  names.forEach(function (n) {
    const keys = Object.keys(all.salons);
    const nn = norm_(n);
    const key = keys.filter(function (k) { return norm_(k) === nn; })[0] ||
                keys.filter(function (k) { return norm_(k).indexOf(nn) >= 0 || nn.indexOf(norm_(k)) >= 0; })[0];
    if (!key && mplan[nn]) {                                   // салон есть в плане, но продаж на листе ещё нет — показываем с нулями
      const dirs0 = DIR_ORDER.filter(function (d) { return mplan[nn][d] > 0; }).map(function (d) {
        const p = mplan[nn][d]; return { key: d, label: DIR_LABELS[d], unit: DIR_UNITS[d], plan: p, planSrc: 'месяц', fact: 0,
          planDay: all.daysInMonth ? p / all.daysInMonth : 0, lag: null, trend: null, forecast: null, days: [] };
      });
      if (dirs0.length) { if (salons.every(function (s) { return s.name !== n; })) salons.push({ name: n, dirs: dirs0 }); return; }
    }
    if (!key) { unmatched.push(n); return; }
    const dirs = DIR_ORDER.filter(function (d) { return all.salons[key][d]; }).map(function (d) {
      const x = all.salons[key][d];
      const mp = mplan[norm_(key)] && mplan[norm_(key)][d];
      let plan = mp > 0 ? mp : 0, src = 'месяц';
      if (!plan) { plan = x.plan; src = 'на дату'; }               // запасной вариант: «факт + отставание» из деталей продаж
      return { key: d, label: DIR_LABELS[d], unit: DIR_UNITS[d], plan: plan || 0, planSrc: src, fact: x.fact || 0,
        planDay: plan && all.daysInMonth ? plan / all.daysInMonth : 0,
        lag: x.plan > 0 ? x.plan - (x.fact || 0) : null,          // отставание от плана на текущую дату (как в таблице)
        trend: x.forecast,                                        // «Прогноз» из таблицы = выполнение плана на дату, %
        forecast: null, days: x.days };                           // прогноз на конец месяца считает страница: факт ÷ дни × дни месяца
    });
    if (salons.every(function (s) { return s.name !== key; })) salons.push({ name: key, dirs: dirs });
  });

  const me = readPlan_(ss).filter(function (s) { return norm_(s.name) === sess.key; })[0];
  const gr = kpiGrades_(ss); let grade = '';
  salons.concat(names.map(function (n) { return { name: n }; })).forEach(function (x) { if (!grade && gr[norm_(x.name)]) grade = gr[norm_(x.name)]; });
  return {
    role: 'manager', roleTitle: sess.roleTitle, name: sess.name, month: all.month, updated: new Date().toISOString(), lastCheck: lastCheck_(ss),
    daysInMonth: all.daysInMonth, daysPassed: all.daysPassed, salons: salons, kpiShops: names, unmatched: unmatched,
    summary: summaryPage_(ss, salons.map(function (x) { return x.name; }).concat(names), String(sess.name).split(' ')[0]),
    today: readSchedule_(ss).cal.today,
    kpi: (function () { try { return kpiPrefill_(ss, names); } catch (e) { return { stores: {}, eco: null, error: String(e && e.message || e) }; } })(),   // экономика и операторка из KPI ОСС для калькулятора бонуса
    near: (function () { try { return nearSalons_(ss, names, true); } catch (e) { return null; } })(),   // смежные салоны другого бренда + трафик и прогнозы из KPI ОСС
    analyticsForecast: (function () { try { return analyticsForecast_(ss, names, salons); } catch (e) { return { period: null, asOf: null, fraction: null, weights: [], shops: [], issue: 'source_unavailable' }; } })(),
    canLinks: sess.roleTitle === 'ТМ',
    prefill: me ? { grade: grade, hours: me.hours.fact, att: me.quality.attach, vmr: me.quality.vmr, credits: me.quality.credits } : { grade: grade },
  };
}

// Scoped monthly estimate inputs for Analytics only. Other forecasts intentionally retain their own method.
function analyticsForecast_(ss, names, salons) {
  function cell(grid, r, c) { return grid[r] && grid[r][c]; }
  const tz = ss.getSpreadsheetTimeZone() || 'Europe/Moscow';
  function date(v, zone) {
    if (v instanceof Date && isFinite(v.getTime())) v = Utilities.formatDate(v, zone || tz, 'dd.MM.yyyy');
    if (typeof v === 'number' && Number.isInteger(v) && v >= 2 && v < 100000) {
      const dt = new Date(Date.UTC(1899, 11, 30) + v * 86400000);
      v = dt.getUTCDate() + '.' + (dt.getUTCMonth() + 1) + '.' + dt.getUTCFullYear();
    }
    const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(v == null ? '' : v).trim());
    if (!m) return null;
    const d = +m[1], mo = +m[2], y = +m[3];
    if (y < 1900 || mo < 1 || mo > 12 || d < 1 || d > new Date(y, mo, 0).getDate()) return null;
    return { day: d, period: y + '-' + pad2_(mo), label: pad2_(d) + '.' + pad2_(mo) + '.' + y };
  }
  function number(v) {
    if (typeof v === 'string') {
      const t = v.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
      const p = /^([+-]?\d+(?:\.\d+)?)(%)?$/.exec(t);
      if (!p) return null;
      v = Number(p[1]) / (p[2] ? 100 : 1);
    }
    return typeof v === 'number' && isFinite(v) ? v : null;
  }
  function uniqueIdx(values, match) {
    const found = [];
    values.forEach(function (v, i) { if (match(v, i)) found.push(i); });
    return found.length === 1 ? found[0] : -1;
  }
  function add(map, name, value) {
    const k = norm_(name);
    if (!k || /^(итого|всего)$/.test(k)) return;
    map[k] = Object.prototype.hasOwnProperty.call(map, k) ? null : value;
  }
  const goals = sheetByName_(ss, 'Цели'), report = sheetByName_(ss, 'Факт продаж');
  const out = { period: null, asOf: null, fraction: null, weights: [], shops: [], issue: null };
  function fail(issue) { out.issue = issue; return out; }
  const kb = kpiBook_(ss), kp = kb && sheetByName_(kb, 'План');
  const kpd = kp && date(kp.getRange('D1').getValue(), kb.getSpreadsheetTimeZone() || tz);
  if (!kpd) return fail('kpi_period_missing');
  out.period = kpd.period;
  if (!goals || !report) return fail('source_missing');
  const g = goals.getRange('C2:Z62').getValues();
  const a = date(report.getRange('A1').getValue()), gm = date(cell(g, 0, 0));
  if (!a || !gm) return fail('invalid_source_date');
  if (gm.period !== out.period || a.period !== out.period) return fail('source_period_mismatch');
  out.asOf = a.label;
  let sales = salesModel_(ss);
  if (sales.year + '-' + pad2_(sales.month) !== out.period) {
    // When the import contains multiple months, don't let the legacy latest-month aggregator choose this view's month.
    const raw = salesRows_(ss), rows = (raw.rows || []).filter(function (row) {
      const dt = date(row.d); return dt && dt.period === out.period;
    });
    if (!rows.length) return fail('sales_period_missing');
    sales = salesAgg_({ rows: rows, excl: raw.excl || {} });
  }
  if (!sales.maxDay) return fail('sales_period_missing');
  const days = new Date(sales.year, sales.month, 0).getDate();
  const weightMap = Object.create(null);
  for (let r = 30; r <= 60; r++) { // Цели!C32:E62, exact workbook date lookup
    const dt = date(cell(g, r, 0));
    if (!dt || dt.period !== a.period) continue;
    const v = number(cell(g, r, 2)), k = dt.day;
    weightMap[k] = Object.prototype.hasOwnProperty.call(weightMap, k) ? null : (v !== null && v >= 0 && v <= 1 ? v : null);
  }
  for (let day = 1; day <= days; day++) out.weights.push(weightMap[day] == null ? null : weightMap[day]);
  out.fraction = out.weights[a.day - 1];
  if (out.fraction === null) return fail('fraction_missing');
  if (out.fraction <= 0) return fail('fraction_zero');

  const primary = Object.create(null), fallback = Object.create(null);
  const gh = uniqueIdx(g.slice(0, 3), function (row) {
    return row.some(function (v, c) { return GOAL_DIRS_[norm_(v)] && norm_(row[c + 1]) === 'план на день'; });
  });
  const primaryCols = Object.create(null), secondaryCols = Object.create(null);
  if (gh >= 0) DIR_ORDER.forEach(function (k) {
    primaryCols[k] = uniqueIdx(g[gh], function (v, c) { return GOAL_DIRS_[norm_(v)] === k && norm_(g[gh][c + 1]) === 'план на день'; });
  });
  for (let r = 3; r <= 14; r++) add(primary, cell(g, r, 0), g[r]); // Цели!C5:C16
  const p = sheetByName_(ss, 'План');
  if (p) {
    const marker = date(p.getRange('D1').getValue());
    if (marker && marker.period === a.period) {
      const grid = p.getDataRange().getValues();
      const ph = uniqueIdx(grid.slice(0, 8), function (row) { return row.some(function (v) { return norm_(v) === 'салон'; }); });
      if (ph >= 0) {
        const headers = grid[ph];
        const shopCol = uniqueIdx(headers, function (v) { return norm_(v) === 'салон'; });
        const preds = { sim: /^sim-карты итого/, phones: /^телефоны$/, acc: /^аксесс/, serv: /^услуги$/, ins: /^страховки$/ };
        DIR_ORDER.forEach(function (k) { secondaryCols[k] = uniqueIdx(headers, function (v) { return preds[k].test(norm_(v)); }); });
        if (shopCol >= 0) for (let r = ph + 1; r < grid.length; r++) add(fallback, cell(grid, r, shopCol), grid[r]);
      }
    }
  }
  const bound = Object.create(null), real = Object.create(null), visible = Object.create(null);
  names.forEach(function (n) { add(bound, n, n); });
  Object.keys(sales.salonsAll).forEach(function (n) { add(real, n, n); });
  salons.forEach(function (s) { add(visible, s.name, s); });
  Object.keys(visible).forEach(function (id) {
    const s = visible[id], observed = real[id];
    if (!s || !bound[id]) return; // discard legacy substring matches and ambiguous normalized keys
    const hasPrimary = Object.prototype.hasOwnProperty.call(primary, id);
    const row = hasPrimary ? primary[id] : fallback[id], cols = hasPrimary ? primaryCols : secondaryCols;
    const plans = {}, facts = {};
    (s.dirs || []).forEach(function (d) {
      const k = d.key;
      if (DIR_ORDER.indexOf(k) < 0) return;
      const n = row && cols[k] >= 0 ? number(row[cols[k]]) : null;
      if (n !== null && n >= 0) plans[k] = n;
      if (!observed) return;
      const byDir = sales.cards[k] || {}, byDay = byDir[observed] || {};
      let total = 0, saw = false, invalid = false;
      Object.keys(byDay).forEach(function (day) {
        if (+day > a.day) return;
        const v = byDay[day];
        if (typeof v !== 'number' || !isFinite(v)) { invalid = true; return; }
        saw = true; total += v;
      });
      if (saw && !invalid && isFinite(total)) facts[k] = total; // a real zero is preserved; no rows is unknown
    });
    out.shops.push({ name: s.name, plans: plans, facts: facts });
  });
  return out;
}

function readSalonSheet_(ss) { return cached_('salons', TTL_, function () { return readSalonSheetRaw_(ss); }); }
function readSalonSheetRaw_(ss) {
  const v = detailsGrid_(ss);                                // «Детали продаж салоны» — считаем из чеков, без сводных таблиц
  const dre = /^(\d{2})\.(\d{2})\.(\d{4})$/;
  const salons = {};
  let month = '', daysInMonth = 0, maxDay = 0;
  const M = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  for (let r = 0; r < v.length; r++) {
    const dir = SALON_DIRS[norm_(v[r][2])];
    if (!dir || num_(v[r][1]) === null) continue;               // начало блока: «число | направление | значения по салонам»
    const gapRow = v[r];
    const fcRow = norm_(v[r + 1] && v[r + 1][2]) === 'прогноз' ? v[r + 1] : null;
    let hr = -1;
    for (let k = r + 1; k < Math.min(r + 8, v.length); k++) if (norm_(v[k][2]) === 'дата') { hr = k; break; }
    if (hr < 0) continue;
    const cols = [];
    for (let c = 3; c < v[hr].length; c++) {
      const t = String(v[hr][c]).trim();
      if (!t || t === 'Итого') break;
      cols.push({ c: c, name: t });
    }
    const dayRows = [];
    let totRow = null;
    for (let k = hr + 1; k < v.length; k++) {
      const t = String(v[k][2]).trim();
      if (dre.test(t)) dayRows.push(v[k]);
      else if (norm_(t) === 'итого') { totRow = v[k]; break; }
      else if (!t && !dayRows.length) continue;
    }
    cols.forEach(function (col) {
      const fact = totRow ? (num_(totRow[col.c]) || 0) : 0;
      const gap = num_(gapRow[col.c]);                          // «план − факт»
      const days = dayRows.map(function (dr) { return { d: String(dr[2]).trim(), v: num_(dr[col.c]) }; });
      if (!salons[col.name]) salons[col.name] = {};
      salons[col.name][dir] = { fact: fact, plan: gap === null ? 0 : gap + fact,
        forecast: fcRow ? num_(fcRow[col.c]) : null, days: days };
    });
    dayRows.forEach(function (dr) {
      const m = dre.exec(String(dr[2]).trim());
      if (m) {
        month = M[Number(m[2]) - 1] + ' ' + m[3];
        daysInMonth = new Date(Number(m[3]), Number(m[2]), 0).getDate();
        let any = false;
        cols.forEach(function (col) { if (num_(dr[col.c])) any = true; });
        if (any) maxDay = Math.max(maxDay, Number(m[1]));
      }
    });
  }
  return { salons: salons, month: month, daysInMonth: daysInMonth, daysPassed: maxDay };
}

// План на МЕСЯЦ по салонам и направлениям — лист «План» (A:Регион … E:Салон, F:SIM итого, I:Телефоны, J:Аксесс, M:Услуги, N:Страховки)
function readMonthPlan_(ss) { return cached_('mplan', TTL_, function () { return readMonthPlanRaw_(ss); }); }
function readMonthPlanRaw_(ss) {
  const sh = sheetByName_(ss, 'План'), out = {};
  if (!sh) return out;
  const v = sh.getDataRange().getDisplayValues();
  let hr = -1;
  for (let r = 0; r < Math.min(v.length, 8) && hr < 0; r++) if (v[r].some(function (c) { return norm_(c) === 'салон'; })) hr = r;
  if (hr < 0) return out;
  const H = v[hr].map(norm_);
  const at = function (f) { for (let i = 0; i < H.length; i++) if (f(H[i])) return i; return -1; };
  const ci = { name: at(function (h) { return h === 'салон'; }), sim: at(function (h) { return h.indexOf('sim-карты итого') === 0; }),
    phones: at(function (h) { return h === 'телефоны'; }), acc: at(function (h) { return h.indexOf('аксесс') === 0; }),
    serv: at(function (h) { return h === 'услуги'; }), ins: at(function (h) { return h === 'страховки'; }) };
  for (let r = hr + 1; r < v.length; r++) {
    const nm = norm_(v[r][ci.name]); if (!nm || out[nm]) continue;
    const o = {};
    ['sim', 'phones', 'acc', 'serv', 'ins'].forEach(function (k) {
      if (ci[k] < 0) return;
      const raw = String(v[r][ci[k]]); let n = num_(raw);
      if (n === null) return;
      if (/%/.test(raw)) n = n / 100;                          // «Аксесс» в таблице отформатирован как % (×100)
      o[k] = n;
    });
    out[nm] = o;
  }
  return out;
}

/* ---------- Страницы отчётов для ТМ: лист целиком (значения как в таблице), разбор и оформление — на странице ---------- */
// ВМР: сырые проверки берутся из отдельной таблицы (лист «Лист1»). ID можно переопределить в свойствах скрипта: VMR_SPREADSHEET_ID.
const VMR_SPREADSHEET_ID = '1Y0erbIsvDKxKALsvk2MC3cW0bUcgN2XfhA2uoPzyzqY';
function vmrHeaderInfo_(grid) {
  const clean = function (v) { return String(v == null ? '' : v).replace(/\uFEFF/g, '').toLowerCase().replace(/ё/g, 'е').replace(/[()%:,;]/g, ' ').replace(/\s+/g, ' ').trim(); };
  const aliases = {
    tt: ['тт', 'торговая точка', 'салон', 'название тт'],
    score: ['оценка', 'итоговая оценка', 'общая оценка', 'результат проверки'],
    tm: ['тм', 'территориальный менеджер'],
    fio: ['фио сотрудника', 'фио', 'сотрудник'],
    date: ['дата проверки', 'дата'],
  };
  for (let r = 0; r < Math.min((grid || []).length, 30); r++) {
    const h = grid[r].map(clean), columns = {};
    Object.keys(aliases).forEach(function (key) {
      columns[key] = -1;
      aliases[key].some(function (label) { const i = h.indexOf(label); if (i < 0) return false; columns[key] = i; return true; });
    });
    if (columns.tt >= 0 && columns.score >= 0) return { row: r, columns: columns };
  }
  return null;
}
function vmrValidCount_(grid, header) {
  if (!header) return 0;
  return grid.slice(header.row + 1).filter(function (row) {
    const raw = row[header.columns.score], value = String(raw == null ? '' : raw).replace(/\s/g, '').replace(',', '.').replace('%', '');
    return String(row[header.columns.tt] || '').trim() && value !== '' && isFinite(Number(value));
  }).length;
}
function vmrSheet_() {
  try {
    const id = PropertiesService.getScriptProperties().getProperty('VMR_SPREADSHEET_ID') || VMR_SPREADSHEET_ID;
    const all = SpreadsheetApp.openById(id).getSheets().slice().sort(function (a, b) { return Number(norm_(b.getName()) === 'лист1') - Number(norm_(a.getName()) === 'лист1'); });
    let empty = null;
    for (let i = 0; i < all.length; i++) {
      try {
        const sh = all[i], rows = Math.min(sh.getLastRow(), 30), cols = Math.min(sh.getLastColumn(), 130);
        if (!rows || !cols) continue;
        const g = sh.getRange(1, 1, rows, cols).getDisplayValues(), h = vmrHeaderInfo_(g);
        if (!h) continue;
        if (vmrValidCount_(g, h)) return sh;
        if (!empty) empty = sh;
      } catch (e) {}
    }
    return empty;
  } catch (e) { return null; }   // нет доступа — используем лист «отчет по вмр ММБ» в основной таблице
}
function vmrReport_(ss) {
  const diagnostics = [];
  try {
    return cached_('rep:vmr:schema2', TTL_, function () {
      const candidates = [], ext = vmrSheet_();
      if (ext) candidates.push({ sheet: ext, source: 'external' });
      else diagnostics.push('external_unavailable_or_schema');
      const local = sheetByName_(ss, 'отчет по вмр ММБ');
      if (local) candidates.push({ sheet: local, source: 'main' });
      ss.getSheets().forEach(function (sh) {
        if (/отч[её]т.*вмр/i.test(sh.getName()) && !candidates.some(function (c) { return c.sheet === sh; })) candidates.push({ sheet: sh, source: 'main' });
      });
      let empty = null;
      for (let i = 0; i < candidates.length; i++) {
        const candidate = candidates[i], sh = candidate.sheet;
        try {
          const sourceRows = sh.getLastRow(), rows = Math.min(sourceRows, 6000), cols = Math.min(sh.getLastColumn(), 130);
          if (!rows || !cols) { diagnostics.push(candidate.source + '_empty'); continue; }
          const grid = sh.getRange(1, 1, rows, cols).getDisplayValues(), header = vmrHeaderInfo_(grid);
          if (!header) { diagnostics.push(candidate.source + '_schema'); continue; }
          const labels = { tt: 'ТТ', score: 'Оценка', tm: 'ТМ', fio: 'Фио сотрудника', date: 'Дата проверки' };
          Object.keys(labels).forEach(function (key) { const c = header.columns[key]; if (c >= 0) grid[header.row][c] = labels[key]; });
          const count = vmrValidCount_(grid, header), result = {
            name: sh.getName(), grid: grid, at: new Date().toISOString(), source: candidate.source,
            fallback: candidate.source === 'main', checks: count, truncated: sourceRows > rows,
            rowsRead: rows, sourceRows: sourceRows, diagnostics: diagnostics.slice()
          };
          if (count) return result;
          if (!empty) empty = result;
        } catch (e) { diagnostics.push(candidate.source + '_read_error'); }
      }
      if (empty) return empty;
      throw new Error('vmr_no_valid_source');
    });
  } catch (e) { return { error: 'vmr_source', name: 'отчет по вмр ММБ', diagnostics: diagnostics }; }
}
const TM_REPORTS = { details: 'Детали продаж салоны', summary: 'общий свод', fact: 'Факт продаж', dl: 'Сотрудники ДЛ', sim: 'Детализация СИМ', recon: 'Сопоставления 1с и рег', vmr: 'отчет по вмр ММБ' };
function vmrDelivery_(rep,req) {
  if(req.compactVmr!==true || !rep || !Array.isArray(rep.grid))return rep;
  const header=vmrHeaderInfo_(rep.grid);
  if(!header)return rep;
  const grid=rep.grid.map(function (row,index) {
    if(index<=header.row || !Array.isArray(row))return row;
    let length=row.length;
    while(length>0&&(row[length-1]===''||row[length-1]==null))length--;
    return length===row.length?row:row.slice(0,length);
  });
  return Object.assign({},rep,{grid:grid});
}
/* «Итоги дня»: базовые цели и календарь из таблицы, отдельно от стартовой загрузки. */
function dailySheetRequest_(req) {
  const ss = ss_(), context = {}, u = sessionUser_(ss, req.token, context);
  if (!u) return { error:'auth' };
  const sec = req.section === 'dayplan' ? 'dayplan' : req.section === 'dayres' ? 'dayres' : '';
  const access = context.access || readAccessRaw_(ss);
  if (!sec || !u.manager || access.filter(function(a){return a.key===u.key;}).length !== 1) return {error:'forbidden'};
  if ((sec === 'dayplan' || req.guest === true) && !grantHas_(ss,u,sec)) return {error:'forbidden'};
  const actor = req.guest === true && u.roleTitle !== 'ТМ'
    ? access.find(function(a){return a.manager && a.roleTitle === 'ТМ';}) : u;
  if (!actor) return {error:'forbidden'};
  const names = (kpiShops_(ss,access)[actor.key] || []).slice();
  if (!names.length) return {status:'empty',shops:[]};
  // Share inputs between the tabs only when the server also approves access to the plan
  // for this same actor/scope. Authorization always precedes the short data cache.
  const inputs = req.format === 'inputs-v1';
  const canPlan = inputs && (sec === 'dayplan' || (req.sharePlan === true && grantHas_(ss,u,'dayplan')));
  let cache, cacheKey;
  if(inputs){
    try {
      const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
        JSON.stringify([actor.key,names,Utilities.formatDate(new Date(),ss.getSpreadsheetTimeZone() || 'Europe/Moscow','yyyy-MM-dd')]));
      cacheKey='daily-inputs:1:'+Utilities.base64EncodeWebSafe(digest);
      cache=CacheService.getScriptCache();
      const saved=req.refresh===true?null:cache.get(cacheKey);
      if(saved){const model=JSON.parse(saved);model.canPlan=canPlan;return model;}
    } catch (e) {}
  }
  const book = {goals:sheetByName_(ss,'Цели'),summary:sheetByName_(ss,'общий свод'),details:sheetByName_(ss,'Детали продаж салоны')};
  if (!book.goals || !book.summary || !book.details) return {error:'source_missing'};
  const tz = ss.getSpreadsheetTimeZone() || 'Europe/Moscow';
  const summary=book.summary.getRange('A3:U16'), rows=summary.getValues();
  const model=dailySheetInputs_(names,book.goals.getRange('C2:U62').getValues(),
    (rows[0]||[])[0],book.details.getRange('A1:N179').getValues(),
    function(value){return value instanceof Date?Utilities.formatDate(value,tz,'dd.MM.yyyy'):String(value||'').trim();},
    dailySheetOverrides_(rows,summary.getFormulas()));
  if(!inputs)return dailySheetCompatibility_(model);
  if(model.status==='ok'){try { if(cache)cache.put(cacheKey,JSON.stringify(model),30); } catch (e) {}}
  return Object.assign({},model,{canPlan:canPlan});
}
// v58: isolated report endpoint; strict server projection, no legacy guest cache.
function q34DailyProject_(model,scope,period){
 if(model?.status!=='ok'||model.format!=='inputs-v1'||period!=='2026-12'||model.period!=='12.2026'||!Number.isInteger(model.day)||model.day<1||model.day>31||dailySheetDate_(model.asOf)?.day!==model.day||dailySheetDate_(model.asOf)?.key!==model.period||!Array.isArray(model.shops)||!Array.isArray(scope?.shops)||!['dayplan','dayres'].includes(scope.section))return null;
 const plan=scope.section==='dayplan',n=v=>Number.isFinite(v)?v:null,shops=[];
 if(plan&&(!Number.isFinite(model.divisor)||model.divisor<1||!Array.isArray(model.weights)||model.weights.length!==31))return null;
 for(const allowed of scope.shops){
   const rows=model.shops.filter(r=>norm_(r?.name)===allowed.key);
   if(rows.length!==1||norm_(rows[0].label)!==allowed.key)continue;
   const dirs={};
   for(const k of ['phones','acc','serv','sim','ins']){
     const v=rows[0].directions?.[k];
     if(!Array.isArray(v)||v.length!==4||!Array.isArray(v[2])||v[2].length!==model.day)continue;
     const actual=v[2].map(n);
     if(plan){if(!Number.isFinite(v[0])||v[0]<=0||!Number.isFinite(v[1])||v[1]<0)continue;dirs[k]=[v[0],v[1],actual,Number.isFinite(v[3])&&v[3]>=0?v[3]:null];}
     else dirs[k]={actual};
   }
   shops.push({name:allowed.name,code:allowed.code,brand:allowed.brand,directions:dirs});
 }
 const out={ok:true,status:'ok',format:plan?'q34-plan-v1':'q34-results-v1',section:scope.section,period,asOf:model.asOf,day:model.day,shops,missing:scope.shops.length-shops.length};
 if(plan){out.divisor=model.divisor;out.weights=model.weights.map(v=>Number.isFinite(v)&&v>=0&&v<=1?v:null);}
 return out;
}
function q34DailyRead_(ss,scope){
 const goals=sheetByName_(ss,'Цели'),summary=sheetByName_(ss,'общий свод'),details=sheetByName_(ss,'Детали продаж салоны');
 if(!goals||!summary||!details)return {error:'source_missing'};
 const tz=ss.getSpreadsheetTimeZone()||'Europe/Moscow',range=summary.getRange('A3:U16'),rows=range.getValues();
 return dailySheetInputs_(scope.shops.map(s=>s.name),goals.getRange('C2:U62').getValues(),(rows[0]||[])[0],details.getRange('A1:N179').getValues(),v=>v instanceof Date?Utilities.formatDate(v,tz,'dd.MM.yyyy'):String(v||'').trim(),dailySheetOverrides_(rows,range.getFormulas()),true);
}
function q34DailyRoute_(req){
 try{
   if(req?.action!=='q34_daily_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
   if(!['dayplan','dayres'].includes(req.section))return {error:'forbidden'};
   const props=PropertiesService.getScriptProperties();
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   const ss=ss_(),first=q34FreshContext_(ss,req.token);
   if(first.error)return {error:first.error};
   const a=q34Authorize_(first,props,req.section,Date.now());
   if(!a)return {error:'forbidden'};
   const model=q34DailyRead_(ss,a),out=q34DailyProject_(model,a,first.period);
   if(!out)return {error:'source_unavailable'};
   const second=q34FreshContext_(ss,req.token);
   if(second.error)return {error:second.error};
   if(props.getProperty('Q34_GUEST_ENABLED')!=='1')return {error:'feature_disabled'};
   const b=q34Authorize_(second,props,req.section,Date.now());
   if(!b||q34ScopeFingerprint_(first,a)!==q34ScopeFingerprint_(second,b))return {error:'scope_changed'};
   return out;
 }catch(e){return {error:'source_unavailable'};}
}
function dailySheetDate_(value) {
  if (!/^\d{2}\.\d{2}\.\d{4}$/.test(value)) return null;
  const p=dateParts_(value);
  if (!p || p.y<1900 || p.m<1 || p.m>12 || p.d<1 || p.d>new Date(p.y,p.m,0).getDate()) return null;
  return {day:p.d,dim:new Date(p.y,p.m,0).getDate(),key:value.slice(3)};
}
function dailySheetNumber_(v, fraction) {
  if (typeof v==='number') return Number.isFinite(v)?v:null;
  const s=String(v==null?'':v).replace(/[\s\u00a0\u202f]/g,'').replace(',','.');
  if (!/^[+-]?\d+(?:\.\d+)?%?$/.test(s) || (!fraction&&/%$/.test(s))) return null;
  return Number(s.replace(/%$/,''))/(s.endsWith('%')?100:1);
}
function dailySheetMatch_(label, labels) {
  const n=norm_(label);
  if (!n) return -1;
  const indices=labels.map(function(s,i){return [s,i];}).filter(function(r){return norm_(r[0]);});
  const exact=indices.filter(function(r){return norm_(r[0])===n;});
  if(exact.length) return exact.length===1?exact[0][1]:-1;
  const relaxed=indices.filter(function(r){return sameSalon_(label,r[0]);});
  return relaxed.length===1?relaxed[0][1]:-1;
}
function dailySheetOverrides_(rows,formulas) {
  const keys={sim:[1,'сим'],phones:[5,'телефоны'],acc:[9,'аксессуары'],serv:[13,'услуги'],ins:[17,'страховки']};
  const head=rows[0]||[], sub=rows[1]||[], overrides=[];
  for(let i=3;i<rows.length;i++){
    const row=rows[i], name=String(row[0]||'').trim();
    if(!name||!formulas[i])continue;
    const values={};
    Object.keys(keys).forEach(function(k){
      const [col,title]=keys[k], value=row[col];
      if(norm_(head[col])===title && norm_(sub[col])==='план на день' && formulas[i][col]==='' &&
        typeof value==='number' && Number.isFinite(value) && value>=0) values[k]=value;
    });
    overrides.push({name:name,values:values});
  }
  return overrides;
}
function dailySheetInputs_(names,goals,rawDivisor,details,dateLabel,overrides,exactOnly) {
  overrides=overrides||[];
  const match=exactOnly===true?function(name,labels){const key=norm_(name),hits=labels.map((v,i)=>norm_(v)===key&&key?i:-1).filter(i=>i>=0);return hits.length===1?hits[0]:-1;}:dailySheetMatch_;
  const asOf=dateLabel((goals[0]||[])[0]), month=dailySheetDate_(asOf);
  const divisor=dailySheetNumber_(rawDivisor);
  if(!month || !divisor || divisor<1) return {error:'source_parameters'};
  const cal=new Map();
  goals.slice(30,61).forEach(function(r){
    const stamp=dailySheetDate_(dateLabel(r[0])), weight=dailySheetNumber_(r[2],true);
    if(!stamp||stamp.key!==month.key)return;
    cal.set(stamp.day,cal.has(stamp.day)||weight===null||weight<0||weight>1?null:weight);
  });
  const targets=goals.slice(4,15); // «Цели» C6:U16: строки салонов, без строки ТМ C5
  const labels=targets.map(function(r){return String(r[0]||'');});
  const specs={
    phones:{start:0, label:'телефоны', month:1, base:2},
    acc:{start:36, label:'аксессуары', month:4, base:5},
    serv:{start:72, label:'услуги', month:7, base:8},
    sim:{start:108, label:'сим', month:13, base:14},
    ins:{start:144, label:'страховки', month:10, base:11}
  };
  const distinct=new Set(), shops=[];
  names.forEach(function(name){
    const k=norm_(name); if(!k||distinct.has(k))return; distinct.add(k);
    const gi=match(name,labels), goal=targets[gi];
    if(!goal)return;
    const directions={};
    const manual=overrides[match(labels[gi],overrides.map(function(x){return x.name;}))];
    Object.keys(specs).forEach(function(key){
      const s=specs[key], monthly=dailySheetNumber_(goal[s.month]), base=dailySheetNumber_(goal[s.base]);
      if(monthly===null||monthly<=0||base===null||base<0)return;
      const start=details[s.start]||[], header=details[s.start+3]||[];
      const sourceLabels=header.slice(3).map(function(x){return /^(итого|всего)$/.test(norm_(x))?'':x;});
      const ci=norm_(start[2])===s.label ? match(labels[gi],sourceLabels) : -1;
      const actual=new Map(), seen=new Set();
      if(ci>=0){
        details.slice(s.start+4,s.start+35).forEach(function(row){
          const p=dailySheetDate_(dateLabel(row[2]));if(!p||p.key!==month.key)return;
          if(seen.has(p.day)){actual.set(p.day,null);return;}
          seen.add(p.day);
          actual.set(p.day,dailySheetNumber_(row[ci+3]));
        });
      }
      const override=manual && Object.prototype.hasOwnProperty.call(manual.values,key)?manual.values[key]:null;
      directions[key]=[monthly,base,Array.from({length:month.day},(_,i)=>actual.get(i+1)??null),override];
    });
    shops.push({name:name,label:labels[gi],directions:directions});
  });
  return {status:'ok',format:'inputs-v1',period:month.key,asOf:asOf,day:month.day,divisor:divisor,
    weights:Array.from({length:month.dim},(_,i)=>cal.get(i+1)??null),shops:shops};
}

// Keep already-open older clients working during and after the Pages rollout.
function dailySheetCompatibility_(source) {
  if(source.format!=='inputs-v1')return source;
  const shops=source.shops.map(function(shop){
    const directions={};
    Object.keys(shop.directions).forEach(function(key){
      const [monthly,base,actual,override]=shop.directions[key];
      let cumulative=0,some=false,complete=true;
      directions[key]=source.weights.map(function(fraction,i){
        const observed=actual[i];
        if(i<source.day){
          if(Number.isFinite(observed)){cumulative+=observed;some=true;}
          else complete=false;
        }
        const target=Number.isFinite(fraction)&&fraction>=0&&fraction<=1?monthly*fraction:null;
        const expected=target===null?null:key==='sim'?Math.ceil(target):target;
        const available=expected!==null&&some&&i<source.day;
        return override!=null&&i===source.day-1?{value:override,verified:true}:
          {value:available?base+Math.max(0,expected-cumulative)/source.divisor:base,verified:available&&complete};
      });
    });
    return {name:shop.name,label:shop.label,directions:directions};
  });
  return {status:'ok',period:source.period,asOf:source.asOf,divisor:source.divisor,shops:shops};
}

function tmReport_(req) {
  const ss = ss_(), u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  if (!TM_REPORTS[req.name]) return { error: 'bad_request' };
  if (!(req.name === 'dl' && u.manager) && !repAllowed_(ss, u, req.name === 'dl' ? 'dl' : req.name === 'vmr' ? 'vmr' : 'reports')) return { error: 'forbidden' };   // «Сотрудники ДЛ» — и РТТ/УТТ (только свои)   // ТМ или временный доступ (по отмеченным разделам)
  if (req.name === 'vmr' && u.roleTitle !== 'ТМ') return vmrMine_(req);   // ВМР у РТТ/УТТ — только их ТТ (в т.ч. при выданном доступе)
  const rep = tmReportRaw_(ss, req.name);
  if(req.name==='vmr')return vmrDelivery_(rep,req);
  const gst = !!req.guest && req.name === 'dl' && u.roleTitle !== 'ТМ' && grantHas_(ss, u, 'dl');       // выданный доступ «Сотрудники ДЛ» — вся сеть, как у ТМ (отдельный пункт меню у гостя)
  if (req.name !== 'dl' || u.roleTitle === 'ТМ' || !rep.grid || gst) return rep;                // «Сотрудники ДЛ» у РТТ/УТТ — только их сотрудники
  const shops = kpiShops_(ss, readAccess_(ss))[u.key] || [];
  const grid = rep.grid.filter(function (r, i) { return i < 2 || shops.some(function (sh) { return salonShort_(sh) === String(r[1] || '').trim() || sameSalon_(String(r[1] || ''), sh); }); });
  return Object.assign({}, rep, { grid: grid });
}
function tmReportRaw_(ss, name) {
  if (name === 'vmr') return vmrReport_(ss);
  const title = TM_REPORTS[name];
  return cached_('rep:' + name, TTL_, function () {
    const virt = { details: detailsGrid_, summary: summaryGrid_, fact: factGrid_, sim: simGrid_, dl: dlGrid_ }[name];      // эти страницы считаем на сайте из чеков
    if (virt) { let g0 = virt(ss); if (name === 'summary') g0 = summaryMonthPlan_(ss, g0); return { name: title, grid: g0, at: new Date().toISOString(), calc: true }; }       // «План на день» → «План на месяц»
    let sh = null;
    if (name === 'vmr') sh = vmrSheet_();                                   // выгрузка ВМР — напрямую из таблицы по ссылке (см. VMR_SPREADSHEET_ID)
    if (!sh) sh = sheetByName_(ss, title);
    if (!sh && name === 'vmr') sh = ss.getSheets().filter(function (x) { return /отч[её]т.*вмр/i.test(x.getName()); })[0] || null;   // «отчет по вмр ММБ» — допускаем небольшие отличия в названии
    if (!sh) return { missing: true, name: title };
    const rows = Math.min(sh.getLastRow(), name === 'vmr' ? 6000 : 800), cols = Math.min(sh.getLastColumn(), 130);
    if (rows < 1 || cols < 1) return { missing: true, name: title };
    let g = sh.getRange(1, 1, rows, cols).getDisplayValues();
    let lr = g.length; while (lr > 0 && !g[lr - 1].some(function (c) { return String(c).trim(); })) lr--;
    let lc = 0; g.forEach(function (r) { for (let i = r.length; i > lc; i--) if (String(r[i - 1]).trim()) { lc = i; break; } });
    g = g.slice(0, lr).map(function (r) { return r.slice(0, lc); });
    return { name: sh.getName(), grid: g, at: new Date().toISOString() };
  });
}


/* ---------- «Сопоставления 1С и рег»: те же формулы, что на листе, но сразу по каждому салону и итогом ---------- */
// Источники (как в формулах листа): Сим 1С — «Детали продаж салоны»; Трафик — лист «Трафик»; План — «Цели» (план по дням);
// плановая конверсия — «Цели» (блок «План по конверсии»); регистрации — «Детали оператор» (блоки «Регистрации», «Не актив», «Актив»).
// Все блоки ищутся по заголовкам, а не по номерам строк и столбцов — привязка по оператору «скакать» не будет.
function reconGet_(req) {
  const ss = ss_(), u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  if (!u.manager) return { error: 'forbidden' };
  return cached_('recon:scope:' + userDataKey_(ss, u, readAccessRaw_(ss)), TTL_, function () { return reconBuild_(ss, u); });
}
function dateParts_(s) { const m = /^(\d{1,2})\.(\d{2})\.(\d{4})/.exec(String(s).trim()); return m ? { d: +m[1], m: +m[2], y: +m[3] } : null; }
function readTrafficByName_(ss) {
  const sh = sheetByName_(ss, 'Трафик'); if (!sh) return {};
  const v = sh.getDataRange().getDisplayValues(), out = {};
  let hr = -1; for (let r = 0; r < Math.min(v.length, 12); r++) if (norm_(v[r][1]) === 'магазин') { hr = r; break; }
  for (let r = (hr < 0 ? 1 : hr + 1); r < v.length; r++) {
    const nm = String(v[r][1] || '').trim(); if (!nm || norm_(nm) === 'название тт') continue;
    out[norm_(nm)] = v[r].slice(2, 33).map(num_);
  }
  const head = v[1] || []; if (hr < 0 && head[1]) out[norm_(head[1])] = head.slice(2, 33).map(num_);   // строка итога сверху (фамилия руководителя)
  if (v[1] && String(v[1][1]).trim()) out[norm_(v[1][1])] = v[1].slice(2, 33).map(num_);
  return out;
}
function readGoals_(ss) {
  const sh = sheetByName_(ss, 'Цели'); const res = { plan: {}, conv: {}, cum: [] };
  if (!sh) return res;
  const v = sh.getDataRange().getDisplayValues();
  // шапка плана по дням: ячейка «Дата», справа «Сим» — столбец ищем по всей строке (служебные столбцы слева могут сдвигаться)
  let hr = -1, dc = -1;
  for (let r = 0; r < v.length && hr < 0; r++) for (let c = 0; c < v[r].length - 1; c++) if (norm_(v[r][c]) === 'дата' && norm_(v[r][c + 1]) === 'сим') { hr = r; dc = c; break; }
  for (let r = 0; r < Math.min(v.length, hr >= 0 ? hr : 60); r++) {         // плановая конверсия: имя в C, процент в E (только выше таблицы по дням)
    const nm = String(v[r][2] || '').trim(), pc = String(v[r][4] || '').trim();
    if (nm && !dateParts_(nm) && /%$/.test(pc) && norm_(nm) !== 'сим' && num_(pc) !== null) res.conv[norm_(nm)] = num_(pc);
  }
  if (hr >= 0) {
    for (let c = dc + 2; c < v[hr].length; c++) { const nm = String(v[hr][c] || '').trim(); if (nm) res.plan[norm_(nm)] = []; }
    for (let r = hr + 1; r < v.length; r++) {
      const dp = dateParts_(v[r][dc]); if (!dp) break;
      res.cum[dp.d - 1] = num_(v[r][dc + 2]);                                  // накопительная доля плана на день, %
      for (let c = dc + 2; c < v[hr].length; c++) { const nm = String(v[hr][c] || '').trim(); if (nm) res.plan[norm_(nm)][dp.d - 1] = num_(v[r][c]); }
    }
  }
  return res;
}
function readOperator_(ss, month, year) {
  const sh = sheetByName_(ss, 'Детали оператор'), res = { simOp: {}, inactive: {}, active: {}, stale: false, any: false };
  if (!sh) return res;
  const v = sh.getDataRange().getDisplayValues();
  const hdr = [];
  for (let r = 0; r < v.length; r++) { const ci = v[r].findIndex(function (c) { return /^тт\s*kpi/i.test(String(c).trim()); }); if (ci >= 0) hdr.push({ r: r, ci: ci }); }
  hdr.forEach(function (h, k) {
    let kind = '';
    for (let r = h.r; r >= Math.max(0, h.r - 8) && !kind; r--) { const a = norm_(v[r][0]); if (/^не актив/.test(a)) kind = 'inactive'; else if (/^актив/.test(a)) kind = 'active'; else if (/^регистрац/.test(a)) kind = 'simOp'; }
    if (!kind) return;
    const cols = {}; let anyDate = false;
    v[h.r].forEach(function (c, i) { const dp = dateParts_(c); if (!dp) return; anyDate = true; if (dp.m === month && dp.y === year) { cols[i] = dp.d; res.any = true; } });
    if (anyDate && !Object.keys(cols).length) res.stale = true;
    const end = k + 1 < hdr.length ? hdr[k + 1].r - 1 : v.length;
    for (let r = h.r + 1; r < end; r++) {
      const nm = String(v[r][h.ci] || '').trim(); if (!nm || /^всего|^итого/i.test(nm)) continue;
      const key = norm_(nm), arr = res[kind][key] = res[kind][key] || [];
      Object.keys(cols).forEach(function (i) { const n = num_(v[r][i]); if (n !== null) arr[cols[i] - 1] = (arr[cols[i] - 1] || 0) + n; });
    }
  });
  return res;
}
function reconBuild_(ss, u) {
  const names = kpiShops_(ss, readAccess_(ss))[u.key] || [];
  const cal = readSchedule_(ss).cal, salonSheet = readSalonSheet_(ss);
  const dim = cal.dim || salonSheet.daysInMonth || 30, last = cal.today >= 99 ? dim : Math.max(0, (cal.today || 1) - 1);
  const mm = ('0' + (cal.month || 1)).slice(-2);
  const days = []; for (let d = 1; d <= last; d++) days.push(('0' + d).slice(-2) + '.' + mm);
  const traffic = readTrafficByName_(ss), goals = readGoals_(ss), op = readOperator_(ss, cal.month, cal.year);
  const surname = String(u.name || u.key).split(' ')[0], sn = norm_(surname), isTM = u.roleTitle === 'ТМ';
  const pick = function (a) { const o = []; for (let i = 0; i < last; i++) o.push(a && a[i] != null ? a[i] : null); return o; };
  const sumArr = function (list) { const o = []; for (let i = 0; i < last; i++) { let t = 0, any = false; list.forEach(function (a) { if (a && a[i] != null) { t += a[i]; any = true; } }); o.push(any ? t : null); } return o; };
  const simOf = function (n) { let x = salonSheet.salons[n]; if (!x) { const k = norm_(n); Object.keys(salonSheet.salons).some(function (z) { if (norm_(z) === k) { x = salonSheet.salons[z]; return true; } return false; }); } const a = []; if (x && x.sim && x.sim.days) x.sim.days.forEach(function (z) { const dp = dateParts_(z.d); if (dp) a[dp.d - 1] = z.v; }); return a; };
  const one = function (n) {
    const k = norm_(n);
    return { sim1c: pick(simOf(n)), traffic: pick(traffic[k]), plan: pick(goals.plan[k]), planConv: goals.conv[k] != null ? goals.conv[k] : null,
      simOp: pick(op.simOp[k]), inactive: pick(op.inactive[k]), active: pick(op.active[k]) };
  };
  const per = names.map(function (n) { return { key: n, label: n, series: one(n) }; });
  const useSn = isTM && (traffic[sn] || goals.plan[sn]);
  const tot = {
    sim1c: sumArr(per.map(function (o) { return o.series.sim1c; })),
    traffic: useSn && traffic[sn] ? pick(traffic[sn]) : sumArr(per.map(function (o) { return o.series.traffic; })),
    plan: useSn && goals.plan[sn] ? pick(goals.plan[sn]) : sumArr(per.map(function (o) { return o.series.plan; })),
    planConv: null, simOp: sumArr(per.map(function (o) { return o.series.simOp; })), inactive: sumArr(per.map(function (o) { return o.series.inactive; })), active: sumArr(per.map(function (o) { return o.series.active; })),
  };
  if (isTM && goals.conv[sn] != null) tot.planConv = goals.conv[sn];
  else { let w = 0, t = 0; per.forEach(function (o) { const tr = o.series.traffic.reduce(function (a, b) { return a + (b || 0); }, 0); if (o.series.planConv != null && tr > 0) { w += o.series.planConv * tr; t += tr; } }); tot.planConv = t ? w / t : null; }
  const nearOpts = [];                                                         // смежные салоны (тот же адрес, другой бренд) — для РТТ/УТТ
  if (!isTM) { try {
    const have = {}; names.forEach(function (n) { have[norm_(n)] = 1; });
    const ng = nearSalons_(ss, names);
    ((ng && ng.groups) || []).forEach(function (g) { g.near.forEach(function (x) { if (have[norm_(x.name)]) return; have[norm_(x.name)] = 1; nearOpts.push({ key: x.name, label: x.name, near: true, nearTo: g.salon, series: one(x.name) }); }); });
  } catch (e) {} }
  return { month: cal.month, days: days, opStale: !!op.stale && !op.any,
    options: [{ key: 'all', label: 'Всего по ' + surname, series: tot }].concat(per, nearOpts), updated: new Date().toISOString() };
}

/* ---------- «Остальные карточки» из «Деталей продаж салоны»: всё, кроме телефонов/аксессуаров/услуг/страховок/сим ---------- */
// Находит на листе все таблицы «дата × салоны» (и сводные «Значения») правее и ниже основных блоков: защита экрана, ПЗУ, часы,
// наушники, БП, чистка, пакет, трафик и т. п. Результат фильтруется по салонам руководителя (итоги пересчитываются).
function cardsAll_(ss) {
  return cached_('cards:all:v2', TTL_, function () {
    return { cards: cardsModel_(ss) };                          // карточки считаем из чеков (раньше — сводные правее основных блоков)
  });
}
function cardsGet_(req) {
  const ss = ss_(), u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  if (!u.manager) return { error: 'forbidden' };
  const acc = readAccess_(ss), shopsBy = kpiShops_(ss, acc);
  const tmU = u.roleTitle !== 'ТМ' && !req.own && grantHas_(ss, u, 'cards') ? acc.filter(function (a) { return a.roleTitle === 'ТМ'; })[0] : null;   // гостевой доступ: карточки по всей сети ТМ
  const names = shopsBy[tmU ? tmU.key : u.key] || shopsBy[u.key] || [];
  const all = cardsAll_(ss);
  if (all.missing) return { missing: true, name: CONFIG.SHEET_SALONS };
  const want = {}; names.forEach(function (n) { want[norm_(n)] = true; });
  if (req.by === 'emp') return { cards: cardsByEmp_(ss, want), salons: names, month: all.month || '', by: 'emp' };
  const out = [];
  all.cards.forEach(function (cd) {
    if (cd.countFromReceipts === true && cd.kind === 'days' && !cd.pct) {
      // Only names already authorized for this request. A missing product sale is a monthly zero,
      // not a fabricated daily observation. Do not copy data from other salons.
      const have = Object.create(null), seen = Object.create(null);
      cd.salons.forEach(function (n, i) {
        const k = norm_(n); if (!k || !want[k]) return;
        have[k] = Object.prototype.hasOwnProperty.call(have, k) ? -1 : i;
      });
      const names2 = names.filter(function (n) {
        const k = norm_(n); if (!k || seen[k]) return false; seen[k] = true; return true;
      });
      if (!names2.length) return;
      const idx2 = names2.map(function (n) {
        const i = have[norm_(n)]; return Number.isInteger(i) ? i : null;
      });
      const pick2 = function (a) {
        return idx2.map(function (i) { return i != null && i >= 0 && Number.isFinite(a[i]) ? a[i] : null; });
      };
      const v2 = cd.v.map(pick2), tot2 = idx2.map(function (i, j) {
        if (i === -1) return null; // ambiguous source names are not a known zero
        return v2.reduce(function (t, r) { return t + (r[j] || 0); }, 0);
      });
      out.push({ title: cd.title, dir: cd.dir, kind: cd.kind, pct: false, salons: names2,
        days: cd.days, plan: cd.plan, sums: (cd.sums || []).map(function (x) { return { label: x.label, vals: pick2(x.vals) }; }),
        v: v2, tot: tot2 });
      return;
    }
    const idx = []; cd.salons.forEach(function (n, i) { if (want[norm_(n)]) idx.push(i); });
    if (!idx.length) return;
    const pick = function (a) { return idx.map(function (i) { return a[i]; }); };
    const sum = function (a) { let t = 0, any = false; a.forEach(function (v) { if (v !== null) { t += v; any = true; } }); return any ? t : null; };
    const c2 = { title: cd.title, dir: cd.dir, kind: cd.kind, pct: cd.pct, salons: pick(cd.salons), sums: (cd.sums || []).map(function (x) { return { label: x.label, vals: pick(x.vals) }; }) };
    if (cd.kind === 'pivot') c2.rows = cd.rows.map(function (r) { return { label: r.label, vals: pick(r.vals) }; });
    else {
      c2.days = cd.days; c2.plan = cd.plan; c2.v = cd.v.map(pick);
      c2.tot = cd.pct ? pick(cd.tot) : c2.v.length ? idx.map(function (x, j) { return sum(c2.v.map(function (r) { return r[j]; })); }) : [];
    }
    out.push(c2);
  });
  return { cards: out, salons: names, month: all.month || '' };
}


/* ---------- чтение листов продавцов ---------- */
function readPlan_(ss) { return cached_('plan', TTL_, function () { return readPlanRaw_(ss); }); }
function readPlanRaw_(ss) {                                       // план, прогноз, место и рейтинг продавца — та же модель, что у ТМ во вкладке «Сотрудники ДЛ» (dlModel_), без листа «До сотрудника ДЛ»
  return dlModel_(ss).rows.map(function (r) {
    const metrics = METRICS.map(function (m) {
      const k = EMP_KEYS_[m.key], pm = r.plan[k] || 0, fc = r.fc[k], f = r.fact[k] || 0;
      return { key: m.key, label: m.label, planDay: Math.max(0, r.day[k] || 0), planMonth: pm, fact: Math.round(f),
        pct: pm > 0 ? f / pm * 100 : 0, forecast: fc === null ? null : pm * fc, forecastPct: fc === null ? null : fc * 100 };
    });
    return { name: r.name, place: r.place, rating: r.score, tt: salonShort_(r.tt),
      hours: { plan: r.planH || 0, fact: r.factH || 0, fact1c: r.wt },
      metrics: metrics,
      quality: { vmr: num_(r.vmr), credits: r.cn, creditsRub: r.cs, attach: r.att, simLeft: r.rem.sim } };
  });
}

function readIncome_(ss) { return cached_('income', TTL_, function () { return readIncomeRaw_(ss); }); }
function readIncomeRaw_(ss) { return incomeModel_(ss); }          // бонусы по чекам считаем на сайте (раньше — сводные «Доход сотрудника»)

/* ---------- утилиты ---------- */
function num_(s) {
  s = String(s === undefined || s === null ? '' : s).replace(/[\s ]/g, '').replace('%', '').replace(',', '.');
  if (s === '' || s.charAt(0) === '#') return null;
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}
// Число из ячейки выгрузки: суммы ≥ 1000 иногда лежат текстом («1 393,00») — Number() даёт NaN → 0, как и SUM в таблице
function numCell_(v) { if (typeof v === 'number') return v; const n = num_(v); return n === null ? 0 : n; }
function norm_(s) { return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim(); }
function short_(full) { return String(full).trim().split(/\s+/).slice(0, 2).join(' '); }

/* =====================================================================================================================
 * РАСЧЁТЫ НА САЙТЕ ВМЕСТО СВОДНЫХ ТАБЛИЦ
 * ---------------------------------------------------------------------------------------------------------------------
 * Раньше сайт читал готовые «сводные» (pivot) на листах «Детали продаж салоны», «Детали продаж сотрудники»,
 * «Доход сотрудника», «Детализация СИМ», «Свод графика» (и формулы листов «общий свод», «Факт продаж»,
 * «До сотрудника ДЛ», которые на эти сводные ссылаются). Все эти сводные строились из ОДНОГО листа «Группа товаров»
 * (выгрузка чеков: A Группа, B Номенклатура, D ТМ, E Торговая точка, F Продавец, H Дата-время, J Количество, K Сумма)
 * и, для графика, из листа «График» (блок CB:CJ). Теперь сайт сам читает эти исходные листы и считает то же самое:
 *
 *   сводная                          строки × столбцы           значение     фильтр (как в сводной)
 *   ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
 *   Телефоны                         дата × салон               Σ Сумма      Группа ∈ {пусто, «Телефоны и планшеты»}; ТМ = «Миллер»
 *   Аксессуары                       дата × салон               Σ Сумма      Группа = «Аксессуары»
 *   Услуги                           дата × салон               Σ Сумма      Группа = «Услуги»; не «ЦУП» (2-е слово номенклатуры)
 *   Сим                              дата × салон               Σ Кол-во     Группа = «Сим-карты»; нет в листе «Сим исключения»
 *   Страховки                        дата × салон               Σ Сумма      Группа = «Страхование и защита»
 *   Защита экрана                    дата × салон               Σ Кол-во     2-е слово номенклатуры = «пленка» / «стекло»
 *   ПЗУ / Часы / Наушники / Чистка   дата × салон               число строк  ТМ = «Миллер»; 2-е слово = «аккумулятор» / «часы»(или 1-е «смарт-часы») /
 *   БП / Пакет                                                                «наушники» / «чистка»; 1-е слово = «Безлимитная» / «Пакет»
 *   «Детали продаж сотрудники»       продавец                   Σ Сумма/Кол-во   те же фильтры, что выше (Телефоны и Аксессуары — только ТМ «Миллер»)
 *   «Доход сотрудника»               продавец × дата / группа   Σ Бонус      строка чека × ставка из «Надстройки» (по категории салона) × 0,9; только «Учитывается» = 1
 *   «Детализация СИМ»                салон / продавец × группа тарифа   Σ Кол-во   Сим-карты, не в «Сим исключения»; группа — из «Разбивка по тарифам»
 *   «Свод графика»                   сотрудник × салон          Σ Итог план по часам   График!CB:CJ: роль ∈ {ПТТ, УТТ, РТТ, новичок}; «Учитывается» = 1
 *
 * План на месяц — листы «Цели» / «План»; доля плана «на сегодня» и по дням — «Цели» (накопительная %) и «План по конверсии» (по дням).
 * Всё складывается в кэш (gzip) так же, как остальные чтения; warmCache() прогревает его по триггеру.
 * ===================================================================================================================== */
const RAW_ = { SHEET: 'Группа товаров', TM: 'Миллер', EXCL: 'Сим исключения', RATES: 'Надстройка', TARIFFS: 'Разбивка по тарифам', GRAFIK: 'График' };
const ROLES_SVOD_ = { 'сп': 1, 'птт': 1, 'утт': 1, 'ртт': 1, 'новичок': 1 };
function bonusSeason_(date, config) {
  const m = /^\d{2}\.(\d{2})\.\d{4}$/.exec(String(date || '')), month = m ? Number(m[1]) : 0;
  if (month < 1 || month > 12) return null;
  const rate = config && config.status === 'source' && config.months && config.months[month-1];
  return Number.isFinite(rate) && rate > 0 ? rate : (month <= 6 ? 1.1 : 0.9);
}
// Q25: read the actual approved two-band source, not a forecast seasonality curve.
// The approved historical rates are a provisional fallback; the audit exposes its reason.
function bonusSeasonConfig_(value) {
  const fallback = Array.from({length:12},(_,i)=>i<6?1.1:0.9);
  const text = String(value == null ? '' : value).toLowerCase().replace(/ё/g,'е').replace(/[–—−]/g,'-').replace(/\s+/g,' ').trim();
  if (!text) return {status:'missing',months:fallback};
  const m = /^янв\s*-\s*июнь\s*=\s*(\d+(?:[.,]\d+)?)\s*июль\s*-\s*дек\s*=\s*(\d+(?:[.,]\d+)?)$/.exec(text);
  if (!m) return {status:'invalid',months:fallback};
  const a=Number(m[1].replace(',','.')), b=Number(m[2].replace(',','.'));
  if (!Number.isFinite(a)||!Number.isFinite(b)||a<=0||b<=0) return {status:'invalid',months:fallback};
  return {status:'source',months:Array.from({length:12},(_,i)=>i<6?a:b)};
}
const CARD_DEFS_ = [                                    // направления «Деталей продаж салоны» (основные пять + карточки)
  { key: 'phones', label: 'Телефоны',    unit: 'rub', main: true, idx: 4 },
  { key: 'acc',    label: 'Аксессуары',  unit: 'rub', main: true, idx: 7 },
  { key: 'serv',   label: 'Услуги',      unit: 'rub', main: true, idx: 10 },
  { key: 'sim',    label: 'Сим',         unit: 'pcs', main: true, idx: 16 },
  { key: 'ins',    label: 'Страховки',   unit: 'rub', main: true, idx: 13 },
];
const EXTRA_CARDS_ = [                                  // карточки (правее основных блоков на листе)
  { key: 'screen', title: 'Дней без продажи · Защита экрана', dir: 'Аксессуары' },
  { key: 'pzu',    title: 'ПЗУ',      dir: 'Аксессуары' },
  { key: 'watch',  title: 'Часы',     dir: 'Аксессуары' },
  { key: 'head',   title: 'Наушники', dir: 'Аксессуары' },
  { key: 'bp',     title: 'БП',       dir: 'Услуги' },
  { key: 'clean',  title: 'Чистка',   dir: 'Услуги' },
  { key: 'pack',   title: 'Пакет',    dir: 'Услуги' },
];
function words_(s) { return String(s || '').split(' ').filter(function (w) { return w !== ''; }); }
function lcase_(s) { return String(s || '').toLowerCase().replace(/ё/g, 'е'); }
function pad2_(n) { return ('0' + n).slice(-2); }
function dstr_(v, tz) {                                 // дата чека → «дд.мм.гггг» (строка либо Date)
  if (v instanceof Date) return Utilities.formatDate(v, tz || 'Europe/Moscow', 'dd.MM.yyyy');
  const m = /^(\d{1,2})\.(\d{2})\.(\d{4})/.exec(String(v || '').trim());
  return m ? pad2_(m[1]) + '.' + m[2] + '.' + m[3] : '';
}
// Колонки-признаки листа «Группа товаров» (L:AM) — те же формулы, что в таблице, но на сайте
// Телефон по строке чека: группа пусто / «Телефоны и планшеты»; а также группа «нет» (в каталоге 1С модель без группы) при названии «Смартфон …», «Мобильный телефон …», «Планшет …»
function isPhoneRow_(r) {
  const g = r.g; if (g === '' || g === 'Телефоны и планшеты') return true;
  return g === 'нет' && /^(смартфон|мобильный телефон|планшет)\s/i.test(String(r.n || '').trim());
}
function saleFlags_(r, excl) {
  const w = words_(r.n), L = lcase_(w[0]), M = lcase_(w[1]), tm = r.tm === RAW_.TM;
  const ex = tm ? (excl.hasOwnProperty(lcase_(String(r.n).trim())) ? excl[lcase_(String(r.n).trim())] : 0) : '';
  return {
    L: L, M: M, tm: tm,
    screen: (M === 'пленка' || M === 'стекло') ? 1 : 0,                         // «Фактр пленки»
    pzu: tm && M === 'аккумулятор' ? 1 : 0,                                     // «Факт ПЗУ»
    watch: tm && (L === 'смарт-часы' || M === 'часы') ? 1 : 0,                  // «Фактр часов»
    head: tm && (M === 'наушники' || L === 'наушники') ? 1 : 0,                 // «Фактр наушники»
    serv: tm && r.g === 'Услуги' && M !== 'цуп' ? 1 : 0,                        // «Факт услуги»
    bp: tm && L === 'безлимитная' ? 1 : 0,                                      // «Факт БП»
    pack: tm && L === 'пакет' ? 1 : 0,                                          // «Факт пакета»
    clean: tm && (L === 'чистка' || M === 'чистка') ? 1 : 0,                    // «Фактр чистки»
    excl: ex,                                                                   // «Исключение сим»: 0 — считаем, 1 — исключение, '' — не Миллер
    simOk: (ex === 0 || ex === '' || ex === null),                              // фильтр сводной «Сим»: AM ∈ {0, пусто}
    barakat: w[8] !== undefined && lcase_(w[8]) === '"баракат"' ? 1 : 0,        // «Детализация СИМ» → «Баракат»
  };
}
function hourOf_(v) {                                  // час чека: из Date или из строки «дд.мм.гггг ч:мм:сс»
  if (v instanceof Date) return v.getHours();
  const m = String(v || '').match(/\s(\d{1,2}):/); return m ? Number(m[1]) : -1;
}
function minOf_(v) {                                   // минуты пробития чека
  if (v instanceof Date) return v.getMinutes();
  const m = String(v || '').match(/\s\d{1,2}:(\d{2})/); return m ? Number(m[1]) : -1;
}
// Чтение сырья (кэш): строки чеков + список исключений
function salesRows_(ss) {
  return cached_('sales:rows3', TTL_, function () {
    const sh = sheetByName_(ss, RAW_.SHEET); if (!sh) return { rows: [], excl: {}, missing: true };
    const tz = ss.getSpreadsheetTimeZone() || 'Europe/Moscow';
    const lr = sh.getLastRow(); if (lr < 2) return { rows: [], excl: {} };
    const v = sh.getRange(2, 1, lr - 1, 11).getValues(), rows = [], unnamed = [];
    v.forEach(function (x) {
      const d = dstr_(x[7], tz), b = String(x[1] || '').trim();
      if (!d) return;
      const item = { g: String(x[0] || '').trim(), n: b, tm: String(x[3] || '').trim(), s: String(x[4] || '').trim(), e: String(x[5] || '').trim(),
        d: d, q: numCell_(x[9]), k: numCell_(x[10]),
        c: String(x[6] || '').trim(), h: hourOf_(x[7]), mi: minOf_(x[7]), p: String(x[8] || '').trim() };
      if (b) rows.push(item);
      else if (item.c && (item.q > 0 || item.k > 0)) unnamed.push(item); // для состава чека, не для аналитики
    });
    const excl = {}, es = sheetByName_(ss, RAW_.EXCL);
    if (es) es.getRange(1, 1, Math.max(1, es.getLastRow()), 2).getValues().forEach(function (x, i) {
      const nm = lcase_(String(x[0] || '').trim()); if (i === 0 || !nm || excl.hasOwnProperty(nm)) return;    // VLOOKUP берёт первое совпадение
      excl[nm] = (x[1] === '' || x[1] === null) ? '' : Number(x[1]);
    });
    // Distinguishes newly read raw data even after same-size edits or same-time replacements.
    return { rows: rows, excl: excl, unnamed: unnamed, generation: Utilities.getUuid() };
  });
}
// Дата и время последнего загруженного чека: «дд.мм.гггг чч:мм» (по листу выгрузки чеков)
function lastCheck_(ss) {
  try {
    const rows = salesRows_(ss).rows || []; let best = -1, out = '';
    rows.forEach(function (r) {
      const p = r.d.split('.'), h = r.h >= 0 ? r.h : 0, m = r.mi >= 0 ? r.mi : 0;
      const t = ((Number(p[2]) * 12 + Number(p[1])) * 32 + Number(p[0])) * 1440 + h * 60 + m;
      if (t > best) { best = t; out = r.d + (r.h >= 0 ? ' ' + (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m : ''); }
    });
    return out;
  } catch (e) { return ''; }
}
// Агрегация: { cards:{key:{салон:{день:значение}}}, emp:{ФИО:{phones,acc,serv,sim,ins}}, month, year, maxDay, salons:{key:[имена]} }
// Группы, у которых есть карточка или ставка бонуса; всё остальное сторож покажет ТМ
const KNOWN_GROUPS_ = ['Телефоны и планшеты', 'Аксессуары', 'Услуги', 'Сим-карты', 'Страхование и защита', 'Финансовые продукты'];
function salesAgg_(data) {
  const rows = data.rows || [], excl = data.excl || {};
  let ym = 0;
  rows.forEach(function (r) { const p = r.d.split('.'); ym = Math.max(ym, Number(p[2]) * 12 + Number(p[1])); });
  const ng = { n: 0, lines: 0, sum: 0, fixN: 0, fixSum: 0, unfixedN: 0, items: {} };
  const ngSeen = new Set(), fixSeen = new Set(), unfixedSeen = new Set(), otherSeen = {};
  const ng2 = {};                                                        // группы, которые сайт не учитывает ни в карточках, ни в бонусе
  const out = { noGroup: ng, otherGroups: ng2, cards: {}, ecards: {}, empSalons: {}, empDays: {}, emp: {}, month: ym ? ((ym - 1) % 12) + 1 : 0, year: ym ? Math.floor((ym - 1) / 12) : 0, maxDay: 0, salonsAll: {} };
  const put = function (key, salon, day, val) {
    const c = out.cards[key] = out.cards[key] || {}, s = c[salon] = c[salon] || {};
    s[day] = (s[day] || 0) + val;
  };
  const eput = function (key, emp, salon, day, val) {                  // те же карточки, но по сотрудникам: { ключ: { ФИО: { салон: { день: значение } } } }
    if (!emp) return;
    const c = out.ecards[key] = out.ecards[key] || {}, e = c[emp] = c[emp] || {}, s = e[salon] = e[salon] || {};
    s[day] = (s[day] || 0) + val;
  };
  const eadd = function (e, key, val) { const o = out.emp[e] = out.emp[e] || { phones: 0, acc: 0, serv: 0, sim: 0, ins: 0 }; o[key] += val; };
  rows.forEach(function (r, rowIndex) {
    const p = r.d.split('.'); if (Number(p[1]) + Number(p[2]) * 12 !== ym) return;      // только текущий месяц листа
    const day = Number(p[0]); out.maxDay = Math.max(out.maxDay, day); out.salonsAll[r.s] = 1;
    const f = saleFlags_(r, excl), g = r.g;
    const receiptKey = JSON.stringify([r.s, r.d, r.c ? ['check', r.c] : ['line', rowIndex]]);
    if (g === 'нет') { ng.lines++; if (!ngSeen.has(receiptKey)) { ng.n++; ngSeen.add(receiptKey); } ng.sum += r.k; const fx = isPhoneRow_(r); if (fx) { if (!fixSeen.has(receiptKey)) { ng.fixN++; fixSeen.add(receiptKey); } ng.fixSum += r.k; } else if (!unfixedSeen.has(receiptKey)) { ng.unfixedN++; unfixedSeen.add(receiptKey); } const it = ng.items[r.n] = ng.items[r.n] || { n: r.n, q: 0, sum: 0, fix: fx }; it.q += r.q; it.sum += r.k; }
    if (g !== 'нет' && !isPhoneRow_(r) && KNOWN_GROUPS_.indexOf(g) < 0) { const o = ng2[g] = ng2[g] || { g: g, n: 0, lines: 0, sum: 0 }, seen = otherSeen[g] = otherSeen[g] || new Set(); o.lines++; if (!seen.has(receiptKey)) { o.n++; seen.add(receiptKey); } o.sum += r.k; }
    if (isPhoneRow_(r) && f.tm) { put('phones', r.s, day, r.k); eadd(r.e, 'phones', r.k); }
    if (g === 'Аксессуары') { put('acc', r.s, day, r.k); if (f.tm) eadd(r.e, 'acc', r.k); }
    if (g === 'Услуги' && f.serv) { put('serv', r.s, day, r.k); eadd(r.e, 'serv', r.k); }
    if (g === 'Сим-карты' && f.simOk) { put('sim', r.s, day, r.q); eadd(r.e, 'sim', r.q); }
    if (g === 'Страхование и защита') { put('ins', r.s, day, r.k); eadd(r.e, 'ins', r.k); }
    if (r.e) { (out.empSalons[r.e] = out.empSalons[r.e] || {})[r.s] = 1; (out.empDays[r.e] = out.empDays[r.e] || {})[day] = 1; }
    if (f.screen) { put('screen', r.s, day, r.q); eput('screen', r.e, r.s, day, r.q); }
    ['pzu', 'watch', 'head', 'bp', 'clean', 'pack'].forEach(function (k) { if (f[k]) { put(k, r.s, day, 1); eput(k, r.e, r.s, day, 1); } });
  });
  ng.top = Object.keys(ng.items).map(function (k) { return ng.items[k]; }).sort(function (a, b) { return b.sum - a.sum; }).slice(0, 8); ng.models = Object.keys(ng.items).length; delete ng.items;
  out.otherGroups = Object.keys(ng2).map(function (k) { return ng2[k]; }).sort(function (a, b) { return b.sum - a.sum; });
  return out;
}
function salesModel_(ss) { return cached_('sales:agg2', TTL_, function () { return salesAgg_(salesRows_(ss)); }); }

/* ---------- План: «Цели» (план на месяц по салонам/ТМ + накопительная доля) и «План по конверсии» (доля по дням) ---------- */
const GOAL_DIRS_ = { 'телефоны': 'phones', 'аксессуары': 'acc', 'услуги': 'serv', 'страховки': 'ins', 'сим': 'sim' };
function readGoalsTable_(ss) {                          // { norm(имя): { phones, acc, serv, ins, sim } } — план на месяц
  return cached_('goals:table', TTL_, function () {
    const sh = sheetByName_(ss, 'Цели'), out = {};
    if (!sh) return out;
    const v = sh.getDataRange().getDisplayValues();
    let hr = -1;
    for (let r = 0; r < Math.min(v.length, 12) && hr < 0; r++) for (let c = 0; c < v[r].length - 1; c++) if (GOAL_DIRS_[norm_(v[r][c])] && norm_(v[r][c + 1]) === 'план на день') { hr = r; break; }
    if (hr < 0) return out;
    const cols = {}; v[hr].forEach(function (h, c) { const k = GOAL_DIRS_[norm_(h)]; if (k && norm_(v[hr][c + 1]) === 'план на день') cols[k] = c; });
    for (let r = hr + 1; r < v.length; r++) {
      const nm = String(v[r][2] || '').trim(); if (!nm) break;
      const o = out[norm_(nm)] = { name: nm };
      Object.keys(cols).forEach(function (k) { const n = num_(v[r][cols[k]]), d = num_(v[r][cols[k] + 1]); if (n !== null) o[k] = n; if (d !== null) o[k + 'Day'] = d; });
    }
    // План на месяц берём из листа «План» (приоритетнее «Целей»); «план на день» из «Целей» пересчитываем пропорционально новому плану.
    // Строка ТМ в «Плане» отсутствует — это сумма плана её салонов.
    const mp = readMonthPlan_(ss), tmK = norm_(RAW_.TM), DK = ['sim', 'phones', 'acc', 'serv', 'ins'];
    const setPlan = function (o, d, p) { const g = o[d]; if (g > 0 && o[d + 'Day'] !== undefined) o[d + 'Day'] = o[d + 'Day'] * p / g; o[d] = p; };
    Object.keys(out).forEach(function (k) { if (k === tmK) return; DK.forEach(function (d) { const p = mp[k] && mp[k][d]; if (p > 0) setPlan(out[k], d, p); }); });
    if (out[tmK]) DK.forEach(function (d) {
      let t = 0, any = false; Object.keys(out).forEach(function (k) { if (k !== tmK && out[k][d] > 0) { t += out[k][d]; any = true; } });
      if (any) setPlan(out[tmK], d, t);
    });
    return out;
  });
}
function readDayWeights_(ss) {                          // { день: доля } — «План по конверсии»: «Дата» («1.11») и «%» рядом
  return cached_('goals:dayw', TTL_, function () {
    const sh = sheetByName_(ss, 'План по конверсии'), out = {};
    if (!sh) return out;
    const v = sh.getDataRange().getDisplayValues();
    let hr = -1, hc = -1;
    for (let r = 0; r < Math.min(v.length, 10) && hr < 0; r++) for (let c = 0; c < v[r].length - 1; c++) if (norm_(v[r][c]) === 'дата' && String(v[r][c + 1]).trim() === '%') { hr = r; hc = c; break; }
    if (hr < 0) return out;
    for (let r = hr + 1; r < v.length; r++) {
      const m = /^(\d{1,2})\.(\d{1,2})/.exec(String(v[r][hc]).trim()); if (!m) break;
      const w = num_(v[r][hc + 1]); if (w !== null) out[Number(m[1])] = w / 100;
    }
    return out;
  });
}
// контекст плана: сегодня (с учётом конца месяца), доля плана «к сегодняшнему дню», план ТМ
function planCtx_(ss, model) {
  const cal = readSchedule_(ss).cal, goals = readGoals_(ss), dim = cal.dim || new Date(model.year || 2000, model.month || 1, 0).getDate() || 30;
  const day = cal.today >= 99 ? dim : Math.max(1, Math.min(dim, cal.today || model.maxDay || 1));
  const cumArr = goals.cum || [], cum = cumArr[day - 1] != null ? cumArr[day - 1] / 100 : (cumArr.length ? 0 : day / dim);
  return { cal: cal, dim: dim, day: day, cum: cum, table: readGoalsTable_(ss), dayW: readDayWeights_(ss) };
}
function pctTxt_(x) { return x === null || x === undefined || !isFinite(x) ? '' : Math.round(x * 100) + '%'; }
function numTxt_(x) { return x === null || x === undefined || !isFinite(x) ? '' : String(Math.round(x)); }
function sortedKeys_(o) { return Object.keys(o || {}).sort(); }

// «Детали продаж салоны» — основные блоки в том же виде, что на листе (значения сводных считаются из чеков; план, отставание, прогноз — по плану «Цели»)
function detailsGrid_(ss) {
  return cached_('sales:details', TTL_, function () {
    const m = salesModel_(ss), pc = planCtx_(ss, m), tm = pc.table[norm_(RAW_.TM)] || {}, grid = [];
    CARD_DEFS_.forEach(function (def) {
      const data = m.cards[def.key]; if (!data) return;
      const salons = sortedKeys_(data), n = salons.length, W = 3 + n + 4;
      const row = function () { const r = []; for (let i = 0; i < W; i++) r.push(''); return r; };
      const should = function (name) { const p = (pc.table[norm_(name)] || {})[def.key]; return p ? (def.key === 'sim' ? Math.ceil(p * pc.cum - 1e-9) : Math.round(p * pc.cum)) : null; };
      const tot = function (s) { let t = 0; Object.keys(data[s] || {}).forEach(function (d) { t += data[s][d]; }); return t; };
      const gap = row(), fc = row(), hint = row(), head = row();
      gap[1] = String(def.idx); gap[2] = def.label; fc[1] = def.label; fc[2] = 'Прогноз'; hint[1] = 'План на день'; hint[2] = def.label; hint[3] = 'Торговая точка';
      head[2] = 'Дата'; head[3 + n] = 'Итого'; head[3 + n + 2] = 'Закрытие';
      let allT = 0;
      salons.forEach(function (s, i) {
        const t = tot(s), sh = should(s), plan = (pc.table[norm_(s)] || {})[def.key];
        allT += t; head[3 + i] = s; fc[2] = 'Прогноз';
        gap[3 + i] = sh === null ? '' : numTxt_(sh - t);
        fc[3 + i] = plan ? pctTxt_(t / (plan * pc.cum)) : '';
      });
      const tmPlan = tm[def.key], tmShould = should(RAW_.TM);
      gap[3 + n] = tmShould === null ? '' : numTxt_(tmShould - allT);
      fc[3 + n] = tmPlan ? pctTxt_(allT / (tmPlan * pc.cum)) : '';
      grid.push(gap, fc, hint, head);
      for (let d = 1; d <= m.maxDay; d++) {
        const r = row(), dd = pad2_(d) + '.' + pad2_(m.month) + '.' + m.year;
        const pd = tmPlan && pc.dayW[d] ? tmPlan * pc.dayW[d] : null;
        let dt = 0, any = false;
        salons.forEach(function (s, i) { const x = data[s] && data[s][d]; if (x !== undefined) { r[3 + i] = numTxt_(x); dt += x; any = true; } });
        r[1] = numTxt_(pd); r[2] = dd; r[3 + n] = any ? numTxt_(dt) : ''; r[3 + n + 2] = pd ? pctTxt_(dt / pd) : '';
        grid.push(r);
      }
      const t = row(); t[0] = def.label; t[1] = '#N/A'; t[2] = 'Итого';
      salons.forEach(function (s, i) { t[3 + i] = numTxt_(tot(s)); }); t[3 + n] = numTxt_(allT);
      grid.push(t);
      for (let i = 0; i < 3; i++) { const f = row(); f[1] = '#N/A'; grid.push(f); }
      grid.push(row());
    });
    return grid;
  });
}
// Те же карточки, но по сотрудникам салонов руководителя: сколько дней отработано и сколько продаж (продажи считаются только в салонах руководителя)
function cardsByEmp_(ss, want) {
  const m = salesModel_(ss), ec = m.ecards || {}, out = [];
  const inWant = function (s) { return !!want[norm_(s)]; };
  const emps = Object.keys(m.empSalons || {}).filter(function (e) { return Object.keys(m.empSalons[e]).some(inWant); });
  if (!emps.length) return out;
  let ppl = {}; try { ppl = readSchedule_(ss).people || {}; } catch (e) {}
  const loose = {}; Object.keys(ppl).forEach(function (k) { loose[looseName_(k)] = ppl[k]; });
  const days = {};                                                             // отработано дней: смены по графику до сегодня, иначе дни с чеками
  emps.forEach(function (e) {
    const p = ppl[norm_(e)] || loose[looseName_(e)];
    days[e] = p && p.done > 0 ? p.done : Object.keys((m.empDays || {})[e] || {}).length;
  });
  EXTRA_CARDS_.forEach(function (c) {
    const data = ec[c.key] || {}, rows = emps.map(function (e) {
      let n = 0; Object.keys(data[e] || {}).forEach(function (s) { if (inWant(s)) Object.keys(data[e][s]).forEach(function (d) { n += data[e][s][d]; }); });
      return { name: short_(e), days: days[e], n: n };
    }).sort(function (a, b) { return b.n - a.n || b.days - a.days || (a.name < b.name ? -1 : 1); });
    out.push({ title: c.title.replace(/^Дней без продажи · /, ''), dir: c.dir, kind: 'emp', rows: rows, total: rows.reduce(function (a, r) { return a + r.n; }, 0) });
  });
  return out;
}
// Карточки правее основных блоков («Защита экрана», ПЗУ, часы, наушники, БП, чистка, пакет)
function cardsModel_(ss) {
  const m = salesModel_(ss), out = [];
  EXTRA_CARDS_.forEach(function (c) {
    if (!m.maxDay || !m.month || !m.year) return;
    const data = m.cards[c.key] || {};
    const salons = sortedKeys_(data), days = [], v = [], plan = [];
    for (let d = 1; d <= m.maxDay; d++) {
      days.push(pad2_(d) + '.' + pad2_(m.month) + '.' + m.year); plan.push(null);
      v.push(salons.map(function (s) { const x = data[s] && data[s][d]; return x === undefined ? null : x; }));
    }
    const tot = salons.map(function (s, j) { let t = 0; v.forEach(function (r) { t += r[j] || 0; }); return t; });
    out.push({ title: c.title, dir: c.dir, kind: 'days', pct: false, countFromReceipts: true, salons: salons, days: days, plan: plan, v: v, tot: tot, sums: [] });
  });
  return out;
}

/* ---------- «Свод графика»: часы сотрудника по салонам — из График!CB:CJ ---------- */
function scheduleBlock_(ss,fresh=false) {                          // строки блока «Сотрудник · Салон · … · Учитывается · Итог план по часам»
  const read=function () {
    const sh = sheetByName_(ss, RAW_.GRAFIK), out = [];
    if (!sh) return out;
    const lr = sh.getLastRow(), lc = Math.min(sh.getLastColumn(), 110);
    if (lr < 1 || lc < 60) return out;
    const g = sh.getRange(1, 60, lr, lc - 59).getDisplayValues();
    let hr = -1, c0 = -1;
    for (let r = 0; r < Math.min(g.length, 6) && hr < 0; r++) for (let c = 1; c < g[r].length - 1; c++) if (norm_(g[r][c]) === 'сотрудник' && norm_(g[r][c + 1]) === 'салон') { hr = r; c0 = c; break; }
    if (hr < 0) return out;
    let ci = -1, hi = -1;
    g[hr].forEach(function (h, c) { if (norm_(h) === 'учитывается') ci = c; if (norm_(h) === 'итог план по часам') hi = c; });
    if (ci < 0 || hi < 0) return out;
    for (let r = hr + 1; r < g.length; r++) {
      const name = String(g[r][c0] || '').trim(), salon = String(g[r][c0 + 1] || '').trim();
      if (!name && !salon) continue;
      out.push({ role: String(g[r][c0 - 1] || '').trim(), name: name, salon: salon, use: num_(g[r][ci]), hours: num_(g[r][hi]) });
    }
    return out;
  };
  return fresh?read():cached_('sched:block',TTL_,read);
}
function scheduleHours_(ss) {                          // { norm(ФИО): { салон: часы } }
  const out = {};
  scheduleBlock_(ss).forEach(function (x) {
    if (!ROLES_SVOD_[norm_(x.role)] || x.use !== 1 || !x.name || !x.salon || x.hours === null) return;
    const o = out[norm_(x.name)] = out[norm_(x.name)] || {};
    o[x.salon] = (o[x.salon] || 0) + x.hours;
  });
  return out;
}

/* ---------- Ставки и справочники для бонуса ---------- */
// Read the first dated issue and its repeated blocks; do not merge archived categories.
// Conservative normalization preserves capacity, radio generation, and model suffixes.
function bonusProductKey_(value, phone) {
  let x=String(value||'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
  if (!phone) return x;
  x=x.replace(/^смартфон\s+/,'').replace(/\s*\/\s*/g,'/').replace(/(\d)\s*(?:gb|гб)\b/g,'$1').replace(/([a-z0-9])с(?=\s)/g,'$1c');
  // Only strip recognized trailing color and internal sale markers, not model words.
  let previous;
  do { previous=x; x=x.replace(/\s+(?:чзбп|чз|т2|black|white|blue|green|gold|grey|gray|silver|purple|red|pink|orange|yellow|черный|белый|синий|зеленый|золотой|dark blue|deep blue|mist blue|oak green|light blue)$/,'').trim(); } while(x!==previous);
  return x;
}
function bonusCatalog_(priority,premium) {
  const phones=Object.create(null), accessories=Object.create(null);
  const add=(name,cat)=>{const k=bonusProductKey_(name,true);if(!k||!['Green','Red','Sell Out','Dead'].includes(cat))return;if(Object.prototype.hasOwnProperty.call(phones,k)&&phones[k]!==cat)phones[k]=null;else phones[k]=cat;};
  // The source is ordered newest first, with repeated blocks for the same issue.
  // Never infer year from a day/month label or mix older archived issues.
  let active='', block='', right=false, seenRight=false;
  priority.forEach(row=>{
    const title=String(row[3]||'').trim(), rightTitle=String(row[7]||'').trim();
    const m=/^(приоритетный листинг|stop-лист|стоп-лист)\s+от\s+(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?$/i.exec(title);
    if(m){const day=Number(m[2]),month=Number(m[3]);if(day<1||day>31||month<1||month>12)throw new Error('Invalid bonus catalog date');const stamp=day+'.'+month+(m[4]?'.'+m[4]:'');if(!active&&/^приоритетный/i.test(m[1]))active=stamp;block=stamp;}
    if(active&&block===active)add(row[3],row[5]);
    if(/^sell out\s+и\s+dead$/i.test(rightTitle)){right=!seenRight;seenRight=true;}
    if(right){if(['Sell Out','Dead'].includes(row[10]))add(row[7],row[10]);else if(rightTitle&&!/^(модель|sell out\s+и\s+dead)$/i.test(rightTitle))right=false;else if(!rightTitle&&row[10]==null)right=false;}
  });
  if(!active)throw new Error('Active priority listing date missing');
  premium.forEach(row=>row.slice(0,2).forEach(name=>{const k=bonusProductKey_(name,false);if(k)accessories[k]=true;}));
  return {phones,accessories,active,conflicts:Object.keys(phones).filter(k=>phones[k]===null)};
}
function bonusCatalogRead_() {
  const source=SpreadsheetApp.openById('1FBo_xEd67mRCiOUOan-qLJuAGETEKA7pmCo6sky9eQ0');
  const p=source.getSheetByName('Приоритетный листинг'), a=source.getSheetByName('4%');
  if(!p||!a)throw new Error('Bonus catalog unavailable');
  const grid=p.getRange(1,1,Math.max(1,p.getLastRow()),11).getDisplayValues();
  const result=bonusCatalog_(grid,a.getRange(4,1,Math.max(1,a.getLastRow()-3),2).getDisplayValues());
  if(!Object.keys(result.phones).length||!Object.keys(result.accessories).length)throw new Error('Bonus catalog empty');
  return result;
}
function bonusProductRate_(r,f,T) {
  const n=String(r.n||'');
  if(f.L==='мобильный'||f.L==='сотовый')return 'Кнопочные телефоны';
  const key=bonusProductKey_(n,true), category=T.products&&T.products.phones[key];
  if(category==='Green')return 'Смартфоны категории Green';
  if(category==='Sell Out'||category==='Dead')return 'Смартфоны категории Sell Out / Dead';
  if(category==='Red'||/^(?:apple\s+)?iphone\b/.test(key)||/^apple\b/.test(key))return 'Смартфоны категории Red, Apple и по акции «Обмен минут»';
  // Unknown / conflicting catalog entries retain legacy standard rate until review.
  return 'Смартфоны категории Standart и планшеты';
}
function ratesBook_(ss) {
  return cached_('sales:rates', TTL_, function () {
    const out = { rates: {}, grade: {}, tariffs: {}, fil: {}, products: bonusCatalogRead_(), season: bonusSeasonConfig_('') };
    const rs = sheetByName_(ss, RAW_.RATES);
    if (rs) {
      const v = rs.getDataRange().getDisplayValues(), cats = [v[0][1], v[0][2], v[0][3]].map(function (x) { return String(x).trim(); });
      if (lcase_(String(v[0][4]||'').trim()) === 'коэфф сезонности' && v[1] && lcase_(String(v[1][0]||'').trim()) === 'экономический блок') out.season = bonusSeasonConfig_(v[1][4]);
      const pr = function (s) { s = String(s || '').trim(); if (!s) return null; const n = num_(s); return n === null ? null : (/%/.test(s) ? n / 100 : n); };
      for (let r = 2; r < Math.min(v.length, 40); r++) {
        const k = lcase_(String(v[r][0]).trim()); if (!k || out.rates[k]) continue;
        const o = {}; cats.forEach(function (c, i) { o[c] = pr(v[r][1 + i]); }); out.rates[k] = o;
      }
      for (let r = 1; r < v.length; r++) { const s = norm_(v[r][6]); if (s && !out.grade[s]) out.grade[s] = String(v[r][8]).trim(); }
    }
    const ts = sheetByName_(ss, RAW_.TARIFFS);
    if (ts) ts.getDataRange().getDisplayValues().forEach(function (x, i) {
      const k = lcase_(String(x[0]).trim()); if (i === 0 || !k || out.tariffs[k]) return;
      out.tariffs[k] = { grp: String(x[1] || '').trim(), abon: String(x[2] || '').trim() };
    });
    scheduleBlock_(ss).forEach(function (x) { const k = norm_(x.name); if (k && out.fil[k] === undefined) out.fil[k] = x.use; });   // VLOOKUP — первое совпадение
    return out;
  });
}
function tariffRevision_(rows) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(rows)).map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
}
function tariffsSnapshot_(ss, view, expectedCatalog) {
  const sh = sheetByName_(ss, RAW_.TARIFFS), rates = sheetByName_(ss, RAW_.RATES);
  if (!sh) return { error: 'missing_tariffs' };
  const grid = sh.getDataRange().getDisplayValues(), groups = Object.create(null), valid = Object.create(null);
  // Only the first 39 rows and four columns enter the tariff UI. Keep the full
  // tariff grid (including trailing columns) for the existing optimistic revision.
  const rateRows = rates ? rates.getLastRow() : 0, rateCols = rateRows ? rates.getLastColumn() : 0;
  const rateGrid = rateRows && rateCols ? rates.getRange(1, 1, Math.min(39, rateRows), Math.min(4, rateCols)).getDisplayValues() : [];
  const categories = rateGrid.length ? [rateGrid[0][1], rateGrid[0][2], rateGrid[0][3]] : [];
  for (let r = 2; r < Math.min(rateGrid.length, 40); r++) {
    const name = String(rateGrid[r][0] || '').trim();
    if (!name) continue;
    valid[name] = { label: name, rates: rateGrid[r].slice(1, 4) };
    if (/bundle|базов|sim|сим|золото|комбо|premium|премиум|абон/i.test(name)) groups[name] = true;
  }
  const rows = [], names = new Set();
  for (let r = 1; r < grid.length; r++) {
    const name = String(grid[r][0] || '').trim(); if (!name) continue;
    const group = String(grid[r][1] || '').trim(), addon = String(grid[r][2] || '').trim();
    if (group) groups[group] = true;
    if (addon) groups[addon] = true;
    const effective = !names.has(lcase_(name)); names.add(lcase_(name));
    rows.push({ row: r + 1, name: name, group: group, addon: addon, effective: effective, groupError: !!group && !valid[group] });
  }
  // Keep the original full-grid fingerprint for legacy callers. New callers
  // also protect the exact rate choices, and can write catalog rows without scanning checks.
  const catalogRevision = view ? tariffRevision_([grid, rateGrid]) : null;
  const catalog = { rows: rows, groups: Object.keys(groups).sort(), rateGroups: valid, categories: categories,
    diagnostics: [], goldenGroup: GOLD_, at: new Date().toISOString() };
  if (view === 'catalog') return Object.assign(catalog, { view: 'catalog', revision: catalogRevision, catalogRevision: catalogRevision });
  if (view === 'discovery' && expectedCatalog && expectedCatalog !== catalogRevision) return { error: 'conflict' };
  const missing = new Set(), diagnostics = [];
  try {
    const raw = sheetByName_(ss, RAW_.SHEET);
    if (!raw && view === 'discovery') throw new Error('sales_tariffs_unavailable');
    const salesRows = raw ? raw.getLastRow() : 0;
    if (salesRows > 1) raw.getRange(2, 1, salesRows - 1, 2).getDisplayValues().forEach(function (r) {
      const name = String(r[1] || '').trim();
      if (String(r[0] || '').trim() === 'Сим-карты' && name && !names.has(lcase_(name))) missing.add(name);
    });
  } catch (e) { diagnostics.push('sales_tariffs_unavailable'); }
  if (diagnostics.length && view === 'discovery') return { error: 'sales_tariffs_unavailable' };
  const newNames = Array.from(missing).sort().filter(function (name) {
    const key = lcase_(name); if (names.has(key)) return false; names.add(key); return true;
  });
  newNames.forEach(function (name, i) {
    rows.push({ row: -i - 1, name: name, group: '', addon: '', effective: true, missing: true, groupError: false });
  });
  catalog.diagnostics = diagnostics;
  if (view === 'discovery') return Object.assign(catalog, { view: 'discovery', catalogRevision: catalogRevision,
    revision: tariffRevision_([catalogRevision, newNames]) });
  catalog.revision = tariffRevision_(grid.concat(newNames.map(function (name) { return [name]; })));
  return catalog;
}

// v58h2f: bounded, versioned read-only view of shared tariff configuration.
// This is an observed configuration, never a new effective payroll version.
function q34TariffRate_(value){
 if(value===''||value===null||value===undefined)return null;
 if(typeof value!=='string')return null;
 const v=value.trim();
 if(!/^-?(?:\d+(?:[.,]\d+)?|\d{1,3}(?:[ \u00a0]\d{3})+(?:[.,]\d+)?)[ ]?%?$/.test(v))return null;
 const percent=v.endsWith('%'),number=Number(v.replace(/[\s%]/g,'').replace(',','.'));
 if(!Number.isFinite(number))return null;
 return {raw:v,unit:percent?'percent':'rub',value:percent?number/100:number};
}
function q34TariffCatalogProject_(grid,rates,page){
 if(!Array.isArray(grid)||grid.length<1||grid.length>10001||!Array.isArray(rates)||rates.length<2||rates.length>39||!Number.isSafeInteger(page)||page<1||page>200)return null;
 if(!Array.isArray(grid[0])||grid[0].map(kpiHeaderKey_).join('|')!=='тарифы|группа|группа для абонемента')return null;
 if(!Array.isArray(rates[0])||rates[0].slice(1,5).map(kpiHeaderKey_).join('|')!=='стандарт|дота1|дота2|коэфф сезонности'||norm_(rates[1]?.[0])!=='экономический блок')return null;
 if(grid.some(r=>!Array.isArray(r)||r.length!==3||r.some(v=>typeof v!=='string'))||rates.some(r=>!Array.isArray(r)||r.length!==5||r.some(v=>typeof v!=='string')))return null;
 const index=new Map(),catalog=[],counts=new Map(),categories=rates[0].slice(1,4),sections=[];
 let block='economic';
 for(const r of rates.slice(2)){
  const label=r[0].trim();
  if(!label)continue;
  if(norm_(label)==='операторский блок'){block='operator';continue;}
  const values=r.slice(1,4).map(q34TariffRate_),k=lcase_(label);
  const entry={label,block,rates:values,valid:values.every(Boolean)&&new Set(values.filter(Boolean).map(v=>v.unit)).size===1};
  if(!index.has(k))index.set(k,[]);
  index.get(k).push(entry);
 }
 const groupState=value=>{
  if(!value)return 'unassigned';
  const matches=index.get(lcase_(value))||[];
  if(!matches.length)return 'unknown';
  if(matches.length!==1)return 'ambiguous';
  if(matches[0].label!==value)return 'non_exact';
  return matches[0].valid?'observed':'invalid_rate';
 };
 for(let i=1;i<grid.length;i++){
  const [name,group,addon]=grid[i].map(v=>v.trim());
  if(!name&&!group&&!addon)continue;
  const k=lcase_(name);counts.set(k,(counts.get(k)||0)+1);
  catalog.push({row:i+1,name,group,addon,groupState:groupState(group),addonState:addon?groupState(addon):'not_set'});
 }
 let issues=0;
 for(const r of catalog){
  r.status=!r.name?'invalid_name':counts.get(lcase_(r.name))>1?'duplicate':r.groupState!=='observed'?'needs_review':r.addon&&r.addonState!=='observed'?'needs_review':'observed';
  if(r.status!=='observed')issues++;
 }
 for(const matches of index.values())for(const item of matches)sections.push({...item,ambiguous:matches.length!==1});
 return {format:'q34-tariff-catalog-v1',period:null,effectiveDateVerified:false,payrollConfirmed:false,writeAllowed:false,sourceStatus:'observed_configuration',categories,rateGroups:sections,seasonSource:{raw:rates[1][4],applied:false,scope:'economic_only'},total:catalog.length,issues,page,pages:Math.max(1,Math.ceil(catalog.length/50)),rows:catalog.slice((page-1)*50,page*50)};
}
function q34TariffCatalogRead_(ss,page){
 const tabs=ss.getSheets(),pick=name=>{const found=tabs.filter(sh=>norm_(sh.getName())===norm_(name));return found.length===1?found[0]:null;};
 const ts=pick(RAW_.TARIFFS),rs=pick(RAW_.RATES);if(!ts||!rs)return null;
 const n=ts.getLastRow(),rn=Math.min(39,rs.getLastRow());if(n<1||n>10001||ts.getLastColumn()<3||rn<2||rs.getLastColumn()<5)return null;
 const grid=ts.getRange(1,1,n,3).getDisplayValues(),rates=rs.getRange(1,1,rn,5).getDisplayValues();
 const out=q34TariffCatalogProject_(grid,rates,page);if(!out)return null;
 const revision=tariffRevision_([ts.getSheetId(),rs.getSheetId(),grid,rates]);
 return {out:{...out,revision},revision};
}
function q34TariffCatalogRoute_(req){
 try{
  if(req?.action!=='q34_tariff_catalog_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
  if(Object.keys(req).some(k=>!['action','token','page','revision'].includes(k))||req.page!==undefined&&(!Number.isSafeInteger(req.page)||req.page<1||req.page>200)||req.revision!==undefined&&(typeof req.revision!=='string'||!/^[a-f0-9]{64}$/.test(req.revision)))return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>['Q34_GUEST_ENABLED','Q34_SYSTEM_ENABLED','Q34_TARIFF_CATALOG_ENABLED'].every(k=>props.getProperty(k)==='1');
  if(!enabled())return {error:'feature_disabled'};
  const ss=ss_(),first=q34SystemActor_(ss,req.token);if(first.error)return {error:first.error};if(first.user.roleTitle!=='ТМ'||first.user.manager!==true)return {error:'forbidden'};
  const fp=q34SystemActorFingerprint_(first),page=req.page??1,a=q34TariffCatalogRead_(ss,page);if(!a)return {error:'source_unavailable'};
  if(req.revision!==undefined&&req.revision!==a.revision)return {error:'conflict'};
  const second=q34SystemActor_(ss,req.token);if(second.error)return {error:second.error};
  if(q34SystemActorFingerprint_(second)!==fp)return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  const b=q34TariffCatalogRead_(ss,page);if(!b||JSON.stringify(a)!==JSON.stringify(b))return {error:'source_changed'};
  const last=q34SystemActor_(ss,req.token);if(last.error)return {error:last.error};
  if(q34SystemActorFingerprint_(last)!==fp)return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  return {ok:true,...b.out};
 }catch(e){return {error:'source_unavailable'};}
}

function tariffsGet_(req) {
  const ss = ss_(), user = sessionUser_(ss, req.token);
  if (!user) return { error: 'auth' };
  if (user.roleTitle !== 'ТМ') return { error: 'forbidden' };
  if (req.view != null && !['catalog', 'discovery'].includes(req.view)) return { error: 'bad_request' };
  return tariffsSnapshot_(ss, req.view, req.catalogRevision);
}
function tariffsSet_(req) {
  const ss = ss_(), user = sessionUser_(ss, req.token);
  if (!user) return { error: 'auth' };
  if (user.roleTitle !== 'ТМ') return { error: 'forbidden' };
  if (!Array.isArray(req.changes) || !req.changes.length || req.changes.length > 50) return { error: 'bad_request' };
  if (req.view != null && !['catalog', 'discovery'].includes(req.view)) return { error: 'bad_request' };
  if (req.view === 'catalog' && req.changes.some(function (c) { return !c || !(Number(c.row) >= 2); })) return { error: 'bad_request' };
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  const applied = [];
  try {
    const before = tariffsSnapshot_(ss, req.view, req.catalogRevision);
    if (before.error) return before;
    if (before.revision !== req.revision) return { error: 'conflict' };
    const seen = Object.create(null), updates = [];
    for (let i = 0; i < req.changes.length; i++) {
      const change = req.changes[i]; if (!change) return { error: 'bad_request' };
      const row = Number(change.row), current = before.rows.filter(function (r) { return r.row === row; })[0];
      const group = String(change.group || '').trim(), addon = String(change.addon || '').trim();
      if (!current || current.effective === false || seen[row] || change.name !== current.name || group.length > 200 || addon.length > 200) return { error: 'bad_request' };
      if (group && (!before.groups.includes(group) || !before.rateGroups[group])) return { error: 'unknown_group' };
      if (addon && (group !== GOLD_ || group === addon || !before.groups.includes(addon) || !before.rateGroups[addon])) return { error: 'bad_addon' };
      seen[row] = true; updates.push({ row: row, name: current.name, group: group, addon: addon });
    }
    const sh = sheetByName_(ss, RAW_.TARIFFS);
    let nextRow = sh.getLastRow() + 1;
    for (let i = 0; i < updates.length; i++) {
      try {
        const update = updates[i], row = update.row < 0 ? nextRow++ : update.row;
        if (update.row < 0) sh.getRange(row, 1, 1, 3).setValues([[safeCell_(update.name), safeCell_(update.group), safeCell_(update.addon)]]);
        else sh.getRange(row, 2, 1, 2).setValues([[safeCell_(update.group), safeCell_(update.addon)]]);
        applied.push(row);
      }
      catch (e) { break; }
    }
    if (applied.length) {
      PropertiesService.getScriptProperties().setProperty('TARIFFS_REV', String(Date.now()));
      ['sales:rates', 'sales:income', 'sales:simgrid', 'dl:bonus', 'plan'].forEach(cacheDrop_);
    }
    const current = tariffsSnapshot_(ss, req.view ? 'catalog' : undefined);
    const result = { ok: applied.length === updates.length, partial: applied.length !== updates.length, applied: applied,
      revision: current.revision, refreshData: applied.length > 0 };
    if (req.view) { result.view = 'catalog'; result.catalogRevision = current.catalogRevision; }
    return result;
  } finally { lock.releaseLock(); }
}
const GOLD_ = 'Золото / Комбо сим 3 мес (доп. к оплате за ТП Sim)';
// Бонус по одной строке чека (колонки AP…AX листа «Группа товаров»)
// Категория салона для ставок: точное название → тот же салон (sameSalon_) → тот же город (первое слово названия: КЗН, НЧ, ПРМ…) — берётся самая частая категория города
function cityTok_(name) { const t = norm_(name).split(' ')[0] || ''; return t; }
function catFor_(T, salon) {
  const k = norm_(salon); if (!k) return undefined;
  if (T.grade[k]) return T.grade[k];
  T._cc = T._cc || {};
  if (T._cc[k] !== undefined) return T._cc[k] || undefined;
  let res = '';
  const keys = Object.keys(T.grade);
  for (let i = 0; i < keys.length && !res; i++) if (sameSalon_(keys[i], salon)) res = T.grade[keys[i]];
  if (!res) {
    const ct = cityTok_(salon), cnt = {};
    keys.forEach(function (x) { if (cityTok_(x) === ct && T.grade[x]) cnt[T.grade[x]] = (cnt[T.grade[x]] || 0) + 1; });
    Object.keys(cnt).forEach(function (c) { if (!res || cnt[c] > cnt[res]) res = c; });
  }
  T._cc[k] = res; return res || undefined;
}
// December 2026 presentation, slide 7: payment multiplier applies to portable equipment
// (phone/Trade-In/buyback block), not to accessories, service or operator bonus.
// Unknown payment is not zeroed; use provisional neutral factor and surface in TM audit.
function bonusPayment_(payment){
 const p=String(payment||'').toLowerCase().trim().replace(/ё/g,'е').replace(/\s+/g,' ');
 if(p==='банковская карта'||p==='карта')return .75;
 if(p==='наличные')return 1.25;
 if(['кредит','qr','qr-код','сбп','оплата по qr'].includes(p))return 1;
 return null;
}
// Q26 candidate: accepts verified PAYMENT allocations in integer minor currency units, never item turnover.
// The raw sales export has not yet been validated as an allocation source.
function bonusPaymentKind_(payment){
  const p=String(payment||'').toLowerCase().trim().replace(/ё/g,'е').replace(/\s+/g,' ');
  if(p==='банковская карта'||p==='карта')return 'card';
  if(p==='наличные')return 'cash';
  if(p==='кредит')return 'credit';
  if(['qr','qr-код','сбп','оплата по qr'].includes(p))return 'qr';
  return null;
}
function bonusReceiptPayment_(allocations){
  if(!Array.isArray(allocations)||!allocations.length)return {status:'missing',kind:null,factor:null};
  const sums=Object.create(null);let sign=0;
  for(const a of allocations){
    if(!a||!Number.isSafeInteger(a.amountMinor))return {status:'invalid_amount',kind:null,factor:null};
    if(a.amountMinor===0)continue;
    const kind=bonusPaymentKind_(a.payment);
    if(!kind)return {status:'unknown_payment',kind:null,factor:null};
    const nextSign=Math.sign(a.amountMinor);
    if(sign&&sign!==nextSign)return {status:'mixed_sign',kind:null,factor:null};
    sign=nextSign;
    sums[kind]=(sums[kind]||0)+Math.abs(a.amountMinor);
    if(!Number.isSafeInteger(sums[kind]))return {status:'invalid_amount',kind:null,factor:null};
  }
  const ranked=Object.keys(sums).sort((a,b)=>sums[b]-sums[a]);
  if(!ranked.length)return {status:'missing',kind:null,factor:null};
  if(ranked.length>1&&sums[ranked[0]]===sums[ranked[1]])return {status:'tie',kind:null,factor:null};
  const kind=ranked[0];
  return {status:'confirmed',kind,factor:{card:.75,cash:1.25,credit:1,qr:1}[kind]};
}
// Explicit categories only; no product-name heuristics for Trade-in or buyback.
function bonusPaymentScope_(category,receipt){
  if(category==='trade_in'||category==='buyback'||category==='other')return {status:'excluded',factor:1};
  if(category!=='portable')return {status:'unknown_category',factor:null};
  if(!receipt||receipt.status!=='confirmed'||![.75,1,1.25].includes(receipt.factor))return {status:'unconfirmed_payment',factor:null};
  return {status:'confirmed',factor:receipt.factor};
}
// Q27: Kaspersky has no separate bonus. Keep source rows and standard service calculation.
// Q28 candidate: December presentation rates and owner-approved Combo mean.
// Explicit confirmed product classification is required before live use.
function bonusInsuranceRate_(category,kind){
  const rates={
    'Стандарт':{renaissance_solo:.12,renaissance_combo:.10,other:.08},
    'Дота1':{renaissance_solo:.15,renaissance_combo:.125,other:.10},
    'Дота2':{renaissance_solo:.18,renaissance_combo:.15,other:.12}
  };
  if(!Object.prototype.hasOwnProperty.call(rates,category))return null;
  const row=rates[category];
  return Object.prototype.hasOwnProperty.call(row,kind)?row[kind]:null;
}
function bonusInsuranceSourceAudit_(rates){
  const result=[];
  for(const [kind,label] of [['renaissance_solo','Страхование ММБ Ренессанс без Комбо'],['other','Страхование остальное / КСЖ /']]){
    const source=(rates||{})[lcase_(label)]||{};
    for(const category of ['Стандарт','Дота1','Дота2']){
      const expected=bonusInsuranceRate_(category,kind);
      const actual=Number.isFinite(source[category])?source[category]:null;
      result.push({kind,category,expected,actual,matches:actual===null?null:actual===expected});
    }
  }
  return result;
}
function bonusDecember_(d){return /^\d{2}\.12\.2026$/.test(String(d||''));}
function rowBonus_(r, f, T) {
  const cat = catFor_(T, r.s), rt = function (lbl) { const o = T.rates[lcase_(lbl)]; const x = o && o[cat]; return x === null || x === undefined ? 0 : x; };
  const g = r.g, season = bonusSeason_(r.d,T.season); let b = 0;
  if (season === null) throw new Error('Invalid bonus sale date');
  if (f.serv === 1) b += r.k * rt('Услуги | Настройки') * season;
  if (g === 'Страхование и защита') b += r.k * rt('Страхование остальное / КСЖ /') * season;
  if (g === 'Сим-карты' && f.excl === 0) {
    const tariff = T.tariffs[lcase_(r.n.trim())];
    if (tariff && tariff.grp) {
      b += rt(tariff.grp);
      if (tariff.grp === GOLD_ && tariff.abon && tariff.abon !== tariff.grp) b += rt(tariff.abon);
    }
  }
  if (g === 'Телефоны и планшеты' || (g === 'нет' && isPhoneRow_(r))) b += r.k * rt(bonusProductRate_(r,f,T)) * season * (bonusDecember_(r.d)?(bonusPayment_(r.p)??1):1);
  if (g === 'Аксессуары') b += r.k * rt(T.products && T.products.accessories[bonusProductKey_(r.n,false)] ? 'Носимая электроника Premium 4%' : 'Аксессуары и носимая электроника 10%') * season;
  if (g === 'Финансовые продукты') b += r.k * 0.003;
  return b;
}
// Read-only diagnostic: no employee identifiers, no mutation of bonus amounts.
function bonusAuditRow_(audit,r,f,T,bonus) {
  const cat=catFor_(T,r.s), reasons=[], rates=[], g=r.g, name=String(r.n||'');
  const add=label=>{rates.push(label);const table=T.rates[lcase_(label)];if(!table||!Number.isFinite(table[cat]))reasons.push('missing_rate');};
  if(f.serv===1)add('Услуги | Настройки');
  if(g==='Страхование и защита')add('Страхование остальное / КСЖ /');
  if(g==='Сим-карты'&&f.excl===0){const t=T.tariffs[lcase_(name.trim())];if(!t||!t.grp)reasons.push('missing_tariff');else{add(t.grp);if(t.grp===GOLD_&&t.abon&&t.abon!==t.grp)add(t.abon);}}
  if(g==='Телефоны и планшеты'||(g==='нет'&&isPhoneRow_(r))){
    const label=bonusProductRate_(r,f,T), key=bonusProductKey_(name,true);add(label);
    if(bonusDecember_(r.d)&&bonusPayment_(r.p)===null)reasons.push('unknown_payment');
    if(f.L!=='мобильный'&&f.L!=='сотовый'){
      if(T.products&&T.products.phones[key]===null)reasons.push('conflicting_product');
      else if(label==='Смартфоны категории Standart и планшеты'&&f.L==='смартфон')reasons.push('standard_unlisted');
    }
  }
  if(g==='Аксессуары')add(T.products&&T.products.accessories[bonusProductKey_(name,false)]?'Носимая электроника Premium 4%':'Аксессуары и носимая электроника 10%');
  if(rates.length&&!T.grade[norm_(r.s)])reasons.push(cat?'inferred_salon_category':'missing_salon_category');
  const unique=Array.from(new Set(reasons));
  unique.forEach(reason=>{
    const key=JSON.stringify([reason,g,name,cat||'',rates]), old=audit.items[key];
    audit.counts[reason]=(audit.counts[reason]||0)+1;
    if(!old&&Object.keys(audit.items).length>=500){audit.omittedLines++;return;}
    const item=old||(audit.items[key]={reason,group:g,product:name,category:cat||'',rates,lines:0,sales:0,appliedBonus:0});
    item.lines++;item.sales+=Number(r.k)||0;item.appliedBonus+=bonus;
  });
}
// December 2026. A confirmed salon limit outcome selects the per-SIM rate.
function bonusExtraRate_(role,exceeded){
 if(typeof exceeded!=='boolean')return null;
 if(role==='РТТ'||role==='УТТ')return exceeded?-70:-20;
 if(role==='СП'||role==='ПТТ')return exceeded?-80:-40;
 return null;
}
function bonusExtraRateAudit_(rates){
 const rows=[];
 for(const exceeded of [false,true]){
   const label=exceeded?'Экстра-Sim (при превышении лимита)':'Экстра-Sim';
   const table=rates[lcase_(label)]||{};
   for(const category of ['Стандарт','Дота1','Дота2']){
     const expected=bonusExtraRate_('ПТТ',exceeded),actual=table[category];
     rows.push({label,category,expected,actual:Number.isFinite(actual)?actual:null,
       matches:Number.isFinite(actual)?actual===expected:null});
   }
 }
 return rows;
}
function bonusAudit_(ss) {
  const data=salesRows_(ss),m=salesModel_(ss),T=ratesBook_(ss),audit={counts:{},items:Object.create(null),omittedLines:0};
  data.rows.forEach(r=>{const p=r.d.split('.');if(Number(p[1])+Number(p[2])*12!==m.month+m.year*12||T.fil[norm_(r.e)]!==1)return;const f=saleFlags_(r,data.excl);bonusAuditRow_(audit,r,f,T,rowBonus_(r,f,T));});
  return {month:m.month,year:m.year,seasonConfig:T.season||bonusSeasonConfig_(''),insuranceRates:m.year===2026&&m.month===12?bonusInsuranceSourceAudit_(T.rates):[],extraSimRates:m.year===2026&&m.month===12?bonusExtraRateAudit_(T.rates):[],catalog:T.products&&T.products.active,counts:audit.counts,omittedLines:audit.omittedLines,items:Object.values(audit.items).sort((a,b)=>Math.abs(b.sales)-Math.abs(a.sales))};
}
function bonusAuditGet_(req) {
  const ss=ss_(),user=sessionUser_(ss,req.token);
  if(!user)return {error:'auth'};
  if(user.roleTitle!=='ТМ')return {error:'forbidden'};
  return bonusAudit_(ss);
}
// «Доход сотрудника»: { byName: { norm(ФИО): { days:[{d,v}], groups:[{name,v}], gtotal } }, month }
function incomeModel_(ss) {
  return cached_('sales:income', TTL_, function () {
    const data = salesRows_(ss), m = salesModel_(ss), T = ratesBook_(ss), M = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
    const byE = {}, groups = {};
    data.rows.forEach(function (r) {
      const p = r.d.split('.'); if (Number(p[1]) + Number(p[2]) * 12 !== m.month + m.year * 12) return;
      if (T.fil[norm_(r.e)] !== 1) return;                                        // «Фильтр сотрудника» = 1
      const b = rowBonus_(r, saleFlags_(r, data.excl), T), e = byE[norm_(r.e)] = byE[norm_(r.e)] || { days: {}, grp: {} };
      const gn = /^\(не исп\)/i.test(r.g) ? 'Прочее' : (r.g || 'Прочее');
      e.days[Number(p[0])] = (e.days[Number(p[0])] || 0) + b; e.grp[gn] = (e.grp[gn] || 0) + b; groups[gn] = 1;
      (e.gd = e.gd || {})[gn] = e.gd[gn] || {}; e.gd[gn][Number(p[0])] = (e.gd[gn][Number(p[0])] || 0) + b;
    });
    const gl = Object.keys(groups).sort(function (a, b) { return a < b ? -1 : a > b ? 1 : 0; }), byName = {};
    Object.keys(byE).forEach(function (k) {
      const e = byE[k], days = [];
      for (let d = 1; d <= m.maxDay; d++) days.push({ d: pad2_(d) + '.' + pad2_(m.month) + '.' + m.year, v: e.days[d] === undefined ? null : e.days[d] });
      let tot = 0; gl.forEach(function (g) { tot += e.grp[g] || 0; });
      byName[k] = { days: days, groups: gl.map(function (g) { return { name: g, v: e.grp[g] || 0 }; }), gtotal: tot, gd: e.gd || {} };
    });
    return { byName: byName, month: m.month ? M[m.month - 1] + ' ' + m.year : '' };
  });
}

/* ---------- «Общий свод» и «Факт продаж»: те же столбцы, что на листах, но считаем на сайте ---------- */
const SUMMARY_DIRS_ = [['sim', 'Сим'], ['phones', 'Телефоны'], ['acc', 'Аксессуары'], ['serv', 'Услуги'], ['ins', 'Страховки']];
function summaryRows_(ss) {
  return cached_('sales:summary', TTL_, function () {
    const m = salesModel_(ss), pc = planCtx_(ss, m), names = Object.keys(pc.table);
    let days = 4;                                       // «Планирование на N дн.» — ячейка A3 листа «общий свод» (вводит человек)
    try { const sh = sheetByName_(ss, CONFIG.SHEET_SUMMARY); if (sh) { const x = num_(sh.getRange(3, 1).getDisplayValue()); if (x > 0) days = x; } } catch (e) {}
    const tot = function (key, s) { let t = 0; const d = (m.cards[key] || {})[s] || {}; Object.keys(d).forEach(function (k) { t += d[k]; }); return t; };
    const tmName = norm_(RAW_.TM);
    const rows = names.map(function (k) {
      const g = pc.table[k], isTM = k === tmName, o = { name: g.name, dirs: {} };
      SUMMARY_DIRS_.forEach(function (d) {
        const key = d[0], planM = g[key], perDay = g[key + 'Day'];
        let fact = 0; if (isTM) Object.keys(m.cards[key] || {}).forEach(function (s) { fact += tot(key, s); }); else fact = tot(key, g.name);
        const should = planM ? (key === 'sim' ? Math.ceil(planM * pc.cum - 1e-9) : Math.round(planM * pc.cum)) : null;
        const gap = should === null ? null : should - fact;
        o.dirs[key] = { planDay: perDay === undefined ? null : perDay + (gap !== null && gap > 0 ? gap / days : 0), fact: fact, gap: gap, fc: planM ? fact / (planM * pc.cum) : null, planMonth: planM || null };
      });
      return o;
    });
    return { rows: rows, days: days, today: pc.day };
  });
}
function summaryGrid_(ss) {
  const S = summaryRows_(ss), grid = [];
  const r0 = ['Общий свод'], r1 = ['Планирование на ', 'Общая'], r2 = [String(S.days)], r3 = [''];
  SUMMARY_DIRS_.forEach(function (d) { r2.push(d[1], '', '', ''); r3.push('План на день', 'Факт', 'Отставание', 'Прогноз'); });
  grid.push(r0, r1, r2, r3);
  S.rows.forEach(function (o) {
    const r = [o.name];
    SUMMARY_DIRS_.forEach(function (d) { const x = o.dirs[d[0]]; r.push(numTxt_(x.planDay), numTxt_(x.fact), numTxt_(x.gap), pctTxt_(x.fc)); });
    grid.push(r);
  });
  return grid;
}
function factGrid_(ss) {
  const S = summaryRows_(ss), m = salesModel_(ss), tz = ss.getSpreadsheetTimeZone() || 'Europe/Moscow', now = new Date();
  const today = Utilities.formatDate(now, tz, 'dd.MM.yyyy'), td = Number(today.slice(0, 2));
  const T = ratesBook_(ss), promo = 'Промо Sim от оператора / Акция «Бустер»', data = salesRows_(ss);
  const todayOf = function (key, salon) { const d = (m.cards[key] || {})[salon]; return d && d[td] !== undefined && today.slice(3) === pad2_(m.month) + '.' + m.year ? d[td] : null; };
  const promoToday = {};
  data.rows.forEach(function (r) { if (r.d !== today || r.g !== 'Сим-карты') return; const f = saleFlags_(r, data.excl), t = T.tariffs[lcase_(r.n.trim())]; if (f.excl === 0 && t && t.grp === promo) promoToday[r.s] = (promoToday[r.s] || 0) + r.q; });
  const grid = [[today], ['Минммальный прогноз', 'Актуально на', '', today + ' ' + Utilities.formatDate(now, tz, 'HH:mm:ss')]];
  const h2 = ['Планирование на '], h3 = [String(S.days)];
  SUMMARY_DIRS_.forEach(function (d) { h2.push(d[1], '', ''); h3.push('План', 'Факт', '%'); });
  h2.push('Пленки', 'Часы', 'ПЗУ', 'Чистки', 'Промо сим', 'Пакет услуг', 'БП'); grid.push(h2, h3);
  const sum = {};
  S.rows.forEach(function (o, i) {
    const r = [o.name], isTM = norm_(o.name) === norm_(RAW_.TM);
    SUMMARY_DIRS_.forEach(function (d) {
      const x = o.dirs[d[0]]; let f = 0;
      if (isTM) Object.keys(m.cards[d[0]] || {}).forEach(function (s) { f += todayOf(d[0], s) || 0; }); else f = todayOf(d[0], o.name) || 0;
      r.push(numTxt_(x.planDay), numTxt_(f), x.planDay ? pctTxt_(f / x.planDay) : '');
    });
    ['screen', 'watch', 'pzu', 'clean'].forEach(function (k) { let f = 0; if (isTM) Object.keys(m.cards[k] || {}).forEach(function (s) { f += todayOf(k, s) || 0; }); else f = todayOf(k, o.name) || 0; r.push(numTxt_(f)); });
    let pr = 0; if (isTM) Object.keys(promoToday).forEach(function (s) { pr += promoToday[s]; }); else pr = promoToday[o.name] || 0; r.push(numTxt_(pr));
    ['pack', 'bp'].forEach(function (k) { let f = 0; if (isTM) Object.keys(m.cards[k] || {}).forEach(function (s) { f += todayOf(k, s) || 0; }); else f = todayOf(k, o.name) || 0; r.push(numTxt_(f)); });
    grid.push(r);
  });
  return grid;
}

/* ---------- «Детализация СИМ»: салоны и продавцы × группа тарифов ---------- */
function cmpRu_(a, b) { const la = /^[A-Za-z]/.test(a), lb = /^[A-Za-z]/.test(b); if (la !== lb) return la ? 1 : -1; return a < b ? -1 : a > b ? 1 : 0; }
function simGrid_(ss) {
  return cached_('sales:simgrid', TTL_, function () {
    const data = salesRows_(ss), m = salesModel_(ss), T = ratesBook_(ss);
    const bySalon = {}, bySeller = {}, byGrpDay = {}, groups = {}, barakat = {};
    data.rows.forEach(function (r) {
      const p = r.d.split('.'); if (Number(p[1]) + Number(p[2]) * 12 !== m.month + m.year * 12) return;
      const f = saleFlags_(r, data.excl);
      if (r.g !== 'Сим-карты') return;
      const t = T.tariffs[lcase_(r.n.trim())], grp = t && t.grp ? t.grp : '#N/A';
      if (f.excl === 0) {
        groups[grp] = 1;
        (bySalon[r.s] = bySalon[r.s] || {})[grp] = ((bySalon[r.s] || {})[grp] || 0) + r.q;
        (bySeller[r.e] = bySeller[r.e] || {})[grp] = ((bySeller[r.e] || {})[grp] || 0) + r.q;
      }
      if (f.excl === 0 || f.excl === 1) { groups[grp] = 1; (byGrpDay[grp] = byGrpDay[grp] || {})[Number(p[0])] = (byGrpDay[grp][Number(p[0])] || 0) + r.q; }
      if (f.barakat) (barakat[r.s] = barakat[r.s] || {})[Number(p[0])] = ((barakat[r.s] || {})[Number(p[0])] || 0) + r.q;
    });
    const gl = Object.keys(groups).sort(cmpRu_), grid = [];
    const table = function (title, head, map, pct) {
      if (title) grid.push([title, 'Группа тарифов']);
      grid.push([head].concat(gl, ['Итого']));
      const keys = Object.keys(map).sort(), colT = {}; let all = 0;
      keys.forEach(function (k) {
        let t = 0; gl.forEach(function (g) { t += map[k][g] || 0; });
        const row = [k]; gl.forEach(function (g) { const x = map[k][g] || 0; colT[g] = (colT[g] || 0) + x; row.push(pct ? (t ? Math.round(x / t * 100) + '%' : '') : (x ? String(x) : '')); });
        row.push(pct ? '' : String(t)); all += t; grid.push(row);
      });
      const tr = ['Итого']; gl.forEach(function (g) { tr.push(pct ? (all ? Math.round((colT[g] || 0) / all * 100) + '%' : '') : String(colT[g] || 0)); }); tr.push(pct ? '' : String(all)); grid.push(tr);
    };
    table('SUM из Количество', 'Торговая точка', bySalon, false);
    for (let i = 0; i < 6; i++) grid.push([]);
    table('', 'Торговая точка', bySalon, true);
    for (let i = 0; i < 6; i++) grid.push([]);
    table('SUM из Количество', 'Продавец', bySeller, false);
    for (let i = 0; i < 3; i++) grid.push([]);
    // группа тарифов × дата (с учётом исключений, как в сводной)
    const dh = ['Группа тарифов']; for (let d = 1; d <= m.maxDay; d++) dh.push(pad2_(d) + '.' + pad2_(m.month) + '.' + m.year); dh.push('Итого');
    grid.push(['SUM из Количество', 'Дата']); grid.push(dh);
    const dt = {}; let aa = 0;
    gl.forEach(function (g) { const row = [g]; let t = 0; for (let d = 1; d <= m.maxDay; d++) { const x = (byGrpDay[g] || {})[d] || 0; dt[d] = (dt[d] || 0) + x; t += x; row.push(x ? String(x) : ''); } aa += t; row.push(String(t)); grid.push(row); });
    const tr = ['Итого']; for (let d = 1; d <= m.maxDay; d++) tr.push(String(dt[d] || 0)); tr.push(String(aa)); grid.push(tr);
    const bs = Object.keys(barakat).sort();
    if (bs.length) {
      grid.push([]); grid.push(['SUM из Количество', '«БАРАКАТ»']); grid.push(['Торговая точка'].concat(dh.slice(1)));
      bs.forEach(function (s) { const row = [s]; let t = 0; for (let d = 1; d <= m.maxDay; d++) { const x = barakat[s][d] || 0; t += x; row.push(x ? String(x) : ''); } row.push(String(t)); grid.push(row); });
    }
    return grid;
  });
}

/* ---------- факт продавцов («Детали продаж сотрудники» → чеки) ---------- */
const EMP_KEYS_ = { sim: 'sim', smart: 'phones', acc: 'acc', serv: 'serv', ins: 'ins' };
function empFacts_(ss) { const o = {}, e = salesModel_(ss).emp || {}; Object.keys(e).forEach(function (k) { o[norm_(k)] = e[k]; }); return o; }
/* ---------- «До сотрудника ДЛ»: план на месяц / на день, отставание, прогноз и место — считаем на сайте, механика листа ----------
   План сотрудника на месяц по направлению = Σ по салонам ( план салона на месяц [лист «План»] ÷ часы всех сотрудников салона × часы сотрудника в салоне ).
   Часы — «График» CB:CJ (учитывается = 1, «Итог план по часам»). ТТ — салон, где у сотрудника больше всего часов.
   План на день (отставание) = (план на месяц − факт) ÷ (плановых смен − отработанных смен); смены — «График» (AO / BZ).
   Прогноз = факт ÷ отработанные смены × плановые смены ÷ план на месяц.  Рейтинг = Σ мест по прогнозу (5 направлений, лучший = 1) − аттачмент − кредиты.  Место — по рейтингу. */
const DL_DIRS_ = [['sim', 'SIM'], ['phones', 'Телефоны'], ['acc', 'Аксессуары'], ['serv', 'Услуги'], ['ins', 'Страховки']];
function salonWord_(s) {                                // «КЗН Ершова 62 БЛН ТЦ Арт Центр» → «ершова»
  const w = norm_(s).replace(/\(.*?\)/g, ' ').split(/\s+/).filter(function (x) { return x && x !== 'кзн' && x !== 'блн' && !/^[\d\/а-я]?\d[\d\/а-я]*$/.test(x) && !/^\d/.test(x); });
  return w[0] || norm_(s);
}
function salonShort_(s) { return String(s || '').replace(/^\s*КЗН\s+/i, '').replace(/\s+БЛН.*$/i, '').replace(/\s*\(.*?\)\s*/g, ' ').trim(); }
function dlMonthPlanFor_(ss, salon) {                   // план салона на месяц; название в «График» и в «План» может отличаться оформлением
  const mp = planMonthMerged_(ss), k = norm_(salon);
  if (mp[k]) return mp[k];
  const w = salonWord_(salon), ks = Object.keys(mp);
  for (let i = 0; i < ks.length; i++) if (salonWord_(ks[i]) === w) return mp[ks[i]];
  return null;
}
function dlRankAvg_(arr, i, desc) {                     // RANK.AVG: ничьи — среднее место
  let gt = 0, eq = 0; const x = arr[i];
  for (let j = 0; j < arr.length; j++) { if (arr[j] === null) continue; if (arr[j] === x) eq++; else if (desc ? arr[j] > x : arr[j] < x) gt++; }
  return gt + (eq + 1) / 2;
}
function looseName_(s) { return norm_(s).replace(/ё/g, 'е').split(/\s+/).slice(0, 2).join(' '); }   // «Фамилия Имя» без отчества и без ё: в графике и в чеках ФИО пишут по-разному
/* Кредиты: лист «Кредиты текущий месяц» — IMPORTRANGE из книги по ссылке «Кредиты» (лист «Ссылки»). Если формула дала #REF! (нет доступа / нет вкладки месяца) —
   читаем эту книгу напрямую. Возвращает { rows: [[…A:U]], src: 'sheet' | 'book' | 'error', err }. Колонки: C — ФИО, D — сумма. */
function creditRows_(ss) {
  return cached_('cred:rows', TTL_, function () {
    const sh = sheetByName_(ss, 'Кредиты текущий месяц');
    let v = sh ? sh.getDataRange().getDisplayValues() : [];
    const bad = !v.length || (v.length < 3 && /^#/.test(String(v[0][0] || '')));
    if (!bad) return { rows: v, src: 'sheet' };
    try {
      const ls = sheetByName_(ss, 'Ссылки').getDataRange().getDisplayValues();
      const row = ls.filter(function (r) { return norm_(r[0]) === 'кредиты'; })[0];
      if (!row) return { rows: [], src: 'error', err: 'в листе «Ссылки» нет строки «Кредиты»' };
      const id = (/\/d\/([\w-]+)/.exec(String(row[1])) || [])[1];
      if (!id) return { rows: [], src: 'error', err: 'в строке «Кредиты» нет ссылки на таблицу' };
      const book = SpreadsheetApp.openById(id), want = norm_(String(row[2] || '').split('!')[0]);
      const tab = book.getSheets().filter(function (x) { return norm_(x.getName()) === want; })[0];
      if (!tab) return { rows: [], src: 'error', err: 'в таблице кредитов нет вкладки «' + String(row[2] || '').split('!')[0] + '»' };
      return { rows: tab.getDataRange().getDisplayValues(), src: 'book' };
    } catch (e) { return { rows: [], src: 'error', err: 'таблица кредитов недоступна: ' + String(e.message || e).slice(0, 120) }; }
  });
}
function dlModel_(ss) {
  return cached_('dl:model', TTL_, function () {
    const sh = sheetByName_(ss, RAW_.GRAFIK); if (!sh) return { rows: [] };
    const lr = Math.min(sh.getLastRow(), 400), g = sh.getRange(1, 1, lr, Math.min(sh.getLastColumn(), 88)).getDisplayValues();
    const cE = colIdx_('E'), cAO = colIdx_('AO'), cAS = colIdx_('AS'), cBZ = colIdx_('BZ');
    const cRole = colIdx_('CB'), cName = colIdx_('CC'), cSal = colIdx_('CD'), cPlanH = colIdx_('CE'), cUse = colIdx_('CI'), cCJ = colIdx_('CJ');
    const sh_ = {};                                                      // смены и факт часов по ФИО (строки «График» — по одной на сотрудника и салон)
    for (let r = 5; r < g.length; r++) {
      const k = norm_(g[r][cE]); if (!k) continue;
      const o = sh_[k] = sh_[k] || { plan: 0, work: 0, fact: 0 };
      o.plan += num_(g[r][cAO]) || 0; o.work += num_(g[r][cBZ]) || 0; o.fact += num_(g[r][cAS]) || 0;
    }
    const emps = {}, order = [], salonH = {};
    for (let r = 5; r < g.length; r++) {                                 // блок CB:CJ — часы по салонам
      const role = norm_(g[r][cRole]), name = String(g[r][cName] || '').trim(), salon = String(g[r][cSal] || '').trim();
      if (!name || !salon || !ROLES_SVOD_[role] || num_(g[r][cUse]) !== 1) continue;
      const h = num_(g[r][cCJ]), hp = num_(g[r][cPlanH]); if (h === null || h <= 0) continue;
      const k = norm_(name), e = emps[k] = emps[k] || (order.push(k), { name: name, role: g[r][cRole], hours: {}, planH: 0 });
      e.hours[salon] = (e.hours[salon] || 0) + h; e.planH += hp || 0;
      salonH[salon] = (salonH[salon] || 0) + h;
    }
    const num0 = function (s) { const n = num_(s); return n === null ? 0 : n; };
    const wt = {}, w = sheetByName_(ss, 'Рабочее время сотрудников');
    if (w) w.getDataRange().getDisplayValues().forEach(function (x) { const k = norm_(x[1]); if (k && wt[k] === undefined && num_(x[4]) !== null) wt[k] = num_(x[4]); });
    const cr = {};
    creditRows_(ss).rows.forEach(function (x) { const k = norm_(x[2]); if (!k) return; const o = cr[k] = cr[k] || { n: 0, sum: 0 }; o.n++; o.sum += num0(x[3]); });
    const vmr = {}, vs = sheetByName_(ss, 'ВМР'), mon = new Date().getMonth() + 1;
    if (vs) vs.getRange(4, 2, Math.max(1, Math.min(vs.getLastRow(), 400) - 3), 14).getDisplayValues().forEach(function (x) { const k = norm_(x[0]); if (k && vmr[k] === undefined) vmr[k] = (mon >= 7 && mon <= 12 ? String(x[mon - 6] || '').trim() : ''); });   // колонки месяцев ВМР — июль…декабрь; иначе пусто, а не чужая колонка
    const att = {}, as = sheetByName_(ss, 'Показатели сотрудников');
    if (as) {
      const hv = as.getRange(3, 8, 1, 80).getDisplayValues()[0]; let ac = -1; hv.forEach(function (h, i) { if (ac < 0 && norm_(h) === 'аттачмент') ac = i; });
      if (ac >= 0) as.getRange(4, 8, Math.max(1, Math.min(as.getLastRow(), 1000) - 3), ac + 1).getDisplayValues().forEach(function (x) { const k = norm_(x[0]); if (k && att[k] === undefined) att[k] = num_(x[ac]); });
    }
    const ef = empFacts_(ss), efl = {};
    Object.keys(ef).forEach(function (k) { efl[looseName_(k)] = efl[looseName_(k)] || ef[k]; });
    const rows = order.map(function (k) {
      const e = emps[k], t = sh_[k] || { plan: 0, work: 0, fact: 0 }, f = ef[k] || efl[looseName_(k)] || {};
      let tt = '', best = -1; Object.keys(e.hours).forEach(function (s) { if (e.hours[s] > best) { best = e.hours[s]; tt = s; } });
      const plan = {}, fact = {}, day = {}, rem = {}, fc = {};
      const den = t.plan - t.work;
      DL_DIRS_.forEach(function (d) {
        let p = 0, any = false;
        Object.keys(e.hours).forEach(function (s) { const sp = dlMonthPlanFor_(ss, s); if (sp && sp[d[0]] > 0 && salonH[s] > 0) { p += sp[d[0]] * e.hours[s] / salonH[s]; any = true; } });
        plan[d[0]] = any ? p : null; fact[d[0]] = num0(f[d[0]]);
        rem[d[0]] = plan[d[0]] === null ? null : plan[d[0]] - fact[d[0]];
        day[d[0]] = rem[d[0]] !== null && den > 0 ? Math.max(0, rem[d[0]]) / den : null;
        fc[d[0]] = plan[d[0]] > 0 && t.work > 0 && t.plan > 0 ? fact[d[0]] / t.work * t.plan / plan[d[0]] : null;
      });
      return { k: k, name: e.name, role: e.role, rated: !/^(ртт|утт|тм)$/.test(norm_(e.role)), tt: tt, planH: e.planH, wt: wt[k] === undefined ? null : wt[k], factH: t.fact, plan: plan, fact: fact, rem: rem, day: day, fc: fc,
        vmr: vmr[k] || '', cn: (cr[k] || {}).n || 0, cs: (cr[k] || {}).sum || 0, att: att[k] === undefined || att[k] === null ? 0 : att[k] };
    });
    DL_DIRS_.forEach(function (d) {
      const arr = rows.map(function (r) { return r.rated ? r.fc[d[0]] : null; });
      rows.forEach(function (r, i) { r['rk_' + d[0]] = arr[i] === null ? null : dlRankAvg_(arr, i, true); });
    });
    rows.forEach(function (r) {
      let s = 0, ok = true; DL_DIRS_.forEach(function (d) { if (r['rk_' + d[0]] === null) ok = false; else s += r['rk_' + d[0]]; });
      r.score = ok && r.rated ? s - r.att - r.cn : null;
    });
    const sc = rows.map(function (r) { return r.score; });
    rows.forEach(function (r, i) { r.place = r.score === null ? null : dlRankAvg_(sc, i, false); });
    rows.sort(function (a, b) { return (a.place === null ? 1e9 : a.place) - (b.place === null ? 1e9 : b.place) || (a.name < b.name ? -1 : 1); });
    return { rows: rows };
  });
}
function dlGrid_(ss) {                                  // та же раскладка, что у листа «До сотрудника ДЛ» (ФИО — колонка H)
  const m = dlModel_(ss).rows, n0 = function (x, d) { return x === null || x === undefined || !isFinite(x) ? '' : (d ? (Math.round(x * 10) / 10).toString().replace('.', ',') : String(Math.round(x))); };
  const pc = function (x) { return x === null || x === undefined || !isFinite(x) ? '' : Math.round(x * 100) + '%'; };
  const lab = DL_DIRS_.map(function (d) { return d[1]; });
  const h0 = new Array(34).fill(''), h1 = new Array(34).fill('');
  ['', 'ТТ', 'План, ч', 'Факт 1С, ч', 'Факт график, ч', 'Разница, ч', 'Место', 'ФИО', 'Остаток по SIM'].forEach(function (t, i) { h1[i] = t; });
  lab.forEach(function (t, i) { h1[9 + i] = t; h1[14 + i] = t; h1[19 + i] = t; h1[28 + i] = t; });
  h0[8] = 'План на день'; h0[14] = 'План на месяц'; h0[19] = 'Факт'; h0[24] = 'Качество'; h0[28] = 'Прогноз'; h0[33] = 'Итог';
  h1[24] = 'ВМР'; h1[25] = 'Кредитов, шт'; h1[26] = 'Кредитов, руб'; h1[27] = 'Аттачмент'; h1[33] = 'Рейтинг';
  const out = [h0, h1];
  m.forEach(function (r) {
    const row = new Array(34).fill('');
    row[1] = salonShort_(r.tt); row[2] = n0(r.planH); row[3] = r.wt === null ? '' : n0(r.wt); row[4] = n0(r.factH); row[5] = r.wt === null ? '' : n0(r.factH - r.wt); row[6] = r.place === null ? '' : n0(r.place, 1); row[7] = r.name;
    row[8] = n0(r.rem.sim);
    DL_DIRS_.forEach(function (d, i) { row[9 + i] = n0(r.day[d[0]]); row[14 + i] = n0(r.plan[d[0]]); row[19 + i] = n0(r.fact[d[0]]); row[28 + i] = pc(r.fc[d[0]]); });
    row[24] = r.vmr; row[25] = n0(r.cn); row[26] = n0(r.cs); row[27] = n0(r.att); row[33] = r.score === null ? '' : n0(r.score, 1);
    out.push(row);
  });
  return out;
}


/* ---------- автовыгрузка «Товарные группы» из DataLens → лист «Группа товаров» (колонки A:K) ----------
   Раньше отчёт скачивали руками и вставляли в лист. Теперь страницу DataLens (под вашим входом) открывает задача на компьютере,
   забирает строки отчёта (период: с начала месяца по сегодня, ТМ «Миллер») и отправляет сюда действием import_checks.
   Защита: общий секрет — свойство скрипта IMPORT_SECRET (Настройки проекта → Свойства скрипта); без него запросы отклоняются.
   Пишутся ТОЛЬКО колонки A:K (Группа, Номенклатура, Характеристика, ТМ, Торговая точка, Продавец, Номер чека, Дата время чека,
   Тип оплаты, Количество, Сумма); формулы правее (L:…) не трогаются. Пустую выгрузку и выгрузку, сильно меньшую текущей, не принимаем. */
function importChecks_(req) {
  const secret = PropertiesService.getScriptProperties().getProperty('IMPORT_SECRET');
  if (!secret || String(req.secret || '') !== secret) return { error: 'forbidden' };
  const rows = req.rows, offset = Number(req.offset) || 0, total = Number(req.total) || (Array.isArray(rows) ? rows.length : 0);
  if (!Array.isArray(rows) || !rows.length || rows.length > 2000 || offset < 0 || total < 1 || total > 60000 || offset + rows.length > total) return { error: 'bad_request', message: 'rows' };
  const lock = LockService.getScriptLock(); lock.waitLock(30000);       // выгрузка идёт порциями (по ~300 строк): offset — номер первой строки порции, total — всего строк
  try {
    const ss = ss_(), sh = ss.getSheetByName(RAW_.SHEET), tz = ss.getSpreadsheetTimeZone();
    if (!sh) return { error: 'server', message: 'no sheet' };
    const out = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!Array.isArray(r) || r.length < 11) return { error: 'bad_request', message: 'row ' + (offset + i) };
      let d = r[7];
      if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(d)) d = Utilities.parseDate(d, tz, 'yyyy-MM-dd HH:mm:ss');
      out.push([String(r[0] == null ? '' : r[0]), String(r[1] == null ? '' : r[1]), String(r[2] == null ? '' : r[2]), String(r[3] == null ? '' : r[3]),
        String(r[4] == null ? '' : r[4]), String(r[5] == null ? '' : r[5]), String(r[6] == null ? '' : r[6]), d,
        String(r[8] == null ? '' : r[8]), Number(r[9]) || 0, Number(r[10]) || 0]);
    }
    let was = 0;
    if (offset === 0) {                                                // первая порция: проверка и очистка колонок A:K
      const last = sh.getLastRow();
      if (last > 1) { const a = sh.getRange(2, 1, last - 1, 1).getValues(); for (let i = 0; i < a.length; i++) if (a[i][0] !== '') was++; }
      if (!req.force && was > 200 && total < was * 0.5) {
        receiptQualityAuditWrite_('rejected',req,offset,total,0,was);
        return { error: 'too_small', have: was, got: total };
      }
      receiptQualityAuditWrite_('start',req,offset,total,0,was);
      if (sh.getMaxRows() < total + 1) sh.insertRowsAfter(sh.getMaxRows(), total + 1 - sh.getMaxRows());
      if (last > 1) sh.getRange(2, 1, Math.max(last - 1, total), 11).clearContent();
    }
    sh.getRange(2 + offset, 1, out.length, 11).setValues(out);
    sh.getRange(2 + offset, 8, out.length, 1).setNumberFormat('dd.MM.yyyy HH:mm:ss');
    SpreadsheetApp.flush();  // фиксировать прогресс только после записи порции
    receiptQualityAuditWrite_('write',req,offset,total,out.length,was);
    if (offset + out.length >= total) {
      PropertiesService.getScriptProperties().setProperty('import_checks_last', JSON.stringify({ at: new Date().toISOString(), rows: total, from: String(req.from || ''), to: String(req.to || '') }));
      try { scheduleWarm_(); } catch (e) {}                       // обновить кэш сайта сразу после выгрузки
    }
    return { ok: true, offset: offset, rows: out.length, total: total, was: was };
  } finally { lock.releaseLock(); }
}

/* ---------- «Сотрудники ДЛ» → Бонус: часы, бонус по группам и прогноз ЗП ----------
   Часы: план — «План, ч» (блок CB:CJ листа «График»), отработано — «Факт 1С, ч» (лист «Рабочее время сотрудников»; если нет — «Факт график, ч»).
   Бонус по группам — тот же расчёт по чекам, что у сотрудника на вкладке «Доход» (incomeModel_).
   Прогноз бонуса = бонус на сегодня ÷ отработанные часы × плановые часы. Оклад = факт часов × ставка города («Надстройка», G:H).
   Защита бонуса: бонус ÷ факт часов < ставки грейда сотрудника по салону («Надстройка», K:M по грейду из O:R) → бонус доводится до ставки × часы. */
// «Надстройка»: ставка города и ставки грейдов по салону (G:M), грейд сотрудника (O:R)
// Q24: the monthly KPI report owns seller ABC grades.
function sellerGradeMap_(headers,rows){
 const employee=kpiUniqueColumn_(headers,['Сотрудник']),role=kpiUniqueColumn_(headers,['Должность']),grade=kpiUniqueColumn_(headers,['Грейд']);
 const out=Object.create(null);
 if([employee,role,grade].includes(null))return out;
 for(const row of rows){
   const key=norm_(row[employee]);
   if(!key)continue;
   const cell=String(row[grade]??'').trim().toUpperCase();
   const normalized=cell.replace(/[АВС]/g,c=>({'А':'A','В':'B','С':'C'})[c]);
   const value=norm_(row[role])!=='продавец'?null:
     (!normalized||normalized==='НЕ ОПРЕДЕЛЕН'||normalized==='НЕ ОПРЕДЕЛЁН')?'C':/^[ABC]$/.test(normalized)?normalized:null;
   out[key]=Object.prototype.hasOwnProperty.call(out,key)&&out[key]!==value?null:value;
 }
 return out;
}
function decemberSellerGrades_(ss){
 try{
   const id=kpiSpreadsheetIdRaw_(ss);
   if(!id)return {};
   return cached_('seller:grades:2026-12:'+id,TTL_,function(){
     const book=SpreadsheetApp.openById(id);
     if(!/^kpi осс декабрь (?:20)?26(?:\s*\([^)]*\))?$/i.test(book.getName().trim()))return {};
     const sheet=sheetByName_(book,'Показатели сотрудников');
     if(!sheet||sheet.getLastRow()<3)return {};
     const headers=sheet.getRange(2,1,1,sheet.getLastColumn()).getDisplayValues()[0];
     const indices=['Сотрудник','Должность','Грейд'].map(label=>kpiUniqueColumn_(headers,[label]));
     if(indices.includes(null))return {};
     const left=Math.min(...indices),width=Math.max(...indices)-left+1;
     const rows=sheet.getRange(3,left+1,sheet.getLastRow()-2,width).getDisplayValues();
     return sellerGradeMap_(headers.slice(left,left+width),rows);
   });
 }catch(e){return {};}
}
function salaryBook_(ss,december=false) {
  const salary=cached_('sal:book', TTL_, function () {
    const out = { salons: [], grade: {} }, rs = sheetByName_(ss, RAW_.RATES); if (!rs) return out;
    const v = rs.getDataRange().getDisplayValues();
    for (let r = 1; r < v.length; r++) {
      const sal = String(v[r][6] || '').trim(), city = num_(v[r][7]);
      if (sal && city !== null) out.salons.push({ name: sal, key: norm_(sal), city: city, rates: { A: num_(v[r][10]), B: num_(v[r][11]), C: num_(v[r][12]) } });
      const nm = norm_(v[r][14]), g = String(v[r][17] || '').trim().toUpperCase();
      if (nm && /^[ABC]$/.test(g) && !out.grade[nm]) out.grade[nm] = g;
    }
    return out;
  });
  return december?{...salary,grade:decemberSellerGrades_(ss)}:salary;
}
function salonRate_(book, salon) {
  const k = norm_(salon); if (!k) return null;
  for (let i = 0; i < book.salons.length; i++) if (book.salons[i].key === k) return book.salons[i];
  for (let i = 0; i < book.salons.length; i++) if (sameSalon_(book.salons[i].name, salon)) return book.salons[i];
  const ct = cityTok_(salon);                                              // салона нет в «Надстройке» — ставка такая же, как у салонов того же города
  for (let i = 0; i < book.salons.length; i++) if (cityTok_(book.salons[i].name) === ct) return book.salons[i];
  return null;
}
// Slide 10: protection is capped at 180 hours, and is a top-up, never a deduction.
function bonusProtection_(earned,hours,rate,eligible){
 if(!Number.isFinite(earned)||!Number.isFinite(hours)||hours<0||!Number.isFinite(rate)||rate<0)return null;
 if(eligible===false)return 0;
 return Math.max(0,Math.min(hours,180)*rate-earned);
}
function dlBonusCompute_(ss) {
    const rows = dlModel_(ss).rows, inc = incomeModel_(ss), gset = {}, out = [], wkOf = {}, weeks = [], book = salaryBook_(ss,inc.month==='Декабрь 2026');
    const MON = ['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];
    rows.forEach(function (r) {
      if (!r.rated) return;                                                   // РТТ / УТТ / ТМ в бонус сотрудников не входят
      const b = inc.byName[r.k]; if (!b) return;
      b.days.forEach(function (x) {                                           // недели месяца: пн–вс (первая и последняя могут быть неполными)
        if (wkOf[x.d] !== undefined) return;
        const p = x.d.split('.'), dt = new Date(Number(p[2]), Number(p[1]) - 1, Number(p[0])), dow = (dt.getDay() + 6) % 7, key = Number(p[0]) - dow;
        let w = weeks.filter(function (q) { return q.key === key; })[0];
        if (!w) { w = { key: key, from: Number(p[0]), to: Number(p[0]), mon: MON[Number(p[1]) - 1] }; weeks.push(w); }
        w.from = Math.min(w.from, Number(p[0])); w.to = Math.max(w.to, Number(p[0]));
        wkOf[x.d] = weeks.indexOf(w);
      });
      const worked = r.wt !== null && r.wt !== undefined ? r.wt : r.factH, g = {};
      b.groups.forEach(function (x) { if (x.v) { g[x.name] = x.v; gset[x.name] = (gset[x.name] || 0) + x.v; } });
      const fc = worked > 0 && r.planH > 0 ? b.gtotal / worked * r.planH : null;
      const wk = weeks.map(function () { return 0; });
      b.days.forEach(function (x) { if (x.v) wk[wkOf[x.d]] += x.v; });
      const wkg = {};
      Object.keys(b.gd || {}).forEach(function (gn) { const a = weeks.map(function () { return 0; }); b.days.forEach(function (x) { const dv = b.gd[gn][Number(x.d.slice(0, 2))]; if (dv) a[wkOf[x.d]] += dv; }); wkg[gn] = a; });
      // оклад = факт часов × ставка города; защита бонуса: бонус на час < ставки грейда (по салону) → бонус доводится до ставки × часы
      const sal = salonRate_(book, r.tt), gr = book.grade[r.k] || (inc.month==='Декабрь 2026'?null:'C'), rate = sal && gr ? sal.rates[gr] : null, city = sal ? sal.city : null;
      const wH = worked || 0, pH = r.planH || 0, perH = wH > 0 ? b.gtotal / wH : null;
      // The report is provisional: employee dismissal status and multiplier are not yet verified.
      const dec=inc.month==='Декабрь 2026';
      const protNow=dec?bonusProtection_(b.gtotal,wH,rate,true):(rate!=null&&perH!==null&&perH<rate?Math.max(0,rate*wH-b.gtotal):0);
      const protFc=dec?bonusProtection_(fc,pH,rate,true):(rate!=null&&fc!==null&&pH>0?Math.max(0,rate*pH-fc):0);
      const prot=protNow>0;
      const salary = city === null ? null : city * wH, salaryFc = city === null ? null : city * pH;
      const fcProt = fc === null || protFc === null ? null : fc + protFc;
      out.push({ name: r.name, role: r.role, tt: salonShort_(r.tt), ttFull: r.tt, planH: pH, workH: wH, factGraph: r.factH || 0, groups: g, total: b.gtotal, fc: fc, wk: wk, wkg: wkg,
        grade: gr, protectionProvisional: dec, city: city, rate: rate === undefined ? null : rate, salary: salary, salaryFc: salaryFc, perH: perH, prot: prot, protNow: protNow, protFc: protFc,
        totalProt: protNow === null ? null : b.gtotal + protNow, fcProt: fcProt, zp: fcProt === null || salaryFc === null ? null : salaryFc + fcProt, zpNow: salary === null || protNow === null ? null : salary + b.gtotal + protNow });
    });
    out.forEach(function (o) { while (o.wk.length < weeks.length) o.wk.push(0); Object.keys(o.wkg).forEach(function (gn) { while (o.wkg[gn].length < weeks.length) o.wkg[gn].push(0); }); });
    weeks.sort(function (a, b) { return a.key - b.key; });
    const groups = Object.keys(gset).sort(function (a, b) { return gset[b] - gset[a]; });
    out.sort(function (a, b) { return (b.fc === null ? -1 : b.fc) - (a.fc === null ? -1 : a.fc) || b.total - a.total; });
    return { groups: groups, rows: out, weeks: weeks.map(function (w) { return { label: (w.from === w.to ? w.from : w.from + '–' + w.to) + ' ' + w.mon }; }), month: inc.month, at: new Date().toISOString() };
}
function dlBonusFull_(ss) { return cached_('dl:bonus', TTL_, function () { return dlBonusCompute_(ss); }); }
function dlBonusGet_(req) {
  const ss = ss_(), u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  const team = u.roleTitle !== 'ТМ' && !(req.guest && grantHas_(ss, u, 'dl'));      // РТТ/УТТ видят только сотрудников своих салонов; вся сеть — у ТМ и в выданном гостевом разделе «Сотрудники ДЛ»
  if (team ? !u.manager : !repAllowed_(ss, u, 'dl')) return { error: 'forbidden' };
  const full = dlBonusFull_(ss);
  if (!team) return full;
  const shops = kpiShops_(ss, readAccess_(ss))[u.key] || [];
  const mine = full.rows.filter(function (r) { return r.ttFull && shops.some(function (sh) { return sameSalon_(r.ttFull, sh); }); });
  return { groups: full.groups, rows: mine, weeks: full.weeks, month: full.month, at: full.at, team: true };
}

/* ---------- журнал входов (виден только ТМ) ---------- */
const AUTHLOG_SHEET = 'Журнал входов';
function authLog_(user, event, dev) {
  try {
    const ss = ss_();
    let sh = ss.getSheetByName(AUTHLOG_SHEET);
    if (!sh) { sh = ss.insertSheet(AUTHLOG_SHEET); sh.appendRow(['Время', 'Сотрудник', 'Роль', 'Событие', 'Устройство']); sh.setFrozenRows(1); }
    sh.appendRow([new Date(), user.name, user.roleTitle, event, safeCell_(String(dev || '').slice(0, 60))]);
  } catch (e) {}
}

// v58h2e: current-team activity only, not a global authentication/security log.
// Legacy entries have no event-time territory or stable employment identifier.
function q34AuthLogRoster_(ctx,hours,mapping){
 if(ctx?.user?.roleTitle!=='ТМ'||ctx.user.manager!==true||ctx.user.reset!==false||!Array.isArray(ctx.access))return null;
 const scope=q34UserScope_(ctx.index,ctx.access,ctx.user,null);
 if(!scope||!Array.isArray(mapping)||!Array.isArray(mapping[0]))return null;
 const shops=scope.shops.filter(s=>typeof s.code==='string'&&s.code.trim()),codes=new Set(shops.map(s=>s.code));
 if(!shops.length||codes.size!==shops.length)return null;
 const team=q34TeamRoster_(ctx,hours);if(!team)return null;
 const eligible=new Map();
 const active=u=>u&&u.reset===false&&typeof u.name==='string'&&norm_(u.name)===u.key&&ctx.access.filter(x=>x.key===u.key).length===1;
 const add=u=>{if(active(u))eligible.set(u.key,{key:u.key,name:u.name,role:u.roleTitle});};
 add(ctx.user);
 for(const t of team){
  if(!codes.has(t.code))continue;
  const u=ctx.access.find(x=>x.key===t.key);
  if(u?.manager===false&&['СП','ПТТ'].includes(u.roleTitle)&&u.name===t.name&&u.roleTitle===t.role)add(u);
 }
 for(const u of ctx.access){
  if(!active(u)||u.manager!==true||!['РТТ','УТТ'].includes(u.roleTitle))continue;
  const own=rutAssignedSalons_(u,mapping);
  if(own.valid&&own.salons.length&&own.salons.every(s=>shops.some(q=>q.code===s.code&&q.key===norm_(s.name)&&q.brand===s.brand)))add(u);
 }
 return [...eligible.values()].sort((a,b)=>a.key.localeCompare(b.key));
}
function q34AuthLogScope_(ss,token){
 const actor=q34SystemActor_(ss,token);if(actor.error)return actor;
 if(actor.user.roleTitle!=='ТМ'||actor.user.manager!==true)return {error:'forbidden'};
 const ctx=q34FreshContext_(ss,token);if(ctx.error)return ctx;
 if(q34SystemActorFingerprint_({user:ctx.user})!==q34SystemActorFingerprint_(actor))return {error:'scope_changed'};
 const book=SpreadsheetApp.openById(ctx.bookId);
 const roster=q34AuthLogRoster_(ctx,q34TeamHoursRead_(book),rutFreshGrid_(book,'Сопоставления',true));
 if(!roster||!roster.some(r=>r.key===ctx.user.key)||kpiSpreadsheetIdRaw_(ss)!==ctx.bookId)return {error:'scope_unavailable'};
 const scope=q34UserScope_(ctx.index,ctx.access,ctx.user,null);
 return {period:ctx.period,roster,signature:JSON.stringify([q34SystemActorFingerprint_(actor),q34ScopeFingerprint_(ctx,{...scope,section:'auth_activity',until:null,revision:null}),roster])};
}
// Read-only current local-manager roster proof for TM, off by default.
// Reuses the existing authenticated territorial/assignment roster, not the login log.
function q34ManagerRosterProject_(ctx){
 if(!ctx||ctx.period!=='2026-12'||!Array.isArray(ctx.roster)||ctx.roster.length>20000)return null;
 const names=new Set();let actor=null;const people=[];
 for(const p of ctx.roster){
  if(!p||typeof p.name!=='string'||!p.name.trim()||p.name!==p.name.trim()||p.name.length>200||/[\x00-\x1f]/.test(p.name)||p.key!==norm_(p.name)||names.has(p.key)||!['ТМ','РТТ','УТТ','СП','ПТТ'].includes(p.role))return null;
  names.add(p.key);
  if(p.role==='ТМ'){if(actor!==null)return null;actor=p.name}
  else if(['РТТ','УТТ'].includes(p.role))people.push({name:p.name,role:p.role});
 }
 return actor===null?null:{ok:true,period:ctx.period,scopeOnly:true,actor,people,rosterCompletenessConfirmed:false};
}
function q34ManagerRosterRoute_(req){
 try{
  if(req?.action!=='q34_manager_roster_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
  if(Object.keys(req).some(k=>!['action','token'].includes(k)))return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>['Q34_GUEST_ENABLED','Q34_SYSTEM_ENABLED','Q34_AUTH_ACTIVITY_ENABLED','Q34_MANAGER_ROSTER_ENABLED'].every(k=>props.getProperty(k)==='1');
  if(!enabled())return {error:'feature_disabled'};
  const ss=ss_(),first=q34AuthLogScope_(ss,req.token);if(first.error)return {error:first.error};
  const a=q34ManagerRosterProject_(first);if(!a)return {error:'scope_unavailable'};
  const last=q34AuthLogScope_(ss,req.token);if(last.error)return {error:last.error};
  if(!enabled())return {error:'feature_disabled'};
  const b=q34ManagerRosterProject_(last);
  if(!b||first.signature!==last.signature||JSON.stringify(a)!==JSON.stringify(b))return {error:'scope_changed'};
  return b;
 }catch(e){return {error:'source_unavailable'};}
}
function q34AuthLogProject_(ctx,header,rows,now,page,truncated){
 if(!ctx||!Array.isArray(ctx.roster)||!Array.isArray(header)||header.map(kpiHeaderKey_).join('|')!=='время|сотрудник|роль|событие'||!Array.isArray(rows)||rows.length>4000||!Number.isFinite(now)||!Number.isSafeInteger(page)||page<1||page>80)return null;
 const month=t=>new Date(t+10800000).toISOString().slice(0,7);
 if(ctx.period!=='2026-12'||month(now)!==ctx.period)return null;
 const people=new Map(ctx.roster.map(u=>[u.name,u]));
 if(people.size!==ctx.roster.length)return null;
 const events=[];
 let issues=false;
 for(const r of rows){
  if(!Array.isArray(r)||r.length!==4)continue;
  const person=people.get(r[1]);if(!person)continue;
  // Do not expose PIN setup/failure, device identifiers or unrecognized events.
  if(r[2]!==person.role||!['вход','визит'].includes(r[3]))continue;
  const t=r[0] instanceof Date?r[0].getTime():NaN;
  if(!Number.isFinite(t)||t>now){issues=true;continue;}
  if(month(t)!==ctx.period)continue;
  events.push({at:new Date(t).toISOString(),name:person.name,role:person.role,event:r[3]==='вход'?'login':'visit'});
 }
 events.sort((a,b)=>b.at.localeCompare(a.at)||a.name.localeCompare(b.name)||a.event.localeCompare(b.event));
 return {format:'q34-auth-activity-v1',period:ctx.period,scope:'current_team_only',historicalMembershipVerified:false,incomplete:true,sourceIssues:issues,sourceWindowTruncated:!!truncated,total:events.length,page,pages:Math.max(1,Math.ceil(events.length/50)),rows:events.slice((page-1)*50,page*50)};
}
function q34AuthLogRead_(ss,ctx,now,page){
 const tabs=ss.getSheets().filter(sh=>norm_(sh.getName())===norm_(AUTHLOG_SHEET));
 if(tabs.length!==1)return null;
 const sh=tabs[0],n=sh.getLastRow();if(n<1||sh.getLastColumn()<4)return null;
 const header=sh.getRange(1,1,1,4).getDisplayValues()[0],count=Math.min(4000,n-1),rows=count?sh.getRange(n-count+1,1,count,4).getValues():[];
 const out=q34AuthLogProject_(ctx,header,rows,now,page,n-1>count);
 if(!out)return null;
 return {out,signature:JSON.stringify([sh.getSheetId(),n,header,rows])};
}
function q34AuthLogRoute_(req){
 try{
  if(req?.action!=='q34_auth_activity_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
  if(Object.keys(req).some(k=>!['action','token','page'].includes(k))||req.page!==undefined&&(!Number.isSafeInteger(req.page)||req.page<1||req.page>80))return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>['Q34_GUEST_ENABLED','Q34_SYSTEM_ENABLED','Q34_AUTH_ACTIVITY_ENABLED'].every(k=>props.getProperty(k)==='1');
  if(!enabled())return {error:'feature_disabled'};
  const ss=ss_(),now=Date.now(),first=q34AuthLogScope_(ss,req.token);if(first.error)return {error:first.error};
  const a=q34AuthLogRead_(ss,first,now,req.page??1);if(!a)return {error:'source_unavailable'};
  const second=q34AuthLogScope_(ss,req.token);if(second.error)return {error:second.error};
  if(second.signature!==first.signature)return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  const b=q34AuthLogRead_(ss,second,now,req.page??1);if(!b||JSON.stringify(a)!==JSON.stringify(b))return {error:'source_changed'};
  const last=q34AuthLogScope_(ss,req.token);if(last.error)return {error:last.error};
  if(last.signature!==first.signature)return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  return {ok:true,...b.out};
 }catch(e){return {error:'source_unavailable'};}
}

function authLogGet_(req) {
  const ss = ss_(), u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  if (u.roleTitle !== 'ТМ') return { error: 'forbidden' };
  const sh = ss.getSheetByName(AUTHLOG_SHEET), rows = [];
  if (sh && sh.getLastRow() > 1) {
    const n = Math.min(4000, sh.getLastRow() - 1), v = sh.getRange(sh.getLastRow() - n + 1, 1, n, 5).getValues();
    v.forEach(function (r) { if (r[0] instanceof Date) rows.push([Utilities.formatDate(r[0], 'Europe/Moscow', "yyyy-MM-dd'T'HH:mm:ss'+03:00'"), String(r[1]), String(r[2]), String(r[3]), String(r[4])]); });
  }
  const props = PropertiesService.getScriptProperties();
  const users = readAccess_(ss).map(function (a) { return { name: a.name, role: a.roleTitle, pin: !!props.getProperty('pin:' + a.key) }; });
  return { rows: rows, users: users, now: new Date().toISOString() };
}

/* ---------- вложения новостей (хранятся кусками base64 на листе «Вложения новостей») ---------- */
const FILES_SHEET = 'Вложения новостей', FILE_CHUNK = 40000, FILE_MAX = 3, FILE_B64_MAX = 1400000, FILE_B64_TOTAL = 2800000;
const FILE_MIME = /^(image\/(jpeg|png|webp|gif)|application\/(pdf|msword|vnd\.openxmlformats-officedocument\.[a-z.]+|vnd\.ms-(excel|powerpoint)|zip)|text\/(plain|csv))$/;
function filesSheet_(ss) {
  let sh = ss.getSheetByName(FILES_SHEET);
  if (!sh) { sh = ss.insertSheet(FILES_SHEET); sh.getRange(1, 1, 1, 4).setValues([['ID файла', 'ID новости', 'Часть', 'Данные (base64)']]); sh.setFrozenRows(1); }
  return sh;
}
function saveFiles_(ss, newsId, files) {
  if (!files || !files.length) return [];
  if (!Array.isArray(files) || files.length > FILE_MAX) return null;
  let total = 0; const meta = [], rows = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i] || {}, data = String(f.data || ''), mime = String(f.mime || '');
    if (!FILE_MIME.test(mime) || !/^[A-Za-z0-9+\/=]+$/.test(data) || data.length > FILE_B64_MAX) return null;
    total += data.length; if (total > FILE_B64_TOTAL) return null;
    const fid = Utilities.getUuid().slice(0, 10), name = String(f.name || 'файл').replace(/[\\/:*?"<>|\r\n]/g, '_').slice(0, 80);
    for (let p = 0, n = 0; p < data.length; p += FILE_CHUNK, n++) rows.push([fid, newsId, n, data.substr(p, FILE_CHUNK)]);
    meta.push({ id: fid, name: name, mime: mime, size: Math.round(data.length * 3 / 4) });
  }
  const sh = filesSheet_(ss), r0 = sh.getLastRow() + 1;
  sh.getRange(r0, 1, rows.length, 4).setNumberFormat('@').setValues(rows);
  return meta;
}
function dropFiles_(ss, newsId) {
  const sh = ss.getSheetByName(FILES_SHEET); if (!sh || sh.getLastRow() < 2) return;
  const v = sh.getRange(2, 2, sh.getLastRow() - 1, 1).getValues();
  for (let i = v.length - 1; i >= 0; i--) if (String(v[i][0]) === newsId) sh.deleteRow(i + 2);
}
function newsFileGet_(req) {
  const ss = ss_(), u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  const fid = String(req.id || ''), sh = ss.getSheetByName(FILES_SHEET);
  if (!sh || sh.getLastRow() < 2) return { error: 'not_found' };
  const v = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues(), parts = [];
  let nid = '';
  v.forEach(function (r) { if (String(r[0]) === fid) { nid = String(r[1]); parts.push([Number(r[2]), String(r[3])]); } });
  if (!parts.length) return { error: 'not_found' };
  const nv = newsSheet_(ss).getDataRange().getDisplayValues(); let ok = false, meta = null;
  for (let i = 1; i < nv.length; i++) if (String(nv[i][0]) === nid) {
    ok = norm_(nv[i][6]) === ST_PUB || u.roleTitle === 'ТМ' || norm_(nv[i][2]) === u.key;
    try { meta = JSON.parse(nv[i][8] || '[]').filter(function (m) { return m.id === fid; })[0]; } catch (e) {}
  }
  if (!ok || !meta) return { error: 'forbidden' };
  parts.sort(function (a, b) { return a[0] - b[0]; });
  return { name: meta.name, mime: meta.mime, data: parts.map(function (p) { return p[1]; }).join('') };
}


/* ---------- Attachment: проникновение допродаж в чеки со смартфоном ---------- */
const ATT_ = { PHONE_MIN: 4000, ITEM_MIN: 100, GROUPS: { 'Аксессуары': 1, 'Услуги': 1, 'Страхование и защита': 1 } };
const ATT_CATS_ = [
  { k: 'film', t: 'Плёнка / стекло' }, { k: 'case', t: 'Чехол' }, { k: 'chg', t: 'Зарядка / кабель' },
  { k: 'audio', t: 'Наушники / колонки' }, { k: 'acc', t: 'Прочие аксессуары' }, { k: 'serv', t: 'Услуги' }, { k: 'ins', t: 'Страховки' }
];
function attCat_(r) {
  if (r.g === 'Услуги') return 'serv';
  if (r.g === 'Страхование и защита') return 'ins';
  const n = lcase_(r.n);
  if (/плен|стекл/.test(n)) return 'film';
  if (/чехол|бампер|накладк/.test(n)) return 'case';
  if (/кабел|сзу|зарядн|адаптер|аккумул|powerbank|power bank/.test(n)) return 'chg';
  if (/наушник|колонк|гарнитур|airpods/.test(n)) return 'audio';
  return 'acc';
}
function attIsPhone_(r) {
  if (!isPhoneRow_(r) || r.q <= 0) return false;
  const n = lcase_(r.n);
  if (/кнопоч|планшет/.test(n)) return false;
  return (r.k / r.q) >= ATT_.PHONE_MIN;
}
// Разбор по чекам: rows уже отфильтрованы по роли
function attachModel_(rows, mgrOf) {
  const ck = {};
  rows.forEach(function (r) {
    if (!r.c) return;
    const key = r.c + '|' + r.s, o = ck[key] = ck[key] || { m: mgrOf ? mgrOf(r.s) : '', c: r.c, s: r.s, e: r.e, d: r.d, h: r.h, mi: r.mi, p: r.p, ph: null, it: [] };
    if (attIsPhone_(r)) { if (!o.ph) o.ph = { n: r.n, k: r.k, q: r.q, mx: r.k }; else { if (r.k > o.ph.mx) { o.ph.n = r.n; o.ph.mx = r.k; } o.ph.k += r.k; o.ph.q += r.q; } return; }
    if (ATT_.GROUPS[r.g] && r.q > 0 && (r.k / r.q) >= ATT_.ITEM_MIN) o.it.push({ c: attCat_(r), n: r.n, k: r.k, q: r.q });
  });
  const checks = []; Object.keys(ck).forEach(function (k) { if (ck[k].ph) checks.push(ck[k]); });
  const mk = function () { const z = { n: 0, phn: 0, pcs: 0, dsum: 0, sum: 0, none: 0, cats: {} }; ATT_CATS_.forEach(function (c) { z.cats[c.k] = { ch: 0, pcs: 0 }; }); return z; };
  const add = function (z, ch) {
    z.n++; z.phn += ch.ph.q; let pcs = 0; z.sum += ch.ph.k;
    const seen = {};
    ch.it.forEach(function (i) { pcs += i.q; z.dsum += i.k; const c = z.cats[i.c]; c.pcs += i.q; if (!seen[i.c]) { seen[i.c] = 1; c.ch++; } });
    z.pcs += pcs; if (!pcs) z.none++;
  };
  const tot = mk(), bySalon = {}, bySeller = {}, byDay = {}, byHour = {}, byPay = {}, byBand = {};
  const bandOf = function (v) { return v < 10000 ? '4–10 тыс.' : v < 20000 ? '10–20 тыс.' : v < 40000 ? '20–40 тыс.' : '40 тыс.+'; };
  const grp = function (m, k, ch) { add(m[k] = m[k] || mk(), ch); };
  checks.forEach(function (ch) {
    add(tot, ch); grp(bySalon, ch.s, ch); grp(bySeller, ch.e + '|' + ch.s, ch); grp(byDay, ch.d, ch);
    grp(byHour, String(ch.h), ch); grp(byPay, ch.p || 'нет', ch); grp(byBand, bandOf(ch.ph.k / ch.ph.q), ch);
  });
  const flat = function (m, nameKey) { return Object.keys(m).map(function (k) { const z = m[k]; z[nameKey || 'k'] = k; return z; }); };
  const list = checks.slice().sort(function (a, b) {
    const f = function (x) { const p = x.d.split('.'); return Number(p[2]) * 10000 + Number(p[1]) * 100 + Number(p[0]); };
    return f(b) - f(a) || b.h - a.h;
  }).map(function (ch) {
    return { c: ch.c, d: ch.d, h: ch.h, mi: ch.mi, s: ch.s, e: ch.e, p: ch.p, m: ch.m, ph: { n: ch.ph.n, k: ch.ph.k, q: ch.ph.q }, it: ch.it };
  });
  return { cfg: { phoneMin: ATT_.PHONE_MIN, itemMin: ATT_.ITEM_MIN, bandMethod: 'average_phone_unit_price' }, cats: ATT_CATS_, tot: tot, salon: flat(bySalon), seller: flat(bySeller), day: flat(byDay), hour: flat(byHour), pay: flat(byPay), band: flat(byBand), checks: list, checksComplete: true, checkCount: checks.length };
}
// «Задания»: проверяем весь состав чека отдельно от аналитики допродаж.
function attTaskKey_(c, s, d) { return JSON.stringify([c, s, d]); }
function attTaskPhone_(r) {
  const name = norm_(r.n), group = norm_(r.g);
  if (!name || /планшет|\bipad\b|\btab\b|\bmatepad\b|\bsurface\b|^(?:чехол|накладка|стекло|пленка|адаптер|заряд|кабель|гарнитура|держатель|роутер|модем|часы|смарт[- ]часы)(?:\s|$)/.test(name)) return false;
  if (group === 'телефоны и планшеты' || group === 'телефоны' || group === 'смартфоны' || group === 'кнопочные телефоны' || group === 'кнопочный телефон') return true;
  if (group && group !== 'нет') return false;
  return /^(?:(?:кнопочный|мобильный|сотовый)\s+телефон|смартфон|телефон)(?=\s|$|[,:()/-])|^(?:apple\s+)?iphone\b/.test(name);
}
// Для «Заданий» — строгая идентификация; совпадение одной фамилии
// допустимо только для ТМ в колонке KPI, где по формату указана фамилия.
function attTaskPerson_(access, value, surnameOnly) {
  const name = norm_(value), words = name.split(' ');
  if (!name || (!surnameOnly && words.length<2) || words.some(function (w) { return w.length<2 || /[.]/.test(w); })) return null;
  const matching = (access || []).filter(function (u) {
    const n = norm_(u.name || u.key);
    if (words.length === 1) return n.split(' ')[0] === name;
    if (words.length === 2) return n === name || n.indexOf(name+' ') === 0;
    return n === name;
  });
  return matching.length === 1 ? matching[0] : null;
}
function attTaskGrid_(sheet, maxCols) {
  if (!sheet) return [];
  const range = maxCols ? sheet.getRange(1,1,Math.max(1,sheet.getLastRow()),maxCols) : sheet.getDataRange();
  const grid = range.getDisplayValues();
  // Продолжение привязки только в реально объединённой ячейке, не по
  // предположению, что любая следующая строка относится к предыдущей.
  if (typeof range.getMergedRanges === 'function') range.getMergedRanges().forEach(function (m) {
    if (m.getNumColumns() !== 1 || m.getNumRows() < 2) return;
    const r = m.getRow()-1, c = m.getColumn()-1, value = (grid[r] || [])[c];
    if (!value) return;
    for (let i=r+1; i<r+m.getNumRows() && i<grid.length; i++) if (!grid[i][c]) grid[i][c] = value;
  });
  return grid;
}
function attTaskShopBindings_(access, main, bind, staff, catalog) {
  const supervisors = access.filter(function (u) { return /^(РТТ|УТТ)$/.test(u.roleTitle); });
  const tms = access.filter(function (u) { return u.roleTitle === 'ТМ'; });
  const entries = new Map(), validShops = new Set((catalog || []).map(norm_).filter(Boolean));
  const add = function (shop, bucket, level, user) {
    if (!shop) return;
    if (!entries.has(shop)) entries.set(shop, new Map());
    const buckets = entries.get(shop), previous = buckets.get(bucket);
    if (previous && previous.level>level) return;
    if (!previous || previous.level<level) buckets.set(bucket,{level:level, users:new Set(), unclear:false});
    const slot = buckets.get(bucket);
    if (!user) slot.unclear = true;
    else slot.users.add(user.key);
  };
  const head = (main[0] || []).map(norm_), salon = head.indexOf('салон'), manager = head.indexOf('руководитель');
  const territory = head.findIndex(function (h) { return h.indexOf('рдо')===0 || /(^|\s)тм(\s|$)/.test(h); });
  if (salon >= 0) main.slice(1).forEach(function (r) {
    const shop = norm_(r[salon]); if (!shop) return;
    validShops.add(shop);
    const mgr = manager >= 0 && norm_(r[manager]), tm = territory >= 0 && norm_(r[territory]);
    if (mgr) {
      const named = attTaskPerson_(supervisors,mgr,false);
      if (named) add(shop,norm_(named.roleTitle),3,named);
      else {
        add(shop,'ртт',3,null);
        add(shop,'утт',3,null);
      }
    }
    if (tm) add(shop,'тм',3,attTaskPerson_(tms,tm,true));
  });
  (bind || []).forEach(function (r) {
    const shops = new Set(), people = new Map();
    r.forEach(function (v) {
      const t = norm_(v); if (!t) return;
      if (validShops.has(t)) { shops.add(t); return; }
      const person = attTaskPerson_(access,v,false);
      if (person && /^(ТМ|РТТ|УТТ)$/.test(person.roleTitle)) people.set(person.key,person);
    });
    shops.forEach(function (shop) { people.forEach(function (u) { add(shop,norm_(u.roleTitle),2,u); }); });
  });
  (staff || []).slice(1).forEach(function (r) {
    const shop = norm_(r[1]), person = attTaskPerson_(access,r[0],false);
    if (shop && person && /^(ТМ|РТТ|УТТ)$/.test(person.roleTitle)) add(shop,norm_(person.roleTitle),1,person);
  });
  const allowed = new Map(), tmOf = new Map(), managerByShop = new Map();
  entries.forEach(function (buckets, shop) {
    buckets.forEach(function (x, role) {
      if (x.unclear || x.users.size !== 1) return;     // конфликт/неоднозначная запись не расширяет доступ
      const key = Array.from(x.users)[0];
      if (!allowed.has(key)) allowed.set(key,new Set());
      allowed.get(key).add(shop);
      if (role==='тм') tmOf.set(shop,key);
      else { if (!managerByShop.has(shop)) managerByShop.set(shop,[]); managerByShop.get(shop).push(key); }
    });
  });
  return { allowed:allowed, tmOf:tmOf, managerByShop:managerByShop };
}
function attTaskBindings_(ss, access, strict) {
  const none = function () { return { allowed:new Map(), tmOf:new Map() }; };
  try {
    const id = kpiSpreadsheetIdRaw_(ss);
    if (!id) return none();
    const book = SpreadsheetApp.openById(id);
    return attTaskShopBindings_(access,
      attTaskGrid_(sheetByName_(book,'Сопоставления')),
      attTaskGrid_(sheetByName_(book,CONFIG.KPI_BIND_SHEET)),
      attTaskGrid_(sheetByName_(book,CONFIG.KPI_SHEET)),
      Object.keys(readSalonSheet_(ss).salons || {}));
  } catch (e) { if (strict) throw e; return none(); }
}
function attTaskAccess_(ss, session, checkedAccess) {
  const access = checkedAccess || readAccessRaw_(ss);
  const own = attTaskPerson_(access,session.name || session.key,false);
  const role = own && own.key===session.key && own.roleTitle === session.roleTitle ? norm_(own.roleTitle) : '';
  const manages = CONFIG.MANAGER_ROLES.indexOf(role)>=0, sells = CONFIG.SELLER_ROLES.indexOf(role)>=0;
  let bindings = {allowed:new Map(),tmOf:new Map()};
  if (manages || sells) bindings = attTaskBindings_(ss,access);
  return { scope:manages?'tt':sells?'me':'none', access:access,
    shops:bindings.allowed.get(session.key) || new Set(), tmOf:bindings.tmOf };
}
function attTaskChecks_(rows, user, taskAccess) {
  if (!taskAccess || taskAccess.scope === 'none') return [];
  const checks = new Map(), idShops = new Map(), idCount = new Map(), sellers = new Map();
  const manages = taskAccess.scope === 'tt';
  rows.forEach(function (r) {
    if (!r.c || !r.s || !r.d) return;
    if (manages && !taskAccess.shops.has(norm_(r.s))) return;
    const key = attTaskKey_(r.c, norm_(r.s), r.d), shortKey = JSON.stringify([r.c, norm_(r.s)]);
    if (!checks.has(key)) {
      checks.set(key,{ id:attTaskKey_(r.c,r.s,r.d), c:r.c, s:r.s, d:r.d, soldOther:false, parts:[], shortKey:shortKey });
      idShops.set(shortKey,(idShops.get(shortKey)||0)+1);
      idCount.set(r.c,(idCount.get(r.c)||0)+1);
    }
    const check = checks.get(key);
    // Подарки с количеством, SIM, неизвестные и недорогие позиции тоже исключают чек.
    // Возврат (отрицательное количество) не считается продажей.
    if (!(r.q > 0) && !(r.q >= 0 && r.k > 0)) return;
    if (r.q > 0 && attTaskPhone_(r)) check.parts.push(r);
    else check.soldOther = true;
  });
  const result = [];
  checks.forEach(function (c) {
    if (c.soldOther || !c.parts.length) return;
    const visible = manages ? c.parts : c.parts.filter(function (r) {
      const key = norm_(r.e);
      if (!sellers.has(key)) {
        const owner = attTaskPerson_(taskAccess.access,key,false);
        sellers.set(key,owner ? owner.key : '');
      }
      return sellers.get(key) === user.key;
    });
    if (!visible.length) return;
    const first = visible[0], largest = visible.reduce(function (a,r) { return r.k > a.k ? r : a; }, first);
    result.push({ id:c.id, c:c.c, s:c.s, d:c.d, e:first.e, h:first.h, mi:first.mi, p:first.p, it:[],
      ph:{ n:largest.n, k:visible.reduce(function (n,r) { return n+r.k; },0), q:visible.reduce(function (n,r) { return n+r.q; },0) },
      legacy: idShops.get(c.shortKey) === 1, rawUnique: idCount.get(c.c) === 1 });
  });
  return result;
}
function attTaskMatch_(ss, u, id) {
  const data = salesRows_(ss);
  if (data.missing) return null;
  const taskAccess = attTaskAccess_(ss,u);
  const checks = attTaskChecks_((data.rows || []).concat(data.unnamed || []), u, taskAccess);
  const exact = checks.find(function (c) { return c.id === id; });
  const raw = exact ? [] : checks.filter(function (c) { return c.c === id && c.rawUnique; });
  const item = exact || (raw.length === 1 ? raw[0] : null);
  if (item) item.territoryOwner = taskAccess.tmOf.get(norm_(item.s)) || '';
  return item;
}
function attTaskCommentMatch_(c, id, salon) {
  return id === c.id || (c.legacy && id === c.c && norm_(salon) === norm_(c.s));
}
function attSnapshot_(kind, data, identity, compute) {
  // Older raw caches lack an identity; continue to compute rather than guess.
  if (!data || !data.generation) return compute();
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify([data.generation, identity]));
  const key = 'att:' + kind + ':4:' + digest.map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
  return cached_(key, 300, compute);
}
function attachReport_(req) {
  const ss = ss_(), auth = {}, u = sessionUser_(ss, req.token, auth);
  if (!u) return { error: 'auth' };
  const data = salesRows_(ss); if (data.missing) return { missing: true };
  let scope = 'all', mgrOf = null, shops = [], managerSig = [];
  const access = auth.access;
  if (u.roleTitle !== 'ТМ') {
    if (u.manager) {
      shops = kpiShops_(ss, access)[u.key] || []; scope = 'tt';
    } else scope = 'me';
  }
  if (scope === 'all') {                                   // ТМ: привязка салонов к руководителям (РТТ/УТТ)
    const ks = kpiShops_(ss, access), mg = access.filter(function (a) { return a.manager && a.roleTitle !== 'ТМ'; }), memo = {};
    managerSig = mg.map(function (a) { return [a.key, a.name, ks[a.key] || []]; });
    mgrOf = function (salon) {
      if (memo.hasOwnProperty(salon)) return memo[salon];
      let nm = '';
      for (let i = 0; i < mg.length && !nm; i++) if ((ks[mg[i].key] || []).some(function (sh) { return sameSalon_(salon, sh); })) nm = mg[i].name;
      return (memo[salon] = nm);
    };
  }
  const model = attSnapshot_('model', data, [u.key,u.roleTitle,scope,shops,managerSig], function () {
    const allRows = data.rows || [];
    const rows = scope === 'all' ? allRows : scope === 'me' ?
      allRows.filter(function (r) { return norm_(r.e) === u.key; }) :
      allRows.filter(function (r) { return shops.some(function (sh) { return sameSalon_(r.s, sh); }); });
    return attachModel_(rows,mgrOf);
  });
  return Object.assign({},model,{scope:scope},attTaskEnvelope_(ss,u,data,model.checks,access));
}
function attTaskReport_(req) {
  const ss = ss_(), auth = {}, u = sessionUser_(ss, req.token,auth);
  if (!u) return { error:'auth' };
  const data = salesRows_(ss);
  if (!data || data.missing) return { error:'missing' };
  return attTaskEnvelope_(ss,u,data,null,auth.access);
}
function attTaskEnvelope_(ss, u, data, legacyChecks, checkedAccess) {
  const taskAccess = attTaskAccess_(ss,u,checkedAccess);
  const signature = [u.key,u.roleTitle,taskAccess.scope,Array.from(taskAccess.shops).sort(),
    Array.from(taskAccess.tmOf.entries()).sort(),taskAccess.access.map(function (a) { return [a.key,a.name,a.roleTitle]; })];
  const taskChecks = attSnapshot_('tasks',data,signature,function () {
    return attTaskChecks_((data.rows || []).concat(data.unnamed || []),u,taskAccess);
  });
  const all = taskChecks.length ? attComAll_(ss) : {};
  const oldIds = new Map(), out = { taskScope:taskAccess.scope, taskComments:Object.create(null),
    taskBound:taskAccess.scope==='tt' ? taskAccess.shops.size>0 : taskAccess.scope==='me', canConfirm:u.roleTitle==='ТМ' };
  if (legacyChecks) {
    legacyChecks.forEach(function (c) { oldIds.set(c.c,oldIds.has(c.c) ? null : attTaskKey_(c.c,c.s,c.d)); });
    out.comments = Object.create(null);
  }
  out.taskChecks = taskChecks.map(function (c) {
    const comment = all[c.id] || (all[c.c] && attTaskCommentMatch_(c,c.c,all[c.c].s) ? all[c.c] : null);
    if (comment) {
      out.taskComments[c.id] = comment;
      if (out.comments && oldIds.get(c.c) === c.id && c.legacy) out.comments[c.c] = comment;
    }
    const item = Object.assign({},c); delete item.legacy; delete item.rawUnique; return item;
  });
  return out;
}
/* ---------- комментарии к чекам со смартфоном без допов: один раз, подтверждает ТМ, после подтверждения не меняются ---------- */
const ATT_COM_HEAD = ['Чек', 'Ключ', 'Автор', 'Роль', 'Салон', 'Комментарий', 'Отправлен', 'Статус', 'Подтвердил', 'Подтверждён', 'Причина разбора', 'Итог разбора', 'Обоснование решения'];
function attComSheet_(ss) {
  let sh = ss.getSheetByName(CONFIG.SHEET_ATT_COM);
  if (!sh) { sh = ss.insertSheet(CONFIG.SHEET_ATT_COM); sh.getRange(1, 1, 1, ATT_COM_HEAD.length).setValues([ATT_COM_HEAD]); sh.setFrozenRows(1); }
  return sh;
}
function attComAll_(ss) { return cached_('att:com3', 300, function () { return attComAllRaw_(ss); }); }
function attComAllRaw_(ss) {
  const v = attComSheet_(ss).getDataRange().getDisplayValues(), out = Object.create(null);
  for (let i = 1; i < v.length; i++) if (v[i][0]) out[String(v[i][0])] = { by: short_(v[i][2]), role: v[i][3], s: v[i][4], text: v[i][5], at: v[i][6], ok: norm_(v[i][7]) === 'подтвержден', by2: short_(v[i][8]), at2: v[i][9], reason: v[i][10] || '', decision: v[i][11] || '', evidence: v[i][12] || '' };
  return out;
}
function attComment_(req) {
  const ss = ss_(), u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  const id = String(req.check || '').trim(), text = String(req.text || '').trim();
  const reason = String(req.reason || '').trim();
  if (!id || text.length < 3 || text.length > 500 || (reason && RECEIPT_DASH_REASONS_.indexOf(reason)<0)) return { error: 'bad_value' };
  const ch = attTaskMatch_(ss, u, id);
  if (!ch) return { error: 'forbidden' };   // только доступный чек, в котором проданы только телефоны
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = attComSheet_(ss), v = sh.getDataRange().getDisplayValues();
    for (let i = 1; i < v.length; i++) if (attTaskCommentMatch_(ch, String(v[i][0]), v[i][4])) return { error: 'exists' };
    if (!reason) return { error: 'reason_required' };
    receiptDashEnsureColumns_(sh);
    const when = Utilities.formatDate(new Date(), 'Europe/Moscow', 'dd.MM.yyyy HH:mm'), rg = sh.getRange(sh.getLastRow() + 1, 1, 1, 11);
    rg.setNumberFormat('@'); rg.setValues([[ch.id, u.key, u.name, u.roleTitle, ch.s, safeCell_(text), when, 'на проверке', '', '', reason]]); cacheDrop_('att:com3');
    try { if (ch.territoryOwner) notifyMany_(ss,[{ to:ch.territoryOwner, kind:'attc', title:'💬 Комментарий к чеку без допов', text:short_(u.name)+': '+(ch.ph ? ch.ph.n : '')+'. Нужно подтвердить.', tab:'attach' }]); } catch (e) {}
    return { ok: true, comment: { by: short_(u.name), role: u.roleTitle, text: text, at: when, ok: false, by2: '', at2: '', reason: reason } };
  } finally { lock.releaseLock(); }
}
function attConfirm_(req) {
  const ss = ss_(), u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  if (u.roleTitle !== 'ТМ') return { error: 'forbidden' };
  const id = String(req.check || '').trim(), ch = attTaskMatch_(ss,u,id);
  const decision=String(req.decision || ''), evidence=String(req.evidence || '').trim();
  if ((decision && decision!=='closed' && decision!=='violation') || evidence.length>500 || (decision==='violation' && evidence.length<3)) return {error:'bad_value'};
  if (!ch) return { error: 'forbidden' };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = attComSheet_(ss), v = sh.getDataRange().getDisplayValues();
    for (let i = 1; i < v.length; i++) if (attTaskCommentMatch_(ch, String(v[i][0]), v[i][4])) {
      if (norm_(v[i][7]) === 'подтвержден') return { error: 'locked' };
      const when = Utilities.formatDate(new Date(), 'Europe/Moscow', 'dd.MM.yyyy HH:mm');
      if (decision==='violation' && !receiptDashSeller_(ss,u,ch)) return {error:'seller_ambiguous'};
      if (decision) { receiptDashEnsureColumns_(sh); const rg=sh.getRange(i+1,8,1,6); rg.setNumberFormat('@'); rg.setValues([['подтверждён',safeCell_(u.name),when,v[i][10]||'',decision,safeCell_(evidence)]]); }
      else sh.getRange(i+1,8,1,3).setValues([['подтверждён',u.name,when]]);
      cacheDrop_('att:com3');
      try { notifyMany_(ss, [{ to: String(v[i][1]), kind: 'attc', title: '✅ Комментарий подтверждён', text: 'ТМ подтвердил комментарий к чеку.', tab: 'attach' }]); } catch (e) {}
      return { ok: true, comment: { by: short_(v[i][2]), role: v[i][3], text: v[i][5], at: v[i][6], ok: true, by2: short_(u.name), at2: when, reason:v[i][10]||'', decision:decision, evidence:evidence } };
    }
    return { error: 'not_found' };
  } finally { lock.releaseLock(); }
}

/* ---------- ВМР для РТТ/УТТ (по их ТТ) и ПТТ/СП (только их проверки) ---------- */
function vmrMine_(req) {
  const ss = ss_(), u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  if (u.roleTitle === 'ТМ') return { error: 'forbidden' };                       // у ТМ — полный отчёт на вкладке «Аналитика»
  const rep = tmReportRaw_(ss, 'vmr');
  if (!rep || !rep.grid) return rep || { missing: true };
  const g = rep.grid; let hi = -1;
  for (let r = 0; r < Math.min(g.length, 15); r++) {
    const h = g[r].map(norm_);
    if (h.indexOf('тт') >= 0 && h.indexOf('оценка') >= 0) { hi = r; break; }
  }
  if (hi < 0) return { grid: [], at: rep.at, truncated: rep.truncated };
  const H = g[hi].map(norm_), iTT = H.indexOf('тт'), iFio = H.indexOf('фио сотрудника');
  let pred;
  if (u.manager) {
    const assignments = kpiShops_(ss, readAccessRaw_(ss));
    const own = (assignments[u.key] || []).map(norm_), salonKeys = Object.create(null);
    pred = function (r) {
      const shop = String(r[iTT] || '');
      if (!Object.prototype.hasOwnProperty.call(salonKeys, shop)) salonKeys[shop] = manualVmrSalonKey_(shop, assignments);
      return own.indexOf(salonKeys[shop]) >= 0;
    };
  } else {
    pred = function (r) { return iFio >= 0 && norm_(r[iFio]) === u.key; };
  }
  return vmrDelivery_({ name: rep.name, at: rep.at, truncated: rep.truncated, scope: u.manager ? 'tt' : 'me', grid: g.slice(0, hi + 1).concat(g.slice(hi + 1).filter(pred)) },req);
}

/* ---------- Ручные замеры ВМР: каталог отправки не определяет доступ к истории ---------- */
const MANUAL_VMR_HEAD = ['ID', 'Ключ', 'ФИО', 'Роль', 'ТТ', 'Дата', 'Оценка', 'Критерии', 'Комментарий', 'Отправлен', 'Картинка'];
const MANUAL_VMR_SCORED = ['1', '2', '3', '5', '5.1', '6', '6.2', '7', '11'];   // формула из таблицы «Общее» (Билайн)
function manualVmrSheet_(ss) {
  let sh = ss.getSheetByName(CONFIG.SHEET_MANUAL_VMR);
  if (!sh) { sh = ss.insertSheet(CONFIG.SHEET_MANUAL_VMR); sh.getRange(1, 1, 1, MANUAL_VMR_HEAD.length).setValues([MANUAL_VMR_HEAD]); sh.setFrozenRows(1); }
  return sh;
}
function manualVmrAllRaw_(ss) {
  const sh = ss.getSheetByName(CONFIG.SHEET_MANUAL_VMR);
  if (!sh) return [];
  const v = sh.getDataRange().getDisplayValues(), out = [];
  for (let i = 1; i < v.length; i++) {
    const id = String(v[i][0] || '').trim(); if (!id) continue;
    let c = {}; try { c = JSON.parse(String(v[i][7] || '{}') || '{}'); } catch (e) { c = {}; }
    const answers = (c && c.answers && typeof c.answers === 'object') ? c.answers : c;   // старый формат — плоский {пункт: 1/0}
    out.push({ id: id, key: String(v[i][1] || ''), name: String(v[i][2] || ''), role: String(v[i][3] || ''), tt: String(v[i][4] || ''), date: String(v[i][5] || ''), score: manualVmrStoredScore_(v[i][6]), scen: String((c && c.scen) || ''), fio: String((c && c.fio) || ''), act: String((c && c.act) || ''), targetKey: String((c && c.targetKey) || ''), answers: answers, comment: String(v[i][8] || ''), at: String(v[i][9] || ''), img: String(v[i][10] || '') });
  }
  return out;
}
function manualVmrStoredScore_(cell) {
  const raw = String(cell == null ? '' : cell).trim().replace(/\s*%$/, '').replace(',', '.');
  return raw !== '' && Number.isFinite(Number(raw)) ? Number(raw) : null;
}
function manualVmrSnapshot_(ss) { return cached_('manual:vmr:snapshot', 60, function () { return { items: manualVmrAllRaw_(ss), at: new Date().toISOString() }; }); }
function manualVmrAll_(ss, info) { const snapshot = manualVmrSnapshot_(ss); if (info) info.at = snapshot.at; return snapshot.items; }
// Для доступа неоднозначное сокращение адреса не заменяет закрепление за конкретным салоном.
function manualVmrSalonKey_(shop, assignments) {
  const name = norm_(shop);
  if (!name) return '';
  const choices = Object.create(null);
  Object.keys(assignments).forEach(function (key) {
    (assignments[key] || []).forEach(function (label) { const k = norm_(label); if (k) choices[k] = label; });
  });
  const keys = Object.keys(choices);
  if (keys.indexOf(name) >= 0) return name;
  const matches = keys.filter(function (key) { return sameSalon_(shop, choices[key]); });
  return matches.length === 1 ? matches[0] : '';
}
function manualVmrTargetSalons_(ss, assignments) {
  const choices = new Map();
  const add = function (label) { const key = norm_(label); if (key && !choices.has(key)) choices.set(key, label); };
  Object.keys(assignments).forEach(function (key) { (assignments[key] || []).forEach(add); });
  Object.keys(readSalonSheet_(ss).salons || {}).forEach(add);
  return Array.from(choices.values()).sort(function (a,b) { return a.localeCompare(b, 'ru'); });
}
function manualVmrTargetEmployees_(access) {
  const counts = new Map();
  access.forEach(function (a) { counts.set(a.key, (counts.get(a.key) || 0) + 1); });
  return access.filter(function (a) { return a.name && counts.get(a.key) === 1; })
    .map(function (a) { return a.name; }).sort(function (a,b) { return a.localeCompare(b, 'ru'); });
}
function vmrManualGet_(req) {
  const ss = ss_(), authContext = {}, u = sessionUser_(ss, req.token, authContext);
  if (!u) return { error: 'auth' };
  const tm = u.roleTitle === 'ТМ';
  const access = authContext.access || readAccessRaw_(ss);
  const assignments = u.manager && !tm ? kpiShops_(ss, access) : {};
  const shops = assignments[u.key] || [], ownShops = shops.map(norm_);
  // У старых анкет до записи targetKey только однозначное полное совпадение даёт доступ.
  const fullName = norm_(u.name);
  const historicalMatch = fullName && fullName.split(' ').length >= 2 &&
    access.filter(function (a) { return norm_(a.name) === fullName; }).length === 1;
  const items = [], keyed = Object.create(null);
  const snapshot = {};
  manualVmrAll_(ss, snapshot).forEach(function (r) {
    const mine = r.key === u.key;
    const received = r.targetKey ? r.targetKey === u.key : !!(historicalMatch && r.role === 'ТМ' && norm_(r.fio) === fullName);
    if (u.manager && !tm && !Object.prototype.hasOwnProperty.call(keyed, r.tt)) {
      keyed[r.tt] = manualVmrSalonKey_(r.tt, assignments);
    }
    const inSalon = Boolean(u.manager && !tm && ownShops.indexOf(keyed[r.tt] || '') >= 0);
    if (!tm && !mine && !received && !inSalon) return;
    const item = Object.assign({}, r, {mine: mine, received: received, inSalon: inSalon});
    delete item.targetKey;
    if (req.statsOnly === true) { delete item.img; delete item.comment; }
    items.push(item);
  });
  const result = { items: items, tm: tm, canSend: u.manager, name: u.name, key: u.key, role: u.roleTitle, shops: shops, at: snapshot.at || null, snapshotAt: snapshot.at || null };
  if (req.statsOnly !== true && manualVmrDigestManager_(u)) {
    const namedTargets = manualVmrTargetEmployees_(access);
    try { result.sendTargets = {salons: manualVmrTargetSalons_(ss, assignments), employees: namedTargets}; }
    catch (e) { result.sendTargetsError = true; }  // история доступна при сбое каталога
  }
  return result;
}
function vmrManualSave_(req) {
  const ss = ss_(), authContext = {}, u = sessionUser_(ss, req.token, authContext);
  if (!u) return { error: 'auth' };
  if (!u.manager) return { error: 'forbidden' };
  const isTm = u.roleTitle === 'ТМ';
  const requestId = req.requestId == null ? '' : req.requestId;
  if (typeof requestId !== 'string' || (requestId && !/^[a-f0-9]{32}$/.test(requestId))) return { error: 'bad_request' };
  const answers = req.answers && typeof req.answers === 'object' ? req.answers : {};
  let tt = String(req.tt || '').trim();
  const comment = String(req.comment || '').trim();
  const scen = String(req.scen || '').trim();
  const fio = String(req.fio || '').trim();
  const act = String(req.act || '').trim();
  const img = String(req.img || '');
  if (img && (img.length > 45000 || !/^data:image\/(?:jpeg|png|webp);base64,(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(img) || img.endsWith(','))) return { error: 'bad_image' };
  const date = /^\d{2}\.\d{2}\.\d{4}$/.test(String(req.date || '')) ? String(req.date) : '';
  const parts = dateParts_(date);
  const dt = parts && new Date(Date.UTC(parts.y, parts.m - 1, parts.d));
  if (!dt || dt.getUTCFullYear() !== parts.y || dt.getUTCMonth() + 1 !== parts.m || dt.getUTCDate() !== parts.d) return { error: 'bad_date' };
  if (comment.length < 3 || comment.length > 1000) return { error: 'bad_comment' };
  if (!tt || (isTm && !fio)) return { error: 'bad_target' };           // ТМ обязательно выбирает ТТ и сотрудника
  const clean = {}; let done = 0, total = 0;
  MANUAL_VMR_SCORED.concat(['4','6.3','10','12']).forEach(function (k) { const v = answers[k]; if (v === 1 || v === 0 || v === null) clean[k] = (v === 1 || v === 0) ? v : null; });
  MANUAL_VMR_SCORED.forEach(function (k) { const v = clean[k]; if (v === 1 || v === 0) { total++; if (v === 1) done++; } });
  if (!total) return { error: 'bad_value' };
  let score = done / total * 100;
  if (clean['12'] === 1) score += 7;                       // «Бонус блок» — +7 п.п. из формулы таблицы
  score = Math.round(score * 100) / 100;
  const access = authContext.access || readAccessRaw_(ss), assignments = kpiShops_(ss, access);
  const shops = assignments[u.key] || [];
  const targetMatches = fio ? access.filter(function (a) { return a.key === norm_(fio); }) : [];
  const targetKey = targetMatches.length === 1 ? targetMatches[0].key : '';
  if (!isTm) {
    // Можно проверить весь салон или конкретного сотрудника, в том числе на подмене.
    if (fio && !targetKey) return { error: 'bad_target' };
    const exactOwn = shops.find(function (sh) { return norm_(tt) === norm_(sh); });
    const exact = exactOwn || manualVmrTargetSalons_(ss, assignments).find(function (sh) { return norm_(tt) === norm_(sh); });
    const legacy = !exact && !fio ? shops.filter(function (sh) { return sameSalon_(tt, sh); }) : [];
    if (!exact && legacy.length !== 1) return { error: 'bad_target' };
    tt = exact || legacy[0];
  }
  const salonKey = manualVmrSalonKey_(tt, assignments);
  const recipientMatched = !fio || Boolean(targetKey);
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = manualVmrSheet_(ss), v = sh.getDataRange().getDisplayValues();
    if (v.length && !v[0][10]) sh.getRange(1, 11).setValue(MANUAL_VMR_HEAD[10]);
    let row = -1, oldIds = [];
    // The receipt travels with the sheet row, in the same write as the confirmed VMR.
    // Keep older IDs when a subsequent edit rewrites the row: delayed retries acknowledge
    // the original write, not overwrite the edit or generate a duplicate notification.
    if (requestId) {
      for (let i = 1; i < v.length; i++) {
        if (String(v[i][1]) !== u.key || String(v[i][5]) !== date) continue;
        if (manualVmrRequestIds_(v[i][7]).indexOf(requestId) >= 0) {
          return { ok: true, duplicate: true, recipientMatched: recipientMatched };
        }
      }
    }
    const targetName = norm_(fio), targetSalon = norm_(tt);
    for (let i = 1; i < v.length; i++) {
      if (String(v[i][1]) !== u.key || String(v[i][5]) !== date) continue;
      // Замеры автора за один день не перезаписывают другого сотрудника или салон.
      let previous;
      try { previous = JSON.parse(String(v[i][7] || '{}')); } catch (e) { continue; }
      if (!previous || norm_(previous.fio) !== targetName) continue;
      if (norm_(v[i][4]) !== targetSalon || (targetKey && previous.targetKey && previous.targetKey !== targetKey)) continue;
      oldIds = manualVmrRequestIds_(v[i][7]);
      row = i + 1;
      break;
    }
    const when = Utilities.formatDate(new Date(), 'Europe/Moscow', 'dd.MM.yyyy HH:mm');
    const meta = { scen: scen, fio: fio, act: act, answers: clean, targetKey: targetKey };
    if (requestId) oldIds.push(requestId);
    if (oldIds.length) meta.requestIds = oldIds.slice(-1000);  // protect spreadsheet's 50,000-character cell limit
    const item = { id: row > 0 && v[row - 1][0] ? String(v[row - 1][0]) : Utilities.getUuid().slice(0, 8), key: u.key, name: u.name, role: u.roleTitle, tt: tt, date: date, score: score, scen: scen, fio: fio, act: act, answers: clean, comment: comment, at: when, img: img };
    const rg = (row > 0) ? sh.getRange(row, 1, 1, MANUAL_VMR_HEAD.length) : sh.getRange(sh.getLastRow() + 1, 1, 1, MANUAL_VMR_HEAD.length);
    rg.setNumberFormat('@').setValues([[item.id, item.key, item.name, item.role, safeCell_(item.tt), item.date, String(score), JSON.stringify(meta), safeCell_(comment), when, img]]);
    SpreadsheetApp.flush();  // commit the row before notifying and releasing the script lock
    cacheDrop_('manual:vmr'); cacheDrop_('manual:vmr:snapshot');
    if (row < 0 || !previousSameManualVmr_(v[row - 1], item, meta)) {
      try { manualVmrNotifyChanged_(ss, item, targetKey, access, assignments, salonKey, row < 0); }
      catch (e) { console.error('Manual VMR notification: ' + e.message); }
    }
    return { ok: true, item: item, recipientMatched: recipientMatched };
  } finally { lock.releaseLock(); }
}

function manualVmrRequestIds_(cell) {
  try {
    const meta = JSON.parse(String(cell || '{}'));
    return meta && Array.isArray(meta.requestIds) ? meta.requestIds.filter(function (x) { return typeof x === 'string' && /^[a-f0-9]{32}$/.test(x); }) : [];
  } catch (e) { return []; }
}

function previousSameManualVmr_(row, item, meta) {
  try {
    const old = JSON.parse(String(row[7] || '{}')) || {};
    const comment = String(row[8] || '');
    return norm_(row[4]) === norm_(item.tt) && (comment === item.comment || comment === safeCell_(item.comment)) &&
      String(row[10] || '') === item.img && String(old.scen || '') === meta.scen && String(old.fio || '') === meta.fio &&
      String(old.act || '') === meta.act && String(old.targetKey || '') === meta.targetKey &&
      JSON.stringify(old.answers || {}) === JSON.stringify(meta.answers);
  } catch (e) { return false; }
}

/* =================== Уведомления и новости об обновлениях =================== */
const NOTIF_SHEET = 'Уведомления';
// Архив старых объявлений. Для текущей публикации используется ACTIVE_RELEASE_NOTICE_ и проверка обоих live-развертываний.
const RELEASES = [
  { v: '2026-12-13', title: 'Ручные замеры ВМР: чек-лист из таблицы, формула оценки, «Задания»',
    text: 'Что нового:\n• РТТ и УТТ каждый день проходят ручной замер ВМР по чек-листу из таблицы (Билайн): 9 пунктов в оценку, «Бонус блок» даёт +7% — оценка может быть выше 100%, как в отчёте.\n• Пункты «Факт продажи сим», «Кредит/рассрочка» и акция 6.1 идут в отдельную статистику: у ТМ — плитки «🎁 Комбо» и «💳 Кредит/рассрочка».\n• Фильтры ручных замеров: торговая точка, месяц, сценарий.\n• ТМ тоже проводит замеры: выбирает торговую точку и сотрудника — сотруднику приходит уведомление.\n• Hello-салоны (Мира 30а, Ершова 62, Кукмор) помечены ⭐ и показывают средний балл за неделю, как в «Отчёте ММБ».\n• Новая кнопка «Задания» в шапке (вне меню, с подсветкой): замеры на сегодня, комментарии к чекам на подтверждение, анкеты на разбор и новости на модерации — всё в одном окне.\n• Внизу формы замера — обязательный комментарий. Замер можно править в течение дня.' },
  { v: '2026-12-12', title: 'Итоги дня одной таблицей, Attachment и компактные блоки',
    text: 'Что нового:\n• «Итоги дня»: переключатель разделов (Сводка · Итог дня · План на день · Факт продаж). В «Сводке» — одна таблица план / факт / % / план на завтра по направлениям, её можно скопировать текстом или картинкой.\n• Attachment: в списке «Чеки со смартфоном» добавлен фильтр по торговой точке.\n• Аттачмент в результатах точки показывается в шт на смартфон (раньше ошибочно в %).\n• «Салоны рядом» — только трафик и конверсия, цифры в строках выровнены. «Сотрудники ДЛ» — единый список-таблица с меню в стиле сайта. Разбор ВМР: фильтры свёрнуты, разделы На разбор / Динамика / Комбо.\n• «Бонус команды»: компактные карточки по салонам и новая таблица «Динамика по группам» по неделям.\n• Прогноз: если потерь нет, «Где теряем деньги» показывает позиции с минимальным запасом.\n• Столбцы по дням: при наведении видно значение по каждому салону.\n• Новости: после входа сначала показываются непрочитанные новости, пока все не отмечены «Прочитано» — дальше не пускает. ТМ видит, кто и когда прочитал каждую новость. «Фишки» оформлены фиолетовым с обводкой, новости от ТМ — в стиле «Калькулятор» со шрифтом темы.\n• Attachment: к чекам со смартфоном без допов можно оставить комментарий (нажмите на название телефона — быстрый просмотр). Отправить можно один раз; ТМ подтверждает, после подтверждения комментарий не меняется.\n• Оформление: больше выделения главного — крупные жирные числа, акцентные кромки у плиток, подсвеченные итоговые строки, заметный выбранный фильтр и видимый фокус клавиатуры.\n• «Отчёты» и «Карточки»: при копировании картинки в буфер кладётся и текст (есть и отдельная кнопка «Копировать текстом»): точка — прогноз — продажи за последний день — динамика прогноза, с группами «🏆 Лидеры прогноза» и «⚠️ Аутсайдеры прогноза». В «Отчётах» добавлена строка «🎯 Цель дня» — закрытие плана за последний день. Скорость: страница легче почти вдвое (логотипы презентации вынесены в wp-logo.json и грузятся только при сборке), сайт открывается сразу из кэша и тихо обновляется (баннер «Вышла новая версия»), новости запрашиваются параллельно с данными; на сервере уведомления и комментарии к чекам лежат в кэше, фоновая уборка не задерживает опрос. «Сотрудники ДЛ» → «Бонус» (для ТМ): блок «Защита бонуса по салонам» — прогноз выплаты защиты на месяц, доплата на сегодня и число сотрудников на защите по каждому салону. Новости грузятся быстрее: лента и «кто прочитал» в кэше, отметка «Прочитано» мгновенная, на сервер уходит одной пачкой. «Разбор» ВМР — отдельными блоками «Динамика» и «Комбо и рассрочка»; вкладка «Прогноз» вернулась (в «Ещё»). Attachment: «Сотрудники» сортируются по шт/тел от большего к меньшему, строка красная при аттачменте ниже 1; фильтр по неделям и выбор точки в «Проникновении по группам»; вместо вкладки «Прогноз» в меню — «ВМР». Строка ТМ/«Итого» теперь всегда последняя в таблицах и карточках; в «Салонах рядом» бренды выделены цветом (МФ зелёный, МТС красный, БЛН жёлтый, Т2 чёрный). Текст «Карточек» — общий факт и факт за последний день, группы «🟢 Продажи были» и «🔴 Не было продаж» (с числом дней без продаж).\n• «Сотрудники ДЛ»: переосмыслены кнопки. Вид — «Список» / «Как в таблице»; сортировка по рейтингу, любому направлению (по прогнозу) или имени; группировка «По салонам» / «Без групп» (салоны идут в том же порядке, что и сортировка); у поиска счётчик «Найдено N из M». В виде «Как в таблице» лишние кнопки скрыты с пояснением.\n• «Карточки»: при наведении на любой столбец диаграммы показываются торговые точки и факт продаж по каждой.\n• Чеки: показываются часы и минуты пробития. В рейтинге сотрудников убраны проценты справа.\n• Гостевой доступ: разделы, выданные на время, вынесены в отдельный блок меню «Предоставили доступ», свои разделы остаются как были.' },
  { v: '2026-12-11', title: 'Бонус по салонам, «Сопоставления», доступы',
    text: 'Что нового:\n• Все таблицы приведены к единому стилю (общий класс и общий фон шапки, первого столбца, зебры и итога во всех оформлениях).\n• Исправления интерфейса на телефоне: кнопки не меньше 44px, текст не мельче 11px, шапка не перекрывается кнопками (на узких экранах скрыты название и бейдж «Демо»).\n• Новое оформление «Калькулятор» (как в «Бонус-калькуляторе»): фиолетовый акцент, лаймовые подсветки, шрифты Unbounded и Manrope, точечный фон. Включается в «Оформлении» → «Профиль интерфейса» → «Калькулятор» (светлая и тёмная тема).\n• Единая методика прогноза: темп по завершённым дням × дней в месяце (у сотрудников ДЛ — по сменам); сегодняшний неполный день не берётся.\n• Отчёты объединены: «План на день» и «Факт продаж» теперь внутри «Итогов дня»; «Диагностика» и тепловая карта — внутри «Прогноза»; у РТТ/УТТ вместо «Бонуса команды» — «Сотрудники ДЛ» (рейтинг и бонус только их сотрудников).\n• «Сопоставления»: алерт «Трафик есть — продаж нет».\n• Бонус: коэффициент сезонности по месяцу (янв–июнь 1,1; июль–дек 0,9); салону без категории ставка берётся по названию и городу (как у салонов того же города).\n• Проверка отчётов: сопоставление салонов строже (целые слова, Т2/ТД различаются), «Точка» корректно считает прогноз при графике прошлого месяца, ВМР в рейтинге ДЛ не берёт чужую колонку вне июля–декабря.\n• «Бонус»: если у сотрудника не найден грейд — ему присваивается грейд C (ставка защиты и расчёт по C).\n• «Бонус сотрудников» и «Бонус команды»: сотрудники сгруппированы по салонам, у каждого салона — подытог.\n• «Сотрудники ДЛ» (рейтинг и бонус) у РТТ/УТТ — только сотрудники их салонов, в том числе при выданном доступе; вся сеть — у ТМ.\n• «Сопоставления»: исправлена подгрузка «Сим 1с» — график «Сим 1с / Трафик / Конверсия» снова показывает данные.\n• «Сопоставления» у РТТ/УТТ: помимо своих салонов можно переключиться на смежные (тот же адрес, другой бренд) — трафик, сим 1с и конверсия.\n• «Сотрудники ДЛ» переработаны: вместо широкой таблицы — карточки сотрудников (рейтинг, часы, полосы выполнения плана по направлениям с прогнозом, качество), группировка по салонам, сортировка и поиск; таблица осталась во вкладке «Таблица». Бонус — карточки с раскрывающимся расчётом (оклад, защита, группы, недели).\n• ВМР у РТТ/УТТ — только проверки по их салонам, в том числе при выданном доступе.\n• Временный доступ: ТМ отмечает галочками разделы (Отчёты, Сотрудники ДЛ, План на день, Итоги дня, Карточки, Аналитика, ВМР); «Итоги дня», «План на день», «Карточки» и «Аналитика» открываются в виде ТМ — по всей сети; «Сотрудники ДЛ» — всегда только свои сотрудники.' },
  { v: '2026-12-10', title: 'Бонус сотрудников: оклад и защита бонуса',
    text: 'Что нового:\n• В «Бонус сотрудников» и «Бонус команды» добавлены оклад (факт часов × ставка города) и защита бонуса: если бонус на час ниже ставки грейда сотрудника по салону, бонус доводится до ставки × часы.\n• Прогноз ЗП теперь = оклад + бонус с защитой. Ставки берутся с листа «Надстройка».' },
  { v: '2026-12-09', title: 'Бонус команды для РТТ и УТТ',
    text: 'Что нового:\n• У РТТ и УТТ появилась вкладка «Бонус команды»: часы, бонус по группам, прогноз ЗП и динамика по неделям — только по сотрудникам их салонов.' },
  { v: '2026-12-08', title: 'Бонус сотрудников: читабельнее и по неделям',
    text: 'Что нового:\n• В «Сотрудники ДЛ → Бонус» убраны РТТ и УТТ.\n• Таблица разбита на блоки: часы и бонус (с ₽ за час), бонус по группам, динамика по неделям.\n• Внизу — динамика бонуса по неделям (пн–вс) с изменением к прошлой неделе.' },
  { v: '2026-12-07', title: 'Сотрудники ДЛ: бонус',
    text: 'Что нового:\n• В разделе «Сотрудники ДЛ» появилась вкладка «Бонус»: плановые и отработанные часы, бонус по группам товаров и прогноз ЗП на месяц по каждому сотруднику.' },
  { v: '2026-12-06', title: 'Временный доступ к отчётам',
    text: 'Что нового:\n• ТМ может открыть РТТ/УТТ отчёты (в т. ч. «Сотрудники ДЛ») на заданный срок или до выбранной даты включительно (кроме Бонуса ТМ, Входов, Ссылок): вкладка «Доступы».\n• По истечении срока доступ закрывается сам.' },
  { v: '2026-12-05', title: 'Бонус ТМ: новая мотивация',
    text: 'Что нового:\n• Бонус ТМ пересчитан по листу «Калькулятор»: КВП до 110%, коэффициент SIM без ×1,1, шаг 75–89% = ×0,66.\n• Эконом: вместо Sell Out — «Выполнение плана по заявкам на кредит» (10%); коэффициент кредитов без исключения по заявкам.\n• Админ: «Фотоотчёт» вместо «Конверсии SIM», «Цель от РДО» 90/80%, текучесть от 10% — 0.\n• Операторы: МТС — Скидка на связь + Карты и Voicetech «Комбо 2»; Мегафон — выручка 35%; Билайн — HB++ 25% (активные 50%, выручка 30%).\n• Годовой бонус в «Итого к выплате» не входит.' },
  { v: '2026-12-04', title: 'Презентация в стиле Apple и новые слайды',
    text: 'Что нового:\n• Презентация Weekly Pulse в стиле Apple: светлые карточки, крупная типографика, тёмные титульные слайды и плавные анимации появления с переходами Morph.\n• Инвентаризация: таблица «Да / Нет» по последним 4 периодам.\n• L4L и M2M: отдельные слайды, в рублях и в процентах, с графиком процентов.\n• Услуги: сколько дней из прошедших были с услугами и ₽ услуг в день по салонам.\n• Боковое меню на ПК закреплено на месте — перетаскивать панель и кнопки больше нельзя.\n• Блок «Салоны рядом» на сайте стал понятнее: карточки с планом, фактом, прогнозом и конверсией.' },
  { v: '2026-12-03', title: 'Weekly Pulse: все салоны в презентации',
    text: 'Что нового:\n• На слайдах про салоны теперь все салоны ТМ, без обрезки списков.\n• Если салонов много, таблицы уплотняются и делятся на две колонки, подписи на графиках уменьшаются.\n• Названия салонов сопоставляются с «Экономическими KPI» устойчивее: меньше пустых ячеек.' },
  { v: '2026-12-02', title: 'Новый экран входа',
    text: 'Что нового:\n• Экран входа полностью переработан: тёмная «аврора» с неоном, стеклянная карточка, градиентная кнопка, стикеры и подсказки.\n• Логика входа и PIN не менялась.' },
  { v: '2026-12-01', title: 'Поиск по отчётам и выбор отчётов для презентации',
    text: 'Что нового:\n• В шапке появилась лупа (или клавиша «/», Ctrl+K): быстрый поиск разделов и отчётов с учётом вашего доступа.\n• Weekly Pulse (ТМ): на странице презентации можно выбрать отчёты. По умолчанию выбраны все, новые отчёты сайта появляются в списке сами. Основные 33 слайда не меняются, выбранные дополнительные отчёты добавляются в конец.' },
  { v: '2026-11-30', title: 'Weekly Pulse: презентация в формате «Собрания с управленцами»',
    text: 'Что нового:\n• Кнопка «Скачать» собирает презентацию из 33 слайдов в дизайне сайта, с анимациями и переходами Morph.\n• Данные на момент формирования: графики, инвентаризации, L4L, M2M, трафик и конверсия из KPI ОСС.\n• Везде используется полный логотип SUPER PROдажник by Miller.' },
  { v: '2026-11-29', title: 'Weekly Pulse: презентация недели для ТМ',
    text: 'Что нового:\n• Вкладка «Weekly Pulse» (только ТМ): одной кнопкой собирается презентация .pptx — итоги месяца, неделя к неделе, светофор салонов, лидеры и аутсайдеры, потери и что делать, Attachment, ВМР, фокус на следующую неделю.\n• Можно выбрать слайды и светлую или тёмную тему.' },
  { v: '2026-11-28', title: 'Attachment: допы на один телефон и разбивка по привязке',
    text: 'Что нового:\n• Главный показатель Attachment — все допы (аксессуары, услуги, страховки от 100 ₽) из чеков со смартфоном ÷ все проданные телефоны (от 4 000 ₽): шт и ₽ на один телефон.\n• Новый блок «По привязке»: у ТМ — руководители → салоны → сотрудники, у РТТ/УТТ — их салоны → сотрудники, у остальных — только свои чеки.\n• Убрана карточка «Когда провал: время».' },
  { v: '2026-11-27', title: 'Новое меню на телефоне',
    text: 'Что нового:\n• Внизу — 4 главных раздела с иконками и кнопка «Ещё».\n• «Ещё» открывает шторку со всеми разделами по группам: Итоги и темп, Диагностика, Команда и бонус, Качество, Контроль. Закрывается свайпом вниз, нажатием на фон или Esc.\n• Меню подстраивается под профиль: iOS 27 — плавающая стеклянная панель, iOS 16 — классическая панель вкладок, Pixel — навигация Material 3 с индикатором-пилюлей.' },
  { v: '2026-11-26', title: 'ВМР — отдельная страница, фильтры в Attachment',
    text: 'Что нового:\n• ВМР у всех теперь на отдельной странице. У ТМ полный отчёт ВМР вынесен из «Аналитики» в свою вкладку «ВМР».\n• В «Attachment» — выбор периода выпадающим списком и выбор торговой точки.' },
  { v: '2026-11-25', title: 'Новая вкладка Attachment: допродажи в чеках со смартфоном',
    text: 'Что нового:\n• Вкладка «Attachment» для всех ролей: считаем каждый чек со смартфоном (от 4 000 ₽, без кнопочных) и смотрим, что в него добавили — плёнка/стекло, чехол, зарядка/кабель, наушники, услуги, страховки (позиции от 100 ₽, в штуках).\n• Проникновение по группам, доля чеков без допродаж, где проваливаемся: по салонам, сотрудникам, дням, часам, цене телефона и типу оплаты.\n• Список чеков с разбором: что продали и чего не хватило.' },
  { v: '2026-11-24', title: 'Диагностика, группы отчётов и новая индикация',
    text: 'Что нового:\n• Новая вкладка «Диагностика»: вердикт по плану, светофор салонов, где теряем деньги, достижимость плана, что делать, дни недели, трафик и конверсия.\n• Меню разбито на группы: Итоги и темп · Диагностика · Команда и бонус · Качество · Контроль.\n• «По дням» и «План на день» стали наглядными: тепловая подложка, дисциплина по дням, шкалы нужного темпа.\n• Копирование отчёта в картинку: теперь только сама карточка со скруглением, без рамки 16:9.' },
  { v: '2026-11-23', title: 'Профиль Pixel и новые анимации iOS 16',
    text: 'Что нового:\n• В «Оформлении» — профиль «Pixel» в стиле Google Material You: тональные поверхности, скруглённые карточки, пилюля-индикатор вкладок, переключатели Material 3, круговая волна (ripple) на кнопках и фирменные плавные анимации.\n• Профиль «iOS 16» получил новые анимации: скользящий переключатель вкладок, листы снизу на телефоне, всплывающие панели, уведомления-баннеры, каскадное появление карточек.' },
  { v: '2026-11-22', title: 'Салоны рядом: смежные салоны, трафик и профиль iOS 16',
    text: 'Что нового:\n• «Салоны рядом»: смежные салоны (тот же адрес, другие бренды МТС / МФ / Т2) с трафиком, конверсией и прогнозами по телефонам, аксессуарам, страховкам и комбо — из KPI ОСС.\n• Прогноз трафика на конец месяца.\n• В «Оформлении» — профиль интерфейса «iOS 16»: классический плоский вид, системные цвета, переключатели и простая анимация. Включается одной кнопкой.' },
  { v: '2026-11-21', title: 'Рейтинг по направлениям и титулы лидеров',
    text: 'Что нового:\n• Рейтинг команды: общий и отдельно по сим, телефонам, аксессуарам, услугам и страховкам.\n• Топ-5 — единая рамка «лидеры продаж».\n• Первое место по направлению — титул везде, где видно имя: «ценитель своего времени», «железный человек», «любитель побрякушек», «на страже защиты», «алло, я на связи».' },
  { v: '2026-11-20', title: 'Разбор ВМР: порог 80% и полная анкета',
    text: 'Что нового:\n• «На разбор» теперь — результат ниже 80%.\n• По клику на проверку открывается полная анкета: каждый критерий, итоговая оценка и комментарий проверяющего.\n• Для ТМ и РТТ/УТТ в быстром просмотре — отметки «🎁 Комбо» и «💳 Рассрочка» и динамика их предложения по периодам и ТТ.' },
  { v: '2026-11-19', title: 'Обновление: цвета, фон, входы, вложения и разбор ВМР',
    text: 'Что нового:\n• Оформление — кнопка-палитра в шапке: свои цвета, статусы, тема и фон (цвет или своя картинка).\n• Вкладка «Входы» для ТМ — история авторизации по каждому сотруднику.\n• Новости — можно прикладывать файлы и вставлять картинки из буфера.\n• «Проверки на разбор» (ВМР) — фильтр по месяцам и неделям и динамика: у ТМ — по всем, у РТТ/УТТ — по их ТТ, у ПТТ/СП — по их проверкам.\n• В аналитике темпа добавлен «Весь товарооборот».\n• Исправлен «График на 3 дня».\n• Уведомления (колокольчик): об обновлениях и о новых проверках ВМР.' }
];
function h_(t) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, String(t))).slice(0, 10); }
// Для сводки храним ID, салон, итоговую оценку и день отправки, не копируем анкету.
const MANUAL_VMR_DIGEST_SHEET = 'ВМР: очередь сводок';
const MANUAL_VMR_DIGEST_TZ = 'Europe/Moscow';
const MANUAL_VMR_DIGEST_DAYS = 7;
const MANUAL_VMR_ALERT_THRESHOLD = 80;

function manualVmrDigestManager_(a) {
  return a.manager && (a.roleTitle === 'РТТ' || a.roleTitle === 'УТТ');
}
function manualVmrDigestNoteId_(type, key, ref) {
  return 'mvn-' + h_(JSON.stringify([type, key, ref])).replace(/[^a-z0-9]/gi, function (c) { return '-' + c.charCodeAt(0); });
}
function manualVmrDigestDay_(t) { return Utilities.formatDate(t, MANUAL_VMR_DIGEST_TZ, 'yyyy-MM-dd'); }
function manualVmrDigestSheet_(ss) {
  let sh = ss.getSheetByName(MANUAL_VMR_DIGEST_SHEET);
  if (!sh) {
    sh = ss.insertSheet(MANUAL_VMR_DIGEST_SHEET);
    sh.getRange(1, 1, 1, 4).setValues([['Дата отправки (МСК)', 'Замер', 'ТТ', 'Оценка']]); sh.setFrozenRows(1);
    try { sh.hideSheet(); } catch (e) {}
  }
  return sh;
}
function manualVmrNotifyChanged_(ss, item, targetKey, access, assignments, salonKey, isNew) {
  // Вызывается после успешной записи под тем же lock: повторы запроса не плодят события.
  try {
    const sh = manualVmrDigestSheet_(ss);
    sh.getRange(sh.getLastRow() + 1, 1, 1, 4).setNumberFormat('@')
      .setValues([[manualVmrDigestDay_(new Date()), item.id, safeCell_(item.tt), String(item.score)]]);
  } catch (e) { console.error('Manual VMR digest queue: ' + e.message); }

  const notes = [], sent = new Set(), keys = new Map();
  access.forEach(function (a) { keys.set(a.key, (keys.get(a.key) || 0) + 1); });
  const send = function (to, title) {
    if (!to || to === item.key || sent.has(to) || keys.get(to) !== 1) return;
    sent.add(to);
    notes.push({ id: manualVmrDigestNoteId_('immediate', to, item.id), to: to, kind: 'vmr', tab: 'vmr_manual:' + item.id,
      title: title, text: 'Откройте анкету в «Заданиях».' });
  };
  send(targetKey, isNew ? '📋 На вас отправлен ручной замер ВМР' : '📋 Ручной замер ВМР на вас');
  if (Number.isFinite(item.score) && item.score < MANUAL_VMR_ALERT_THRESHOLD && salonKey) access.forEach(function (a) {
    if (manualVmrDigestManager_(a) && (assignments[a.key] || []).map(norm_).indexOf(salonKey) >= 0)
      send(a.key, '⚠️ Ручной замер ВМР: требуется разбор');
  });
  notifyManualVmrOnce_(ss, notes);
}
// Детерминированные ID исключают повторы при пересохранении анкеты и повторе/прерывании запуска сводки.
// Блокировка вызывающего обязательна: она общая с сохранением анкеты и обработкой сводки.
function notifyManualVmrOnce_(ss, notes) {
  if (!notes.length) return;
  const sh = ss.getSheetByName(NOTIF_SHEET), existing = new Set();
  if (sh && sh.getLastRow() > 1) {
    const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1);
    for (let i = 0; i < notes.length; i += 50) {
      const pattern = '^(?:' + notes.slice(i, i + 50).map(function (n) { return n.id; }).join('|') + ')$';
      ids.createTextFinder(pattern).useRegularExpression(true).matchCase(true).findAll().forEach(function (r) {
        existing.add(String(r.getValue()));
      });
    }
  }
  const fresh = notes.filter(function (n) {
    if (existing.has(n.id)) return false;
    existing.add(n.id); return true;
  });
  for (let i = 0; i < fresh.length; i += 60) notifyMany_(ss, fresh.slice(i, i + 60));
}
function manualVmrDigestMessage_(n) { return 'Замеров за день: ' + n + '. Откройте ручные замеры в «Заданиях».'; }
function manualVmrDigestNotes_(day, updates, byId, access, assignments) {
  const ordinary = new Map(), all = new Set(), seen = new Set();
  // Последнее состояние каждого замера в сводке, без повтора при правках.
  for (let i = updates.length - 1; i >= 0; i--) {
    const e = updates[i], id = String(e[1]), item = byId.get(id);
    if (!item || seen.has(id)) continue;
    seen.add(id); all.add(id);
    if (norm_(e[2]) !== norm_(item.tt) && norm_(e[2]) !== norm_(safeCell_(item.tt))) continue;  // замер сменил салон после обновления
    const score = manualVmrStoredScore_(e[3]);
    if (!Number.isFinite(score) || score < MANUAL_VMR_ALERT_THRESHOLD) continue;
    const salon = manualVmrSalonKey_(item.tt, assignments);
    if (!salon) continue;
    if (!ordinary.has(salon)) ordinary.set(salon, []);
    ordinary.get(salon).push(item);
  }
  const notes = [], keys = new Map();
  access.forEach(function (a) { keys.set(a.key, (keys.get(a.key) || 0) + 1); });
  access.forEach(function (a) {
    if (keys.get(a.key) !== 1) return;  // неоднозначная учётная запись не получает сведения
    let count = 0;
    if (a.manager && a.roleTitle === 'ТМ') count = all.size;
    else if (manualVmrDigestManager_(a)) Array.from(new Set((assignments[a.key] || []).map(norm_))).forEach(function (shop) {
      (ordinary.get(shop) || []).forEach(function (item) { if (item.targetKey !== a.key) count++; });
    });
    if (!count) return;
    notes.push({ id: manualVmrDigestNoteId_('digest', a.key, day), to: a.key, kind: 'vmr', tab: 'vmr_manual_digest:' + day,
      title: '📋 Сводка ручных замеров ВМР · ' + day.split('-').reverse().join('.'), text: manualVmrDigestMessage_(count) });
  });
  return notes;
}
// Устанавливается владельцем после выкладки. Не читает/не отправляет старые замеры до этой версии.
function installManualVmrDigestTrigger() {
  const name = 'runManualVmrDigest_';
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === name) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger(name).timeBased().atHour(9).everyDays(1).inTimezone(MANUAL_VMR_DIGEST_TZ).create();
}
function manualVmrDigestCurrent_(ss) {
  const sh = ss.getSheetByName(CONFIG.SHEET_MANUAL_VMR), byId = new Map();
  if (!sh || sh.getLastRow() <= 1) return byId;
  // Не читаем вложения или комментарии для подготовки уведомлений.
  sh.getRange(2, 1, sh.getLastRow() - 1, 8).getDisplayValues().forEach(function (r) {
    if (!r[0]) return;
    let meta; try { meta = JSON.parse(r[7] || '{}'); } catch (e) { meta = {}; }
    byId.set(String(r[0]), { tt: String(r[4]), targetKey: String((meta && meta.targetKey) || '') });
  });
  return byId;
}
function runManualVmrDigest_(event) {
  if(PropertiesService.getScriptProperties().getProperty('Q34_GUEST_ENABLED')==='1')return;
  // Кнопка «Выполнить» не должна сама рассылать уведомления: только установленный триггер.
  if (!event || !event.triggerUid) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  try {
    const ss = ss_(), sh = ss.getSheetByName(MANUAL_VMR_DIGEST_SHEET);
    if (!sh || sh.getLastRow() <= 1) return;
    const now = new Date(), today = manualVmrDigestDay_(now);
    const floor = manualVmrDigestDay_(new Date(+now - MANUAL_VMR_DIGEST_DAYS * 864e5));
    const props = PropertiesService.getScriptProperties(), done = props.getProperty('vmr:manual:digest:day') || '';
    const queue = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getDisplayValues(), groups = new Map();
    queue.forEach(function (e) {
      const day = e[0];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day >= today || day < floor || day <= done) return;
      if (!groups.has(day)) groups.set(day, []);
      groups.get(day).push(e);
    });
    if (groups.size) {
      const access = readAccessRaw_(ss), assignments = kpiShops_(ss, access);
      const byId = manualVmrDigestCurrent_(ss);
      Array.from(groups.keys()).sort().forEach(function (day) {
        notifyManualVmrOnce_(ss, manualVmrDigestNotes_(day, groups.get(day), byId, access, assignments));
        props.setProperty('vmr:manual:digest:day', day);
      });
    }
    // Записи добавляются хронологически; удаляем старый хвост одним вызовом.
    let old = 0; while (old < queue.length && queue[old][0] < floor) old++;
    if (old) sh.deleteRows(2, old);
  } finally { lock.releaseLock(); }
}
function notifSheet_(ss) {
  let sh = ss.getSheetByName(NOTIF_SHEET);
  if (!sh) { sh = ss.insertSheet(NOTIF_SHEET); sh.getRange(1, 1, 1, 7).setValues([['ID', 'Время', 'Кому', 'Тип', 'Заголовок', 'Текст', 'Вкладка']]); sh.setFrozenRows(1); }
  return sh;
}
function notifyMany_(ss, list) {            // list: [{to, kind, title, text, tab}] — to: ключ сотрудника или '*'
  if (!list.length) return;
  const sh = notifSheet_(ss), now = new Date().toISOString();
  const rows = list.map(function (n) { return [n.id || Utilities.getUuid().slice(0, 8), now, n.to, n.kind || '', safeCell_(n.title || ''), safeCell_(n.text || ''), n.tab || '']; });
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, 7).setNumberFormat('@').setValues(rows);
  if (list.some(function (n) { return !!n.id; })) SpreadsheetApp.flush();  // commit the dedupe record before sending a push
  cacheDrop_('notif:rows');
  try { pushSend_(list); } catch (e) {}
}
/* ---------- настоящие push-уведомления через OneSignal (REST). Нужны свойства скрипта ONESIGNAL_APP_ID и ONESIGNAL_API_KEY ---------- */
function pushSend_(list) {
  const props = PropertiesService.getScriptProperties(), cfg = (typeof PUSH_CFG_ !== 'undefined' && PUSH_CFG_) || {};
  const app = props.getProperty('ONESIGNAL_APP_ID') || cfg.appId || '', key = props.getProperty('ONESIGNAL_API_KEY') || cfg.apiKey || '';
  if (!app || !key || !list.length) return;
  const reqs = list.slice(0, 60).map(function (n) {
    const body = { app_id: app, target_channel: 'push', headings: { en: n.title, ru: n.title }, contents: { en: n.text, ru: n.text } };
    if (PUSH_URL_()) body.url = PUSH_URL_();
    if (n.to === '*') body.included_segments = ['Total Subscriptions']; else body.include_aliases = { external_id: [n.to] };
    return { url: 'https://api.onesignal.com/notifications', method: 'post', contentType: 'application/json', headers: { Authorization: 'Key ' + key }, payload: JSON.stringify(body), muteHttpExceptions: true };
  });
  UrlFetchApp.fetchAll(reqs);
}
function PUSH_URL_() { const cfg = (typeof PUSH_CFG_ !== 'undefined' && PUSH_CFG_) || {}; return PropertiesService.getScriptProperties().getProperty('SITE_URL') || cfg.siteUrl || ''; }
function notifList_(req) {
  const ss = ss_(), u = sessionUser_(ss, req.token);
  const strictVmr=PropertiesService.getScriptProperties().getProperty('Q34_GUEST_ENABLED')==='1';
  if (!u) return { error: 'auth' };
  /* последние 400 уведомлений лежат в кэше на минуту (сбрасывается при новом уведомлении) — опрос раз в 3 мин у всех больше не читает лист; фоновая «уборка» вынесена в action 'maint', чтобы не задерживать ответ */
  const v = cached_('notif:rows', 60, function () {
    const sh = ss.getSheetByName(NOTIF_SHEET); if (!sh || sh.getLastRow() < 2) return [];
    const n = Math.min(400, sh.getLastRow() - 1);
    return sh.getRange(sh.getLastRow() - n + 1, 1, n, 7).getValues().map(function (r) { return r.map(function (x) { return x instanceof Date ? x.toISOString() : String(x); }); });
  }), items = [], lim = new Date(Date.now() - 30 * 864e5).toISOString();
  for (let i = v.length - 1; i >= 0 && items.length < 40; i--) {
    const r = v[i], to = String(r[2]);
    if(strictVmr&&String(r[3])==='vmr')continue;
    if ((to === '*' || to === u.key) && String(r[1]) >= lim) {
      const kind = String(r[3]), tab = String(r[6]), match = kind === 'vmr' && tab.match(/^vmr_manual:([0-9a-z-]{1,120})$/i);
      const digest = kind === 'vmr' && tab.match(/^vmr_manual_digest:(\d{4}-\d{2}-\d{2})$/);
      const n = { id: String(r[0]), t: String(r[1]), kind: kind, title: String(r[4]), text: String(r[5]), tab: match || digest ? 'vmr' : tab };
      if (digest) n.manualDigestDay = digest[1];
      if (match) n.manualId = match[1];  // старая версия сайта открывает вкладку ВМР
      items.push(n);
    }
  }
  try {
    const release = releaseNoticeBell_(ss,lim);
    if (release && !items.some(function (item) {return item.id === release.id;})) {
      if (items.length >= 40) items.pop();
      items.push(release);
      items.sort(function (a,b) {return b.t.localeCompare(a.t);});
    }
  } catch (e) { /* Основной колокольчик работает и без отдельно закреплённого релиза. */ }
  return { items: items, now: new Date().toISOString(), me: u.key };
}
function maintReq_(req) {
  const ss = ss_(), u = sessionUser_(ss, req.token);
  if (!u) return { error: 'auth' };
  try { maintain_(ss); } catch (e) {}
  return { ok: true };
}
// Фоновое обслуживание (не чаще раза в 5 минут): ВМР → уведомления сотруднику и РТТ/УТТ. Релизы обрабатывает отдельный триггер.
function maintain_(ss) {
  const cc = CacheService.getScriptCache();
  if (cc.get('maint')) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) return;
  try {
    if (cc.get('maint')) return;
    cc.put('maint', '1', 300);
    try { vmrWatch_(ss); } catch (e) {}
  } finally { lock.releaseLock(); }
}
const VMR_SNAP = 'Снимок ВМР';
function vmrWatch_(ss) {
  if(PropertiesService.getScriptProperties().getProperty('Q34_GUEST_ENABLED')==='1')return;
  const rep = tmReportRaw_(ss, 'vmr'); if (!rep || !rep.grid) return;
  const g = rep.grid; let hi = -1;
  for (let r = 0; r < Math.min(g.length, 15); r++) { const h = g[r].map(norm_); if (h.indexOf('тт') >= 0 && h.indexOf('оценка') >= 0) { hi = r; break; } }
  if (hi < 0) return;
  const H = g[hi].map(norm_), iTT = H.indexOf('тт'), iFio = H.indexOf('фио сотрудника'), iS = H.indexOf('оценка'), iD = H.indexOf('дата проверки'), iSc = H.indexOf('сценарий');
  if (iTT < 0 || iS < 0) return;
  const cur = {}, order = [];
  g.slice(hi + 1).forEach(function (r) {
    if (!String(r[iTT]).trim() || !String(r[iS]).trim()) return;
    const k = h_([r[iTT], iFio >= 0 ? r[iFio] : '', iD >= 0 ? r[iD] : '', iSc >= 0 ? r[iSc] : ''].join('|'));
    if (!cur[k]) order.push(k);
    cur[k] = { h: h_(r.join('|')), r: r };
  });
  let sh = ss.getSheetByName(VMR_SNAP), first = false;
  if (!sh) { sh = ss.insertSheet(VMR_SNAP); first = true; try { sh.hideSheet(); } catch (e) {} }
  const old = {};
  if (!first && sh.getLastRow() > 0) sh.getRange(1, 1, sh.getLastRow(), 2).getValues().forEach(function (v) { old[String(v[0])] = String(v[1]); });
  else first = true;
  const changed = order.filter(function (k) { return old[k] !== cur[k].h; });
  const save = function () {
    sh.clearContents();
    if (order.length) sh.getRange(1, 1, order.length, 2).setNumberFormat('@').setValues(order.map(function (k) { return [k, cur[k].h]; }));
  };
  if (first || !changed.length || changed.length > 300) { if (first || changed.length) save(); return; }   // первый запуск и массовая перезаливка — без уведомлений
  const access = readAccess_(ss), shops = kpiShops_(ss, access);
  const mgrs = access.filter(function (a) { return a.manager && a.roleTitle !== 'ТМ'; }), emps = {};
  access.forEach(function (a) { if (!a.manager) emps[a.key] = a; });
  const box = {};                                                    // ключ получателя → { me: [], tt: [] }
  const add = function (key, kind, it) { (box[key] = box[key] || { me: [], tt: [] })[kind].push(it); };
  changed.forEach(function (k) {
    const r = cur[k].r, it = { tt: String(r[iTT]), fio: iFio >= 0 ? String(r[iFio]) : '', d: iD >= 0 ? String(r[iD]) : '', sc: iSc >= 0 ? String(r[iSc]) : '', s: parseFloat(String(r[iS]).replace('%', '').replace(',', '.')) || 0, isNew: !old[k] };
    const ek = norm_(it.fio); if (emps[ek]) add(ek, 'me', it);
    mgrs.forEach(function (m) { if ((shops[m.key] || []).some(function (sh2) { return sameSalon_(it.tt, sh2); })) add(m.key, 'tt', it); });
  });
  const shortTT = function (t) { return String(t).replace(/^КЗН\s+/, '').replace(/\s+(БЛН|МТС|МФ)\b.*$/, '').trim() || t; };
  const out = [], em = function (x) { return x >= 100 ? '🏆' : x >= 80 ? '✅' : '⚠️'; };
  Object.keys(box).forEach(function (key) {
    const b = box[key];
    if (b.me.length > 5) out.push({ to: key, kind: 'vmr', tab: 'vmr', title: '📋 Новые анкеты ВМР', text: 'На тебя пришло анкет: ' + b.me.length + ' — загляни в приложение 👀' });
    else b.me.forEach(function (x) { out.push({ to: key, kind: 'vmr', tab: 'vmr', title: '📋 Пришла анкета ВМР', text: 'На тебя пришла анкета с результатом ' + em(x.s) + ' ' + Math.round(x.s) + '%' }); });
    if (b.tt.length > 5) out.push({ to: key, kind: 'vmr', tab: 'vmr', title: '👥 Анкеты по твоим сотрудникам', text: 'На твоих сотрудников пришло анкет: ' + b.tt.length + ' — загляни в приложение 👀' });
    else b.tt.forEach(function (x) { out.push({ to: key, kind: 'vmr', tab: 'vmr', title: '👥 Анкета на твоего сотрудника', text: 'На твоего сотрудника ' + (x.fio.split(' ').slice(0, 2).join(' ') || '—') + ' (' + shortTT(x.tt) + ') пришла анкета с результатом ' + em(x.s) + ' ' + Math.round(x.s) + '%' }); });
  });
  notifyMany_(ss, out);
  save();
}

/* ---------- рейтинг по направлениям и «лидеры» (первое место по группе) ---------- */
function ratingsFor_(sellers, meKey, scr, avatarKeys) {
  const out = {};
  const rankRow = function (person, place, score) {
    const key = norm_(person.name), row = { place:place, name:short_(person.name), score:Math.round(score), me:key===meKey };
    if (avatarKeys && avatarKeys[key]) row.avatarKey = avatarKeys[key];
    return row;
  };
  METRICS.forEach(function (m) {
    const l = sellers.map(function (s) { return { s: s, m: s.metrics.filter(function (x) { return x.key === m.key; })[0] }; })
      .filter(function (o) { return o.m && o.m.fact > 0; })                  // места — по обороту (₽; Сим — шт), а не по закрытию плана
      .sort(function (a, b) { return b.m.fact - a.m.fact || b.m.pct - a.m.pct; });
    out[m.key] = l.map(function (o, i) { return rankRow(o.s, i + 1, o.m.fact); });
  });
  if (scr) {                                                              // «Защита экрана»: плана нет — места по числу проданных плёнок и стёкол
    out.screen = sellers.map(function (s) { return { s: s, q: scr(s.name) }; }).filter(function (o) { return o.q > 0; })
      .sort(function (a, b) { return b.q - a.q; })
      .map(function (o, i) { return rankRow(o.s, i + 1, o.q); });
  }
  return out;
}
function screenQty_(ss) {                                                 // функция «ФИО → число проданных плёнок и стёкол за месяц»
  const e = (salesModel_(ss).ecards || {}).screen || {}, a = {}, l = {};
  Object.keys(e).forEach(function (k) {
    let t = 0; Object.keys(e[k]).forEach(function (s) { Object.keys(e[k][s]).forEach(function (d) { t += e[k][s][d]; }); });
    a[norm_(k)] = (a[norm_(k)] || 0) + t; l[looseName_(k)] = (l[looseName_(k)] || 0) + t;
  });
  return function (name) { const n = norm_(name); return a[n] !== undefined ? a[n] : (l[looseName_(name)] || 0); };
}
function leaders_(ss, access) {
  const allowed = {}; access.forEach(function (a) { if (!a.manager) allowed[a.key] = true; });
  const sellers = readPlan_(ss).filter(function (s) { return allowed[norm_(s.name)]; }), r = ratingsFor_(sellers, '', screenQty_(ss)), out = {};
  Object.keys(r).forEach(function (k) { if (r[k].length && r[k][0].score > 0) out[k] = r[k][0].name; });
  // «Звезда команды» — первое место в общем рейтинге (наибольший общий оборот в рублях)
  let best = null, bt = 0;
  sellers.forEach(function (s) { const t = turnover_(s); if (t > bt) { bt = t; best = s; } });
  if (best) out.all = short_(best.name);
  return out;
}
// общий оборот продавца в рублях: телефоны + аксессуары + услуги + страховки (Сим считается штуками и в рубли не складывается)
function turnover_(s) { return s.metrics.filter(function (m) { return m.key !== 'sim'; }).reduce(function (a, m) { return a + (m.fact || 0); }, 0); }
// звания считаем отдельно от личных кэшей: короткий кэш (2 мин), чтобы звание сразу переходило новому лидеру
function leadersLive_(ss, access) { return cached_('leaders', 120, function () { return leaders_(ss, access); }); }


/* ---------- Разбор ВМР: задания по выявленным критериям ---------- */
const VMR_COACH_SHEET_ = 'Действия по ВМР';
const VMR_COACH_LIMIT_ = 100;
const VMR_COACH_OFFICIAL_KEYS_ = ['1','2','3','5','5.1','6','6.2','6.3','7','11','12'];

function vmrCoachContext_(req) {
  const ss = ss_(), user = sessionUser_(ss, req.token);
  if (!user) return null;
  const access = readAccessRaw_(ss);
  if (access.filter(function (a) { return a.key === user.key; }).length !== 1) return null;
  const assignments = kpiShops_(ss, access);
  return {ss: ss, user: user, access: access, assignments: assignments, shops: (assignments[user.key] || []).map(norm_)};
}
function vmrCoachCheckDate_(value) {
  const d = dateParts_(value);
  if (!d || d.y < 1900 || d.y > 2200) return '';
  const stamp = new Date(Date.UTC(d.y, d.m - 1, d.d));
  return stamp.getUTCFullYear() === d.y && stamp.getUTCMonth() + 1 === d.m && stamp.getUTCDate() === d.d ? stamp.toISOString().slice(0, 10) : '';
}
function vmrCoachRef_(ref) {
  if (!ref || typeof ref !== 'object') return '';
  if (ref.source === 'manual') {
    const id = typeof ref.id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(ref.id) ? ref.id : '';
    return id ? JSON.stringify(['manual', id]) : '';
  }
  if (ref.source !== 'official' || typeof ref.score !== 'number' || !Number.isFinite(ref.score)) return '';
  const date = vmrCoachCheckDate_(ref.date), tt = norm_(ref.tt), fio = norm_(ref.fio), sc = norm_(ref.scen);
  if (!date || !tt || !fio || tt.length > 200 || fio.length > 160 || sc.length > 100) return '';
  return JSON.stringify(['official', date, tt, fio, sc, ref.score]);
}
function vmrCoachCanManage_(ctx, shop) {
  return ctx.user.roleTitle === 'ТМ' || (ctx.user.manager && Boolean(shop) && ctx.shops.indexOf(manualVmrSalonKey_(shop, ctx.assignments)) >= 0);
}
function vmrCoachTarget_(ctx, key, legacy) {
  if (!key || (legacy && key.split(' ').length < 2)) return null;
  const matches = ctx.access.filter(function (a) { return a.key === key; });
  return matches.length === 1 ? matches[0] : null;
}
function vmrCoachManualTimestamp_(value) {
  const match = /^(\d{2}\.\d{2}\.\d{4}) (\d{2}):(\d{2})$/.exec(value || '');
  const date = match && vmrCoachCheckDate_(match[1]);
  return date && +match[2] <= 23 && +match[3] <= 59 ? Date.parse(date + 'T' + match[2] + ':' + match[3] + ':00+03:00') : NaN;
}
function vmrCoachManualRows_(ctx) {
  return manualVmrAll_(ctx.ss).map(function (row) {
    // Без однозначного получателя это замер салона, а не проверка сотрудника.
    const target = vmrCoachTarget_(ctx, row.targetKey || (row.role === 'ТМ' ? norm_(row.fio) : ''), !row.targetKey);
    return {ref: vmrCoachRef_({source:'manual',id:row.id}), source:'manual', tt:row.tt, date:vmrCoachCheckDate_(row.date),
      key:target ? target.key : '', fio:target ? target.name : '', score:row.score, answers:row.answers || {}, criteria:MANUAL_VMR_SCORED, at:vmrCoachManualTimestamp_(row.at)};
  }).filter(function (row) { return row.ref && row.tt && row.date && row.key && Number.isFinite(row.score); });
}
function vmrCoachOfficialRows_(ctx) {
  const rep = vmrReport_(ctx.ss), grid = rep && rep.grid, header = vmrHeaderInfo_(grid);
  if (!header || header.columns.fio < 0 || header.columns.date < 0) return [];
  const c = header.columns, crit = Object.create(null), hs = grid[header.row];
  hs.forEach(function (value, i) {
    const m = /^(\d+(?:\.\d+)?)\.?\s/.exec(String(value).trim());
    if (m && crit[m[1]] == null) crit[m[1]] = i;
  });
  const sceneCol = hs.map(norm_).indexOf('сценарий'), out = [];
  grid.slice(header.row + 1).forEach(function (r) {
    const tt = String(r[c.tt] || '').trim(), date = vmrCoachCheckDate_(r[c.date]), fio = String(r[c.fio] || '').trim();
    const target = vmrCoachTarget_(ctx, norm_(fio), true);
    const raw = String(r[c.score] == null ? '' : r[c.score]).replace('%', '').replace(/\s/g, '').replace(',', '.');
    const score = raw && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) ? Number(raw) : NaN;
    if (!tt || !target || !date || !Number.isFinite(score)) return;
    const answers = Object.create(null);
    VMR_COACH_OFFICIAL_KEYS_.forEach(function (k) {
      const v = String(r[crit[k]] == null ? '' : r[crit[k]]).trim();
      if (v === '0' || v === '1') answers[k] = Number(v);
    });
    const ref = vmrCoachRef_({source:'official', tt:tt, date:r[c.date], fio:fio, scen:r[sceneCol], score:score});
    if (ref) out.push({ref:ref, source:'official', tt:tt, date:date, key:target.key, fio:target.name, score:score, answers:answers, criteria:VMR_COACH_OFFICIAL_KEYS_.filter(function (k) { return k !== '6.3' && k !== '12'; })});
  });
  return out;
}
function vmrCoachEntries_(ss) {
  const sh = ss.getSheetByName(VMR_COACH_SHEET_);
  if (!sh || sh.getLastRow() <= 1) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 1).getDisplayValues().map(function (r) {
    try { return JSON.parse(r[0]); } catch (e) { return null; }
  }).filter(function (x) { return x && x.id && x.target && x.ref; });
}
function vmrCoachCompare_(ctx, item, rows) {
  const salon = manualVmrSalonKey_(item.tt, ctx.assignments), when = item.since > item.baseDate ? item.since : item.baseDate;
  const created = Date.parse(item.created);
  const sorted = rows.filter(function (r) {
    if (r.key !== item.target || r.ref === item.ref) return false;
    const later = r.date > when || (r.source === 'manual' && r.date === item.since && r.date >= item.baseDate && r.at > created);
    return later && (norm_(r.tt) === norm_(item.tt) || (salon && manualVmrSalonKey_(r.tt, ctx.assignments) === salon));
  }).sort(function (a, b) {
    return a.date.localeCompare(b.date) || Number(b.source === item.source) - Number(a.source === item.source) ||
      (Number.isFinite(a.at) && Number.isFinite(b.at) ? a.at - b.at : 0);
  });
  if (!sorted.length) return null;
  const next = sorted[0];
  const comparable = sorted.filter(function (r) { return r.date === next.date; });
  const sameSource = comparable.filter(function (r) { return r.source === next.source; });
  if (sameSource.length > 1 && (!Number.isFinite(next.at) || sameSource.some(function (r, i) {
    return i > 0 && (!Number.isFinite(r.at) || r.at === next.at);
  }))) return {ambiguous:true, date:next.date};
  const answer = next.answers[item.criterion];
  return {date:next.date, source:next.source, score:next.score, criterionAnswer:answer === 0 || answer === 1 ? answer : null};
}
function vmrCoachPublic_(ctx, entry, rows) {
  return {id:entry.id, person:entry.person, tt:entry.tt, criterion:entry.criterion, text:entry.text, created:entry.created, source:entry.source,
    baseDate:entry.baseDate, score:entry.score, next:vmrCoachCompare_(ctx, entry, rows)};
}
function vmrCoachGet_(req) {
  const ctx = vmrCoachContext_(req); if (!ctx) return {error:'auth'};
  const ref = req.review ? vmrCoachRef_(req.review) : '';
  if (req.review && !ref) return {items:[], canAssign:false};
  const entries = vmrCoachEntries_(ctx.ss).filter(function (x) {
    return (!req.review || x.ref === ref) && (x.target === ctx.user.key || vmrCoachCanManage_(ctx, x.tt));
  }).reverse();
  const shown = entries.slice(0, VMR_COACH_LIMIT_);
  let base = null, official, manual;
  if (ref && ctx.user.manager) {
    const inScope = (req.review.source === 'manual' ? (manual = vmrCoachManualRows_(ctx)) : (official = vmrCoachOfficialRows_(ctx))).filter(function (row) {
      return row.ref === ref && vmrCoachCanManage_(ctx, row.tt);
    });
    if (inScope.length === 1) base = inScope[0];
  }
  const rows = shown.length ? (official || vmrCoachOfficialRows_(ctx)).concat(manual || vmrCoachManualRows_(ctx)) : [];
  const lost = base && base.score < 80 ? base.criteria.filter(function (k) { return base.answers[k] === 0; }) : [];
  return {items:shown.map(function (entry) { return vmrCoachPublic_(ctx, entry, rows); }), truncated:entries.length > shown.length, canAssign:lost.length > 0, criteria:lost};
}
function vmrCoachAssign_(req) {
  const ctx = vmrCoachContext_(req); if (!ctx) return {error:'auth'};
  if (!ctx.user.manager) return {error:'forbidden'};
  const text = typeof req.text === 'string' ? req.text.trim() : '', criterion = typeof req.criterion === 'string' ? req.criterion : '';
  if (text.length < 5 || text.length > 600) return {error:'bad_text'};
  const ref = vmrCoachRef_(req.review); if (!ref) return {error:'bad_review'};
  const source = req.review.source;
  const matches = (source === 'manual' ? vmrCoachManualRows_(ctx) : vmrCoachOfficialRows_(ctx)).filter(function (row) { return row.ref === ref && vmrCoachCanManage_(ctx, row.tt); });
  if (matches.length !== 1) return {error:'bad_review'};
  const base = matches[0];
  if (!(base.score < 80) || base.criteria.indexOf(criterion) < 0 || base.answers[criterion] !== 0) return {error:'bad_criterion'};
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    let entry = vmrCoachEntries_(ctx.ss).find(function (x) { return x.ref === ref && x.target === base.key && x.criterion === criterion; });
    if (entry && entry.text !== text) return {error:'already_assigned'};
    if (!entry) {
      const now = new Date();
      entry = {id:Utilities.getUuid(), ref:ref, tt:base.tt, source:source, person:base.fio, target:base.key, criterion:criterion, text:text, by:ctx.user.key,
        created:now.toISOString(), since:Utilities.formatDate(now,'Europe/Moscow','yyyy-MM-dd'), baseDate:base.date, score:base.score};
      let sh = ctx.ss.getSheetByName(VMR_COACH_SHEET_);
      if (!sh) { sh = ctx.ss.insertSheet(VMR_COACH_SHEET_); sh.getRange(1,1).setValue('Действие · JSON'); sh.setFrozenRows(1); }
      sh.getRange(sh.getLastRow() + 1,1).setValue(JSON.stringify(entry));
      SpreadsheetApp.flush();
    }
    return {ok:true, item:vmrCoachPublic_(ctx, entry, [])};
  } finally { lock.releaseLock(); }
}

/* ---------- Контроль данных (ТМ): диагностический снимок, не меняет продажи и привязки ---------- */
const RECEIPT_QUALITY_KEY_ = 'receipt_quality_import_v1';
const RECEIPT_QUALITY_MAX_ = 60000;
const RECEIPT_QUALITY_ISSUES_ = [
  'shop_missing','shop_unbound','employee_missing','employee_unbound','employee_conflict','check_missing','date_invalid','line_incomplete'
];
function receiptQualityAuditRead_(props) {
  try {
    const x = JSON.parse(props.getProperty(RECEIPT_QUALITY_KEY_) || '{}');
    return {active:x.active || null, history:Array.isArray(x.history) ? x.history.slice(0,8) : []};
  } catch (e) { return {active:null, history:[],invalid:true}; }
}
function receiptQualityAuditSummary_(x) {
  if (!x) return null;
  const seen = (x.ranges || []).reduce(function (n,p) { return n + p[1] - p[0]; },0);
  return {at:x.at, started:x.started || null, total:x.total, seen:seen, from:x.from || '', to:x.to || '',
    status:x.rejected ? 'rejected' : x.capped ? 'unknown' : x.started && seen === x.total ? 'complete' : 'partial',
    oldRows:x.oldRows || null, latestChunk:x.latestChunk || null};
}
function receiptQualityAuditWrite_(kind, req, offset, total, length, oldRows) {
  // Всё служебное: не влияет на запись продаж, даже если Properties временно недоступен.
  try {
    const props = PropertiesService.getScriptProperties(), audit = receiptQualityAuditRead_(props);
    const now = new Date().toISOString();
    const day = function (v) { const s=String(v || '').trim(); return /^(\d{4}-\d{2}-\d{2}|\d{2}\.\d{2}\.\d{4})$/.test(s)?s:''; };
    const from = day(req.from), to = day(req.to);
    const add = function (x) { if (x) audit.history = [x].concat(audit.history).slice(0,8); };
    if (kind === 'rejected') add(receiptQualityAuditSummary_({at:now,total:total,rejected:true,oldRows:oldRows,from:from,to:to}));
    else if (kind === 'start') {
      add(receiptQualityAuditSummary_(audit.active));
      audit.active = {started:now,at:now,total:total,ranges:[],from:from,to:to};
    } else {
      let x = audit.active;
      if (!x || x.total !== total || (x.from && from && x.from !== from) || (x.to && to && x.to !== to)) {
        add(receiptQualityAuditSummary_(x));
        x = audit.active = {started:null,at:now,total:total,ranges:[],from:from,to:to};
      }
      x.at = now; x.latestChunk = [offset + 1, offset + length];
      if (!x.capped) {
        const sorted = x.ranges.concat([[offset,offset+length]]).sort(function (a,b) { return a[0]-b[0]; }), merged = [];
        sorted.forEach(function (r) {
          const last = merged[merged.length-1];
          if (last && last[1] >= r[0]) last[1] = Math.max(last[1],r[1]); else merged.push(r.slice());
        });
        if (merged.length > 100) x.capped = true; else x.ranges = merged;
      }
    }
    props.setProperty(RECEIPT_QUALITY_KEY_,JSON.stringify(audit));
  } catch (e) { console.error('Receipt quality audit: '+e.message); }
}
function receiptQualityDate_(cell,tz) {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(dstr_(cell,tz));
  if (!match) return '';
  const day=Number(match[1]), month=Number(match[2]), year=Number(match[3]), dt=new Date(Date.UTC(year,month-1,day));
  return year>=1900 && year<=2200 && dt.getUTCFullYear()===year && dt.getUTCMonth()===month-1 && dt.getUTCDate()===day
    ? match[3]+'-'+match[2]+'-'+match[1] : '';
}
function receiptQualityNumber_(v) {
  if (typeof v === 'number') return Number.isFinite(v);
  return /^[+-]?(?:\d+(?:[,.]\d+)?|[,.]\d+)$/.test(String(v == null ? '' : v).replace(/\s/g,''));
}
function receiptQualityScan_(rows, tz, access, bindings, filter, page) {
  const model = receiptQualityIndex_(rows, tz, access, bindings);
  return receiptQualityPage_(model, filter, page);
}
function receiptQualityIndex_(rows, tz, access, bindings) {
  const normValue = function(v){return String(v == null ? '' : v).trim();};
  const shown = function(v){return String(v || '').slice(0,180);};
  const declared = function (v) { const t=normValue(v); return /^(?:#(?:N\/A|REF!|VALUE!|Н\/Д)|nan|[-–—])$/i.test(t)?'':t; };
  const receipts = new Map(), employees = new Map(), dates = new Map(), detail = [];
  let first = '', last = '', rawCount = 0, knownIssues = 0, unknownIssues = 0;
  const counts = {};
  RECEIPT_QUALITY_ISSUES_.forEach(function(k){counts[k]={receipts:0,lines:0};});
  const collect = function (entry, isReceipt) {
    if (!entry.issues.size) return;
    if (isReceipt) knownIssues++; else unknownIssues++;
    entry.issues.forEach(function (k) { counts[k][isReceipt?'receipts':'lines']++; });
    detail.push({ check:shown(entry.c), salon:shown(entry.s), date:entry.d, row:entry.row, lineCount:entry.n,
      employeeLabels:Array.from(entry.labels).slice(0,4).map(shown), reason:Array.from(entry.issues), receipt:isReceipt });
  };
  rows.forEach(function (x, idx) {
    // Только содержательные позиции A:K, не пустой хвост и не значение группы само по себе.
    if (!x.slice(1,9).some(function(v){ return normValue(v) !== ''; }) && ![x[9],x[10]].some(function(v){ return normValue(v) && (!receiptQualityNumber_(v) || numCell_(v)!==0); })) return;
    rawCount++;
    const cell = x[7], id = cell instanceof Date ? cell.getTime() : String(cell || '').trim().slice(0,10);
    if (!dates.has(id)) dates.set(id,receiptQualityDate_(cell,tz));
    const c=declared(x[6]), s=declared(x[4]), d=dates.get(id), e=declared(x[5]), ek=norm_(e), sk=norm_(s);
    if (d) { if (!first || d < first) first=d; if (d > last) last=d; }
    const key=c && sk && d ? attTaskKey_(c,sk,d) : '';
    let y = key && receipts.get(key);
    if (!y) {
      y={c:c,s:s,d:d,row:idx+2,n:0,issues:new Set(),labels:new Set(),people:new Set()};
      if (key) receipts.set(key,y);
    }
    y.n++;
    if (!s) y.issues.add('shop_missing');
    else if (bindings && !bindings.tmOf.has(sk)) y.issues.add('shop_unbound');
    if (!e) y.issues.add('employee_missing');
    else {
      if (y.labels.size<5) y.labels.add(e);
      if (!employees.has(ek)) {
        const owner=attTaskPerson_(access,e,false);
        employees.set(ek,owner ? owner.key : '');
      }
      const person = employees.get(ek);
      if (!person) y.issues.add('employee_unbound');
      else if (y.people.size<2) y.people.add(person);
    }
    if (!c) y.issues.add('check_missing');
    if (!d) y.issues.add('date_invalid');
    if (!declared(x[1]) || !receiptQualityNumber_(x[9]) || !receiptQualityNumber_(x[10])) y.issues.add('line_incomplete');
    if (!key) collect(y,false);
  });
  receipts.forEach(function (y) { if (y.people.size>1) y.issues.add('employee_conflict'); collect(y,true); });
  detail.sort(function(a,b){return b.date.localeCompare(a.date)||b.row-a.row;});
  return {counts:counts, knownIssues:knownIssues, unknownIssues:unknownIssues,
    detail:detail, rawCount:rawCount, receiptCount:receipts.size, first:first, last:last};
}
// Strict read-only journal candidate. Unknown shop/owner/date never proves territorial
// partition membership; global import metadata stays private. No legacy fallback.
function q34DiscrepancyScope_(ss,token){
 const actor=q34SystemActor_(ss,token);if(actor.error)return actor;
 if(actor.user.manager!==true||actor.user.roleTitle!=='ТМ')return {error:'forbidden'};
 const ctx=q34VmrScope_(ss,token);if(ctx.error)return ctx;
 if(q34SystemActorFingerprint_({user:ctx.user})!==q34SystemActorFingerprint_(actor)||ctx.owner?.key!==ctx.user.key||ctx.period!=='2026-12')return {error:'scope_changed'};
 if(!Array.isArray(ctx.shops)||!ctx.shops.length||new Set(ctx.shops.map(s=>s.key)).size!==ctx.shops.length||new Set(ctx.shops.map(s=>s.code)).size!==ctx.shops.length||ctx.shops.some(s=>typeof s.code!=='string'||!s.code.trim()||s.owner!==ctx.owner.key||norm_(s.name)!==s.key))return {error:'scope_unavailable'};
 return {...ctx,signature:JSON.stringify([q34VmrFingerprint_(ctx),q34SystemActorFingerprint_(actor),ctx.access.map(u=>[u.key,u.name,u.manager,u.roleTitle,u.reset]).sort((a,b)=>a[0].localeCompare(b[0]))])};
}
function q34DiscrepancyProject_(ctx,header,rows,today,tz,at,filter,page,truncated){
 const expected=['Группа','Номенклатура','Характеристика','ТМ','Торговая точка','Продавец','Номер чека','Дата время чека','Тип оплаты','Количество','Сумма'];
 if(!ctx||ctx.period!=='2026-12'||ctx.user?.manager!==true||ctx.user.roleTitle!=='ТМ'||ctx.owner?.key!==ctx.user.key||!Array.isArray(ctx.shops)||!ctx.shops.length||!Array.isArray(ctx.access)||!Array.isArray(header)||header.slice(0,11).map(kpiHeaderKey_).join('|')!==expected.map(kpiHeaderKey_).join('|')||!Array.isArray(rows)||rows.length>60000||q34VmrDate_(today)!==today||!today.startsWith('2026-12-')||typeof at!=='string'||!Number.isFinite(Date.parse(at))||new Date(at).toISOString().replace('.000','')!==at||!['all',...RECEIPT_QUALITY_ISSUES_].includes(filter)||!Number.isSafeInteger(page)||page<1||page>1200||typeof truncated!=='boolean')return null;
 const shops=new Map(ctx.shops.map(s=>[s.key,s])),owners=ctx.access.filter(u=>u.manager===true&&u.roleTitle==='ТМ');
 if(shops.size!==ctx.shops.length||new Set(ctx.shops.map(s=>s.code)).size!==ctx.shops.length||ctx.shops.some(s=>typeof s.code!=='string'||!s.code.trim()||s.owner!==ctx.owner.key||norm_(s.name)!==s.key)||owners.filter(u=>u.key===ctx.user.key).length!==1)return null;
 const admitted=[],blank=Array(11).fill(''),personKeys=new Set();
 const scoped=rows.map((row,i)=>{
  if(!Array.isArray(row)||row.length!==11)return blank;
  const shop=shops.get(norm_(row[4])),owner=norm_(row[3]),day=receiptQualityDate_(row[7],tz);
  const hits=owners.filter(u=>u.key===owner||owner&&!owner.includes(' ')&&u.key.split(' ')[0]===owner);
  if(!shop||hits.length!==1||hits[0].key!==ctx.user.key||!day||!day.startsWith(ctx.period+'-')||day>today)return blank;
  admitted.push([i+2,row]);personKeys.add(norm_(row[5]));return row;
 });
 // Use existing journal reasons/grouping and original physical row numbers.
 const model=receiptQualityPage_(receiptQualityIndex_(scoped,tz,ctx.access,{tmOf:shops}),filter,page);
 const report={format:'discrepancy-audit-v1',period:ctx.period,at,bindings:true,truncated,rawCount:model.rawCount,receiptCount:model.receiptCount,first:model.first||null,last:model.last||null,knownIssues:model.knownIssues,unknownIssues:model.unknownIssues,counts:model.counts,filter,page:model.page,pages:model.pages,matched:model.matched,rows:model.rows.map(x=>({...x,check:x.check||null,salon:x.salon||null,date:x.date||null})),importStatus:null,history:[],auditOnly:true,sourceComplete:false,servingReady:false,productionReady:false};
 return {report,admitted};
}
function q34DiscrepancyRead_(ss,ctx,today,at,filter,page){
 const sheets=ss.getSheets().filter(x=>norm_(x.getName())===norm_(RAW_.SHEET));if(sheets.length!==1)return null;
 const sh=sheets[0];if(sh.getLastColumn()<11)return null;
 const tz=ss.getSpreadsheetTimeZone()||'Europe/Moscow',header=sh.getRange(1,1,1,11).getValues()[0],raw=receiptQualityReadRows_(sh);
 if(!raw)return null;
 const p=q34DiscrepancyProject_(ctx,header,raw.rows,today,tz,at,filter,page,raw.truncated);
 return p?{report:p.report,signature:tariffRevision_([sh.getSheetId(),tz,header,p.admitted,raw.truncated])}:null;
}
function q34DiscrepancyRoute_(req){
 try{
  if(req?.action!=='q34_discrepancy_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
  if(Object.keys(req).some(k=>!['action','token','filter','page'].includes(k))||!['all',...RECEIPT_QUALITY_ISSUES_].includes(req.filter)||!Number.isSafeInteger(req.page)||req.page<1||req.page>1200)return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>['Q34_GUEST_ENABLED','Q34_SYSTEM_ENABLED','Q34_RECEIPT_ENABLED','Q34_DISCREPANCY_ENABLED'].every(k=>props.getProperty(k)==='1');
  if(!enabled())return {error:'feature_disabled'};
  const ss=ss_(),first=q34DiscrepancyScope_(ss,req.token);if(first.error)return {error:first.error};
  const now=new Date(),at=now.toISOString().replace(/\.\d{3}Z$/,'Z'),today=Utilities.formatDate(now,ss.getSpreadsheetTimeZone()||'Europe/Moscow','yyyy-MM-dd');
  const a=q34DiscrepancyRead_(ss,first,today,at,req.filter,req.page);if(!a)return {error:'source_unavailable'};
  const middle=q34DiscrepancyScope_(ss,req.token);if(middle.error)return {error:middle.error};
  if(first.signature!==middle.signature)return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  const b=q34DiscrepancyRead_(ss,middle,today,at,req.filter,req.page);
  if(!b||JSON.stringify(a)!==JSON.stringify(b))return {error:'source_changed'};
  const last=q34DiscrepancyScope_(ss,req.token);if(last.error)return {error:last.error};
  if(first.signature!==last.signature)return {error:'scope_changed'};if(!enabled())return {error:'feature_disabled'};
  return {ok:true,actor:last.user.name,report:b.report};
 }catch(e){return {error:'source_unavailable'};}
}
function receiptQualityPage_(model, filter, page) {
  const detail = filter === 'all' ? model.detail : model.detail.filter(function (x) { return x.reason.indexOf(filter) >= 0; });
  const pageSize=50, pages=Math.max(1,Math.ceil(detail.length/pageSize)); page=Math.max(1,Math.min(pages,page));
  const result = Object.assign({},model,{matched:detail.length,page:page,pages:pages,rows:detail.slice((page-1)*pageSize,page*pageSize)});
  delete result.detail;
  return result;
}
function receiptQualityCachedIndex_(raw,tz,access,binding,info,truncated) {
  // A completed import by itself is not a revision: operators can edit Sheets
  // directly. Derive the cache key only from the actual typed input snapshot.
  // Never reuse an incomplete/legacy import, failed binding lookup, or truncation.
  if (!info || info.status !== 'complete' || !binding || truncated) return receiptQualityIndex_(raw,tz,access,binding);
  let cache, key;
  try {
    // JSON serializes Dates as strings; mark their cells to avoid confusing
    // an actual Sheets Date and a manually entered ISO literal.
    const dated=[];
    for (let r=0;r<raw.length;r++) {
      let mask=0;
      for (let c=1;c<11;c++) if (raw[r][c] instanceof Date) mask |= 1 << c;
      if (mask) dated.push(r,mask);
    }
    key='rq-index-v1:'+tariffRevision_([info.started,info.at,info.total,tz,
      access.map(function (u) { return [u.key,u.name]; }),Array.from(binding.tmOf.keys()).sort(),dated,raw]);
    cache=CacheService.getScriptCache();
    const saved=cache.get(key);
    if (saved) return JSON.parse(saved);
  } catch (e) {}
  const index=receiptQualityIndex_(raw,tz,access,binding);
  // Bound one native cache entry, with a conservative UTF-8 upper bound.
  if (cache && key) try {
    const body=JSON.stringify(index);
    if (body.length<=30000) cache.put(key,body,45);
  } catch (e) {}
  return index;
}
function receiptQualityBindings_(ss,access,kpiId) {
  try {
    const id=kpiId===undefined ? kpiSpreadsheetIdRaw_(ss) : kpiId;
    if (!id) return null;
    const book=SpreadsheetApp.openById(id);
    const grid=attTaskGrid_(sheetByName_(book,'Сопоставления')), header=(grid[0] || []).map(norm_);
    const bind=attTaskGrid_(sheetByName_(book,CONFIG.KPI_BIND_SHEET)), staff=attTaskGrid_(sheetByName_(book,CONFIG.KPI_SHEET),2);
    const hasHeader=header.indexOf('салон')>=0 && header.some(function(h){return h.indexOf('рдо')===0||/(^|\s)тм(\s|$)/.test(h);});
    if (!hasHeader && !bind.some(function(r){return r.some(Boolean);}) && staff.length<2) return null;
    return attTaskShopBindings_(access,grid,bind,staff,staff.slice(1).map(function(r){return r[1];}).filter(Boolean));
  } catch (e) { return null; }
}
const RECEIPT_SNAPSHOT_TTL_ = 60;
const RECEIPT_SNAPSHOT_MAX_PARTS_ = 4;
const RECEIPT_SHEET_EDIT_KEY_ = 'receipt_quality_sheet_edit_v1';
function receiptQualityNoteSheetEdit_(e) {
  try {
    if (!e || !e.range || !e.source || e.source.getId()!==CONFIG.SPREADSHEET_ID) return;
    if (e.range.getColumn()>11 || e.range.getSheet().getName()!==RAW_.SHEET) return;
    PropertiesService.getScriptProperties().setProperty(RECEIPT_SHEET_EDIT_KEY_,Utilities.getUuid());
  } catch (e) { /* Drive revision and a fresh read remain available. */ }
}
function receiptQualitySheetRevisions_(source,sh,kpiId) {
  if (!source || !kpiId) return null;
  try {
    // The edit trigger covers interactive changes quickly; Drive catches
    // structural changes, API writes and changes in the separate KPI book.
    // Missing Drive metadata never makes a snapshot reusable.
    const bookTime=+DriveApp.getFileById(source).getLastUpdated();
    const kpiTime=kpiId===source ? bookTime : +DriveApp.getFileById(kpiId).getLastUpdated();
    const sheetId=sh.getSheetId();
    if (!(bookTime>0 && kpiTime>0 && Number.isInteger(sheetId))) return null;
    return {main:tariffRevision_([sheetId,bookTime,kpiId,kpiTime]), input:tariffRevision_([sheetId,kpiId,kpiTime])};
  } catch (e) { return null; }
}
function receiptQualitySnapshotKey_(id) { return 'rq-page-v2:'+id; }
function receiptQualityLatestKey_(actor,source) { return 'rq-latest-v2:'+tariffRevision_([actor,source]); }
function receiptQualityLatest_(actor,source) {
  try { return CacheService.getScriptCache().get(receiptQualityLatestKey_(actor,source)) || ''; }
  catch (e) { return ''; }
}
function receiptQualityPackRead_(cache,key,head) {
  if (!head || !Number.isFinite(head.until) || head.until<=Date.now() || !Number.isInteger(head.parts) || head.parts<1 || head.parts>RECEIPT_SNAPSHOT_MAX_PARTS_) return null;
  const keys=Array.from({length:head.parts},function(_,i){return key+':'+i;});
  const pieces=cache.getAll(keys);
  if (keys.some(function(k){return typeof pieces[k]!=='string';})) return null;
  const packed=keys.map(function(k){return pieces[k];}).join('');
  const body=Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(packed),'application/x-gzip')).getDataAsString();
  return {head:head,payload:JSON.parse(body)};
}
function receiptQualityPackWrite_(model,meta,key,head,pointer,id) {
  const seconds=Math.floor((head.until-Date.now())/1000);
  if (seconds<1) return false;
  const body=JSON.stringify({model:model,meta:meta});
  if (body.length>2000000) return false;
  const packed=Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(body,'text/plain','journal.json')).getBytes());
  const pieces=Math.ceil(packed.length/90000);
  if (!pieces || pieces>RECEIPT_SNAPSHOT_MAX_PARTS_) return false;
  const entries={};
  for (let i=0;i<pieces;i++) entries[key+':'+i]=packed.slice(i*90000,(i+1)*90000);
  entries[key]=JSON.stringify(Object.assign({},head,{parts:pieces}));
  entries[pointer]=id;
  CacheService.getScriptCache().putAll(entries,seconds);
  return true;
}
function receiptQualitySnapshotOpen_(id, actor, source, roster, refresh) {
  try {
    const cache=CacheService.getScriptCache(), key=receiptQualitySnapshotKey_(id);
    const head=JSON.parse(cache.get(key) || 'null');
    if (!head) return null;
    if (head.actor!==actor || head.source!==source) return {error:'forbidden'};
    if (refresh || head.roster!==roster) return null;
    return receiptQualityPackRead_(cache,key,head);
  } catch (e) { return null; }
}
function receiptQualitySnapshotSave_(actor,source,roster,revision,model,meta,captured) {
  try {
    const until=captured+RECEIPT_SNAPSHOT_TTL_*1000;
    const id=Utilities.getUuid(), key=receiptQualitySnapshotKey_(id);
    return receiptQualityPackWrite_(model,meta,key,{actor:actor,source:source,roster:roster,revision:revision,until:until},
      receiptQualityLatestKey_(actor,source),id) ? id : '';
  } catch (e) { return ''; }
}
const RECEIPT_WARM_TTL_MS_ = 75*60*1000;
const RECEIPT_WARM_REBUILD_MS_ = 45*60*1000;
function receiptQualityWarmPointer_(source,roster,relevantRevision) {
  return 'rq-warm-v1:'+tariffRevision_(['tm-global',source,roster,relevantRevision]);
}
function receiptQualityWarmOpen_(source,roster,relevantRevision) {
  try {
    const cache=CacheService.getScriptCache(), pointer=receiptQualityWarmPointer_(source,roster,relevantRevision);
    const id=cache.get(pointer);
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
    const key='rq-warm-body-v1:'+id, head=JSON.parse(cache.get(key) || 'null');
    if (!head || head.pointer!==pointer || !head.revision) return null;
    const warm=receiptQualityPackRead_(cache,key,head);
    const meta=warm && warm.payload.meta, model=warm && warm.payload.model;
    const age=meta ? Date.now()-Date.parse(meta.at) : NaN;
    return meta && meta.bindings===true && meta.truncated===false && age>=0 && age<RECEIPT_WARM_TTL_MS_ &&
      model && Array.isArray(model.detail) ? warm : null;
  } catch (e) { return null; }
}
function receiptQualityWarmSave_(source,roster,relevantRevision,revision,model,meta) {
  try {
    const id=Utilities.getUuid(), pointer=receiptQualityWarmPointer_(source,roster,relevantRevision);
    return receiptQualityPackWrite_(model,meta,'rq-warm-body-v1:'+id,
      {pointer:pointer,revision:revision,until:Date.parse(meta.at)+RECEIPT_WARM_TTL_MS_},pointer,id);
  } catch (e) { return false; }
}
// Editor/scheduled execution only. No doPost route, writes only the short-lived cache.
function prepareReceiptQualityJournal() {
  let result;
  try {
    const ss=ss_(), access=readAccessRaw_(ss);
    const hasTM=access.some(function(a) {
      return a.manager && a.roleTitle==='ТМ' && !a.reset &&
        access.filter(function(b){return b.key===a.key;}).length===1;
    });
    result=hasTM?receiptQualityRun_({},ss,access,null,null,true):{status:'no_recipient'};
  } catch (e) { result={status:'unavailable'}; }
  try { Logger.log(JSON.stringify(result)); } catch (e) {}
  return result;
}
function receiptQualityReadRows_(sh) {
  const size=function () { return Math.max(0,sh.getLastRow()-1); };
  const full=function (n) {
    const span=Math.min(RECEIPT_QUALITY_MAX_,n);
    return {rows:span?sh.getRange(2,1,span,11).getValues():[],sheetRows:n,truncated:n>RECEIPT_QUALITY_MAX_};
  };
  const sheetRows=size();
  if (sheetRows<=1) return full(sheetRows);
  try {
    const ceiling=Math.min(RECEIPT_QUALITY_MAX_,sheetRows);
    const blankAfter=function (row) {
      return row===sheetRows || sh.getRange(row+2,1,sheetRows-row,11).isBlank()===true;
    };
    // Only mark the report truncated if the raw columns, not formulas
    // elsewhere on the sheet, extend beyond the existing safety ceiling.
    if (sheetRows>ceiling && !blankAfter(ceiling)) return full(sheetRows);
    let end=0;
    try {
      // A reverse native search supplies a hint, not proof: formatting,
      // formula displays, or traversal order can hide a later occupied cell.
      const last=sh.getRange(2,1,ceiling,11).createTextFinder('[\\s\\S]')
        .useRegularExpression(true).matchFormulaText(true)
        .startFrom(sh.getRange(ceiling+1,11)).findPrevious();
      const row=last?last.getRow()-1:0;
      if (Number.isInteger(row)&&row>0&&row<=ceiling) end=row;
    } catch (e) {}
    if (!blankAfter(end)) {
      // The shortest verified empty suffix locates the last occupied row,
      // including single cells beyond gaps and rows missing a receipt number.
      let lo=end+1, hi=ceiling;
      while(lo<hi) {
        const mid=Math.floor((lo+hi)/2);
        if (blankAfter(mid)) hi=mid; else lo=mid+1;
      }
      end=lo;
    }
    const rows=end?sh.getRange(2,1,end,11).getValues():[];
    const latest=size();
    if (latest===sheetRows && blankAfter(end)) return {rows:rows,sheetRows:sheetRows,truncated:false};
    // Data arrived below the chosen bound, or a structural edit moved rows.
    return full(latest);
  } catch (e) {
    // When the boundary cannot be proved, preserve the old full read.
    return full(size());
  }
}
function receiptQualityReport_(req) {
  const started=req.measure===true ? Date.now() : null;
  const ss=ss_(), session={}, u=sessionUser_(ss,req.token,session);
  if (!u) return {error:'auth'};
  if (!u.manager || u.roleTitle!=='ТМ') return {error:'forbidden'};
  const access=session.access || readAccessRaw_(ss);
  if (access.filter(function(a){return a.key===u.key;}).length!==1) return {error:'forbidden'};
  return receiptQualityRun_(req,ss,access,u.key,started,false);
}
function receiptQualityRun_(req,ss,access,actor,started,warmOnly) {
  // Explicit, TM-only diagnostic: timings contain no sheet values and are never cached.
  const timings=started!==null ? {} : null;
  let previous=started, scan=null;
  const step=function (name) { if(timings){const now=Date.now();timings[name]=Math.max(0,now-previous);previous=now;} };
  const finish=function (out) { if(timings){step('responseMs');timings.totalMs=Math.max(0,previous-started);out.timings=timings;if(scan)out.scan=scan;}return out; };
  step('accessMs');
  const filter=RECEIPT_QUALITY_ISSUES_.indexOf(req.filter)>=0?req.filter:'all';
  const page=Number.isInteger(req.page)&&req.page>0?req.page:1;
  let source='', roster='';
  try {
    source=ss.getId();
    roster=tariffRevision_(access.map(function(a){return [a.key,a.name,a.manager,a.roleTitle];}));
  } catch (e) {}
  const requested=typeof req.snapshotId==='string' && req.snapshotId;
  if (requested && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(requested)) return {error:'bad_request'};
  const refresh=req.refreshSnapshot===true;
  const snapshot=!warmOnly && (requested || (!refresh && source && roster && receiptQualityLatest_(actor,source)));
  const cached=snapshot && source && roster ? receiptQualitySnapshotOpen_(snapshot,actor,source,roster,refresh) : null;
  if (cached && cached.error) return cached;
  let raw, tz, truncated, info, history, legacy=null, captured, revision='', relevantRevision='', sheetRevs=null, editRevision='', sh, kpiId, props, warm=null;
  try {
    props=PropertiesService.getScriptProperties();
    sh=sheetByName_(ss,RAW_.SHEET);
    if (!sh) return {error:'source_missing'};
  } catch (e) { return {error:'source_unavailable'}; }
  // Do not hold the import lock while obtaining Drive and KPI metadata.
  if (source && roster) {
    try {
      kpiId=kpiSpreadsheetIdRaw_(ss);
      sheetRevs=receiptQualitySheetRevisions_(source,sh,kpiId);
    } catch (e) {}
  }
  step('sourceMetadataMs');
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(750)) return {error:'busy'};
  step('lockMs');
  try {
    const audit=receiptQualityAuditRead_(props);
    info=receiptQualityAuditSummary_(audit.active); history=audit.history;
    if (!info) {
      try {
        const v=JSON.parse(props.getProperty('import_checks_last') || '{}');
        if (/^\d{4}-\d{2}-\d{2}T/.test(v.at || '') && Number.isInteger(v.rows) && v.rows>0) legacy={at:v.at,total:v.rows,status:'legacy'};
      } catch (e) {}
    }
    // Without an active import, the sheet (not the historical marker) is the
    // authority for this dated snapshot. A known partial import stays uncached.
    if (sheetRevs && !audit.invalid && (!info || info.status==='complete')) {
      try {
        editRevision=props.getProperty(RECEIPT_SHEET_EDIT_KEY_) || '';
        revision=tariffRevision_([sheetRevs.main,editRevision,audit,legacy]);
        relevantRevision=tariffRevision_([sheetRevs.input,editRevision,audit,legacy]);
      } catch (e) {}
    }
    step('auditMs');
    if (cached && revision && cached.head.revision===revision && cached.head.until>Date.now()) {
      return finish(Object.assign(receiptQualityPage_(cached.payload.model,filter,page),cached.payload.meta,
        {filter:filter,snapshotId:snapshot,reusedSnapshot:true}));
    }
    if (revision && relevantRevision && !refresh) warm=receiptQualityWarmOpen_(source,roster,relevantRevision);
    if (warmOnly && (!revision || !relevantRevision)) return {status:'not_current'};
    // Whole-book revisions change on unrelated writes such as login logging.
    // They never certify an old prepared view as current. A manual receipt
    // edit, import, KPI revision or roster change also invalidates the fallback.
    if (warm) {
      const exact=warm.head.revision===revision;
      if (warmOnly ? (!exact || Date.now()-Date.parse(warm.payload.meta.at)>=RECEIPT_WARM_REBUILD_MS_)
        : (!exact && (requested || req.preparedView!==true))) warm=null;
    }
    if (!warm) {
      const read=receiptQualityReadRows_(sh);
      raw=read.rows; truncated=read.truncated;
      captured=Date.now();
      tz=ss.getSpreadsheetTimeZone() || 'Europe/Moscow';
      if(timings) scan={sheetRows:read.sheetRows,rowsRead:raw.length};
    }
  } catch (e) { return {error:'source_unavailable'}; }
  finally {lock.releaseLock();}
  if (warm) {
    if (warmOnly) return {status:'current'};
    const data=warm.payload, now=Date.now(), exact=warm.head.revision===revision;
    const meta=Object.assign({},data.meta,exact
      ? {verifiedAt:new Date(now).toISOString(),fromPrepared:true}
      : {fromPrepared:true,preparedStale:true});
    const snapshotId=exact?receiptQualitySnapshotSave_(actor,source,roster,revision,data.model,meta,now):'';
    step('preparedMs');
    return finish(Object.assign(receiptQualityPage_(data.model,filter,page),meta,{filter:filter},snapshotId?{snapshotId:snapshotId}:{}));
  }
  step('readSheetMs');
  const binding=receiptQualityBindings_(ss,access,kpiId);
  step('bindingsMs');
  const model=receiptQualityCachedIndex_(raw,tz,access,binding,info,truncated);
  step('indexMs');
  const meta={at:new Date(captured).toISOString(),tz:tz,truncated:truncated,bindings:!!binding,importStatus:info || legacy,history:history,sourceView:'sheet'};
  const cacheable=revision && relevantRevision && binding && !truncated && (!info || model.rawCount===info.total);
  let snapshotId='';
  if (cacheable) try {
    const current=receiptQualitySheetRevisions_(source,sh,kpiId);
    if (current && current.input===sheetRevs.input && editRevision===(props.getProperty(RECEIPT_SHEET_EDIT_KEY_) || '')) {
      const exact=current.main===sheetRevs.main;
      const prepared=receiptQualityWarmSave_(source,roster,relevantRevision,revision,model,meta);
      if (warmOnly) return {status:prepared?(exact?'prepared':'prepared_preview'):'unavailable'};
      if (exact) snapshotId=receiptQualitySnapshotSave_(actor,source,roster,revision,model,meta,captured);
    }
  } catch (e) {}
  if (warmOnly) return {status:'not_current'};
  step('saveSnapshotMs');
  return finish(Object.assign(receiptQualityPage_(model,filter,page),meta,{filter:filter},snapshotId?{snapshotId:snapshotId}:{}));
}

/* ---------- Аватары: частный Drive, фото возвращается только защищённым POST ---------- */
const AVATAR_MAX_BYTES_ = 24 * 1024;
const AVATAR_MAX_SIDE_ = 160;
const AVATAR_BATCH_LIMIT_ = 24;
const AVATAR_FILE_PREFIX_ = 'private-avatar-v1-';
const AVATAR_POINTER_PREFIX_ = 'avatar:v1:file:';
const AVATAR_SECRET_PROP_ = 'avatar:v1:secret';
let AVATAR_SECRET_MEM_ = '';
const AVATAR_KEYS_MEM_ = Object.create(null);

function avatarSecret_() {
  if (AVATAR_SECRET_MEM_) return AVATAR_SECRET_MEM_;
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty(AVATAR_SECRET_PROP_);
  if (!secret) {
    const lock = LockService.getScriptLock();
    lock.waitLock(7000);
    try {
      secret = props.getProperty(AVATAR_SECRET_PROP_);
      if (!secret) {
        secret = Utilities.getUuid() + Utilities.getUuid();
        props.setProperty(AVATAR_SECRET_PROP_, secret);
      }
    } finally { lock.releaseLock(); }
  }
  AVATAR_SECRET_MEM_ = secret;
  return secret;
}
function avatarKey_(accountKey) {
  if (!accountKey) return '';
  if (Object.prototype.hasOwnProperty.call(AVATAR_KEYS_MEM_, accountKey)) return AVATAR_KEYS_MEM_[accountKey];
  const bytes = Utilities.computeHmacSha256Signature('super-prodazhnik-avatar-v1:' + accountKey, avatarSecret_(), Utilities.Charset.UTF_8);
  return AVATAR_KEYS_MEM_[accountKey] = bytes.slice(0, 16).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}
function avatarValidKey_(key) { return typeof key === 'string' && /^[a-f0-9]{32}$/.test(key); }
function avatarUniqueAccess_(access) {
  const count = Object.create(null);
  access.forEach(function (a) { if (a.key) count[a.key] = (count[a.key] || 0) + 1; });
  return access.filter(function (a) { return a.key && count[a.key] === 1; });
}
function avatarRatingKeys_(access) {
  const out = Object.create(null);
  try {
    avatarUniqueAccess_(access).forEach(function (a) { if (!a.manager) out[a.key] = avatarKey_(a.key); });
  } catch (e) { /* Аватары не блокируют существующий рейтинг при сбое хранилища. */ }
  return out;
}
function avatarActor_(req) {
  const token = req.token;
  if (typeof token !== 'string' || !/^[a-f0-9-]{36}$/i.test(token)) return null;
  const raw = CacheService.getScriptCache().get('t:' + token);
  if (!raw) return null;
  let key = '';
  try { key = JSON.parse(raw).key; } catch (e) { return null; }
  if (typeof key !== 'string' || !key) return null;
  const ss = ss_(), access = avatarUniqueAccess_(readAccessRaw_(ss));
  const actor = access.find(function (u) { return u.key === key; });
  if (!actor || actor.reset) return null;
  return {ss:ss, access:access, actor:actor, tm:actor.manager === true && actor.roleTitle === 'ТМ'};
}
function avatarTarget_(ctx, req, adminOnly) {
  if (adminOnly && !ctx.tm) return {error:'forbidden'};
  if (req.key === undefined && !adminOnly) return {key:avatarKey_(ctx.actor.key)};
  const own = avatarKey_(ctx.actor.key);
  if (!adminOnly && req.key === own) return {key:own};
  if (!ctx.tm) return {error:'forbidden'};
  if (!avatarValidKey_(req.key)) return {error:'bad_request'};
  const matches = ctx.access.filter(function (a) { return avatarKey_(a.key) === req.key; });
  return matches.length === 1 ? {key:req.key} : {error:'bad_request'};
}
function avatarListKeys_(ctx) {
  if (ctx.actor.manager) return null;
  // Same population as the existing overall seller rating, intersected with *live* unique Access.
  const rated = new Set(readPlan_(ctx.ss).map(function (row) { return norm_(row.name); }));
  if (!rated.has(ctx.actor.key)) return null;
  const out = new Set();
  ctx.access.forEach(function (a) { if (!a.manager && rated.has(a.key)) out.add(avatarKey_(a.key)); });
  return out;
}

// Parses bounded baseline/progressive JPEGs; removes JPEG application/comment metadata before storage.
function avatarJpeg_(bytes) {
  if (!bytes || bytes.length < 24 || bytes.length > AVATAR_MAX_BYTES_) return null;
  const n = bytes.length, u = function (p) { return bytes[p] & 255; };
  if (u(0) !== 255 || u(1) !== 216) return null;
  const clean = bytes.slice(0, 2);
  let p = 2, frame = false, scan = false, qt = false, ht = false, comps = 0;
  while (p < n) {
    const start = p;
    if (u(p++) !== 255) return null;
    while (p < n && u(p) === 255) p++;
    if (p >= n) return null;
    const mark = u(p++);
    if (mark === 217) {
      if (!frame || !scan || !qt || !ht || p !== n) return null;
      return clean.concat(bytes.slice(start, p));
    }
    if (p + 1 >= n) return null;
    const len = (u(p) << 8) | u(p + 1), end = p + len;
    if (len < 2 || end > n) return null;
    const metadata = (mark >= 224 && mark <= 239) || mark === 254;
    if (mark === 192 || mark === 194) {
      comps = u(p + 7);
      if (frame || len < 11 || u(p + 2) !== 8 || (comps !== 1 && comps !== 3) || len !== 8 + 3 * comps) return null;
      const h = (u(p + 3) << 8) | u(p + 4), w = (u(p + 5) << 8) | u(p + 6);
      if (!w || !h || w > AVATAR_MAX_SIDE_ || h > AVATAR_MAX_SIDE_) return null;
      frame = true;
    } else if (mark === 219) {
      if (len < 67) return null;
      qt = true;
    } else if (mark === 196) {
      if (len < 19) return null;
      ht = true;
    } else if (mark === 221) {
      if (len !== 4) return null;
    } else if (mark === 218) {
      const nscan = u(p + 2);
      if (!frame || !qt || !ht || !nscan || nscan > comps || len !== 6 + 2 * nscan) return null;
      scan = true;
    } else if (!metadata) return null;
    if (!metadata) for (let i = start; i < end; i++) clean.push(bytes[i]);
    p = end;
    if (mark !== 218) continue;
    const dataStart = p;
    while (p < n) {
      if (u(p) !== 255) { p++; continue; }
      let next = p + 1;
      while (next < n && u(next) === 255) next++;
      if (next >= n) return null;
      const marker = u(next);
      if (marker === 0 || (marker >= 208 && marker <= 215)) { p = next + 1; continue; }
      break;
    }
    if (p === dataStart) return null;
    for (let i = dataStart; i < p; i++) clean.push(bytes[i]);
  }
  return null; // No end-of-image marker, or trailing data could not be validated.
}
function avatarDecode_(value) {
  const maxB64 = Math.ceil(AVATAR_MAX_BYTES_ / 3) * 4;
  if (typeof value !== 'string' || !value || value.length > maxB64 || value.length % 4 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) return null;
  try {
    const bytes = Utilities.base64Decode(value);
    return Utilities.base64Encode(bytes) === value ? avatarJpeg_(bytes) : null;
  } catch (e) { return null; }
}
function avatarPrivateFile_(file, key, verifySharing) {
  const prefix = AVATAR_FILE_PREFIX_ + key + '-';
  const name = file.getName();
  if (file.isTrashed() || !name.startsWith(prefix) || !/^[a-f0-9-]{36}\.jpg$/i.test(name.slice(prefix.length))) return false;
  const owner = file.getOwner(), identity = String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
  const owned = owner ? String(owner.getEmail() || '').toLowerCase() : '';
  if (!identity || !owned || identity !== owned || file.getMimeType() !== 'image/jpeg') return false;
  if (!verifySharing) return true;
  if (file.getSharingAccess() !== DriveApp.Access.PRIVATE) return false;
  return file.getEditors().concat(file.getViewers()).every(function (user) {
    return String(user.getEmail() || '').toLowerCase() === owned;
  });
}
function avatarRead_(props, key) {
  const fileId = props.getProperty(AVATAR_POINTER_PREFIX_ + key);
  if (!fileId) return '';
  try {
    const file = DriveApp.getFileById(fileId);
    if (!avatarPrivateFile_(file, key, true) || file.getSize() > AVATAR_MAX_BYTES_) return '';
    const bytes = avatarJpeg_(file.getBlob().getBytes());
    return bytes ? Utilities.base64Encode(bytes) : '';
  } catch (e) { return ''; } // Missing / externally changed / unexpectedly shared: no image is disclosed.
}
// Missing is authoritative only when the authenticated user's pointer is absent.
function avatarStatus_(props,key) {
  const hasAvatar=!!props.getProperty(AVATAR_POINTER_PREFIX_+key);
  const avatar=hasAvatar?avatarRead_(props,key):'';
  return {ok:true,key:key,avatar:avatar,hasAvatar:hasAvatar,missing:!hasAvatar,unavailable:hasAvatar&&!avatar};
}
function avatarTrashManaged_(fileId, key) {
  if (!fileId) return true;
  try {
    const file = DriveApp.getFileById(fileId);
    if (file.isTrashed()) return true;
    if (!avatarPrivateFile_(file, key, false)) return false;
    file.setTrashed(true);
    return true;
  } catch (e) { return false; }
}
function avatarSave_(props, key, bytes) {
  const pointer = AVATAR_POINTER_PREFIX_ + key;
  const lock = LockService.getScriptLock();
  lock.waitLock(7000);
  let created = null, active = false;
  try {
    const previous = props.getProperty(pointer);
    const filename = AVATAR_FILE_PREFIX_ + key + '-' + Utilities.getUuid() + '.jpg';
    created = DriveApp.createFile(Utilities.newBlob(bytes, 'image/jpeg', filename));
    if (!avatarPrivateFile_(created, key, true)) return {error:'storage'};
    props.setProperty(pointer, created.getId());
    active = true;
    const result = {ok:true,avatar:Utilities.base64Encode(bytes)};
    if (!avatarTrashManaged_(previous,key)) result.cleanupPending = true;
    return result;
  } finally {
    if (created && !active) { try { created.setTrashed(true); } catch (e) {} }
    lock.releaseLock();
  }
}
function avatarDelete_(props,key) {
  const pointer = AVATAR_POINTER_PREFIX_ + key;
  const lock = LockService.getScriptLock();
  lock.waitLock(7000);
  try {
    const previous = props.getProperty(pointer);
    const removed = avatarTrashManaged_(previous, key);
    props.deleteProperty(pointer);
    return removed ? {ok:true,avatar:''} : {ok:true,avatar:'',cleanupPending:true};
  } finally { lock.releaseLock(); }
}

// v58h2a: system self-service independent of KPI availability.
// Never create a secret or expose a file pointer on a read.
function q34SystemActor_(ss,token){
 if(typeof token!=='string'||!/^[a-f0-9-]{36}$/i.test(token))return {error:'auth'};
 const c={},u=sessionUser_(ss,token,c);
 if(!u||!Array.isArray(c.access)||typeof u.key!=='string'||norm_(u.name)!==u.key)return {error:'auth'};
 const matches=c.access.filter(a=>a.key===u.key);
 if(matches.length!==1||matches[0].reset!==false||u.reset!==false||matches[0].roleTitle!==u.roleTitle||matches[0].manager!==u.manager||matches[0].name!==u.name)return {error:'forbidden'};
 if(!(u.manager===true&&['ТМ','РТТ','УТТ'].includes(u.roleTitle)||u.manager===false&&['СП','ПТТ','НОВИЧОК'].includes(u.roleTitle)))return {error:'forbidden'};
 return {user:u};
}
function q34SystemActorFingerprint_(ctx){
 const u=ctx.user;return JSON.stringify([u.key,u.name,u.roleTitle,u.manager,u.reset,u.row]);
}
function q34AvatarKeyRead_(secret,key){
 if(typeof secret!=='string'||secret.length<32||typeof key!=='string'||!key)return null;
 const bytes=Utilities.computeHmacSha256Signature('super-prodazhnik-avatar-v1:'+key,secret,Utilities.Charset.UTF_8);
 return bytes.slice(0,16).map(b=>('0'+(b&255).toString(16)).slice(-2)).join('');
}
function q34AvatarSelfRead_(props,actor,secret){
 const key=q34AvatarKeyRead_(secret,actor.user.key);
 if(!key)return null;
 const pointer=props.getProperty(AVATAR_POINTER_PREFIX_+key),status=avatarStatus_(props,key);
 if(props.getProperty(AVATAR_POINTER_PREFIX_+key)!==pointer||status.hasAvatar!==!!pointer)return null;
 // pointer stays server-side for repeated read consistency.
 return {pointer:pointer??null,out:{format:'q34-avatar-self-v1',key,avatar:status.avatar,hasAvatar:status.hasAvatar,missing:status.missing,unavailable:status.unavailable}};
}
function q34AvatarSelfRoute_(req){
 try{
  if(req?.action!=='q34_avatar_self_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
  if(Object.keys(req).some(k=>!['action','token'].includes(k)))return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>props.getProperty('Q34_GUEST_ENABLED')==='1'&&props.getProperty('Q34_SYSTEM_ENABLED')==='1';
  if(!enabled())return {error:'feature_disabled'};
  const secret=props.getProperty(AVATAR_SECRET_PROP_);
  if(typeof secret!=='string'||secret.length<32)return {error:'source_unavailable'};
  const valid=()=>enabled()&&props.getProperty(AVATAR_SECRET_PROP_)===secret;
  const ss=ss_(),first=q34SystemActor_(ss,req.token);if(first.error)return {error:first.error};
  const fp=q34SystemActorFingerprint_(first),a=q34AvatarSelfRead_(props,first,secret);
  if(!a)return {error:'source_changed'};
  const second=q34SystemActor_(ss,req.token);if(second.error)return {error:second.error};
  if(q34SystemActorFingerprint_(second)!==fp)return {error:'scope_changed'};if(!valid())return {error:'feature_disabled'};
  const b=q34AvatarSelfRead_(props,second,secret);
  if(!b||JSON.stringify(a)!==JSON.stringify(b))return {error:'source_changed'};
  const last=q34SystemActor_(ss,req.token);if(last.error)return {error:last.error};
  if(q34SystemActorFingerprint_(last)!==fp)return {error:'scope_changed'};if(!valid())return {error:'feature_disabled'};
  return {ok:true,...a.out};
 }catch(e){return {error:'source_unavailable'};}
}


// v58h2b: TM administration of the approved global active roster, no guest grants.
function q34AvatarAdminRoster_(ss,secret){
 const access=readAccessRaw_(ss);
 if(!Array.isArray(access)||access.length>2000)return null;
 const rows=[],keys=new Set(),ids=new Set();
 for(const u of access){
  if(typeof u.key!=='string'||!u.key||norm_(u.name)!==u.key||keys.has(u.key))return null;
  keys.add(u.key);
  if(u.reset!==false)continue;
  if(!(u.manager===true&&['ТМ','РТТ','УТТ'].includes(u.roleTitle)||u.manager===false&&['СП','ПТТ','НОВИЧОК'].includes(u.roleTitle)))return null;
  const key=q34AvatarKeyRead_(secret,u.key);if(!key||ids.has(key))return null;
  ids.add(key);rows.push({key,name:u.name,role:u.roleTitle,account:u.key,row:u.row});
 }
 return rows.sort((a,b)=>a.key.localeCompare(b.key));
}
function q34AvatarTargetRead_(ss,ctx,secret,key){
 const own=q34AvatarKeyRead_(secret,ctx.user.key);
 if(key===undefined||key===own)return {key:own,account:ctx.user.key,own:true,signature:q34SystemActorFingerprint_(ctx)};
 if(ctx.user.roleTitle!=='ТМ'||ctx.user.manager!==true)return {error:'forbidden'};
 if(!avatarValidKey_(key))return {error:'bad_request'};
 const rows=q34AvatarAdminRoster_(ss,secret);if(!rows)return {error:'source_unavailable'};
 const u=rows.find(x=>x.key===key);if(!u)return {error:'not_found'};
 return {key,account:u.account,own:false,signature:JSON.stringify(u)};
}
function q34AvatarAdminRoute_(req){
 try{
  if(!['q34_avatar_admin_get','q34_avatar_admin_list'].includes(req?.action)||typeof req.token!=='string'||!req.token)return {error:'auth'};
  const list=req.action==='q34_avatar_admin_list';
  if(Object.keys(req).some(k=>!['action','token',...(list?[]:['key'])].includes(k))||!list&&!avatarValidKey_(req.key))return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>['Q34_GUEST_ENABLED','Q34_SYSTEM_ENABLED','Q34_AVATAR_ADMIN_ENABLED'].every(k=>props.getProperty(k)==='1');
  if(!enabled())return {error:'feature_disabled'};
  const secret=props.getProperty(AVATAR_SECRET_PROP_);if(typeof secret!=='string'||secret.length<32)return {error:'source_unavailable'};
  const valid=()=>enabled()&&props.getProperty(AVATAR_SECRET_PROP_)===secret,ss=ss_();
  const first=q34SystemActor_(ss,req.token);if(first.error)return {error:first.error};if(first.user.roleTitle!=='ТМ')return {error:'forbidden'};
  const fp=q34SystemActorFingerprint_(first);
  const read=ctx=>{
   if(list){const rows=q34AvatarAdminRoster_(ss,secret);return rows?{rows,out:{format:'q34-avatar-admin-list-v1',users:rows.map(r=>({key:r.key,name:r.name,role:r.role}))}}:null;}
   const target=q34AvatarTargetRead_(ss,ctx,secret,req.key);if(target.error)return target;
   const pointer=props.getProperty(AVATAR_POINTER_PREFIX_+target.key),status=avatarStatus_(props,target.key);
   if(props.getProperty(AVATAR_POINTER_PREFIX_+target.key)!==pointer||status.hasAvatar!==!!pointer)return null;
   return {target,pointer,out:{format:'q34-avatar-admin-get-v1',key:target.key,avatar:status.avatar,hasAvatar:status.hasAvatar,missing:status.missing,unavailable:status.unavailable}};
  };
  const a=read(first);if(!a)return {error:'source_unavailable'};if(a.error)return {error:a.error};
  const second=q34SystemActor_(ss,req.token);if(second.error)return {error:second.error};
  if(q34SystemActorFingerprint_(second)!==fp)return {error:'scope_changed'};if(!valid())return {error:'feature_disabled'};
  const b=read(second);if(!b||JSON.stringify(a)!==JSON.stringify(b))return {error:'source_changed'};
  const last=q34SystemActor_(ss,req.token);if(last.error)return {error:last.error};
  if(q34SystemActorFingerprint_(last)!==fp)return {error:'scope_changed'};if(!valid())return {error:'feature_disabled'};
  return {ok:true,...a.out};
 }catch(e){return {error:'source_unavailable'};}
}
function q34AvatarWriteRoute_(req){
 let lock=null,locked=false,created=null,committed=false,attempted=false;
 try{
  if(!['q34_avatar_set','q34_avatar_delete'].includes(req?.action)||typeof req.token!=='string'||!req.token)return {error:'auth'};
  const save=req.action==='q34_avatar_set';
  if(Object.keys(req).some(k=>!['action','token','key',...(save?['avatar']:[])].includes(k))||req.key!==undefined&&!avatarValidKey_(req.key))return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>['Q34_GUEST_ENABLED','Q34_SYSTEM_ENABLED','Q34_AVATAR_WRITE_ENABLED'].every(k=>props.getProperty(k)==='1');
  if(!enabled())return {error:'feature_disabled'};
  const secret=props.getProperty(AVATAR_SECRET_PROP_);if(typeof secret!=='string'||secret.length<32)return {error:'source_unavailable'};
  const ss=ss_(),first=q34SystemActor_(ss,req.token);if(first.error)return {error:first.error};
  const target=q34AvatarTargetRead_(ss,first,secret,req.key);if(target.error)return {error:target.error};
  const valid=()=>enabled()&&props.getProperty(AVATAR_SECRET_PROP_)===secret&&(target.own||props.getProperty('Q34_AVATAR_ADMIN_ENABLED')==='1');
  if(!valid())return {error:'feature_disabled'};
  const bytes=save?avatarDecode_(req.avatar):null;if(save&&!bytes)return {error:'bad_image'};
  const fp=q34SystemActorFingerprint_(first),pointer=AVATAR_POINTER_PREFIX_+target.key;
  const check=()=>{
   const actor=q34SystemActor_(ss,req.token);if(actor.error)return actor;
   if(q34SystemActorFingerprint_(actor)!==fp)return {error:'scope_changed'};if(!valid())return {error:'feature_disabled'};
   const next=q34AvatarTargetRead_(ss,actor,secret,req.key);
   if(next.error||JSON.stringify(next)!==JSON.stringify(target))return {error:'scope_changed'};
   return {ok:true};
  };
  lock=LockService.getScriptLock();locked=lock.tryLock(7000);if(!locked)return {error:'busy'};
  const second=check();if(second.error)return second;
  const previous=props.getProperty(pointer);
  if(save){
   const filename=AVATAR_FILE_PREFIX_+target.key+'-'+Utilities.getUuid()+'.jpg';
   created=DriveApp.createFile(Utilities.newBlob(bytes,'image/jpeg',filename));
   if(!avatarPrivateFile_(created,target.key,true))return {error:'storage'};
  }
  const last=check();if(last.error)return last;
  if(props.getProperty(pointer)!==previous)return {error:'source_changed'};
  // Do not call legacy save/delete: they acquire the same ScriptLock again.
  attempted=true;
  if(save)props.setProperty(pointer,created.getId());else props.deleteProperty(pointer);
  if(props.getProperty(pointer)!==(save?created.getId():null))return {error:'write_unconfirmed'};
  committed=true;
  const cleanup=previous&&(!save||previous!==created.getId())?!avatarTrashManaged_(previous,target.key):false;
  return {ok:true,key:target.key,own:target.own,hasAvatar:save,cleanupPending:!!cleanup};
 }catch(e){return {error:attempted?'write_unconfirmed':'storage'};}
 finally{
  // If pointer mutation has an unknown outcome, retain the private file rather
  // than risk deleting the active photo. Reconciliation is a separate task.
  if(created&&!committed&&!attempted)try{created.setTrashed(true);}catch(e){}
  if(locked)try{lock.releaseLock();}catch(e){}
 }
}


// v58h2c: only participants of the fresh authorized rating, never the global roster.
function q34RatingAvatarSelection_(rating,access,names,secret){
 if(rating?.format!=='q34-rating-v1'||rating.period!=='2026-12'||rating.sourceStatus!=='partial_observed'||!Array.isArray(rating.nominations)||rating.nominations.map(x=>x.id).join('|')!=='all|smart|acc|screen|serv|ins|sim'||!Array.isArray(access))return null;
 const eligible=new Set(),users=new Map(),duplicates=new Set();
 for(const nom of rating.nominations){
  if(!Array.isArray(nom.rows))return null;
  for(const row of nom.rows){
   if(typeof row.name!=='string'||!row.name.trim()||!Number.isSafeInteger(row.place)||row.place<1||!Number.isFinite(row.score))return null;
   eligible.add(row.name);
  }
 }
 for(const u of access){
  if(!u.key||norm_(u.name)!==u.key)return null;
  if(users.has(u.key))duplicates.add(u.key);
  users.set(u.key,u);
 }
 const out=[],ids=new Set();
 for(const name of names){
  if(!eligible.has(name))return {error:'forbidden'};
  const k=norm_(name),u=users.get(k);
  if(!u||duplicates.has(k)||u.name!==name||u.reset!==false||u.manager!==false||!['СП','ПТТ','НОВИЧОК'].includes(u.roleTitle))return {error:'forbidden'};
  const key=q34AvatarKeyRead_(secret,k);
  if(!key||ids.has(key))return null;
  ids.add(key);out.push({name,key,account:k,role:u.roleTitle,row:u.row});
 }
 return {rows:out};
}
function q34RatingAvatarRead_(ss,props,token,names,secret){
 const rating=q34DataRoute_({action:'q34_rating_get',token});
 if(rating?.error)return {error:rating.error};
 const selected=q34RatingAvatarSelection_(rating,readAccessRaw_(ss),names,secret);
 if(!selected)return null;if(selected.error)return selected;
 const entries=[];
 for(const r of selected.rows){
  const pointer=props.getProperty(AVATAR_POINTER_PREFIX_+r.key),status=avatarStatus_(props,r.key);
  if(props.getProperty(AVATAR_POINTER_PREFIX_+r.key)!==pointer||status.hasAvatar!==!!pointer)return null;
  entries.push({name:r.name,key:r.key,pointer,avatar:status.avatar,hasAvatar:status.hasAvatar,missing:status.missing,unavailable:status.unavailable});
 }
 return {rating,selection:selected.rows,entries};
}
function q34RatingAvatarRoute_(req){
 try{
  if(req?.action!=='q34_avatar_rating_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
  if(Object.keys(req).some(k=>!['action','token','names'].includes(k))||!Array.isArray(req.names)||!req.names.length||req.names.length>AVATAR_BATCH_LIMIT_||new Set(req.names).size!==req.names.length||req.names.some(n=>typeof n!=='string'||!n.trim()||n!==n.trim()||n.length>160))return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>['Q34_GUEST_ENABLED','Q34_SYSTEM_ENABLED','Q34_AVATAR_RATING_ENABLED'].every(k=>props.getProperty(k)==='1');
  if(!enabled())return {error:'feature_disabled'};
  const secret=props.getProperty(AVATAR_SECRET_PROP_);if(typeof secret!=='string'||secret.length<32)return {error:'source_unavailable'};
  const valid=()=>enabled()&&props.getProperty(AVATAR_SECRET_PROP_)===secret,ss=ss_();
  const first=q34SystemActor_(ss,req.token);if(first.error)return {error:first.error};if(first.user.roleTitle!=='ТМ')return {error:'forbidden'};
  const fp=q34SystemActorFingerprint_(first);
  const a=q34RatingAvatarRead_(ss,props,req.token,req.names,secret);if(!a)return {error:'source_unavailable'};if(a.error)return {error:a.error};
  const second=q34SystemActor_(ss,req.token);if(second.error)return {error:second.error};
  if(q34SystemActorFingerprint_(second)!==fp)return {error:'scope_changed'};if(!valid())return {error:'feature_disabled'};
  const b=q34RatingAvatarRead_(ss,props,req.token,req.names,secret);
  if(!b||JSON.stringify(a)!==JSON.stringify(b))return {error:'source_changed'};
  const last=q34SystemActor_(ss,req.token);if(last.error)return {error:last.error};
  if(q34SystemActorFingerprint_(last)!==fp)return {error:'scope_changed'};if(!valid())return {error:'feature_disabled'};
  const final=q34RatingAvatarSelection_(b.rating,readAccessRaw_(ss),req.names,secret);
  if(!final||final.error||JSON.stringify(final.rows)!==JSON.stringify(b.selection))return {error:'scope_changed'};
  return {ok:true,format:'q34-avatar-rating-v1',period:b.rating.period,provisional:true,avatars:b.entries.map(({pointer,...entry})=>entry)};
 }catch(e){return {error:'source_unavailable'};}
}

function avatarRequest_(req) {
  try {
    const ctx = avatarActor_(req);
    if (!ctx) return {error:'auth'};
    const props = PropertiesService.getScriptProperties();
    if (req.action === 'avatar_self') return avatarStatus_(props,avatarKey_(ctx.actor.key));
    if (req.action === 'avatar_admin') {
      if (!ctx.tm) return {error:'forbidden'};
      const users = ctx.access.map(function (u) { return {key:avatarKey_(u.key),name:u.name,role:u.roleTitle}; });
      users.sort(function (a,b) { return a.name.localeCompare(b.name,'ru'); });
      return {ok:true,users:users};
    }
    if (req.action === 'avatar_list') {
      if (ctx.actor.manager) return {error:'forbidden'};
      if (!Array.isArray(req.keys) || req.keys.length > AVATAR_BATCH_LIMIT_ || req.keys.some(function (k) { return !avatarValidKey_(k); })) return {error:'bad_request'};
      const keys = avatarListKeys_(ctx);
      if (!keys) return {error:'forbidden'};
      const avatars = Object.create(null);
      new Set(req.keys).forEach(function (key) {
        if (!keys.has(key)) return;
        const photo = avatarRead_(props,key);
        if (photo) avatars[key] = photo;
      });
      return {ok:true,avatars:avatars};
    }
    const target = avatarTarget_(ctx,req,req.action === 'avatar_admin_get');
    if (target.error) return target;
    if (req.action === 'avatar_admin_get') return avatarStatus_(props,target.key);
    if (req.action === 'avatar_delete') return Object.assign(avatarDelete_(props,target.key),{key:target.key,own:target.key===avatarKey_(ctx.actor.key)});
    if (req.action === 'avatar_set') {
      const bytes = avatarDecode_(req.avatar);
      if(!bytes)return {error:'bad_image'};
      const saved=avatarSave_(props,target.key,bytes);
      return saved.ok?Object.assign(saved,{key:target.key,own:target.key===avatarKey_(ctx.actor.key)}):saved;
    }
    return {error:'bad_request'};
  } catch (e) { return {error:'storage'}; } // Never include tokens, Drive IDs, or Google error descriptions in replies.
}

/* ---------- Выпуск сайта: одна запись после подтверждения обоих развертываний ---------- */
const ACTIVE_RELEASE_NOTICE_ = {
  id: 'report-controls-kpi-forecast-2026-12-07',
  backend: 'receipt-quality-2026-12-06-1-avatars1-tmbonus1-rating2-analytics1-notice1',
  releaseDate: '2026-12-07',
  title: 'Обновление отчётов и прогноза продаж',
  text: 'В отчётах обновили кнопки и переходы. В «Аналитике» прогноз продаж теперь использует месяц из текущего KPI ОСС.',
  bell: 'Новые кнопки отчётов и прогноз по текущему KPI ОСС. Подробнее в новостях.',
  site: 'https://milllumi.github.io/super-prodazhnik/',
  backendUrl: 'https://script.google.com/macros/s/AKfycbzf7A-i9hWjho_MNtfu8a5rFwUgpDcxjmmAHaTbRq7_5JidXJf2VAIT9Lex4Nces0yW/exec',
  pushApp: '330588fe-17f0-459d-80bf-36d95f9b9cb3'
};
const RELEASE_NOTICE_WINDOW_ = 48 * 60 * 60 * 1000;
const RELEASE_NOTICE_ATTEMPTS_ = 6;
const RELEASE_NOTICE_UUID_ = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function releaseNoticeState_(props, release) {
  const raw = props.getProperty('release:notice:v1:' + release.id);
  if (!raw) return null;
  try {
    const s = JSON.parse(raw);
    if (!s || !RELEASE_NOTICE_UUID_.test(s.uid) || !Number.isInteger(s.attempts) || s.attempts < 0 ||
        !Number.isFinite(s.next) || typeof s.push !== 'string') return {corrupt:true};
    return s;
  } catch (e) { return {corrupt:true}; }
}
function releaseNoticeSave_(props, release, state) {
  props.setProperty('release:notice:v1:' + release.id, JSON.stringify(state));
}
function releaseNoticeResult_(release, state, phase) {
  return {release:release.id, phase:phase, news:!!(state && state.news), bell:!!(state && state.bell),
    push:state && state.push || 'not_started', attempts:state && state.attempts || 0,
    providerCode:state && state.code || null, recipients:state && state.recipients != null ? state.recipients : null};
}
function releaseNoticeWindow_(release, ms) {
  const start = Date.parse(release.releaseDate + 'T00:00:00Z');
  return Number.isFinite(start) && ms >= start && ms < start + RELEASE_NOTICE_WINDOW_;
}
function releaseNoticeJson_(url) {
  const response = UrlFetchApp.fetch(url, {method:'get', muteHttpExceptions:true, headers:{'Cache-Control':'no-cache'}});
  if (response.getResponseCode() !== 200) return null;
  const raw = response.getContentText();
  if (!raw || raw.length > 2000) return null;
  return JSON.parse(raw);
}
function releaseNoticeLive_(release, now) {
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(release.backendUrl)) return 'backend_url';
  const suffix = '&check=' + String(now);
  try {
    const pages = releaseNoticeJson_(release.site + 'release-notice.json?announcement=' + encodeURIComponent(release.id) + suffix);
    if (!pages || pages.announcement !== release.id || pages.backend !== release.backend || pages.releaseDate !== release.releaseDate) return 'waiting_pages';
  } catch (e) { return 'waiting_pages'; }
  try {
    const gas = releaseNoticeJson_(release.backendUrl + '?release=1' + suffix);
    if (!gas || gas.release !== release.backend) return 'waiting_backend';
  } catch (e) { return 'waiting_backend'; }
  return 'live';
}
function releaseNoticeRow_(sheet, id) {
  if (!sheet || sheet.getLastRow() <= 1) return null;
  const match = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1)
    .createTextFinder(id).matchEntireCell(true).matchCase(true).useRegularExpression(false).findNext();
  return match ? match.getRow() : null;
}
function releaseNoticeQueue_(ss, props, release, state, now) {
  const id = 'rel-' + release.id, pub = newsSheet_(ss), bell = notifSheet_(ss);
  if (!state) {
    // Following an operator reset, do not send another push if this release already has a record.
    const exists = !!releaseNoticeRow_(pub,id) || !!releaseNoticeRow_(bell,id);
    state = {uid:Utilities.getUuid(), attempts:0, next:0, push:exists?'already_queued':'pending', news:false, bell:false};
    releaseNoticeSave_(props,release,state); // The provider idempotency UUID survives all retries and interruptions.
  }
  if (!state.news) {
    if (!releaseNoticeRow_(pub,id)) {
      const dt = Utilities.formatDate(new Date(now), 'Europe/Moscow', 'dd.MM.yyyy HH:mm');
      pub.getRange(pub.getLastRow()+1,1,1,9).setNumberFormat('@')
        .setValues([[id,dt,'SUPER PROдажник','Обновление',safeCell_(release.title),safeCell_(release.text),ST_PUB,'авто','']]);
      SpreadsheetApp.flush();
    }
    newsDrop_();
    state.news = true;
    releaseNoticeSave_(props,release,state);
  }
  if (!state.bell) {
    if (!releaseNoticeRow_(bell,id)) {
      bell.getRange(bell.getLastRow()+1,1,1,7).setNumberFormat('@')
        .setValues([[id,new Date(now).toISOString(),'*','release',safeCell_(release.title),safeCell_(release.bell),'news']]);
      SpreadsheetApp.flush();
    }
    cacheDrop_('notif:rows');
    cacheDrop_('release:bell:'+release.id);
    state.bell = true;
    releaseNoticeSave_(props,release,state);
  }
  return state;
}
function releaseNoticeConfig_(props, release) {
  const fallback = (typeof PUSH_CFG_ !== 'undefined' && PUSH_CFG_) || {};
  const app = String(props.getProperty('ONESIGNAL_APP_ID') || fallback.appId || '').trim();
  const api = String(props.getProperty('ONESIGNAL_API_KEY') || fallback.apiKey || '').trim();
  if (!api || !RELEASE_NOTICE_UUID_.test(app)) return {er:'configuration_missing'};
  if (app.toLowerCase() !== release.pushApp.toLowerCase()) return {er:'configuration_mismatch'};
  return {app:app,api:api};
}
function releaseNoticeAudience_(ss) {
  const access = readAccessRaw_(ss), count = Object.create(null);
  access.forEach(function (a) { if (a.key) count[a.key] = (count[a.key] || 0) + 1; });
  return access.filter(function (a) { return a.key && count[a.key] === 1 && !a.reset; }).map(function (a) { return a.key; });
}
function releaseNoticePush_(release, state, config, audience) {
  if (!audience.length) return {phase:'no_recipients',code:null,recipients:0};
  if (audience.length > 20000) return {phase:'audience_limit',code:null};
  try {
    const payload = {
      app_id:config.app, target_channel:'push', isAnyWeb:true,
      include_aliases:{external_id:audience},
      headings:{en:release.title,ru:release.title}, contents:{en:release.bell,ru:release.bell},
      url:release.site,
      ttl:86400, idempotency_key:state.uid
    };
    const res = UrlFetchApp.fetch('https://api.onesignal.com/notifications?c=push', {
      method:'post', contentType:'application/json', headers:{Authorization:'Key '+config.api},
      payload:JSON.stringify(payload), muteHttpExceptions:true, followRedirects:false
    });
    const http = res.getResponseCode();
    if (http === 200 || http === 201) {
      let body;
      try { body = JSON.parse(res.getContentText()); } catch (e) { return {phase:'retry',code:http}; }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return {phase:'retry',code:http};
      if (!body.id) return {phase:'no_recipients',code:http,recipients:0};
      if (!RELEASE_NOTICE_UUID_.test(body.id)) return {phase:'retry',code:http};
      return {phase:'accepted',code:http,providerId:body.id,
        recipients:Number.isInteger(body.recipients)&&body.recipients>=0?body.recipients:null};
    }
    if (http === 429 || http >= 500) {
      const heads = res.getAllHeaders(), retry = Number(heads['Retry-After'] || heads['retry-after'] || 0);
      return {phase:'retry',code:http,delay:Number.isFinite(retry)&&retry>0?Math.min(retry,86400)*1000:0};
    }
    return {phase:http===401||http===403?'provider_auth':'provider_rejected',code:http};
  } catch (e) { return {phase:'retry',code:null}; } // Do not store or log responses, target IDs, or the API key.
}
function releaseNoticeTerminal_(state) {
  return state && state.news && state.bell &&
    ['accepted','no_recipients','already_queued','audience_limit','provider_auth','provider_rejected','retry_exhausted'].indexOf(state.push) >= 0;
}
function releaseNoticeWork_(ss, release, now) {
  const props = PropertiesService.getScriptProperties();
  let state = releaseNoticeState_(props, release), cfg;
  if (state && state.corrupt) return releaseNoticeResult_(release,null,'damaged_state');
  if (releaseNoticeTerminal_(state)) return releaseNoticeResult_(release,state,'done');
  if (!releaseNoticeWindow_(release,now)) return releaseNoticeResult_(release,state,'outside_window');
  if (state && state.news && state.bell && state.next > now) return releaseNoticeResult_(release,state,'waiting_retry');
  const live = releaseNoticeLive_(release,now);
  if (live !== 'live') return releaseNoticeResult_(release,state,live);

  // Short lock protects Sheets + durable attempt reservation; remote push is never inside this lock.
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(5000)) return releaseNoticeResult_(release,state,'busy');
  try {
    state=releaseNoticeState_(props,release);
    if (state && state.corrupt) return releaseNoticeResult_(release,null,'damaged_state');
    if (releaseNoticeTerminal_(state)) return releaseNoticeResult_(release,state,'done');
    state=releaseNoticeQueue_(ss,props,release,state,now);
    if (releaseNoticeTerminal_(state)) return releaseNoticeResult_(release,state,'done');
    if (state.next > now) return releaseNoticeResult_(release,state,'waiting_retry');
    cfg=releaseNoticeConfig_(props,release);
    if (cfg.er) {
      state.push=cfg.er; state.next=now+1800000;
      releaseNoticeSave_(props,release,state);
      return releaseNoticeResult_(release,state,'in_app_ready');
    }
    if (state.attempts >= RELEASE_NOTICE_ATTEMPTS_) {
      state.push='retry_exhausted'; state.next=0;
      releaseNoticeSave_(props,release,state);
      return releaseNoticeResult_(release,state,'done');
    }
    state.attempts++; state.push='sending'; state.next=now+600000;
    releaseNoticeSave_(props,release,state);
  } finally { lock.releaseLock(); }

  let outcome;
  try { outcome=releaseNoticePush_(release,state,cfg,releaseNoticeAudience_(ss)); }
  catch (e) { outcome={phase:'retry', code:null}; }
  if (!lock.tryLock(5000)) return releaseNoticeResult_(release,state,'saving_later');
  try {
    const current=releaseNoticeState_(props,release);
    if (!current || current.corrupt || current.uid !== state.uid || current.attempts !== state.attempts || current.push !== 'sending')
      return releaseNoticeResult_(release,current,'state_changed');
    current.push=outcome.phase;
    current.code=outcome.code || null;
    if (outcome.recipients != null) current.recipients=outcome.recipients;
    if (outcome.providerId) current.providerId=outcome.providerId;
    if (outcome.phase==='retry') {
      const backoff=Math.min(3600000,300000*Math.pow(2,current.attempts-1));
      current.next=now+Math.max(backoff,outcome.delay||0);
    } else current.next=0;
    releaseNoticeSave_(props,release,current);
    return releaseNoticeResult_(release,current,releaseNoticeTerminal_(current)?'done':'retry_scheduled');
  } finally {lock.releaseLock();}
}
// Editor-only. Safe to run manually: both public markers and the release window are checked first.
function runReleaseNoticeWorker() {
  let out;
  try { out=releaseNoticeWork_(ss_(),ACTIVE_RELEASE_NOTICE_,Date.now()); }
  catch (e) { out=releaseNoticeResult_(ACTIVE_RELEASE_NOTICE_,null,'storage_retry'); }
  Logger.log(JSON.stringify(out));
  return out;
}
function releaseNoticeTimer_(event) {
  if (event && event.triggerUid) runReleaseNoticeWorker();
}
// Install once. Does not publish or send anything by itself.
function installReleaseNoticeTrigger() {
  const found=ScriptApp.getProjectTriggers().filter(function (t) {return t.getHandlerFunction()==='releaseNoticeTimer_';});
  if (found.length) found.slice(1).forEach(function (t) {ScriptApp.deleteTrigger(t);});
  else ScriptApp.newTrigger('releaseNoticeTimer_').timeBased().everyMinutes(5).create();
}
// Read-only editor status; never includes secrets, employee aliases or the provider's raw response.
function releaseNoticeStatus() {
  const props=PropertiesService.getScriptProperties(), r=ACTIVE_RELEASE_NOTICE_, s=releaseNoticeState_(props,r);
  const out=releaseNoticeResult_(r,s,s&&s.corrupt?'damaged_state':releaseNoticeTerminal_(s)?'done':releaseNoticeWindow_(r,Date.now())?'waiting':'outside_window');
  out.configuration=releaseNoticeConfig_(props,r).er||'configured';
  out.trigger=ScriptApp.getProjectTriggers().some(function (t) {return t.getHandlerFunction()==='releaseNoticeTimer_';});
  Logger.log(JSON.stringify(out));
  return out;
}

// Keep the current announcement accessible even when many private notifications fill the global tail.
function releaseNoticeBell_(ss, limit) {
  const id = 'rel-' + ACTIVE_RELEASE_NOTICE_.id;
  const item = cached_('release:bell:'+ACTIVE_RELEASE_NOTICE_.id,60,function () {
    const sh=ss.getSheetByName(NOTIF_SHEET), row=releaseNoticeRow_(sh,id);
    if (!row) return null;
    const r=sh.getRange(row,1,1,7).getValues()[0];
    if (String(r[2]) !== '*' || String(r[3]) !== 'release') return null;
    return {id:id,t:r[1] instanceof Date?r[1].toISOString():String(r[1]),kind:'release',
      title:String(r[4]),text:String(r[5]),tab:'news'};
  });
  return item && item.t >= limit ? item : null;
}

/* Контроль допродаж — независимая выборка полных чеков. */
// Accept legacy keys during cached-client rollover; the current form offers only these first three.
const RECEIPT_DASH_REASONS_ = ['promoUnaware','promoForgot','refuse','stock','terms','notOffered','other'];
function receiptDashEnsureColumns_(sh) {
  const idx=11, head=ATT_COM_HEAD.slice(10);
  if (sh.getMaxColumns()<13) sh.insertColumnsAfter(sh.getMaxColumns(),13-sh.getMaxColumns());
  const range=sh.getRange(1,idx,1,head.length), values=range.getDisplayValues()[0];
  if (values.some(function (v,i) { return v && v!==head[i]; })) throw new Error('receipt_review_headers');
  if (values.some(function (v) { return !v; })) range.setValues([head]);
}
function receiptDashType_(r) {
  const n=norm_(r.n), g=norm_(r.g);
  if (/кнопочн|feature phone/.test(n) || /^кнопочн/.test(g)) return 'key';
  if (/смартфон|\biphone\b/.test(n) || g==='смартфоны') return 'smart';
  return 'unknown';
}
function receiptDashDate_(str) {
  const m=/^(\d\d)\.(\d\d)\.(\d{4})$/.exec(str);
  if (!m) return '';
  const iso=m[3]+'-'+m[2]+'-'+m[1], time=new Date(iso+'T00:00:00Z');
  return isNaN(time.getTime()) || time.toISOString().slice(0,10)!==iso ? '' : iso;
}
function receiptDashStatus_(comment) {
  if (!comment) return 'pending';
  if (!comment.ok) return 'review';
  return ['closed','violation'].indexOf(comment.decision)>=0 ? comment.decision : 'legacy';
}
function receiptDashSeller_(ss,u,ch) {
  const data=salesRows_(ss), shop=norm_(ch.s), people=new Set();
  (data.rows||[]).forEach(function(r) {
    if(r.c===ch.c && norm_(r.s)===shop && r.d===ch.d && r.q>0 && attTaskPhone_(r)) people.add(norm_(r.e));
  });
  return people.size===1 && !!attTaskPerson_(readAccessRaw_(ss),Array.from(people)[0],false);
}
function receiptDashRollup_(rows, shops, allowedTasks, access, comments) {
  const all=new Map(), buckets=new Map(), byId=new Map(), names=new Map();
  allowedTasks.forEach(function (c) { byId.set(attTaskKey_(c.c,norm_(c.s),c.d),c); });
  rows.forEach(function (r) {
    const shop=norm_(r.s), day=receiptDashDate_(r.d);
    if (!shops.has(shop)||!r.c||!day||(!(r.q>0)&&!(r.q>=0&&r.k>0))) return;
    const k=attTaskKey_(r.c,shop,r.d);
    if (!all.has(k)) all.set(k,{shop:shop,day:day,parts:new Set(),id:attTaskKey_(r.c,r.s,r.d),people:new Set()});
    const z=all.get(k);
    if (!(r.q>0)||!attTaskPhone_(r)) return;
    z.parts.add(receiptDashType_(r));
    z.people.add(norm_(r.e));
  });
  const result=[];
  all.forEach(function (z,keyId) {
    if (!z.parts.size) return;
    const type=z.parts.size>1?'mixed':Array.from(z.parts)[0];
    const key=JSON.stringify([z.shop,z.day,type]);
    if (!buckets.has(key)) buckets.set(key,{s:z.shop,d:z.day,t:type,n:0});
    buckets.get(key).n++;
    const c=byId.get(keyId);
    if (!c) return;
    const cm=comments[c.id] || (comments[c.c]&&attTaskCommentMatch_(c,c.c,comments[c.c].s)?comments[c.c]:null);
    const sellerName=z.people.size===1 ? Array.from(z.people)[0] : '';
    if (sellerName && !names.has(sellerName)) names.set(sellerName,attTaskPerson_(access,sellerName,false));
    const seller=names.get(sellerName);
    result.push(Object.assign({},c,{sKey:z.shop,iso:z.day,type:type,status:receiptDashStatus_(cm),reason:cm&&cm.reason||'',promo:'unknown',
      employeeKey:seller?seller.key:'',employeeName:seller?seller.name:'',legacy:undefined,rawUnique:undefined,comment:cm||null}));
  });
  return {counts:Array.from(buckets.values()),checks:result};
}
function receiptDashReport_(req) {
  const ss=ss_(), auth={}, u=sessionUser_(ss,req.token,auth);
  if (!u) return {error:'auth'};
  if (!/^(ТМ|РТТ|УТТ)$/.test(u.roleTitle)) return {error:'forbidden'};
  const access=auth.access||readAccessRaw_(ss), own=attTaskPerson_(access,u.name||u.key,false);
  if (!own || own.key!==u.key || own.roleTitle!==u.roleTitle) return {error:'forbidden'};
  const bindings=attTaskBindings_(ss,access,true), shops=bindings.allowed.get(u.key)||new Set();
  if (!shops.size) return {error:'no_bindings'};
  const data=salesRows_(ss);
  if (!data || data.missing) return {error:'missing'};
  const catalog=Object.keys(readSalonSheet_(ss).salons||{}), labels=new Map(catalog.map(function (s) { return [norm_(s),s]; }));
  const people=new Map(access.map(function (p) { return [p.key,p]; }));
  const all=(data.rows||[]).concat(data.unnamed||[]);
  const latest=all.reduce(function (a,r) { const d=receiptDashDate_(r.d); return d>a?d:a; },'');
  if (!latest) return {error:'missing'};
  const date=new Date(latest+'T00:00:00Z');
  const first=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()-2,1)).toISOString().slice(0,10);
  const rows=all.filter(function (r) { const d=receiptDashDate_(r.d); return shops.has(norm_(r.s))&&d>=first; });
  rows.forEach(function (r) { const k=norm_(r.s); if (!labels.has(k)) labels.set(k,r.s); });
  const taskAccess={scope:'tt',shops:shops,access:access};
  // Legacy receipt keys must be reconciled over the whole source footprint, not the restricted date window.
  const allowedTasks=attTaskChecks_(all,u,taskAccess).filter(function (c) { return receiptDashDate_(c.d)>=first; });
  const raw=ss.getSheetByName(CONFIG.SHEET_ATT_COM);
  // A read-only report never creates the comments sheet.
  const comments=raw&&allowedTasks.length?attComAll_(ss):Object.create(null);
  const report=receiptDashRollup_(rows,shops,allowedTasks,access,comments);
  const allowed=Array.from(shops).map(function (k) {
    const managers=u.roleTitle==='ТМ' ? (bindings.managerByShop.get(k)||[]).map(function (id) { const m=people.get(id); return m?{id:m.key,n:m.name,role:m.roleTitle}:null; }).filter(Boolean) : [];
    return {id:k,n:labels.get(k)||k,managers:managers};
  });
  return Object.assign({version:1,role:u.roleTitle,salons:allowed,first:first,latest:latest,promoSource:false},report);
}


// v59h2b1e: private audit only, no route or serving permission.
function q34ManagementBuildPair_(first,second,scope){
const ids=['phones','acc','serv','sim','ins'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const norm=x=>String(x??'').toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
const finite=Number.isFinite,blank=x=>x===null||x===undefined||x==='';
const near=(a,b)=>finite(a)&&finite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
const sh=['Группа','Номенклатура','Характеристика','ТМ','Торговая точка','Продавец','Номер чека','Дата время чека','Тип оплаты','Количество','Сумма'];
const ph=['Регион','ТМ','Бренд','Зона','Салон','SIM-карты итого за вычетом некорр ПД','SIM-карты 1 декада','SIM-карты 2 декада','Телефоны','Аксесс','Защита экрана шт','Носим электроника руб','Услуги','Страховки'];
const specs={phones:[1,8,0,'телефоны'],acc:[4,9,36,'аксессуары'],serv:[7,12,72,'услуги'],sim:[13,5,108,'сим'],ins:[10,13,144,'страховки']};
const plain=o=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const grid=(a,w,max)=>Array.isArray(a)&&a.length<=max&&Array.from(a).every(r=>Array.isArray(r)&&r.length<=w&&Array.from(r).every(v=>blank(v)||typeof v==='string'||finite(v)));
const head=(a,b)=>b.every((v,i)=>a?.[i]===v);
const serial=x=>{if(!finite(x)||x<1||x>100000)return null;return new Date(Date.UTC(1899,11,30)+Math.floor(x)*864e5).toISOString().slice(0,10)};
const date=x=>{if(finite(x))return serial(x);if(typeof x!=='string'||!/^\d{2}\.\d{2}\.\d{4}$/.test(x))return null;const iso=x.split('.').reverse().join('-'),t=Date.parse(iso+'T00:00:00Z');return finite(t)&&new Date(t).toISOString().slice(0,10)===iso?iso:null};
const dec=x=>{const d=date(x);return d?.startsWith('2026-12-')?+d.slice(8):null;};
const opt=(x,min,max)=>blank(x)?null:finite(x)&&x>=min&&x<=max?x:undefined;
function build(p,scope,core){
 if(!exact(p,['period','revisions','sales','sim','goals','plan','pivot','conversion'])||p.period!=='2026-12'||scope?.period!==p.period||
  !exact(p.revisions,['main','mapping'])||Object.values(p.revisions).some(x=>typeof x!=='string'||!x.trim())||
  !Array.isArray(scope.ownerShops)||!scope.ownerShops.length||scope.ownerShops.length>2000||
  !scope.ownerShops.every(s=>exact(s,['name','code','brand'])&&Object.values(s).every(x=>typeof x==='string'&&x.trim()===x&&x.length))||
  new Set(scope.ownerShops.map(s=>s.code)).size!==scope.ownerShops.length||new Set(scope.ownerShops.map(s=>norm(s.name))).size!==scope.ownerShops.length||
  !['salesAgg_','saleFlags_','isPhoneRow_','q34RatingExclusionsSchema_'].every(k=>typeof core?.[k]==='function')||
  !grid(p.sales,11,60001)||!grid(p.sim,2,60000)||!grid(p.goals,19,61)||!grid(p.plan,14,1000)||!grid(p.pivot,14,179)||!grid(p.conversion,2,32)||
  !head(p.sales[0],sh)||!head(p.plan[0],ph)||!head(p.sim[0],['Исключение'])||!blank(p.sim[0][1])||!head(p.conversion[0],['Дата','%']))return null;
 const day=dec(p.goals[0]?.[0]);if(!day||p.goals.length<61||p.conversion.length!==32)return null;
 const gh=p.goals[2];if(!Object.values(specs).every(([i,, ,label])=>norm(gh?.[i])===label&&norm(gh?.[i+1])==='план на день')||norm(p.goals[29]?.[0])!=='дата'||norm(p.goals[29]?.[1])!=='сим')return null;
 const scopeMap=new Map(scope.ownerShops.map(s=>[norm(s.name),s])),goalRows=p.goals.slice(4,15),targets=new Map(),plans=new Map();
 for(const r of goalRows){const key=norm(r[0]);if(!scopeMap.has(key)||targets.has(key))return null;targets.set(key,r);}
 if(targets.size!==scopeMap.size)return null;
 for(const r of p.plan.slice(1)){const k=norm(r[4]);if(!scopeMap.has(k))continue;if(plans.has(k))return null;plans.set(k,r);}
 const calendar={goalsCumulative:Array(31).fill(null),conversionDaily:Array(31).fill(null)};
 for(const [rows,out,col,strict] of [[p.goals.slice(30,61),calendar.goalsCumulative,2,false],[p.conversion.slice(1),calendar.conversionDaily,1,true]]){
  const seen=new Set();for(const r of rows){if(blank(r[0])&&blank(r[col]))continue;const d=dec(r[0]),v=opt(r[col],0,1);if(!d||seen.has(d)||v===undefined)return null;seen.add(d);out[d-1]=v;}
  if(strict&&(seen.size!==31||out.some(v=>v===null)))return null;
 }
 const sim=p.sim.map(r=>Array.from({length:2},(_,i)=>blank(r[i])?'':r[i]));
 const exclusions=core.q34RatingExclusionsSchema_(sim,'legacy-exclusion-a1-v1');if(!exclusions)return null;
 const excl=Object.assign({},exclusions),rows=[],counts=new Map();
 const rawKey=(id,key,d)=>JSON.stringify([id,key,d]);
 for(const r of p.sales.slice(1)){
  if(r.every(blank))continue;
  const dt=date(r[7]),d=dec(r[7]),key=norm(r[4]);if(!dt||!d||d>day||!scopeMap.has(key)||!finite(r[9])||!finite(r[10])||typeof r[1]!=='string'||!r[1].trim()||typeof r[3]!=='string')return null;
  const item={g:String(r[0]??'').trim(),n:r[1].trim(),tm:r[3].trim(),s:scopeMap.get(key).name,e:'',d:dt.split('-').reverse().join('.'),q:r[9],k:r[10],c:''};
  const f=core.saleFlags_(item,excl);
  if(!f.tm)return null;
  rows.push(item);
  const hits=[core.isPhoneRow_(item)&&f.tm&&'phones',item.g==='Аксессуары'&&'acc',item.g==='Услуги'&&f.serv&&'serv',item.g==='Сим-карты'&&f.simOk&&'sim',item.g==='Страхование и защита'&&'ins'].filter(Boolean);
  for(const id of hits){const k=rawKey(id,key,d);counts.set(k,(counts.get(k)||0)+1);}
 }
 const agg=core.salesAgg_({rows,excl}),shops=[];
 for(const [key,shop] of scopeMap){
  const directions={};
  for(const id of ids){
   const [gi,pi,start,label]=specs[id],pv=opt(plans.get(key)?.[pi],0,Number.MAX_VALUE),gv=opt(targets.get(key)?.[gi],0,Number.MAX_VALUE);
   if(pv===undefined||gv===undefined||norm(p.pivot[start]?.[2])!==label)return null;
   const h=p.pivot[start+3]||[];if(norm(h[2])!=='дата')return null;
   const cols=h.slice(3).map((v,i)=>[norm(v),i+3]).filter(([v])=>v&&!['итого','всего','закрытие'].includes(v));
   if(cols.some(([v])=>!scopeMap.has(v))||new Set(cols.map(x=>x[0])).size!==cols.length)return null;
   const ci=cols.find(x=>x[0]===key)?.[1],pivot=Array(day).fill(null),seen=new Set();
   for(const r of p.pivot.slice(start+4,start+35)){
    const d=dec(r[2]);if(!d){if(blank(r[2])||norm(r[2])==='итого')continue;return null;}
    if(seen.has(d)||d>day)return null;seen.add(d);
    if(ci!==undefined){const v=r[ci];if(!blank(v)&&!finite(v))return null;pivot[d-1]=blank(v)?null:v;}
   }
   const raw=Array.from({length:day},(_,i)=>{
    const n=counts.get(rawKey(id,key,i+1)),v=agg.cards[id]?.[shop.name]?.[i+1];
    if(n===undefined&&v===undefined)return null;
    if(!Number.isSafeInteger(n)||n<=0||!finite(v))return undefined;
    return {value:v,lines:n};
   });
   if(raw.includes(undefined))return null;
   directions[id]={planPrimary:pv,planGoals:gv,raw,pivot};
  }
  shops.push({shop:{...shop},directions});
 }
 return {format:'management-source-audit-v1',period:p.period,asOf:String(day).padStart(2,'0')+'.12.2026',day,revisions:{...p.revisions},calendar,shops};
}
function pair(a,b,scope,core){
 // Validate raw packets before comparison; never compare only aggregates.
 const x=build(a,scope,core),y=build(b,scope,core);
 return x&&y&&JSON.stringify(a)===JSON.stringify(b)&&JSON.stringify(x)===JSON.stringify(y)?x:null;
}

 return pair(first,second,scope,{salesAgg_,saleFlags_,isPhoneRow_,q34RatingExclusionsSchema_});
}
function q34ManagementProject_(first,second,before,after,last){
const ids=['phones','acc','serv','sim','ins'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const plain=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,keys)=>plain(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k));
const norm=s=>typeof s==='string'?s.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim():'';
const str=s=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=200;
const finite=Number.isFinite,cell=x=>x===null||finite(x),plan=x=>x===null||finite(x)&&x>=0;
const wt=x=>x===null||finite(x)&&x>=0&&x<=1;
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const near=(a,b)=>finite(a)&&finite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
const identity=s=>exact(s,['name','code','brand'])&&[s.name,s.code,s.brand].every(str)&&!s.code.startsWith('#');
const list=a=>Array.isArray(a)&&a.length>0&&a.length<=2000&&Array.from(a).every(identity)&&new Set(a.map(s=>s.code)).size===a.length&&new Set(a.map(s=>norm(s.name))).size===a.length;
const sameShop=(a,b)=>a.code===b.code&&a.name===b.name&&a.brand===b.brand;
const subset=(a,b)=>a.every(x=>b.some(y=>sameShop(x,y)));
function scopeOK(s){
 if(!exact(s,['period','actor','role','owner','ownerShops','shops'])||s.period!=='2026-12'||!str(s.actor)||!str(s.owner)||!['ТМ','РТТ','УТТ'].includes(s.role)||!list(s.ownerShops)||!list(s.shops)||!subset(s.shops,s.ownerShops))return false;
 // TM full owner territory; local managers receive only their verified subset.
 // No restriction on portfolio size here: this is not the bonus formula.
 return s.role==='ТМ'?s.actor===s.owner&&s.shops.length===s.ownerShops.length:s.actor!==s.owner;
}
function rawOK(x){return x===null||exact(x,['value','lines'])&&finite(x.value)&&Number.isSafeInteger(x.lines)&&x.lines>0;}
function bundleOK(b,scope){
 if(!exact(b,['format','period','asOf','day','revisions','calendar','shops'])||b.format!=='management-source-audit-v1'||b.period!==scope.period||
  !Number.isSafeInteger(b.day)||b.day<1||b.day>31||b.asOf!==String(b.day).padStart(2,'0')+'.12.2026'||
  !exact(b.revisions,['main','mapping'])||!str(b.revisions.main)||!str(b.revisions.mapping)||
  !exact(b.calendar,['goalsCumulative','conversionDaily'])||
  ![b.calendar.goalsCumulative,b.calendar.conversionDaily].every(a=>Array.isArray(a)&&a.length===31&&Array.from(a).every(wt))||
  !Array.isArray(b.shops)||b.shops.length!==scope.ownerShops.length)return false;
 const seen=new Set();
 for(const x of b.shops){
  if(!exact(x,['shop','directions'])||!identity(x.shop)||seen.has(x.shop.code)||!subset([x.shop],scope.ownerShops)||!exact(x.directions,ids))return false;
  seen.add(x.shop.code);
  for(const id of ids){
   const v=x.directions[id];
   if(!exact(v,['planPrimary','planGoals','raw','pivot'])||!plan(v.planPrimary)||!plan(v.planGoals)||!Array.isArray(v.raw)||!Array.isArray(v.pivot)||
    v.raw.length!==b.day||v.pivot.length!==b.day||!Array.from(v.raw).every(rawOK)||!Array.from(v.pivot).every(cell))return false;
  }
 }
 return true;
}
function projection(first,second,before,after,finalScope){
 if(![before,after,finalScope].every(scopeOK)||!eq(before,after)||!eq(before,finalScope)||
  !bundleOK(first,before)||!bundleOK(second,after)||!eq(first,second))return null;
 const shops=[];
 for(const allowed of before.shops){
  const x=first.shops.find(r=>sameShop(r.shop,allowed)),directions={};
  for(const id of ids){
   const v=x.directions[id],planState=v.planPrimary===null||v.planGoals===null?'unconfirmed':near(v.planPrimary,v.planGoals)?'matched':'conflict';
   const monthly=planState==='matched'?v.planPrimary:null;
   const days=v.raw.map((r,i)=>{
    const p=v.pivot[i],observation=r===null?'unknown':'observed_raw';
    const comparison=r===null?(p===null?'both_absent':'pivot_only'):(p===null?'raw_only':near(r.value,p)?'matched':'different');
    return {day:i+1,value:r===null?null:r.value,observation,comparison};
   });
   const known=days.filter(r=>r.value!==null),sum=known.reduce((a,r)=>a+r.value,0);
   if(!finite(sum))return null;
   directions[id]={unit:id==='sim'?'count':'rub',monthly,planState,days,observedDays:known.length,
    observedSubtotal:known.length?sum:null,fact:null,pct:null,forecast:null,complete:false};
  }
  shops.push({shop:{...allowed},directions});
 }
 // Equal paired reads are necessary, not sufficient for completeness.
 // No source identifiers, revisions, actors, raw line details or pivot amounts.
 return {format:'management-snapshot-audit-v1',period:first.period,asOf:first.asOf,day:first.day,role:before.role,
  auditOnly:true,servingReady:false,productionReady:false,payrollConfirmed:false,sourceComplete:false,
  calendar:{goalsCumulative:first.calendar.goalsCumulative.slice(),conversionDaily:first.calendar.conversionDaily.slice()},shops};
}

 return projection(first,second,before,after,last);
}

function q34ManagementUniqueSheet_(book,name){
 const hits=book.getSheets().filter(sh=>norm_(sh.getName())===norm_(name));
 return hits.length===1&&hits[0].getName()===name?hits[0]:null;
}
function q34ManagementRevision_(id){
 const n=+DriveApp.getFileById(id).getLastUpdated();
 return Number.isSafeInteger(n)&&n>0?String(n):null;
}
function q34ManagementContext_(ss,token){
 if(!q34SessionMode_())return null;
 const mainId=ss.getId(),main=q34ManagementRevision_(mainId),ctx={},user=sessionUser_(ss,token,ctx);
 if(!main||!user||user.manager!==true||user.reset!==false||!['ТМ','РТТ','УТТ'].includes(user.roleTitle)||
    !Array.isArray(ctx.access)||ctx.access.filter(u=>u.key===user.key).length!==1)return null;
 const bookId=kpiSpreadsheetIdRaw_(ss);if(!bookId)return null;
 const book=SpreadsheetApp.openById(bookId),mapping=q34ManagementRevision_(bookId);
 if(!mapping||book.getId()!==bookId||!/^kpi осс декабрь (?:20)?26(?:\s*\([^)]*\))?$/i.test(book.getName().trim()))return null;
 const cal=readScheduleRaw_(ss).cal;if(cal?.year!==2026||cal.month!==12)return null;
 const sh=q34ManagementUniqueSheet_(book,'Сопоставления');if(!sh)return null;
 const n=sh.getLastRow(),w=sh.getLastColumn();
 if(!Number.isSafeInteger(n)||n<2||n>5000||!Number.isSafeInteger(w)||w<13||w>100)return null;
 const grid=sh.getRange(1,1,n,w).getDisplayValues(),index=q34Territory_(grid,ctx.access);
 if(index.valid!==true)return null;
 const local=user.roleTitle!=='ТМ',own=local?q34PersonalScope_(user,ctx.access,index,grid,null):q34UserScope_(index,ctx.access,user,null);
 if(!own)return null;
 const owner=local?own.owner.key:own.owner;
 // Legacy classifier is bound to RAW_.TM; not generic multi-owner reader.
 const legacyOwners=ctx.access.filter(u=>u.manager===true&&u.roleTitle==='ТМ'&&(u.key===norm_(RAW_.TM)||u.key.split(' ')[0]===norm_(RAW_.TM)));
 if(legacyOwners.length!==1||legacyOwners[0].key!==owner)return null;
 const ids=rows=>rows.map(s=>({name:s.name,code:s.code,brand:s.brand})).sort((a,b)=>a.code.localeCompare(b.code));
 const full=index.shops.filter(s=>s.owner===owner);
 if(!full.length||full.some(s=>typeof s.code!=='string'||!s.code.trim())||own.shops.some(s=>typeof s.code!=='string'||!s.code.trim()))return null;
 const scope={period:'2026-12',actor:user.key,role:user.roleTitle,owner,ownerShops:ids(full),shops:ids(own.shops)};
 if(q34ManagementRevision_(mainId)!==main||q34ManagementRevision_(bookId)!==mapping||kpiSpreadsheetIdRaw_(ss)!==bookId||!q34SessionMode_())return null;
 return {mainId,bookId,mappingSheetId:sh.getSheetId(),revisions:{main,mapping},scope};
}
function q34ManagementPacket_(ss,ctx){
 if(!ctx||ss.getId()!==ctx.mainId||q34ManagementRevision_(ctx.mainId)!==ctx.revisions.main||
    q34ManagementRevision_(ctx.bookId)!==ctx.revisions.mapping||kpiSpreadsheetIdRaw_(ss)!==ctx.bookId)return null;
 const tz=ss.getSpreadsheetTimeZone();if(tz!=='Europe/Moscow')return null;
 // Fixed legacy rectangles are not a completeness guarantee. Raw and SIM
 // sheets scanned through last used row; bounds fail closed.
 const defs=[['sales','Группа товаров',1,1,null,11,60001],['sim','Сим исключения',1,1,null,2,60000],
 ['goals','Цели',2,3,61,19,10000],['plan','План',2,1,null,14,1000],
 ['pivot','Детали продаж салоны',1,1,179,14,10000],['conversion','План по конверсии',1,16,32,2,10000]];
 const packet={period:ctx.scope.period,revisions:{...ctx.revisions}},identities=[];
 const blank=v=>v===''||v===null||v===undefined;
 function serial(v){
  if(!(v instanceof Date))return v;
  const stamp=Utilities.formatDate(v,tz,"yyyy-MM-dd'T'HH:mm:ss.SSS");
  const t=Date.parse(stamp+'Z');if(!Number.isFinite(t))throw Error('invalid date');
  return (t-Date.UTC(1899,11,30))/86400000;
 }
 for(const [key,name,start,col,fixed,width,max] of defs){
  const sh=q34ManagementUniqueSheet_(ss,name);if(!sh)return null;
  const last=sh.getLastRow(),lastCol=sh.getLastColumn(),maxRows=sh.getMaxRows(),maxCols=sh.getMaxColumns(),sid=sh.getSheetId();
  if(![last,lastCol,maxRows,maxCols,sid].every(Number.isSafeInteger)||last<start||last>max||maxCols<col+width-1||
     (fixed!==null&&maxRows<start+fixed-1)||lastCol<col+width-1)return null;
  const count=fixed===null?last-start+1:fixed,rows=[];
  for(let offset=0;offset<count;offset+=2000){
   const take=Math.min(2000,count-offset),part=sh.getRange(start+offset,col,take,width).getValues();
   if(!Array.isArray(part)||part.length!==take||part.some(r=>!Array.isArray(r)||r.length!==width))return null;
   for(const r of part)rows.push(r.map(serial));
  }
  if(fixed===null)while(rows.length>1&&rows[rows.length-1].every(blank))rows.pop();
  packet[key]=rows;identities.push([name,sid,last,lastCol,maxRows,maxCols]);
 }
 if(new Set(identities.map(x=>x[1])).size!==defs.length||q34ManagementRevision_(ctx.mainId)!==ctx.revisions.main||
    q34ManagementRevision_(ctx.bookId)!==ctx.revisions.mapping||kpiSpreadsheetIdRaw_(ss)!==ctx.bookId)return null;
 return {packet,identities,tz};
}
function q34ManagementOrchestrate_(readContext,readPacket,buildPair,project){
 try{
  const a=readContext();if(!a)return {error:'scope_unavailable'};
  const x=readPacket(a);if(!x)return {error:'source_unavailable'};
  const b=readContext();if(!b||JSON.stringify(a)!==JSON.stringify(b))return {error:'scope_changed'};
  const y=readPacket(b);if(!y||JSON.stringify(x)!==JSON.stringify(y))return {error:'source_changed'};
  const bundle=buildPair(x.packet,y.packet,a.scope);if(!bundle)return {error:'source_unavailable'};
  const c=readContext();if(!c||JSON.stringify(a)!==JSON.stringify(c))return {error:'scope_changed'};
  const out=project(bundle,bundle,a.scope,b.scope,c.scope);
  return out||{error:'source_unavailable'};
 }catch(e){return {error:'source_unavailable'};}
}
function q34ManagementAuditRead_(ss,token){
 if(typeof token!=='string'||!token)return {error:'auth'};
 return q34ManagementOrchestrate_(()=>q34ManagementContext_(ss,token),ctx=>q34ManagementPacket_(ss,ctx),q34ManagementBuildPair_,q34ManagementProject_);
}

// v59h2b2c-c: private monthly audit projection. No route, serving flag or grant.
function q34ManagementMonthProject_(snapshot,scope){
const IDS=['phones','acc','serv','sim','ins'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const plain=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
const norm=x=>String(x??'').toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
const finite=Number.isFinite,optional=x=>x===null||finite(x),plan=x=>x===null||finite(x)&&x>=0;
const near=(a,b)=>a===b||finite(a)&&finite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
const identity=x=>exact(x,['name','code','brand'])&&Object.values(x).every(text)&&!x.code.startsWith('#');
const identities=x=>Array.isArray(x)&&x.length>0&&x.length<=2000&&Array.from(x).every(identity)&&new Set(x.map(s=>s.code)).size===x.length&&new Set(x.map(s=>norm(s.name))).size===x.length;
const same=(a,b)=>a.name===b.name&&a.code===b.code&&a.brand===b.brand;
function summarize(values,days){
 const knownPlans=values.filter(x=>x.monthly!==null),knownObs=values.filter(x=>x.observedSubtotal!==null);
 const sum=(rows,key)=>rows.length?rows.reduce((s,x)=>s+x[key],0):null;
 const plannedSubtotal=sum(knownPlans,'monthly'),observedSubtotal=sum(knownObs,'observedSubtotal');
 if(!optional(plannedSubtotal)||!optional(observedSubtotal))return null;
 const planComplete=knownPlans.length===values.length;
 const observedCells=values.reduce((s,x)=>s+x.observedDays,0),expectedCells=values.length*days;
 const planStates={matched:0,unconfirmed:0,conflict:0},comparison={matched:0,different:0,raw_only:0,pivot_only:0,both_absent:0};
 for(const x of values){planStates[x.planState]++;for(const d of x.days)comparison[d.comparison]++;}
 return {monthly:planComplete?plannedSubtotal:null,plannedSubtotal,planComplete,planStates,observedSubtotal,
  observedCells,expectedCells,unknownCells:expectedCells-observedCells,observedShops:knownObs.length,expectedShops:values.length,
  comparison,fact:null,pct:null,forecast:null,complete:false};
}
function month(snapshot,scope,filter=null){
 if(!exact(scope,['period','role','shops'])||scope.period!=='2026-12'||!['ТМ','РТТ','УТТ'].includes(scope.role)||!identities(scope.shops)||
    !exact(snapshot,['format','period','asOf','day','role','auditOnly','servingReady','productionReady','payrollConfirmed','sourceComplete','calendar','shops'])||
    snapshot.format!=='management-snapshot-audit-v1'||snapshot.period!==scope.period||snapshot.role!==scope.role||
    snapshot.auditOnly!==true||snapshot.servingReady!==false||snapshot.productionReady!==false||snapshot.payrollConfirmed!==false||snapshot.sourceComplete!==false||
    !Number.isSafeInteger(snapshot.day)||snapshot.day<1||snapshot.day>31||snapshot.asOf!==String(snapshot.day).padStart(2,'0')+'.12.2026'||
    !exact(snapshot.calendar,['goalsCumulative','conversionDaily'])||
    !Object.values(snapshot.calendar).every(a=>Array.isArray(a)&&a.length===31&&Array.from(a).every(x=>x===null||finite(x)&&x>=0&&x<=1))||
    !Array.isArray(snapshot.shops)||snapshot.shops.length!==scope.shops.length||
    !(filter===null||text(filter)&&scope.shops.some(s=>s.code===filter)))return null;
 const seen=new Set(),rows=[];
 for(const item of snapshot.shops){
  if(!exact(item,['shop','directions'])||!identity(item.shop)||!scope.shops.some(s=>same(s,item.shop))||seen.has(item.shop.code)||!exact(item.directions,IDS))return null;
  seen.add(item.shop.code);
  const directions={};
  for(const id of IDS){
   const v=item.directions[id];
   if(!exact(v,['unit','monthly','planState','days','observedDays','observedSubtotal','fact','pct','forecast','complete'])||
      v.unit!==(id==='sim'?'count':'rub')||!plan(v.monthly)||!['matched','unconfirmed','conflict'].includes(v.planState)||
      (v.planState==='matched')!==(v.monthly!==null)||v.fact!==null||v.pct!==null||v.forecast!==null||v.complete!==false||
      !Array.isArray(v.days)||v.days.length!==snapshot.day||!optional(v.observedSubtotal)||!Number.isSafeInteger(v.observedDays))return null;
   let count=0,sum=0;
   for(let i=0;i<v.days.length;i++){
    const d=v.days[i];if(!exact(d,['day','value','observation','comparison'])||d.day!==i+1||!optional(d.value))return null;
    const known=d.value!==null;
    if(d.observation!==(known?'observed_raw':'unknown')||!(known?['matched','different','raw_only']:['pivot_only','both_absent']).includes(d.comparison))return null;
    if(known){count++;sum+=d.value;}
   }
   if(!finite(sum)||v.observedDays!==count||!near(v.observedSubtotal,count?sum:null))return null;
   const s=summarize([v],snapshot.day);if(!s)return null;
   directions[id]={unit:v.unit,...s};
  }
  rows.push({shop:{...item.shop},directions});
 }
 const selected=filter===null?rows:rows.filter(r=>r.shop.code===filter);
 // Total only per metric and only inside the trusted role scope. Never mix RUB and SIM.
 const totals=items=>{const out={};for(const id of IDS){
  const values=items.map(r=>snapshot.shops.find(x=>x.shop.code===r.shop.code).directions[id]),s=summarize(values,snapshot.day);
  if(!s)return null;out[id]={unit:id==='sim'?'count':'rub',...s};
 }return out;};
 const scopeTotals=totals(rows),selectedTotals=totals(selected);if(!scopeTotals||!selectedTotals)return null;
 return {format:'management-month-audit-v1',period:snapshot.period,asOf:snapshot.asOf,day:snapshot.day,role:scope.role,
  auditOnly:true,servingReady:false,productionReady:false,payrollConfirmed:false,sourceComplete:false,
  selection:filter,scopeShopCount:rows.length,selectedShopCount:selected.length,rows:selected,scopeTotals,selectedTotals};
}

 return month(snapshot,scope,null);
}

// Private TM monthly audit route, disabled unless explicitly enabled in isolated environment.
function q34ManagementMonthRoute_(req){
 try{
  if(req?.action!=='q34_management_month_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
  if(Object.keys(req).some(k=>!['action','token'].includes(k)))return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>q34SessionEnabled_(props)&&props.getProperty('Q34_MANAGEMENT_MONTH_ENABLED')==='1';
  if(!enabled())return {error:'feature_disabled'};
  const ss=ss_(),first=q34SystemActor_(ss,req.token);if(first.error)return first;
  if(first.user.manager!==true||first.user.roleTitle!=='ТМ')return {error:'forbidden'};
  // Preserve the existing six-source pair, three revision/scope reads, and numerical projection.
  const fp=q34SystemActorFingerprint_(first);
  const context=()=>{if(!enabled())return null;const c=q34ManagementContext_(ss,req.token);return c?.scope?.role==='ТМ'&&c.scope.actor===first.user.key&&c.scope.owner===first.user.key?c:null;};
  const report=q34ManagementOrchestrate_(context,c=>q34ManagementPacket_(ss,c),q34ManagementBuildPair_,(a,b,before,after,last)=>{
   const snapshot=q34ManagementProject_(a,b,before,after,last);
   return snapshot?q34ManagementMonthProject_(snapshot,{period:before.period,role:before.role,shops:before.shops}):null;
  });
  if(!enabled())return {error:'feature_disabled'};
  const last=q34SystemActor_(ss,req.token);if(last.error)return last;
  if(q34SystemActorFingerprint_(last)!==fp)return {error:'scope_changed'};
  if(!enabled())return {error:'feature_disabled'};
  if(!report||report.error)return report||{error:'source_unavailable'};
  if(report.format!=='management-month-audit-v1'||report.role!=='ТМ'||report.period!=='2026-12'||report.sourceComplete!==false||report.productionReady!==false||report.servingReady!==false||report.payrollConfirmed!==false)return {error:'source_unavailable'};
  const today=Utilities.formatDate(new Date(),'Europe/Moscow','yyyy-MM-dd');
  if(!/^2026-12-\d{2}$/.test(today)||q34VmrDate_(today)!==today||!Number.isSafeInteger(report.day)||report.day<1||report.day>+today.slice(-2))return {error:'source_unavailable'};
  return {ok:true,actor:last.user.name,report};
 }catch(e){return {error:'source_unavailable'};}
}
function q34ManagementMonthAuditRead_(ss,token){
 if(typeof token!=='string'||!token)return {error:'auth'};
 return q34ManagementOrchestrate_(()=>q34ManagementContext_(ss,token),ctx=>q34ManagementPacket_(ss,ctx),q34ManagementBuildPair_,(a,b,before,after,last)=>{
  const snapshot=q34ManagementProject_(a,b,before,after,last);
  return snapshot?q34ManagementMonthProject_(snapshot,{period:before.period,role:before.role,shops:before.shops}):null;
 });
}

// Embedded existing candidate projections; parity regression checks the exact module source.
function q34SelectedReportKernel_(scope,entry,tab,selection){
 const details=(function(){
function details(p,s,q){
 try{
 const ids=['phones','acc','serv','sim','ins'],labels=['Телефоны','Аксессуары','Услуги','Сим','Страховки'],own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),exact=(o,k)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===k.length&&k.every(x=>own(o,x)),str=x=>typeof x==='string'&&x.length>0&&x.length<=500&&x.trim()===x&&!/[\u0000-\u001f]/.test(x),norm=x=>x.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' '),dense=x=>Array.isArray(x)&&Object.keys(x).length===x.length&&Array.from(x).every(v=>v!==undefined),finite=Number.isFinite,day=x=>Number.isSafeInteger(x)&&x>=1&&x<=31,asOf=x=>typeof x==='string'&&/^(0[1-9]|[12][0-9]|3[01])\.12\.2026$/.test(x),optional=x=>x===null||finite(x),weight=x=>x===null||finite(x)&&x>=0&&x<=1,identity=x=>exact(x,['code','name','brand'])&&Object.values(x).every(str)&&!x.code.startsWith('#'),sum=a=>{const b=a.filter(x=>x!==null);if(!b.length)return null;const t=b.reduce((u,v)=>u+v,0);if(!finite(t))throw Error('overflow');return t;},calc=x=>{if(!optional(x))throw Error('overflow');return x;};
 if(!exact(s,['period','role','shops','ownerTag','canDetails','canPlan','receiptAsOf','planAsOf'])||s.period!=='2026-12'||!['ТМ','РТТ','УТТ'].includes(s.role)||!str(s.ownerTag)||s.canDetails!==true||typeof s.canPlan!=='boolean'||!asOf(s.receiptAsOf)||!(s.planAsOf===null||s.canPlan&&asOf(s.planAsOf))||!dense(s.shops)||s.shops.length<1||s.shops.length>2000||!s.shops.every(identity)||new Set(s.shops.map(x=>x.code)).size!==s.shops.length||new Set(s.shops.map(x=>norm(x.name))).size!==s.shops.length)return null;
 if(!exact(q,['selection'])||!(q.selection===null||s.shops.some(x=>x.code===q.selection)))return null;
 if(!exact(p,['period','asOf','day','sourceComplete','receipts','exclusions','plan'])||p.period!==s.period||p.asOf!==s.receiptAsOf||!day(p.day)||+p.asOf.slice(0,2)!==p.day||p.sourceComplete!==false||!dense(p.receipts)||p.receipts.length>200000||!dense(p.exclusions)||p.exclusions.length>10000)return null;
 const allowed=new Set(s.shops.map(x=>x.code)),selected=s.shops.filter(x=>q.selection===null||x.code===q.selection),sel=new Set(selected.map(x=>x.code)),byPlan=new Map();
 if(s.planAsOf===null){if(p.plan!==null)return null;}
 else{
 const a=p.plan;if(!exact(a,['asOf','basisDay','weights','cumulative','shops'])||a.asOf!==s.planAsOf||!day(a.basisDay)||!dense(a.weights)||a.weights.length!==31||!a.weights.every(weight)||!dense(a.cumulative)||a.cumulative.length!==31||!a.cumulative.every(weight)||!dense(a.shops)||a.shops.length!==s.shops.length)return null;
 for(const r of a.shops){if(!exact(r,['shop','directions'])||!allowed.has(r.shop)||byPlan.has(r.shop)||!exact(r.directions,ids))return null;for(const m of ids){const v=r.directions[m];if(!exact(v,['monthly','state'])||!['matched','unconfirmed','conflict'].includes(v.state)||!(v.monthly===null||finite(v.monthly)&&v.monthly>=0)||(v.state==='matched')!==(v.monthly!==null))return null;}byPlan.set(r.shop,r.directions);}
 }
 const ex=new Map(),key=(...x)=>JSON.stringify(x),lower=x=>x.toLowerCase().replace(/ё/g,'е');
 for(const r of p.exclusions){if(!exact(r,['product','flag'])||!str(r.product)||![0,1,null].includes(r.flag))return null;const k=lower(r.product);if(!ex.has(k))ex.set(k,{first:r.flag,conflict:false});else if(ex.get(k).first!==r.flag)ex.get(k).conflict=true;}
 const cells=new Map(),noGroup=new Map(),conflicts=new Set();let selectedRows=0,phoneRows=0,excludedSim=0,conflictingSim=0;
 const add=(m,k,v)=>{const a=(m.get(k)??0)+v;if(!finite(a))throw Error('overflow');m.set(k,a);};
 for(const r of p.receipts){
 if(!exact(r,['shop','ownerTag','day','group','product','quantity','amount'])||!allowed.has(r.shop)||r.ownerTag!==s.ownerTag||!day(r.day)||r.day>p.day||!(r.group===''||str(r.group))||!str(r.product)||!finite(r.quantity)||!finite(r.amount))return null;
 if(!sel.has(r.shop))continue;selectedRows++;
 const g=r.group,n=r.product,flag=ex.get(lower(n)),second=lower(n.split(' ').filter(Boolean)[1]||'');let metric=null,value=r.amount;
 if(g===''||g==='Телефоны и планшеты'||g==='нет'&&/^(смартфон|мобильный телефон|планшет)\s/i.test(n)){metric='phones';if(g==='нет'){phoneRows++;add(noGroup,key(r.shop,r.day),value);}}
 else if(g==='Аксессуары')metric='acc';
 else if(g==='Услуги'&&second!=='цуп')metric='serv';
 else if(g==='Сим-карты'){if(flag?.conflict){conflictingSim++;conflicts.add(key(r.shop,r.day));}if(flag?.first===1){excludedSim++;continue;}metric='sim';value=r.quantity;}
 else if(g==='Страхование и защита')metric='ins';
 if(metric)add(cells,key(r.shop,metric,r.day),value);
 }
 const planFor=(shop,id)=>byPlan.get(shop)?.[id]??{monthly:null,state:'unconfirmed'},a=p.plan;
 function refs(monthly,observed,id){
 const cum=a?.cumulative[a.basisDay-1]??null,base=monthly!==null&&cum!==null?calc(monthly*cum):null;
 const target=base===null?null:id==='sim'?Math.ceil(base-1e-9):Math.round(base);
 return {monthly,basisDay:a?.basisDay??null,cumulative:cum,target,observedGap:target===null||observed===null?null:calc(target-observed),observedForecastPct:base!==null&&base>0&&observed!==null?calc(observed/base*100):null,confirmed:false};
 }
 const directions=ids.map((id,i)=>{
 const rows=selected.map(shop=>{
 const values=Array.from({length:31},(_,j)=>j>=p.day?null:cells.get(key(shop.code,id,j+1))??null),observed=sum(values),known=values.filter(x=>x!==null).length,plan=planFor(shop.code,id);
 return {shop:{...shop},values,observedSubtotal:observed,knownDays:known,expectedDays:p.day,fact:null,forecast:null,...(s.canPlan?{plan:{state:plan.state,...refs(plan.monthly,observed,id)}}:{})};
 });
 const observed=sum(rows.map(r=>r.observedSubtotal)),known=rows.reduce((t,r)=>t+r.knownDays,0),monthly=s.canPlan&&rows.every(r=>r.plan.monthly!==null)?sum(rows.map(r=>r.plan.monthly)):null;
 const daily=Array.from({length:31},(_,j)=>{
 const values=rows.map(r=>r.values[j]),observed=sum(values),known=values.filter(x=>x!==null).length,future=j>=p.day,w=a?.weights[j]??null,plan=monthly!==null&&w!==null?calc(monthly*w):null;
 return {day:j+1,observed,known:future?null:known,expected:future?null:rows.length,state:future?'future':known?'observed':'unknown',fact:null,...(s.canPlan?{reference:{weight:w,plan,observedClosurePct:!future&&observed!==null&&plan!==null&&plan>0?calc(observed/plan*100):null,confirmed:false}}:{})};
 });
 return {id,label:labels[i],unit:id==='sim'?'count':'rub',rows,daily,observedSubtotal:observed,knownCells:known,expectedCells:rows.length*p.day,fact:null,forecast:null,complete:false,...(s.canPlan?{plan:{state:monthly===null?'unconfirmed':'matched',...refs(monthly,observed,id)}}:{})};
 });
 return {format:'management-sales-details-audit-v1',period:p.period,asOf:p.asOf,role:s.role,selection:q.selection,auditOnly:true,sourceComplete:false,servingReady:false,productionReady:false,payrollConfirmed:false,filters:s.shops.map(x=>({...x})),...(s.canPlan?{planAsOf:s.planAsOf}:{}),directions,diagnostics:{selectedRows,recognizedNoGroupPhones:phoneRows,noGroupPhoneCells:noGroup.size,noGroupPhoneObserved:sum([...noGroup.values()]),excludedSim,conflictingSim,conflictingSimCells:conflicts.size},notice:'Наблюдения по чекам; полнота и прогноз не подтверждены. Плановые ориентиры не являются подтверждённым выполнением.'};
 }catch(_){return null;}
}
 return details;
 })();
 const simTariffs=(function(){
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),plain=o=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const str=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=400;
const norm=x=>x.toLowerCase().replace(/ё/g,'е');
const unique=a=>new Set(a).size===a.length,finite=Number.isFinite;
const dense=a=>Array.isArray(a)&&Array.from(a).every(x=>x!==undefined);
const sum=a=>{if(!a.length)return null;const t=a.reduce((s,x)=>s+x,0);if(!finite(t))throw Error('overflow');return t;};
const key=(...x)=>JSON.stringify(x),stamp=i=>String(i).padStart(2,'0')+'.12.2026';
function project(p,s,q){
 if(!exact(s,['period','role','shops','ownerTag','canSim'])||s.period!=='2026-12'||!['ТМ','РТТ','УТТ'].includes(s.role)||s.canSim!==true||!str(s.ownerTag)||!dense(s.shops)||!s.shops.length||s.shops.length>2000||!s.shops.every(x=>exact(x,['name','code','brand'])&&Object.values(x).every(str)&&!x.code.startsWith('#'))||!unique(s.shops.map(x=>x.code))||!unique(s.shops.map(x=>norm(x.name).replace(/\s+/g,' ')))||!exact(q,['selection'])||!(q.selection===null||s.shops.some(x=>x.code===q.selection)))return null;
 if(!exact(p,['period','asOf','day','rows','tariffs','exclusions','sourceComplete'])||p.period!==s.period||p.sourceComplete!==false||!Number.isSafeInteger(p.day)||p.day<1||p.day>31||p.asOf!==stamp(p.day)||!dense(p.rows)||p.rows.length>200000||!dense(p.tariffs)||p.tariffs.length>10000||!dense(p.exclusions)||p.exclusions.length>10000)return null;
 const mapping=new Map(),ex=new Map();
 function addLookup(m,k,v){if(!m.has(k))m.set(k,{first:v,conflict:false});else if(m.get(k).first!==v)m.get(k).conflict=true;}
 for(const r of p.tariffs){if(!exact(r,['product','group'])||!str(r.product)||!(r.group===null||str(r.group)))return null;addLookup(mapping,norm(r.product),r.group);}
 for(const r of p.exclusions){if(!exact(r,['product','flag'])||!str(r.product)||![0,1,null].includes(r.flag))return null;addLookup(ex,norm(r.product),r.flag);}
 const chosen=s.shops.filter(x=>q.selection===null||q.selection===x.code),codes=new Set(chosen.map(x=>x.code)),allowed=new Set(s.shops.map(x=>x.code));
 const groupMap=new Map(),salonMap=new Map(),dailyMap=new Map(),population={eligible:0,excluded:0,blank:0,conflict:0},diagnostics={unmapped:0,tariffConflict:0,exclusionConflict:0};
 const add=(m,k,v)=>{const a=(m.get(k)??0)+v;if(!finite(a))throw Error('overflow');m.set(k,a);};
 for(const r of p.rows){
  if(!exact(r,['shop','ownerTag','day','product','quantity'])||!allowed.has(r.shop)||r.ownerTag!==s.ownerTag||!Number.isSafeInteger(r.day)||r.day<1||r.day>p.day||!str(r.product)||!finite(r.quantity))return null;
  if(!codes.has(r.shop))continue;
  const t=mapping.get(norm(r.product)),e=ex.get(norm(r.product)),flag=e?e.first:0;
  let state=t?.conflict?'conflict':t?.first?'mapped':'unmapped',group=state==='mapped'?t.first:null;
  if(state==='conflict')diagnostics.tariffConflict++;if(state==='unmapped')diagnostics.unmapped++;
  const gid=key(state,group);groupMap.set(gid,{id:gid,state,label:group});
  const pop=e?.conflict?'conflict':flag===0?'eligible':flag===1?'excluded':'blank';population[pop]++;
  if(pop==='conflict'){diagnostics.exclusionConflict++;continue;}
  if(pop==='eligible')add(salonMap,key(gid,r.shop),r.quantity);
  if(pop==='eligible'||pop==='excluded')add(dailyMap,key(gid,r.day),r.quantity);
 }
 const groups=[...groupMap.values()].sort((a,b)=>a.state.localeCompare(b.state)||String(a.label??'').localeCompare(String(b.label??''),'ru'));
 const rows=chosen.map(shop=>{
  const cells=groups.map(g=>({id:g.id,observed:salonMap.get(key(g.id,shop.code))??null,share:null}));
  return {shop:{...shop},cells,observedSubtotal:sum(cells.map(x=>x.observed).filter(finite)),fact:null};
 });
 const totals=groups.map(g=>{
  const observed=sum(rows.map(r=>r.cells.find(x=>x.id===g.id).observed).filter(finite));
  const daily=Array.from({length:p.day},(_,i)=>dailyMap.get(key(g.id,i+1))??null);
  return {...g,observed,daily,dailySubtotal:sum(daily.filter(finite)),share:null,fact:null};
 });
 return {format:'management-sim-tariffs-audit-v1',period:p.period,asOf:p.asOf,role:s.role,selection:q.selection,auditOnly:true,sourceComplete:false,servingReady:false,productionReady:false,payrollConfirmed:false,
 filters:s.shops.map(x=>({...x})),groups:totals,rows,population,diagnostics,observedSubtotal:sum(rows.map(r=>r.observedSubtotal).filter(finite)),dailySubtotal:sum(totals.map(g=>g.dailySubtotal).filter(finite)),
 notice:'Салонный итог: исключение 0; дневная динамика: 0 и 1. Доли и факты не подтверждены.'};
}
function simTariffs(p,s,q){try{return project(p,s,q);}catch(_){return null;}}
 return simTariffs;
 })();
 const tariffKpi=(function(){
const finite=Number.isFinite;
const sum=a=>{if(!a.length)return null;const t=a.reduce((s,x)=>s+x,0);if(!finite(t))throw Error('overflow');return t;};
const patterns={highBundlePlusPlus:/high\s*bundle\s*\+\s*\+/i,premium:/premium|премиум/i};
function project(p,s,q){
 const v=simTariffs(p,s,q);if(!v)return null;
 const metrics=groups=>Object.fromEntries(Object.entries(patterns).map(([id,pattern])=>{
  const gs=groups.filter(g=>g.state==='mapped'&&pattern.test(g.label));
  return [id,{mappedGroups:gs.length,observed:sum(gs.map(g=>g.observed).filter(finite)),share:null,fact:null}];
 }));
 const bySalon=v.rows.map(r=>({shop:r.shop,observedSubtotal:r.observedSubtotal,kpi:metrics(v.groups.map(g=>({...g,observed:r.cells.find(c=>c.id===g.id).observed})))}));
 const selected=new Set(v.rows.map(r=>r.shop.code)),rows=p.rows.filter(r=>selected.has(r.shop)&&String(r.product).split(' ').filter(Boolean)[8]?.toLowerCase().replace(/ё/g,'е')==='"баракат"');
 // Same independent predicate as saleFlags_: all SIM exclusion populations.
 const barakatRows=v.rows.map(r=>{
  const rr=rows.filter(x=>x.shop===r.shop.code);
  return {shop:r.shop,observed:sum(rr.map(x=>x.quantity)),daily:Array.from({length:p.day},(_,i)=>sum(rr.filter(x=>x.day===i+1).map(x=>x.quantity))),fact:null};
 });
 return {...v,kpi:{overall:metrics(v.groups),bySalon,denominator:v.observedSubtotal,shareConfirmed:false,notice:'Только однозначно сопоставленные группы; доли не подтверждены.'},
 barakat:{rows:barakatRows,observed:sum(rows.map(r=>r.quantity)),daily:Array.from({length:p.day},(_,i)=>sum(rows.filter(r=>r.day===i+1).map(r=>r.quantity))),fact:null,notice:'Отдельный признак номенклатуры; все категории исключения SIM.'}};
}
function tariffKpi(p,s,q){try{return project(p,s,q);}catch(_){return null;}}
 return tariffKpi;
 })();
 return (function(){
const labels={sales:"Детали продаж",sim:"SIM-тарифы",recon:"Сопоставления"};
const roles={TM:"ТМ",RTT:"РТТ",UTT:"УТТ"};
const own=(o,k)=>Object.hasOwn(o,k),exact=(o,k)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const dense=(a,n)=>Array.isArray(a)&&a.length<=n&&Array.from({length:a.length},(_,i)=>own(a,i)).every(Boolean);
const str=x=>typeof x==="string"&&x.length>0&&x.length<=400&&x.trim()===x&&!/[\x00-\x1f]/.test(x);
const esc=x=>String(x??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),rightsOK=r=>exact(r,["text","xlsx"])&&Object.values(r).every(x=>typeof x==="boolean");
function scopeOK(s){
 return exact(s,["role","period","shops","canPlan","tabs","actions"])&&own(roles,s.role)&&s.period==="2026-12"&&typeof s.canPlan==="boolean"&&dense(s.shops,2000)&&s.shops.length>0&&new Set(s.shops.map(x=>x.code)).size===s.shops.length&&s.shops.every(x=>exact(x,["code","name","brand"])&&Object.values(x).every(str))&&exact(s.tabs,Object.keys(labels))&&Object.values(s.tabs).every(x=>typeof x==="boolean")&&exact(s.actions,Object.keys(labels))&&Object.values(s.actions).every(rightsOK);
}
function report(s,p,tab,selection=null){
 try{
 if(!scopeOK(s)||!own(labels,tab)||!s.tabs[tab]||!exact(p,["sales","sim","recon"])||Object.keys(labels).some(k=>!s.tabs[k]&&p[k]!==null))return null;
 const x=p[tab];if(!exact(x,["scope","packet"]))return null;
 const e=x.scope,tables=[],add=(title,headers,rows)=>tables.push({title,headers,rows});
 let filters,notice,asOf,actions=s.actions[tab];
 const shopMatch=z=>dense(z,2000)&&z.length===s.shops.length&&new Set(z.map(q=>q.code)).size===z.length&&z.every(q=>s.shops.some(a=>a.code===q.code&&a.name===q.name&&a.brand===q.brand));
 if(tab!=="recon"){
  if(e.role!==roles[s.role]||e.period!==s.period||!shopMatch(e.shops)||tab==="sales"&&e.canPlan!==s.canPlan)return null;
  const v=tab==="sales"?details(x.packet,e,{selection}):tariffKpi(x.packet,e,{selection});
  if(!v)return null;filters=v.filters.map(z=>({code:z.code,label:z.name}));notice=v.notice;asOf=v.asOf;
  if(tab==="sales"){
   for(const d of v.directions){
    const headers=["Салон","Наблюдаемая сумма","Наблюдений","Ожидается","Факт","Прогноз",...(s.canPlan?["План месяца","Цель на дату","Отставание (набл.)","Прогноз (набл.), %","Основание плана"]:[])];
    const row=(name,z,known,expected)=>[name,z.observedSubtotal,known,expected,z.fact,z.forecast,...(s.canPlan?[z.plan.monthly,z.plan.target,z.plan.observedGap,z.plan.observedForecastPct,z.plan.state]:[])];
    add(d.label+" · "+(d.unit==="count"?"шт.":"₽"),headers,[...d.rows.map(r=>row(r.shop.name,r,r.knownDays,r.expectedDays)),row("Итого · выбор",d,d.knownCells,d.expectedCells)]);
    add(d.label+" · динамика",["День","Наблюдаемая сумма","Наблюдений","Ожидается","Статус","Факт",...(s.canPlan?["Доля","План","Набл. выполнение, %"]:[])],d.daily.map(r=>[r.day,r.observed,r.known,r.expected,r.state,r.fact,...(s.canPlan?[r.reference.weight,r.reference.plan,r.reference.observedClosurePct]:[])]));
   }
   add("Диагностика",["Показатель","Значение"],Object.entries(v.diagnostics));
  }else{
   add("Салонные итоги · исключение 0",["Салон",...v.groups.map(g=>g.label??g.state),"Наблюдаемая сумма","Факт"],v.rows.map(r=>[r.shop.name,...v.groups.map(g=>r.cells.find(z=>z.id===g.id).observed),r.observedSubtotal,r.fact]));
   add("Группы и дневная динамика · исключения 0 и 1",["Группа","Статус","Салонная сумма","Дневная сумма",...Array.from({length:v.groups[0]?.daily.length??0},(_,i)=>String(i+1))],v.groups.map(g=>[g.label??g.state,g.state,g.observed,g.dailySubtotal,...g.daily]));
   const krows=(name,k)=>Object.entries(k).map(([id,z])=>[name,id,z.mappedGroups,z.observed,z.share,z.fact]);
   add("KPI SIM",["Салон","Показатель","Групп","Наблюдения","Доля","Факт"],[...krows("Итого",v.kpi.overall),...v.kpi.bySalon.flatMap(z=>krows(z.shop.name,z.kpi))]);
   add("Баракат · все категории исключения",["Салон","Наблюдения","Факт",...v.barakat.daily.map((_,i)=>String(i+1))],[...v.barakat.rows.map(z=>[z.shop.name,z.observed,z.fact,...z.daily]),["Итого",v.barakat.observed,v.barakat.fact,...v.barakat.daily]]);
   add("Покрытие",["Показатель","Значение"],[...Object.entries(v.population),...Object.entries(v.diagnostics),["Салонная сумма",v.observedSubtotal],["Дневная сумма",v.dailySubtotal]]);
  }
 }else{
  if(e.role!==s.role||e.period!==s.period||e.canPlan!==s.canPlan||!dense(e.own,2000)||e.own.length!==s.shops.length||new Set(e.own.map(z=>z.code)).size!==e.own.length||!e.own.every(z=>s.shops.some(a=>a.code===z.code&&a.name===z.label)))return null;
  const v=recon.view(x.packet,e,selection??"all");if(!v)return null;
  filters=v.filters.filter(z=>z.code!=="all").map(z=>({code:z.code,label:z.label}));notice=v.notice;asOf=v.days.at(-1)??null;
  actions={text:actions.text&&v.actions.text,xlsx:actions.xlsx&&v.actions.xlsx};
  add("Итоги выбранного объекта",["Показатель","Наблюдение"],Object.entries(v.month));
  add("Динамика и покрытие",["Дата","Показатель","Значение","Наблюдаемая сумма","Наблюдений","Пропусков","Статус","Основание"],v.days.flatMap((day,i)=>Object.entries(v.series).map(([k,z])=>[day,k,z[i].value,z[i].observedSubtotal,z[i].observed,z[i].unknown,z[i].sourceStatus,z[i].basis])));
  add("Производные показатели",["Дата",...Object.keys(v.derived)],v.days.map((day,i)=>[day,...Object.values(v.derived).map(z=>typeof z[i]==="boolean"?z[i]?"Да":"Нет":z[i])]));
  add("Предупреждения · вся территория",["Статус","Проверено","Неизвестно"],[[v.alert.state,v.alert.assessed,v.alert.unknown]]);
  add("Трафик есть — продаж нет",["Салон","Дата","Трафик"],v.alert.hits.map(z=>[z.label,z.date,z.traffic]));
 }
 return {tab,selection,filters,asOf,period:s.period,notice,tables,actions};
 }catch{return null}
}
 if(!['sales','sim'].includes(tab))return null;
 const packets={sales:null,sim:null,recon:null};packets[tab]=entry;
 return report(scope,packets,tab,selection);
 })();
}

function q34SelectedDate_(v){
 if(typeof v==='number'&&Number.isFinite(v)&&v>=1&&v<=100000)return new Date(Date.UTC(1899,11,30)+Math.floor(v)*864e5).toISOString().slice(0,10);
 if(typeof v!=='string'||!/^\d{2}\.\d{2}\.\d{4}$/.test(v))return '';
 return q34VmrDate_(v);
}
// SIM reads only its necessary sources; no unrelated plan/pivot dependency.
function q34SelectedSimPacket_(ss,ctx){
 if(!ctx||ss.getId()!==ctx.mainId||ss.getSpreadsheetTimeZone()!=='Europe/Moscow'||q34ManagementRevision_(ctx.mainId)!==ctx.revisions.main||q34ManagementRevision_(ctx.bookId)!==ctx.revisions.mapping||kpiSpreadsheetIdRaw_(ss)!==ctx.bookId)return null;
 const defs=[['sales','Группа товаров',1,1,11,60001],['sim','Сим исключения',1,1,2,10001],['goals','Цели',2,3,1,10000],['tariffs','Разбивка по тарифам',1,1,3,10001]];
 const packet={period:ctx.scope.period,revisions:{...ctx.revisions}},identities=[];
 for(const [key,name,start,col,width,max] of defs){
  const sh=q34ManagementUniqueSheet_(ss,name);if(!sh)return null;
  const last=sh.getLastRow(),sid=sh.getSheetId(),lastCol=sh.getLastColumn();
  if(![last,sid,lastCol].every(Number.isSafeInteger)||last<start||last>max||lastCol<col+width-1)return null;
  const count=key==='goals'?1:last-start+1,rows=[];
  for(let offset=0;offset<count;offset+=2000){
   const take=Math.min(2000,count-offset),part=sh.getRange(start+offset,col,take,width).getValues();
   if(!Array.isArray(part)||part.length!==take||part.some(row=>!Array.isArray(row)||row.length!==width))return null;
   for(const row of part)rows.push(row.map(v=>{
    if(!(v instanceof Date))return v;
    const stamp=Utilities.formatDate(v,'Europe/Moscow',"yyyy-MM-dd'T'HH:mm:ss.SSS"),t=Date.parse(stamp+'Z');
    if(!Number.isFinite(t))throw Error('invalid date');
    return (t-Date.UTC(1899,11,30))/86400000;
   }));
  }
  if(key!=='goals')while(rows.length>1&&rows[rows.length-1].every(v=>v===''||v===null))rows.pop();
  packet[key]=rows;identities.push([name,sid,last,lastCol]);
 }
 if(new Set(identities.map(x=>x[1])).size!==defs.length||q34ManagementRevision_(ctx.mainId)!==ctx.revisions.main||q34ManagementRevision_(ctx.bookId)!==ctx.revisions.mapping||kpiSpreadsheetIdRaw_(ss)!==ctx.bookId)return null;
 return {packet,identities,tz:'Europe/Moscow'};
}
function q34SelectedReportEntry_(p,scope,tab,today){
 const head=['Группа','Номенклатура','Характеристика','ТМ','Торговая точка','Продавец','Номер чека','Дата время чека','Тип оплаты','Количество','Сумма'];
 const str=(v,max=400)=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=max&&!/[\x00-\x1f]/.test(v)&&!v.startsWith('#');
 if(!p||p.period!=='2026-12'||scope?.role!=='ТМ'||scope.actor!==scope.owner||!Array.isArray(scope.shops)||!scope.shops.length||scope.shops.length!==scope.ownerShops?.length||!['sales','sim'].includes(tab)||q34VmrDate_(today)!==today||!today.startsWith('2026-12-')||!Array.isArray(p.sales)||p.sales.length>60001||JSON.stringify(p.sales[0])!==JSON.stringify(head)||!Array.isArray(p.sim)||p.sim.length>10001||JSON.stringify(p.sim[0])!==JSON.stringify(['Исключение','']))return null;
 const date=q34SelectedDate_(p.goals?.[0]?.[0]);if(!date||!date.startsWith('2026-12-')||date>today)return null;
 const day=+date.slice(-2),asOf=date.split('-').reverse().join('.'),shops=scope.shops;
 if(new Set(shops.map(s=>s.code)).size!==shops.length||new Set(shops.map(s=>norm_(s.name))).size!==shops.length||shops.some(s=>!str(s.code)||!str(s.name)||!str(s.brand)||!scope.ownerShops.some(z=>z.code===s.code&&z.name===s.name&&z.brand===s.brand)))return null;
 const byName=new Map(shops.map(s=>[norm_(s.name),s])),ownerTag=scope.actor,rows=[],exclusions=[];
 for(const r of p.sim.slice(1)){
  if(!Array.isArray(r)||r.length!==2)return null;
  if(r.every(v=>v===''||v===null))continue;
  const product=typeof r[0]==='string'?r[0].trim():'',raw=r[1],flag=raw===0||raw==='0'?0:raw===1||raw==='1'?1:raw===''||raw===null?null:undefined;
  if(!str(product)||flag===undefined)return null;exclusions.push({product,flag});
 }
 for(const r of p.sales.slice(1)){
  if(!Array.isArray(r)||r.length!==11)return null;
  if(r.every(v=>v===''||v===null))continue;
  if(tab==='sim'&&String(r[0]??'').trim()!=='Сим-карты')continue;
  const shop=byName.get(norm_(r[4])),dt=q34SelectedDate_(r[7]),product=typeof r[1]==='string'?r[1].trim():'',group=String(r[0]??'').trim();
  // Legacy owner token is accepted only after independent exact owner context.
  if(!shop||typeof r[3]!=='string'||r[3].trim()!==RAW_.TM||!dt||!dt.startsWith('2026-12-')||dt>date||!str(product)||!Number.isFinite(r[9])||!Number.isFinite(r[10])||!(group===''||str(group)))return null;
  const base={shop:shop.code,ownerTag,day:+dt.slice(-2),product,quantity:r[9]};
  rows.push(tab==='sales'?{...base,group,amount:r[10]}:base);
 }
 const common={period:scope.period,role:'ТМ',shops,ownerTag};
 if(tab==='sales'){
  // Keep the existing paired six-source numerical/identity validator and plan reconciliation.
  const bundle=q34ManagementBuildPair_(p,p,scope);if(!bundle)return null;
  const v=q34ManagementProject_(bundle,bundle,scope,scope,scope);if(!v||v.day!==day)return null;
  const plan={asOf,basisDay:day,weights:v.calendar.conversionDaily,cumulative:v.calendar.goalsCumulative,shops:v.shops.map(z=>({shop:z.shop.code,directions:Object.fromEntries(Object.entries(z.directions).map(([k,x])=>[k,{monthly:x.monthly,state:x.planState}]))}))};
  return {scope:{...common,canDetails:true,canPlan:true,receiptAsOf:asOf,planAsOf:asOf},packet:{period:scope.period,asOf,day,sourceComplete:false,receipts:rows,exclusions,plan}};
 }
 if(!Array.isArray(p.tariffs)||p.tariffs.length>10001||JSON.stringify(p.tariffs[0])!==JSON.stringify(['Тарифы','Группа','Группа для абонемента']))return null;
 const tariffs=[];
 for(const row of p.tariffs.slice(1)){
  if(!Array.isArray(row)||row.length!==3||!row.every(v=>typeof v==='string'))return null;
  if(row.every(v=>!v.trim()))continue;
  const product=row[0].trim(),group=row[1].trim()||null;
  if(!str(product)||!(group===null||str(group)))return null;
  tariffs.push({product,group});
 }
 return {scope:{...common,canSim:true},packet:{period:scope.period,asOf,day,sourceComplete:false,rows,tariffs,exclusions}};
}
function q34SelectedReportRoute_(req){
 try{
  if(req?.action!=='q34_selected_report_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
  if(Object.keys(req).length!==4||Object.keys(req).some(k=>!['action','token','tab','selection'].includes(k))||!['sales','sim'].includes(req.tab)||!(req.selection===null||typeof req.selection==='string'&&req.selection.trim()===req.selection&&req.selection.length>0&&req.selection.length<=200))return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>q34SessionEnabled_(props)&&props.getProperty('Q34_SELECTED_REPORTS_ENABLED')==='1';
  if(!enabled())return {error:'feature_disabled'};
  const ss=ss_(),first=q34SystemActor_(ss,req.token);if(first.error)return first;
  if(first.user.manager!==true||first.user.roleTitle!=='ТМ')return {error:'forbidden'};
  const fp=q34SystemActorFingerprint_(first),today=Utilities.formatDate(new Date(),'Europe/Moscow','yyyy-MM-dd');
  const context=()=>{if(!enabled())return null;const c=q34ManagementContext_(ss,req.token);return c?.scope?.role==='ТМ'&&c.scope.actor===first.user.key&&c.scope.owner===first.user.key?c:null;};
  const a=context();if(!a)return {error:'scope_unavailable'};
  if(req.selection!==null&&!a.scope.shops.some(s=>s.code===req.selection))return {error:'forbidden'};
  const read=c=>req.tab==='sales'?q34ManagementPacket_(ss,c):q34SelectedSimPacket_(ss,c);
  const x=read(a);if(!x)return {error:'source_unavailable'};
  const b=context();if(!b||JSON.stringify(a)!==JSON.stringify(b))return {error:'scope_changed'};
  const y=read(b);if(!y||JSON.stringify(x)!==JSON.stringify(y))return {error:'source_changed'};
  const entry=q34SelectedReportEntry_(x.packet,a.scope,req.tab,today);if(!entry)return {error:'source_unavailable'};
  const tabs={sales:req.tab==='sales',sim:req.tab==='sim',recon:false},actions=Object.fromEntries(Object.keys(tabs).map(k=>[k,{text:false,xlsx:false}]));
  const scope={role:'TM',period:a.scope.period,shops:a.scope.shops,canPlan:req.tab==='sales',tabs,actions};
  const report=q34SelectedReportKernel_(scope,entry,req.tab,req.selection);
  if(!report)return {error:'source_unavailable'};
  const c=context();if(!c||JSON.stringify(a)!==JSON.stringify(c))return {error:'scope_changed'};
  const last=q34SystemActor_(ss,req.token);if(last.error)return last;
  if(q34SystemActorFingerprint_(last)!==fp)return {error:'scope_changed'};
  if(!enabled())return {error:'feature_disabled'};
  if(Utilities.formatDate(new Date(),'Europe/Moscow','yyyy-MM-dd')!==today)return {error:'source_changed'};
  return {ok:true,actor:last.user.name,report:{...report,sourceComplete:false,payrollConfirmed:false,productionReady:false}};
 }catch(e){return {error:'source_unavailable'};}
}

 // Own-only reconciliation candidate: SIM 1C observed only when independently paired
 // raw and historical pivot series agree. Other legacy sources withheld pending dated
 // identity evidence. No near/plan/export grant.
function q34ReconciliationProject_(snapshot,scope,today){
 if(!snapshot||snapshot.format!=='management-snapshot-audit-v1'||snapshot.period!=='2026-12'||snapshot.role!==scope.role||!['РТТ','УТТ'].includes(scope.role)||snapshot.sourceComplete!==false||snapshot.payrollConfirmed!==false||snapshot.productionReady!==false||snapshot.servingReady!==false||snapshot.auditOnly!==true||!Array.isArray(scope.shops)||!scope.shops.length||scope.shops.length>2000||!Array.isArray(snapshot.shops)||snapshot.shops.length!==scope.shops.length)return null;
 const day=snapshot.day,date=q34SelectedDate_(snapshot.asOf);
 if(!Number.isSafeInteger(day)||day<1||day>31||!date||!date.startsWith('2026-12-')||+date.slice(-2)!==day||date>today||q34VmrDate_(today)!==today)return null;
 const ids=new Set(),rows=[];
 for(const shop of scope.shops){
  if(typeof shop.code!=='string'||!shop.code.trim()||shop.code.length>200||['all','__proto__','constructor','prototype'].includes(shop.code)||ids.has(shop.code))return null;
  ids.add(shop.code);const hits=snapshot.shops.filter(x=>x.shop?.code===shop.code&&x.shop?.name===shop.name&&x.shop?.brand===shop.brand);
  if(hits.length!==1)return null;
  const s=hits[0].directions?.sim;
  if(s?.unit!=='count'||s.complete!==false||!Array.isArray(s.days)||s.days.length!==day)return null;
  const values=[];for(let i=0;i<day;i++){const d=s.days[i];
   if(!d||d.day!==i+1||!['matched','different','raw_only','pivot_only','both_absent'].includes(d.comparison)||!['observed_raw','unknown'].includes(d.observation)||!(d.value===null||Number.isFinite(d.value)&&Math.abs(d.value)<=Number.MAX_SAFE_INTEGER))return null;
   if(d.comparison==='matched'&&(d.observation!=='observed_raw'||d.value===null))return null;
   values.push(d.comparison==='matched'?d.value:null);
  }
  rows.push({code:shop.code,name:shop.name,brand:shop.brand,values});
 }
 return {format:'q34-local-reconciliation-v1',period:'2026-12',role:scope.role,asOf:date,cutoff:day,shops:rows,withheld:['traffic','simOp','inactive','active'],canPlan:false,near:[],actions:{chart:false,card:false,text:false,xlsx:false},auditOnly:true,sourceComplete:false,servingReady:false,productionReady:false,payrollConfirmed:false};
}
function q34ReconciliationRoute_(req){
 try{
  if(req?.action!=='q34_reconciliation_get'||typeof req.token!=='string'||!req.token)return {error:'auth'};
  if(Object.keys(req).length!==2||Object.keys(req).some(k=>!['action','token'].includes(k)))return {error:'bad_request'};
  const props=PropertiesService.getScriptProperties(),enabled=()=>q34SessionEnabled_(props)&&props.getProperty('Q34_RECONCILIATION_ENABLED')==='1';
  if(!enabled())return {error:'feature_disabled'};
  const ss=ss_(),first=q34SystemActor_(ss,req.token);if(first.error)return first;
  if(first.user.manager!==true||!['РТТ','УТТ'].includes(first.user.roleTitle))return {error:'forbidden'};
  const fp=q34SystemActorFingerprint_(first),today=Utilities.formatDate(new Date(),'Europe/Moscow','yyyy-MM-dd');
  const context=()=>{if(!enabled())return null;const c=q34ManagementContext_(ss,req.token);return c?.scope?.role===first.user.roleTitle&&c.scope.actor===first.user.key&&c.scope.actor!==c.scope.owner?c:null;};
  let traffic=null;
  const report=q34ManagementOrchestrate_(context,c=>{
   const base=q34ManagementPacket_(ss,c);if(!base)return null;
   traffic=q34ReconciliationTrafficRead_(ss,c);
   return {...base,traffic}; // raw auxiliary grid also compared before projection
  },q34ManagementBuildPair_,(a,b,before,after,last)=>{
   const snapshot=q34ManagementProject_(a,b,before,after,last);
   const report=snapshot?q34ReconciliationProject_(snapshot,before,today):null;
   if(!report)return null;
   const tr=traffic?q34ReconciliationTraffic_(traffic.grid,before,today,report.cutoff):null;
   if(!tr)return report; // explicit original withheld status, not stale fallback
   return {...report,format:'q34-local-reconciliation-v2',traffic:tr,withheld:['simOp','inactive','active']};
  });
  const last=q34SystemActor_(ss,req.token);if(last.error)return last;
  if(q34SystemActorFingerprint_(last)!==fp)return {error:'scope_changed'};
  if(!enabled())return {error:'feature_disabled'};
  if(Utilities.formatDate(new Date(),'Europe/Moscow','yyyy-MM-dd')!==today)return {error:'source_changed'};
  if(!report||report.error)return report||{error:'source_unavailable'};
  return {ok:true,actor:last.user.name,report};
 }catch(e){return {error:'source_unavailable'};}
}


 // Dated traffic observation. Name + explicit owner + independently unique mapping
 // are required; never use the legacy surname total or blank owner rows.
function q34ReconciliationTraffic_(grid,scope,today,cutoff){
 try{
  if(!Array.isArray(grid)||grid.length<5||grid.length>5000||!scope||!Array.isArray(scope.shops)||!scope.shops.length||!Number.isSafeInteger(cutoff)||cutoff<1||cutoff>31||q34VmrDate_(today)!==today||!today.startsWith('2026-12-'))return null;
  const blank=x=>x===null||x===undefined||x==='',owner=scope.owner,legacy=norm_(RAW_.TM);
  const knownOwner=x=>typeof x==='string'&&(norm_(x)===owner||norm_(x)===legacy&&owner.split(' ')[0]===legacy);
  const dates=x=>{
   if(typeof x==='number')return q34SelectedDate_(x);
   if(typeof x!=='string')return '';
   const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4}) 12:00:00 AM$/.exec(x);
   return m?q34VmrDate_(m[2].padStart(2,'0')+'.'+m[1].padStart(2,'0')+'.'+m[3]):q34SelectedDate_(x);
  };
  if(!grid.every(r=>Array.isArray(r)&&r.length===33&&r.every(x=>blank(x)||typeof x==='string'||Number.isFinite(x))))return null;
  const hits=grid.map((r,i)=>norm_(r[1])==='магазин'?i:-1).filter(i=>i>=0);
  if(hits.length!==1)return null;const hr=hits[0],h=grid[hr];
  if(!blank(h[0]))return null;
  const cols=[];let ended=false;
  for(let i=2;i<33;i++){if(blank(h[i])){ended=true;continue}const d=dates(h[i]);if(ended||!d||!d.startsWith('2026-12-')||d>today||+d.slice(-2)!==i-1)return null;cols.push(d)}
  if(!cols.length)return null;
  const throughDay=Math.min(cols.length,cutoff),rows=[];
  for(const shop of scope.shops){
   const candidates=grid.slice(hr+1).filter(r=>norm_(r[1])===norm_(shop.name)),r=candidates[0],values=Array(cutoff).fill(null);
   if(candidates.length===1&&knownOwner(r[0])&&r.slice(2+cols.length).every(blank)){
    for(let i=0;i<throughDay;i++){const x=r[i+2];if(Number.isSafeInteger(x)&&x>=0)values[i]=x;}
   }
   rows.push({code:shop.code,values});
  }
  return {asOf:cols.at(-1),throughDay,rows};
 }catch{return null}
}
function q34ReconciliationTrafficRead_(ss,ctx){
 try{
  if(!ctx||ss.getId()!==ctx.mainId||ss.getSpreadsheetTimeZone()!=='Europe/Moscow'||q34ManagementRevision_(ctx.mainId)!==ctx.revisions.main||q34ManagementRevision_(ctx.bookId)!==ctx.revisions.mapping)return null;
  const sh=q34ManagementUniqueSheet_(ss,'Трафик');if(!sh)return null;
  const last=sh.getLastRow(),width=sh.getMaxColumns(),sid=sh.getSheetId();
  if(!Number.isSafeInteger(last)||last<5||last>5000||!Number.isSafeInteger(width)||width<33||!Number.isSafeInteger(sid))return null;
  const raw=sh.getRange(1,1,last,33).getValues(),grid=raw.map(r=>r.map(v=>v instanceof Date?Utilities.formatDate(v,'Europe/Moscow','dd.MM.yyyy'):v));
  if(q34ManagementRevision_(ctx.mainId)!==ctx.revisions.main||q34ManagementRevision_(ctx.bookId)!==ctx.revisions.mapping||kpiSpreadsheetIdRaw_(ss)!==ctx.bookId)return null;
  return {sid,last,grid};
 }catch{return null}
}
