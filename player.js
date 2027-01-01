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
      <div class="pui" id="pui" hidden>
        <div class="pui-top">
          <button class="pui-back" id="puiBack" aria-label="Назад">${svg("arrow-left", 22)}</button>
          <div class="pui-title" id="puiTitle"></div>
          <div class="pui-pills">
            <button class="pui-pill" id="puiEp"><span id="puiEpT">Серия</span>${svg("chevron-down", 14)}</button>
            <button class="pui-pill" id="puiTr"><span id="puiTrT">Озвучка</span>${svg("chevron-down", 14)}</button>
          </div>
          <div class="pui-actions">
            <button class="pui-rb" id="puiGear" aria-label="Настройки">${svg("settings", 20)}</button>
            <button class="pui-rb" id="puiLock" aria-label="Заблокировать управление">${svg("lock", 20)}</button>
          </div>
        </div>
        <div class="pui-mid">
          <button class="pui-c" id="puiPrev" aria-label="Предыдущая серия">${svg("chevron-left", 26)}</button>
          <button class="pui-c big" id="puiPlay" aria-label="Плей/пауза">${svg("play-fill", 32)}</button>
          <button class="pui-c" id="puiNext" aria-label="Следующая серия">${svg("chevron-right", 26)}</button>
        </div>
        <div class="pui-bot" id="puiBot">
          <div class="pui-seek" id="puiSeek"><i><b class="seg" id="puiSeg" style="display:none"></b><b class="fil" id="puiFil"></b></i></div>
          <div class="pui-row">
            <span class="pui-time" id="puiTime">0:00 / —</span>
            <div class="pui-actions">
              <button class="pui-rb" id="puiPip" aria-label="Картинка в картинке">${svg("pip", 20)}</button>
              <button class="pui-rb" id="puiFull" aria-label="Полный экран">${svg("expand", 20)}</button>
            </div>
          </div>
        </div>
      </div>
      <div class="pui-set" id="puiSet" hidden>
        <div class="pui-set-h">${svg("settings", 18)}<span>Настройки</span></div>
        <button class="pui-setrow" data-set="q"><span>Качество</span><b id="setQ">—</b></button>
        <button class="pui-setrow" data-set="s"><span>Источник</span><b id="setS">—</b></button>
        <button class="pui-setrow" data-set="r"><span>Скорость</span><b id="setR">1×</b></button>
        <button class="pui-setrow" data-set="k"><span>Пропуск опенинга</span><b id="setK">Кнопкой</b></button>
      </div>
      <select id="puiSkip" hidden aria-hidden="true"><option value="auto">Авто</option><option value="btn">Кнопкой</option><option value="off">Выкл</option></select>
      <div class="tapx" id="tapx" hidden></div>
      <div class="psw" id="psw" hidden></div>
      <button class="nextpeek" id="nextpeek" hidden><span>Следующая серия</span>${svg("chevron-right", 18)}</button>
      <div class="perr" id="perr" hidden><span id="perrmsg"></span><button class="btn pri" id="perrbtn">${svg("refresh", 18)} Повторить</button></div>
      <div class="pmsg" id="pmsg">Выберите озвучку и серию</div>
      <div class="spd" id="spd" hidden>${svg("ffw", 15, 2)} 2×</div>
      <button class="btn pri" id="skip" hidden></button>
      <button class="btn" id="skipf" hidden>Пропустить филлер</button>
      <button class="p2x" id="p2x" hidden aria-label="Ускорение ×2">×2</button>
      <button class="sheetbk" id="sheetbk" hidden aria-label="Закрыть список"></button>
      <div class="sheet glass" id="sheet" hidden>
        <div class="sheet-h"><b id="sheetT"></b><button id="sheetX" aria-label="Закрыть">✕</button></div>
        <div class="sheet-b" id="sheetB"></div>
      </div>
    </div>
    <div class="pbar glass" id="pbar">
      <div class="prow">
        <button class="nb" id="prev" aria-label="Предыдущая серия" title="Предыдущая серия">${svg("chevron-left", 24)}</button>
        <button class="epick" id="epick" aria-label="Выбрать серию"><span id="eplab">…</span><i>${svg("chevron-down", 18)}</i></button>
        <button class="nb" id="next" aria-label="Следующая серия" title="Следующая серия">${svg("chevron-right", 24)}</button>
      </div>
      <div class="prow">
        <select id="ts" aria-label="Озвучка"></select>
        <select id="ss" aria-label="Плеер"></select>
        <select id="qs" aria-label="Качество"></select>
        <button class="sel" id="tsBtn"><span id="tsL">Озвучка</span><i>${svg("chevron-down", 16)}</i></button>
        <button class="sel" id="ssBtn"><span id="ssL">Плеер</span><i>${svg("chevron-down", 16)}</i></button>
        <button class="sel" id="qsBtn"><span id="qsL">Качество</span><i>${svg("chevron-down", 16)}</i></button>
        <button class="nb" id="pmore" aria-label="Ещё" title="Ещё">⋯</button>
      </div>
      <div class="pmenu" id="pmenu" hidden>
        <button class="nb" id="fsBtn">${svg("expand", 20)}<span>Во весь экран</span></button>
        <button class="nb" id="openlink">${svg("external", 20)}<span>Открыть снаружи</span></button>
        <button class="nb" id="retryBtn">${svg("refresh", 20)}<span>Перезагрузить плеер</span></button>
      </div>
    </div>
    <div class="prog" id="prog" hidden><span id="ptime">0:00</span><div class="track"><i id="pfill" style="width:0%"></i></div><b id="pdur">—</b></div>
    <div class="epanel glass" id="epanel" hidden></div>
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
      <p class="dim">Озвучек: ${trs.length}${v.studio ? " · Студия: " + esc(v.studio) : ""}${v.country ? " · " + esc(v.country) : ""}</p></div></div>
    ${v.desc ? `<div class="descr" id="descr"><p id="descrTxt">${esc(v.desc)}</p><button class="btn" id="dmore" hidden>Ещё</button></div>` : ""}
    <div id="rel"></div></div>`;

  const fr = $("#fr"), pmsg = $("#pmsg"), ts = $("#ts"), ss = $("#ss"), qs = $("#qs"), skip = $("#skip"), skipf = $("#skipf");
  const epanel = $("#epanel"), epick = $("#epick"), eplab = $("#eplab");
  const sb = $("#stbtn"), fb = $("#favbtn"), sm = $("#stmenu");
  const tapx = $("#tapx"), spd = $("#spd"), fsb = $("#fsBtn");
  const vd = $("#vd"), pctl = $("#pctl"), pdblEl = $("#pdbl"), pbig = $("#pbig"), stageEl = $(".stage"), p2x = $("#p2x");
  const psw = $("#psw"), nextpeek = $("#nextpeek"), perr = $("#perr"), perrmsg = $("#perrmsg"), perrbtn = $("#perrbtn");
  const pbar = $("#pbar"), holder = stageEl.parentNode, progEl = $("#prog");
  const pui = $("#pui"), puiSet = $("#puiSet"), puiBot = $("#puiBot"), puiSeek = $("#puiSeek");
  const puiTitle = $("#puiTitle"), puiEpT = $("#puiEpT"), puiTrT = $("#puiTrT");
  const puiTime = $("#puiTime"), puiFil = $("#puiFil"), puiSeg = $("#puiSeg"), puiPlay = $("#puiPlay");
  const puiPrev = $("#puiPrev"), puiNext = $("#puiNext"), puiLock = $("#puiLock"), puiSkip = $("#puiSkip");
  const setQ = $("#setQ"), setS = $("#setS"), setR = $("#setR"), setK = $("#setK");
  const setQrow = puiSet.querySelector('[data-set="q"]'), setSrow = puiSet.querySelector('[data-set="s"]');
  const sheet = $("#sheet"), sheetB = $("#sheetB"), sheetT = $("#sheetT"), sheetX = $("#sheetX"), sheetbk = $("#sheetbk");
  const tsBtn = $("#tsBtn"), ssBtn = $("#ssBtn"), qsBtn = $("#qsBtn"), tsL = $("#tsL"), ssL = $("#ssL"), qsL = $("#qsL");
  qs.innerHTML = QUAL.map(q => `<option${q === quality ? " selected" : ""}>${q}</option>`).join("");
  ts.innerHTML = trs.length ? trs.map((t, i) => `<option value="${i}">${esc(t.name || ("Озвучка " + (i + 1)))}</option>`).join("") : '<option>Нет озвучек</option>';
  ts.value = String(ti);
  paintSel();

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
  let bright = 1;          // яркость «своего» плеера (жест слева)
  let pendingResume = 0;   // позиция для возврата в резервном (iframe) плеере
  let autoLock = 0;        // защита от двойного автоперехода к следующей серии
  let pre = null;          // предзагрузка следующей серии: {i, url, links, pick}
  let sheetSel = null;     // <select>, для которого открыта шторка выбора
  let locked = false;      // замок блокировки управления поверх видео

  // ---------------------- интерфейс поверх видео (только свой плеер) -------
  // В своём (HLS) плеере управление вынесено в собственный оверлей #pui:
  // сверху — назад/название/пилюли серии и озвучки/шестерёнка/замок, по центру —
  // перемотка серий и пауза, снизу — полоса прогресса, время, PiP и фулскрин.
  // Прежнее меню под плеером (серии, озвучка, источник, качество — #pbar)
  // в этом режиме скрыто, но сами <select> и их обработчики остаются в DOM —
  // новый интерфейс лишь вызывает те же штатные действия. Для iframe-плеера
  // (Kodik и пр.) оверлея нет — меню остаётся под плеером, как было.
  function ownLayout(on){
    if (on){
      if (epanel.parentNode !== stageEl) stageEl.appendChild(epanel);
      epanel.classList.add("ovl");
      pbar.style.display = "none";     // меню ушло в оверлей плеера — под ним не дублируем
      pui.hidden = false;
      stageEl.classList.add("hasmenu");
    } else {
      closeSheet(); closePanel(); closeSet();
      pbar.style.display = ""; epanel.classList.remove("ovl");
      pui.hidden = true; pui.classList.remove("hide", "locked");
      locked = false;
      stageEl.classList.remove("hasmenu");
      stageEl.style.removeProperty("--pctlh"); stageEl.style.removeProperty("--cth");
      if (epanel.parentNode !== holder) holder.insertBefore(epanel, progEl ? progEl.nextSibling : null);
    }
  }
  // Высота нижних контролов — чтобы кнопки «Пропустить опенинг» и «Следующая
  // серия» не оказывались под новым нижним блоком оверлея.
  function measureCtl(){
    if (!ownMode) return;
    const bh = puiBot ? puiBot.getBoundingClientRect().height : 0;
    stageEl.style.setProperty("--pctlh", "0px");
    stageEl.style.setProperty("--cth", Math.round(bh + 12) + "px");
  }
  // Подписи кнопок-триггеров шторок и пилюль оверлея совпадают с текущим выбором.
  function paintSel(){
    const t = ts.options[ts.selectedIndex], s = ss.options[ss.selectedIndex], q = qs.options[qs.selectedIndex];
    tsL.textContent = t ? t.textContent : "Озвучка";
    ssL.textContent = s ? s.textContent : "Источник";
    qsL.textContent = q ? q.textContent : "Качество";
    if (puiTrT) puiTrT.textContent = tsL.textContent;
    if (puiSet && !puiSet.hidden) updateSet();
  }
  const paintBackdrop = () => { sheetbk.hidden = !ownMode || (sheet.hidden && epanel.hidden && puiSet.hidden); };
  function closeSheet(){ sheet.hidden = true; sheetSel = null; paintBackdrop(); }
  // Шторка выбора: список опций текущего <select>. По выбору пункта просто
  // меняем значение и шлём штатный change — логика смены не переписывается.
  function openSheet(sel, title){
    closePanel(); closeSet();
    sheetSel = sel;
    const opts = Array.from(sel.options);
    sheetT.textContent = title;
    sheetB.innerHTML = opts.length
      ? opts.map((o, i) => `<button class="so${i === sel.selectedIndex ? " on" : ""}" data-i="${i}">${esc(o.textContent)}</button>`).join("")
      : '<div class="msg">Список пуст</div>';
    sheet.hidden = false; paintBackdrop();
    const cur = sheetB.querySelector(".so.on"); if (cur) cur.scrollIntoView({ block: "nearest" });
    showCtl();
  }
  sheetB.onclick = e => {
    const b = e.target.closest(".so"); if (!b || !sheetSel) return;
    const s = sheetSel, i = +b.dataset.i;
    if (s.options[i]) s.selectedIndex = i;
    closeSheet(); paintSel();
    s.dispatchEvent(new Event("change"));
  };
  sheetX.onclick = () => closeSheet();
  sheetbk.onclick = () => { closeSheet(); if (!epanel.hidden) closePanel(); if (!puiSet.hidden) closeSet(); };
  tsBtn.onclick = () => openSheet(ts, "Озвучка");
  ssBtn.onclick = () => openSheet(ss, "Источник");
  qsBtn.onclick = () => openSheet(qs, "Качество");
  // любое касание меню продлевает показ контролов
  pbar.addEventListener("pointerdown", () => { if (ownMode) showCtl(); });

  // ---- меню-шестерёнка оверлея: качество, источник, скорость, пропуск опенинга
  function updateSet(){
    setQ.textContent = (qs.selectedIndex >= 0 && qs.options[qs.selectedIndex]) ? qs.options[qs.selectedIndex].textContent : quality;
    setS.textContent = (ss.selectedIndex >= 0 && ss.options[ss.selectedIndex]) ? ss.options[ss.selectedIndex].textContent : "—";
    setR.textContent = (+vd.playbackRate || 1) + "×";
    setK.textContent = ({ auto: "Авто", btn: "Кнопкой", off: "Выкл" })[S.skip || "btn"] || "Кнопкой";
    puiSkip.value = S.skip || "btn";
    setQrow.hidden = qs.options.length < 2;        // нет выбора качества — строку не показываем
    setSrow.hidden = srcs.length < 2;              // источник один — строку не показываем
  }
  function openSet(){ updateSet(); puiSet.hidden = false; paintBackdrop(); showCtl(); }
  function closeSet(){ puiSet.hidden = true; paintBackdrop(); }
  $("#puiGear").onclick = () => { if (locked) return; puiSet.hidden ? openSet() : closeSet(); };
  puiSet.onclick = e => {
    const b = e.target.closest("[data-set]"); if (!b) return;
    const k = b.dataset.set;
    if (k === "q") openSheet(qs, "Качество");
    else if (k === "s") openSheet(ss, "Источник");
    else if (k === "r") openSheet($("#pRate"), "Скорость");
    else if (k === "k") openSheet(puiSkip, "Пропуск опенинга");
  };
  puiSkip.onchange = () => { S.skip = puiSkip.value; saveS(); if (paintSel) paintSel(); updateSet(); toast("Пропуск опенинга: " + setK.textContent); };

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

  // позиция просмотра — «продолжить с места». Храним время, длительность и
  // метку изменения: {t, d, ts}. Длительность нужна, чтобы понимать, что серия
  // почти досмотрена (>95%) и её надо начать с начала. Старый формат (просто
  // число секунд) читается как {t, d:0, ts:0} и постепенно перезаписывается.
  const resKey = () => { const p = eps[idx] && eps[idx].position; return p == null ? null : v.key + "|" + p; };
  function resumeEntry(k){
    const all = store.get("hk:res") || {}, e = all[k];
    if (e == null) return null;
    return typeof e === "number" ? { t: e, d: 0, ts: 0 } : e;
  }
  function resumeSeek(){
    const k = resKey(); if (!k) return 0;
    const e = resumeEntry(k); if (!e) return 0;
    const t = +e.t || 0, d = +e.d || 0;
    if (d && t / d > 0.95) return 0;      // почти досмотрено — начинаем с начала
    return t > 3 ? t : 0;
  }
  // Сохранение позиции: не чаще раза в 5 секунд, а при паузе/закрытии — всегда.
  function saveResume(force){
    if (!curUrl) return;
    const t = ownMode ? (vd.currentTime || 0) : curTime;
    if (!t) return;
    if (!force && Date.now() - lastRes < 5000) return;
    lastRes = Date.now();
    const k = resKey(); if (!k) return;
    const d = ownMode ? (vd.duration || dur || 0) : dur;
    const all = store.get("hk:res") || {};
    all[k] = { t: Math.floor(t), d: Math.floor(d || 0), ts: Date.now() };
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
    // новый оверлей: центр, время, полоса прогресса и метка опенинга
    if (puiPlay) puiPlay.innerHTML = svg(vd.paused ? "play-fill" : "pause-fill", 32);
    if (puiTime) puiTime.textContent = fmt(cur) + " / " + (d ? fmt(d) : "—");
    if (puiFil) puiFil.style.width = d ? Math.min(100, cur / d * 100) + "%" : "0";
    const op = segments && (segments.opening || segments.skip);
    if (puiSeg){
      if (op && d && op.end > op.start){ puiSeg.style.display = "block"; puiSeg.style.left = (op.start / d * 100) + "%"; puiSeg.style.width = ((op.end - op.start) / d * 100) + "%"; }
      else puiSeg.style.display = "none";
    }
    if (puiSet && !puiSet.hidden) updateSet();
    updateNextPeek();
  }
  function showCtl(){ if (!ownMode) return; pui.classList.remove("hide"); measureCtl(); clearTimeout(ctlTimer); if (!vd.paused && !locked) hideCtlSoon(); }
  function hideCtlSoon(){
    clearTimeout(ctlTimer);
    ctlTimer = setTimeout(() => {
      if (ownMode && !vd.paused && !locked && pmsg.style.display === "none" && sheet.hidden && epanel.hidden && puiSet.hidden) pui.classList.add("hide");
    }, 3000);
  }

  // Кнопка «следующая серия» поверх видео — появляется за 20 секунд до конца.
  function updateNextPeek(){
    if (!nextpeek) return;
    const near = dur > 0 && curTime > 0 && (dur - curTime) <= 20;
    nextpeek.hidden = !(near && idx < eps.length - 1 && !locked);
  }
  // Индикатор жестов (громкость/яркость).
  function showSwipe(icon, text){
    if (!psw) return;
    psw.innerHTML = svg(icon, 16) + "<span>" + text + "</span>";
    psw.hidden = false;
    clearTimeout(psw._t); psw._t = setTimeout(() => { psw.hidden = true; }, 900);
  }
  // Яркость «своего» плеера — через CSS-фильтр (отдельной яркости экрана в вебе нет).
  function applyBright(v){ bright = v; try { vd.style.filter = "brightness(" + v + ")"; } catch(e){} }
  // Понятная ошибка потока с кнопкой повтора вместо чёрного экрана.
  function failStream(msg){
    if (!perr) return;
    perrmsg.textContent = msg || "Не удалось загрузить поток.";
    perr.hidden = false; pbig.hidden = true; nextpeek.hidden = true;
    const pb = $("#pbuf"); if (pb) pb.hidden = true;
    pui.classList.add("hide");
  }
  function retryStream(){
    if (!curUrl) return;
    perr.hidden = true; pmsg.style.display = "grid"; pmsg.textContent = "Повторная попытка…";
    loadEpisode(curUrl, vd.currentTime || curTime || 0);
  }

  function paintQualities(labels){
    const list = labels.slice().sort((a, b) => parseInt(b) - parseInt(a));
    if (!list.includes(quality)) quality = list[0] || quality;
    qs.innerHTML = list.map(l => `<option>${l}</option>`).join("");
    qs.value = quality;
    paintSel();
  }

  // Запуск разрешённого потока: hls.js (или нативный HLS в Safari).
  // at — позиция в секундах, с которой продолжить (0 — взять сохранённую).
  async function openStream(links, key, at){
    const src = links[key]; if (!src) throw new Error("нет ссылки на поток");
    await loadHls();
    if (location.hash !== here) return;
    destroyHls();
    curLinks = links;
    ownMode = true;
    perr.hidden = true;
    try { vd.pause(); } catch(e){}
    vd.hidden = false; fr.hidden = true; fr.src = "about:blank";
    stageEl.dataset.mode = "own";
    ownLayout(true);
    pctl.hidden = true; pui.classList.remove("hide", "locked"); locked = false; pbig.hidden = true; tapx.hidden = false; p2x.hidden = true;
    applyBright(bright);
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
    const rs = at > 3 ? at : resumeSeek();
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
  function toIframe(url, at){
    ownMode = false; destroyHls(); clearTimeout(ctlTimer); curLinks = {};
    perr.hidden = true; nextpeek.hidden = true;
    try { vd.pause(); } catch(e){}
    vd.hidden = true; fr.hidden = false;
    stageEl.dataset.mode = "";
    ownLayout(false);
    pctl.hidden = true; pbig.hidden = true; tapx.hidden = true;
    pmsg.style.display = "none";
    iframeRate = 1;
    pendingResume = (at > 3 ? at : resumeSeek());
    p2x.hidden = !url; p2x.classList.remove("on"); p2x.textContent = "×2";
    fr.src = url ? withQuality(url, quality) : "about:blank";
  }

  // Резолв ссылки Kodik и запуск своего плеера (с авто-откатом на iframe).
  // at — позиция, с которой продолжить (для смены качества, чтобы не сбить время).
  async function loadEpisode(url, at, cached){
    if (!useOwn()){ toIframe(url, at); return; }
    const at0 = location.hash;
    ownMode = false; destroyHls(); clearTimeout(ctlTimer); curLinks = {};
    perr.hidden = true;
    try { vd.pause(); } catch(e){}
    vd.hidden = true; fr.hidden = true; fr.src = "about:blank";
    stageEl.dataset.mode = ""; pctl.hidden = true; pui.classList.add("hide"); pbig.hidden = true; tapx.hidden = true; p2x.hidden = true;
    pmsg.textContent = "Готовим поток…"; pmsg.style.display = "grid";
    try {
      const d = cached && cached.links ? { default: cached.pick, qualities: cached.links } : await resolveStream(url);
      if (location.hash !== at0) return;
      const links = d.qualities, keys = Object.keys(links);
      if (!keys.length) throw new Error("нет доступных качеств");
      const pick = (cached && cached.pick) || keys.find(k => k === qkey(quality)) || keys.find(k => String(k) === String(d.default))
        || keys.slice().sort((a, b) => parseInt(b) - parseInt(a))[0];
      await openStream(links, pick, at || 0);
    } catch(e){
      if (location.hash !== at0) return;
      toast("Свой плеер: " + ((e && e.message) || e));
      toIframe(url, at);
    }
  }

  const watched = i => seenOf(db[v.key]).includes(i);
  // Серия считается просмотренной не при открытии, а когда дошли до конца
  // (энд серии) или почти до конца (>=90%). Так список «просмотрено» не засоряется.
  function markSeen(i){
    const d = db[v.key] || {};
    const seen = seenOf(d);
    if (seen.includes(i)) return;
    const ns = [...new Set([...seen, i])];
    noteEps(1);
    saveItem(v, { seen: ns, maxEp: Math.max(...ns) });
    if (!epanel.hidden) renderPanel();
  }
  // Предзагрузка следующей серии: заранее резолвим ссылку и греем CDN, чтобы
  // автопереход стартовал почти без паузы. Второй <video> не создаём — это грозило
  // бы двойным звуком; кэшируем только разрешённые ссылки.
  async function preloadNext(){
    if (!useOwn()) return;
    const ni = idx + 1;
    if (ni >= eps.length || (pre && pre.i === ni)) return;
    const pos = eps[ni] && eps[ni].position, at = location.hash;
    if (pos == null || !srcs[si]) return;
    try {
      const ep = (await anix.target(id, srcs[si].id, pos)).episode;
      if (!ep || !ep.url || location.hash !== at) return;
      const u = cleanPlayerUrl(ep.url);
      const d = await resolveStream(u);
      if (location.hash !== at) return;
      const keys = Object.keys(d.qualities || {});
      if (!keys.length) return;
      const pick = keys.find(k => k === qkey(quality)) || keys.find(k => String(k) === String(d.default))
        || keys.slice().sort((a, b) => parseInt(b) - parseInt(a))[0];
      pre = { i: ni, url: u, links: d.qualities, pick };
    } catch(e){}
  }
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
  // Пропуск опенинга кнопкой (автоскипа больше нет — плеер сам ничего не
  // перематывает). Отрезок опенинга отдаёт сам Anixart для каждой серии:
  // обычно segments.opening = {start, end, title, is_skippable}, но для части
  // источников (Kodik) он приходит как segments.skip = {start, end, ...}.
  // Берём тот, что есть. Кнопка «Пропустить опенинг» показывается, пока время
  // внутри отрезка; если отрезок неизвестен (или не отмечается как пропускаемый)
  // — кнопку не показываем вообще. Работает и в своём плеере, и в резервном
  // (seekTo умеет оба).
  let autoSkipAt = 0;
  function updateSkip(){
    if (locked){ skip.hidden = true; return; }
    const op = segments && (segments.opening || segments.skip);
    const mode = S.skip || "btn";
    const inside = op && op.is_skippable !== false && curTime >= op.start && curTime < op.end;
    if (inside && mode === "auto" && autoSkipAt !== op.end){
      autoSkipAt = op.end; skip.hidden = true; skip.dataset.seek = ""; seekTo(op.end); return;
    }
    if (inside && mode === "btn"){
      skip.textContent = "Пропустить опенинг"; skip.dataset.seek = op.end; skip.hidden = false; return;
    }
    skip.hidden = true; skip.dataset.seek = "";
  }
  skip.onclick = () => { const t = +skip.dataset.seek || 0; skip.hidden = true; if (t > 0) seekTo(t); };

  // Функция 5: «Пропустить филлер». Anixart помечает часть серий полем is_filler.
  // Кнопку показываем, только когда для текущей серии признак есть и он true —
  // ничего не выдумываем. Нажатие ведёт к следующей не-филлер серии.
  let curFiller = false;
  function updateFiller(){ if (skipf) skipf.hidden = !curFiller || locked; }
  if (skipf) skipf.onclick = () => {
    let n = idx + 1;
    while (n < eps.length && eps[n] && eps[n].is_filler === true) n++;
    if (n < eps.length) play(n);
    else if (idx + 1 < eps.length) play(idx + 1);
    else toast("Серии закончились");
  };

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
  // короткий тап — пауза/продолжить, удержание — ускорение ×2, двойной тап —
  // ±10с, свайп вверх/вниз: слева — яркость, справа — громкость. Кнопки панели
  // лежат выше оверлея и перехватывают свои тапы, а скролл страницы вне плеера
  // жесты не затрагивают (оверлей покрывает только область видео).
  let holdTimer = 0, holding = false, lastTap = 0, tapTimer = 0, tapStartX = 0, ctlWasHidden = false;
  let swipe = null;   // текущий жест {x, y, h, side, startVol, startBright, active}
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
    if (!ownMode || !curUrl || locked) return;
    ctlWasHidden = pui.classList.contains("hide");
    showCtl();
    try { tapx.setPointerCapture(e.pointerId); } catch(_){}
    tapStartX = e.clientX;
    const r = tapx.getBoundingClientRect();
    swipe = { x: e.clientX, y: e.clientY, h: r.height || 1, side: e.clientX < r.width / 2 ? "L" : "R",
      startVol: vd.muted ? 0 : vd.volume, startBright: bright, active: false };
    clearTimeout(holdTimer); holdTimer = 0;
    holdTimer = setTimeout(() => { if (!swipe || !swipe.active){ holding = true; setRate(2); spd.hidden = false; } }, 260);
  });
  tapx.addEventListener("pointermove", e => {
    if (!ownMode || locked || !swipe) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    if (!swipe.active){
      if (Math.abs(dy) < 12) return;                              // ещё не жест
      if (Math.abs(dx) > Math.abs(dy)){ swipe = null; return; }     // горизонталь — не наш жест
      swipe.active = true; clearTimeout(holdTimer); holdTimer = 0; holding = false; spd.hidden = true;
    }
    if (swipe.side === "R"){
      const v = Math.max(0, Math.min(1, swipe.startVol - dy / swipe.h));
      vd.volume = v; vd.muted = v === 0;
      showSwipe(v === 0 ? "volume-x" : "volume", Math.round(v * 100) + "%");
    } else {
      const b = Math.max(0.2, Math.min(1.6, swipe.startBright - dy / swipe.h));
      applyBright(b);
      showSwipe("sun", Math.round(b * 100) + "%");
    }
  });
  tapx.addEventListener("pointerup", e => {
    if (!ownMode || locked) return;
    const wasSwipe = swipe && swipe.active;
    swipe = null;
    if (wasSwipe){ clearTimeout(holdTimer); holdTimer = 0; paintCtl(); showCtl(); return; }
    if (holding){ endHold(); return; }
    clearTimeout(holdTimer); holdTimer = 0;
    const now = Date.now();
    // окно двойного тапа меньше задержки одиночного — иначе пауза успевала бы
    // сработать до распознавания двойного тапа (перемотка + пауза сразу)
    if (now - lastTap < 260){
      clearTimeout(tapTimer); lastTap = 0;
      const left = (e.clientX || tapStartX) < tapx.getBoundingClientRect().width / 2;
      dbl(left ? -10 : 10);
      return;
    }
    // панель была скрыта — тап лишь показывает её, не ставя паузу
    if (ctlWasHidden){ lastTap = 0; showCtl(); return; }
    lastTap = now;
    tapTimer = setTimeout(() => { togglePlay(); showCtl(); }, 280);
  });
  tapx.addEventListener("pointercancel", () => { swipe = null; endHold(); });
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
  const pipBtn = $("#pPip");
  const pipOK = (("pictureInPictureEnabled" in document) && document.pictureInPictureEnabled)
    || typeof vd.requestPictureInPicture === "function" || typeof vd.webkitSetPresentationMode === "function";
  if (!pipOK) pipBtn.hidden = true;      // браузер не умеет — кнопку просто не показываем
  pipBtn.onclick = async () => {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (vd.requestPictureInPicture) await vd.requestPictureInPicture();
      else if (vd.webkitSetPresentationMode) vd.webkitSetPresentationMode("picture-in-picture");
    } catch(e){}
  };
  $("#pFull").onclick = () => fullscreen(stageEl);
  fsb.onclick = () => fullscreen(stageEl);
  nextpeek.onclick = () => play(idx + 1);
  perrbtn.onclick = retryStream;

  // ---- оверлей поверх видео ------------------------------------------------
  // Кнопки оверлея переиспользуют те же штатные обработчики, что и раньше —
  // логика переключения серий/озвучки/качества/источника не переписывается.
  $("#puiPrev").onclick = () => { if (!locked) play(idx - 1); };
  $("#puiNext").onclick = () => { if (!locked) play(idx + 1); };
  $("#puiPlay").onclick = () => { if (!locked){ togglePlay(); showCtl(); } };
  $("#puiPip").onclick = () => { if (!locked) pipBtn.click(); };
  $("#puiFull").onclick = () => { if (!locked) $("#pFull").click(); };
  $("#puiBack").onclick = () => { if (locked) return; if (history.length > 1) history.back(); else location.hash = "#/"; };
  if (!pipOK) $("#puiPip").hidden = true;   // браузер не умеет PiP — прячем и в оверлее
  // пилюли: серия — существующая панель серий, озвучка — существующая шторка
  $("#puiEp").onclick = () => { if (!locked){ closeSet(); epanel.hidden ? openPanel() : closePanel(); } };
  $("#puiTr").onclick = () => { if (!locked) openSheet(ts, "Озвучка"); };
  puiTitle.textContent = v.title;
  // Замок блокировки: прячет всё управление, оставляя только сам замок; жесты
  // (тап, удержание ×2, свайпы, двойной тап) в этом состоянии не срабатывают.
  function applyLock(){
    pui.classList.toggle("locked", locked);
    pui.classList.remove("hide");
    puiLock.innerHTML = svg(locked ? "unlock" : "lock", 20);
    puiLock.setAttribute("aria-label", locked ? "Разблокировать управление" : "Заблокировать управление");
    if (locked){
      clearTimeout(ctlTimer);
      closeSet(); closeSheet(); if (!epanel.hidden) closePanel();
      spd.hidden = true; skip.hidden = true; if (skipf) skipf.hidden = true; nextpeek.hidden = true;
    } else {
      updateSkip(); updateNextPeek(); updateFiller(); showCtl();
    }
  }
  puiLock.onclick = () => { locked = !locked; applyLock(); };
  // полоса прогресса оверлея: клик и перетаскивание (та же перемотка seekTo)
  {
    const ratioAt = x => { const r = puiSeek.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / (r.width || 1))); };
    let pd = false;
    puiSeek.addEventListener("pointerdown", e => { if (!ownMode || !dur || locked) return; pd = true; try { puiSeek.setPointerCapture(e.pointerId); } catch(_){} curTime = ratioAt(e.clientX) * dur; paintCtl(); });
    puiSeek.addEventListener("pointermove", e => { if (pd && dur){ curTime = ratioAt(e.clientX) * dur; paintCtl(); } });
    puiSeek.addEventListener("pointerup", e => { if (!pd) return; pd = false; if (dur) seekTo(ratioAt(e.clientX) * dur); });
    puiSeek.addEventListener("pointercancel", () => { pd = false; });
  }

  // Меню «⋯»: внутри лежат те же кнопки-иконки (полный экран, открыть снаружи,
  // перезагрузить плеер) — id и обработчики у них не менялись. Меню закрывается
  // после выбора пункта и по нажатию вне его.
  const pmore = $("#pmore"), pmenu = $("#pmenu");
  const closeMenu = () => { if (pmenu) pmenu.hidden = true; };
  const onDocDown = e => { if (pmenu && !pmenu.hidden && !pmenu.contains(e.target) && !pmore.contains(e.target)) closeMenu(); };
  if (pmore && pmenu){
    pmore.onclick = e => { e.stopPropagation(); pmenu.hidden = !pmenu.hidden; };
    pmenu.onclick = e => { if (e.target.closest("button")) closeMenu(); };
    document.addEventListener("pointerdown", onDocDown);
  }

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
  vd.addEventListener("loadedmetadata", () => { dur = vd.duration || dur; perr.hidden = true; paintCtl(); });
  const pbuf = $("#pbuf");
  vd.addEventListener("waiting", () => { if (pbuf) pbuf.hidden = false; });
  vd.addEventListener("stalled", () => { if (pbuf) pbuf.hidden = false; });
  vd.addEventListener("playing", () => { if (pbuf) pbuf.hidden = true; perr.hidden = true; });
  vd.addEventListener("canplay", () => { if (pbuf) pbuf.hidden = true; });
  vd.addEventListener("seeked", () => { if (pbuf) pbuf.hidden = true; });
  vd.addEventListener("timeupdate", () => {
    if (!ownMode) return;
    curTime = vd.currentTime; if (vd.duration) dur = vd.duration;
    paintCtl(); updateSkip();
    if (dur && curTime / dur >= 0.9) markSeen(idx);
    if (Date.now() - lastRes > 5000) saveResume();
    if (idx < eps.length - 1 && dur && (dur - curTime) <= 30) preloadNext();
  });
  vd.addEventListener("play", () => { playing = true; paintCtl(); hideCtlSoon(); });
  vd.addEventListener("pause", () => { playing = false; paintCtl(); showCtl(); saveResume(true); });
  vd.addEventListener("volumechange", paintCtl);
  vd.addEventListener("ratechange", paintCtl);
  vd.addEventListener("error", () => { if (ownMode && curUrl) failStream("Не удалось воспроизвести поток."); });
  // защита от двойного срабатывания автоперехода (энд и message могут прийти разом)
  const nextEp = () => { if (autoplayOn && idx < eps.length - 1 && Date.now() - autoLock > 1500){ autoLock = Date.now(); play(idx + 1); } };
  vd.addEventListener("ended", () => { playing = false; paintCtl(); markSeen(idx); saveResume(true); nextEp(); });
  // контролы всплывают от движения мыши, но не мешают активному свайпу-жесту
  stageEl.addEventListener("pointermove", () => { if (locked) return; if (!swipe || !swipe.active) showCtl(); });

  // смена ориентации/размера и вход-выход из полного экрана не должны ломать панель
  const onFsChange = () => { paintCtl(); showCtl(); measureCtl(); };
  document.addEventListener("fullscreenchange", onFsChange);
  document.addEventListener("webkitfullscreenchange", onFsChange);
  window.addEventListener("orientationchange", onFsChange);
  window.addEventListener("resize", measureCtl);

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
  function openPanel(){ closeSheet(); renderPanel(); epanel.hidden = false; epick.classList.add("open"); paintBackdrop(); showCtl(); }
  function closePanel(){ epanel.hidden = true; epick.classList.remove("open"); paintBackdrop(); }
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
    // оверлей поверх видео
    if (puiEpT) puiEpT.textContent = eps.length ? epName(idx) : "Нет серий";
    if (puiTrT) puiTrT.textContent = tsL.textContent;
    if (puiPrev) puiPrev.disabled = idx <= 0;
    if (puiNext) puiNext.disabled = idx >= eps.length - 1;
    if (!epanel.hidden) renderPanel();
  }

  function updOpen(){
    const b = $("#openlink");
    if (b){ b.disabled = !curUrl; b.hidden = !curUrl; }
  }

  async function play(i, noFallback){
    if (i < 0 || i >= eps.length) return;
    idx = i;
    pmsg.textContent = "Загрузка серии…"; pmsg.style.display = "grid"; skip.hidden = true; skipf.hidden = true; curFiller = false;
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
    segments = ep.segments || null; autoSkipAt = 0;
    curFiller = ep.is_filler === true; updateFiller();   // кнопка «Пропустить филлер»
    curUrl = cleanPlayerUrl(ep.url); curTime = 0; dur = 0; paintProg();
    updOpen();
    // если ссылка этой серии уже предзагружена — стартуем сразу по кэшу
    const cached = (pre && pre.i === i && pre.url === curUrl) ? pre : null;
    if (cached) pre = null;
    await loadEpisode(curUrl, 0, cached);
    if (location.hash !== here) return;
    // Серию НЕ отмечаем просмотренной при открытии — только когда дойдём до конца
    // (см. markSeen). Здесь лишь фиксируем, что это текущая серия и её качество.
    saveItem(v, {ep: i, pos: eps[i].position, q: quality});
    logView(v.key, v.title, epName(i));
    sync(); skip.hidden = true;   // метки применит updateSkip по ходу времени
    // Функция 7: график настроения под плеером — по текущей серии
    if (typeof moodUI === "function") moodUI(v);
  }

  async function loadSources(){
    srcs = []; si = 0; pre = null;
    if (trs[ti]) { try { srcs = ((await anix.sources(id, trs[ti].id)).sources) || []; } catch(e){} }
    if (location.hash !== here) return;
    ss.innerHTML = srcs.length ? srcs.map((s, i) => `<option value="${i}">${esc(s.name || "Источник")}</option>`).join("") : '<option>Нет источника</option>';
    ss.value = "0";
    paintSel();
  }
  async function loadEps(){
    eps = []; pre = null;
    if (trs[ti] && srcs[si]) { try { eps = (((await anix.episodes(id, trs[ti].id, srcs[si].id)).episodes) || []).slice().sort((a, b) => a.position - b.position); } catch(e){} }
    if (location.hash !== here) return;
  }

  $("#prev").onclick = () => play(idx - 1);
  $("#next").onclick = () => play(idx + 1);
  ts.onchange = async e => {
    ti = +e.target.value; closePanel();
    saveItem(v, {voice: trs[ti] ? trs[ti].id : null, voiceName: trs[ti] ? (trs[ti].name || null) : null});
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
    const at = ownMode ? (vd.currentTime || curTime || 0) : curTime || 0;
    // свой плеер: если качество уже разрешено — переключаем без повторного резолва
    if (ownMode && curLinks[qkey(quality)]){
      openStream(curLinks, qkey(quality), at).catch(e => { toast("Свой плеер: " + ((e && e.message) || e)); toIframe(curUrl, at); });
      return;
    }
    if (curUrl && pmsg.style.display === "none"){
      // смена качества НЕ должна сбрасывать время — передаём текущую позицию
      if (useOwn()) loadEpisode(curUrl, at);
      else fr.src = withQuality(curUrl, quality);
    }
  };
  $("#openlink").onclick = () => { if (curUrl) window.open(curUrl, "_blank", "noopener"); };
  $("#retryBtn").onclick = () => {
    if (!curUrl) return;
    const at = ownMode ? (vd.currentTime || curTime || 0) : curTime || 0;
    if (useOwn()) loadEpisode(curUrl, at);
    else { pmsg.style.display = "none"; fr.src = withQuality(curUrl, quality) + (curUrl.includes("?") ? "&" : "?") + "r=" + Date.now(); }
  };

  const onMsg = e => {
    if (!/kodik/i.test(e.origin || "")) return;
    const d = e.data, k = typeof d === "string" ? d : (d && (d.key || d.type));
    if (k === "kodik_player_video_ended"){
      markSeen(idx); saveResume(true);
      if (autoplayOn && idx < eps.length - 1 && Date.now() - autoLock > 1500){ autoLock = Date.now(); play(idx + 1); }
    }
    else if (k === "kodik_player_duration_update"){
      dur = +(d && (d.value ?? d.duration)) || 0;
      // вернуть позицию в резервном плеере можно только когда длительность известна
      if (pendingResume > 3 && dur > pendingResume + 5){ const r = pendingResume; pendingResume = 0; seekTo(r); }
      paintProg();
    }
    else if (k === "kodik_player_play" || k === "kodik_player_video_started"){ playing = true; if (iframeRate === 2) sendApi("speed", { speed: 2 }); }
    else if (k === "kodik_player_pause"){ playing = false; saveResume(true); }
    else if (k === "kodik_player_seek"){ const v = +(d && d.value); seekAt = 0; if (Number.isFinite(v)) curTime = v; paintProg(); }
    else if (k === "kodik_player_time_update"){
      const t = +(d && (d.value ?? d.time)) || 0;
      // пока перемотка применяется, полоса не должна отпрыгивать на старое время
      if (seekAt && Date.now() - seekAt < 2500 && Math.abs(t - curTime) > 4) return;
      seekAt = 0; curTime = t; paintProg(); updateSkip(); updateNextPeek();
      if (dur && curTime / dur >= 0.9) markSeen(idx);
      if (Date.now() - lastRes > 5000) saveResume();
    }
  };
  window.addEventListener("message", onMsg);
  const onHide = () => { if (document.hidden) saveResume(true); };
  const onPageHide = () => saveResume(true);
  document.addEventListener("visibilitychange", onHide);
  window.addEventListener("pagehide", onPageHide);
  // Горячие клавиши ПК-режима (в телефонном и планшетном режимах не активны, чтобы
  // не мешать): пробел — пауза, ←/→ — ±10 с, ↑/↓ — громкость, F — полный экран,
  // M — без звука. Учитывают настройку «Горячие клавиши» и не срабатывают в полях.
  const isPc = () => document.documentElement.dataset.lay === "pc";
  const onKey = e => {
    if (!isPc() || S.keys === "0") return;
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = vd.currentTime || curTime || 0;
    if (e.key === " " || e.key === "Spacebar"){ e.preventDefault(); togglePlay(); }
    else if (e.key === "ArrowRight"){ e.preventDefault(); seekTo(t + 10); }
    else if (e.key === "ArrowLeft"){ e.preventDefault(); seekTo(t - 10); }
    else if (e.key === "ArrowUp"){ e.preventDefault(); vd.muted = false; vd.volume = Math.min(1, (vd.volume || 0) + 0.1); }
    else if (e.key === "ArrowDown"){ e.preventDefault(); vd.volume = Math.max(0, (vd.volume || 0) - 0.1); if (!vd.volume) vd.muted = true; }
    else if (e.key === "f" || e.key === "F" || e.key === "а" || e.key === "А"){ e.preventDefault(); fullscreen(stageEl); }
    else if (e.key === "m" || e.key === "M" || e.key === "ь" || e.key === "Ь"){ e.preventDefault(); vd.muted = !vd.muted; }
  };
  addEventListener("keydown", onKey);

  cleanup = () => {
    window.removeEventListener("message", onMsg);
    window.removeEventListener("keydown", onKey);
    document.removeEventListener("visibilitychange", onHide);
    document.removeEventListener("pointerdown", onDocDown);
    window.removeEventListener("pagehide", onPageHide);
    document.removeEventListener("fullscreenchange", onFsChange);
    document.removeEventListener("webkitfullscreenchange", onFsChange);
    window.removeEventListener("orientationchange", onFsChange);
    window.removeEventListener("resize", measureCtl);
    saveResume(true);
    clearTimeout(ctlTimer); clearTimeout(holdTimer); clearTimeout(tapTimer);
    clearTimeout(seekResume); clearTimeout(pdblEl._t); clearTimeout(psw._t);
    destroyHls();
    // гасим старый поток, чтобы не осталось двойного звука и утечек
    try { vd.pause(); } catch(e){}
    try { vd.removeAttribute("src"); vd.load(); } catch(e){}
    fr.src = "about:blank";
  };

  saveItem(v, {genres: v.genres});
  // имя выбранной озвучки — новое поле voiceName (старое voice не трогаем),
  // нужно для «любимой озвучки» в Anifreex Wrapped
  if (trs[ti]) saveItem(v, {voiceName: trs[ti].name || null});
  paintStatus(); sync(); updOpen();
  $("#myr").value = (db[v.key] || {}).rating || ""; $("#mynote").value = (db[v.key] || {}).note || "";
  $("#myr").onchange = e => { saveItem(v, {rating: +e.target.value || null, ratedAt: Date.now()}); toast("Оценка сохранена"); };
  $("#mynote").onchange = e => { saveItem(v, {note: e.target.value.trim()}); toast("Заметка сохранена"); };
  // Описание: показываем первые 4 строки; кнопку «Ещё» — только если текст не поместился целиком
  const dmore = $("#dmore"), descr = $("#descr"), dtx = $("#descrTxt");
  if (dmore && dtx){
    requestAnimationFrame(() => { if (dtx.scrollHeight > dtx.clientHeight + 2) dmore.hidden = false; });
    dmore.onclick = () => { const open = descr.classList.toggle("open"); dmore.textContent = open ? "Свернуть" : "Ещё"; };
  }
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

// Маленькая карточка для лент «Другие части» и «Похожее»: обложка, название в две
// строки с обрезкой, под ним год и тип. Клик ведёт на страницу тайтла, как раньше.
const relCard = o => `<a class="rcard" href="#/release/${esc(o.key)}"><div class="rp">${posterImg(o.posterUrl)}</div><div class="rt">${esc(o.title)}</div><div class="rs">${[o.year, o.kind].filter(Boolean).map(x => esc(String(x))).join(" · ")}</div></a>`;

async function loadRelated(rel){
  const host = $("#rel"); if (!host) return;
  const here = location.hash;
  const cur = String(rel.id);
  const base = baseTitle(rel.title_ru || rel.title_original || "");
  const all = dedupe([...(rel.related_releases || []), ...(rel.recommended_releases || [])].map(relVM)).filter(x => x.key !== cur);
  const parts = all.filter(x => sameFran(base, x.title)).sort((a, b) => (+a.year || 0) - (+b.year || 0));
  const sim = all.filter(x => !parts.includes(x));
  if (location.hash !== here) return;
  host.innerHTML = (parts.length ? `<h2>Другие части</h2><div class="rrow">${parts.map(relCard).join("")}</div>` : "")
    + (sim.length ? `<h2>Похожее</h2><div class="rrow">${sim.map(relCard).join("")}</div>` : "");
}
