import { expect, test } from 'vitest'
import { appHref, appPath, isKubeName } from './client'

const app = { instance: 'home', namespace: 'team-a', name: 'web' }

test('a call about an application names its namespace', () => {
  expect(appPath(app, '/logs', { follow: 'true' })).toBe(
    '/api/i/home/applications/web/logs?follow=true&appNamespace=team-a',
  )
  expect(appPath(app, '/resource-tree', {}, 'stream/applications')).toBe(
    '/api/i/home/stream/applications/web/resource-tree?appNamespace=team-a',
  )
})

test('without one the call is left for ArgoCD to resolve', () => {
  expect(appPath({ instance: 'home', name: 'web' })).toBe('/api/i/home/applications/web')
  expect(appHref({ instance: 'home', name: 'web' })).toBe('/apps/home/web')
  expect(appHref(app)).toBe('/apps/home/team-a/web')
})

test('a name cannot climb out of its instance', () => {
  const name = 'x/../../../prod/applications/web'
  expect(new URL(appPath({ instance: 'dev', name }, '/sync'), 'http://h').pathname).toMatch(/^\/api\/i\/dev\//)
  for (const bad of [name, '..', '.', '', 'a?b', 'A']) expect(isKubeName(bad)).toBe(false)
  for (const ok of ['web', 'team-a', 'my.app-2']) expect(isKubeName(ok)).toBe(true)
})
