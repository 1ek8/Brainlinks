export interface SearchResult {
    _id: string;
    title: string;
    type: string;
}

const MAX_ENTRIES = 100;

// Browser-tab memory only. This map is created when the SPA boots, shared by
// every component in the tab, and lost on reload. It never reaches the server.
const cache = new Map<string, SearchResult[]>();

const normalizeQuery = (query: string) => query.trim().toLowerCase();

export function getCachedSearch(query: string): SearchResult[] | undefined {
    const key = normalizeQuery(query);
    if (!key) return undefined;

    const results = cache.get(key);
    if (results === undefined) return undefined;

    // LRU: move the hit to the most-recently-used end.
    cache.delete(key);
    cache.set(key, results);
    return results;
}

export function setCachedSearch(query: string, results: SearchResult[]): void {
    const key = normalizeQuery(query);
    if (!key) return;

    if (cache.has(key)) cache.delete(key);
    cache.set(key, results);

    // Even without a TTL, the map must not grow forever.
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
