"use strict";
// ---------------------------------- PWA -----------------------------------
let _install = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); _install = e; pwaUI(); });
window.addEventListener("appinstalled", () => { _install = null; toast("Приложение установлено"); pwaUI(); });
function isStandalone(){
  return matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: minimal-ui)").matches || matchMedia("(display-mode: fullscreen)").matches || navigator.standalone === true;
}
function pwaUI(){
  const st = $("#pwast"), bt = $("#pwains"); if (!st) return;
  if (isStandalone()){ st.innerHTML = `Установлено ${svg("check", 16)} — вы открыли как приложение.`; if (bt) bt.hidden = true; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (_install){
    st.textContent = "Доступна установка на это устройство.";
    if (bt){ bt.hidden = false; bt.onclick = async () => { _install.prompt(); const r = await _install.userChoice; _install = null; bt.hidden = true; st.textContent = r.outcome === "accepted" ? "Устанавливаем…" : "Установка отменена."; }; }
  } else if (ios){ st.innerHTML = "На iPhone/iPad: «Поделиться» → «На экран Домой»."; if (bt) bt.hidden = true; }
  else if (!("serviceWorker" in navigator) || !location.protocol.startsWith("http")){ st.textContent = "Установка недоступна: откройте сайт по https."; if (bt) bt.hidden = true; }
  else { st.textContent = "В меню браузера выберите «Установить приложение» (Chrome: значок ⊕ в адресной строке)."; if (bt) bt.hidden = true; }
}
if ("serviceWorker" in navigator && location.protocol.startsWith("http")){
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}

// ---------------------------------- навигация -----------------------------
const navA = ([k, h, n]) => `<a href="${h}" data-n="${k}" aria-label="${n}"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</svg><span>${n}</span></a>`;
const NAV = [["home", "#/", "Главная"], ["catalog", "#/catalog", "Каталог"], ["list", "#/list", "Списки"], ["seen", "#/seen", "Недавнее"]];
$("#bnav").innerHTML = `<div class="pill">${NAV.map(navA).join("")}</div>` + navA(["search", "#/search", "Поиск"]);
// верхняя навигация ПК-режима: разделы текстом с иконками
const PNAV = [["home", "#/", "Главная"], ["catalog", "#/catalog", "Каталог"], ["list", "#/list", "Закладки"], ["seen", "#/seen", "История"]];
const hnavEl = $("#hnav");
if (hnavEl) hnavEl.innerHTML = PNAV.map(navA).join("");
document.querySelectorAll("[data-ic]").forEach(el => el.innerHTML = svg(el.dataset.ic, 20));
// поиск в шапке (используется в ПК-режиме)
const hsearch = $("#hsearch");
if (hsearch) hsearch.onsubmit = e => { e.preventDefault(); const v = ($("#hq").value || "").trim(); location.hash = v ? "#/search/" + encodeURIComponent(v) : "#/search"; };

let barOff = false;
function bar(show){
  const d = Object.values(db).filter(x => x.status === "watching" && x.ep != null).sort((a, b) => b.ts - a.ts)[0], e = $("#cont");
  e.hidden = !show || barOff || !d; if (e.hidden) return;
  // Дизайн «Обновлённая»: компактная полоса — маленький кадр, название, серия и
  // остаток времени, полоса прогресса и круглая кнопка play справа. Продолжает с
  // того же места. Данные — только реальные: позиция из hk:res; если её нет,
  // строку времени и полосу не показываем.
  if (S.design === "updated"){
    const pos = d.pos != null ? d.pos : d.ep + 1;
    const r = (store.get("hk:res") || {})[d.key + "|" + pos] || null;
    const t = r ? (+r.t || 0) : 0, tot = r ? (+r.d || 0) : 0;
    const pct = tot ? Math.min(100, Math.round(t / tot * 100)) : 0;
    const left = tot && tot > t ? Math.max(1, Math.round((tot - t) / 60)) : 0;
    e.innerHTML = `<i style="background-image:url('${esc(d.posterUrl)}')"></i><div><b>${esc(d.title)}</b><span class="cs">Серия ${pos}${left ? " · осталось ~" + left + " мин" : ""}</span>${pct ? `<span class="cbar"><i style="width:${pct}%"></i></span>` : ""}</div><a class="cplay" href="#/release/${esc(d.key)}" aria-label="Смотреть">${svg("play-fill", 20)}</a><button aria-label="Скрыть">${svg("close", 18)}</button>`;
    e.onclick = ev => { if (ev.target.closest("button")) return; location.hash = "#/release/" + d.key; };
    e.querySelector("button").onclick = () => { barOff = true; e.hidden = true; };
    return;
  }
  e.innerHTML = `<i style="background-image:url('${esc(d.posterUrl)}')"></i><div>Продолжить просмотр<b>${esc(d.title)}</b>Серия ${d.ep + 1}</div><a href="#/release/${esc(d.key)}" aria-label="Смотреть">${svg("play-fill", 20)}</a><button aria-label="Скрыть">${svg("close", 18)}</button>`;
  e.onclick = ev => { if (ev.target.closest("button")) return; location.hash = "#/release/" + d.key; };
  e.querySelector("button").onclick = () => { barOff = true; e.hidden = true; };
}

// ---------------------------------- роутер --------------------------------

function route(){
  cleanup(); cleanup = () => {};
  app.onclick = null; app.onchange = null;
  const h = location.hash || "#/";
  const rm = h.match(/^#\/release\/(.+)$/), sm = h.match(/^#\/search(?:\/(.*))?$/), lm = h.match(/^#\/list\/?(\w*)$/), cm = h.startsWith("#/catalog"), hm = h.startsWith("#/seen");
  const page = rm ? "" : sm ? "search" : lm ? "list" : h === "#/profile" ? "profile" : h === "#/settings" ? "settings" : cm ? "catalog" : hm ? "seen" : "home";
  document.querySelectorAll("#bnav a, #hnav a").forEach(a => a.classList.toggle("on", a.dataset.n === page));
  document.documentElement.dataset.page = page || "release";
  document.title = APP_NAME + " — аниме онлайн";
  document.documentElement.classList.toggle("pg-settings", page === "settings");
  // сброс живого поиска в шапке: поиск() переустановит обработчик на своей странице
  const hqs = $("#hq");
  if (hqs){ hqs.oninput = null; if (page !== "search") hqs.value = ""; }
  setTimeout(nyApply, 0);
  if (cm) catalog();
  else if (rm) release(decodeURIComponent(rm[1]));
  else if (page === "search") search(sm ? decodeURIComponent(sm[1]) : "");
  else if (lm) mylist(lm[1] || S.deftab || "all");
  else if (page === "profile") profile();
  else if (page === "settings") settings();
  else if (page === "seen") seenList();
  else home();
  $("#ava").innerHTML = S.avatarImg ? `<img src="${esc(S.avatarImg)}" alt="">` : svg(avName(S.avatar));
  bar(page === "home" || page === "list");
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", route);
route();
achSync();

// ---------------------------------- быстрые действия и новые серии -------
function openQuick(c){
  const key = decodeURIComponent((c.getAttribute("href") || "").split("/").pop());
  const t = (c.querySelector(".t") || {}).textContent || "";
  let sh = $("#quick");
  if (!sh){ sh = document.createElement("div"); sh.id = "quick"; document.body.appendChild(sh); }
  const cur0 = db[key] || {};
  sh.innerHTML = `<div class="qs" role="dialog" aria-label="Быстрые действия"><b>${esc(t)}</b><div class="chips">${Object.entries(ST).map(([k, n]) => `<button class="chip${cur0.status === k ? " on" : ""}" data-s="${k}" style="--c:${COL[k]}">${n}</button>`).join("")}<button class="chip${cur0.fav ? " on" : ""}" data-f="1">${svg("heart-fill", 16)} Избранное</button></div><button class="btn" data-x="1">Закрыть</button></div>`;
  sh.hidden = false;
  sh.onclick = e => {
    if (e.target === sh){ sh.hidden = true; return; }
    const b = e.target.closest("[data-s],[data-f],[data-x]"); if (!b) return;
    sh.hidden = true;
    if (b.dataset.x) return;
    const img = c.querySelector(".pi");
    const cur = db[key] || {key, title: t, posterUrl: img ? (img.dataset.full || img.src) : "", ts: Date.now()};
    if (b.dataset.s) cur.status = cur.status === b.dataset.s ? null : b.dataset.s;
    if (b.dataset.f) cur.fav = !cur.fav;
    db[key] = {...cur, key, anixId: cur.anixId || key}; persistDb();
    const pe = c.querySelector(".p");
    if (pe){
      pe.querySelectorAll(".bd,.fv").forEach(x => x.remove());
      if (db[key].status) pe.insertAdjacentHTML("beforeend", `<span class="bd" style="background:${COL[db[key].status]}">${ST[db[key].status]}</span>`);
      if (db[key].fav) pe.insertAdjacentHTML("beforeend", `<span class="fv">${svg("heart-fill", 16)}</span>`);
    }
    toast("Сохранено");
  };
}
let lpT = 0, lpX = 0, lpY = 0, lpFired = false;
const lpClear = () => clearTimeout(lpT);
app.addEventListener("pointerdown", e => {
  const c = e.target.closest(".card"); if (!c) return;
  lpFired = false; lpX = e.clientX; lpY = e.clientY;
  lpT = setTimeout(() => { lpFired = true; openQuick(c); }, 550);
});
app.addEventListener("pointermove", e => { if (Math.abs(e.clientX - lpX) > 10 || Math.abs(e.clientY - lpY) > 10) lpClear(); });
app.addEventListener("pointerup", lpClear);
app.addEventListener("pointercancel", lpClear);
app.addEventListener("contextmenu", e => { if (e.target.closest(".card")) e.preventDefault(); });
app.addEventListener("click", e => { if (lpFired){ e.preventDefault(); e.stopPropagation(); lpFired = false; } }, true);

// Новые серии: раз в 6 часов, не больше 5 тайтлов из «Смотрю» (меньше запросов к Anixart)
async function checkNewEps(){
  if (S.newEps === "0") return;
  if (Date.now() - (store.get("hk:neCheck") || 0) < 6 * 3600 * 1000) return;
  store.set("hk:neCheck", Date.now());
  const items = Object.values(db).filter(d => d.status === "watching" && d.anixId).slice(0, 5);
  const fresh = [];
  for (const d of items){
    try {
      const rel = (await anix.release(d.anixId)).release;
      const n = rel ? (rel.episodes_released || rel.episodes_total || 0) : 0;
      if (!n) continue;
      if (d.eps && n > d.eps) fresh.push(`${d.title}: ${d.eps} → ${n}`);
      db[d.key] = {...db[d.key], eps: n};
    } catch(e){}
  }
  persistDb();
  if (fresh.length) toast("Новые серии: " + fresh.join("; "));
}
setTimeout(checkNewEps, 4000);

// ---------------------------------- новогоднее оформление (15 дек — 14 янв) -----
function nyApply(){
  const now = new Date(), m = now.getMonth(), day = now.getDate();
  const on = S.newyear !== false && ((m === 11 && day >= 15) || (m === 0 && day <= 14));
  const page = (location.hash.split("/")[1] || "home");
  document.documentElement.classList.toggle("ny", on);
  let ban = $("#ny");
  if (!ban){
    ban = document.createElement("div"); ban.id = "ny"; app.before(ban);
    ban.onclick = e => { if (e.target.closest("button")) nyResults(); };
  }
  const left = Math.ceil((new Date(now.getFullYear() + 1, 0, 1) - now) / 864e5);
  ban.innerHTML = `<span>${svg("tree", 20)} ${m === 11 ? "До Нового года " + plur(left, "день", "дня", "дней") : "С Новым годом!"}</span><button class="btn">Мои итоги</button>`;
  // Динамический текст плашки (дни → часы/минуты/секунды → поздравление) и её
  // видимость обновляет nyTick из extras.js; он же сам перезапускается по таймеру.
  if (typeof nyTick === "function") nyTick();
  else ban.hidden = !(on && (page === "home" || page === ""));
  nySnow(on && S.snow !== "0" && page !== "settings" && !matchMedia("(prefers-reduced-motion: reduce)").matches);
}
function nyResults(){
  // «Мои итоги» открывают Anifreex Wrapped (extras.js). Если extras.js не
  // загрузился — показываем прежнюю простую сводку, чтобы кнопка не «ломалась».
  if (typeof anxWrapped === "function"){ anxWrapped(); return; }
  const all = Object.values(db).filter(d => d.status || d.fav);
  const eps = all.reduce((n, d) => n + seenOf(d).length, 0);
  let sh = $("#quick");
  if (!sh){ sh = document.createElement("div"); sh.id = "quick"; document.body.appendChild(sh); }
  sh.innerHTML = `<div class="qs"><b>${svg("sparkles", 20)} Ваши итоги за всё время</b><div>Тайтлов в списках: ${all.length}<br>Просмотрено тайтлов: ${all.filter(d => d.status === "completed").length}<br>Отмечено серий: ${eps}<br>В избранном: ${all.filter(d => d.fav).length}<br>В планах на новый год: ${all.filter(d => d.status === "planned").length}</div><button class="btn">Закрыть</button></div>`;
  sh.hidden = false;
  sh.onclick = e => { if (e.target === sh || e.target.closest("button")) sh.hidden = true; };
}
let nyTimer = 0;
// снежинка рисуется один раз в картинку, дальше только копируется — это дёшево
function nySprite(star, color){
  const c = document.createElement("canvas"); c.width = c.height = 32;
  const g = c.getContext("2d");
  if (star){
    g.strokeStyle = color; g.lineWidth = 2; g.lineCap = "round"; g.translate(16, 16);
    for (let i = 0; i < 6; i++){
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -14);
      g.moveTo(0, -8); g.lineTo(-4, -12); g.moveTo(0, -8); g.lineTo(4, -12);
      g.stroke(); g.rotate(Math.PI / 3);
    }
  } else {
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, color); gr.addColorStop(.4, color); gr.addColorStop(1, color + "00");
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  }
  return c;
}
// ---- сугробы на панелях: копятся, падают при закрытии, стираются пальцем ----
const PB = 4, PMAX = 11, DROP = 10, piles = {}, drops = [];
let surf = [];
// на сколько верхняя кромка панели опущена в точке x (скругление); null — снегу здесь не на чем лежать
const dropAt = (s, x) => {
  const dx = Math.min(x, s.w - x); if (dx < 0) return null;
  const d = dx < s.rad ? s.rad - Math.sqrt(Math.max(0, s.rad * s.rad - (s.rad - dx) ** 2)) : 0;
  return d <= DROP ? d : null;
};
function surfaceAt(x){
  for (const s of surf){ const lx = x - s.l, d = dropAt(s, lx); if (d != null) return {s, lx, top: s.t + d}; }
  return null;
}
const depth = hit => (piles[hit.s.key] || [])[Math.round(hit.lx / PB)] || 0;
function addSnow(s, lx, amt){
  const p = piles[s.key] || (piles[s.key] = []), b = Math.round(lx / PB);
  for (let i = -3; i <= 3; i++){
    const d = b + i >= 0 ? dropAt(s, (b + i) * PB) : null;
    if (d != null) p[b + i] = Math.min(PMAX * (1 - d / (DROP * 1.5)), (p[b + i] || 0) + amt * (1 - Math.abs(i) / 4));
  }
  s.dirty = true;
}
function updateSurfaces(){
  const els = [["cont", $("#cont")], ...[...document.querySelectorAll(".tabs .pill, .tabs > a")].map((el, i) => ["nav" + i, el])];
  const next = [];
  for (const [key, el] of els){
    const r = el && el.getBoundingClientRect();
    if (!r || !r.width || !r.height) continue;
    const old = surf.find(s => s.key === key);
    next.push({key, el, l: r.left, t: r.top, w: r.width,
      rad: Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, r.height / 2, r.width / 2),
      dirty: !old || old.dirty || old.el !== el || old.w !== r.width});
  }
  const oc = surf.find(s => s.key === "cont");
  if (oc && !next.some(s => s.key === "cont")){  // плашку закрыли — снег падает вниз
    (piles.cont || []).forEach((h, b) => {
      if (h && b % 2 === 0) drops.push({x: oc.l + b * PB, y: oc.t - h, vx: Math.random() - .5, vy: 0, r: 2 + h / 5, amt: h * .6});
    });
    piles.cont = [];
  }
  surf = next;
}
// сугроб рисуется на маленьком canvas внутри самой панели, поэтому двигается вместе с ней
function drawDrift(s){
  let c = s.el.querySelector(":scope > .drift");
  if (!c){ c = document.createElement("canvas"); c.className = "drift"; s.el.appendChild(c); s.dirty = true; }
  if (!s.dirty) return;
  s.dirty = false;
  const k = Math.min(devicePixelRatio || 1, 2), W = Math.round(s.w), H = PMAX + DROP + 2;
  c.width = W * k; c.height = H * k; c.style.width = W + "px"; c.style.height = H + "px";
  const g = c.getContext("2d"); g.scale(k, k);
  const p = piles[s.key] || [], pts = [];
  for (let x = 0; x <= W; x += PB){
    const d = dropAt(s, x); if (d == null) continue;
    const b = x / PB, h = ((p[b - 1] || 0) + 2 * (p[b] || 0) + (p[b + 1] || 0)) / 4;
    pts.push([x, PMAX + d, h * (1 - d / DROP)]);
  }
  if (!pts.length) return;
  g.fillStyle = document.documentElement.dataset.theme === "light" ? "#cbdaf5" : "#eef4ffe6";
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (const [x, e, h] of pts) g.lineTo(x, e - h);
  for (let i = pts.length - 1; i >= 0; i--) g.lineTo(pts[i][0], pts[i][1] + (pts[i][2] > .5 ? 1.5 : 0));
  g.fill();
}
function nySweep(x, y){
  if (!$("#snow") || y < innerHeight * .6) return;
  updateSurfaces();
  const hit = surfaceAt(x);
  if (!hit || y < hit.top - 30 || y > hit.top + 24) return;
  const p = piles[hit.s.key]; if (!p) return;
  const b0 = Math.round(hit.lx / PB);
  for (let b = b0 - 6; b <= b0 + 6; b++){
    const h = p[b]; if (!h) continue;
    if (drops.length < 120 && Math.random() < .4) drops.push({x: hit.s.l + b * PB, y: hit.top - h, vx: (Math.random() - .5) * 6, vy: -1 - Math.random() * 2, r: 1.5 + Math.random() * 2, amt: 0});
    p[b] = 0;
  }
  hit.s.dirty = true; drawDrift(hit.s);
}
const nyTouch = e => { const t = e.touches[0]; if (t) nySweep(t.clientX, t.clientY); };
addEventListener("touchstart", nyTouch, {passive: true});
addEventListener("touchmove", nyTouch, {passive: true});
addEventListener("mousemove", e => { if (e.buttons) nySweep(e.clientX, e.clientY); }, {passive: true});
function nySnow(run){
  let cv = $("#snow");
  clearInterval(nyTimer);
  if (!run){ if (cv) cv.remove(); document.querySelectorAll(".drift").forEach(c => c.remove()); return; }
  if (!cv){ cv = document.createElement("canvas"); cv.id = "snow"; document.body.appendChild(cv); }
  const ctx = cv.getContext("2d");
  const color = document.documentElement.dataset.theme === "light" ? "#7fa3e0" : "#ffffff";
  const dot = nySprite(false, color), star = nySprite(true, color);
  const fl = Array.from({length: Math.min(130, Math.max(80, Math.round(innerWidth / 4)))}, (_, i) => {
    const big = i % 12 === 0, z = Math.random();
    return {x: Math.random(), y: Math.random(), big, size: big ? 12 + z * 8 : 3 + z * 6,
      v: .0012 + z * .0028, a: .35 + z * .55, ph: Math.random() * 6.3, rot: Math.random() * 6.3};
  });
  let t = 0, frame = 0;
  nyTimer = setInterval(() => {
    if (document.hidden) return;
    if (cv.width !== innerWidth || cv.height !== innerHeight){ cv.width = innerWidth; cv.height = innerHeight; }
    ctx.clearRect(0, 0, cv.width, cv.height);
    t += .03;
    if (frame++ % 5 === 0){ updateSurfaces(); surf.forEach(drawDrift); }
    for (const f of fl){
      f.y = (f.y + f.v) % 1;
      const x = f.x * cv.width + Math.sin(t + f.ph) * f.size * 2, y = f.y * (cv.height + 20) - 10;
      const py = f.py ?? y; f.py = y;
      const hit = surfaceAt(x);
      if (hit){
        const top = hit.top - depth(hit);
        if (py < top && y >= top){ addSnow(hit.s, hit.lx, f.big ? 3 : 1.5); f.y = 0; f.x = Math.random(); f.py = undefined; continue; }
      }
      ctx.globalAlpha = f.a;
      if (f.big){
        ctx.save(); ctx.translate(x, y); ctx.rotate(f.rot + t * .4);
        ctx.drawImage(star, -f.size / 2, -f.size / 2, f.size, f.size); ctx.restore();
      } else ctx.drawImage(dot, x, y, f.size, f.size);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    for (let i = drops.length - 1; i >= 0; i--){
      const d = drops[i];
      d.vy += .35; d.x += d.vx; d.y += d.vy;
      const hit = d.amt ? surfaceAt(d.x) : null;
      if (hit && d.y >= hit.top - depth(hit)){ addSnow(hit.s, hit.lx, d.amt); drops.splice(i, 1); continue; }
      if (d.y > cv.height){ drops.splice(i, 1); continue; }
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 7); ctx.fill();
    }
  }, 33);
}
nyApply();
uiApply();
const upb = document.createElement("button"); upb.id = "up"; upb.innerHTML = svg("arrow-up", 22); upb.setAttribute("aria-label", "Наверх"); upb.hidden = true; document.body.appendChild(upb);
upb.onclick = () => scrollTo({top: 0, behavior: "smooth"});
addEventListener("scroll", () => { upb.hidden = scrollY < 600; }, {passive: true});
if (!location.hash && S.start && S.start !== "home") location.hash = "#/" + S.start;
