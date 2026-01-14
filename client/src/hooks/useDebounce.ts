import { useState, useCallback, useRef } from 'react';

/**
 * Hook to prevent double-clicks on action buttons.
 * Returns a wrapped function that ignores calls within the debounce period.
 * 
 * Usage:
 * const handleClaim = useDebounce(async () => {
 *   await claimTask(taskId);
 * }, 2000);
 */
export function useDebounce<T extends (...args: any[]) => Promise<any>>(
    callback: T,
    delayMs: number = 2000
) {
    const [isLoading, setIsLoading] = useState(false);
    const lastCallRef = useRef<number>(0);

    const debouncedCallback = useCallback(async (...args: Parameters<T>) => {
        const now = Date.now();

        // Ignore if within debounce period or already loading
        if (now - lastCallRef.current < delayMs || isLoading) {
            console.log('[DEBOUNCE] Ignoring duplicate call');
            return;
        }

        lastCallRef.current = now;
        setIsLoading(true);

        try {
            return await callback(...args);
        } finally {
            setIsLoading(false);
        }
    }, [callback, delayMs, isLoading]);

    return { execute: debouncedCallback, isLoading };
}

/**
 * Simple debounce for non-async functions (e.g., navigation)
 */
export function useSimpleDebounce<T extends (...args: any[]) => void>(
    callback: T,
    delayMs: number = 500
) {
    const lastCallRef = useRef<number>(0);

    return useCallback((...args: Parameters<T>) => {
        const now = Date.now();

        if (now - lastCallRef.current < delayMs) {
            return;
        }

        lastCallRef.current = now;
        callback(...args);
    }, [callback, delayMs]);
}
