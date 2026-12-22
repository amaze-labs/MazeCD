import { QueryClient, useQuery } from '@tanstack/react-query'
import { api, appPath, type AppRef } from './client'
import type {
  AppDetail,
  AppsResponse,
  InstanceInfo,
  ManagedResources,
  ManifestsResponse,
  ResourceTree,
} from './types'

/** Foreground poll interval, and no longer the way state arrives: `lib/live.ts`
 * holds ArgoCD's watch streams open and writes into this cache. The poll is
 * the fallback for an instance whose stream cannot be held open at all, which
 * is why it is a third of a minute rather than eight seconds.
 * refetchIntervalInBackground stays false, so the timer is suspended while the
 * tab is hidden and the battery is left alone. */
const POLL_MS = 30_000

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        refetchInterval: POLL_MS,
        refetchIntervalInBackground: false,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        staleTime: 0,
        retry: 1,
      },
    },
  })
}

export const useApps = () =>
  useQuery({ queryKey: ['apps'], queryFn: () => api.get<AppsResponse>('/api/apps') })

export const useInstances = () =>
  useQuery({
    queryKey: ['instances'],
    queryFn: () => api.get<InstanceInfo[]>('/api/instances'),
    refetchInterval: 60_000,
  })

/** The namespace comes last, so `[kind, instance, name]` still matches as a
 * prefix whatever namespace the screen was opened with. */
export const appKey = (kind: string, app: AppRef) => [kind, app.instance, app.name, app.namespace ?? '']

export const useAppDetail = (app: AppRef) =>
  useQuery({
    queryKey: appKey('app', app),
    queryFn: () => api.get<AppDetail>(appPath(app)),
  })

export const useResourceTree = (app: AppRef) =>
  useQuery({
    queryKey: appKey('tree', app),
    queryFn: () => api.get<ResourceTree>(appPath(app, '/resource-tree')),
  })

/** The diff, and the desired manifests. Both are mounted only while their
 * sheet is open and both are expensive upstream — managed-resources makes the
 * instance render the application and compare every resource — so neither
 * joins the 30s poll. What the operator opened is a reading of the moment
 * they opened it; the Refresh button behind the sheet is how it is retaken. */
export const useManagedResources = (app: AppRef) =>
  useQuery({
    queryKey: appKey('diff', app),
    queryFn: () =>
      api.get<ManagedResources>(appPath(app, '/managed-resources')),
    refetchInterval: false,
  })

export const useManifests = (app: AppRef) =>
  useQuery({
    queryKey: appKey('manifests', app),
    queryFn: () => api.get<ManifestsResponse>(appPath(app, '/manifests')),
    refetchInterval: false,
  })
