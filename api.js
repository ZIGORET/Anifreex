"use strict";
// ---------------------------------- API Anixart ---------------------------
// Тот же API-контур, что использует AnixApp: прямые хосты Anixart + резервный
// прокси. CORS открыт (*), поэтому запросы идут напрямую из браузера. Хост
// запоминается, при сбое автоматически пробуется следующий из списка.
let hostIdx = (function(){
  const n = Number(store.get(HOST_KEY));
  return Number.isInteger(n) && n >= 0 && n < API_HOSTS.length ? n : 0;
})();
function fetchT(url, opts, ms){
  if (typeof AbortSignal !== "undefined" && AbortSignal.timeout) return fetch(url, {...opts, signal: AbortSignal.timeout(ms)});
  return fetch(url, opts);
}
async function api(path, opts){
  const method = (opts && opts.method) || "GET";
  const body = opts && opts.body;
  let lastErr;
  for (let i = 0; i < API_HOSTS.length; i++){
    const idx = (hostIdx + i) % API_HOSTS.length;
    const url = API_HOSTS[idx].replace(/\/+$/, "") + path;
    try {
      const r = await fetchT(url, {
        method,
        headers: body ? {"Content-Type":"application/json"} : undefined,
        body: body ? JSON.stringify(body) : undefined
      }, 15000);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const d = await r.json();
      if (d && typeof d.code === "number" && d.code !== 0) throw new Error("Ошибка сервера: код " + d.code);
      hostIdx = idx; store.set(HOST_KEY, idx);
      return d;
    } catch(e){ lastErr = e; }
  }
  throw lastErr || new Error("Нет связи с сервером");
}
const anix = {
  filter: (page, body) => api(`/filter/${page}`, {method:"POST", body}),
  search: (page, body) => api(`/search/releases/${page}`, {method:"POST", body}),
  release: id => api(`/release/${id}`),
  random: () => api(`/release/random`),
  types: id => api(`/episode/${id}`),
  sources: (id, t) => api(`/episode/${id}/${t}`),
  episodes: (id, t, s) => api(`/episode/${id}/${t}/${s}`),
  target: (id, s, p) => api(`/episode/target/${id}/${s}/${p}`)
};

// ---------------------------------- данные --------------------------------
const fix = u => !u ? "" : (u.startsWith("//") ? "https:" + u : u);
// Один релиз Anixart — одна карточка (озвучки и серии подгружаются на странице)
function relVM(r){
  if (!r) return {};
  const cat = r.category || {};
  const st = r.status || {};
  const sid = st.id || r.status_id || 0;
  return {
    key: String(r.id),
    id: r.id,
    title: r.title_ru || r.title_original || "Без названия",
    titleOrig: r.title_original || "",
    posterUrl: fix(r.image),
    year: r.year || "",
    kind: cat.name || KIND_NAME[cat.id] || "Аниме",
    statusName: st.name || STATUS_NAME[sid] || "",
    statusId: sid,
    eps: r.episodes_total || r.episodes_released || "",
    epsReleased: r.episodes_released || 0,
    rating: r.grade || "",
    desc: r.description || "",
    genres: (r.genres || "").split(",").map(s => s.trim()).filter(Boolean),
    duration: r.duration || 0,
    studio: r.studio || "",
    country: r.country || ""
  };
}
