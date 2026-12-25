import { useEffect, useLayoutEffect } from 'react'

/** `useLayoutEffect`, minus the warning React 18 logs for it during SSR. */
export const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect
