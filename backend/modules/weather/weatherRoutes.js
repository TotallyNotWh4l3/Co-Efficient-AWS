// ===================================================
// ファイル名: weatherRoutes.js
// 作成日: 2026/08/27
// 作成者: ゴンザガ　ウェイン
// 概要: 天気ルート — CRUD、天気情報取得
// ===================================================

import express from "express";

import { getWeatherController } from "./weatherController.js";
import authMiddleware from "../../shared/middleware/authMiddleware.js";
import { weatherLimiter } from "../../shared/middleware/rateLimiters.js";

const router = express.Router();

router.get("/", authMiddleware, weatherLimiter, getWeatherController);

export default router;