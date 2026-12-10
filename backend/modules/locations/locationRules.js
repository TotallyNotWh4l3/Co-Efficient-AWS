// ===================================================
// ファイル名: locationRules.js
// 概要: ロケーションの上限と入力チェック
// ===================================================

// Every location is refetched from Open-Meteo every 15 minutes (~96 times a day),
// and one of our large forecast requests counts as several calls against the free
// 10,000/day. So the total is capped.
export const MAX_LOCATIONS = 15;

const isNumberWithin = (value, max) =>
    value !== "" && value !== null && Math.abs(Number(value)) <= max;

/** With `partial`, only the fields that are present are checked (for PATCH). */
export function isValidLocation({ name, latitude, longitude, timezone }, { partial = false } = {}) {
    const check = (value, test) => (value === undefined ? partial : test(value));

    return (
        check(name, (v) => typeof v === "string" && v.trim() !== "" && v.length <= 100) &&
        check(latitude, (v) => isNumberWithin(v, 90)) &&
        check(longitude, (v) => isNumberWithin(v, 180)) &&
        (timezone === undefined || (typeof timezone === "string" && timezone.length <= 64))
    );
}
