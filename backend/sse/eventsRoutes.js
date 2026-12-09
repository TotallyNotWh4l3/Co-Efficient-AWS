// ===================================================
// ファイル名: eventsRoutes.js
// 概要: GET /api/events — ポーリング用イベント取得 (旧 /api/sse の代わり)
//       カーソルは URL ではなくヘッダーで受け取る。URL が毎回変わるとブラウザの
//       CORS プリフライトキャッシュが効かず、Lambda の呼び出し回数が倍になるため。
// ===================================================
import express from "express";
import authenticate from "../shared/middleware/authMiddleware.js";
import { readEvents } from "./SSEController.js";

const router = express.Router();

router.get("/", authenticate, async (req, res) => {
    res.set("Cache-Control", "no-store");

    const raw = req.get("x-events-cursor");
    const parsed = raw === undefined ? NaN : Number(raw);

    try {
        res.json(
            await readEvents({
                userId: req.user.id,
                cursor: Number.isFinite(parsed) ? parsed : null,
            }),
        );
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Failed to load events." });
    }
});

export default router;
