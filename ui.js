"use strict";
// ---------------------------------- вью-хелперы ---------------------------
const skeleton = () => app.innerHTML = `<div class="grid">${skCards(8)}</div>`;
const fail = e => {
  const m = String((e && e.message) || e);
  const [h, t] = !navigator.onLine ? ["Нет интернета", "Проверьте подключение и повторите."]
    : /fetch|network|load failed|failed to fetch/i.test(m) ? ["Сервер не отвечает", "Попробуйте включить или выключить VPN и повторить."]
    : ["Не удалось загрузить", "Повторите чуть позже."];
  app.innerHTML = `<div class="msg"><b>${h}</b><br>${t}<br><br><button class="btn pri" onclick="route()">Повторить</button><br><br><small>${esc(m)}</small></div>`;
};

// Постер: для Shikimori берём сжатую версию (preview), при ошибке — оригинал
const SHIKI_FULL = /^https?:\/\/(?:shikimori\.(?:one|me)|shiki\.one)\/system\/animes\/original\//;
const posterOf = u => {
  const full = u ? (String(u).startsWith("//") ? "https:" + u : String(u)) : "";
  return {src: SHIKI_FULL.test(full) ? full.replace("/original/", "/preview/") : full, full};
};
const posterImg = (u, cls = "pi") => {
  const p = posterOf(u);
  return p.src ? `<img class="${cls}" src="${esc(p.src)}" data-full="${esc(p.full)}" alt="" loading="lazy" decoding="async" onload="this.classList.add('ld')" onerror="if(this.dataset.full&&this.src!==this.dataset.full){this.src=this.dataset.full}else{this.remove()}">` : "";
};
const skCards = n => Array.from({length: n}, () => '<div class="sk-card"><div class="sk-p"></div><div class="sk-m"><i></i><i></i><i></i><i></i></div></div>').join("");
function cardEl(o){
  const parts = [];
  if (o.rating) parts.push(svg("star-fill", 13, 2) + "<span>" + esc((+o.rating).toFixed(2)) + "</span>");
  if (o.year) parts.push("<span>" + esc(String(o.year)) + "</span>");
  if (o.kind) parts.push("<span>" + esc(o.kind) + "</span>");
  if (o.eps) parts.push("<span>" + esc(o.eps + " эп.") + "</span>");
  const sub = parts.join('<i class="sep">·</i>');
  const d = db[o.key] || {};
  const pct = o.eps ? Math.min(100, Math.round(seenOf(d).length / o.eps * 100)) : 0;
  return `<a class="card" href="#/release/${esc(o.key)}"><div class="p">${posterImg(o.posterUrl)}${(db[o.key] || {}).rating ? `<em class="rt">${svg("star-fill", 13, 2)} ${db[o.key].rating}</em>` : ""}${pct ? `<div class="cprog" aria-label="Просмотрено ${pct}%"><i style="width:${pct}%"></i></div>` : ""}
    ${d.status ? `<span class="bd" style="background:${COL[d.status]}">${ST[d.status]}</span>` : ""}${d.fav ? `<span class="fv">${svg("heart-fill", 16)}</span>` : ""}</div>
    <div class="m"><div class="t">${esc(o.title)}</div><div class="s">${sub}</div><div class="d">${esc(o.desc || "")}</div></div></a>`;
}
const card = v => cardEl(v);
const hiddenSeen = v => S.hideSeen && (db[v.key] || {}).status === "completed";
const grid = vs => `<div class="grid">${vs.filter(v => !hiddenSeen(v)).map(cardEl).join("")}</div>`;
const gridRecs = rs => `<div class="grid">${rs.map(d => cardEl(d)).join("")}</div>`;

// ---------------------------------- главная -------------------------------
let homeTab = "top";
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--){ const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sample = (a, n) => shuffle(a).slice(0, n);

// Несколько сортировок параллельно, объединяем «по кругу» в один пул без дублей.
// sort Anixart: 0 — по обновлению, 1 — по рейтингу, 2 — по году, 3 — по популярности
async function pool(sorts){
  const rs = await Promise.all(sorts.map(s => anix.filter(0, {sort: s}).catch(() => null)));
  const lists = rs.map(d => (d && Array.isArray(d.content)) ? d.content.map(relVM) : []);
  const items = [], max = Math.max(0, ...lists.map(l => l.length));
  for (let i = 0; i < max; i++) for (const l of lists) if (l[i]) items.push(l[i]);
  return dedupe(items);
}

// ---- обновлённый дизайн главной (body.design-updated) --------------------
const bmeta = o => { const p = []; if (o.rating) p.push("★ " + (+o.rating).toFixed(1)); if (o.year) p.push(o.year); if (o.kind) p.push(esc(o.kind)); if (o.eps) p.push(o.eps + " эп."); return p.join(" · "); };
const bcard = (o, c) => `<a class="bc ${c}" href="#/release/${esc(o.key)}">${posterImg(o.posterUrl, "bp")}<div class="bo"><b>${esc(o.title)}</b><span>${bmeta(o)}</span></div></a>`;

// Сколько колонок у мозаики в текущем режиме: телефон/портрет — 3, альбомная
// планшетная — 4, ПК — 5. Значение совпадает с CSS (.bento), поэтому паттерн
// всегда замощает сетку без «дыр».
const bentoCols = () => { const l = document.documentElement.dataset.lay; return l === "pc" ? 5 : l === "twide" ? 4 : 3; };
// Блок мозаики, целиком заполняющий сетку (большая карточка b-a 2×2, широкие b-c
// 2×1 и квадраты b-b 1×1): для 3 колонок 5 клеток, для 4 — 4, для 5 — 5.
function bentoBlock(){
  const c = bentoCols();
  // Порядок подобран так, чтобы блок полностью замостил сетку без «дыр»:
  // 4 колонки — 2 ряда по 4 (2×2 + 2×1 + 1×1 + 1×1), 5 колонок — 2 ряда по 5.
  if (c === 4) return ["b-a", "b-c", "b-b", "b-b"];
  if (c === 5) return ["b-a", "b-c", "b-b", "b-c", "b-b"];
  const big  = () => Math.random() < 0.5 ? ["b-a", "b-b", "b-b"] : ["b-b", "b-a", "b-b"];
  const wide = () => Math.random() < 0.5 ? ["b-c", "b-b"] : ["b-b", "b-c"];
  return Math.random() < 0.5 ? [...big(), ...wide()] : [...wide(), ...big()];
}

async function homeUpdated(here){
  const top = await pool([1, 3]);
  const nw = await pool([0]).catch(() => []);
  // большой пул из топа и новинок: на каждую загрузку главной берём из него свою
  // случайную выборку, поэтому подборка полностью обновляется при перезагрузке.
  const all = dedupe([...top, ...nw]).slice(0, 50);
  // 5 клеток в блоке; один блок при малом пуле, иначе (только в 3-колоночной
  // сетке) два — так мозаика на планшете и ПК остаётся невысокой.
  const bc = bentoCols(), per = 5;
  const blocks = all.length >= per * 2 && bc === 3 ? 2 : all.length >= (bc === 4 ? 4 : 5) ? 1 : 0;
  if (location.hash !== here) return;
  if (!blocks){ app.innerHTML = '<div class="msg">Ничего не найдено.</div>'; return; }
  const CLS = Array.from({ length: blocks }, () => bentoBlock()).flat();
  const picks = sample(all, CLS.length); // без повторов внутри мозаики
  // слепая рекомендация — всегда квадратная клетка, на своей роли в паттерне
  const squares = CLS.map((c, i) => c === "b-b" ? i : -1).filter(i => i >= 0);
  const bi = squares[squares.length >> 1];
  const cards = CLS.map((c, i) => i === bi
    ? '<button class="bc blind" id="blind" aria-label="Слепая рекомендация"><span class="bq">?</span><small>нажми, чтобы открыть</small></button>'
    : bcard(picks[i], c));
  app.innerHTML = `<div class="u-head"><h2>Подборка дня</h2><a class="u-all" href="#/catalog">Все</a></div><div class="bento">${cards.join("")}</div>`;
  const bl = $("#blind");
  // слепая рекомендация: случайный тайтл (существующая логика anix.random + запасной вариант)
  if (bl) bl.onclick = async () => {
    try { const d = await anix.random(); const r = d.release || d.content; if (r && r.id){ location.hash = "#/release/" + r.id; return; } } catch(e){}
    if (all.length) location.hash = "#/release/" + all[Math.floor(Math.random() * all.length)].key;
  };
  // три плитки подборок (по вайбу, под время, вдвоём) — extras.js вставит их сверху
  if (typeof homeExtras === "function") homeExtras();
}

async function home(){
  const here = location.hash; skeleton();
  try {
    // обновлённый дизайн главной — своя разметка, классическая не затрагивается
    if (document.body.classList.contains("design-updated")) return homeUpdated(here);
    let gs;
    if (homeTab === "top"){
      // популярные и высокооценённые релизы Anixart
      const items = await pool([1, 3]);
      gs = sample(items.sort((a, b) => (+b.rating || 0) - (+a.rating || 0)).slice(0, 60), 24);
    } else {
      // новинки: недавно добавленные и обновлённые релизы
      const items = await pool([0]);
      gs = sample(items.slice(0, 54), 24);
    }
    if (location.hash !== here) return;
    const rndBtn = S.rnd !== false ? `<button class="btn" id="rnd" aria-label="Случайное аниме" title="Случайное аниме">${svg("shuffle", 22)}</button>` : "";
    app.innerHTML = `<div class="pills"><button class="${homeTab === "top" ? "on" : ""}" data-t="top">${svg("trophy", 18)} Топ</button><button class="${homeTab === "new" ? "on" : ""}" data-t="new">${svg("sparkles", 18)} Новинки</button></div>
      <div class="tools">${rndBtn}</div>`
      + (gs.length ? grid(gs) : '<div class="msg">Ничего не найдено.</div>');
    app.querySelectorAll(".pills [data-t]").forEach(b => b.onclick = () => { homeTab = b.dataset.t; home(); });
    const rnd = $("#rnd");
    // кубик ставим в один ряд с вкладками «Топ / Новинки», пустую строку убираем
    const pl = app.querySelector(".pills"), bar = rnd && rnd.parentElement;
    if (pl && bar){ const w = document.createElement("div"); w.className = "homebar"; pl.before(w); w.append(pl, rnd); bar.remove(); }
    else if (pl) app.querySelector(".tools")?.remove();
    if (rnd) rnd.onclick = async () => {
      try { const d = await anix.random(); const r = d.release || d.content; if (r && r.id){ location.hash = "#/release/" + r.id; return; } } catch(e){}
      if (gs.length) location.hash = "#/release/" + gs[Math.floor(Math.random() * gs.length)].key;
    };
    // дополнительные подборки (вайб, под время, вдвоём) — extras.js
    if (typeof homeExtras === "function") homeExtras();
  } catch(e){ if (location.hash === here) fail(e); }
}

// ---------------------------------- каталог -------------------------------
// sort Anixart: 1 — по рейтингу, 3 — по популярности, 2 — по году, 0 — по обновлению
const SORTS = [["1", "По рейтингу"], ["3", "По популярности"], ["2", "По году"], ["0", "По обновлению"]];
// status_id Anixart: 1 — вышел, 2 — выходит, 3 — анонс
const STATUSES = [["", "Все"], ["2", "Выходит"], ["1", "Вышел"], ["3", "Анонс"]];
const YEARS = [["", "Все годы"], ...[...Array(37)].map((_, i) => { const y = new Date().getFullYear() + 1 - i; return [String(y), String(y)]; })];
let catT = 0;

function catParams(){
  const h = location.hash || "", qs = h.includes("?") ? h.slice(h.indexOf("?") + 1) : "";
  const p = new URLSearchParams(qs);
  return {kind: p.get("kind") || "", genre: p.get("genre") || "", year: p.get("year") || "",
    status: p.get("status") || "", studio: (p.get("studio") || "").trim(),
    sort: p.get("sort") || "1", page: Math.max(0, parseInt(p.get("page") || "0", 10) || 0)};
}
function catHash(o){
  const p = new URLSearchParams();
  for (const k of ["kind", "genre", "year", "status", "studio", "sort"]) if (o[k]) p.set(k, o[k]);
  if (o.page) p.set("page", o.page);
  const q = p.toString();
  return "#/catalog" + (q ? "?" + q : "");
}
async function catalog(){
  const f = catParams();
  const here = location.hash;
  skeleton();
  try {
    const body = {sort: +(f.sort || 1)};
    if (f.kind) body.category_id = +f.kind;
    if (f.status) body.status_id = +f.status;
    if (f.genre) body.genres = [f.genre];
    if (f.year){ body.start_year = +f.year; body.end_year = +f.year; }
    if (f.studio) body.studio = f.studio;
    const data = await anix.filter(f.page, body);
    if (location.hash !== here) return;
    const gs = dedupe((data.content || []).map(relVM));
    const gLink = g => catHash({...f, genre: g, page: 0});
    const kLink = k => catHash({...f, kind: k, page: 0});
    app.innerHTML = `<h2 style="margin-top:0">Каталог</h2>
      <div class="cat">
      <aside class="catf">
      <div class="pills">${KINDS.map(([k, n]) => `<a class="${k === f.kind ? "on" : ""}" href="${kLink(k)}">${n}</a>`).join("")}</div>
      <div class="chips">${GENRES.map(g => `<a class="chip${g === f.genre ? " on" : ""}" href="${gLink(g)}">${esc(g)}</a>`).join("")}</div>
      <div class="filters">
        <label>Год<select id="fyear">${YEARS.map(([v, n]) => `<option value="${v}"${v === f.year ? " selected" : ""}>${n}</option>`).join("")}</select></label>
        <label>Статус<select id="fstatus">${STATUSES.map(([v, n]) => `<option value="${v}"${v === f.status ? " selected" : ""}>${n}</option>`).join("")}</select></label>
        <label>Сортировка<select id="fsort">${SORTS.map(([v, n]) => `<option value="${v}"${v === f.sort ? " selected" : ""}>${n}</option>`).join("")}</select></label>
        <label class="grow">Студия<input id="fstudio" type="search" placeholder="напр. Madhouse" value="${esc(f.studio)}"></label>
      </div>
      </aside>
      <div class="catg">
      ${gs.length ? grid(gs) : '<div class="msg">Ничего не найдено. Попробуйте убрать часть фильтров.</div>'}
      <div class="chips" style="margin-top:16px">
        ${f.page > 0 ? `<button class="chip" id="cprev">${svg("chevron-left", 16)} Назад</button>` : ""}
        ${gs.length >= 20 ? `<button class="chip" id="cnext">Дальше ${svg("chevron-right", 16)}</button>` : ""}</div>
      </div>
      </div>`;
    const go = patch => { location.hash = catHash({...f, page: 0, ...patch}); };
    $("#fyear").onchange = e => go({year: e.target.value});
    $("#fstatus").onchange = e => go({status: e.target.value});
    $("#fsort").onchange = e => go({sort: e.target.value});
    const fs = $("#fstudio");
    fs.oninput = () => { clearTimeout(catT); catT = setTimeout(() => go({studio: fs.value}), 600); };
    const cp = $("#cprev"), cn = $("#cnext");
    if (cp) cp.onclick = () => { location.hash = catHash({...f, page: Math.max(0, f.page - 1)}); };
    if (cn) cn.onclick = () => { location.hash = catHash({...f, page: f.page + 1}); };
  } catch(e){ if (location.hash === here) fail(e); }
}

// ---------------------------------- поиск ---------------------------------
let srchT = 0, srchSeq = 0;
async function search(q = ""){
  const here = location.hash;
  app.innerHTML = `<form id="sf" class="sf"><input id="q" type="search" placeholder="Название аниме…" value="${esc(q)}" aria-label="Поиск" autocomplete="off" enterkeyhint="search"></form><div id="res"></div>`;
  const inp = $("#q"), res = $("#res");
  // недавние запросы
  const showHist = () => {
    const hist = store.get("hk:hist") || [];
    res.innerHTML = hist.length
      ? `<h2>Недавние запросы <button class="btn" id="hc">Очистить</button></h2><div class="chips">${hist.map(h => `<span class="chip"><a href="#/search/${encodeURIComponent(h)}">${esc(h)}</a><button class="hx" data-h="${esc(h)}" aria-label="Удалить запрос">${svg("close", 14)}</button></span>`).join("")}</div>`
      : '<div class="msg">Начните печатать название аниме, например «Магическая битва».</div>';
    if (hist.length) $("#hc").onclick = () => { store.set("hk:hist", []); showHist(); };
    res.querySelectorAll(".hx").forEach(b => b.onclick = () => { store.set("hk:hist", (store.get("hk:hist") || []).filter(x => x !== b.dataset.h)); showHist(); });
  };
  const commit = v => { const hist = store.get("hk:hist") || []; store.set("hk:hist", [v, ...hist.filter(h => h !== v)].slice(0, 8)); };
  // живой поиск: запрос уходит по мере ввода, устаревшие ответы отбрасываются
  const run = async v => {
    const my = ++srchSeq;
    res.innerHTML = '<div class="grid">' + skCards(8) + '</div>';
    try {
      const data = await anix.search(0, {query: v, searchBy: 0});
      if (my !== srchSeq || location.hash !== here) return;
      const gs = dedupe((data.content || []).map(relVM));
      res.innerHTML = gs.length ? grid(gs) : '<div class="msg">Ничего не найдено. Попробуйте другое название.</div>';
    } catch(e){ if (my !== srchSeq) return; res.innerHTML = `<div class="msg">Ошибка: ${esc(e.message)}</div>`; }
  };
  inp.oninput = () => {
    const v = inp.value.trim();
    clearTimeout(srchT);
    if (!v){ srchSeq++; showHist(); return; }
    srchT = setTimeout(() => run(v), 280);
  };
  $("#sf").onsubmit = e => { e.preventDefault(); const v = inp.value.trim(); if (!v) return; clearTimeout(srchT); commit(v); run(v); };
  inp.focus();
  if (q){ commit(q); run(q); } else showHist();
}

// ---------------------------------- списки --------------------------------
let lsort = "ts";
function mylist(tab = "all"){
  const pr = d => d.eps ? seenOf(d).length / d.eps : 0;
  const all = Object.values(db).filter(d => d.status || d.fav).sort((a, b) => lsort === "title" ? a.title.localeCompare(b.title, "ru") : lsort === "prog" ? pr(b) - pr(a) : b.ts - a.ts);
  const tabs = [["all", "Все"], ["fav", "Избранное"], ...Object.entries(ST)];
  const l = all.filter(d => tab === "all" || (tab === "fav" ? d.fav : d.status === tab));
  app.innerHTML = `<div class="pills">${tabs.map(([k, v]) => `<a class="${k === tab ? "on" : ""}" href="#/list/${k}">${v}</a>`).join("")}</div>
    <div class="tools"><span>${l.length} всего</span><select id="so" aria-label="Сортировка"><option value="ts"${lsort === "ts" ? " selected" : ""}>По добавлению</option><option value="title"${lsort === "title" ? " selected" : ""}>По названию</option><option value="prog"${lsort === "prog" ? " selected" : ""}>По прогрессу</option></select></div>`
    + (l.length ? gridRecs(l) : '<div class="msg">Здесь пока пусто. Откройте любое аниме и добавьте его в список.</div>');
  $("#so").onchange = e => { lsort = e.target.value; mylist(tab); };
  const pg = app.querySelector(".grid"); if (pg && S.lview !== "list") pg.classList.add("pgrid");
  app.querySelector(".tools").insertAdjacentHTML("afterend", `<div class="ltools"><input id="lq" class="inp" type="search" placeholder="Поиск по списку" aria-label="Поиск по списку"><button class="btn" id="lrnd">${svg("shuffle", 18)} Из «В планах»</button></div>`);
  $("#lq").oninput = e => { const q = e.target.value.trim().toLowerCase(); app.querySelectorAll(".card").forEach(c => c.style.display = c.textContent.toLowerCase().includes(q) ? "" : "none"); };
  $("#lrnd").onclick = () => { const p = Object.values(db).filter(d => d.status === "planned"); if (!p.length) return toast("В «В планах» пока пусто"); location.hash = "#/release/" + p[Math.floor(Math.random() * p.length)].key; };
  const pl = app.querySelector(".pills");
  if (pl){
    const on = pl.querySelector(".on");
    if (on) pl.scrollLeft = on.getBoundingClientRect().left - pl.getBoundingClientRect().left + pl.scrollLeft - 24;
    pl.classList.toggle("ovf", pl.scrollWidth > pl.clientWidth + 2);
  }
}
