// Fills in the Add a resource form from a link, the way the Christmas wishlist
// fills in a gift from a store link.
//
//  * YouTube and GitHub answer the browser directly, so those always work.
//  * Every other page (Chief Delphi threads, team sites, binders) is read by
//    the fetch-link helper in supabase/functions/fetch-link, because browsers
//    may not read other sites' pages themselves.
//
// Safe to import in client components only (uses fetch with the browser's
// origin); nothing here runs at build time.

import type { Subcategory } from './constants'

/** Where the fetch-link helper is deployed (see README, "Link lookup"). */
export const LINK_READER_URL =
  process.env.NEXT_PUBLIC_LINK_READER_URL ??
  'https://lwubsoddlmslmcxuobii.supabase.co/functions/v1/fetch-link'

export type GuessType = 'video' | 'chief-delphi' | 'link'

export interface LinkGuess {
  url:           string
  site:          string
  type:          GuessType
  title?:        string
  description?:  string
  competition?:  'frc' | 'ftc' | 'both'
  subcategory?:  Subcategory
  minicategory?: string
  language?:     string
  tags?:         string[]
  /** Forum categories the page sits in, e.g. "FTC Open Alliance". Used for sorting only. */
  sections?:     string[]
}

export interface LookupResult {
  guess:    LinkGuess | null
  /** Why the page itself couldn't be read; the guess may still hold what the link alone told us. */
  problem?: string
}

// ── Link → what kind of resource ───────────────────────────────────────────────

/** https-only, adds a missing scheme, '' if it isn't a web address. */
export function normUrl(v: string): string {
  let url = v.trim()
  if (!url) return ''
  url = url.replace(/^http:\/\//i, 'https://')
  if (!/^https:\/\//i.test(url)) url = 'https://' + url
  try {
    const u = new URL(url)
    if (!u.hostname.includes('.')) return ''
    return u.href
  } catch {
    return ''
  }
}

const hostOf = (u: URL) => u.hostname.toLowerCase().replace(/^www\./, '')

function youTubeId(u: URL): string | null {
  const h = hostOf(u)
  if (h === 'youtu.be') return u.pathname.slice(1).split('/')[0] || null
  if (h.endsWith('youtube.com')) {
    if (u.searchParams.get('v')) return u.searchParams.get('v')
    const m = u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)/)
    if (m) return m[1]
  }
  return null
}

function gitHubRepo(u: URL): { owner: string; repo: string } | null {
  if (hostOf(u) !== 'github.com') return null
  const [owner, repo] = u.pathname.split('/').filter(Boolean)
  if (!owner || !repo) return null
  return { owner, repo: repo.replace(/\.git$/, '') }
}

const CAD_HOSTS = ['onshape.com', 'cad.onshape.com', 'grabcad.com', 'a360.co', 'autodesk360.com']

/** What the address alone says, before reading the page. */
export function classify(url: string): LinkGuess {
  const u = new URL(url)
  const h = hostOf(u)
  const guess: LinkGuess = { url, site: h, type: 'link' }
  if (youTubeId(u)) return { ...guess, site: 'YouTube', type: 'video' }
  if (h === 'chiefdelphi.com') return { ...guess, site: 'Chief Delphi', type: 'chief-delphi' }
  if (gitHubRepo(u) || h === 'gitlab.com') return { ...guess, subcategory: 'releases', minicategory: 'Code Repo' }
  if (CAD_HOSTS.some(c => h === c || h.endsWith('.' + c))) return { ...guess, subcategory: 'releases', minicategory: 'CAD' }
  return guess
}

// ── Words → categories ─────────────────────────────────────────────────────────

const has = (text: string, re: RegExp) => re.test(text)

/** Sort a resource into Open Alliance / Binders, CAD & Code, and FRC / FTC from what it says about itself. */
export function sortFromText(guess: LinkGuess): LinkGuess {
  const tags = (guess.tags ?? []).map(t => t.toLowerCase())
  const text = [guess.title, guess.description, ...tags, ...(guess.sections ?? [])].filter(Boolean).join(' \n ').toLowerCase()
  const out = { ...guess }

  if (tags.includes('openalliance') || tags.includes('open-alliance') || has(text, /\bopen ?alliance\b/)) {
    out.subcategory = 'open-alliance'
    out.minicategory =
      has(text, /\bbuild (thread|blog)\b/) || tags.includes('build-blog') ? 'Build Thread'
      : has(text, /\bkickoff\b/) ? 'Kickoff Analysis'
      : has(text, /\b(recap|post-?season|season review|retrospective)\b/) ? 'Season Recap'
      : 'Build Thread'
  } else if (has(text, /\b(tech(nical)? binder|engineering (portfolio|notebook))s?\b/)) {
    out.subcategory = 'releases'
    out.minicategory = 'Technical Binder'
  } else if (!out.subcategory && has(text, /\b(cad|code) release\b/)) {
    out.subcategory = 'releases'
    out.minicategory = has(text, /\bcad release\b/) ? 'CAD' : 'Code Repo'
  }

  const ftc = tags.includes('ftc') || has(text, /\bftc(\b|\d)|first tech challenge/)
  const frc = tags.includes('frc') || has(text, /\bfrc(\b|\d)|first robotics competition/)
  if (ftc !== frc) out.competition = ftc ? 'ftc' : 'frc'

  // Forum tags worth keeping: not years, team numbers or what the categories already say.
  if (guess.tags) {
    out.tags = guess.tags
      .map(t => t.trim().toLowerCase())
      .filter(t => t && !/^\d+$/.test(t) && !/^(frc|ftc)\d*$/.test(t) && !['openalliance', 'open-alliance', 'build-blog'].includes(t))
      .slice(0, 6)
  }
  return out
}

/** One or two sentences for the card, cut at a sentence end where possible. */
export function shortDescription(text: string, max = 200): string {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '))
  if (end > 60) return cut.slice(0, end + 1)
  return cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:\s]+$/, '') + '…'
}

// ── Reading the page ───────────────────────────────────────────────────────────

const LANGUAGE: Record<string, string> = { Java: 'java', Python: 'python', 'C++': 'c++', Kotlin: 'kotlin' }

async function readYouTube(url: string): Promise<Partial<LinkGuess>> {
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`)
  if (!res.ok) throw new Error(res.status === 404 || res.status === 401 ? 'That video is private or was removed.' : "Couldn't read that video.")
  const d = await res.json() as { title?: string; author_name?: string }
  return {
    title:       d.title,
    description: d.author_name ? `Video from ${d.author_name}.` : undefined,
  }
}

async function readGitHub(owner: string, repo: string, token: string): Promise<Partial<LinkGuess>> {
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json' }
  if (token) headers.Authorization = `token ${token}`
  const res = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers })
  if (!res.ok) throw new Error(res.status === 404 ? "That repository is private or doesn't exist." : "Couldn't read that repository.")
  const d = await res.json() as { full_name?: string; description?: string | null; language?: string | null; topics?: string[] }
  return {
    title:       d.full_name,
    description: d.description ?? undefined,
    language:    d.language ? LANGUAGE[d.language] : undefined,
    tags:        d.topics ?? [],
  }
}

interface ReaderAnswer { title?: string; description?: string; site?: string; tags?: string[]; sections?: string[]; error?: string }

async function readPage(url: string, token: string): Promise<Partial<LinkGuess>> {
  if (!token) throw new Error('Add your GitHub token above so the page can be read.')
  let res: Response
  try {
    res = await fetch(LINK_READER_URL, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', 'x-github-token': token },
      body:    JSON.stringify({ url }),
    })
  } catch {
    throw new Error("Link reading isn't set up yet (see the README).")
  }
  const d = await res.json().catch(() => ({})) as ReaderAnswer
  if (!res.ok) {
    if (res.status === 404) throw new Error("Link reading isn't set up yet (see the README).")
    throw new Error(d.error ?? "Couldn't read that page.")
  }
  return {
    title:       d.title,
    description: d.description,
    site:        d.site,
    tags:        d.tags,
    sections:    d.sections,
  }
}

/** Read a link and work out as much of the form as it can. */
export async function lookupLink(raw: string, token: string): Promise<LookupResult> {
  const url = normUrl(raw)
  if (!url) return { guess: null, problem: "That doesn't look like a web address." }

  let guess = classify(url)
  let problem: string | undefined
  try {
    const u = new URL(url)
    const gh = gitHubRepo(u)
    const page =
      guess.type === 'video' && youTubeId(u) ? await readYouTube(url)
      : gh ? await readGitHub(gh.owner, gh.repo, token)
      : await readPage(url, token)
    guess = { ...guess, ...Object.fromEntries(Object.entries(page).filter(([, v]) => v !== undefined && v !== '')) }
  } catch (e) {
    problem = e instanceof Error ? e.message : "Couldn't read that page."
  }
  guess = sortFromText(guess)
  if (guess.description) guess.description = shortDescription(guess.description)
  return { guess, problem }
}
