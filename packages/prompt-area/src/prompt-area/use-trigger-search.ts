'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { TriggerConfig, TriggerSuggestion } from './types'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type UseTriggerSearchReturn = {
  suggestions: TriggerSuggestion[]
  suggestionsLoading: boolean
  suggestionsError: string | null
  /** Run a search for the given query using the trigger's onSearch config. */
  search: (query: string, config: TriggerConfig) => void
  /** Cancel any in-flight search and reset state. */
  reset: () => void
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * Manages async trigger search lifecycle: debouncing, AbortController
 * cancellation, race-condition prevention, loading/error state.
 *
 * Extracted from `usePromptArea` so the main hook stays focused on
 * editing concerns while this hook owns the data-fetching side.
 */
export function useTriggerSearch(): UseTriggerSearchReturn {
  const [suggestions, setSuggestions] = useState<TriggerSuggestion[]>([])
  const [suggestionsLoading, setSuggestionsLoading] = useState(false)
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null)

  // Version counter – belt-and-suspenders alongside AbortController
  const searchVersion = useRef(0)
  // AbortController for cancelling in-flight async searches
  const abortController = useRef<AbortController | null>(null)
  // Debounce timer for search queries
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const reset = useCallback(() => {
    abortController.current?.abort()
    if (debounceTimer.current) clearTimeout(debounceTimer.current)
    // Keep the previous array when already empty: reset runs on every
    // trigger-less keystroke, and a fresh [] would defeat React's setState
    // bailout and force a render of the whole PromptArea per keystroke.
    setSuggestions((prev) => (prev.length === 0 ? prev : []))
    setSuggestionsLoading(false)
    setSuggestionsError(null)
  }, [])

  const search = useCallback((query: string, config: TriggerConfig) => {
    if (!config.onSearch) return

    // Cancel any previous in-flight request and pending debounce
    abortController.current?.abort()
    if (debounceTimer.current) clearTimeout(debounceTimer.current)

    setSuggestionsLoading(true)
    setSuggestionsError(null)
    searchVersion.current++
    const version = searchVersion.current

    const controller = new AbortController()
    abortController.current = controller
    const { onSearch, onSearchError, searchDebounceMs } = config

    const executeSearch = () => {
      const fail = (error: unknown) => {
        if (controller.signal.aborted || searchVersion.current !== version) return
        // Silently ignore AbortError (expected when superseded)
        if (error instanceof DOMException && error.name === 'AbortError') return
        setSuggestionsError(error instanceof Error ? error.message : 'Search failed')
        setSuggestionsLoading(false)
        onSearchError?.(error)
      }

      let result: ReturnType<typeof onSearch>
      try {
        result = onSearch(query, { signal: controller.signal })
      } catch (error) {
        fail(error)
        return
      }

      if (result instanceof Promise) {
        void result.then((items) => {
          if (controller.signal.aborted || searchVersion.current !== version) return
          setSuggestions(items)
          setSuggestionsLoading(false)
        }, fail)
      } else {
        setSuggestions(result)
        setSuggestionsLoading(false)
      }
    }

    // Debounce subsequent searches but fire immediately for the initial empty query
    if (searchDebounceMs && searchDebounceMs > 0 && query.length > 0) {
      debounceTimer.current = setTimeout(executeSearch, searchDebounceMs)
    } else {
      executeSearch()
    }
  }, [])

  // Clean up on unmount
  useEffect(() => {
    return () => {
      abortController.current?.abort()
      if (debounceTimer.current) clearTimeout(debounceTimer.current)
    }
  }, [])

  return {
    suggestions,
    suggestionsLoading,
    suggestionsError,
    search,
    reset,
  }
}
