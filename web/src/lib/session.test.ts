import { describe, expect, test, vi } from 'vitest'
import { ApiError } from '../api/client'
import { checkSession, loginError } from './session'

const run = async (...answers: (Error | null)[]) => {
  const onAnswer = vi.fn()
  const onUnreachable = vi.fn()
  await checkSession({
    ask: async () => {
      const a = answers.shift()
      if (a) throw a
    },
    onAnswer,
    onUnreachable,
    wait: async () => {},
    signal: new AbortController().signal,
  })
  return { answers: onAnswer.mock.calls.flat(), unreachable: onUnreachable.mock.calls.length }
}

describe('checkSession', () => {
  test('only a 401 is a no', async () => {
    expect(await run(new ApiError(401, 'x'))).toEqual({ answers: [false], unreachable: 0 })
  })

  test('a server that does not answer is asked again, not taken for a logout', async () => {
    expect(await run(new TypeError('Failed to fetch'), new ApiError(502, 'x'), null)).toEqual({
      answers: [true],
      unreachable: 2,
    })
  })
})

test('a login failure blames the password only when the server checked it', () => {
  expect(loginError(new ApiError(401, 'x'))).toContain('password was not accepted')
  expect(loginError(new ApiError(429, 'x'))).toContain('Too many attempts')
  expect(loginError(new ApiError(502, 'x'))).toContain('did not answer')
  expect(loginError(new TypeError('Failed to fetch'))).toContain('did not answer')
})
