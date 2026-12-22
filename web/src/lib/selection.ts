/**
 * Which resources a sync is for. `null` is "all of them", and it is a
 * different answer from naming each one: the application streams while the
 * sheet is open, and a resource that appears in the meantime belongs to "all"
 * but not to a list somebody ticked before it existed.
 */
export type Selection = ReadonlySet<string> | null

export const isSelected = (s: Selection, key: string) => s === null || s.has(key)

/** The selection made of `keys`: covering everything there is means "all". */
export const select = (keys: string[], all: string[]): Selection =>
  keys.length === all.length ? null : new Set(keys)

export const toggle = (s: Selection, key: string, all: string[]): Selection =>
  select(
    all.filter((k) => isSelected(s, k) !== (k === key)),
    all,
  )
