"use strict";

/* ===================== Блок 1 ===================== */
try{var _s=JSON.parse(localStorage.getItem("hk:set"))||{};document.documentElement.dataset.theme=JSON.parse(localStorage.getItem("hk:theme"))||(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");if(_s.dens)document.documentElement.dataset.dens=_s.dens;if(_s.glass===false)document.documentElement.dataset.glass="off";
/* режим отображения: ставим data-layout/data-lay ещё до отрисовки, чтобы не было
   вспышки чужой вёрстки (mobile-first, планшет и ПК — по ширине). */
(function(){var L=_s.layout||"auto",w=window.innerWidth||document.documentElement.clientWidth||375;var lay=L==="phone"?"phone":L==="pc"?"pc":L==="tablet"?(w>=1024?"twide":"tport"):(w<768?"phone":w<1024?"tport":w<1280?"twide":"pc");var r=document.documentElement;r.dataset.layout=L;r.dataset.lay=lay})()}catch(e){}

/* ===================== Блок 2 ===================== */

"use strict";
// ==========================================================================
// anifreex (ANIXART) — дизайн из проекта Anifreex, данные — Anixart API —
// тот же API-контур, что использует AnixApp (api-s.anixsekai.com + резервные
// хосты). Запросы идут напрямую из браузера (CORS открыт). Источники озвучек и
// серии берутся из Anixart, плеер встраивается через iframe.
// ==========================================================================
const APP_NAME = "anifreex";
const API_HOSTS = [
  "https://api-s.anixsekai.com",
  "https://api.anixart.app",
  "https://api.anixart.tv",
  "https://api.anixapp.com/anixart-api"
];
const ANIX_UA = "AnixartApp/10.5-26101718 (Android 9; SDK 28; x86_64; ROG ASUS AI2201_B; ru)";
const HOST_KEY = "hk:host";

const ST = {watching:"Смотрю", planned:"В планах", completed:"Просмотрено", postponed:"Отложено", dropped:"Брошено"};
const COL = {watching:"#2fb877", planned:"#3b8def", completed:"#7a5cf0", postponed:"#e89a1e", dropped:"#e5484d"};
// категории Anixart: 1 — сериал, 2 — фильм, 3 — OVA, 4 — дорама
const KINDS = [["","Все"],["1","Сериал"],["2","Фильм"],["3","OVA"],["4","Дорама"]];
// жанры Anixart — строки в нижнем регистре (как в фильтре приложения)
const GENRES = ["экшен","приключения","фэнтези","комедия","романтика","драма","сёнен","сёдзё","сэйнэн","дзёсей","повседневность","сверхъестественное","фантастика","триллер","психологическое","школа","спорт","музыка","исторический","военное","боевые искусства","меха","детектив","ужасы","исэкай","пародия","тайна"];
const QUAL = ["1080p","720p","480p","360p"];
// предпочитаемая озвучка — совпадение по подстроке в названии дорожки Anixart
const VOICES = [["","Авто"],["AniLibria","AniLibria"],["Studio Band","Studio Band"],["AniDUB","AniDUB"],["Kansai","Kansai"],["SHIZA","SHIZA"],["JAM","JAM"],["Onibaku","Onibaku"],["AnimeVost","AnimeVost"],["AnimeJoy","AnimeJoy"]];
const KIND_NAME = {"1":"Сериал","2":"Фильм","3":"OVA","4":"Дорама","6":"Спешл"};
const STATUS_NAME = {"1":"Вышел","2":"Выходит","3":"Анонс"};

const $ = s => document.querySelector(s), app = $("#app");
// Название в логотипе: последняя буква обёрнута в span — так её можно отдельно
// окрасить (в «Обновлённой» — акцентным цветом). В «Классике» span без стилей.
document.getElementById("nm").innerHTML = APP_NAME.slice(0, -1) + '<span class="x">' + APP_NAME.slice(-1) + "</span>";

const plur = (n, one, few, many) => { const a = n % 10, b = n % 100; return n + " " + (a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many); };
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const numSort = (a, b) => (+a || 0) - (+b || 0);

// ---------------------------------- иконки (SVG) --------------------------
// Единый набор линейных иконок вместо эмодзи. Наследуют цвет текста, аккуратно
// масштабируются и выглядят одинаково на всех системах (эмодзи у каждого свои).
const ICONS = {
  // навигация
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  list: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  catalog: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4.5v4.5h4.5"/><path d="M12 7.5V12l3.2 2"/>',
  seen: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4.5v4.5h4.5"/><path d="M12 7.5V12l3.2 2"/>',
  // действия
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  contrast: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none"/>',
  shuffle: '<path d="M16 3h5v5"/><path d="M4 20L21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/><path d="M12 14v4M9 21h6M10 17h4"/>',
  sparkles: '<path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z"/><path d="M18.5 14l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  check: '<path d="M5 12l5 5L20 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>',
  'rotate-ccw': '<path d="M3 12a9 9 0 1 0 2.6-6.4"/><path d="M3 3v6h6"/>',
  send: '<path d="M22 3L11 14"/><path d="M22 3l-7 18-4-7-7-4z"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 3.9M15.4 6.6l-6.8 3.9"/>',
  edit: '<path d="M4 20h4L20 8l-4-4L4 16z"/><path d="M14 6l4 4"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1 0 1.6-.7 1.6-1.5 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.8.7-1.5 1.6-1.5H16a5 5 0 0 0 5-5c0-4.5-4-7.8-9-7.8z"/><circle cx="7.5" cy="12" r="1"/><circle cx="10" cy="8.5" r="1"/><circle cx="14.5" cy="8.5" r="1"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  database: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  tree: '<path d="M12 3l5 8h-3l4 6H6l4-6H7z"/><path d="M12 17v4"/>',
  bell: '<path d="M6 16v-4a6 6 0 0 1 12 0v4l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  // плеер
  'play-fill': '<path d="M8 5v14l11-7z"/>',
  'pause-fill': '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>',
  volume: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 8.5a5 5 0 0 1 0 7"/><path d="M18.5 6a8 8 0 0 1 0 12"/>',
  'volume-x': '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l4 6M21 9l-4 6"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  pip: '<rect x="3" y="4" width="18" height="16" rx="2.4"/><rect x="12" y="12" width="7" height="5" rx="1.4"/>',
  ffw: '<path d="M5 5l7 7-7 7zM13 5l7 7-7 7z"/>',
  'chevron-left': '<path d="M15 5l-7 7 7 7"/>',
  'chevron-right': '<path d="M9 5l7 7-7 7"/>',
  'chevron-down': '<path d="M5 9l7 7 7-7"/>',
  'chevron-up': '<path d="M19 15l-7-7-7 7"/>',
  external: '<path d="M14 4h6v6"/><path d="M20 4l-8 8"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
  'arrow-up': '<path d="M12 19V5M5 12l7-7 7 7"/>',
  'arrow-left': '<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7-2.7"/>',
  // метки
  star: '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  'star-fill': '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  heart: '<path d="M12 20s-7-4.4-9.2-8.2A5 5 0 0 1 12 6.2a5 5 0 0 1 9.2 5.6C19 15.6 12 20 12 20z"/>',
  'heart-fill': '<path d="M12 20s-7-4.4-9.2-8.2A5 5 0 0 1 12 6.2a5 5 0 0 1 9.2 5.6C19 15.6 12 20 12 20z"/>',
  // аватары (значки пользователя)
  fox: '<path d="M4 5l3.5 4.5h9L20 5l-1 8.5a7 7 0 0 1-14 0z"/><circle cx="9" cy="12" r="1.1"/><circle cx="15" cy="12" r="1.1"/><path d="M12 15l-1.4 1.4h2.8z"/>',
  cat: '<path d="M5 6l3 3h8l3-3-1 8a6 6 0 0 1-12 0z"/><circle cx="9.5" cy="11.5" r="1.1"/><circle cx="14.5" cy="11.5" r="1.1"/><path d="M12 14.5v1.4"/>',
  wolf: '<path d="M4 6l3 2 5-3 5 3 3-2-1.5 9a6.5 6.5 0 0 1-13 0z"/><circle cx="9" cy="12" r="1.1"/><circle cx="15" cy="12" r="1.1"/>',
  panda: '<circle cx="12" cy="12" r="8"/><path d="M6 5l3 2.2M18 5l-3 2.2"/><circle cx="9.5" cy="11" r="1.7" fill="currentColor" stroke="none"/><circle cx="14.5" cy="11" r="1.7" fill="currentColor" stroke="none"/>',
  owl: '<path d="M6 12a6 6 0 0 1 12 0v3a6 6 0 0 1-12 0z"/><circle cx="9.5" cy="12" r="1.9"/><circle cx="14.5" cy="12" r="1.9"/><path d="M6 8l2 2M18 8l-2 2"/>',
  flower: '<circle cx="12" cy="12" r="2.3"/><circle cx="12" cy="6.6" r="2.5"/><circle cx="12" cy="17.4" r="2.5"/><circle cx="6.6" cy="12" r="2.5"/><circle cx="17.4" cy="12" r="2.5"/>',
  penguin: '<path d="M12 4a5 5 0 0 1 5 5v6a5 5 0 0 1-10 0V9a5 5 0 0 1 5-5z"/><circle cx="12" cy="10" r="1.4" fill="currentColor" stroke="none"/><path d="M10 14h4"/>',
  frog: '<circle cx="9" cy="7.5" r="2"/><circle cx="15" cy="7.5" r="2"/><path d="M5 13a7 7 0 0 0 14 0c0-1.1-.9-2-2-2H7c-1.1 0-2 .9-2 2z"/>'
};
const AVATARS = ["fox", "cat", "wolf", "panda", "owl", "flower", "penguin", "frog"];
const avName = v => AVATARS.includes(v) ? v : "fox";
function svg(n, s = 22, w = 1.8){
  const def = ICONS[n] || "";
  const f = /-fill$/.test(n);
  return `<svg class="ic" viewBox="0 0 24 24" width="${s}" height="${s}" fill="${f ? "currentColor" : "none"}" stroke="${f ? "none" : "currentColor"}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${def}</svg>`;
}

const store = {
  get(k){ try { return JSON.parse(localStorage.getItem(k)); } catch(e){ return null; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} }
};
let db = store.get("hk:db") || {};
let tt;
function toast(t, ic){ if (S.toasts === "0") return; const e = $("#toast"); e.innerHTML = (ic ? svg(ic, 18) + " " : "") + esc(t); e.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => e.classList.remove("on"), 2200); }

// ---------------------------------- настройки -----------------------------
// Посредник по умолчанию — вшит в код, чтобы свой плеер работал «из коробки».
// Поле в настройках можно очистить: тогда пойдёт публичная цепочка прокси, а при
// её неудаче — авто-откат на резервный плеер.
const DEFAULT_PROXY = "https://anifreex.igorkorobko88.workers.dev";
const S = {name:"Аниме-фан", avatar:"fox", avatarImg:"", q:"720p", accent:"", dens:"", design:"classic", layout:"auto", autoplay:true, voice:"", prog:true, related:true, rnd:true, hideSeen:false, glass:true, newyear:true, own:true, proxy:DEFAULT_PROXY, rate:"1", skip:"btn", ...(store.get("hk:set") || {})};
const saveS = () => store.set("hk:set", S);
const avatarHTML = cls => `<div class="${cls}">${S.avatarImg ? `<img src="${esc(S.avatarImg)}" alt="">` : svg(avName(S.avatar))}</div>`;
const THEMES = ["dark", "light", "amoled"];
const TH_ICON = {dark:"moon", light:"sun", amoled:"contrast"};
const TH_NAME = {dark:"тёмная", light:"светлая", amoled:"AMOLED"};
function setTheme(t){
  if (t === "auto") { try { localStorage.removeItem("hk:theme"); } catch(e){} } else store.set("hk:theme", t);
  const k = t === "auto" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : t;
  document.documentElement.dataset.theme = k;
  const nx = THEMES[(THEMES.indexOf(k) + 1) % THEMES.length];
  const btn = $("#th"); btn.innerHTML = svg(TH_ICON[nx], 20); btn.title = "Тема: " + (TH_NAME[k] || k);
}
function setAccent(c){
  // Ставим и на <html>, и на <body>, чтобы выбранный пользователем акцент
  // применялся в обоих дизайнах (в «Обновлённой» часть цветов берётся с body).
  const acc2 = c ? "color-mix(in srgb," + c + " 55%, #ff7a8a)" : "";
  [document.documentElement.style, document.body ? document.body.style : null].forEach(st => {
    if (!st) return;
    if (c){ st.setProperty("--acc", c); st.setProperty("--acc2", acc2); }
    else { st.removeProperty("--acc"); st.removeProperty("--acc2"); }
  });
}
function setDens(v){ const r = document.documentElement; if (v) r.dataset.dens = v; else delete r.dataset.dens; }
function brutApply(){ const r = document.documentElement; if (S.brut) r.dataset.brut = S.brut; else delete r.dataset.brut; }
function setGlass(on){ const r = document.documentElement; if (on) delete r.dataset.glass; else r.dataset.glass = "off"; }
// Дизайн — отдельный вариант оформления главной. «Классическая» — прежний вид
// как есть (по умолчанию, в т.ч. для сохранённого ранее выбора «Сакура»),
// «Обновлённая» — новый дизайн главной: класс design-updated на <body>, чтобы
// стили не пересекались. Применяется сразу, без перезагрузки.
function designApply(){
  const updated = S.design === "updated";
  document.body.classList.toggle("design-updated", updated);
  // оттенок свечения-градиента сверху зависит от времени суток
  const h = new Date().getHours();
  document.body.dataset.daypart = h >= 5 && h < 12 ? "morning" : h >= 12 && h < 17 ? "day" : h >= 17 && h < 22 ? "evening" : "night";
}
// Режим отображения: data-layout — выбор пользователя (auto|phone|tablet|pc),
// а data-lay — фактический режим вёрстки (phone|tport|twide|pc). Авто: <768px —
// телефон, 768–1023px — планшет портрет, 1024–1279px — планшет альбомная,
// ≥1280px — ПК. Принудительный «Планшет» включается на любом экране (twide при
// ширине ≥1024px, иначе tport), «Телефон» и «ПК» — всегда соответственно.
function layoutLay(){
  const L = S.layout || "auto";
  const w = window.innerWidth || document.documentElement.clientWidth || 375;
  if (L === "phone") return "phone";
  if (L === "pc") return "pc";
  if (L === "tablet") return w >= 1024 ? "twide" : "tport";
  return w < 768 ? "phone" : w < 1024 ? "tport" : w < 1280 ? "twide" : "pc";
}
function layoutApply(){
  const r = document.documentElement;
  r.dataset.layout = S.layout || "auto";
  r.dataset.lay = layoutLay();
  if (!layoutApply.on){
    layoutApply.on = true;
    let raf = 0;
    addEventListener("resize", () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; r.dataset.lay = layoutLay(); }); });
  }
}
$("#th").onclick = () => { const cur = document.documentElement.dataset.theme || "dark"; setTheme(THEMES[(THEMES.indexOf(cur) + 1) % THEMES.length]); };
setTheme(store.get("hk:theme") || "auto"); setAccent(S.accent); setDens(S.dens); setGlass(S.glass !== false); brutApply(); layoutApply(); designApply();

let _dbT = 0;
const persistDb = () => { clearTimeout(_dbT); _dbT = setTimeout(() => { store.set("hk:db", db); achSync(); }, 250); };
const flushDb = () => { clearTimeout(_dbT); store.set("hk:db", db); };
addEventListener("pagehide", flushDb);
document.addEventListener("visibilitychange", () => { if (document.hidden) flushDb(); });
// какие серии отмечены просмотренными: массив seen, а для старых записей — из maxEp
const seenOf = d => !d ? [] : d.seen ? d.seen : Array.from({length: (d.maxEp ?? -1) + 1}, (_, i) => i);
// история просмотра: последние 500 открытых серий
function logView(k, t, e){
  if (S.hist === "0") return;
  const log = store.get("hk:log") || [];
  if (log[0] && log[0].k === k && log[0].e === e) return;
  log.unshift({k, t, e, ts: Date.now()}); store.set("hk:log", log.slice(0, 500));
}
function saveRel(v, patch){
  db[v.key] = {...(db[v.key] || {}), key: v.key, anixId: v.id || null,
    title: v.title, posterUrl: v.posterUrl, year: v.year, eps: v.eps,
    desc: String(v.desc || "").slice(0, 200), ts: Date.now(), ...patch};
  persistDb();
  return db[v.key];
}
const saveItem = saveRel;
const dedupe = arr => { const m = new Map(); for (const v of arr) if (v && v.key && !m.has(v.key)) m.set(v.key, v); return [...m.values()]; };

// ---------------------------------- достижения ----------------------------
// Всё считается и хранится локально. Прогресс — по данным списков (db) и
// счётчиков событий в hk:ach (серии за день, ночные просмотры).
const ACH = [
  {id:"first",  t:"Первый шаг",   d:"Добавить тайтл в список",      ic:"plus",       c:"#3b8def", need:1,   get:s=>s.titles},
  {id:"list10", t:"Собиратель",   d:"10 тайтлов в списках",         ic:"layers",     c:"#3b8def", need:10,  get:s=>s.titles},
  {id:"list50", t:"Отаку",        d:"50 тайтлов в списках",         ic:"trophy",     c:"#e89a1e", need:50,  get:s=>s.titles},
  {id:"fav1",   t:"В сердечке",   d:"Добавить первое избранное",    ic:"heart",      c:"#e5647a", need:1,   get:s=>s.favs},
  {id:"fav20",  t:"Коллекционер", d:"20 тайтлов в избранном",       ic:"heart-fill", c:"#e5647a", need:20,  get:s=>s.favs},
  {id:"rate1",  t:"Первый балл",  d:"Поставить первую оценку",      ic:"star",       c:"#e89a1e", need:1,   get:s=>s.ratings},
  {id:"rate25", t:"Оценщик",      d:"Оценить 25 тайтлов",           ic:"star-fill",  c:"#e89a1e", need:25,  get:s=>s.ratings},
  {id:"done1",  t:"Финал",        d:"Завершить первый тайтл",       ic:"check",      c:"#2fb877", need:1,   get:s=>s.done},
  {id:"done10", t:"Триумф",       d:"Завершить 10 тайтлов",         ic:"trophy",     c:"#2fb877", need:10,  get:s=>s.done},
  {id:"eps10",  t:"Десятка",      d:"Отметить 10 серий",            ic:"play-fill",  c:"#2fb877", need:10,  get:s=>s.eps},
  {id:"eps100", t:"Сотня серий",  d:"Отметить 100 серий",           ic:"play-fill",  c:"#2fb877", need:100, get:s=>s.eps},
  {id:"eps500", t:"Легенда",      d:"Отметить 500 серий",           ic:"sparkles",   c:"#a86fe0", need:500, get:s=>s.eps},
  {id:"day10",  t:"День аниме",   d:"10 серий за один день",        ic:"ffw",        c:"#e89a1e", need:10,  get:s=>s.dayEps},
  {id:"night",  t:"Ночной зритель", d:"Посмотреть серию после полуночи", ic:"moon",   c:"#7c8cf8", need:1,   get:s=>s.night},
  {id:"ny",     t:"Новогодний",   d:"Заглянуть в декабре или январе", ic:"tree",     c:"#2fb877", need:1,   get:s=>s.ny}
];
function achStats(){
  const ev = store.get("hk:ach") || {}, all = Object.values(db);
  const today = new Date().toISOString().slice(0, 10), m = new Date().getMonth();
  return {
    titles: all.filter(d => d.status || d.fav).length,
    favs: all.filter(d => d.fav).length,
    ratings: all.filter(d => d.rating).length,
    done: all.filter(d => d.status === "completed").length,
    eps: +ev.eps || 0,
    dayEps: ev.day === today ? (+ev.dayEps || 0) : 0,
    night: +ev.night || 0,
    ny: (m === 11 || m === 0) ? 1 : 0
  };
}
const achEarned = () => store.get("hk:ach:u") || {};
// проверяет прогресс, выдаёт новые достижения и показывает уведомление
function achSync(){
  const s = achStats(), u = achEarned(); let k = 0;
  ACH.forEach(a => { if (!u[a.id] && a.get(s) >= a.need){ u[a.id] = Date.now(); const n = k++; setTimeout(() => toast(a.t, a.ic), 250 + n * 1500); } });
  if (k) store.set("hk:ach:u", u);
  return u;
}
// счётчик отмеченных серий (для «Марафон» и «Ночной зритель»)
function noteEps(n){
  if (!(n > 0)) return;
  const today = new Date().toISOString().slice(0, 10), ev = store.get("hk:ach") || {};
  ev.eps = (+ev.eps || 0) + n;
  ev.dayEps = (ev.day === today ? (+ev.dayEps || 0) : 0) + n;
  ev.day = today;
  const h = new Date().getHours();
  if (h >= 0 && h < 5) ev.night = 1;
  store.set("hk:ach", ev);
}
