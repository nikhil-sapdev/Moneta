import { CATEGORIES, type Category } from '../types'

/** Fallback for an expense whose category no longer exists. */
export const OTHER_CATEGORY: Category =
  CATEGORIES.find((c) => c.id === 'other') ?? CATEGORIES[CATEGORIES.length - 1]

/** Colors for new categories, used in order. */
const PALETTE = [
  '#c25b3b',
  '#2f7b9e',
  '#7b5bb0',
  '#b0457a',
  '#3f8c5f',
  '#a8862f',
  '#5f6b7a',
]

let current: Category[] = CATEGORIES

/** Keep lookups in step with the saved state. App calls this before it renders. */
export function setCategoryList(next: Category[]): void {
  current = next.length > 0 ? next : CATEGORIES
}

export function categoryList(): Category[] {
  return current
}

export function categoryOf(id: string): Category {
  return current.find((c) => c.id === id) ?? OTHER_CATEGORY
}

/** Build a user category with a fresh id and the next color in the palette. */
export function makeCategory(
  label: string,
  emoji: string,
  existing: Category[],
): Category {
  return {
    id: crypto.randomUUID(),
    label,
    emoji: emoji || '🏷️',
    color: PALETTE[existing.length % PALETTE.length],
  }
}

export const MAX_CATEGORY_LABEL = 20
