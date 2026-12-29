"use strict";

let cleanup = () => {};

// ---------------------------------- релиз / плеер -------------------------
// Anixart отдаёт Kodik-ссылку с подписью (s=...&ip=...), но такая ссылка не открывается
// напрямую (HTTP 500 → «страницы не существует», Error code: ds). Канонический вид без
// параметров работает — именно его отдаёт и Kodik API (как на старом сайте). Поэтому
// для хостов Kodik обрезаем query-строку.
const cleanPlayerUrl = u => (!u || !/kodik/i.test(u)) ? (u || "") : u.split("?")[0];
const withQuality = (u, q) => (!u || !/kodik/i.test(u)) ? (u || "") : u.replace(/\/(1080|720|480|360)p(?![\w])/, "/" + q);

async function release(key){
  skeleton();
  const id = String(key).replace(/[^\d]/g, "");
  const notFound = '<div class="msg">Релиз не найден.<br><br><a class="btn" href="#/">На главную</a></div>';
  if (!id){ app.innerHTML = notFound; return; }
  const here = location.hash;
  let rel;
  try { const d = await anix.release(id); rel = d.release || null; } catch(e){ return fail(e); }
  if (location.hash !== here) return;
  if (!rel){ app.innerHTML = notFound; return; }

  const v = relVM(rel);
  const rec = db[v.key] || {};
  let quality = rec.q || S.q || "720p";
  const autoplayOn = S.autoplay !== false;

  // озвучки (типы) релиза в Anixart
  let trs = [];
  try { trs = ((await anix.types(id)).types) || []; } catch(e){}
  if (location.hash !== here) return;
  let ti = 0;
  if (rec.voice != null){ const j = trs.findIndex(t => t.id === rec.voice); if (j >= 0) ti = j; }
  else if (S.voice){ const j = trs.findIndex(t => (t.name || "").toLowerCase().includes(String(S.voice).toLowerCase())); if (j >= 0) ti = j; }

  const tags = [v.year, v.statusName, v.kind, v.eps ? v.eps + " эп." : "", v.studio, ...v.genres.slice(0, 8)].filter(Boolean);

  app.innerHTML = `<div class="watch"><div>
    <div class="stage">
      <video id="vd" playsinline webkit-playsinline crossorigin="anonymous" hidden></video>
      <iframe id="fr" allowfullscreen allow="autoplay; fullscreen; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" src="about:blank"></iframe>
      <button class="pbig" id="pbig" hidden aria-label="Плей">${svg("play-fill", 30)}</button>
      <div class="pbuf" id="pbuf" hidden></div>
      <div class="pdbl" id="pdbl"></div>
      <div class="pctl" id="pctl" hidden>
        <button id="pPlay" aria-label="Плей/пауза">${svg("play-fill", 20)}</button>
        <span class="t" id="pT">0:00</span>
        <div class="seek" id="pSeek"><i><b id="pFill"></b></i></div>
        <span class="t" id="pD">—</span>
        <button id="pMute" aria-label="Звук">${svg("volume", 20)}</button>
        <input id="pVol" type="range" min="0" max="1" step="0.05" value="1" aria-label="Громкость">
        <select id="pRate" aria-label="Скорость"><option value="0.5">0.5×</option><option value="0.75">0.75×</option><option value="1" selected>1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select>
        <button id="pPip" aria-label="Картинка в картинке">${svg("pip", 20)}</button>
        <button id="pFull" aria-label="Полный экран">${svg("expand", 20)}</button>
      </div>
      <div class="tapx" id="tapx" hidden></div>
      <div class="pmsg" id="pmsg">Выберите озвучку и серию</div>
      <div class="spd" id="spd" hidden>${svg("ffw", 15, 2)} 2×</div>
      <button class="btn pri" id="skip" hidden></button>
      <button class="p2x" id="p2x" hidden aria-label="Ускорение ×2">×2</button>
    </div>
    <div class="pbar glass">
      <button class="nb" id="prev" aria-label="Предыдущая серия" title="Предыдущая серия">${svg("chevron-left", 24)}</button>
      <button class="epick" id="epick" aria-label="Выбрать серию"><span id="eplab">…</span><i>${svg("chevron-down", 18)}</i></button>
      <button class="nb" id="next" aria-label="Следующая серия" title="Следующая серия">${svg("chevron-right", 24)}</button>
      <select id="ts" aria-label="Озвучка"></select>
      <select id="ss" aria-label="Плеер"></select>
      <select id="qs" aria-label="Качество"></select>
      <button class="nb" id="fsBtn" aria-label="Полный экран" title="Полный экран">${svg("expand", 22)}</button>
      <button class="nb" id="openlink" aria-label="Открыть в новой вкладке" title="Открыть источник в новой вкладке">${svg("external", 22)}</button>
      <button class="nb" id="retryBtn" aria-label="Повторить" title="Повторить">${svg("refresh", 22)}</button>
    </div>
    <div class="prog" id="prog" hidden><span id="ptime">0:00</span><div class="track"><i id="pfill" style="width:0%"></i></div><b id="pdur">—</b></div>
    <div class="epanel glass" id="epanel" hidden></div>
    <button class="nextcard glass" id="nextcard" hidden><span class="ico">${svg("play-fill", 18)}</span><div><small>Следующая серия</small><b id="nextlab"></b></div></button>
    <div class="statbar">
      <button class="chip glass" id="stbtn">+ В список</button>
      <button class="chip glass" id="favbtn" style="--c:#e5484d">${svg("heart", 16)}<span id="fbtxt">В избранное</span></button>
      <button class="chip glass" id="sharebtn">${svg("share", 16)}<span>Поделиться</span></button>
    </div>
    <div class="stmenu" id="stmenu" hidden></div>
    <div class="mine"><select id="myr" class="inp" aria-label="Моя оценка"><option value="">Моя оценка</option>${[10,9,8,7,6,5,4,3,2,1].map(n => `<option value="${n}">${n} из 10</option>`).join("")}</select><input id="mynote" class="inp" maxlength="200" placeholder="Заметка для себя" aria-label="Заметка"></div>
    </div>
    <div class="info">${posterImg(v.posterUrl, "info-pi")}<div><h1>${esc(v.title)}</h1>
      <div class="dim">${esc(v.titleOrig)}</div>
      <div class="tags">${tags.map(t => `<span>${esc(t)}</span>`).join("")}</div>
      <p>${esc(v.desc)}</p>
      <p class="dim">Озвучек: ${trs.length}${v.studio ? " · Студия: " + esc(v.studio) : ""}${v.country ? " · " + esc(v.country) : ""}</p></div></div>
    <div id="rel"></div></div>`;

  const fr = $("#fr"), pmsg = $("#pmsg"), ts = $("#ts"), ss = $("#ss"), qs = $("#qs"), skip = $("#skip");
  const epanel = $("#epanel"), epick = $("#epick"), eplab = $("#eplab"), nextcard = $("#nextcard"), nextlab = $("#nextlab");
  const sb = $("#stbtn"), fb = $("#favbtn"), sm = $("#stmenu");
  const tapx = $("#tapx"), spd = $("#spd"), fsb = $("#fsBtn");
  const vd = $("#vd"), pctl = $("#pctl"), pdblEl = $("#pdbl"), pbig = $("#pbig"), stageEl = $(".stage"), p2x = $("#p2x");
  qs.innerHTML = QUAL.map(q => `<option${q === quality ? " selected" : ""}>${q}</option>`).join("");
  ts.innerHTML = trs.length ? trs.map((t, i) => `<option value="${i}">${esc(t.name || ("Озвучка " + (i + 1)))}</option>`).join("") : '<option>Нет озвучек</option>';
  ts.value = String(ti);

  let srcs = [], si = 0, eps = [], idx = 0, segments = null, curTime = 0, dur = 0, curUrl = "";

  // ---------------------- свой плеер (video + hls.js) ---------------------
  // Поток Kodik играется напрямую (CORS открыт), но два шага резолва (страница
  // Kodik и /ftor) закрыты CORS. Прячем их одним из двух способов:
  //   • свой посредник (Cloudflare Worker) — если задан адрес в настройках;
  //   • публичная цепочка CORS-прокси — по умолчанию, без настройки.
  // Если ни один способ не сработал — автоматически откатываемся на прежний
  // iframe Kodik.
  let hls = null;          // активный экземпляр hls.js
  let ownMode = false;     // играет свой плеер (иначе — резервный iframe)
  let curLinks = {};       // разрешённые качества текущей серии: {"720":"https://…"}
  let lastRes = 0;         // когда последний раз сохраняли позицию просмотра
  let ctlTimer = 0;        // таймер автоскрытия панели управления
  let iframeRate = 1;      // скорость резервного (Kodik) плеера: 1 или 2
  const proxyURL = () => String(S.proxy || "").trim().replace(/\/+$/, "");
  const useOwn = () => S.own !== false;   // свой плеер включён по умолчанию
  const qkey = q => String(q || "").replace(/p$/i, "");   // "720p" -> "720"

  // Публичные CORS-прокси (URL-шаблоны): пробуем по очереди, пока не ответит.
  // Бесплатные сервисы нестабильны (401/429/520/таймаут), поэтому их несколько.
  // Если задан свой посредник (S.proxy) — публичная цепочка не используется.
  const PUB_PROXIES = [
    u => "https://api.allorigins.win/raw?url=" + encodeURIComponent(u),
    u => "https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(u),
    u => "https://corsproxy.io/?url=" + encodeURIComponent(u),
    u => "https://cors.eu.org/" + u,
    u => "https://test.cors.workers.dev/?" + u,
    u => "https://proxy.corsfix.com/?" + u
  ];

  // Kodik кодирует ссылки на поток через ROT18 + base64 — обратное преобразование.
  function rot18decode(str){
    const rotated = String(str).replace(/[a-zA-Z]/g, ch => {
      const upper = ch <= "Z";
      let c = ch.charCodeAt(0) + 18;
      const lim = upper ? 90 : 122;
      if (!(lim >= c)) c -= 26;
      return String.fromCharCode(c);
    });
    try { return atob(rotated); } catch(e){ return ""; }
  }

  // Резолв ссылки Kodik через один публичный GET-прокси:
  // страница Kodik -> urlParams -> GET /ftor?… -> JSON links -> ROT18-декод.
  async function resolveViaProxy(kodikUrl, prox){
    const clean = String(kodikUrl).split("?")[0];
    const page = await fetchT(prox(clean), {}, 15000);
    if (!page.ok) throw new Error("страница " + page.status);
    const html = await page.text();
    const m = html.match(/urlParams\s*=\s*'([^']+)'/);
    if (!m) throw new Error("нет urlParams");
    const p = JSON.parse(m[1]);
    const seg = new URL(clean).pathname.split("/").filter(Boolean);
    if (seg.length < 3) throw new Error("незнакомый формат ссылки");
    const qs = new URLSearchParams({
      d: p.d, d_sign: p.d_sign, pd: p.pd, pd_sign: p.pd_sign,
      ref: p.ref || "", ref_sign: p.ref_sign || "",
      bad_user: "false", cdn_is_working: "true",
      type: seg[0], id: seg[1], hash: seg[2]
    });
    const r = await fetchT(prox("https://kodikplayer.com/ftor?" + qs.toString()), {}, 15000);
    if (!r.ok) throw new Error("/ftor " + r.status);
    const j = await r.json();
    const qualities = {};
    for (const [q, arr] of Object.entries(j.links || {}))
      if (arr && arr[0] && arr[0].src) qualities[q] = fix(rot18decode(arr[0].src));
    if (!Object.keys(qualities).length) throw new Error("нет качеств");
    return { default: j.default, qualities };
  }

  // Резолв потока: свой посредник, иначе — перебор публичных прокси.
  async function resolveStream(url){
    const target = withQuality(url, quality);
    const host = proxyURL();
    if (host){
      const r = await fetchT(host + "/resolve?url=" + encodeURIComponent(target), {}, 20000);
      const d = await r.json();
      if (!d || !d.ok) throw new Error((d && d.error) || "посредник не ответил");
      if (!d.qualities || !Object.keys(d.qualities).length) throw new Error("нет доступных качеств");
      return { default: d.default, qualities: d.qualities };
    }
    let lastErr;
    for (const prox of PUB_PROXIES){
      try { return await resolveViaProxy(target, prox); }
      catch(e){ lastErr = e; }
    }
    throw lastErr || new Error("публичные прокси недоступны");
  }

  // hls.js подтягиваем с CDN при первом запуске своего плеера
  let hlsReady = null;
  function loadHls(){
    if (window.Hls) return Promise.resolve();
    if (hlsReady) return hlsReady;
    hlsReady = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js";
      s.async = true;
      s.onload = () => res();
      s.onerror = () => { hlsReady = null; rej(new Error("не удалось загрузить hls.js")); };
      document.head.appendChild(s);
    });
    return hlsReady;
  }
  function destroyHls(){ if (hls){ try { hls.destroy(); } catch(e){} hls = null; } }

  // позиция просмотра (в секундах) — «продолжить с места»
  const resKey = () => { const p = eps[idx] && eps[idx].position; return p == null ? null : v.key + "|" + p; };
  function resumeSeek(){ const k = resKey(); if (!k) return 0; const all = store.get("hk:res") || {}; return +(all[k] || 0); }
  function saveResume(){
    if (!ownMode || !vd.currentTime) return;
    const k = resKey(); if (!k) return;
    const all = store.get("hk:res") || {};
    all[k] = Math.floor(vd.currentTime || 0);
    const ks = Object.keys(all);
    if (ks.length > 500) ks.slice(0, ks.length - 500).forEach(x => delete all[x]);
    store.set("hk:res", all);
  }

  function fullscreen(el){
    const doc = document, has = doc.fullscreenElement || doc.webkitFullscreenElement;
    if (has){ (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc); return; }
    const rq = el.requestFullscreen || el.webkitRequestFullscreen;
    if (rq){ try { const p = rq.call(el); if (p && p.catch) p.catch(() => {}); } catch(_){} }
  }

  function paintCtl(){
    if (!ownMode) return;
    const cur = vd.currentTime || 0, d = vd.duration || dur || 0;
    curTime = cur; if (d) dur = d;
    $("#pPlay").innerHTML = svg(vd.paused ? "play-fill" : "pause-fill", 20);
    $("#pT").textContent = fmt(cur);
    $("#pD").textContent = d ? fmt(d) : "—";
    $("#pFill").style.width = d ? Math.min(100, cur / d * 100) + "%" : "0";
    $("#pMute").innerHTML = svg((vd.muted || !vd.volume) ? "volume-x" : "volume", 20);
    const vol = $("#pVol"); if (document.activeElement !== vol) vol.value = vd.muted ? 0 : vd.volume;
    const sel = $("#pRate"), rr = String(vd.playbackRate);
    if ([...sel.options].some(o => o.value === rr)) sel.value = rr;
  }
  function showCtl(){ if (!ownMode) return; pctl.classList.remove("hide"); clearTimeout(ctlTimer); if (!vd.paused) hideCtlSoon(); }
  function hideCtlSoon(){ clearTimeout(ctlTimer); ctlTimer = setTimeout(() => { if (ownMode && !vd.paused && pmsg.style.display === "none") pctl.classList.add("hide"); }, 3200); }

  function paintQualities(labels){
    const list = labels.slice().sort((a, b) => parseInt(b) - parseInt(a));
    if (!list.includes(quality)) quality = list[0] || quality;
    qs.innerHTML = list.map(l => `<option>${l}</option>`).join("");
    qs.value = quality;
  }

  // Запуск разрешённого потока: hls.js (или нативный HLS в Safari)
  async function openStream(links, key, keepTime){
    const src = links[key]; if (!src) throw new Error("нет ссылки на поток");
    const keep = keepTime ? (vd.currentTime || 0) : 0;
    await loadHls();
    if (location.hash !== here) return;
    destroyHls();
    curLinks = links;
    ownMode = true;
    try { vd.pause(); } catch(e){}
    vd.hidden = false; fr.hidden = true; fr.src = "about:blank";
    stageEl.dataset.mode = "own";
    pctl.hidden = false; pctl.classList.remove("hide"); pbig.hidden = true; tapx.hidden = false; p2x.hidden = true;
    pmsg.style.display = "none";
    if (window.Hls && window.Hls.isSupported()){
      hls = new window.Hls({maxBufferLength: 30});
      hls.on(window.Hls.Events.ERROR, (_e, data) => {
        if (data && data.fatal && ownMode){ toast("Поток прервался — включаю резерв"); toIframe(curUrl); }
      });
      hls.loadSource(src); hls.attachMedia(vd);
    } else {
      vd.src = src;   // нативный HLS (Safari, iOS)
    }
    const rs = keep > 3 ? keep : resumeSeek();
    vd.onloadedmetadata = () => {
      dur = vd.duration || 0;
      if (rs > 3 && (!dur || rs < dur - 5)){ try { vd.currentTime = rs; } catch(e){} }
      paintCtl();
    };
    vd.playbackRate = +S.rate || 1;
    paintQualities(Object.keys(links).map(k => (/p$/i.test(k) ? k : k + "p")));
    try { await vd.play(); playing = true; } catch(e){ playing = false; pbig.hidden = false; }
    paintCtl(); showCtl();
  }

  // Резерв: прежний iframe Kodik. Оверлей-жестов (tapx) здесь НЕ используем —
  // иначе он перехватывает тапы, и у Kodik не прячется панель управления, а сама
  // кнопка паузы «залипает». Управление отдаём нативному плееру, а ускорение ×2
  // выносим в отдельную кнопку p2x в углу.
  function toIframe(url){
    ownMode = false; destroyHls(); clearTimeout(ctlTimer); curLinks = {};
    try { vd.pause(); } catch(e){}
    vd.hidden = true; fr.hidden = false;
    stageEl.dataset.mode = "";
    pctl.hidden = true; pctl.classList.remove("hide"); pbig.hidden = true; tapx.hidden = true;
    pmsg.style.display = "none";
    iframeRate = 1;
    p2x.hidden = !url; p2x.classList.remove("on"); p2x.textContent = "×2";
    fr.src = url ? withQuality(url, quality) : "about:blank";
  }

  // Резолв ссылки Kodik и запуск своего плеера (с авто-откатом на iframe)
  async function loadEpisode(url){
    if (!useOwn()){ toIframe(url); return; }
    const at = location.hash;
    ownMode = false; destroyHls(); clearTimeout(ctlTimer); curLinks = {};
    try { vd.pause(); } catch(e){}
    vd.hidden = true; fr.hidden = true; fr.src = "about:blank";
    stageEl.dataset.mode = ""; pctl.hidden = true; pbig.hidden = true; tapx.hidden = true; p2x.hidden = true;
    pmsg.textContent = "Готовим поток…"; pmsg.style.display = "grid";
    try {
      const d = await resolveStream(url);
      if (location.hash !== at) return;
      const links = d.qualities, keys = Object.keys(links);
      if (!keys.length) throw new Error("нет доступных качеств");
      const pick = keys.find(k => k === qkey(quality)) || keys.find(k => String(k) === String(d.default))
        || keys.slice().sort((a, b) => parseInt(b) - parseInt(a))[0];
      await openStream(links, pick, false);
    } catch(e){
      if (location.hash !== at) return;
      toast("Свой плеер: " + ((e && e.message) || e));
      toIframe(url);
    }
  }

  const watched = i => seenOf(db[v.key]).includes(i);
  const fmt = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(sec).padStart(2, "0"); };
  function paintProg(){
    const el = $("#prog"); if (!el) return;
    // в своём плеере шкала встроена в панель управления — внешняя не нужна
    if (ownMode || !dur || S.prog === false){ el.hidden = true; return; }
    el.hidden = false;
    $("#ptime").textContent = fmt(curTime); $("#pdur").textContent = fmt(dur);
    $("#pfill").style.width = Math.min(100, (curTime / dur) * 100) + "%";
  }
  // Перемотка. Kodik-плеер понимает только команды вида
  // {key:"kodik_player_api", value:{method:"seek", seconds:t}} — так же его
  // перематывает и собственный интерфейс (см. app.serial.*.js).
  // Полосу двигаем мгновенно, а пока сик применяется — не даём ей отпрыгнуть на
  // старое время. Перед сиком ставим паузу, чтобы видео не «доигрывало» старые
  // 1–2 секунды, и возобновляем воспроизведение, если оно шло.
  let playing = true, seekAt = 0, seekResume = 0;
  const sendApi = (method, extra) => { try { fr.contentWindow.postMessage({ key: "kodik_player_api", value: Object.assign({ method }, extra || {}) }, "*"); } catch(e){} };
  function seekTo(t){
    if (!curUrl) return;
    t = Math.max(0, dur ? Math.min(dur, t) : t);
    curTime = t; seekAt = Date.now(); paintProg();
    if (ownMode){
      // свой плеер: перемотка мгновенная
      try { vd.currentTime = t; } catch(e){}
      if (!vd.paused) vd.play().catch(() => {});
      paintCtl();
      return;
    }
    const was = playing;
    if (was) sendApi("pause");
    sendApi("seek", { seconds: t });
    clearTimeout(seekResume);
    if (was) seekResume = setTimeout(() => sendApi("play"), 450);
  }
  // Пропуск опенинга/эндинга. Метки отдаёт сам Anixart для каждой серии:
  // segments.opening / segments.ending = {start, end, title, is_skippable}.
  // Режимы (S.skip): «auto» — перематываем сами, «btn» — показываем кнопку,
  // «off» — выключено. Работает и в своём плеере, и в резервном (seekTo умеет оба).
  let skipDone = "";   // какой сегмент уже пропущен — чтобы не перематывать повторно
  function updateSkip(){
    const mode = S.skip || "auto";
    const op = segments && segments.opening, en = segments && segments.ending;
    const opOn = op && op.is_skippable !== false, enOn = en && en.is_skippable !== false;
    let hit = null;
    if (opOn && curTime >= op.start && curTime < op.end) hit = { kind: "op", seg: op };
    else if (enOn && curTime >= en.start && curTime < en.end) hit = { kind: "en", seg: en };

    if (hit){
      if (mode === "auto" && skipDone !== hit.kind){ skipDone = hit.kind; seekTo(hit.seg.end); return; }
    } else skipDone = "";

    if (mode === "btn" && hit){
      skip.textContent = hit.seg.title || (hit.kind === "op" ? "Пропустить опенинг" : "Пропустить эндинг");
      skip.dataset.seek = hit.seg.end; skip.dataset.kind = hit.kind; skip.hidden = false;
    } else { skip.hidden = true; skip.dataset.seek = ""; skip.dataset.kind = ""; }
  }
  skip.onclick = () => { const t = +skip.dataset.seek || 0; if (t > 0) seekTo(t); skip.hidden = true; };

  // перемотка по полосе прогресса: клик и перетаскивание
  const track = $("#prog .track");
  if (track){
    const ratioAt = x => { const r = track.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / (r.width || 1))); };
    let dragging = false;
    track.addEventListener("pointerdown", e => {
      if (!dur) return;
      dragging = true; try { track.setPointerCapture(e.pointerId); } catch(_){}
      curTime = ratioAt(e.clientX) * dur; paintProg();
    });
    track.addEventListener("pointermove", e => { if (dragging && dur){ curTime = ratioAt(e.clientX) * dur; paintProg(); } });
    track.addEventListener("pointerup", e => { if (!dragging) return; dragging = false; if (dur) seekTo(ratioAt(e.clientX) * dur); });
    track.addEventListener("pointercancel", () => { dragging = false; });
  }

  // Жесты по видео — только для своего плеера (в резерве управление у Kodik):
  // короткий тап — пауза/продолжить, удержание — ускорение ×2, двойной тап — ±10с.
  let holdTimer = 0, holding = false, lastTap = 0, tapTimer = 0, tapStartX = 0, ctlWasHidden = false;
  const setRate = r => { try { vd.playbackRate = r; } catch(e){} };
  const endHold = () => {
    clearTimeout(holdTimer); holdTimer = 0;
    if (!holding) return;
    holding = false; setRate(+S.rate || 1); spd.hidden = true;
  };
  function dbl(sec){
    const d = dur || vd.duration || 0;
    const t = Math.max(0, Math.min(d || Infinity, (vd.currentTime || curTime || 0) + sec));
    seekTo(t);
    pdblEl.textContent = (sec < 0 ? "« " : "") + Math.abs(sec) + " с" + (sec > 0 ? " »" : "");
    pdblEl.classList.add("on");
    clearTimeout(pdblEl._t); pdblEl._t = setTimeout(() => pdblEl.classList.remove("on"), 600);
  }
  tapx.addEventListener("pointerdown", e => {
    if (!ownMode || !curUrl) return;
    ctlWasHidden = pctl.classList.contains("hide");
    showCtl();
    try { tapx.setPointerCapture(e.pointerId); } catch(_){}
    tapStartX = e.clientX;
    clearTimeout(holdTimer); holdTimer = 0;
    holdTimer = setTimeout(() => { holding = true; setRate(2); spd.hidden = false; }, 260);
  });
  tapx.addEventListener("pointerup", e => {
    if (!ownMode) return;
    if (holding){ endHold(); return; }
    clearTimeout(holdTimer); holdTimer = 0;
    const now = Date.now();
    if (now - lastTap < 280){
      clearTimeout(tapTimer); lastTap = 0;
      const left = (e.clientX || tapStartX) < tapx.getBoundingClientRect().width / 2;
      dbl(left ? -10 : 10);
      return;
    }
    // панель была скрыта — тап лишь показывает её, не ставя паузу
    if (ctlWasHidden){ lastTap = 0; showCtl(); return; }
    lastTap = now;
    tapTimer = setTimeout(() => { togglePlay(); showCtl(); }, 240);
  });
  tapx.addEventListener("pointercancel", endHold);
  tapx.addEventListener("contextmenu", e => e.preventDefault());

  // ×2 для резервного плеера — отдельная кнопка, чтобы не перекрывать тапы Kodik
  p2x.onclick = () => {
    iframeRate = iframeRate === 2 ? 1 : 2;
    sendApi("speed", { speed: iframeRate });
    p2x.classList.toggle("on", iframeRate === 2);
    p2x.title = iframeRate === 2 ? "Ускорение ×2 включено" : "Ускорение ×2";
  };

  // ---- управление своим плеером ----
  function togglePlay(){ if (!ownMode) return; if (vd.paused) vd.play().catch(() => {}); else vd.pause(); }
  $("#pPlay").onclick = togglePlay;
  pbig.onclick = () => { pbig.hidden = true; vd.play().catch(() => {}); showCtl(); };
  $("#pMute").onclick = () => { vd.muted = !vd.muted; paintCtl(); };
  $("#pVol").oninput = e => { const x = +e.target.value; vd.volume = x; vd.muted = x === 0; paintCtl(); };
  $("#pRate").onchange = e => { const r = +e.target.value; vd.playbackRate = r; S.rate = String(r); saveS(); };
  $("#pPip").onclick = async () => {
    try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else if (vd.requestPictureInPicture) await vd.requestPictureInPicture(); else toast("Картинка в картинке недоступна"); }
    catch(e){ toast("Картинка в картинке недоступна"); }
  };
  $("#pFull").onclick = () => fullscreen(stageEl);
  fsb.onclick = () => fullscreen(stageEl);

  // шкала прогресса в панели (перемотка кликом и перетаскиванием)
  const pSeek = $("#pSeek");
  {
    const ratioAt = x => { const r = pSeek.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / (r.width || 1))); };
    let pDrag = false;
    pSeek.addEventListener("pointerdown", e => {
      if (!ownMode || !dur) return;
      pDrag = true; try { pSeek.setPointerCapture(e.pointerId); } catch(_){}
      curTime = ratioAt(e.clientX) * dur; if (vd) vd.currentTime = curTime; paintCtl();
    });
    pSeek.addEventListener("pointermove", e => { if (pDrag && dur){ curTime = ratioAt(e.clientX) * dur; paintCtl(); } });
    pSeek.addEventListener("pointerup", e => { if (!pDrag) return; pDrag = false; if (dur) seekTo(ratioAt(e.clientX) * dur); });
    pSeek.addEventListener("pointercancel", () => { pDrag = false; });
  }

  // события <video> своего плеера
  vd.addEventListener("loadedmetadata", () => { dur = vd.duration || dur; paintCtl(); });
  const pbuf = $("#pbuf");
  vd.addEventListener("waiting", () => { if (pbuf) pbuf.hidden = false; });
  vd.addEventListener("stalled", () => { if (pbuf) pbuf.hidden = false; });
  vd.addEventListener("playing", () => { if (pbuf) pbuf.hidden = true; });
  vd.addEventListener("canplay", () => { if (pbuf) pbuf.hidden = true; });
  vd.addEventListener("seeked", () => { if (pbuf) pbuf.hidden = true; });
  vd.addEventListener("timeupdate", () => {
    if (!ownMode) return;
    curTime = vd.currentTime; if (vd.duration) dur = vd.duration;
    paintCtl(); updateSkip();
    if (Date.now() - lastRes > 5000){ lastRes = Date.now(); saveResume(); }
  });
  vd.addEventListener("play", () => { playing = true; paintCtl(); hideCtlSoon(); });
  vd.addEventListener("pause", () => { playing = false; paintCtl(); showCtl(); saveResume(); });
  vd.addEventListener("volumechange", paintCtl);
  vd.addEventListener("ratechange", paintCtl);
  vd.addEventListener("ended", () => { playing = false; paintCtl(); saveResume(); if (autoplayOn && idx < eps.length - 1) play(idx + 1); });
  stageEl.addEventListener("pointermove", showCtl);

  function epName(i){ return "Серия " + (eps[i] ? eps[i].position : (i + 1)); }

  function renderPanel(){
    if (!eps.length){ epanel.innerHTML = '<div class="msg">Для этой озвучки нет доступных серий.</div>'; return; }
    epanel.innerHTML =
      '<div class="chips" style="margin-bottom:10px"><button class="chip" data-mark="upto">' + svg("check", 16) + ' Все до текущей</button><button class="chip" data-mark="one">Отметить / снять текущую</button></div>'
      + `<div class="epgrid">${eps.map((e, i) => ({e, i})).filter(o => !S.hideSeen || o.i === idx || !watched(o.i)).map(({e, i}) => `<button class="ep${i === idx ? " on" : ""}${watched(i) ? " seen" : ""}" data-i="${i}">${e.position}</button>`).join("")}</div>`;
  }
  epanel.onclick = e => {
    const mk = e.target.closest("[data-mark]");
    if (mk){
      let seen = seenOf(db[v.key]); const before = seen.length;
      if (mk.dataset.mark === "upto") seen = [...new Set([...seen, ...Array.from({length: idx + 1}, (_, i) => i)])];
      else seen = seen.includes(idx) ? seen.filter(i => i !== idx) : [...seen, idx];
      noteEps(seen.length - before);
      saveItem(v, {seen, maxEp: seen.length ? Math.max(...seen) : null}); renderPanel(); return;
    }
    const b = e.target.closest(".ep"); if (b){ play(+b.dataset.i); closePanel(); }
  };
  function openPanel(){ renderPanel(); epanel.hidden = false; epick.classList.add("open"); }
  function closePanel(){ epanel.hidden = true; epick.classList.remove("open"); }
  epick.onclick = () => { epanel.hidden ? openPanel() : closePanel(); };

  function paintStatus(){
    const d = db[v.key] || {};
    sb.innerHTML = svg(d.status ? "check" : "plus", 16) + `<span>${d.status ? esc(ST[d.status]) : "В список"}</span>`;
    sb.classList.toggle("on", !!d.status);
    if (d.status) sb.style.setProperty("--c", COL[d.status]);
    fb.innerHTML = svg(d.fav ? "heart-fill" : "heart", 16) + `<span id="fbtxt">${d.fav ? "В избранном" : "В избранное"}</span>`;
    fb.classList.toggle("on", !!d.fav);
  }
  sb.onclick = () => {
    if (!sm.hidden){ sm.hidden = true; return; }
    const st = (db[v.key] || {}).status;
    sm.innerHTML = Object.entries(ST).map(([k, n]) => `<button class="chip${st === k ? " on" : ""}" style="--c:${COL[k]}" data-s="${k}">${n}</button>`).join("");
    sm.hidden = false;
  };
  sm.onclick = e => {
    const b = e.target.closest("[data-s]"); if (!b) return;
    const d = db[v.key] || {}, s = d.status === b.dataset.s ? null : b.dataset.s;
    saveItem(v, {status: s}); toast(s ? "Список: " + ST[s] : "Убрано из списка");
    sm.hidden = true; paintStatus();
  };
  fb.onclick = () => { const d = db[v.key] || {}; saveItem(v, {fav: !d.fav}); toast(d.fav ? "Убрано из избранного" : "Добавлено в избранное"); paintStatus(); };
  $("#sharebtn").onclick = () => {
    const url = location.href;
    if (navigator.share){ navigator.share({ title: v.title, text: v.title + " — " + APP_NAME, url }).catch(() => {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast("Ссылка скопирована")).catch(() => window.prompt("Скопируйте ссылку:", url));
    else window.prompt("Скопируйте ссылку:", url);
  };

  function sync(){
    eplab.textContent = eps.length ? epName(idx) : "Нет серий";
    $("#prev").disabled = idx <= 0;
    $("#next").disabled = idx >= eps.length - 1;
    if (eps[idx + 1]){ nextlab.textContent = epName(idx + 1); nextcard.hidden = false; } else nextcard.hidden = true;
    if (!epanel.hidden) renderPanel();
  }

  function updOpen(){
    const b = $("#openlink");
    if (b){ b.disabled = !curUrl; b.hidden = !curUrl; }
  }

  async function play(i, noFallback){
    if (i < 0 || i >= eps.length) return;
    idx = i;
    pmsg.textContent = "Загрузка серии…"; pmsg.style.display = "grid"; skip.hidden = true;
    tapx.hidden = true; spd.hidden = true; holding = false; clearTimeout(holdTimer); holdTimer = 0;
    let ep = null;
    try { ep = (await anix.target(id, srcs[si].id, eps[i].position)).episode; } catch(e){}
    if (location.hash !== here) return;
    if (!ep || !ep.url){
      // ссылки нет — тихо пробуем другой источник, затем другую озвучку
      if (!noFallback){
        if (si + 1 < srcs.length){ si++; ss.value = String(si); await loadEps(); if (location.hash !== here) return; if (eps.length) return play(Math.min(i, eps.length - 1), false); }
        if (ti + 1 < trs.length){ ti++; ts.value = String(ti); await loadSources(); await loadEps(); if (location.hash !== here) return; if (eps.length) return play(0, false); }
      }
      curUrl = ""; updOpen();
      pmsg.textContent = "Видео недоступно для этой озвучки. Выберите другую озвучку или источник.";
      pmsg.style.display = "grid"; return;
    }
    segments = ep.segments || null;
    curUrl = cleanPlayerUrl(ep.url); curTime = 0; dur = 0; paintProg();
    updOpen();
    await loadEpisode(curUrl);
    if (location.hash !== here) return;
    const d = db[v.key] || {};
    const wasSeen = seenOf(d).includes(i);
    const seen = [...new Set([...seenOf(d), i])];
    if (!wasSeen) noteEps(1);
    saveItem(v, {ep: i, pos: eps[i].position, q: quality, seen, maxEp: Math.max(...seen)});
    logView(v.key, v.title, epName(i));
    sync(); skipDone = ""; skip.hidden = true;   // метки применит updateSkip по ходу времени
  }

  async function loadSources(){
    srcs = []; si = 0;
    if (trs[ti]) { try { srcs = ((await anix.sources(id, trs[ti].id)).sources) || []; } catch(e){} }
    if (location.hash !== here) return;
    ss.innerHTML = srcs.length ? srcs.map((s, i) => `<option value="${i}">${esc(s.name || "Источник")}</option>`).join("") : '<option>Нет источника</option>';
    ss.value = "0";
  }
  async function loadEps(){
    eps = [];
    if (trs[ti] && srcs[si]) { try { eps = (((await anix.episodes(id, trs[ti].id, srcs[si].id)).episodes) || []).slice().sort((a, b) => a.position - b.position); } catch(e){} }
    if (location.hash !== here) return;
  }

  nextcard.onclick = () => play(idx + 1);
  $("#prev").onclick = () => play(idx - 1);
  $("#next").onclick = () => play(idx + 1);
  ts.onchange = async e => {
    ti = +e.target.value; closePanel();
    saveItem(v, {voice: trs[ti] ? trs[ti].id : null});
    await loadSources(); await loadEps(); idx = 0; sync();
    if (location.hash !== here) return;
    if (eps.length) play(0); else { eplab.textContent = "Нет серий"; pmsg.textContent = "Для этой озвучки нет доступных серий."; pmsg.style.display = "grid"; }
  };
  ss.onchange = async e => {
    si = +e.target.value; closePanel();
    await loadEps(); idx = 0; sync();
    if (location.hash !== here) return;
    if (eps.length) play(0); else { eplab.textContent = "Нет серий"; pmsg.textContent = "Для этого источника нет доступных серий."; pmsg.style.display = "grid"; }
  };
  qs.onchange = e => {
    quality = e.target.value; saveItem(v, {q: quality});
    // свой плеер: если качество уже разрешено — переключаем без повторного резолва
    if (ownMode && curLinks[qkey(quality)]){ openStream(curLinks, qkey(quality), true).catch(e => { toast("Свой плеер: " + ((e && e.message) || e)); toIframe(curUrl); }); return; }
    if (curUrl && pmsg.style.display === "none"){
      if (useOwn()) loadEpisode(curUrl);
      else fr.src = withQuality(curUrl, quality);
    }
  };
  $("#openlink").onclick = () => { if (curUrl) window.open(curUrl, "_blank", "noopener"); };
  $("#retryBtn").onclick = () => {
    if (!curUrl) return;
    if (useOwn()) loadEpisode(curUrl);
    else { pmsg.style.display = "none"; fr.src = withQuality(curUrl, quality) + (curUrl.includes("?") ? "&" : "?") + "r=" + Date.now(); }
  };

  const onMsg = e => {
    if (!/kodik/i.test(e.origin || "")) return;
    const d = e.data, k = typeof d === "string" ? d : (d && (d.key || d.type));
    if (k === "kodik_player_video_ended"){ if (autoplayOn && idx < eps.length - 1) play(idx + 1); }
    else if (k === "kodik_player_duration_update"){ dur = +(d && (d.value ?? d.duration)) || 0; paintProg(); }
    else if (k === "kodik_player_play" || k === "kodik_player_video_started"){ playing = true; if (iframeRate === 2) sendApi("speed", { speed: 2 }); }
    else if (k === "kodik_player_pause"){ playing = false; }
    else if (k === "kodik_player_seek"){ const v = +(d && d.value); seekAt = 0; if (Number.isFinite(v)) curTime = v; paintProg(); }
    else if (k === "kodik_player_time_update"){
      const t = +(d && (d.value ?? d.time)) || 0;
      // пока перемотка применяется, полоса не должна отпрыгивать на старое время
      if (seekAt && Date.now() - seekAt < 2500 && Math.abs(t - curTime) > 4) return;
      seekAt = 0; curTime = t; paintProg(); updateSkip();
    }
  };
  window.addEventListener("message", onMsg);
  cleanup = () => {
    window.removeEventListener("message", onMsg);
    saveResume(); clearTimeout(ctlTimer); clearTimeout(holdTimer); clearTimeout(tapTimer);
    destroyHls();
  };

  saveItem(v, {genres: v.genres});
  paintStatus(); sync(); updOpen();
  $("#myr").value = (db[v.key] || {}).rating || ""; $("#mynote").value = (db[v.key] || {}).note || "";
  $("#myr").onchange = e => { saveItem(v, {rating: +e.target.value || null, ratedAt: Date.now()}); toast("Оценка сохранена"); };
  $("#mynote").onchange = e => { saveItem(v, {note: e.target.value.trim()}); toast("Заметка сохранена"); };
  await loadSources(); await loadEps();
  if (location.hash !== here) return;
  idx = Math.min(rec.ep || 0, Math.max(eps.length - 1, 0));
  sync();
  if (eps.length) play(idx); else { eplab.textContent = "Нет серий"; pmsg.textContent = "Для этого релиза нет доступных серий (возможно, заблокирован правообладателем)."; }
  if (S.related !== false) loadRelated(rel);
}

// ------------- связанное: другие части + похожее --------------------------
const baseTitle = t => String(t || "")
  .replace(/[\[(]?(?:tv|ova|ona|спешл|special|фильм|movie)[\])]?/gi, " ")
  .replace(/\b(?:сезон|season|часть|part|season)\s*\d+/gi, " ").replace(/\d+\s*(?:сезон|season|часть|part)/gi, " ")
  .replace(/[:：].*$/, " ").replace(/\s{2,}/g, " ").trim();
const clean = s => String(s || "").toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
const sameFran = (base, title) => { const b = clean(base), t = clean(title); return !!b && (t.startsWith(b) || b.startsWith(t)); };

async function loadRelated(rel){
  const host = $("#rel"); if (!host) return;
  const here = location.hash;
  const cur = String(rel.id);
  const base = baseTitle(rel.title_ru || rel.title_original || "");
  const all = dedupe([...(rel.related_releases || []), ...(rel.recommended_releases || [])].map(relVM)).filter(x => x.key !== cur);
  const parts = all.filter(x => sameFran(base, x.title)).sort((a, b) => (+a.year || 0) - (+b.year || 0));
  const sim = all.filter(x => !parts.includes(x));
  if (location.hash !== here) return;
  host.innerHTML = (parts.length ? `<h2>Другие части</h2><div class="hs">${parts.map(cardEl).join("")}</div>` : "")
    + (sim.length ? `<h2>Похожее</h2>${grid(sim)}` : "");
}
