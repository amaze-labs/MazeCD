import { expect, test } from 'vitest'
import { appHref, appPath } from './client'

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
