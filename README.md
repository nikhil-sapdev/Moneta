# Moneta

Moneta is a small multi-currency expense tracker. It is a PWA, so you can
install it on your phone or computer and it keeps working offline.

Live app: <https://nikhil-sapdev.github.io/Moneta/>

## Screenshots

The screenshots use made-up sample data.

| Home | Where it went | Add an expense |
| :---: | :---: | :---: |
| <img src="docs/screenshots/home.png" width="250" alt="Home with the monthly budget and Need/Want/Savings limits"> | <img src="docs/screenshots/home-recent.png" width="250" alt="Spending by category and recent expenses in different currencies"> | <img src="docs/screenshots/add-expense.png" width="250" alt="New expense sheet with a currency picker"> |

| History | Default currency and budget | Cloud sync and backup |
| :---: | :---: | :---: |
| <img src="docs/screenshots/history.png" width="250" alt="Spending by month and a subcategory chart"> | <img src="docs/screenshots/settings.png" width="250" alt="Settings with the default currency, budget and limits"> | <img src="docs/screenshots/settings-data.png" width="250" alt="Settings with cloud sync and backup"> |

## Features

- **Transfers**: move money between accounts without counting it as spending
  or income, and review transfers by month.
- **Income**: record one-off or recurring income with dedicated income categories.
  Income is shown in History and net worth, but does not use Need/Want/Savings.
- **Accounts**: add cash, current and savings accounts, or credit cards, then
  choose where each expense belongs.
- **Multi-currency**: pick a default currency in Settings, and change the
  currency on any expense. New expenses start in your default currency.
  Totals, charts, your budget and limits are shown in the default currency,
  and other currencies are converted at recent exchange rates.
- **Quick expense entry**: add an amount, category, date and note, and edit or
  delete it later.
- **Recurring payments**: keep monthly bills and debt payments, see past and
  upcoming occurrences, and spot each payment's end date on a payoff timeline.
  Due recurring payments are included in monthly spending and History.
- **Estimated net worth**: compare account starting balances and savings with
  all spending, including recurring payments, in the Overview tab.
- **Appearance**: choose Light, Dark or System mode in Settings.
- **Monthly budget**: set a budget and see how much is left, or how far over
  you are.
- **Need / Want / Savings limits**: tag each expense and track it against its
  own limit.
- **Custom categories**: use the defaults, or add, rename and delete your own.
- **Charts**: see where the money went this month, and compare spending across
  months in History.
- **History**: browse past months, with a category breakdown for each.
- **Backup**: export all data to a JSON file and import it back.
- **Cloud sync**: sign in with Google to back up your data and use it on more
  than one device.
- **Works offline and installs as an app**: your data stays on your device
  unless you turn on cloud sync.
