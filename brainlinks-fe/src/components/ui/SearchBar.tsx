import { useState, useEffect } from "react";
import axios from "axios";
import { BACKEND_URL } from "../../config";
import { getCachedSearch, setCachedSearch, type SearchResult } from "../../lib/searchCache";

const SearchGlyph = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} className="size-4 text-slate-400">
        <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
    </svg>
);

const LoadingDots = () => (
    <span className="flex items-center gap-1" role="status" aria-label="Searching">
        {[0, 150, 300].map((delay) => (
            <span
                key={delay}
                className="search-dot h-1.5 w-1.5 rounded-full bg-purple-600"
                style={{ animationDelay: `${delay}ms` }}
            />
        ))}
    </span>
);

export function SearchBar({ onOpenChat, onSelectResult }: { onOpenChat: (query: string) => void, onSelectResult?: (id: string) => void }) {
    const [query, setQuery] = useState("");
    const [results, setResults] = useState<SearchResult[]>([]);
    const [isOpen, setIsOpen] = useState(false);
    const [isSearching, setIsSearching] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        let cancelled = false;

        if (query.length < 3) {
            setResults([]);
            setIsOpen(false);
            setIsSearching(false);
            return () => {
                cancelled = true;
                controller.abort();
            };
        }

        // A cached query renders instantly: no debounce, no dots, no request.
        const cached = getCachedSearch(query);
        if (cached !== undefined) {
            setIsSearching(false);
            setResults(cached);
            setIsOpen(true);
            return () => {
                cancelled = true;
                controller.abort();
            };
        }

        // The dots start as soon as the query changes (before the debounce)
        // and stay up through the debounce and both search requests.
        setIsSearching(true);
        setIsOpen(false);

        const fetchResults = async () => {
            try {
                const headers = { "Authorization": localStorage.getItem("token") };
                const options = { headers, signal: controller.signal };

                // Semantic search first
                let matched: SearchResult[] = [];
                try {
                    const res = await axios.get(`${BACKEND_URL}/api/v1/content/search`, {
                        ...options,
                        params: { q: query },
                    });
                    matched = res.data?.content || [];
                } catch (e) {
                    if (axios.isCancel(e) || cancelled) return;// superseded by a newer query
                }

                if (cancelled) return;

                // Fallback: title substring search if semantic returned nothing
                if (matched.length === 0) {
                    try {
                        const res = await axios.get(`${BACKEND_URL}/api/v1/content/title`, {
                            ...options,
                            params: { searchValue: query },
                        });
                        matched = res.data?.content || [];
                    } catch (e) {
                        if (axios.isCancel(e) || cancelled) return;
                    }
                }

                if (cancelled) return;

                // Cache successful results, including an empty list, so
                // repeating the same query is instant.
                setCachedSearch(query, matched);

                // Hide the dots in the same render that opens the dropdown.
                setIsSearching(false);
                setResults(matched);
                setIsOpen(true);
            } catch (e) {
                if (axios.isCancel(e) || cancelled) return;
                console.error("Search failed");
                setIsSearching(false);
                setResults([]);
                setIsOpen(true);
            }
        };

        const timeoutId = setTimeout(fetchResults, 400); // Debounce
        return () => {
            cancelled = true;
            clearTimeout(timeoutId);
            // Abort any in-flight search the moment the query changes or the
            // component unmounts, so a stale response can never overwrite the
            // results of a newer query.
            controller.abort();
        };
    }, [query]);

    return (
        <div className="relative w-full max-w-lg">
            <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center">
                    {isSearching ? <LoadingDots /> : <SearchGlyph />}
                </span>
                <input
                    type="text"
                    placeholder="Ask your brain..."
                    className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-4 text-[15px] text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-purple-600 focus:ring-4 focus:ring-purple-600/10"
                    value={query}
                    onChange={(e) => {
                        const next = e.target.value;
                        setQuery(next);
                        if (next.length >= 3) {
                            const cached = getCachedSearch(next);
                            if (cached !== undefined) {
                                // Render the cached list immediately; the
                                // effect will see the same hit and skip the
                                // debounce entirely.
                                setResults(cached);
                                setIsSearching(false);
                                setIsOpen(true);
                            } else {
                                // Immediate feedback, before the effect and debounce run.
                                setIsSearching(true);
                                setIsOpen(false);
                            }
                        } else {
                            setIsSearching(false);
                        }
                    }}
                    onBlur={() => setTimeout(() => setIsOpen(false), 200)}
                    onFocus={() => { if (!isSearching && results.length > 0) setIsOpen(true); }}
                    aria-busy={isSearching}
                />
            </div>

            {isOpen && query.length >= 3 && (
                <div className="absolute top-full mt-1 w-full bg-white border shadow-lg rounded-md z-50 overflow-hidden">
                    <div 
                        className="p-3 border-b text-sm text-purple-600 font-medium cursor-pointer hover:bg-purple-50 flex items-center gap-2"
                        onClick={() => {
                            onOpenChat(query);
                            setIsOpen(false);
                        }}
                    >
                        Answer using LLM
                    </div>
                    {results.length > 0 ? results.map(item => (
                        <div key={item._id} className="p-3 border-b hover:bg-gray-50 cursor-pointer" onClick={() => {
                            onSelectResult?.(item._id);
                            setIsOpen(false);
                        }}>
                            <p className="font-medium text-sm">{item.title}</p>
                            <span className="text-xs text-gray-400">{item.type}</span>
                        </div>
                    )) : (
                        <div className="p-3 text-sm text-gray-500">No results found in brain</div>
                    )}
                </div>
            )}
        </div>
    );
}

