export const APP_VERSION = '1.7.0'

export type ReleaseNotes = {
  features: string[]
  fixes: string[]
}

const RELEASE_NOTES: Record<string, ReleaseNotes> = {
  '1.7.0': {
    features: [
      'Recurring payments with payoff timelines and monthly expense tracking.',
      'Accounts, starting balances and an estimated net-worth overview.',
      'Multi-currency expenses with a default currency for the app.',
      'Dark mode, settings search, expense search and action confirmations.',
    ],
    fixes: [
      'History now uses one month-controlled pie chart and expense list.',
      'Recurring expenses appear in monthly totals and History automatically.',
      'The navigation is a floating glass bar with clearer touch targets.',
    ],
  },
}

/** Release summary shown after a new PWA version is installed. */
export function releaseNotes(version: string): ReleaseNotes {
  return (
    RELEASE_NOTES[version] ?? {
      features: ['New features and app improvements are ready.'],
      fixes: ['Performance, reliability and usability refinements.'],
    }
  )
}
