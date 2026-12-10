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
import announcementRoutes from "./modules/announcements/announcementRoutes.js";
import weatherRoutes from "./modules/weather/weatherRoutes.js";
import transitRoutes from "./modules/transit/transitRoutes.js";
import eventsRoutes from "./sse/eventsRoutes.js";
import { trackEvents } from "./sse/SSEController.js";
import { runScheduledJobs } from "./jobs.js";

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be set (32+ characters).");
}

const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);

export const app = express(); // exported for local.js
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
// maxAge lets browsers reuse the CORS preflight (Chrome caps it at 2 hours); without it every
// poll can cost a second Lambda invocation. Leave Function URL CORS off.
app.use(cors({ origin: allowedOrigins, maxAge: 7200 }));
app.use(express.json({ limit: "100kb" }));
// Holds each response until the realtime events it published are stored (see sse/SSEController.js).
app.use(trackEvents);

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
app.use("/api/announcements", announcementRoutes);
app.use("/api/weather", weatherRoutes);
app.use("/api/transit", transitRoutes);
app.use("/api/events", eventsRoutes);

const api = serverless(app);

// Two kinds of invocation: web requests (Function URL) and EventBridge schedules, which carry
// {"jobs": [...]} (or are a plain scheduled event, which runs every job).
export const handler = (event, context) =>
    event?.source === "aws.events" || Array.isArray(event?.jobs)
        ? runScheduledJobs(event.jobs)
        : api(event, context);
