
// ===================================================
// ファイル名: settingsRoutes.js
// 作成日: 2026/08/27
// 作成者: ゴンザガ　ウェイン
// 概要: 設定ルート — CRUD、設定管理
// ===================================================

import express from "express";

import authMiddleware from "../../shared/middleware/authMiddleware.js";
import SettingsController from "./settingsController.js";
import { settingsLimiter } from "../../shared/middleware/rateLimiters.js";

const router = express.Router();

router.get("/", authMiddleware, SettingsController.getSettings);

router.put("/", authMiddleware, settingsLimiter, SettingsController.updateSettings);

export default router;