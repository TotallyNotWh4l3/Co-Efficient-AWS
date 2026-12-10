// Scheduled jobs. EventBridge invokes the Lambda on a schedule (see infra/template.yaml) with
// an event like {"jobs": ["weather-refresh"]}; lambda.js routes it here. Jobs must be safe to
// run twice. To add one: register it below and add a rule for it in the template.
import { runOnce as archiveStaleAnnouncements } from "./modules/announcements/announcementArchiveJob.js";
import { runWeatherRefresh } from "./modules/weather/weatherScheduler.js";

const JOBS = {
    "announcement-archive": archiveStaleAnnouncements,
    "weather-refresh": runWeatherRefresh,
};

/** @param {string[]} [names] jobs to run; all of them if omitted. */
export async function runScheduledJobs(names) {
    const selected = Array.isArray(names) ? names : Object.keys(JOBS);

    const unknown = selected.filter((name) => !JOBS[name]);
    if (unknown.length) throw new Error(`Unknown scheduled job(s): ${unknown.join(", ")}`);

    const results = await Promise.allSettled(selected.map((name) => JOBS[name]()));

    const failed = [];
    results.forEach((result, index) => {
        if (result.status === "rejected") {
            console.error(`[jobs] ${selected[index]} failed:`, result.reason);
            failed.push(selected[index]);
        }
    });
    // Throw so the failure shows up in CloudWatch metrics and EventBridge retries the run.
    if (failed.length) throw new Error(`Scheduled job(s) failed: ${failed.join(", ")}`);

    return { ok: true, jobs: selected };
}
