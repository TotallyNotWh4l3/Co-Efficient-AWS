// ===================================================
// ファイル名: weatherScheduler.js
// 概要: 天気情報の定期更新スケジューラー
//       旧: フロントエンドの useWeather.js が各タブごとに
//       XX:01 / XX:16 / XX:31 / XX:46 でポーリングしていたのを、
//       サーバー側で一度だけ取得し、SSE で全クライアントへ配信するよう
//       に置き換えたもの。
// ===================================================

import Location from "../locations/Location.js";
import { getAllCachedLocationIds } from "./weatherDataStore.js";
import { refreshIfStale } from "./weatherService.js";

const OFFSET_MINUTES = [1, 16, 31, 46];

// Open-Meteo sometimes hasn't published the new 15-min interval at XX:01.
// Instead of waiting for the next tick (=> 15 min of stale data), retry the
// still-stale locations every minute until the next tick takes over.
const RETRY_MS = 60_000;
const MAX_RETRIES = 10;

function msUntilNextTick(now = new Date()) {
    const minutes = now.getMinutes();
    const next = OFFSET_MINUTES.find((m) => m > minutes) ?? OFFSET_MINUTES[0] + 60;

    const nextTick = new Date(now);
    nextTick.setSeconds(0, 0);
    nextTick.setMinutes(next % 60);
    if (next >= 60) nextTick.setHours(nextTick.getHours() + 1);

    return nextTick.getTime() - now.getTime();
}

async function refreshOne(locationId) {
    try {
        const location = await Location.findById(locationId);
        if (!location) return null;

        // Only hits Open-Meteo (and broadcasts) if the cache is behind the current slot.
        return (await refreshIfStale(location)) ? null : locationId;
    } catch (error) {
        console.error(`[weatherScheduler] Failed to refresh ${locationId}:`, error.message);
        return locationId;
    }
}

// In parallel: on Lambda the whole run has to fit inside the function timeout.
async function refreshLocations(locationIds) {
    const stale = await Promise.all(locationIds.map(refreshOne));
    return stale.filter(Boolean);
}

/**
 * One pass over every cached location, for the scheduled Lambda (see jobs.js).
 * Safe to run repeatedly: current locations cost one small read and no upstream call.
 * EventBridge fires it a few times after each slot, which replaces the retry timer below.
 */
export async function runWeatherRefresh() {
    const stale = await refreshLocations(await getAllCachedLocationIds());
    if (stale.length) console.log(`[weatherScheduler] Still behind: ${stale.join(", ")}`);
    return { stale };
}

let timer = null;
let retryTimer = null;

function scheduleRetry(locationIds, attempt) {
    if (locationIds.length === 0 || attempt > MAX_RETRIES) return;

    retryTimer = setTimeout(async () => {
        const stale = await refreshLocations(locationIds);
        scheduleRetry(stale, attempt + 1);
    }, RETRY_MS);
}

export function startWeatherScheduler() {
    const tick = async () => {
        clearTimeout(retryTimer);

        const stale = await refreshLocations(await getAllCachedLocationIds());
        scheduleRetry(stale, 1);

        timer = setTimeout(tick, msUntilNextTick());
    };

    timer = setTimeout(tick, msUntilNextTick());
    console.log("[weatherScheduler] Started.");
}

export function stopWeatherScheduler() {
    clearTimeout(timer);
    clearTimeout(retryTimer);
}
