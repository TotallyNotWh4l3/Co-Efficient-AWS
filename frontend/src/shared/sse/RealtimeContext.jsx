// ===================================================
// ファイル名: RealtimeContext.jsx
// 概要: リアルタイム更新の入口 (AWS版: ポーリング)
//       旧: EventSource で /api/sse に常時接続していた。
//       新: GET /api/events を定期的に呼び、受け取ったイベントを今までと同じ
//           subscribe(url, eventName, callback) で各フックに配信する。
//           フック側は callback(event) の event.data (JSON文字列) を読むだけなので
//           変更不要。ポーリング間隔は VITE_POLL_INTERVAL_MS (既定 10000ms)。
//           Lambda のリクエスト数 (無料枠 100万回/月) に直結するので下げすぎ注意。
// ===================================================
import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";
import apiClient from "../api/apiClient";
import { createPoller } from "./poller";

const RealtimeContext = createContext(null);

const POLL_INTERVAL_MS = Math.max(
    2000,
    Number(import.meta.env.VITE_POLL_INTERVAL_MS) || 10000,
);

async function fetchEvents(cursor) {
    // Cursor goes in a header, not the URL: a URL that changes every time defeats the
    // browser's CORS preflight cache and doubles the number of Lambda invocations.
    const response = await apiClient.get("/events", {
        headers: cursor == null ? undefined : { "X-Events-Cursor": String(cursor) },
    });
    return response.data;
}

export function RealtimeProvider({ children }) {
    const listeners = useRef(new Map()); // eventName -> Set<callback>
    const resyncListeners = useRef(new Set());
    const subscriberCount = useRef(0);
    const pollerRef = useRef(null);

    if (!pollerRef.current) {
        pollerRef.current = createPoller({
            fetchEvents,
            intervalMs: POLL_INTERVAL_MS,
            dispatch: (event) => {
                listeners.current.get(event.type)?.forEach((callback) => {
                    try {
                        callback({ type: event.type, data: event.data });
                    } catch (error) {
                        console.error(`[realtime] ${event.type} listener failed:`, error);
                    }
                });
            },
            onResync: () => resyncListeners.current.forEach((callback) => callback()),
        });
    }

    useEffect(() => () => pollerRef.current.stop(), []);

    // Same signature as the old SSE version. `_url` is ignored now (kept so hooks don't change).
    const subscribe = useCallback((_url, eventName, callback) => {
        if (!listeners.current.has(eventName)) listeners.current.set(eventName, new Set());
        listeners.current.get(eventName).add(callback);

        subscriberCount.current += 1;
        if (subscriberCount.current === 1) pollerRef.current.start();

        let active = true;
        return () => {
            if (!active) return;
            active = false;
            listeners.current.get(eventName)?.delete(callback);
            subscriberCount.current -= 1;
            if (subscriberCount.current <= 0) {
                subscriberCount.current = 0;
                pollerRef.current.stop();
            }
        };
    }, []);

    // Called when the client was away too long to replay what it missed.
    const onResync = useCallback((callback) => {
        resyncListeners.current.add(callback);
        return () => resyncListeners.current.delete(callback);
    }, []);

    const value = useMemo(() => ({ subscribe, onResync }), [subscribe, onResync]);
    return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtime() {
    const ctx = useContext(RealtimeContext);
    if (!ctx) throw new Error("useRealtime must be used within a RealtimeProvider");
    return ctx;
}

/** Re-fetch your data when the connection was gone too long to catch up from events. */
export function useResync(callback) {
    const { onResync } = useRealtime();
    const latest = useRef(callback);
    latest.current = callback;
    useEffect(() => onResync(() => latest.current()), [onResync]);
}
