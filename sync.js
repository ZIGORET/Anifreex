"use strict";
// ---------------------------------- синхронизация по коду ------------------
// Переносит данные между устройствами без регистрации. Данные лежат на
// Cloudflare Worker в KV по маршрутам GET/PUT /sync/{code}; ключ в KV — это
// SHA-256 от кода, сам код на сервере не хранится. Без кода этот блок ничего
// не делает: приложение работает как раньше.
//
// Что переносится: списки и прогресс по сериям (hk:db), позиции просмотра
// (hk:res), настройки (hk:set) и тема, статистика (hk:ach), достижения
// (hk:ach:u), история просмотра (hk:log). Кэш каталога и временные данные
// (hk:host, hk:neCheck) не синхронизируются.
//
// Правила слияния: локальные данные не теряются. Списки объединяются по id
// аниме, побеждает более свежая запись (по времени ts), отмеченные серии
// объединяются; позиции просмотра берётся большая; настройки, статистика и
// прочее — более свежие. Записи без времени считаются самыми старыми.

const SKEY = "hk:sync:code", SAT = "hk:sync:at", SERR = "hk:sync:err";
// алфавит без похожих символов: нет 0, O, 1, I
const SYNC_ALPH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const SYNC_RE = /^ANX-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/;
const SYNC_MAX = 512 * 1024;   // как на сервере
const SYNC_DELAY = 2500;       // отправка через 2,5 с после изменения
// ключи, изменения которых запускают отложенную отправку
const SYNC_WATCH = new Set(["hk:db", "hk:res", "hk:set", "hk:setTs", "hk:ach", "hk:ach:u", "hk:log", "hk:since", "hk:lastExp", "hk:theme"]);

const syncCode = () => { try { return localStorage.getItem(SKEY) || ""; } catch (e){ return ""; } };
// адрес сервера синхронизации — тот же воркер, что и посредник
const syncBase = () => String((S && S.proxy) || DEFAULT_PROXY || "").replace(/\/+$/, "");
const syncNum = x => (typeof x === "number" && isFinite(x)) ? x : 0;

// ---- генерация и разбор кода (ANX-XXXX-XXXX) -----------------------------
function syncGenCode(){
  const c = (typeof crypto !== "undefined" && crypto) || window.crypto;
  const a = new Uint8Array(8); c.getRandomValues(a);
  let s = ""; for (let i = 0; i < 8; i++) s += SYNC_ALPH[a[i] % SYNC_ALPH.length];
  return "ANX-" + s.slice(0, 4) + "-" + s.slice(4);
}
function syncNorm(v){
  const s = String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^ANX[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/.test(s)) return "";
  return "ANX-" + s.slice(3, 7) + "-" + s.slice(7);
}

// ---- слияние (всё идемпотентно: повторный проход ничего не меняет) -------
function syncMergeDb(a, b){
  a = a || {}; b = b || {};
  const out = {}, keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys){
    const x = a[k], y = b[k];
    if (!x){ out[k] = y; continue; }
    if (!y){ out[k] = x; continue; }
    const nx = syncNum(x.ts), ny = syncNum(y.ts);
    const base = { ...(ny > nx ? y : x) };            // более свежая запись
    const sxa = x.seen || [], sxb = y.seen || [];
    if (sxa.length || sxb.length) base.seen = [...new Set([...sxa, ...sxb])].sort(numSort);
    const mxs = [x.maxEp, y.maxEp].filter(v => v != null);
    if (mxs.length) base.maxEp = Math.max(...mxs);
    const eps = [x.ep, y.ep].filter(v => v != null);
    if (eps.length) base.ep = Math.max(...eps);
    const aid = x.anixId || y.anixId;
    if (aid) base.anixId = aid;
    base.ts = Math.max(nx, ny);
    out[k] = base;
  }
  return out;
}
// Позиции просмотра. Новый формат: {t,d,ts} — время, длительность, время
// изменения. При конфликте побеждает запись с более свежим ts; для старых
// числовых значений ts считаем 0 (самые старые), а t — само число.
function syncResEntry(e){
  if (e == null) return null;
  if (typeof e === "number") return { t: syncNum(e), d: 0, ts: 0 };
  return { t: syncNum(e.t), d: syncNum(e.d), ts: syncNum(e.ts) };
}
function syncMergeRes(a, b){
  const out = {};
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  for (const k of keys){
    const x = syncResEntry((a || {})[k]), y = syncResEntry((b || {})[k]);
    if (!x){ out[k] = y; continue; }
    if (!y){ out[k] = x; continue; }
    out[k] = (y.ts > x.ts) ? y : x;
  }
  return out;
}
function syncMergeLog(a, b){
  const m = new Map();
  [...(a || []), ...(b || [])].forEach(e => {
    if (!e) return;
    const k = e.k + "|" + e.e + "|" + e.ts;
    if (!m.has(k)) m.set(k, e);
  });
  return [...m.values()].sort((x, y) => syncNum(y.ts) - syncNum(x.ts)).slice(0, 500);
}
function syncMergeAch(a, b){          // счётчики: суммарно, но идемпотентно
  a = a || {}; b = b || {};
  const out = { eps: Math.max(syncNum(a.eps), syncNum(b.eps)), night: Math.max(syncNum(a.night), syncNum(b.night)) };
  if (a.day === b.day){ out.day = a.day; out.dayEps = Math.max(syncNum(a.dayEps), syncNum(b.dayEps)); }
  else if ((a.day || "") >= (b.day || "")){ out.day = a.day; out.dayEps = syncNum(a.dayEps); }
  else { out.day = b.day; out.dayEps = syncNum(b.dayEps); }
  return out;
}
function syncMergeAchU(a, b){         // достижения: объединение (ранняя дата побеждает)
  a = a || {}; b = b || {};
  const out = { ...a };
  for (const k in b) out[k] = out[k] ? Math.min(out[k], b[k]) : b[k];
  return out;
}
function syncMerge(l, r){
  l = l || {}; r = r || {};
  const useRemote = syncNum(r.setTs) > syncNum(l.setTs);   // настройки — более свежие целиком
  const sv = [syncNum(l.since), syncNum(r.since)].filter(x => x > 0);
  return {
    v: 1,
    db: syncMergeDb(l.db, r.db),
    res: syncMergeRes(l.res, r.res),
    set: useRemote ? (r.set || {}) : (l.set || {}),
    setTs: Math.max(syncNum(l.setTs), syncNum(r.setTs)),
    theme: useRemote ? (r.theme || "") : (l.theme || ""),
    ach: syncMergeAch(l.ach, r.ach),
    achU: syncMergeAchU(l.achU, r.achU),
    log: syncMergeLog(l.log, r.log),
    since: sv.length ? Math.min(...sv) : 0,
    lastExp: Math.max(syncNum(l.lastExp), syncNum(r.lastExp))
  };
}
// стабильная сериализация — чтобы сравнивать данные независимо от порядка ключей
const syncStable = o => JSON.stringify(o, (k, v) =>
  v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(x => [x, v[x]]))
    : v);

// ---- чтение локальных данных и их применение -----------------------------
function syncSnapshot(){
  const set = { ...S };
  delete set.avatarImg;                // фото профиля не переносим (может быть тяжёлым)
  return {
    v: 1,
    db: db || {},
    res: store.get("hk:res") || {},
    set, setTs: syncNum(store.get("hk:setTs")),
    theme: store.get("hk:theme") || "",
    ach: store.get("hk:ach") || {},
    achU: store.get("hk:ach:u") || {},
    log: store.get("hk:log") || [],
    since: syncNum(store.get("hk:since")),
    lastExp: syncNum(store.get("hk:lastExp"))
  };
}
function syncApply(m){
  if (!m) return;
  syncApplying = true;
  try {
    db = m.db || {};
    _origSet("hk:db", db);
    _origSet("hk:res", m.res || {});
    const keepImg = S.avatarImg;
    Object.assign(S, m.set || {});
    S.avatarImg = keepImg;             // своё фото остаётся
    _origSet("hk:set", S);
    _origSet("hk:setTs", syncNum(m.setTs));
    if (m.theme) _origSet("hk:theme", m.theme);
    _origSet("hk:ach", m.ach || {});
    _origSet("hk:ach:u", m.achU || {});
    _origSet("hk:log", m.log || []);
    _origSet("hk:since", syncNum(m.since));
    _origSet("hk:lastExp", syncNum(m.lastExp));
  } finally { syncApplying = false; }
  // подтягиваем оформление и обновляем открытый экран
  try {
    setTheme(store.get("hk:theme") || "auto");
    setAccent(S.accent); setDens(S.dens); setGlass(S.glass !== false); brutApply();
    if (typeof uiApply === "function") uiApply();
    if (location.hash.startsWith("#/settings")) syncUI(); else route();
  } catch(e){}
}

// ---- сеть -----------------------------------------------------------------
let syncTimer = 0, syncBusy = false, syncApplying = false, syncErrShown = "";
function syncSchedule(){
  if (!syncCode()) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { syncPush().catch(() => {}); }, SYNC_DELAY);
}
async function syncReq(method, body){
  const code = syncCode(), base = syncBase();
  if (!code) throw new Error("код не задан");
  if (!base) throw new Error("не задан адрес сервера");
  const opts = { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body || undefined, cache: "no-store" };
  if (typeof AbortSignal !== "undefined" && AbortSignal.timeout) opts.signal = AbortSignal.timeout(15000);
  const r = await fetch(base + "/sync/" + encodeURIComponent(code), opts);
  let j = null; try { j = await r.json(); } catch (e){}
  if (!r.ok || !j || j.ok === false) throw new Error((j && j.error) || ("HTTP " + r.status));
  return j;
}
async function syncPush(snap){
  const s = snap || syncSnapshot();
  const body = JSON.stringify(s);
  if (body.length > SYNC_MAX) { syncFail({ message: "данных слишком много" }); return; }
  if (syncBusy) return;
  syncBusy = true;
  try { await syncReq("PUT", body); syncOk(); }
  catch (e){ syncFail(e); throw e; }
  finally { syncBusy = false; }
}
// Скачивание и слияние. Данные с сервера локально применяются, но обратно
// отправляются только если объединённый результат отличается от серверного —
// это исключает зацикливание.
async function syncPull(){
  if (!syncCode()) return;
  try {
    const j = await syncReq("GET");
    const remote = j.data;
    const local = syncSnapshot();
    if (!remote || typeof remote !== "object"){
      await syncPush(local);           // на сервере пусто — загружаем локальные данные
      return;
    }
    const merged = syncMerge(local, remote);
    syncApply(merged);
    if (syncStable(merged) !== syncStable(remote)) await syncPush(merged);
    else syncOk();
  } catch (e){ syncFail(e); throw e; }
}

// ---- статус ---------------------------------------------------------------
function syncOk(){
  try { localStorage.setItem(SAT, String(Date.now())); localStorage.removeItem(SERR); } catch (e){}
  syncErrShown = "";
  syncRenderStatus();
}
function syncFail(e){
  const msg = String((e && e.message) || e || "ошибка");
  try { localStorage.setItem(SERR, msg); } catch (x){}
  syncRenderStatus();
  if (msg !== syncErrShown){ syncErrShown = msg; try { toast("Синхронизация: " + msg); } catch (x){} }
}
function syncStatusText(){
  if (!syncCode()) return "Не подключено.";
  const at = syncNum(store.get(SAT)), err = (function(){ try { return localStorage.getItem(SERR) || ""; } catch (e){ return ""; } })();
  const when = at ? new Date(at).toLocaleString("ru", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "ещё не было";
  return "Подключено. Последняя синхронизация: " + when + "." + (err ? " Ошибка: " + err : "");
}
function syncRenderStatus(){
  const el = document.getElementById("syncstat");
  if (el) el.textContent = syncStatusText();
}

// ---- интерфейс в настройках ----------------------------------------------
function syncBoxInner(){
  const code = syncCode();
  if (!code){
    return `<div style="margin:2px 0 8px">Синхронизация переносит данные между устройствами по коду — регистрация не нужна.</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <input class="inp" id="syncinp" placeholder="ANX-XXXX-XXXX" maxlength="13" autocapitalize="characters" autocomplete="off" spellcheck="false" style="min-width:180px" aria-label="Код синхронизации">
        <button class="btn pri" id="syncconnect">Подключить</button>
        <button class="btn" id="synccreate">Создать код</button>
      </div>
      <div class="dim" id="syncstat" style="margin-top:8px">${syncStatusText()}</div>
      <div class="dim" style="margin-top:6px">Нет кода? Создайте его на первом устройстве и введите здесь на втором.</div>`;
  }
  return `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <code style="font-size:17px;letter-spacing:1px">${code}</code>
      <button class="btn" id="synccopy">Копировать</button>
    </div>
    <div class="dim" id="syncstat" style="margin-top:8px">${syncStatusText()}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
      <button class="btn" id="syncnow">Синхронизировать сейчас</button>
      <button class="btn" id="syncoff">Отключить синхронизацию</button>
    </div>
    <div class="dim" style="margin-top:6px">Переносятся списки, прогресс, настройки, статистика и достижения. Кэш каталога не синхронизируется.</div>`;
}
function syncCopy(text){
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast("Код скопирован")).catch(() => window.prompt("Скопируйте код:", text));
  else window.prompt("Скопируйте код:", text);
}
function syncUI(){
  const box = document.getElementById("syncbox");
  if (!box) return;
  box.innerHTML = syncBoxInner();
  const create = document.getElementById("synccreate");
  if (create) create.onclick = () => {
    const code = syncGenCode();
    try { localStorage.setItem(SKEY, code); localStorage.setItem(SAT, "0"); localStorage.removeItem(SERR); } catch (e){}
    toast("Код создан");
    syncUI();
    syncPull().catch(() => {});
  };
  const connect = document.getElementById("syncconnect");
  if (connect) connect.onclick = () => {
    const inp = document.getElementById("syncinp");
    const code = syncNorm(inp ? inp.value : "");
    if (!code) return toast("Введите код вида ANX-XXXX-XXXX");
    try { localStorage.setItem(SKEY, code); localStorage.removeItem(SERR); } catch (e){}
    toast("Подключаю…");
    syncUI();
    syncPull().then(() => toast("Данные синхронизированы")).catch(() => {});
  };
  const copy = document.getElementById("synccopy");
  if (copy) copy.onclick = () => syncCopy(syncCode());
  const now = document.getElementById("syncnow");
  if (now) now.onclick = async () => {
    toast("Синхронизирую…");
    try { await syncPull(); toast("Готово"); } catch (e){}
  };
  const off = document.getElementById("syncoff");
  if (off) off.onclick = () => {
    try { localStorage.removeItem(SKEY); localStorage.removeItem(SERR); } catch (e){}
    clearTimeout(syncTimer);
    toast("Синхронизация отключена. Локальные данные остались.");
    syncUI();
  };
}

// ---- запуск ---------------------------------------------------------------
function syncInit(){
  if (!syncCode()) return;
  syncPull().catch(() => {});
}
// подменяем store.set: помечаем время изменения настроек и планируем отправку
const _origSet = store.set.bind(store);
store.set = function(k, v){
  _origSet(k, v);
  if (syncApplying) return;
  if (k === "hk:set") _origSet("hk:setTs", Date.now());
  if (SYNC_WATCH.has(k) && syncCode()) syncSchedule();
};
// скачивание при запуске приложения
addEventListener("load", () => setTimeout(syncInit, 900));
// восстановление связи
addEventListener("online", () => { if (syncCode()) syncPull().catch(() => {}); });
