import { useEffect, useRef } from 'react';

// Call handler when a pointer press lands outside the element held by ref.
// enabled: attach the listener only while a popup is open.
export function useClickOutside(ref, handler, enabled = true) {
    // Keep the latest handler without re-attaching the listener.
    const handlerRef = useRef(handler);
    useEffect(() => {
        handlerRef.current = handler;
    });

    useEffect(() => {
        if (!enabled) return undefined;
        function handlePointerDown(event) {
            const element = ref.current;
            if (!element) return;
            // composedPath() still lists the element when the clicked node was replaced during a
            // re-render (a node removed from the page is not "contained" any more).
            const inside = event.composedPath
                ? event.composedPath().includes(element)
                : element.contains(event.target);
            // A target that is no longer in the page is not an outside click.
            if (!inside && document.contains(event.target)) handlerRef.current(event);
        }
        document.addEventListener('pointerdown', handlePointerDown);
        return () => document.removeEventListener('pointerdown', handlePointerDown);
    }, [ref, enabled]);
}
