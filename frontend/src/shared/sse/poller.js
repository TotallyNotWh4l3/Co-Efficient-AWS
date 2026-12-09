// ===================================================
// ファイル名: poller.js
// 概要: ポーリング方式のイベント受信 (旧: EventSource / SSE)
//       GET /api/events を一定間隔で呼び、返ってきたイベントを dispatch() に渡す。
//       - タブが非表示の間は停止し、表示に戻った瞬間に取りこぼし分を取得
//       - 失敗時は間隔を倍々に延ばす (最大 maxBackoffMs)
//       - サーバーが「古すぎる」と返したら onResync() (= データを読み直す)
//       - イベントIDで重複排除 (サーバーは取りこぼし防止のため少し重複して返す)
//       DOM や axios に依存しないので、単体でテストできる。
// ===================================================

export function createPoller({
    fetchEvents, // (cursor|null) => Promise<{ events, cursor, more, resync }>
    dispatch, // (event) => void
    onResync = () => {},
    intervalMs = 10000,
    maxBackoffMs = 60000,
    doc = typeof document !== "undefined" ? document : null,
    win = typeof window !== "undefined" ? window : null,
    now = Date.now,
    setTimer = setTimeout,
    clearTimer = clearTimeout,
}) {
    const SEEN_TTL_MS = 2 * 60 * 1000;

    let running = false;
    let inFlight = false;
    let cursor = null;
    let failures = 0;
    let timer = null;
    const seen = new Map(); // event id -> time first seen

    const isVisible = () => !doc || doc.visibilityState !== "hidden";

    function schedule(ms) {
        if (timer !== null) clearTimer(timer);
        timer = null;
        if (running && isVisible()) timer = setTimer(poll, ms);
    }

    function deliver(events) {
        for (const event of events || []) {
            if (seen.has(event.id)) continue;
            seen.set(event.id, now());
            try {
                dispatch(event);
            } catch (error) {
                console.error(`[realtime] handler for ${event.type} failed:`, error);
            }
        }
        const cutoff = now() - SEEN_TTL_MS;
        for (const [id, at] of seen) if (at < cutoff) seen.delete(id);
    }

    async function poll() {
        timer = null;
        if (!running || inFlight || !isVisible()) return;
        inFlight = true;

        let wait = intervalMs;
        try {
            const result = await fetchEvents(cursor);
            if (running) {
                failures = 0;
                if (typeof result.cursor === "number") cursor = result.cursor;
                if (result.resync) {
                    seen.clear();
                    try {
                        onResync();
                    } catch (error) {
                        console.error("[realtime] resync handler failed:", error);
                    }
                } else {
                    deliver(result.events);
                }
                wait = result.more ? 0 : intervalMs;
            }
        } catch {
            failures += 1;
            wait = Math.min(intervalMs * 2 ** failures, maxBackoffMs);
        } finally {
            inFlight = false;
        }
        schedule(wait);
    }

    const onVisibility = () => {
        if (!running) return;
        if (isVisible()) schedule(0); // back on screen: catch up right away
        else if (timer !== null) {
            clearTimer(timer);
            timer = null;
        }
    };
    const onOnline = () => running && schedule(0);

    return {
        start() {
            if (running) return;
            running = true;
            doc?.addEventListener("visibilitychange", onVisibility);
            win?.addEventListener("online", onOnline);
            schedule(0);
        },
        stop() {
            running = false;
            if (timer !== null) clearTimer(timer);
            timer = null;
            doc?.removeEventListener("visibilitychange", onVisibility);
            win?.removeEventListener("online", onOnline);
            // A later start() begins fresh: whoever subscribes next loads its own data first.
            cursor = null;
            failures = 0;
            seen.clear();
        },
    };
}
