// Shared constants — safe to import in both server and client components

export type Subcategory = 'design' | 'mechanical' | 'electrical' | 'software' | 'business' | 'media' | 'scouting' | 'miscellaneous'

export const SUBCATEGORIES: Subcategory[] = [
  'design', 'mechanical', 'electrical', 'software',
  'business', 'media', 'scouting', 'miscellaneous',
]

export const MINICATEGORIES: Record<Subcategory, string[]> = {
  design:        ['CAD', 'Prototyping', 'Ergonomics', 'Aesthetics'],
  mechanical:    ['Drivetrain', 'Intake', 'Shooter', 'Climber', 'Arm', 'Elevator', 'Bumpers'],
  electrical:    ['Wiring', 'Power', 'Sensors', 'Motors', 'Pneumatics'],
  software:      ['Autonomous', 'Teleop', 'Vision', 'Controls', 'Simulation'],
  business:      ['Impact', 'Outreach', 'Fundraising', 'Sustainability'],
  media:         ['Photography', 'Video', 'Social Media', 'Branding'],
  scouting:      ['Match Scouting', 'Pit Scouting', 'Data Analysis', 'Strategy', 'Alliance Selection'],
  miscellaneous: ['Superpit', 'How to Start a Team', 'Safety'],
}

// ── Display labels ─────────────────────────────────────────────────────────────
// Frontmatter values are slugs; these are the words people read on the site.

export const TYPE_LABEL: Record<string, string> = {
  guide:          'Guide',
  code:           'Code',
  video:          'Video',
  doc:            'Doc',
  whitepaper:     'Whitepaper',
  'chief-delphi': 'Forum thread',
  link:           'Link',
}

export const TYPE_PLURAL: Record<string, string> = {
  guide:          'Guides',
  code:           'Code examples',
  video:          'Videos',
  doc:            'Docs',
  whitepaper:     'Whitepapers',
  'chief-delphi': 'Forum threads',
  link:           'Links',
}

/** Where an outside resource lives, shown as a quiet byline on cards. */
export const TYPE_SOURCE: Record<string, string> = {
  'chief-delphi': 'Chief Delphi',
}

export const COMPETITION_LABEL: Record<string, string> = {
  frc:  'FRC',
  ftc:  'FTC',
  both: 'FRC & FTC',
}

const UPPER_WORDS = new Set(['cad', 'frc', 'ftc', 'c++'])

/** Label for any filter value: known labels first, then sentence case. */
export function filterLabel(key: string, value: string): string {
  if (key === 'type') return TYPE_LABEL[value] ?? value
  if (key === 'competition') return COMPETITION_LABEL[value] ?? value.toUpperCase()
  if (UPPER_WORDS.has(value.toLowerCase())) return value.toUpperCase()
  return value.charAt(0).toUpperCase() + value.slice(1)
}
