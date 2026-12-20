'use client'
import { useState, useEffect, useCallback, useRef } from 'react'
import { SUBCATEGORIES, MINICATEGORIES, subcategoryLabel, type Subcategory } from '@/lib/constants'
import { lookupLink, normUrl, type LinkGuess } from '@/lib/linkLookup'

// ── Constants ──────────────────────────────────────────────────────────────────

const REPO_OWNER = 'bigbossg13'
const REPO_NAME  = 'PulsePit'

const COMPETITIONS  = ['frc','ftc','both'] as const
const TYPES         = ['guide','code','video','doc','whitepaper','chief-delphi','link'] as const
const LANGUAGES     = ['java','python','c++','kotlin','blocks'] as const
const TYPE_TO_DIR: Record<string, string> = {
  guide: 'guides', code: 'code', video: 'videos', doc: 'docs',
  whitepaper: 'whitepapers', 'chief-delphi': 'chief-delphi', link: 'links',
}
// Types that are purely external links — no MDX body, just a URL
const LINK_TYPES = new Set(['video','whitepaper','chief-delphi','link'])

// ── Helpers ────────────────────────────────────────────────────────────────────

function today() {
  return new Date().toISOString().split('T')[0]
}

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function buildFrontmatter(f: FormState): string {
  const lines = [
    '---',
    `title: "${f.title.replace(/"/g, '\\"')}"`,
    `slug: ${f.slug}`,
    `competition: ${f.competition}`,
    `subcategory: ${f.subcategory}`,
    `description: "${f.description.replace(/"/g, '\\"')}"`,
    `date_added: "${today()}"`,
    `date_updated: "${today()}"`,
    `featured: ${f.featured}`,
    `tags: [${f.tags.split(',').map(t => t.trim()).filter(Boolean).map(t => `"${t}"`).join(', ')}]`,
  ]
  if (f.minicategory) lines.push(`minicategory: "${f.minicategory}"`)
  // Language only means something for code: code snippets and code repos.
  if (f.language && (f.type === 'code' || (f.subcategory === 'releases' && f.minicategory === 'Code Repo')))
    lines.push(`language: ${f.language}`)
  if (f.source_url)  lines.push(`source_url: "${f.source_url}"`)
  if (f.video_url)   lines.push(`video_url: "${f.video_url}"`)
  if (f.links.length) {
    lines.push('links:')
    f.links.forEach(l => {
      lines.push(`  - label: "${l.label.replace(/"/g, '\\"')}"`)
      lines.push(`    url: "${l.url.replace(/"/g, '\\"')}"`)
    })
  }
  lines.push('---')
  return lines.join('\n')
}

function buildContent(f: FormState): string {
  const fm = buildFrontmatter(f)
  const body = f.body.trim()
  return body ? `${fm}\n\n${body}\n` : `${fm}\n`
}

// ── Types ──────────────────────────────────────────────────────────────────────

interface LinkEntry { label: string; url: string }

interface FormState {
  title:        string
  slug:         string
  type:         typeof TYPES[number]
  competition:  typeof COMPETITIONS[number]
  subcategory:  Subcategory
  minicategory: string
  description:  string
  tags:         string
  featured:     boolean
  language:     string
  source_url:   string
  video_url:    string
  links:        LinkEntry[]
  body:         string
}

const EMPTY: FormState = {
  title: '', slug: '', type: 'guide', competition: 'both',
  subcategory: 'miscellaneous', minicategory: '',
  description: '', tags: '', featured: false,
  language: '', source_url: '', video_url: '', links: [], body: '',
}

// ── Token panel ────────────────────────────────────────────────────────────────

function TokenPanel({ token, onSave, onClear }: {
  token: string
  onSave: (t: string) => void
  onClear: () => void
}) {
  const [draft, setDraft] = useState('')
  const [show, setShow]   = useState(false)

  if (token) return (
    <div className="flex items-center justify-between rounded-lg border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-950/30 px-4 py-3 text-sm">
      <span className="text-green-700 dark:text-green-300 font-medium">GitHub token saved ✓</span>
      <button onClick={onClear} className="text-xs text-gray-500 hover:text-red-500 transition-colors">Remove</button>
    </div>
  )

  return (
    <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-3">
      <p className="text-sm text-amber-800 dark:text-amber-300 font-medium">GitHub Personal Access Token required</p>
      <p className="text-xs text-amber-700 dark:text-amber-400">
        Create a token at{' '}
        <a href="https://github.com/settings/tokens/new?scopes=contents&description=PulsePit+Submit"
          target="_blank" rel="noopener noreferrer"
          className="underline hover:text-amber-900 dark:hover:text-amber-200">
          github.com/settings/tokens
        </a>
        {' '}with the <code className="rounded bg-amber-100 dark:bg-amber-900 px-1">contents</code> scope.
        It is stored only in your browser&rsquo;s localStorage and never sent anywhere except GitHub&rsquo;s API.
      </p>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <input
            type={show ? 'text' : 'password'}
            value={draft}
            onChange={e => setDraft(e.target.value)}
            placeholder="ghp_…"
            className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm pr-16 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button type="button" onClick={() => setShow(s => !s)}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-200">
            {show ? 'hide' : 'show'}
          </button>
        </div>
        <button
          onClick={() => draft.trim() && onSave(draft.trim())}
          className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-sm font-medium transition-colors">
          Save
        </button>
      </div>
    </div>
  )
}

// ── Field components ───────────────────────────────────────────────────────────

function Label({ children }: { children: React.ReactNode }) {
  return <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{children}</label>
}

function Input({ value, onChange, placeholder, required, type = 'text' }: {
  value: string; onChange: (v: string) => void; placeholder?: string; required?: boolean; type?: string
}) {
  return (
    <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} required={required}
      className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 transition" />
  )
}

function Select<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (v: T) => void; options: readonly T[]; label?: (v: T) => string
}) {
  return (
    <select value={value} onChange={e => onChange(e.target.value as T)}
      className={`w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 transition ${label ? '' : 'capitalize'}`}>
      {options.map(o => <option key={o} value={o} className={label ? '' : 'capitalize'}>{label ? label(o) : o}</option>)}
    </select>
  )
}

/** Join names as "a, b and c". */
const listOf = (xs: string[]) => xs.join(', ').replace(/, ([^,]*)$/, ' and $1')

/**
 * Put what a link told us into the form. Without `force`, only fields still at
 * their starting value are filled, so nothing the person typed is replaced.
 * Returns the names of the fields it filled.
 */
function applyGuess(prev: FormState, g: LinkGuess, force: boolean): { next: FormState; filled: string[] } {
  const next = { ...prev }
  const filled: string[] = []
  const put = <K extends keyof FormState>(key: K, val: FormState[K] | undefined, name: string) => {
    if (val === undefined || val === '' || (Array.isArray(val) && !val.length)) return
    if (!force && prev[key] !== EMPTY[key]) return
    if (next[key] === val) return
    next[key] = val
    filled.push(name)
  }
  put('type', g.type, 'type')
  if (g.type === 'video') put('video_url', g.url, 'video link')
  else put('source_url', g.url, 'link')
  put('title', g.title?.slice(0, 160), 'title')
  if (next.title !== prev.title && slugify(prev.title) === prev.slug) next.slug = slugify(next.title)
  put('description', g.description, 'description')
  put('competition', g.competition, 'competition')
  if (g.subcategory && (force || prev.subcategory === EMPTY.subcategory)) {
    put('subcategory', g.subcategory, 'subcategory')
    next.minicategory = g.minicategory ?? ''
  }
  put('language', g.language, 'language')
  put('tags', g.tags?.join(', '), 'tags')
  return { next, filled }
}

// ── Main form ─────────────────────────────────────────────────────────────────

type Status = { kind: 'idle' } | { kind: 'loading' } | { kind: 'success'; url: string } | { kind: 'error'; msg: string }

export type SubmitFormInitialValues = Partial<FormState> & { slug: string }

export default function SubmitForm({ initialValues }: { initialValues?: SubmitFormInitialValues }) {
  const isEdit = Boolean(initialValues)
  const [token,  setToken]  = useState('')
  const [form,   setForm]   = useState<FormState>(initialValues ? { ...EMPTY, ...initialValues } : EMPTY)
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [link,   setLink]   = useState('')
  const [linkMsg, setLinkMsg] = useState('')
  const [reading, setReading] = useState(false)
  const lookupId = useRef(0)
  const formNow  = useRef(form)   // the form as it is now, for code that ran across an await
  formNow.current = form

  // Load token from localStorage on mount
  useEffect(() => {
    try { setToken(localStorage.getItem('pulsepit_gh_token') ?? '') } catch {}
  }, [])

  const saveToken = (t: string) => {
    try { localStorage.setItem('pulsepit_gh_token', t) } catch {}
    setToken(t)
  }
  const clearToken = () => {
    try { localStorage.removeItem('pulsepit_gh_token') } catch {}
    setToken('')
  }

  const set = useCallback(<K extends keyof FormState>(key: K, val: FormState[K]) => {
    setForm(prev => {
      const next = { ...prev, [key]: val }
      // Auto-generate slug from title if slug hasn't been manually edited
      if (key === 'title' && slugify(prev.title) === prev.slug) {
        next.slug = slugify(val as string)
      }
      return next
    })
  }, [])

  // Fill the form in from a link (lib/linkLookup.ts, supabase/functions/fetch-link)
  const lookup = async (force: boolean, raw = link) => {
    if (!normUrl(raw)) { setLinkMsg(raw.trim() ? "That doesn't look like a web address." : 'Paste a link first.'); return }
    const id = ++lookupId.current
    setReading(true)
    setLinkMsg('Reading the page…')
    const { guess, problem } = await lookupLink(raw, token)
    if (id !== lookupId.current) return            // another lookup started
    setReading(false)
    if (!guess) { setLinkMsg(problem ?? "Couldn't read that page."); return }
    setLink(guess.url)
    const { next, filled } = applyGuess(formNow.current, guess, force)
    setForm(next)
    let note = filled.length
      ? `Filled in the ${listOf(filled)} from ${guess.site}. Check it looks right.`
      : 'Nothing new to fill in from that page.'
    if (problem) note += ` ${problem}`
    setLinkMsg(note)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!token) { setStatus({ kind: 'error', msg: 'Please add your GitHub token first.' }); return }
    if (!form.slug) { setStatus({ kind: 'error', msg: 'Slug is required.' }); return }

    setStatus({ kind: 'loading' })

    const dir      = TYPE_TO_DIR[form.type]
    const path     = `content/${dir}/${form.slug}.mdx`
    const content  = buildContent(form)
    const encoded  = btoa(unescape(encodeURIComponent(content)))
    const apiUrl   = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${path}`

    // Check if file already exists (to get SHA for update)
    let sha: string | undefined
    try {
      const check = await fetch(apiUrl, {
        headers: { Authorization: `token ${token}`, Accept: 'application/vnd.github+json' },
      })
      if (check.ok) {
        const data = await check.json() as { sha?: string }
        sha = data.sha
      }
    } catch {}

    const body: Record<string, unknown> = {
      message: `Add resource: ${form.title}`,
      content: encoded,
      branch:  'main',
    }
    if (sha) body.sha = sha

    const res = await fetch(apiUrl, {
      method:  'PUT',
      headers: {
        Authorization:  `token ${token}`,
        Accept:         'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })

    if (res.ok) {
      const data = await res.json() as { content?: { html_url?: string } }
      setStatus({ kind: 'success', url: data.content?.html_url ?? `https://github.com/${REPO_OWNER}/${REPO_NAME}` })
      if (!isEdit) { setForm(EMPTY); setLink(''); setLinkMsg('') }
    } else {
      const err = await res.json() as { message?: string }
      setStatus({ kind: 'error', msg: err.message ?? `GitHub API error ${res.status}` })
    }
  }

  const isLinkType     = LINK_TYPES.has(form.type)
  const isCodeRepo     = form.subcategory === 'releases' && form.minicategory === 'Code Repo'
  const needsLanguage  = form.type === 'code' || isCodeRepo
  const needsVideo     = form.type === 'video'
  const needsSourceUrl = form.type === 'code' || form.type === 'doc' || form.type === 'whitepaper' || form.type === 'chief-delphi' || form.type === 'link'
  const needsBody      = !isLinkType

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      {/* Token */}
      <TokenPanel token={token} onSave={saveToken} onClear={clearToken} />

      {/* Success banner */}
      {status.kind === 'success' && (
        <div className="rounded-lg border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-950/30 px-4 py-4 text-sm text-green-800 dark:text-green-300 space-y-1">
          <p className="font-semibold">{isEdit ? 'Resource updated!' : 'Resource added!'} 🎉</p>
          <p>
            GitHub Actions will rebuild and deploy the site in ~1–2 minutes.{' '}
            <a href={status.url} target="_blank" rel="noopener noreferrer" className="underline">View file on GitHub →</a>
          </p>
          {!isEdit && (
            <button onClick={() => setStatus({ kind: 'idle' })} className="text-xs text-green-600 dark:text-green-400 hover:underline mt-1">
              Add another resource
            </button>
          )}
        </div>
      )}

      {/* Error banner */}
      {status.kind === 'error' && (
        <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          <span className="font-medium">Error: </span>{status.msg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Start from a link */}
        {!isEdit && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Start from a link <span className="font-normal normal-case">(optional)</span></legend>
            <div className="flex gap-2">
              <input
                type="url"
                value={link}
                onChange={e => setLink(e.target.value)}
                onPaste={e => {
                  const pasted = e.clipboardData.getData('text')
                  if (!form.title.trim() && pasted.trim()) setTimeout(() => lookup(false, pasted), 0)
                }}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); lookup(true) } }}
                placeholder="Paste a Chief Delphi thread, YouTube video, GitHub repo, binder…"
                aria-label="Link to fill the form in from"
                aria-describedby="link-msg"
                className="flex-1 min-w-0 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
              />
              <button type="button" onClick={() => lookup(true)} disabled={reading}
                className="shrink-0 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-200 transition-colors">
                {reading ? 'Reading…' : 'Fill in from link'}
              </button>
            </div>
            <p id="link-msg" role="status" aria-live="polite" className="text-xs text-gray-500 dark:text-gray-400 min-h-[1rem]">
              {linkMsg || 'Fills in the title, description, type and category. Pasting a link fills empty fields; the button replaces them.'}
            </p>
          </fieldset>
        )}

        {/* Core metadata */}
        <fieldset className="space-y-4">
          <legend className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Resource details</legend>

          <div>
            <Label>Title *</Label>
            <Input value={form.title} onChange={v => set('title', v)} placeholder="e.g. PID Tuning for FRC Drivetrains" required />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Slug *</Label>
              {isEdit ? (
                <div className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-3 py-2 text-sm text-gray-500 dark:text-gray-400 font-mono">
                  {form.slug}
                </div>
              ) : (
                <Input value={form.slug} onChange={v => set('slug', slugify(v))} placeholder="auto-generated from title" required />
              )}
              <p className="mt-1 text-xs text-gray-500">{isEdit ? 'Slug cannot be changed when editing' : 'URL-safe, lowercase, hyphens only'}</p>
            </div>
            <div>
              <Label>Type *</Label>
              <Select value={form.type} onChange={v => set('type', v)} options={TYPES} />
            </div>
          </div>

          <div>
            <Label>Description *</Label>
            <textarea value={form.description} onChange={e => set('description', e.target.value)} required rows={2}
              placeholder="One or two sentences shown on the resource card."
              className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 transition resize-none" />
          </div>
        </fieldset>

        {/* Classification */}
        <fieldset className="space-y-4">
          <legend className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Classification</legend>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Competition</Label>
              <Select value={form.competition} onChange={v => set('competition', v)} options={COMPETITIONS} />
            </div>
            <div>
              <Label>Subcategory</Label>
              <Select value={form.subcategory} onChange={v => { set('subcategory', v); set('minicategory', '') }} options={SUBCATEGORIES} label={subcategoryLabel} />
            </div>
          </div>

          <div>
            <Label>Mini-category <span className="font-normal text-gray-500">(optional)</span></Label>
            <select value={form.minicategory} onChange={e => set('minicategory', e.target.value)}
              className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 transition">
              <option value="">— none —</option>
              {(MINICATEGORIES[form.subcategory] ?? []).map(m => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Tags <span className="font-normal text-gray-500">(comma-separated)</span></Label>
              <Input value={form.tags} onChange={v => set('tags', v)} placeholder="swerve, drivetrain, pid" />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" checked={form.featured} onChange={e => set('featured', e.target.checked)}
                  className="w-4 h-4 rounded accent-blue-600" />
                <span className="text-sm text-gray-700 dark:text-gray-300">Featured on homepage</span>
              </label>
            </div>
          </div>
        </fieldset>

        {/* Additional links */}
        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Additional links <span className="font-normal normal-case">(optional)</span></legend>
          {form.links.map((link, i) => (
            <div key={i} className="flex gap-2 items-start">
              <div className="flex-1 grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={link.label}
                  onChange={e => {
                    const next = [...form.links]
                    next[i] = { ...next[i], label: e.target.value }
                    set('links', next)
                  }}
                  placeholder="Label (e.g. Chief Delphi post)"
                  className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                />
                <input
                  type="url"
                  value={link.url}
                  onChange={e => {
                    const next = [...form.links]
                    next[i] = { ...next[i], url: e.target.value }
                    set('links', next)
                  }}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                />
              </div>
              <button
                type="button"
                onClick={() => set('links', form.links.filter((_, j) => j !== i))}
                className="mt-2 text-gray-500 hover:text-red-500 transition-colors"
                aria-label="Remove link"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => set('links', [...form.links, { label: '', url: '' }])}
            className="inline-flex items-center gap-1.5 text-sm text-blue-600 dark:text-blue-400 hover:underline"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            Add link
          </button>
        </fieldset>

        {/* Type-specific fields */}
        {(needsLanguage || needsVideo || needsSourceUrl) && (
          <fieldset className="space-y-4">
            <legend className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              {form.type.charAt(0).toUpperCase() + form.type.slice(1)} options
            </legend>
            <div className="grid grid-cols-2 gap-4">
              {needsLanguage && (
                <div>
                  <Label>Language</Label>
                  <select value={form.language} onChange={e => set('language', e.target.value)}
                    className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 transition">
                    <option value="">— select —</option>
                    {LANGUAGES.map(l => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>
              )}
              {needsVideo && (
                <div className={needsLanguage ? '' : 'col-span-2'}>
                  <Label>YouTube URL</Label>
                  <Input value={form.video_url} onChange={v => set('video_url', v)} placeholder="https://youtube.com/watch?v=…" type="url" />
                </div>
              )}
              {needsSourceUrl && (
                <div className={needsLanguage ? '' : 'col-span-2'}>
                  <Label>{form.type === 'whitepaper' ? 'Whitepaper URL' : form.type === 'chief-delphi' ? 'Chief Delphi Post URL' : form.type === 'link' ? 'Link URL' : 'Source URL'}</Label>
                  <Input value={form.source_url} onChange={v => set('source_url', v)}
                    placeholder={form.type === 'chief-delphi' ? 'https://chiefdelphi.com/t/…' : form.type === 'whitepaper' ? 'https://…/whitepaper.pdf' : form.type === 'link' ? 'https://…' : 'https://github.com/…'}
                    type="url" />
                </div>
              )}
            </div>
          </fieldset>
        )}

        {/* Body */}
        {needsBody && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Content (MDX)</legend>
            <textarea value={form.body} onChange={e => set('body', e.target.value)} rows={10}
              placeholder={`## Introduction\n\nWrite your content here using Markdown.\n\n\`\`\`java\n// code blocks supported\n\`\`\``}
              className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 font-mono placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 transition resize-y" />
            <p className="text-xs text-gray-500">Supports full Markdown and fenced code blocks.</p>
          </fieldset>
        )}

        {/* Preview */}
        {form.slug && (
          <details className="group">
            <summary className="cursor-pointer text-xs text-blue-600 dark:text-blue-400 hover:underline list-none">
              Preview generated MDX ↓
            </summary>
            <pre className="mt-2 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4 text-xs overflow-x-auto text-gray-700 dark:text-gray-300 whitespace-pre-wrap break-all">
              {buildContent(form)}
            </pre>
          </details>
        )}

        {/* Submit */}
        <div className="flex items-center gap-4 pt-2">
          <button type="submit" disabled={status.kind === 'loading' || !token}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 py-2.5 text-sm font-medium transition-colors">
            {status.kind === 'loading' ? (isEdit ? 'Saving…' : 'Publishing…') : (isEdit ? 'Save changes to GitHub' : 'Publish to GitHub')}
          </button>
          {!token && (
            <p className="text-xs text-gray-500">Add your GitHub token above to publish.</p>
          )}
        </div>
      </form>
    </div>
  )
}
