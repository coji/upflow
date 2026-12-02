type CacheEntry = { data: Promise<unknown>; expires: number }

const orgCacheStore = new Map<string, Map<string, CacheEntry>>()

function getOrgStore(orgId: string): Map<string, CacheEntry> {
  let store = orgCacheStore.get(orgId)
  if (!store) {
    store = new Map()
    orgCacheStore.set(orgId, store)
  }
  return store
}

export function getOrgCachedData<T>(
  orgId: string,
  key: string,
  loader: () => Promise<T>,
  ttl = 300000,
): Promise<T> {
  const now = Date.now()
  const store = getOrgStore(orgId)
  const entry = store.get(key)
  if (entry && entry.expires > now) {
    return entry.data as Promise<T>
  }
  const promise = loader()
  store.set(key, { data: promise, expires: now + ttl })
  promise.catch(() => {
    if (store.get(key)?.data === promise) {
      store.delete(key)
    }
  })
  return promise
}

export const clearOrgCache = (orgId: string) => {
  orgCacheStore.delete(orgId)
}

export const clearAllCache = () => {
  orgCacheStore.clear()
}
