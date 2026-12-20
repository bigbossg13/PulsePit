// fetch-link: reads a web page (a Chief Delphi thread, a team's site, a
// technical binder) and returns its title, description and forum tags, so the
// Add a resource form can fill itself in from a link. Ported from the
// christmas-wishlist-website fetch-product helper.
//
// Install: Supabase dashboard > Edge Functions > Deploy a new function >
// Via Editor, name it fetch-link, paste this whole file, Deploy. Then in the
// function's settings turn OFF "Verify JWT with legacy secret" (this file
// checks who is calling itself).
//
// Safety:
//  * Only people whose GitHub token can publish to PulsePit can use it: the
//    same token the Add a resource form already needs. The token is only sent
//    on to api.github.com to ask that question, and is never stored.
//  * Only public https web pages: no IP addresses, local or internal names,
//    or anything that resolves to a private network address, checked again
//    on every redirect.
//  * Time and size limits on everything it downloads. It returns only the
//    few fields it found, never the raw page.

const REPO = 'bigbossg13/PulsePit';
const ALLOWED_ORIGINS = ['https://bigbossg13.github.io', 'http://localhost:3000'];
const PAGE_LIMIT = 3_000_000;   // bytes of HTML to read
const TIMEOUT_MS = 9000;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

class Refused extends Error {}

/* ---------------------------------------------------------------- address checks */
export function isPrivateIp(ip: string): boolean {
  ip = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (ip.includes(':')) {
    if (ip.startsWith('::ffff:')) return isPrivateIp(ip.slice(7));
    return ip === '::' || ip === '::1' || /^f[cd]/.test(ip) || /^fe[89ab]/.test(ip) || ip.startsWith('ff') || ip.startsWith('64:ff9b') || ip.startsWith('2001:db8');
  }
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some(n => !(n >= 0 && n <= 255))) return true;
  return p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 ||
    (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
    (p[0] === 169 && p[1] === 254) ||
    (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
    (p[0] === 192 && p[1] === 168) ||
    (p[0] === 192 && p[1] === 0 && p[2] === 0) ||
    (p[0] === 198 && (p[1] === 18 || p[1] === 19));
}

export async function checkUrl(raw: string): Promise<URL> {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Refused("That doesn't look like a web address."); }
  if (u.protocol !== 'https:') throw new Refused('Only https:// links can be read.');
  if (u.username || u.password) throw new Refused('Links with a username or password are not allowed.');
  if (u.port && u.port !== '443') throw new Refused('Only normal web pages can be read.');
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (/^[\d.]+$/.test(h) || h.includes(':') || /^0x/i.test(h)) throw new Refused('Links to IP addresses are not allowed.');
  if (!h.includes('.') || /(^|\.)(localhost|local|internal|intranet|lan|home|corp|arpa)$/.test(h)) throw new Refused('Only public websites can be read.');
  if (typeof Deno !== 'undefined' && typeof Deno.resolveDns === 'function') {
    const ips: string[] = [];
    for (const t of ['A', 'AAAA'] as const) {
      try { ips.push(...await Deno.resolveDns(h, t)); } catch { /* no records of this type */ }
    }
    if (!ips.length) throw new Refused("Couldn't find that website.");
    if (ips.some(isPrivateIp)) throw new Refused('Only public websites can be read.');
  }
  return u;
}

type Page = {url: URL, type: string, disposition: string, bytes: Uint8Array};

// Fetch with manual redirects so every hop is checked, and a size limit.
// PDFs are not downloaded: their name is enough to fill in a title.
export async function safeFetch(raw: string, accept: string, limit: number): Promise<Page> {
  let url = await checkUrl(raw);
  for (let hop = 0; hop < 5; hop++) {
    const res = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {'user-agent': UA, accept, 'accept-language': 'en-US,en;q=0.9'}
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      await res.body?.cancel();
      url = await checkUrl(new URL(res.headers.get('location')!, url).href);
      continue;
    }
    if (!res.ok) { await res.body?.cancel(); throw new Refused(`The site answered with an error (${res.status}). Some sites block this.`); }
    const type = res.headers.get('content-type') || '';
    const disposition = res.headers.get('content-disposition') || '';
    if (!/html|xml/i.test(type)) { await res.body?.cancel(); return {url, type, disposition, bytes: new Uint8Array()}; }
    const reader = res.body!.getReader();
    const parts: Uint8Array[] = []; let n = 0;
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      n += value.length;
      if (n > limit) { await reader.cancel(); break; }
      parts.push(value);
    }
    const bytes = new Uint8Array(Math.min(n, limit)); let o = 0;
    for (const p of parts) { bytes.set(p.subarray(0, bytes.length - o), o); o += p.length; if (o >= bytes.length) break; }
    return {url, type, disposition, bytes};
  }
  throw new Refused('That link redirects too many times.');
}

/* ---------------------------------------------------------------- page parsing */
const ENT: Record<string, string> = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', trade: '™', reg: '®', copy: '©', hellip: '…'};
export const decode = (s: string) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => safeChar(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => safeChar(+d))
  .replace(/&([a-z]+);/gi, (m, e) => ENT[e.toLowerCase()] ?? m);
const safeChar = (c: number) => { try { return String.fromCodePoint(c); } catch { return ''; } };
const clean = (s: unknown) => typeof s === 'string' ? decode(s).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim() : '';

function attrs(tag: string): Record<string, string> {
  const a: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z_:.-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)) a[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5] ?? '';
  return a;
}

export type Found = {title: string, description: string, site: string, tags: string[], sections: string[], published: string};

export function parseLink(html: string, pageUrl: string): Found {
  // Some tags (forum tags, sections) repeat, so keep every value.
  const meta: Record<string, string[]> = {};
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    const k = (a.property || a.name || a.itemprop || '').toLowerCase();
    const v = a.content ?? a.value;
    if (k && v !== undefined) (meta[k] ??= []).push(v);
  }
  const one = (...keys: string[]) => { for (const k of keys) { const v = clean(meta[k]?.[0]); if (v) return v; } return ''; };
  const all = (...keys: string[]) => [...new Set(keys.flatMap(k => (meta[k] ?? []).map(clean)).filter(Boolean))];

  const host = new URL(pageUrl).hostname.replace(/^www\./, '');
  const site = one('og:site_name', 'application-name') || host;
  const sections = all('og:article:section', 'article:section');
  const tags = [
    ...all('og:article:tag', 'article:tag'),
    ...(meta['keywords']?.[0] ? clean(meta['keywords'][0]).split(',').map(t => t.trim()).filter(Boolean) : []),
  ].filter((t, i, a) => a.indexOf(t) === i).slice(0, 12);

  let title = one('og:title', 'twitter:title') || clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
  // Tidy "Thread - Category - Site" style titles, one tail at a time.
  const tails = [site, host, ...sections].map(s => s.toLowerCase());
  for (let again = true; again;) {
    again = false;
    for (const sep of [' | ', ' - ', ' – ', ' — ', ' : ']) {
      const i = title.lastIndexOf(sep);
      if (i > 0 && tails.includes(title.slice(i + sep.length).trim().toLowerCase())) { title = title.slice(0, i).trim(); again = true; }
    }
  }
  title = title.slice(0, 160).trim();

  const description = one('og:description', 'twitter:description', 'description').slice(0, 600);
  const published = one('article:published_time', 'og:article:published_time').slice(0, 10);
  return {title, description, site, tags, sections, published};
}

/** A title for a PDF or other file, from its name. */
export function fileTitle(url: URL, disposition: string): string {
  const fromHeader = disposition.match(/filename\*=(?:UTF-8'')?([^;]+)/i)?.[1] || disposition.match(/filename="?([^";]+)"?/i)?.[1];
  let name = fromHeader || url.pathname.split('/').filter(Boolean).pop() || '';
  try { name = decodeURIComponent(name); } catch { /* keep as is */ }
  return name.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_+]+/g, ' ').replace(/(?<=\w)-(?=\w)/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
}

// Robot checks and "access denied" pages: better to say so than fill in junk.
export const looksBlocked = (f: Found) => !f.title
  || /robot check|robot or human|verify you are (a )?human|captcha|access denied|just a moment|attention required|are you a human|page not found|^sorry\b|^(sign|log) ?in\b/i.test(f.title)
  || f.title.toLowerCase() === f.site.toLowerCase();

/* ---------------------------------------------------------------- the endpoint */
function cors(req: Request): Record<string, string> {
  const o = req.headers.get('origin') || '';
  return {
    'access-control-allow-origin': ALLOWED_ORIGINS.includes(o) ? o : ALLOWED_ORIGINS[0],
    'access-control-allow-headers': 'x-github-token, content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
    'vary': 'origin'
  };
}
const json = (req: Request, status: number, body: unknown) =>
  new Response(JSON.stringify(body), {status, headers: {...cors(req), 'content-type': 'application/json', 'cache-control': 'no-store'}});

/** Can this GitHub token publish to PulsePit? Asks GitHub; the answer decides. */
async function canPublish(token: string): Promise<boolean> {
  if (!/^[\w-]{20,255}$/.test(token)) return false;
  const res = await fetch(`https://api.github.com/repos/${REPO}`, {
    headers: {authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'pulsepit-fetch-link'},
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null);
  if (!res?.ok) return false;
  const repo = await res.json().catch(() => null) as {permissions?: {push?: boolean}} | null;
  return repo?.permissions?.push === true;
}

export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors(req)});
  if (req.method !== 'POST') return json(req, 405, {error: 'Use POST.'});

  if (!await canPublish(req.headers.get('x-github-token') || '')) {
    return json(req, 401, {error: 'Your GitHub token needs to be able to publish to PulsePit to read links.'});
  }

  let url = '';
  try { url = String((await req.json())?.url || '').trim().slice(0, 2000); } catch { /* bad body */ }
  if (!url) return json(req, 400, {error: 'Send a link.'});

  try {
    const page = await safeFetch(url, 'text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.5', PAGE_LIMIT);
    if (!/html|xml/i.test(page.type)) {
      const title = fileTitle(page.url, page.disposition);
      if (!title) throw new Refused("That link isn't a web page.");
      const site = page.url.hostname.replace(/^www\./, '');
      return json(req, 200, {title, description: '', site, tags: [], sections: [], published: '', file: page.type.split(';')[0].trim()});
    }
    const charset = page.type.match(/charset=([\w-]+)/i)?.[1] || 'utf-8';
    let html: string;
    try { html = new TextDecoder(charset).decode(page.bytes); } catch { html = new TextDecoder().decode(page.bytes); }
    const found = parseLink(html, page.url.href);
    if (looksBlocked(found)) throw new Refused('That site blocked the lookup. Fill in the details yourself.');
    return json(req, 200, found);
  } catch (e) {
    const msg = e instanceof Refused ? e.message
      : (e as Error)?.name === 'TimeoutError' ? 'That site took too long to answer.'
      : "Couldn't read that page. Some sites block this.";
    return json(req, 422, {error: msg});
  }
}

if (!Deno.env.get('FETCH_LINK_TEST')) Deno.serve(handler);
