import Link from 'next/link'
import type { Resource } from '@/lib/resources'
import { COMPETITION_LABEL, TYPE_LABEL, TYPE_SOURCE, filterLabel } from '@/lib/constants'
import TagBadge from './TagBadge'

export default function ResourceCard({ resource }: { resource: Resource }) {
  const source = TYPE_SOURCE[resource.type]
  const tags   = resource.tags.slice(0, 3)
  const date   = resource.date_updated &&
    new Date(resource.date_updated).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })

  return (
    <Link
      href={`/resources/${resource.slug}`}
      className="group flex flex-col rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 hover:border-blue-600 dark:hover:border-blue-400 hover:shadow-sm transition-all"
    >
      {/* Badges */}
      <div className="flex flex-wrap gap-1.5 mb-3">
        <TagBadge label={TYPE_LABEL[resource.type] ?? resource.type} variant="type" />
        <TagBadge label={COMPETITION_LABEL[resource.competition] ?? resource.competition} variant="competition" />
        {resource.difficulty && <TagBadge label={filterLabel('difficulty', resource.difficulty)} variant="difficulty" />}
      </div>

      {/* Title + description */}
      <h3 className="font-semibold text-gray-900 dark:text-gray-100 group-hover:text-blue-700 dark:group-hover:text-blue-300 transition-colors line-clamp-2 leading-snug">
        {resource.title}
      </h3>
      {source && (
        <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">on {source}</p>
      )}
      <p className="mt-1.5 text-sm text-gray-600 dark:text-gray-400 line-clamp-2 flex-1">
        {resource.description}
      </p>

      {/* Footer: only when there is something to show */}
      {(tags.length > 0 || date) && (
        <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {tags.map(tag => <TagBadge key={tag} label={tag} />)}
          </div>
          {date && (
            <span className="text-xs text-gray-500 dark:text-gray-400 shrink-0">{date}</span>
          )}
        </div>
      )}
    </Link>
  )
}
