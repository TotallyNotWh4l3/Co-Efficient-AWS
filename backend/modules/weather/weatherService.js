// ===================================================
// ファイル名: weatherService.js
// 作成日: 2026/08/27
// 作成者: ゴンザガ　ウェイン
// 概要: 天気情報サービス
// ===================================================

import { fetchWeather } from "./openMeteoService.js";
import {
    getCachedWeatherRow,
    getCachedWeatherMeta,
    setCachedWeather,
    getLatestWeatherTimestamp,
    claimFetch,
    releaseFetchClaim,
} from "./weatherDataStore.js";
import { formatWeather } from "./weatherFormatter.js";
import { broadcast } from "../../sse/SSEController.js";

const inFlightFetches = new Map();

// If Open-Meteo hasn't published the newest 15-min slot yet, don't let every
// page load hammer it — wait at least this long between upstream calls.
const MIN_REFETCH_INTERVAL_MS = 45_000;

// Fresh = the DATA's own timestamp (current.time) is at or after the latest
// 15-min slot that should exist by now. Judging by when *we* fetched (the old
// slot label) marked lagging data as fresh for a whole 15 minutes.
function isRowFresh(row, currentSlot = getLatestWeatherTimestamp()) {
    // Full rows carry it inside the payload; metadata-only rows carry it directly.
    const dataTs = row?.payload?._dataTimestampUtc ?? row?.data_timestamp_utc;
    if (!dataTs) return false;
    return Date.parse(dataTs) >= Date.parse(currentSlot);
}

function wasFetchedRecently(row) {
    if (!row?.fetched_at) return false;
    const fetchedMs = Date.parse(row.fetched_at); // ISO timestamp
    return Date.now() - fetchedMs < MIN_REFETCH_INTERVAL_MS;
}

/** Used by the scheduler to know whether it should retry shortly. */
export async function isWeatherCurrent(locationId) {
    return isRowFresh(await getCachedWeatherMeta(locationId));
}

/**
 * For the scheduler: make sure this location's cache is current, refetching if not.
 * Returns true if the cache is current afterwards. One small read when it already is.
 */
export async function refreshIfStale(location) {
    if (await isWeatherCurrent(location.id)) return true;
    await getWeather(location);
    return isWeatherCurrent(location.id);
}

/**
 * @param {{ id: string, latitude: number, longitude: number, timezone?: string }} location
 */
export async function getWeather(location) {
    const { id: locationId } = location;

    const latitude = Number(location.latitude);
    const longitude = Number(location.longitude);

    if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
        throw new Error("Invalid coordinates.");
    }

    const row = await getCachedWeatherRow(locationId);

    const currentSlot = getLatestWeatherTimestamp();

    if (isRowFresh(row, currentSlot)) {
        console.log("[Weather] Cache hit (data is from the current slot).");
        return stripInternalFields(row.payload);
    }

    const hasUsableCache = row?.payload && Object.keys(row.payload).length > 0;

    if (hasUsableCache && wasFetchedRecently(row)) {
        console.log("[Weather] Data is behind, but we just asked Open-Meteo — serving cache.");
        return stripInternalFields(row.payload);
    }

    console.log("[Weather] Cache data is older than the current slot (or missing), refetching...");

    if (inFlightFetches.has(locationId)) {
        console.log("[Weather] Refetch already in flight on this instance, joining it.");
        return inFlightFetches.get(locationId);
    }

    const fetchPromise = refetchAndCache(locationId, latitude, longitude).finally(() => {
        inFlightFetches.delete(locationId);
    });

    inFlightFetches.set(locationId, fetchPromise);
    return fetchPromise;
}

async function refetchAndCache(locationId, latitude, longitude) {
    const wonClaim = await claimFetch(locationId);

    if (!wonClaim) {
        const existing = await getCachedWeatherRow(locationId);
        const hasUsableCache = existing?.payload && Object.keys(existing.payload).length > 0;

        if (hasUsableCache) {
            console.log("[Weather] Lost the cross-instance fetch race, serving existing cache.");
            return stripInternalFields(existing.payload);
        }

        console.log("[Weather] Lost the claim but no usable cache exists yet — fetching anyway.");
    }

    try {
        const previous = await getCachedWeatherMeta(locationId);
        const raw = await fetchWeather(latitude, longitude);
        const formatted = formatWeather(raw);

        const utcOffsetSeconds = raw.utc_offset_seconds ?? 0;
        const dataTimestampMs = Date.parse(`${raw.current.time}Z`) - utcOffsetSeconds * 1000;
        formatted._dataTimestampUtc = new Date(dataTimestampMs).toISOString();

        // 4. Store cache (this also clears the claim on success)
        await setCachedWeather(locationId, getLatestWeatherTimestamp(), formatted);

        const publicPayload = stripInternalFields(formatted);

        // Tell every connected client this location has new data. Locations aren't per-user
        // private, so this is a global broadcast, same as announcements/schedule/themes.
        // Only a small signal goes out (not the ~80 KB forecast): clients re-fetch it from
        // the cache, which keeps the live-event table cheap. Skipped if Open-Meteo handed
        // back the same interval we already had. Awaited: a scheduled run can freeze right
        // after it returns.
        if (previous?.data_timestamp_utc !== formatted._dataTimestampUtc) {
            await broadcast("weather:updated", {
                locationId,
                dataTimestampUtc: formatted._dataTimestampUtc,
            });
        }

        return publicPayload;
    } catch (error) {
        // Only release if we actually held the claim — never clear a
        // claim we don't own.
        if (wonClaim) {
            await releaseFetchClaim(locationId);
        }
        throw error;
    }
}

function stripInternalFields(payload) {
    const { _dataTimestampUtc, ...rest } = payload;
    return rest;
}
