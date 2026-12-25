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

  // AbortController for cancelling in-flight async searches
  const abortController = useRef<AbortController | null>(null)
  // Debounce timer for search queries
  const debounceTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const cancel = useCallback(() => {
    abortController.current?.abort()
    clearTimeout(debounceTimer.current)
  }, [])

  const reset = useCallback(() => {
    cancel()
    // Keep the previous array when already empty: reset runs on every
    // trigger-less keystroke, and a fresh [] would defeat React's setState
    // bailout and force a render of the whole PromptArea per keystroke.
    setSuggestions((prev) => (prev.length === 0 ? prev : []))
    setSuggestionsLoading(false)
    setSuggestionsError(null)
  }, [cancel])

  const search = useCallback(
    (query: string, config: TriggerConfig) => {
      if (!config.onSearch) return

      cancel()

      setSuggestionsLoading(true)
      setSuggestionsError(null)

      const controller = new AbortController()
      abortController.current = controller
      const { signal } = controller
      const { onSearch, onSearchError, searchDebounceMs } = config

      const succeed = (items: TriggerSuggestion[]) => {
        setSuggestions(items)
        setSuggestionsLoading(false)
      }
      const fail = (error: unknown) => {
        // An AbortError is expected when a newer search has replaced this one
        if (signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) return
        setSuggestionsError(error instanceof Error ? error.message : 'Search failed')
        setSuggestionsLoading(false)
        onSearchError?.(error)
      }

      const executeSearch = () => {
        let result: ReturnType<typeof onSearch>
        try {
          result = onSearch(query, { signal })
        } catch (error) {
          fail(error)
          return
        }

        if (result instanceof Promise) {
          void result.then((items) => {
            if (!signal.aborted) succeed(items)
          }, fail)
        } else {
          succeed(result)
        }
      }

      // Debounce subsequent searches but fire immediately for the initial empty query
      if (searchDebounceMs && searchDebounceMs > 0 && query) {
        debounceTimer.current = setTimeout(executeSearch, searchDebounceMs)
      } else {
        executeSearch()
      }
    },
    [cancel],
  )

  // Clean up on unmount
  useEffect(() => cancel, [cancel])

  return {
    suggestions,
    suggestionsLoading,
    suggestionsError,
    search,
    reset,
  }
}
