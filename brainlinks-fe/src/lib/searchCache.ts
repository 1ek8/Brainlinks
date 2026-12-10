export interface SearchResult {
    _id: string;
    title: string;
    type: string;
}

interface CacheEntry {
    results: SearchResult[];
    cachedAt: number;
}

const MAX_ENTRIES = 100;
const TTL_MS = 60_000;

// Browser-tab memory only. This map is created when the SPA boots, shared by
// every component in the tab, and lost on reload. It never reaches the server.
const cache = new Map<string, CacheEntry>();

const normalizeQuery = (query: string) => query.trim().toLowerCase();

export function getCachedSearch(query: string): SearchResult[] | undefined {
    const key = normalizeQuery(query);
    if (!key) return undefined;

    const entry = cache.get(key);
    if (entry === undefined) return undefined;

    // A TTL on read, with no background timer. Explicit invalidation still
    // handles same-tab edits; this bounds staleness when another tab or device
    // changed the same brain.
    if (Date.now() - entry.cachedAt > TTL_MS) {
        cache.delete(key);
        return undefined;
    }

    // LRU: move the hit to the most-recently-used end.
    cache.delete(key);
    cache.set(key, entry);
    return entry.results;
}

export function setCachedSearch(query: string, results: SearchResult[]): void {
    const key = normalizeQuery(query);
    if (!key) return;

    if (cache.has(key)) cache.delete(key);
    cache.set(key, { results, cachedAt: Date.now() });

    // Even with a TTL, the map must not grow forever.
    while (cache.size > MAX_ENTRIES) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey === undefined) break;
        cache.delete(oldestKey);
    }
}

export function invalidateSearchCache(): void {
    cache.clear();
}

// Auth changes use the same operation, but the separate name makes the intent
// clear at the call sites.
export const clearSearchCache = invalidateSearchCache;
