import { expect, test } from 'vitest'
import { isSelected, select, toggle } from './selection'

const all = ['a', 'b', 'c']

test('a resource that appears later belongs to "all" and not to an explicit list', () => {
  expect(isSelected(select(all, all), 'new')).toBe(true)
  expect(isSelected(select(['a'], all), 'new')).toBe(false)
  expect(isSelected(select([], all), 'new')).toBe(false)
})

test('unticking one leaves the rest, and ticking it back is "all" again', () => {
  const without = toggle(null, 'b', all)
  expect(all.filter((k) => isSelected(without, k))).toEqual(['a', 'c'])
  expect(toggle(without, 'b', all)).toBeNull()
})
