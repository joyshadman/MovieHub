// frameXTV embed integration (docs/specs and AGENTS.md "Video player" describe the contract).
//
// What frameXTV really exposes (read from its embed bundle and checked live, 2026-10-15):
//   URL params   autoplay (on unless 0), muted=1, t / start (seconds), speed, provider / server,
//                controls=0 (hides its own controls), title, poster.
//   Commands IN  postMessage({ action, ... }): play, pause, togglePlay, seek {time}, seekBy {seconds},
//                setVolume {volume 0..1}, mute, unmute, setProvider {provider}, setSubtitle {index},
//                setSpeed {speed}.
//   Events OUT   { event: 'frameXTV:ready' }, { event: 'frameXTV:timeupdate', currentTime, duration },
//                { event: 'frameXTV:ended' }, { event: 'frameXTV:autoplay_preference', enabled }.
//   NOT exposed  play/pause state, buffering, volume, errors, the active provider. The UI infers
//                playing / buffering from timeupdate and keeps volume and speed as its own state.
// Server list and subtitle list come from its public JSON API, proxied through /fx (FRAMEX_API).

// frameXTV keeps moving hosts: .xyz 301s to .cc, and since 2026-12-02 .cc 301s to .fun, so the
// frame's real origin and its message origin are .fun. Load .fun directly; messages from the older
// domains are still accepted below in case a redirect sends some viewers there.
export const FRAMEX_ORIGIN = 'https://framextv.fun';
const FRAMEX_HOSTS = ['framextv.fun', 'framextv.cc', 'framextv.xyz'];
// The JSON API (api.framextv.fun/api, the backend its embed itself talks to) is reached through our
// own origin: vercel.json rewrites /fx/* there in production and vite.config.js proxies it in dev
// and preview. Called straight from the browser it fails on the live site, because its CORS allow
// list only holds localhost and frameXTV's own domains (checked 2026-10-25: no
// Access-Control-Allow-Origin for our Vercel address). The browser then drops every answer and
// subtitles, audio and servers come back empty.
const FRAMEX_API = '/fx';
// A failed answer throws, so the callers below forget it and ask again next time instead of
// keeping an empty list for the rest of the session.
const okJson = (r) => {
  if (!r.ok) throw new Error(`frameXTV API ${r.status}`);
  return r.json();
};

export const frameXEmbedUrl = ({ id, isTV, season, episode, start = 0, provider, customControls = true, title, poster }) => {
  const path = isTV ? `/embed/${id}/${season}/${episode}` : `/embed/${id}`;
  const params = new URLSearchParams({ autoplay: '1' });
  if (customControls) params.set('controls', '0');
  if (start > 0) params.set('t', String(Math.floor(start)));
  if (provider) params.set('provider', provider);
  if (title) params.set('title', title);
  if (poster) params.set('poster', poster);
  return `${FRAMEX_ORIGIN}${path}?${params}`;
};

// Trust a message only when it comes FROM THE IFRAME WE CREATED (event.source, the real guarantee:
// no other window can be that object), from a frameXTV address (www. or other subdomains
// included, in case it redirects), and with a known shape.
const isFrameXOrigin = (origin) => {
  try {
    const { protocol, hostname } = new URL(origin);
    return protocol === 'https:' && FRAMEX_HOSTS.some((h) => hostname === h || hostname.endsWith(`.${h}`));
  } catch { return false; }
};
export const readFrameXMessage = (event, frameWindow) => {
  if (!frameWindow || event.source !== frameWindow) return null;
  if (!isFrameXOrigin(event.origin)) return null;
  let data = event.data;
  if (typeof data === 'string') {
    try { data = JSON.parse(data); } catch { return null; }
  }
  if (!data || typeof data !== 'object' || typeof data.event !== 'string' || !data.event.startsWith('frameXTV:')) return null;
  const type = data.event.slice('frameXTV:'.length);
  if (type === 'timeupdate') {
    const currentTime = Number(data.currentTime);
    const duration = Number(data.duration);
    if (!Number.isFinite(currentTime)) return null;
    return { type, currentTime, duration: Number.isFinite(duration) ? duration : 0 };
  }
  if (type === 'autoplay_preference') return { type, enabled: !!data.enabled };
  if (type === 'ready' || type === 'ended') return { type };
  return null;
};

// Target '*' as in frameXTV's docs: commands carry no secrets, and a fixed target origin would
// silently drop them if frameXTV answers from another address (www., a mirror).
export const sendFrameX = (frameWindow, action, payload = {}) => {
  frameWindow?.postMessage({ action, ...payload }, '*');
};

// Server order (spec 0007, 2d), set by the engineer: these first, in this order, then every other
// server in frameXTV's order, then Giant (the dub server) last. Settings lists them this way and
// the automatic rotation tries them this way ("Best available" after all of them).
// Reordered 2026-10-24: Miner and Valkyrie went `unavailable` and Headhunter, Hog Rider and Lava
// Hound `down`, so the old order opened on dead servers. These answered with streams for both
// movies and TV that day. A server frameXTV reports `down` still shows, but after every healthy one.
export const FIRST_PROVIDER = 'titan';
const LEAD_PROVIDERS = [FIRST_PROVIDER, 'archer_queen', 'super_dragon', 'super_barbarian', 'bowler', 'balloon'];
const LAST_PROVIDERS = ['giant'];
const providerRank = ({ id, status }) => {
  const lead = LEAD_PROVIDERS.indexOf(id);
  const last = LAST_PROVIDERS.indexOf(id);
  const rank = lead >= 0 ? lead : last >= 0 ? 1000 + last : 500;
  return status === 'down' ? 2000 + rank : rank;
};

let providersRequest = null;
export const fetchFrameXProviders = () => {
  if (!providersRequest) {
    providersRequest = fetch(`${FRAMEX_API}/providers`)
      .then(okJson)
      .then((d) => (d.providers || [])
        .filter((p) => p?.id && p.category !== 'anime' && p.status !== 'unavailable')
        .map((p) => ({ id: p.id, name: p.name || p.id, tagline: p.tagline || '', status: p.status || 'available' }))
        // Array sort is stable, so servers of equal rank keep frameXTV's order.
        .sort((a, b) => providerRank(a) - providerRank(b)))
      .catch(() => { providersRequest = null; return []; });
  }
  return providersRequest;
};

// The server check (spec 0007, 2d; spec 0011). Asked in the background while the player opens on
// the first server: servers with nothing for this title (`empty`, so the rotation can skip them
// instead of waiting 12 to 15 s on each) and the audio languages each server states (`audio`).
// Every server in frameXTV's LIVE list is asked, never a written down one: frameXTV adds servers
// and empties others while still calling them `available` (Super Dragon, 2026-10-25), and a fixed
// list went stale within a day. A server that fails or is slow counts as unknown: not empty, no
// languages.
const CHECK_TIMEOUT_MS = 12000;
const streamQuery = ({ id, isTV, season, episode }, provider) => {
  const q = new URLSearchParams({ type: isTV ? 'tv' : 'movie', id: String(id), provider });
  if (isTV) { q.set('season', String(season)); q.set('episode', String(episode)); }
  return q.toString();
};
// The stream API usually answers { sources: [...] }, sometimes wrapped in detail, and not always a list.
const sourcesOf = (d) => { const list = (d?.detail || d)?.sources; return Array.isArray(list) ? list : []; };

// Audio languages a stream answer states (spec 0011): each audioTracks entry's label, or its
// language when the label is empty or a bare "Track 2" (codes become names: "hi" → Hindi), then
// Bowler style quality labels ("720p | English"). Default first, no repeats. Never guessed.
const languageNames = typeof Intl !== 'undefined' && Intl.DisplayNames ? new Intl.DisplayNames(['en'], { type: 'language' }) : null;
const languageName = (code) => {
  try { return languageNames?.of(code) || code; } catch { return code; }
};
const trackName = (a) => {
  const label = String(a?.label || '').trim();
  if (label && !/^track \d+$/i.test(label)) return label;
  const lang = String(a?.language || '').trim();
  return /^[a-z]{2,3}$/i.test(lang) ? languageName(lang) : lang;
};
export const audioOf = (answer) => {
  const sources = sourcesOf(answer);
  const tracks = sources
    .flatMap((s) => (Array.isArray(s?.audioTracks) ? s.audioTracks : []))
    .map((a) => ({ name: trackName(a), isDefault: a?.default === true }))
    .filter((a) => a.name);
  const first = tracks.findIndex((a) => a.isDefault);
  if (first > 0) tracks.unshift(...tracks.splice(first, 1));
  const fromQuality = sources
    .map((s) => (typeof s?.quality === 'string' && s.quality.includes('|') ? s.quality.slice(s.quality.lastIndexOf('|') + 1).trim() : ''))
    .filter((q) => /^[A-Za-z ]{1,20}$/.test(q));
  const seen = new Set();
  return [...tracks.map((a) => a.name), ...fromQuality]
    .map((n) => n.trim())
    .filter((n) => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()));
};

const providerChecks = new Map();
export const checkProviders = (ref) => {
  const key = streamQuery(ref, '');
  if (!providerChecks.has(key)) {
    const timeout = () => (typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(CHECK_TIMEOUT_MS) : undefined);
    let complete = true;
    providerChecks.set(key, fetchFrameXProviders()
      .then((providers) => {
        if (!providers.length) complete = false;
        return Promise.all(providers.map(({ id: p }) => fetch(`${FRAMEX_API}/stream?${streamQuery(ref, p)}`, { signal: timeout() })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => { if (!d) complete = false; return d ? { p, d } : null; })
          .catch(() => { complete = false; return null; })));
      })
      .then((answers) => {
        const result = { empty: [], audio: {} };
        answers.filter(Boolean).forEach(({ p, d }) => {
          if (sourcesOf(d).length === 0) result.empty.push(p);
          const langs = audioOf(d);
          if (langs.length) result.audio[p] = langs;
        });
        // Good for a few minutes when every server answered (servers come and go); a short while
        // when one failed, so it is asked again soon.
        setTimeout(() => providerChecks.delete(key), complete ? 5 * 60 * 1000 : 30 * 1000);
        return result;
      }));
  }
  return providerChecks.get(key);
};

// Audio dubs (spec 0007). The Giant server carries every audio track of its streams (English and
// Hindi on every title checked). Only frameXTV's OWN player can switch them: its postMessage API
// and embed URL have no audio command, so the Watch page reloads in that player to pick one.
export const DUB_PROVIDER = 'giant';
const audioRequests = new Map();
export const fetchFrameXAudio = ({ id, isTV, season, episode }) => {
  const q = new URLSearchParams({ type: isTV ? 'tv' : 'movie', id: String(id), provider: DUB_PROVIDER });
  if (isTV) { q.set('season', String(season)); q.set('episode', String(episode)); }
  const key = q.toString();
  if (!audioRequests.has(key)) {
    const request = fetch(`${FRAMEX_API}/stream?${key}`)
      .then(okJson)
      .then((d) => {
        const seen = new Set();
        return sourcesOf(d)
          .flatMap((s) => s?.audioTracks || [])
          .map((a) => ({ lang: a?.language || a?.label || '', label: a?.label || a?.language || '' }))
          .filter((a) => a.lang && !seen.has(a.lang.toLowerCase()) && seen.add(a.lang.toLowerCase()));
      })
      .catch((err) => { audioRequests.delete(key); throw err; });
    audioRequests.set(key, request);
  }
  return audioRequests.get(key);
};

export const fetchFrameXSubtitles = ({ id, isTV, season, episode }) => {
  const q = new URLSearchParams({ type: isTV ? 'tv' : 'movie', id: String(id) });
  if (isTV) { q.set('season', String(season)); q.set('episode', String(episode)); }
  return fetch(`${FRAMEX_API}/subtitles?${q}`)
    .then(okJson)
    // index = position in frameXTV's own list (its setSubtitle command takes that number), so map
    // before filtering.
    .then((d) => (d.subtitles || []).map((s, index) => ({
      index,
      url: s?.url,
      label: s?.label?.replace(/^Subtitles\s*•\s*/, '') || s?.lang || `Track ${index + 1}`,
      lang: s?.lang || s?.language || null,
      isDefault: !!s?.isDefault,
    })).filter((s) => s.url))
    .catch(() => []);
};

// Resume points live in this browser only (a per viewer convenience, not synced).
const progressKey = ({ id, isTV, season, episode }) => `mh:progress:${isTV ? `tv:${id}:${season}:${episode}` : `movie:${id}`}`;
export const loadProgress = (ref) => {
  try {
    const v = JSON.parse(localStorage.getItem(progressKey(ref)) || 'null');
    return v && Number.isFinite(v.t) ? v : null;
  } catch { return null; }
};
export const saveProgress = (ref, t, duration) => {
  try {
    // Near the end counts as finished: start from the top next time.
    if (duration > 0 && duration - t < 90) localStorage.removeItem(progressKey(ref));
    else if (t > 15) localStorage.setItem(progressKey(ref), JSON.stringify({ t, duration, at: Date.now() }));
  } catch { /* storage blocked: resume just starts at 0 */ }
};
