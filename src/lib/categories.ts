import { CATEGORIES, type Category } from '../types'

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

/** Fallback for an expense whose category no longer exists. */
export function fallbackCategory(): Category {
  return current[0] ?? CATEGORIES[0]
}

export function categoryOf(id: string): Category {
  return current.find((c) => c.id === id) ?? fallbackCategory()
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

/**
 * Category that takes the expenses of a removed category.
 * "Other" is best, then the first one left.
 */
export function replacementCategory(
  remaining: Category[],
  removedId: string,
): Category {
  return (
    remaining.find((c) => c.id === 'other') ??
    remaining.find((c) => c.id !== removedId) ??
    CATEGORIES[6]
  )
}

export const MAX_CATEGORY_LABEL = 20
