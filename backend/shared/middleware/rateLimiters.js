// ===================================================
// ファイル名: rateLimiters.js
// 概要: ユーザー単位のレート制限（連打・スクリプト対策）
//       カウンタはメモリ上にあるため、Lambda ではインスタンスごと。
// ===================================================

import { rateLimit, ipKeyGenerator } from "express-rate-limit";

const READ_METHODS = ["GET", "HEAD", "OPTIONS"];

// Mount after `authenticate`, so requests are counted per user (IP as a fallback).
function perUser(limit, { writesOnly = false } = {}) {
    return rateLimit({
        windowMs: 60 * 1000,
        limit,
        standardHeaders: true,
        legacyHeaders: false,
        skip: (req) => writesOnly && READ_METHODS.includes(req.method),
        keyGenerator: (req) => req.user?.id?.toString() || ipKeyGenerator(req.ip),
        message: { message: "Too many requests. Wait a minute and try again." },
    });
}

// Requests per minute. Each call has its own counter.
export const dashboardLimiter = perUser(120, { writesOnly: true }); // layout sliders fire many
export const settingsLimiter = perUser(60, { writesOnly: true });
export const scheduleLimiter = perUser(30, { writesOnly: true });
export const themeLimiter = perUser(30, { writesOnly: true });
export const locationLimiter = perUser(10, { writesOnly: true });
export const geocodingLimiter = perUser(20);
export const weatherLimiter = perUser(60);
