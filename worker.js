// anifreex — CORS-посредник для Kodik (Cloudflare Worker).
//
// Зачем он нужен: браузер не может напрямую получить ссылку на поток, потому что
// ни страница Kodik (/video/...), ни эндпоинт POST https://kodikplayer.com/ftor не
// отдают заголовок Access-Control-Allow-Origin. Сам HLS-поток (m3u8 + сегменты)
// CORS-открыт и грузится из браузера напрямую — поэтому через прокси проходит
// только один короткий шаг: страница -> urlParams -> /ftor -> декодирование.
//
// Маршрут:
//   GET /resolve?url=<ссылка Kodik>  ->  { ok, default, qualities: { "360": "...m3u8", ... } }
//   GET /sync/{code}  ->  { ok, data }   данные синхронизации (или data: null)
//   PUT /sync/{code}  ->  { ok }         сохранить данные (тело — JSON, до 512 КБ)
//
// Для синхронизации нужен KV namespace:
//   Workers & Pages -> KV -> Create namespace, затем Settings -> Bindings ->
//   добавить привязку KV Namespace с именем SYNC_KV. Ключ в KV — SHA-256 от кода.
//
// Разворачивается бесплатно на Cloudflare Workers (без своего сервера):
//   1. cloudflare.com -> Workers & Pages -> Create -> Worker.
//   2. Открыть редактор, вставить весь этот файл, Deploy.
//   3. Скопировать адрес вида https://<имя>.<аккаунт>.workers.dev
//   4. Вставить его в настройках приложения: Настройки -> Воспроизведение -> «Посредник».
// Проверить: открыть <адрес>/resolve?url=<ссылка Kodik> — должен вернуться JSON с ok:true.

const UA = "Mozilla/5.0 (Linux; Android 9; ROG ASUS AI2201_B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36";
const ALLOW_ORIGIN = "*";
const CORS = {
  "Access-Control-Allow-Origin": ALLOW_ORIGIN,
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Max-Age": "86400"
};

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS }
  });

// --- синхронизация по коду (Cloudflare KV) --------------------------------
// Маршруты: GET /sync/{code} — прочитать данные, PUT /sync/{code} — сохранить.
// Тот же CORS, что и у остального воркера, плюс метод PUT для предзапросов.
const CORS_SYNC = { ...CORS, "Access-Control-Allow-Methods": "GET, PUT, OPTIONS" };
// Код вида ANX-XXXX-XXXX. Похожие символы (0, O, 1, I) исключены.
const SYNC_CODE_RE = /^ANX-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/;
const SYNC_MAX = 512 * 1024; // предел тела запроса — 512 КБ
const sha256hex = async str => {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
};

// Обработка /sync/{code}: чтение и запись в KV. Ключ в KV — SHA-256 от кода.
async function syncRoute(request, env, u) {
  const m = u.pathname.match(/^\/sync\/([^/]+)\/?$/);
  if (!m) return json({ ok: false, error: "Не найдено" }, 404);
  let code = "";
  try { code = decodeURIComponent(m[1]).toUpperCase(); } catch (_) {}
  if (!SYNC_CODE_RE.test(code)) return json({ ok: false, error: "Неверный формат кода" }, 400);
  if (!env || !env.SYNC_KV)
    return json({ ok: false, error: "Синхронизация не настроена: привяжите KV как SYNC_KV" }, 500);
  const key = await sha256hex(code);

  if (request.method === "GET") {
    const stored = await env.SYNC_KV.get(key);
    if (!stored) return json({ ok: true, data: null });
    try { return json({ ok: true, data: JSON.parse(stored) }); }
    catch (_) { return json({ ok: true, data: null }); }
  }

  if (request.method === "PUT") {
    const len = Number(request.headers.get("Content-Length") || 0);
    if (len && len > SYNC_MAX) return json({ ok: false, error: "Слишком большой запрос" }, 413);
    let text = "";
    try { text = await request.text(); } catch (_) {}
    if (!text || text.length > SYNC_MAX) return json({ ok: false, error: "Слишком большой запрос" }, 413);
    let obj;
    try { obj = JSON.parse(text); } catch (_) { return json({ ok: false, error: "Ожидается JSON" }, 400); }
    if (!obj || typeof obj !== "object" || Array.isArray(obj))
      return json({ ok: false, error: "Неверные данные" }, 400);
    await env.SYNC_KV.put(key, text);
    return json({ ok: true });
  }

  return json({ ok: false, error: "Метод не поддерживается" }, 405);
}

// Kodik кодирует ссылки на поток через ROT18 + base64. Обратное преобразование.
function rot18decode(str) {
  const rotated = String(str).replace(/[a-zA-Z]/g, ch => {
    const upper = ch <= "Z";
    let c = ch.charCodeAt(0) + 18;
    const lim = upper ? 90 : 122;
    if (!(lim >= c)) c -= 26;
    return String.fromCharCode(c);
  });
  return atob(rotated);
}

const abs = u => (!u ? "" : (u.startsWith("//") ? "https:" + u : u));

async function resolve(kodikUrl) {
  const clean = String(kodikUrl).split("?")[0];
  if (!/^https?:\/\/[^/]*kodik/i.test(clean)) throw new Error("Это не ссылка Kodik");

  const page = await fetch(clean, { headers: { "User-Agent": UA } });
  if (!page.ok) throw new Error("Страница Kodik недоступна (HTTP " + page.status + ")");
  const html = await page.text();

  const m = html.match(/urlParams\s*=\s*'([^']+)'/);
  if (!m) throw new Error("Не удалось прочитать urlParams со страницы Kodik");
  const p = JSON.parse(m[1]);

  const seg = new URL(clean).pathname.split("/").filter(Boolean); // [type, id, hash, quality]
  if (seg.length < 3) throw new Error("Неизвестный формат ссылки Kodik");

  const body = new URLSearchParams({
    d: p.d, d_sign: p.d_sign,
    pd: p.pd, pd_sign: p.pd_sign,
    ref: p.ref || "", ref_sign: p.ref_sign,
    bad_user: "false", cdn_is_working: "true",
    type: seg[0], id: seg[1], hash: seg[2]
  });

  const r = await fetch("https://kodikplayer.com/ftor", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": UA },
    body
  });
  if (!r.ok) throw new Error("Kodik /ftor ответил HTTP " + r.status);
  const data = await r.json();
  if (!data || !data.links) throw new Error("Kodik не вернул ссылки на поток");

  const qualities = {};
  for (const [q, arr] of Object.entries(data.links)) {
    if (arr && arr[0] && arr[0].src) qualities[q] = abs(rot18decode(arr[0].src));
  }
  return { default: data.default || null, qualities };
}

export default {
  async fetch(request, env) {
    const u = new URL(request.url);
    if (request.method === "OPTIONS") {
      const isSync = /^\/sync\//.test(u.pathname);
      return new Response(null, { headers: isSync ? CORS_SYNC : CORS });
    }

    if (/^\/sync\//.test(u.pathname)) return syncRoute(request, env, u);

    if (u.pathname === "/" || u.pathname === "/resolve") {
      let target = u.searchParams.get("url");
      if (!target && request.method === "POST") {
        try { target = (await request.json()).url; } catch (_) {}
      }
      if (!target) return json({ ok: false, error: "Передайте ?url=<ссылка Kodik>" }, 400);
      try {
        const res = await resolve(target);
        return json({ ok: true, ...res });
      } catch (e) {
        return json({ ok: false, error: String((e && e.message) || e) }, 502);
      }
    }
    return json({ ok: false, error: "Не найдено" }, 404);
  }
};
