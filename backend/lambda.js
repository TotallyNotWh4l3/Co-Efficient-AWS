// AWS Lambda entry point. Only modules already ported to DynamoDB are mounted;
// add each one here as it is ported. server.js is not used on AWS.
import express from "express";
import cors from "cors";
import helmet from "helmet";
import serverless from "serverless-http";

import authRoutes from "./modules/auth/authRoutes.js";
import settingsRoutes from "./modules/settings/settingsRoutes.js";
import userRoutes from "./modules/users/userRoutes.js";
import dashboardRoutes from "./modules/dashboard/dashboardRoutes.js";
import themeRoutes from "./modules/themes/themeRoutes.js";
import locationRoutes from "./modules/locations/locationRoutes.js";
import geocodingRoutes from "./modules/geocoding/geocodingRoutes.js";
import scheduleRoutes from "./modules/schedule/scheduleRoutes.js";

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be set (32+ characters).");
}

const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);

const app = express();
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: allowedOrigins })); // leave Function URL CORS off
app.use(express.json({ limit: "100kb" }));

app.get("/api/time", (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({ now: Date.now() });
});

app.use("/api/auth", authRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/users", userRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/themes", themeRoutes);
app.use("/api/locations", locationRoutes);
app.use("/api/geocoding", geocodingRoutes);
app.use("/api/schedule", scheduleRoutes);

export const handler = serverless(app);
