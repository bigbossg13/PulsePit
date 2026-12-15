import Link from 'next/link'
import type { Metadata } from 'next'
import SearchTrigger from '@/components/SearchTrigger'
import ResourceCard from '@/components/ResourceCard'
import { getFeaturedResources, getRecentResources, getAllResources } from '@/lib/resources'
import { COMPETITION_LABEL, TYPE_PLURAL } from '@/lib/constants'

export const metadata: Metadata = {
  title: 'PulsePit — FRC & FTC Resource Hub',
  description:
    'The central knowledge base for FIRST Robotics teams. Find guides, code examples, videos, and reference docs — all in one place.',
}

// ── Sub-sections ───────────────────────────────────────────────────────────────

function SectionHeader({
  id,
  title,
  href,
  linkLabel = 'View all',
}: {
  id?: string
  title: string
  href?: string
  linkLabel?: string
}) {
  return (
    <div className="flex items-center justify-between mb-6">
      <h2 id={id} className="text-xl font-semibold text-gray-900 dark:text-gray-100">{title}</h2>
      {href && (
        <Link
          href={href}
          className="text-sm text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
        >
          {linkLabel}
          <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>
          </svg>
        </Link>
      )}
    </div>
  )
}

// ── Hero ───────────────────────────────────────────────────────────────────────

function Hero() {
  const all = getAllResources()
  const competitions = (['frc', 'ftc'] as const)
    .filter(c => all.some(r => r.competition === c))
    .map(c => ({ label: COMPETITION_LABEL[c], href: `/resources/?competition=${c}` }))
  const types = TYPE_ORDER
    .filter(t => all.some(r => r.type === t))
    .map(t => ({ label: TYPE_PLURAL[t], href: `/resources/?type=${t}` }))

  return (
    <section aria-labelledby="hero-title" className="bg-brand text-brand-ink dark:bg-[#1f1a14] dark:text-gray-100 border-b border-brand-strong/30 dark:border-gray-800">
      <div className="mx-auto max-w-4xl px-4 py-12 sm:py-16 text-center sm:px-6 lg:px-8">
        <h1 id="hero-title" className="text-4xl font-bold tracking-tight sm:text-5xl text-balance">
          The <em>FIRST</em> Robotics knowledge hub
        </h1>

        <p className="mt-4 text-lg text-brand-muted dark:text-[#d9c7ad] max-w-2xl mx-auto leading-relaxed">
          Guides, build threads, code and reference for FRC and FTC teams, all in one place.
        </p>

        <div className="mt-7 flex justify-center">
          <SearchTrigger large />
        </div>

        {/* Quick filters: only for things the library actually has */}
        <ul className="mt-5 flex flex-wrap justify-center gap-2" aria-label="Quick filters">
          {[...competitions, ...types].map(f => (
            <li key={f.href}>
              <Link
                href={f.href}
                className="inline-flex rounded-full border border-brand-ink/25 dark:border-gray-600 bg-white/60 dark:bg-white/5 px-4 py-1.5 text-sm font-medium text-brand-ink dark:text-gray-100 hover:bg-white dark:hover:bg-white/10 transition-colors"
              >
                {f.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

// ── Browse by type ─────────────────────────────────────────────────────────────

const TYPE_ORDER = ['guide', 'chief-delphi', 'code', 'video', 'doc', 'whitepaper', 'link'] as const

const TYPE_BLURB: Record<string, string> = {
  guide:          'Step-by-step tutorials for programming, mechanical and strategy',
  'chief-delphi': 'Pit builds, wiring tips and lessons teams shared on Chief Delphi',
  code:           'Reusable libraries and examples in Java, Python, Kotlin and more',
  video:          'Visual walkthroughs and competition breakdowns',
  doc:            'API references, framework guides and technical specifications',
  whitepaper:     'Long-form write-ups from teams',
  link:           'Useful sites and tools from around the community',
}

function QuickLinks() {
  const all = getAllResources()
  // Hide types with nothing in them yet; an empty tile is a dead end.
  const links = TYPE_ORDER
    .map(t => ({ type: t, count: all.filter(r => r.type === t).length }))
    .filter(l => l.count > 0)

  if (links.length === 0) return null

  return (
    <section aria-labelledby="browse-title">
      <SectionHeader id="browse-title" title="Browse by type" href="/resources/" linkLabel="All resources" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {links.map(({ type, count }) => (
          <Link
            key={type}
            href={`/resources/?type=${type}`}
            className="group rounded-xl border border-gray-200 dark:border-gray-800 border-t-4 border-t-brand p-5 transition-all hover:border-blue-600 dark:hover:border-blue-400 hover:border-t-brand hover:shadow-sm"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-semibold text-gray-900 dark:text-gray-100 group-hover:text-blue-700 dark:group-hover:text-blue-300 transition-colors">
                {TYPE_PLURAL[type]}
              </h3>
              <span className="text-sm text-gray-500 dark:text-gray-400 tabular-nums shrink-0">
                {count}
              </span>
            </div>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400 leading-relaxed line-clamp-2">
              {TYPE_BLURB[type]}
            </p>
          </Link>
        ))}
      </div>
    </section>
  )
}

// ── Featured + recently added ──────────────────────────────────────────────────

// With only one or two picks a "Featured" row looks unfinished, so below this
// many the picks simply join "Recently added".
const MIN_FEATURED = 3

function FeaturedResources() {
  const featured = getFeaturedResources()
  if (featured.length < MIN_FEATURED) return null

  return (
    <section aria-labelledby="featured-title">
      <SectionHeader id="featured-title" title="Featured" href="/resources/?featured=true" linkLabel="Browse all" />
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {featured.slice(0, 6).map(r => (
          <ResourceCard key={r.slug} resource={r} />
        ))}
      </div>
    </section>
  )
}

function RecentlyAdded() {
  const featured = getFeaturedResources()
  const shownAbove = new Set(featured.length >= MIN_FEATURED ? featured.map(r => r.slug) : [])
  const recent = getRecentResources(12).filter(r => !shownAbove.has(r.slug)).slice(0, 6)

  if (recent.length === 0) return null

  return (
    <section aria-labelledby="recent-title">
      <SectionHeader id="recent-title" title="Recently added" href="/resources/?sort=newest" linkLabel="View all" />
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {recent.map(r => <ResourceCard key={r.slug} resource={r} />)}
      </div>
    </section>
  )
}

// ── Contribute CTA ─────────────────────────────────────────────────────────────

function ContributeCTA() {
  return (
    <section aria-labelledby="contribute-title" className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900 p-8 text-center">
      <h2 id="contribute-title" className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-2">
        Know a great resource we&rsquo;re missing?
      </h2>
      <p className="text-sm text-gray-600 dark:text-gray-400 max-w-md mx-auto mb-5">
        PulsePit is maintained by teams like yours. Send us a link or a write-up and help
        other teams build faster.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link
          href="/submit/"
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-sm font-medium transition-colors"
        >
          Submit a resource
        </Link>
        <a
          href="https://github.com/bigbossg13/PulsePit"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950 hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300 px-4 py-2 text-sm font-medium transition-colors"
        >
          Contribute on GitHub
        </a>
      </div>
    </section>
  )
}

// ── Page ───────────────────────────────────────────────────────────────────────

export default function HomePage() {
  return (
    <main id="main">
      <Hero />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 space-y-14">
        <QuickLinks />
        <FeaturedResources />
        <RecentlyAdded />
        <ContributeCTA />
      </div>
    </main>
  )
}
