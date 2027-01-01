"use strict";
// ---------------------------------- просмотренные -------------------------
// Всё, что пользователь отметил как просмотренное, и подбор похожего по тайтлам,
// где отмечено не меньше 10 серий.
async function seenList(){
  const here = location.hash;
  const all = Object.values(db), log = store.get("hk:log") || [];
  const lastTs = k => { const e = log.find(x => x.k === k); return e ? e.ts : 0; };
  const watched = all.filter(d => d && d.title && seenOf(d).length > 0)
    .sort((a, b) => Math.max(lastTs(b.key), b.ts || 0) - Math.max(lastTs(a.key), a.ts || 0));
  const totalEps = watched.reduce((n, d) => n + seenOf(d).length, 0);
  app.innerHTML = `<h2 style="margin-top:0">${svg("history", 20)} Просмотрено</h2>
    <div class="tools"><span>${watched.length} тайтлов · ${totalEps} серий</span></div>`
    + (watched.length ? gridRecs(watched) : '<div class="msg">Вы пока ничего не смотрели. Отмечайте серии на странице тайтла — они появятся здесь.</div>')
    + `<div id="recs"></div>`;
  const rec = $("#recs");
  const seeds = watched.filter(d => seenOf(d).length >= 10 && d.anixId).slice(0, 8);
  if (!seeds.length){
    rec.innerHTML = `<h2>${svg("sparkles", 20)} Вам может понравиться</h2><div class="msg">Отметьте 10 серий в тайтле — и мы подберём похожее.</div>`;
    return;
  }
  rec.innerHTML = `<h2>${svg("sparkles", 20)} Вам может понравиться</h2><div class="grid">${skCards(6)}</div>`;
  try {
    const rs = await Promise.all(seeds.map(d => anix.release(d.anixId).catch(() => null)));
    if (location.hash !== here) return;
    const have = new Set(all.map(d => d.key));
    const raw = [];
    rs.forEach(r => { const rel = r && (r.release || r); if (!rel) return;
      raw.push(...(rel.recommended_releases || []), ...(rel.related_releases || [])); });
    const items = dedupe(raw.map(relVM)).filter(x => !have.has(x.key))
      .sort((a, b) => (+b.rating || 0) - (+a.rating || 0));
    const pick = sample(items.slice(0, 60), 18);
    if (location.hash !== here) return;
    rec.innerHTML = `<h2>${svg("sparkles", 20)} Вам может понравиться</h2>`
      + (pick.length ? grid(pick) : '<div class="msg">Пока не удалось подобрать похожее. Загляните позже.</div>');
  } catch(e){
    if (location.hash === here) rec.innerHTML = `<h2>${svg("sparkles", 20)} Вам может понравиться</h2><div class="msg">Не удалось загрузить рекомендации.</div>`;
  }
}

// ---------------------------------- профиль -------------------------------
let ptab = "stat";
const PCOL = {watching:"#6fae73", planned:"#a86fae", completed:"#6975ad", postponed:"#dd9f3b", dropped:"#c44f4f"};
const tile = (d, extra, sub) => `<a class="pt" href="#/release/${esc(d.key)}"><div>${posterImg(d.posterUrl)}${extra}</div><span>${esc(d.title)}</span>${sub ? `<small>${esc(sub)}</small>` : ""}</a>`;
function profile(){
  achSync();
  const all = Object.values(db), log = store.get("hk:log") || [];
  let since = store.get("hk:since");
  if (!since){ since = Math.min(Date.now(), ...all.map(d => d.ts || Infinity), ...log.map(x => x.ts)); store.set("hk:since", since); }
  const cnt = Object.keys(ST).map(k => [k, all.filter(d => d.status === k).length]);
  const total = cnt.reduce((n, x) => n + x[1], 0), used = cnt.filter(x => x[1]);
  let at = 0;
  const arcs = used.map(([k, n]) => {
    const len = Math.max(.1, (100 - 8 * (used.length - 1)) * n / total), from = at; at += len + 8;
    return `<path d="M30 150A120 120 0 0 1 270 150" pathLength="100" stroke="${PCOL[k]}" stroke-dasharray="${len} 300" stroke-dashoffset="${-from}"/>`;
  }).join("");
  const gen = {}; all.forEach(d => (d.genres || []).forEach(g => gen[g] = (gen[g] || 0) + 1));
  const gsum = Object.values(gen).reduce((a, b) => a + b, 0);
  const top = Object.entries(gen).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g, n]) => `${esc(g)} ${Math.round(n / gsum * 100)}%`).join(", ");
  const days = Array.from({length: 10}, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 9 + i); const k = d.toDateString();
    return {l: d.toLocaleDateString("ru", {day: "2-digit", month: "2-digit"}), n: log.filter(x => new Date(x.ts).toDateString() === k).length}; });
  const max = Math.max(1, ...days.map(d => d.n));
  const recent = [...new Set(log.map(x => x.k))].map(k => db[k] && {...db[k], key: k}).filter(Boolean).slice(0, 12);
  const rated = all.filter(d => d.rating).sort((a, b) => (b.ratedAt || b.ts) - (a.ratedAt || a.ts));
  const stat = `<div class="pbox"><h3>В списках</h3><div class="gauge"><svg viewBox="0 0 300 170" fill="none" stroke-width="22" stroke-linecap="round">${arcs}</svg><div><b>${total}</b><span>в списках</span></div></div>
      <div class="legend">${cnt.map(([k, n]) => `<a href="#/list/${k}"><i style="background:${PCOL[k]}"></i>${ST[k]} <b>${n}</b></a>`).join("")}</div></div>
    <div class="pbox"><h3>Жанры</h3><p>${top || '<span class="dim">Появятся, когда откроете несколько тайтлов.</span>'}</p>
      <p class="dim">Отмечено серий: ${all.reduce((n, d) => n + seenOf(d).length, 0)} · В избранном: ${all.filter(d => d.fav).length}</p></div>
    <div class="pbox"><h3>Динамика просмотра</h3><div class="bars">${days.map(d => `<div><b>${d.n}</b><i style="height:${d.n ? Math.round(d.n / max * 110) : 8}px"></i><small>${d.l}</small></div>`).join("")}</div></div>
    <div class="pbox"><h3>Просмотрено недавно</h3>${recent.length ? `<div class="prow">${recent.map(d => tile(d, "", "")).join("")}</div>` : '<p class="dim">Пока пусто.</p>'}</div>`;
  const marks = rated.length ? `<div class="pgal">${rated.map(d => tile(d, `<em>${svg("star-fill", 13)} ${d.rating}</em>`, d.ratedAt ? new Date(d.ratedAt).toLocaleDateString("ru") : "")).join("")}</div>` : '<div class="msg">Оценок пока нет. Поставить оценку можно на странице тайтла.</div>';
  const au = achEarned(), as = achStats(), agot = ACH.filter(a => au[a.id]).length;
  const ach = `<div class="pbox"><h3>Достижения <span class="acnt">${agot} / ${ACH.length}</span></h3>
    <div class="achg">${ACH.map(a => { const un = !!au[a.id], cur = Math.min(a.need, a.get(as)), pc = Math.round(cur / a.need * 100);
      return `<div class="ach${un ? " on" : ""}" style="--c:${a.c}"><i>${svg(a.ic, 22)}</i><div><b>${a.t}</b><small>${a.d}</small>${un ? "" : `<span class="aprog"><i style="width:${pc}%"></i></span>`}</div></div>`; }).join("")}</div></div>`;
  app.innerHTML = `<div class="pf"><div class="phead">${avatarHTML("av")}<h1>${esc(S.name)}</h1><div class="dim">на anifreex с ${new Date(since).toLocaleDateString("ru", {day: "numeric", month: "short", year: "numeric"})}</div><a class="btn" href="#/settings">${svg("edit", 18)} Редактировать профиль</a></div>
    <div class="ptabs"><button data-pt="stat" class="${ptab === "stat" ? "on" : ""}">Статистика</button><button data-pt="rate" class="${ptab === "rate" ? "on" : ""}">${svg("star", 16)} Оценки</button><button data-pt="ach" class="${ptab === "ach" ? "on" : ""}">${svg("trophy", 16)} Достижения</button></div>${ptab === "rate" ? marks : ptab === "ach" ? ach : stat}</div>`;
  app.querySelectorAll("[data-pt]").forEach(b => b.onclick = () => { ptab = b.dataset.pt; profile(); });
}

// ---------------------------------- настройки -----------------------------
const OPTS = [
  ["Стартовая страница", "start", [["home", "Главная"], ["catalog", "Каталог"], ["list", "Списки"], ["profile", "Профиль"]]],
  ["Колонки в сетке", "cols", [["3", "3"], ["2", "2"], ["4", "4"]]],
  ["Углы", "corners", [["round", "Круглые"], ["soft", "Мягкие"], ["square", "Прямые"]]],
  ["Анимации", "anim", [["1", "Вкл"], ["0", "Выкл"]]],
  ["Снегопад", "snow", [["1", "Вкл"], ["0", "Выкл"]]],
  ["Постеры", "poster", [["1", "Вкл"], ["0", "Выкл"]]],
  ["Описания в карточках", "desc", [["1", "Вкл"], ["0", "Выкл"]]],
  ["Мои оценки на постерах", "marks", [["1", "Вкл"], ["0", "Выкл"]]],
  ["Полоска прогресса", "bar", [["1", "Вкл"], ["0", "Выкл"]]],
  ["Плашка «Продолжить»", "mini", [["1", "Вкл"], ["0", "Выкл"]]],
  ["Кнопка «Наверх»", "top", [["1", "Вкл"], ["0", "Выкл"]]],
  ["История просмотра", "hist", [["1", "Вкл"], ["0", "Выкл"]]],
  ["Не гасить экран", "wake", [["0", "Выкл"], ["1", "Вкл"]]],
  ["Горячие клавиши", "keys", [["1", "Вкл"], ["0", "Выкл"]]]
];
const optv = k => S[k] || OPTS.find(o => o[1] === k)[2][0][0];
const SECT = {
  look: ["Внешний вид", "palette", "#a86fe0", "Дизайн, тема, цвет, стиль и масштаб", ["Дизайн", "Тема", "Плотность", "Neubrutalism", "Стеклянный вид", "Цвет", "Режим отображения", "Масштаб интерфейса", "Углы", "Анимации", "Новогоднее оформление", "Снегопад"]],
  cards: ["Карточки и списки", "layers", "#3b8def", "Вид, колонки и что показывать", ["Списки релизов", "Колонки в сетке", "Вкладка по умолчанию", "Постеры", "Описания в карточках", "Мои оценки", "Полоска прогресса", "Скрывать просмотренные", "Кнопка «Случайное»"]],
  play: ["Воспроизведение", "play-fill", "#2fb877", "Свой плеер, качество, озвучка и автоплей", ["Свой плеер", "Посредник", "Скорость", "Качество", "Озвучка", "Автоплей серий", "Пропуск опенинга", "Прогресс-бар", "Сезоны и похожее", "Не гасить экран"]],
  app: ["Приложение", "settings", "#e89a1e", "Запуск, навигация и уведомления", ["Стартовая страница", "Плашка «Продолжить»", "Кнопка «Наверх»", "Горячие клавиши", "Всплывающие сообщения", "Проверка новых серий"]],
  data: ["Профиль и данные", "database", "#e5647a", "Имя, копия, импорт и приватность", ["Имя", "Аватар", "Или значок", "История просмотра", "Резервная копия давно", "Данные", "Импорт списков", "Синхронизация"]]
};
let sset = "", wl = null;
function uiApply(){
  app.style.zoom = (S.scale || 100) / 100;
  const r = document.documentElement;
  OPTS.forEach(o => r.setAttribute("data-" + o[1], optv(o[1])));
}
async function wakeApply(){
  try {
    if (optv("wake") === "1" && location.hash.startsWith("#/release/") && !document.hidden) wl = await navigator.wakeLock.request("screen");
    else if (wl){ await wl.release(); wl = null; }
  } catch(e){}
}
addEventListener("hashchange", wakeApply);
document.addEventListener("visibilitychange", wakeApply);
addEventListener("keydown", e => {
  if (optv("keys") === "0" || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey) return;
  if (e.key === "/"){ e.preventDefault(); location.hash = "#/search"; }
  else if (e.key === "Escape") history.back();
});
function settings(){
  uiApply();
  const item = (attr, ic, c, t, d) => `<button class="sitem" ${attr}><i style="--c:${c}">${svg(ic, 22)}</i><span><b>${t}</b><small>${d}</small></span><em>${svg("chevron-right", 18)}</em></button>`;
  if (!SECT[sset]){
    app.innerHTML = `<div class="sm"><h2>Настройки</h2>
      <button class="sitem shero" data-go="data">${avatarHTML("av")}<span><b>${esc(S.name)}</b><small>Профиль и данные</small></span><em>${svg("chevron-right", 18)}</em></button>
      <div class="sgroup">${Object.entries(SECT).map(([k, x]) => item(`data-go="${k}"`, x[1], x[2], x[0], x[3])).join("")}</div>
      <div class="sgroup">${item('data-upd="1"', "refresh", "#4ab8c4", "Обновление", "Проверить новую версию")}${item('data-tg="1"', "send", "#4a9be0", "Канал в Telegram", "Новости разработчика")}${item('data-reset="1"', "rotate-ccw", "#8a8799", "Сбросить настройки", "Списки и история останутся")}</div>
      <p class="dim" id="ver">anifreex</p></div>`;
    if (window.caches) caches.keys().then(k => { const v = $("#ver"); if (v) v.textContent = "Версия: " + (k.find(x => x.startsWith("anifreex")) || "без кэша"); });
    app.onclick = async e => {
      const b = e.target.closest(".sitem"); if (!b) return;
      if (b.dataset.go){ sset = b.dataset.go; settings(); scrollTo(0, 0); }
      else if (b.dataset.tg) window.open("https://t.me/zigoretoff", "_blank", "noopener");
      else if (b.dataset.reset){
        if (!b.dataset.sure){ b.dataset.sure = "1"; b.querySelector("small").textContent = "Нажмите ещё раз для сброса"; return; }
        localStorage.removeItem("hk:set"); localStorage.removeItem("hk:theme"); location.reload();
      } else {
        if (!navigator.onLine) return toast("Нет интернета");
        toast("Проверяю обновление…");
        try { const r = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (r) await r.update(); } catch(err){}
        setTimeout(() => location.reload(), 1200);
      }
    };
    return;
  }
  settingsAll();
  const want = SECT[sset][4];
  app.querySelectorAll(".panel").forEach(p => {
    let any = false;
    p.querySelectorAll(":scope > .row").forEach(r => { const t = r.firstElementChild.textContent.trim(); const ok = want.some(w => t.startsWith(w)); r.style.display = ok ? "" : "none"; any = any || ok; });
    if (!any) p.style.display = "none";
  });
  const h = app.querySelector("h2"); if (h) h.textContent = SECT[sset][0];
  app.insertAdjacentHTML("afterbegin", `<button class="btn" id="sback">${svg("chevron-left", 18)} Настройки</button>`);
  $("#sback").onclick = () => { sset = ""; app.onclick = null; settings(); };
}
function settingsAll(){
  const sw = ["", "#e5484d", "#ff7a8a", "#6a47f5", "#2fb877", "#3b8def", "#e89a1e"], th = store.get("hk:theme") || "auto";
  const row = (t, c, wide) => `<div class="row${wide ? " wide" : ""}"><div class="rl">${t}</div><div class="rc">${c}</div></div>`;
  const seg = (n, o, v) => `<div class="chips" data-seg="${n}">${o.map(([k, l]) => `<button class="chip${String(v) === String(k) ? " on" : ""}" data-v="${k}">${l}</button>`).join("")}</div>`;
  const isBool = o => o.length === 2 && o.every(([k]) => k === "0" || k === "1");
  const dd = (n, o, v) => `<select class="swd" data-dd="${n}" aria-label="${n}">${o.map(([k, l]) => `<option value="${k}"${String(v) === String(k) ? " selected" : ""}>${l}</option>`).join("")}</select>`;
  const tog = (n, v) => `<button class="swt" data-tg="${n}" role="switch" aria-checked="${String(v) === "1"}" aria-label="${n}"><i></i></button>`;
  // переключатель для «Вкл/Выкл», выпадающий список для остального
  const pick = (n, o, v) => isBool(o) ? tog(n, v) : dd(n, o, v);
  app.innerHTML = `<h2 style="margin-top:0">Настройки</h2><div class="sm2">
  <div class="panel">${row("Имя", `<input class="inp" id="nm2" value="${esc(S.name)}" maxlength="24" aria-label="Имя">`)}
    ${row("Аватар", `${avatarHTML("avpre")}<button class="btn" id="avup">Загрузить фото</button>${S.avatarImg ? '<button class="btn" id="avrm">Убрать фото</button>' : ""}`)}
    ${row("Или значок", seg("avatar", AVATARS.map(a => [a, svg(a, 24)]), S.avatar), true)}</div>
  <div class="panel">${row("Дизайн", pick("design", [["classic", "Классическая"], ["updated", "Обновлённая"]], S.design === "updated" ? "updated" : "classic"))}
    ${row("Тема", pick("theme", [["auto", "Авто"], ["dark", "Тёмная"], ["light", "Светлая"], ["amoled", "AMOLED"]], th))}
    ${row("Плотность", pick("dens", [["", "Обычная"], ["2", "Крупно"], ["4", "Мелко"]], S.dens || ""))}
    ${row("Списки релизов", pick("lview", [["grid", "Сеткой"], ["list", "Списком"]], S.lview || "grid"))}
    ${row("Вкладка по умолчанию", pick("deftab", [["all", "Все"], ["fav", "Избранное"], ...Object.entries(ST)], S.deftab || "all"))}
    ${row("Масштаб интерфейса", pick("scale", [["90", "90%"], ["100", "100%"], ["110", "110%"], ["125", "125%"]], S.scale || "100"))}
    ${row("Всплывающие сообщения", pick("toasts", [["1", "Вкл"], ["0", "Выкл"]], S.toasts || "1"))}
    ${row("Проверка новых серий", pick("newEps", [["1", "Вкл"], ["0", "Выкл"]], S.newEps || "1"))}
    ${OPTS.map(o => row(o[0], pick(o[1], o[2], optv(o[1])))).join("")}
    ${row("Режим отображения", pick("layout", [["auto", "Авто"], ["phone", "Телефон"], ["tablet", "Планшет"], ["pc", "ПК"]], S.layout || "auto"))}
    ${row("Новогоднее оформление", pick("newyear", [["1", "Вкл"], ["0", "Выкл"]], S.newyear === false ? "0" : "1"))}
    ${row("Neubrutalism", pick("brut", [["", "Выкл"], ["yellow", "Банан"], ["pink", "Жвачка"], ["mint", "Мята"], ["night", "Ночь"]], S.brut || ""))}
    ${row("Стеклянный вид", pick("glass", [["1", "Вкл"], ["0", "Выкл"]], S.glass === false ? "0" : "1"))}
    ${row("Цвет", `<div class="chips" data-seg="accent">${sw.map(c => `<button class="sw${S.accent === c ? " on" : ""}" data-v="${c}" aria-label="Цвет" style="background:${c || "linear-gradient(135deg,#e5484d,#ff8f8f)"}"></button>`).join("")}</div>`, true)}</div>
  <div class="panel">${row("Качество", pick("q", QUAL.map(q => [q, q]), S.q))}
    ${row("Озвучка", pick("voice", VOICES, S.voice))}
    ${row("Автоплей серий", pick("autoplay", [["1", "Вкл"], ["0", "Выкл"]], S.autoplay === false ? "0" : "1"))}
    ${row("Пропуск опенинга", pick("skip", [["auto", "Авто"], ["btn", "Кнопкой"], ["off", "Выкл"]], S.skip || "btn"))}
    ${row("Свой плеер", pick("own", [["1", "Вкл"], ["0", "Выкл"]], S.own === false ? "0" : "1"))}
    ${row("Свой посредник", `<input class="inp" id="proxyInp" style="min-width:230px" placeholder="не задан — публичные прокси" value="${esc(S.proxy || "")}" aria-label="Адрес CORS-посредника">`)}
    <p class="dim" style="margin:6px 0 10px">По умолчанию уже вшит встроенный посредник — менять ничего не нужно. Свой адрес (Cloudflare Worker, см. worker/ в репозитории) полезен, если встроенный заблокирован. Очисти поле — включится публичная цепочка прокси с авто-откатом на резервный плеер.</p>
    ${row("Скорость", pick("rate", [["0.75", "0.75×"], ["1", "1×"], ["1.25", "1.25×"], ["1.5", "1.5×"], ["2", "2×"]], S.rate || "1"))}</div>
  <div class="panel">${row("Прогресс-бар", pick("prog", [["1", "Вкл"], ["0", "Выкл"]], S.prog === false ? "0" : "1"))}
    ${row("Сезоны и похожее", pick("related", [["1", "Вкл"], ["0", "Выкл"]], S.related === false ? "0" : "1"))}
    ${row("Кнопка «Случайное»", pick("rnd", [["1", "Вкл"], ["0", "Выкл"]], S.rnd === false ? "0" : "1"))}
    ${row("Скрывать просмотренные", pick("hideSeen", [["1", "Да"], ["0", "Нет"]], S.hideSeen === true ? "1" : "0"))}</div>
  <div class="panel">${row("Разработчик", `<a class="btn" href="https://t.me/zigoretoff" target="_blank" rel="noopener">${svg("send", 18)} Канал разработчика</a>`)}</div>
  ${Object.keys(db).length && Date.now() - (store.get("hk:lastExp") || 0) > 30 * 864e5 ? '<div class="panel"><div class="row"><div>Резервная копия давно не делалась</div><button class="btn pri" id="exp2">Сохранить копию</button></div></div>' : ""}
  <div class="panel">${row("Данные", '<button class="btn" id="exp">Экспорт</button> <button class="btn" id="imp">Импорт</button> <button class="btn" id="clr">Очистить</button>')}</div>
  <div class="panel">${row("Импорт списков", '<button class="btn" id="anxt0">Импорт списка</button>')}
    <div id="anxp" hidden>
      <p class="dim" style="margin:8px 0">Поддерживаются: CSV-файлы списков (колонки статуса и избранного переносятся), текстовые списки, JSON и бэкап этого приложения. Кодировка UTF-8 или Windows-1251. Файл распознаётся сразу, импорт запускается кнопкой.</p>
      <div class="row"><div class="rl">Статус для тайтлов без статуса</div><div class="rc"><select id="anxdef" class="inp">
        <option value="planned" selected>В планах</option><option value="watching">Смотрю</option><option value="completed">Просмотрено</option><option value="postponed">Отложено</option><option value="dropped">Брошено</option></select></div></div>
      <div class="row"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="anxskip" checked> Не менять тайтлы, которые уже в списках</label></div>
      <div class="row"><div class="rl">Файл списка</div><div class="rc"><input type="file" id="anxf" accept=".csv,.txt,text/csv,text/plain" hidden><button class="btn" id="anxfb">Выбрать файл</button><button class="btn pri" id="anxgo">Импортировать</button></div></div>
      <textarea id="anxtx" class="inp" rows="5" style="width:100%" placeholder="или вставьте список сюда"></textarea>
      <div class="dim" id="anxst"></div>
    </div>
  </div>
  <div class="panel">${row("Синхронизация", (typeof syncBoxInner === "function" ? `<div id="syncbox" style="width:100%">${syncBoxInner()}</div>` : ""), true)}</div>
  <div class="panel">${row("Приложение", `<span class="dim" id="pwast">Проверка…</span> <button class="btn pri" id="pwains" hidden>Установить</button>`)}</div>
  <input type="file" id="file" accept="application/json" hidden>
  <input type="file" id="avfile" accept="image/*" hidden>
  <p class="dim">${esc(APP_NAME)}: данные берутся из внешнего сервиса. Списки и настройки хранятся только в этом браузере.</p></div>`;
  $("#nm2").oninput = e => { S.name = e.target.value.trim() || "Аниме-фан"; saveS(); };
  const pinp = $("#proxyInp");
  if (pinp) pinp.onchange = e => {
    S.proxy = e.target.value.trim().replace(/\/+$/, ""); saveS();
    toast(S.proxy ? "Адрес посредника сохранён" : "Публичные прокси — по умолчанию");
  };
  function setOpt(n, v){
    if (n === "theme") setTheme(v);
    else if (n === "design") { S.design = v; designApply(); }
    else if (n === "accent") { S.accent = v; setAccent(v); }
    else if (n === "dens") { S.dens = v; setDens(v); }
    else if (n === "brut") { S.brut = v; brutApply(); }
    else if (n === "layout") { S.layout = v; layoutApply(); }
    else if (n === "voice") S.voice = v;
    else if (n === "autoplay" || n === "prog" || n === "related" || n === "rnd" || n === "hideSeen" || n === "glass" || n === "newyear" || n === "own") { S[n] = v === "1"; if (n === "newyear") nyApply(); if (n === "glass") setGlass(S.glass); }
    else { S[n] = v; if (n === "avatar") S.avatarImg = ""; }
    saveS();
  }
  app.onclick = e => {
    const tg = e.target.closest("[data-tg]");
    if (tg){ setOpt(tg.dataset.tg, tg.getAttribute("aria-checked") === "true" ? "0" : "1"); settings(); return; }
    const b = e.target.closest("[data-v]"), g = b && b.closest("[data-seg]"); if (!g) return;
    setOpt(g.dataset.seg, b.dataset.v); settings();
  };
  app.onchange = e => {
    const sel = e.target.closest("[data-dd]"); if (!sel) return;
    setOpt(sel.dataset.dd, sel.value); settings();
  };
  $("#avup").onclick = () => $("#avfile").click();
  $("#avfile").onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => { S.avatarImg = r.result; saveS(); toast("Фото профиля обновлено"); settings(); };
    r.readAsDataURL(f);
  };
  const avrm = $("#avrm"); if (avrm) avrm.onclick = () => { S.avatarImg = ""; saveS(); settings(); };
  $("#exp").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify({db, S}, null, 1)], {type: "application/json"}));
    a.download = "anifreex-backup.json"; a.click(); store.set("hk:lastExp", Date.now()); toast("Файл сохранён");
  };
  const e2 = $("#exp2"); if (e2) e2.onclick = () => $("#exp").click();
  $("#imp").onclick = () => $("#file").click();
  $("#file").onchange = async e => {
    try { const j = JSON.parse(await e.target.files[0].text()); db = j.db || {}; Object.assign(S, j.S || {}); store.set("hk:db", db); saveS(); setAccent(S.accent); setDens(S.dens); setTheme(store.get("hk:theme") || "auto"); layoutApply(); designApply(); toast("Данные загружены"); achSync(); settings(); }
    catch(x){ toast("Не удалось прочитать файл"); }
  };
  $("#clr").onclick = () => { if (confirm("Удалить все списки и историю?")) { db = {}; store.set("hk:db", db); store.set("hk:hist", []); toast("Всё очищено"); } };
  const say = t => { const o = $("#anxst"); if (o){ o.textContent = t; o.style.whiteSpace = "pre-line"; } };
  const normT = s => String(s || "").toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const txtOf = v => String(v == null ? "" : v).trim().toLowerCase().replace(/ё/g, "е");
  // статусы: русские и английские варианты (Anixart и другие экспорты)
  const statusOf = v => {
    const x = txtOf(v);
    if (!x) return null;
    if (/^(смотрю|смотрит|watching)/.test(x)) return "watching";
    if (/^(в планах|запланир|план|planned|plan)/.test(x)) return "planned";
    if (/^(просмотрен|завершен|completed|watched)/.test(x)) return "completed";
    if (/^(отложен|postpon)/.test(x)) return "postponed";
    if (/^(брошен|dropped)/.test(x)) return "dropped";
    return null;
  };
  // избранное: «Добавлено в избранное» / «Не добавлено», да/нет, true/false, 1/0
  const favOf = v => { const x = txtOf(v); return !/^(не|no|false|0|нет)/.test(x) && /^(добавлен|да|yes|true|1|избран)/.test(x); };
  const HDR = /^(#|№|имя|аниме|название|русское название|оригинальное название|тайтл|title|name|anime|статус просмотра|статус|состояние|status|state|добавлено в избранное|избранное|favorite|серия|эпизод|episode|моя оценка|оценка|rating)$/i;
  const COLS = {
    title: ["русское название", "название", "название аниме", "аниме", "имя", "тайтл", "title", "name"],
    status: ["статус просмотра", "статус", "состояние", "status", "state"],
    fav: ["добавлено в избранное", "избранное", "favorite", "favourite"],
    ep: ["серия", "эпизод", "episode"]
  };
  const colIdx = (head, names) => {
    for (const n of names){ const i = head.indexOf(n); if (i >= 0) return i; }
    for (const n of names){ const i = head.findIndex(h => h.includes(n)); if (i >= 0) return i; }
    return -1;
  };
  const pickDelim = line => { const c = {";": 0, "\t": 0, "|": 0, ",": 0}; let q = false; for (const ch of line){ if (ch === '"') q = !q; else if (!q && ch in c) c[ch]++; } return Object.keys(c).sort((a, b) => c[b] - c[a])[0]; };
  function csvRows(text, d){
    const rows = []; let row = [], f = "", q = false;
    for (let i = 0; i < text.length; i++){
      const ch = text[i];
      if (q){ if (ch === '"'){ if (text[i + 1] === '"'){ f += '"'; i++; } else q = false; } else f += ch; }
      else if (ch === '"') q = true;
      else if (ch === d){ row.push(f); f = ""; }
      else if (ch === "\n" || ch === "\r"){ if (ch === "\r" && text[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
      else f += ch;
    }
    if (f.length || row.length){ row.push(f); rows.push(row); }
    return rows.filter(r => r.some(x => x.trim()));
  }
  function jsonItems(obj){
    if (obj && obj.db && typeof obj.db === "object")  // бэкап этого приложения
      return Object.values(obj.db).filter(d => d && d.title).map(d => ({title: String(d.title), status: statusOf(d.status), fav: !!d.fav, ep: d.maxEp != null ? d.maxEp + 1 : null}));
    const arr = Array.isArray(obj) ? obj : (Object.values(obj || {}).find(Array.isArray) || []);
    const out = [];
    for (const o of arr){
      if (typeof o === "string"){ out.push({title: o.trim(), status: null, fav: false, ep: null}); continue; }
      if (!o || typeof o !== "object") continue;
      const keys = Object.keys(o), k = re => keys.find(x => re.test(x));
      const tk = k(/^название$/i) || k(/русск|название/i) || k(/^(title|name|тайтл)$/i) || k(/title|name/i);
      const title = tk ? txtOf(o[tk]) && String(o[tk]).trim() : "";
      if (!title) continue;
      const sk = k(/статус|status/i), fk = k(/избран|favou?rite|^fav/i), ek = k(/^(серия|эпизод|episode|ep)$/i);
      const n = ek ? parseInt(o[ek], 10) : NaN;
      out.push({title, status: sk ? statusOf(o[sk]) : null, fav: fk ? favOf(o[fk]) : false, ep: isNaN(n) ? null : n});
    }
    return out;
  }
  function summary(items){
    const names = {watching: "Смотрю", planned: "В планах", completed: "Просмотрено", postponed: "Отложено", dropped: "Брошено"};
    const cnt = {}; items.forEach(i => { const k = i.status ? names[i.status] : "без статуса"; cnt[k] = (cnt[k] || 0) + 1; });
    return `записей ${items.length}; статусы: ${Object.entries(cnt).map(([k, v]) => `${k} ${v}`).join(", ")}; в избранном: ${items.filter(i => i.fav).length}`;
  }
  // Разбор любого поддерживаемого файла: JSON, CSV/таблица с заголовком или список без заголовка
  function parseImport(text){
    text = String(text || "").replace(/^\uFEFF/, "").trim();
    if (!text) return {error: "Файл пустой."};
    // Текстовый документ: «1 / "Название" / Не добавлено в избранное / Просмотрено»
    const txt = text.split(/\r?\n/).map(l => l.trim().match(/^\d+\s*\/\s*"(.+?)"(?=\s*\/|\s*$)(.*)$/)).filter(Boolean);
    if (txt.length){
      const items = txt.map(m => {
        const f = m[2].split(" / ").map(x => x.replace(/^\s*\/\s*/, "").trim()).filter(Boolean);
        const raw = f.find(x => statusOf(x)) || "";
        return {title: m[1].trim(), status: statusOf(raw), raw, fav: f.some(x => /избранн/i.test(x) && favOf(x)), ep: null};
      });
      return {items, info: "Текстовый документ: " + summary(items)};
    }
    if (/^[\[{]/.test(text)){
      let items = null;
      try { items = jsonItems(JSON.parse(text)); } catch(e){ items = null; }
      if (items){
        if (!items.length) return {error: "В JSON не нашёл записей с названиями."};
        return {items, info: "JSON: " + summary(items)};
      }
    }
    const first = text.split(/\r?\n/).find(l => l.trim()) || "";
    const rows = csvRows(text, pickDelim(first));
    if (!rows.length) return {error: "Не нашёл записей."};
    const head = rows[0].map(h => h.trim().toLowerCase());
    const isHeader = head.some(h => h.length <= 40 && HDR.test(h));
    const items = []; let meta = "Без заголовка";
    if (isHeader){
      const sI = colIdx(head, COLS.status), fI = colIdx(head, COLS.fav), eI = colIdx(head, COLS.ep);
      // если колонка названия не распознана по имени — берём первую колонку, которая не служебная
      let tI = colIdx(head, COLS.title);
      if (tI < 0) tI = head.findIndex((h, i) => i !== sI && i !== fI && i !== eI && !/^(#|№)$/.test(h));
      if (tI < 0) return {error: "Не нашёл колонку с названием. Колонки в файле: " + rows[0].join(" | ")};
      for (const r of rows.slice(1)){
        const title = (r[tI] || "").trim(); if (!title) continue;
        const raw = sI >= 0 ? (r[sI] || "").trim() : "";
        const n = eI >= 0 ? parseInt(r[eI], 10) : NaN;
        items.push({title, status: statusOf(raw), raw, fav: fI >= 0 ? favOf(r[fI]) : false, ep: isNaN(n) ? null : n});
      }
      meta = `Колонки: название «${rows[0][tI]}»` + (sI >= 0 ? `, статус «${rows[0][sI]}»` : "") + (fI >= 0 ? `, избранное «${rows[0][fI]}»` : "") + (eI >= 0 ? `, серии «${rows[0][eI]}»` : "");
    } else {
      for (const r of rows){
        const c = r.map(x => x.trim());
        let title, st = "", ep = "";
        if (c.length >= 2 && /^\d+$/.test(c[0])){ title = c[1]; st = c[2] || ""; ep = c[3] || ""; }
        else if (c.length >= 2){ title = c[0]; st = c[1]; ep = c[2] || ""; }
        else title = c[0].replace(/^\s*\d+[.)]\s*/, "");
        if (!title) continue;
        const n = parseInt(ep, 10);
        items.push({title, status: statusOf(st), raw: st, fav: false, ep: isNaN(n) ? null : n});
      }
    }
    if (!items.length) return {error: "Не нашёл записей."};
    const unknown = [...new Set(items.filter(i => i.raw && !i.status).map(i => i.raw))];
    return {items, info: `${meta}. ${summary(items)}` + (unknown.length ? `. Неизвестные статусы (поставлен статус по умолчанию): ${unknown.join(", ")}` : "")};
  }
  // Кандидаты для поиска: полное название, первые 5 слов, часть до «:» или «.»
  const cands = t => {
    const w = normT(t).split(" ").filter(Boolean);
    const pre = t.split(/[:.]/)[0].trim();
    return [t, w.slice(0, 5).join(" "), pre.length >= 4 && pre !== t ? pre : ""].filter((x, i, a) => x && a.indexOf(x) === i);
  };
  // точное совпадение по нормализованному названию; иначе похожее — только при одинаковом номере сезона
  const KIND = new Set(["тв", "ona", "ova", "фильм", "спешл", "special", "movie", "tv", "ons"]);
  const coreW = s => normT(s).split(" ").filter(w => w && !KIND.has(w));
  const seasonOf = s => { const w = coreW(s); const l = w[w.length - 1] || ""; return /^\d+$/.test(l) ? l : "1"; };
  const coreSim = (a, b) => { const A = new Set(coreW(a).filter(w => !/^\d+$/.test(w))), B = new Set(coreW(b).filter(w => !/^\d+$/.test(w))); if (!A.size || !B.size) return 0; let n = 0; for (const t of A) if (B.has(t)) n++; return n / (A.size + B.size - n); };
  function pickOne(gs, title){
    const want = normT(title);
    let best = null, bs = 0;
    for (const r of gs){
      const names = [r.title, r.titleOrig];
      if (names.some(n => normT(n) === want)) return {r, how: "точно"};
      for (const n of names){
        if (seasonOf(n) !== seasonOf(title)) continue;
        const sc = coreSim(n, title);
        if (sc > bs){ bs = sc; best = r; }
      }
    }
    return bs >= 0.6 ? {r: best, how: "похоже"} : null;
  }
  async function findOne(title){
    for (const q of cands(title)){
      const d = await anix.search(0, {query: q, searchBy: 0});
      const hit = pickOne((d.content || []).map(relVM), title);
      if (hit) return hit;
    }
    return null;
  }
  async function anxImport(text){
    const r = parseImport(text);
    if (r.error){ say(r.error); return; }
    const items = r.items;
    const def = ($("#anxdef") || {}).value || "planned";
    const skip = !!($("#anxskip") && $("#anxskip").checked);
    const rep = {exact: 0, approx: 0, kept: 0, miss: [], similar: []};
    let next = 0, done = 0;
    const worker = async () => {
      while (next < items.length){
        const it = items[next++];
        let hit = null;
        try { hit = await findOne(it.title); } catch(e){ hit = null; }
        done++; say(`Ищу ${done} из ${items.length}: ${it.title}`);
        if (!hit){ rep.miss.push(it.title); continue; }
        if (hit.how === "точно") rep.exact++;
        else { rep.approx++; rep.similar.push(`${it.title} → ${hit.r.title}`); }
        const cur = db[hit.r.key] || {};
        if (skip && cur.status){ rep.kept++; if (it.fav && !cur.fav) saveItem(hit.r, {fav: true}); continue; }
        const patch = {status: it.status || def};
        if (it.fav) patch.fav = true;
        if (it.ep && it.ep > 0) patch.maxEp = it.ep - 1;
        saveItem(hit.r, {...patch, genres: hit.r.genres});
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    const lines = [r.info, `Готово: точно ${rep.exact}, по похожему ${rep.approx}, уже в списках ${rep.kept}, не найдено ${rep.miss.length} из ${items.length}.`];
    if (rep.similar.length) lines.push("Проверьте похожие совпадения: " + rep.similar.join("; "));
    if (rep.miss.length) lines.push("Не найдено: " + rep.miss.join("; "));
    say(lines.join("\n"));
    toast("Импорт завершён");
  }
  const readText = async f => {
    const buf = await f.arrayBuffer();
    try { return new TextDecoder("utf-8", {fatal: true}).decode(buf); }
    catch(e){ try { return new TextDecoder("windows-1251").decode(buf); } catch(e2){ return new TextDecoder().decode(buf); } }
  };
  const preview = (name, text) => { const p = parseImport(text); say(p.error || `${name ? "Файл «" + name + "»: " : ""}${p.info}. Нажмите «Импортировать».`); };
  $("#anxt0").onclick = () => { const p = $("#anxp"); p.hidden = !p.hidden; };
  $("#anxfb").onclick = () => $("#anxf").click();
  $("#anxf").onchange = async e => { const f = e.target.files[0]; if (!f) return; const text = await readText(f); $("#anxtx").value = text; preview(f.name, text); };
  $("#anxtx").oninput = e => { if (e.target.value.trim()) preview("", e.target.value); };
  $("#anxgo").onclick = () => anxImport($("#anxtx").value);
  if (typeof syncUI === "function") syncUI();
  pwaUI();
}
