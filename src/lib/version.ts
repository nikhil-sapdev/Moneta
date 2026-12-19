export const APP_VERSION = '1.9.4'

export type ReleaseNotes = {
  features: string[]
  fixes: string[]
}

const RELEASE_NOTES: Record<string, ReleaseNotes> = {
  '1.9.4': {
    features: [
      'A refresh icon in the header checks for app updates.',
    ],
    fixes: [
      'Estimated net worth now includes future recurring Loan payments.',
    ],
  },
  '1.9.3': {
    features: [],
    fixes: [
      'Estimated net worth now also deducts the total of your Loan category.',
    ],
  },
  '1.9.2': {
    features: [
      'The AI model is picked for you. Moneta reads the model list from your AI service and uses a current model.',
      'If a saved model stops working, Moneta picks a new model and tries again.',
    ],
    fixes: [
      'The setup form has no model field now. Enter only the service and the API key.',
    ],
  },
  '1.9.1': {
    features: [
      'The AI tab now accepts any file, not only photos. Send a PDF, bill, spreadsheet, text file or audio.',
      'Videos are not accepted. Files go only to the AI service and are removed after the reply.',
    ],
    fixes: [
      'Version numbers now always use the third digit for new releases.',
    ],
  },
  '1.9.0': {
    features: [
      'New AI tab: connect Gemini, ChatGPT or OpenRouter and add expenses from chat text.',
      'Send a receipt or payment photo. The AI reads it and the photo is removed after the reply.',
      'Photos are sent only to the AI service. They are not saved to Firebase.',
    ],
    fixes: [
      'The bottom bar now holds five tabs, with AI between Accounts and Settings.',
    ],
  },
  '1.8.0': {
    features: [
      'Account-to-account transfers, recorded balances and monthly transfer history.',
      'One-off and recurring income, with dedicated income categories.',
      'Recurring payments in Home and History, plus an estimated net-worth view.',
      'Dark mode, direct month picking, richer searches and liquid-glass navigation.',
    ],
    fixes: [
      'History charts and expense lists now follow the same selected month.',
      'Savings is shown alongside Need and Want in allocation charts and limits.',
      'New transaction type, subcategory and recurring-status color markers.',
    ],
  },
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
