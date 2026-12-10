import { useLayoutEffect } from 'react';

const MARGIN = 8;
const GAP = 4;

// Place a floating panel (position: fixed) next to an anchor element, so it hovers over the page
// and never takes space in the layout or grows a scrolling parent (dialog body, drawer).
// It opens below the anchor, flips above when there is more room there, and stays inside the
// viewport. Position is written straight to the element (no state), and kept in sync on
// scroll, resize and when the panel changes size (for example a 6-week month).
// active: true while the panel is mounted. matchWidth: make the panel as wide as the anchor.
export function useAnchoredPosition(anchorRef, floatingRef, active, { matchWidth = false } = {}) {
    useLayoutEffect(() => {
        if (!active) return undefined;
        const anchor = anchorRef.current;
        const floating = floatingRef.current;
        if (!anchor || !floating) return undefined;

        function place() {
            const a = anchor.getBoundingClientRect();
            if (matchWidth) floating.style.width = `${a.width}px`; // before measuring
            const width = floating.offsetWidth;
            const height = floating.offsetHeight;
            const viewWidth = document.documentElement.clientWidth;
            const viewHeight = window.innerHeight;

            const roomBelow = viewHeight - a.bottom - GAP - MARGIN;
            const roomAbove = a.top - GAP - MARGIN;
            const flip = height > roomBelow && roomAbove > roomBelow;

            const rawTop = flip ? a.top - GAP - height : a.bottom + GAP;
            const top = Math.max(MARGIN, Math.min(rawTop, viewHeight - height - MARGIN));
            const left = Math.max(MARGIN, Math.min(a.left, viewWidth - width - MARGIN));

            floating.style.top = `${top}px`;
            floating.style.left = `${left}px`;
            floating.dataset.placement = flip ? 'top' : 'bottom';
        }

        place();
        window.addEventListener('resize', place);
        window.addEventListener('scroll', place, true);
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
        observer?.observe(floating);
        return () => {
            window.removeEventListener('resize', place);
            window.removeEventListener('scroll', place, true);
            observer?.disconnect();
        };
    }, [active, anchorRef, floatingRef, matchWidth]);
}
