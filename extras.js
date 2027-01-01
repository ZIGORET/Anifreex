"use strict";
// ==========================================================================
// extras.js — дополнительные функции anifreex. Подключается последним перед
// app.js и ничего не переопределяет в существующих модулях: он лишь добавляет
// новое и вызывает свои функции из уже существующих точек (плашка «Мои итоги»,
// страница тайтла, главная).
//
// Все данные пользователя остаются в прежних местах: списки и прогресс — в
// hk:db, история — в hk:log. Новые данные добавляются ТОЛЬКО новыми полями
// внутри существующих записей (voiceName, mood) и потому автоматически
// попадают в синхронизацию по коду и в экспорт/импорт. Формат старых полей не
// меняется. Чистый JS без import/export и без внешних библиотек.
// ==========================================================================
(function () {

  // ---------------------------------- общий помощник -----------------------
  // Модальное окно поверх страницы. Используем уже существующий контейнер
  // #quick (как в «Быстрых действиях»), только наполняем его своим содержимым.
  function anxModal(html) {
    let sh = $("#quick");
    if (!sh) { sh = document.createElement("div"); sh.id = "quick"; document.body.appendChild(sh); }
    sh.innerHTML = '<div class="qs scroll">' + html + "</div>";
    sh.hidden = false;
    sh.onclick = function (e) {
      // закрываем по фону, по кнопке «Закрыть» и при переходе по внутренней ссылке
      if (e.target === sh || e.target.closest("[data-x]") || e.target.closest('a[href^="#/"]')) sh.hidden = true;
    };
    return sh;
  }

  // ==================================================================
  // Функция 1. Anifreex Wrapped — итоги по кнопке «Мои итоги»
  // ==================================================================

  // время суток по часу
  const dayPart = h => h < 5 ? "ночью" : h < 12 ? "утром" : h < 18 ? "днём" : "вечером";

  // Слово-склонение БЕЗ числа. Существующий plur() (storage.js) возвращает
  // «n слово», но в Wrapped число уже показано отдельно — иначе оно задваивалось
  // («2 2 серии», «~1 1 час»). Здесь — только правильная форма слова.
  const plurWord = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; };

  // обрезаем длинный текст под ширину холста
  function fitText(g, text, max) {
    text = String(text == null ? "" : text);
    if (g.measureText(text).width <= max) return text;
    let s = text;
    while (s.length > 1 && g.measureText(s + "…").width > max) s = s.slice(0, -1);
    return s + "…";
  }

  // Рисуем итоги на canvas и отдаём PNG. Без внешних библиотек и без картинок
  // с чужих доменов (иначе canvas «портится» политикой CORS) — только текст.
  function wrappedPng(D) {
    const W = 1080, H = 1350, c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d");
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, "#141034"); gr.addColorStop(.55, "#3a1030"); gr.addColorStop(1, "#0a0c16");
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 120; i++) {
      g.globalAlpha = Math.random() * .7 + .1; g.fillStyle = "#fff";
      g.beginPath(); g.arc(Math.random() * W, Math.random() * H, Math.random() * 2 + .5, 0, 7); g.fill();
    }
    g.globalAlpha = 1; g.textAlign = "center";
    g.fillStyle = "#fff"; g.font = "800 62px 'Unbounded',system-ui,sans-serif";
    g.fillText("Anifreex Wrapped", W / 2, 150);
    g.fillStyle = "#c9c5da"; g.font = "500 34px 'Onest',system-ui,sans-serif";
    g.fillText(D.label, W / 2, 205);
    g.fillStyle = "#ff7a8a"; g.font = "800 170px 'Unbounded',system-ui,sans-serif";
    g.fillText(String(D.epsCount), W / 2, 420);
    g.fillStyle = "#fff"; g.font = "600 38px 'Onest',system-ui,sans-serif";
    g.fillText(plurWord(D.epsCount, "серия", "серии", "серий") + " · ~" + D.hours + " ч", W / 2, 478);
    const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
    const rows = [
      ["Любимый жанр", cap(D.genre)],
      ["Любимая озвучка", D.voice],
      ["Средняя оценка", D.avg ? D.avg.toFixed(1) + " / 10" : ""],
      ["Любимое время суток", cap(D.part)],
      ["Лучший тайтл", D.top1]
    ];
    let y = 610;
    for (const r of rows) {
      g.fillStyle = "#8f95b8"; g.font = "500 30px 'Onest',system-ui,sans-serif";
      g.fillText(r[0], W / 2, y);
      g.fillStyle = "#fff"; g.font = "700 42px 'Unbounded',system-ui,sans-serif";
      g.fillText(fitText(g, r[1] || "—", W - 120), W / 2, y + 52);
      y += 132;
    }
    g.fillStyle = "#6b6985"; g.font = "500 26px 'Onest',system-ui,sans-serif";
    g.fillText("anifreex", W / 2, H - 50);
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png"); a.download = "anifreex-wrapped.png"; a.click();
  }

  // Сами итоги. Считаем из существующих данных: за текущий год — по истории
  // (hk:log), если за год записей нет — за всё время, с соответствующей подписью.
  function anxWrapped() {
    const log = store.get("hk:log") || [];
    const all = Object.values(db);
    const y = new Date().getFullYear();
    const logsY = log.filter(x => x && x.ts && new Date(x.ts).getFullYear() === y);
    const useYear = logsY.length > 0;
    const scopeLog = useYear ? logsY : log;
    const label = useYear ? ("за " + y + " год") : "за всё время";

    const epsAll = all.reduce((n, d) => n + seenOf(d).length, 0);
    const epsCount = useYear ? logsY.length : epsAll;
    const hours = Math.round(epsCount * 24 / 60);

    // топ-5 тайтлов по числу серий
    let top;
    if (useYear) {
      const cnt = {};
      logsY.forEach(x => { if (x.k) cnt[x.k] = (cnt[x.k] || 0) + 1; });
      top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => ({ d: db[k] || {}, k: k, n: n }));
    } else {
      top = all.filter(d => seenOf(d).length).sort((a, b) => seenOf(b).length - seenOf(a).length).slice(0, 5)
        .map(d => ({ d: d, k: d.key, n: seenOf(d).length }));
    }
    top = top.filter(t => t.d && (t.d.title || t.d.posterUrl));

    // любимый жанр (взвешенно по числу просмотренных серий)
    const gen = {};
    all.forEach(d => { const w = Math.max(1, seenOf(d).length); (d.genres || []).forEach(g => gen[g] = (gen[g] || 0) + w); });
    const favGenre = (Object.entries(gen).sort((a, b) => b[1] - a[1])[0] || [])[0] || "";

    // любимая озвучка — из нового поля voiceName; у старых записей его нет
    const voc = {};
    all.forEach(d => { if (d.voiceName) { const w = Math.max(1, seenOf(d).length); voc[d.voiceName] = (voc[d.voiceName] || 0) + w; } });
    const favVoice = (Object.entries(voc).sort((a, b) => b[1] - a[1])[0] || [])[0] || "";

    // средняя оценка
    const rated = all.filter(d => d.rating);
    const avg = rated.length ? (rated.reduce((n, d) => n + (+d.rating || 0), 0) / rated.length) : 0;

    // любимое время суток по истории
    const parts = { "ночью": 0, "утром": 0, "днём": 0, "вечером": 0 };
    scopeLog.forEach(x => { if (x && x.ts) parts[dayPart(new Date(x.ts).getHours())]++; });
    const favPart = (Object.entries(parts).sort((a, b) => b[1] - a[1])[0] || [])[0] || "";

    const hasData = epsCount > 0 || all.length > 0;
    const tRow = (t, i) => '<a class="wr-top" href="#/release/' + esc(t.k) + '"><span class="wr-no">' + (i + 1) + "</span>"
      + posterImg(t.d && t.d.posterUrl) + "<div><b>" + esc((t.d && t.d.title) || "Без названия") + "</b><small>"
      + plur(t.n, "серия", "серии", "серий") + "</small></div></a>";

    anxModal(
      '<div class="wr-head"><b>' + svg("sparkles", 22) + " Anifreex Wrapped</b><small>" + esc(label) + "</small></div>"
      + '<div class="wr-hero"><b>' + epsCount + "</b><span>" + plurWord(epsCount, "серия", "серии", "серий") + " · ~" + hours + " " + plurWord(hours, "час", "часа", "часов") + "</span><small>Время примерное: считаем примерно по 24 минуты на серию</small></div>"
      + (top.length ? '<div class="wr-block"><h3>Топ-5 тайтлов</h3><div class="wr-tops">' + top.map(tRow).join("") + "</div></div>" : "")
      + '<div class="wr-grid">'
      + '<div class="wr-cell"><small>Любимый жанр</small><b>' + (favGenre ? esc(favGenre) : '<span class="dim">мало данных</span>') + "</b></div>"
      + '<div class="wr-cell"><small>Любимая озвучка</small><b>' + (favVoice ? esc(favVoice) : '<span class="dim">пока нет данных</span>') + "</b></div>"
      + '<div class="wr-cell"><small>Средняя оценка</small><b>' + (avg ? avg.toFixed(1) + " / 10" : '<span class="dim">нет оценок</span>') + "</b></div>"
      + '<div class="wr-cell"><small>Любимое время суток</small><b>' + (favPart ? esc(favPart) : '<span class="dim">нет данных</span>') + "</b></div>"
      + "</div>"
      + (!hasData ? '<div class="msg">Данных пока мало. Смотрите серии и добавляйте тайтлы — итоги появятся.</div>' : "")
      + '<div class="chips" style="margin-top:6px"><button class="btn pri" id="wdSave">' + svg("share", 16) + " Скачать картинкой</button><button class=\"btn\" id=\"wdShare\">Поделиться</button><button class=\"btn\" data-x=\"1\">Закрыть</button></div>"
    );

    const shareText = "Мои итоги anifreex " + label + ": " + epsCount + " " + plurWord(epsCount, "серия", "серии", "серий") + " (~" + hours + " " + plurWord(hours, "час", "часа", "часов") + "). Любимый жанр: "
      + (favGenre || "—") + ". Средняя оценка: " + (avg ? avg.toFixed(1) : "—") + ".";
    $("#wdShare").onclick = function () {
      if (navigator.share) { navigator.share({ title: "Anifreex Wrapped", text: shareText, url: location.origin + location.pathname }).catch(function () {}); return; }
      if (navigator.clipboard) navigator.clipboard.writeText(shareText).then(function () { toast("Скопировано"); }).catch(function () { window.prompt("Скопируйте:", shareText); });
      else window.prompt("Скопируйте:", shareText);
    };
    $("#wdSave").onclick = function () {
      wrappedPng({
        label: label, epsCount: epsCount, hours: hours, genre: favGenre, voice: favVoice,
        avg: avg, part: favPart, top1: top[0] ? ((top[0].d && top[0].d.title) || "") : ""
      });
    };
  }

  // ==================================================================
  // Функция 2. Плашка Нового года: динамический текст + салют
  // ==================================================================
  let nyTimerId = 0, nyMidId = 0;

  // Обновляет текст плашки #ny без перезагрузки и планирует следующий тик.
  // Сам баннер создаётся существующим nyApply() в app.js; там же он вызывается.
  function nyTick() {
    clearTimeout(nyTimerId);
    const ban = $("#ny");
    if (!ban) return;
    const now = new Date();
    const page = (location.hash.split("/")[1] || "home");
    const onPage = (page === "home" || page === "");
    const on = S.newyear !== false;
    const m = now.getMonth(), day = now.getDate();
    const span = ban.querySelector("span") || ban.firstElementChild;
    const jan1 = new Date(now.getFullYear() + 1, 0, 1, 0, 0, 0);
    let html = "", hidden = false, wait = 60000;

    if (m === 11 && day === 31) {
      const ms = jan1 - now;
      if (ms >= 3600000) {
        const h = Math.floor(ms / 3600000), mi = Math.floor(ms % 3600000 / 60000);
        html = "До Нового года " + h + " ч " + mi + " мин"; wait = 60000;
      } else if (ms >= 60000) {
        html = "До Нового года " + Math.floor(ms / 60000) + " мин"; wait = 1000;
      } else {
        html = "До Нового года " + Math.max(0, Math.floor(ms / 1000)) + " сек"; wait = 1000;
      }
      html = svg("tree", 20) + " " + html;
    } else if (m === 11) {
      const left = Math.ceil((jan1 - now) / 864e5);
      html = svg("tree", 20) + " До Нового года " + plur(left, "день", "дня", "дней");
      wait = 60000;
    } else if (m === 0 && day <= 7) {
      html = "<b>🎄 С Новым годом!</b><small>Пусть в новом году будет много хороших серий</small>";
      wait = 3600000;
    } else {
      hidden = true; wait = 3600000;
    }

    if (span) span.innerHTML = html;
    ban.hidden = !(on && onPage && !hidden);
    nyTimerId = setTimeout(nyTick, wait);
  }

  // Короткий салют на canvas (3–4 секунды). Уважает настройки снега/анимаций и
  // системное «уменьшить движение».
  function anxFireworks() {
    if (S.snow === "0" || S.anim === "0") return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const cv = document.createElement("canvas");
    cv.className = "anx-fw";
    document.body.appendChild(cv);
    const g = cv.getContext("2d");
    const size = function () { cv.width = innerWidth; cv.height = innerHeight; };
    size(); addEventListener("resize", size);
    const colors = ["#ff5a5f", "#ffd23f", "#3ddc84", "#4ea8ff", "#e5484d", "#ff7a8a", "#a86fe0"];
    let parts = [], booms = 0;
    const t0 = Date.now();
    const boom = function (x, y) {
      const c = colors[(Math.random() * colors.length) | 0];
      const n = 50 + ((Math.random() * 30) | 0);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, sp = 1 + Math.random() * 5;
        parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, life: 1, c: c });
      }
    };
    const tick = function () {
      const el = Date.now() - t0;
      g.clearRect(0, 0, cv.width, cv.height);
      if (el < 3500 && booms < 6 && Math.random() < .06) { boom(cv.width * (.15 + Math.random() * .7), cv.height * (.2 + Math.random() * .3)); booms++; }
      parts = parts.filter(p => p.life > 0);
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy; p.vy += .05; p.vx *= .99; p.life -= .012;
        g.globalAlpha = Math.max(0, p.life); g.fillStyle = p.c;
        g.beginPath(); g.arc(p.x, p.y, 2.2, 0, 7); g.fill();
      }
      g.globalAlpha = 1;
      if (el < 3800) requestAnimationFrame(tick);
      else { removeEventListener("resize", size); cv.remove(); }
    };
    requestAnimationFrame(tick);
  }

  // Салют запускаем ровно в полночь, пока приложение открыто. Если пользователь
  // просто зашёл 1 января днём — салюта не будет, только поздравление.
  function scheduleMidnight() {
    clearTimeout(nyMidId);
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 60);
    nyMidId = setTimeout(function () {
      const page = (location.hash.split("/")[1] || "home");
      if (page === "home" || page === "") anxFireworks();
      nyTick();
      scheduleMidnight();
    }, Math.max(1000, next - now));
  }

  // ==================================================================
  // Функция 3. Вайб-поиск и Функция 4. Подбор под время
  // ==================================================================
  const VIBE_TENSE = ["триллер", "ужасы", "психологическое", "военное", "детектив", "драма"];
  const VIBE_COZY = ["повседневность", "комедия", "романтика", "музыка", "сёдзё"];
  const VIBE_SAD = ["драма", "психологическое", "военное", "музыка", "исторический"];
  const VIBE_FUN = ["комедия", "пародия"];

  const vibeGenres = (t, m) => [t < .5 ? "повседневность" : "триллер", m < .5 ? "комедия" : "драма"].filter((x, i, a) => a.indexOf(x) === i);

  function vibeScore(d, t, m, l) {
    const gl = (d.genres || []).map(x => String(x).toLowerCase());
    const has = a => gl.some(x => a.indexOf(x) >= 0);
    const tense = has(VIBE_TENSE) ? 1 : has(VIBE_COZY) ? 0 : .5;
    const sad = has(VIBE_SAD) ? 1 : has(VIBE_FUN) ? 0 : .5;
    const eps = parseInt(d.eps, 10) || 0;
    const len = /фильм/i.test(d.kind) ? .1 : /ova|спешл|она|ona/i.test(d.kind) ? .25 : eps >= 24 ? 1 : eps >= 12 ? .55 : .35;
    return Math.abs(t - tense) + Math.abs(m - sad) + Math.abs(l - len);
  }

  function anxVibeOpen() {
    anxModal(
      "<b>" + svg("sparkles", 20) + " Подобрать по вайбу</b>"
      + '<p class="dim" style="margin:0">Двигайте ползунки — подберём аниме по жанрам базы.</p>'
      + '<label class="vrow">Настроение: уютно — напряжённо<input type="range" id="vbT" min="0" max="100" value="30"></label>'
      + '<label class="vrow">Тон: весело — грустно<input type="range" id="vbM" min="0" max="100" value="30"></label>'
      + '<label class="vrow">Длина: короткое — длинное<input type="range" id="vbL" min="0" max="100" value="50"></label>'
      + '<div class="chips"><button class="btn pri" id="vbGo">Подобрать</button><button class="btn" id="vbMore" hidden>Ещё варианты</button><button class="btn" data-x="1">Закрыть</button></div>'
      + '<div id="vbRes"></div>'
    );
    const res = $("#vbRes");
    let pool = [], page = 0, genres = [];

    async function run(again) {
      const t = +$("#vbT").value / 100, m = +$("#vbM").value / 100, l = +$("#vbL").value / 100;
      if (!again) { page = 0; pool = []; genres = vibeGenres(t, m); res.innerHTML = '<div class="grid">' + skCards(6) + "</div>"; }
      try {
        const rs = await Promise.all(genres.map(g => anix.filter(page, { sort: 1, genres: [g] }).catch(() => null)));
        const add = dedupe(rs.reduce((a, d) => a.concat(((d && d.content) || []).map(relVM)), []));
        const have = new Set(pool.map(x => x.key));
        pool = pool.concat(add.filter(x => !have.has(x.key)));
        if (!pool.length) { res.innerHTML = '<div class="msg">Ничего не нашлось. Попробуйте сдвинуть ползунки.</div>'; return; }
        const ranked = pool.map(x => ({ x: x, s: vibeScore(x, t, m, l) })).sort((a, b) => a.s - b.s).map(o => o.x);
        const pick = sample(ranked.slice(0, Math.min(ranked.length, 60)), 12);
        res.innerHTML = grid(pick);
        $("#vbMore").hidden = false;
        page++;
      } catch (e) { res.innerHTML = '<div class="msg">Не удалось загрузить: ' + esc(e.message) + "</div>"; }
    }
    $("#vbGo").onclick = () => run(false);
    $("#vbMore").onclick = () => run(true);
    run(false);
  }

  const TIME_INFO = {
    "25": { n: "1 серия — как раз ~24 минуты", keep: d => (parseInt(d.eps, 10) || 0) <= 13 || /фильм|ova|спешл/i.test(d.kind) },
    "60": { n: "2–3 серии — около часа", keep: d => (parseInt(d.eps, 10) || 0) <= 24 },
    "eve": { n: "Целый вечер — марафон из серий", keep: d => (parseInt(d.eps, 10) || 0) >= 24 || /фильм/i.test(d.kind) }
  };

  function anxTimeOpen() {
    anxModal(
      "<b>" + svg("history", 20) + " Подобрать под время</b>"
      + '<p class="dim" style="margin:0">Сколько у вас времени?</p>'
      + '<div class="chips"><button class="btn pri" data-tm="25">Есть 25 минут</button><button class="btn" data-tm="60">Есть час</button><button class="btn" data-tm="eve">Весь вечер</button><button class="btn" data-x="1">Закрыть</button></div>'
      + '<div id="tmRes"></div>'
    );
    $("#quick .qs").addEventListener("click", function (e) {
      const b = e.target.closest("[data-tm]");
      if (b) timeRun(b.dataset.tm);
    });
  }

  async function timeRun(kind) {
    const res = $("#tmRes");
    res.innerHTML = '<div class="grid">' + skCards(5) + "</div>";
    try {
      const d = await anix.filter(0, { sort: 1 });
      let items = dedupe((d.content || []).map(relVM));
      const info = TIME_INFO[kind] || TIME_INFO["60"];
      const filtered = items.filter(info.keep);
      if (filtered.length) items = filtered;
      const pick = sample(items.sort((a, b) => (+b.rating || 0) - (+a.rating || 0)).slice(0, 60), 5);
      res.innerHTML = '<div class="grid">' + pick.map(x => cardEl(Object.assign({}, x, { desc: info.n }))).join("") + "</div>";
    } catch (e) { res.innerHTML = '<div class="msg">Не удалось загрузить: ' + esc(e.message) + "</div>"; }
  }

  // ==================================================================
  // Функция 6. Совместный выбор — чтение чужого кода ТОЛЬКО для чтения
  // ==================================================================
  function anxTogetherOpen() {
    const my = (typeof syncCode === "function") ? syncCode() : "";
    anxModal(
      "<b>" + svg("heart", 20) + " Что посмотреть вдвоём</b>"
      + '<p class="dim" style="margin:0">Введите код синхронизации другого человека — покажем его списки только для чтения. Ваши данные не изменятся.</p>'
      + '<div class="chips"><input class="inp" id="tgIn" placeholder="ANX-XXXX-XXXX" maxlength="13" autocapitalize="characters" spellcheck="false"><button class="btn pri" id="tgLoad">Загрузить</button><button class="btn" data-x="1">Закрыть</button></div>'
      + (my ? '<div class="dim">Ваш код: <b>' + esc(my) + "</b></div>" : "")
      + '<div id="tgRes"></div>'
    );
    const res = $("#tgRes");
    $("#tgLoad").onclick = async function () {
      const code = (typeof syncNorm === "function") ? syncNorm($("#tgIn").value) : "";
      if (!code) { toast("Введите код вида ANX-XXXX-XXXX"); return; }
      res.innerHTML = '<div class="msg">Загружаю список…</div>';
      try {
        const base = (typeof syncBase === "function") ? syncBase() : "";
        if (!base) { res.innerHTML = '<div class="msg">Не задан адрес сервера синхронизации.</div>'; return; }
        const opts = { cache: "no-store" };
        if (typeof AbortSignal !== "undefined" && AbortSignal.timeout) opts.signal = AbortSignal.timeout(15000);
        // Только GET. Ничего не пишем ни на сервер, ни в свои данные.
        const r = await fetch(base + "/sync/" + encodeURIComponent(code), opts);
        const j = await r.json();
        const data = j && j.data;
        if (!data || !data.db) { res.innerHTML = '<div class="msg">По этому коду пока нет данных.</div>'; return; }
        const their = data.db;
        const keys = Object.keys(their).filter(k => their[k] && their[k].title);
        const common = keys.filter(k => db[k] && db[k].title);
        const fresh = keys.filter(k => !db[k]);
        const obj = k => Object.assign({}, their[k], { key: k });
        res.innerHTML =
          "<h3>У них в списках: " + keys.length + "</h3>"
          + (common.length ? '<h3>' + svg("check", 16) + " Общее с вами: " + common.length + '</h3><div class="grid">' + common.slice(0, 12).map(k => cardEl(obj(k))).join("") + "</div>" : "")
          + (fresh.length ? '<h3>' + svg("sparkles", 16) + " Есть у них: " + fresh.length + '</h3><div class="grid">' + fresh.slice(0, 12).map(k => cardEl(obj(k))).join("") + "</div>"
            : keys.length ? '<p class="dim">Все их тайтлы уже есть у вас.</p>' : "")
          + '<div class="chips"><button class="btn" data-x="1">Закрыть</button></div>';
      } catch (e) { res.innerHTML = '<div class="msg">Не удалось загрузить: ' + esc(e.message) + "</div>"; }
    };
  }

  // ==================================================================
  // Точка входа на главной: три кнопки «Подобрать по вайбу», «под время»,
  // «вдвоём». Вставляем свой блок после вкладок главной.
  // ==================================================================
  function homeExtras() {
    const old = $("#anxtools");
    if (old) old.remove();
    const wrap = document.createElement("div");
    wrap.className = "anx-tools"; wrap.id = "anxtools";
    // Компактная плитка: только иконка и короткая подпись под ней (без описаний).
    // Плитка: иконка и подпись. Короткое пояснение (<small>) показывается в
    // «Классике»; в «Обновлённой» оно скрыто — там у плиток компактный вид.
    const item = (k, ic, c, t, s) => '<button class="anxtile" data-anx="' + k + '" aria-label="' + t + '"><i style="--c:' + c + '">' + svg(ic, 22) + "</i><span>" + t + "</span><small>" + s + "</small></button>";
    wrap.innerHTML =
      item("vibe", "sparkles", "#a86fe0", "По вайбу", "по настроению")
      + item("time", "history", "#2fb877", "Под время", "25 мин или вечер")
      + item("together", "heart", "#e5647a", "Вдвоём", "общий список по коду");
    const anchor = document.querySelector(".homebar") || document.querySelector(".pills");
    if (anchor) anchor.after(wrap); else app.prepend(wrap);
    wrap.onclick = function (e) {
      const b = e.target.closest("[data-anx]");
      if (!b) return;
      if (b.dataset.anx === "vibe") anxVibeOpen();
      else if (b.dataset.anx === "time") anxTimeOpen();
      else anxTogetherOpen();
    };
  }

  // ==================================================================
  // Функция 7. График настроения на странице аниме
  // ==================================================================
  const MOODS = ["🔥", "😍", "😂", "😐", "😢", "😴"];

  function renderMood(box, v) {
    const d = db[v.key] || {};
    const mood = d.mood || {};
    const pos = (d.pos != null ? d.pos : (d.ep != null ? d.ep + 1 : null));
    const cur = pos != null ? mood[pos] : null;
    const btns = MOODS.map(m => '<button class="moodb' + (cur === m ? " on" : "") + '" data-e="' + m + '" aria-label="Эмоция">' + m + "</button>").join("");
    const entries = Object.keys(mood).map(k => ({ p: +k, e: mood[k] })).filter(x => x.e).sort((a, b) => a.p - b.p);
    const graph = entries.length
      ? '<div class="moodgraph"><div class="moodhead">Настроение по сериям</div><div class="moodrow">'
        + entries.map(x => '<div class="moodcol"><b>' + x.e + "</b><small>" + x.p + "</small></div>").join("") + "</div></div>"
      : "";
    box.innerHTML = '<div class="moodhead">Как вам серия' + (pos != null ? " " + pos : "") + "?</div>"
      + '<div class="moodbtns">' + btns + "</div>" + graph;
    box.querySelectorAll(".moodb").forEach(function (b) {
      b.onclick = function () {
        if (pos == null) { toast("Сначала выберите серию"); return; }
        const e = b.dataset.e;
        const m = Object.assign({}, (db[v.key] || {}).mood || {});
        if (m[pos] === e) delete m[pos]; else m[pos] = e;
        saveItem(v, { mood: m });
        renderMood(box, v);
      };
    });
  }

  function moodUI(v) {
    const host = document.querySelector(".watch");
    if (!host || !v) return;
    const old = document.getElementById("moodbox");
    if (old) old.remove();
    const box = document.createElement("div");
    box.className = "anxmood"; box.id = "moodbox";
    const anchor = host.querySelector(".mine");
    if (anchor) anchor.after(box); else (host.firstElementChild || host).appendChild(box);
    renderMood(box, v);
  }

  // ---------------------------------- экспорт в общую область ---------------
  // Объявляем именно эти четыре функции глобально: их вызывают из app.js,
  // ui.js и player.js (через проверку typeof).
  window.anxWrapped = anxWrapped;
  window.nyTick = nyTick;
  window.homeExtras = homeExtras;
  window.moodUI = moodUI;

  // Таймер полуночи запускаем один раз при загрузке.
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", scheduleMidnight);
  else scheduleMidnight();
})();
