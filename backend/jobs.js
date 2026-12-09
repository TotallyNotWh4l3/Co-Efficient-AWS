// Scheduled jobs. EventBridge invokes the Lambda once an hour (see infra/template.yaml) and
// lambda.js routes that invocation here. Jobs must be safe to run twice. Add new jobs to the list.
import { runOnce as archiveStaleAnnouncements } from "./modules/announcements/announcementArchiveJob.js";

const JOBS = [{ name: "announcement-archive", run: archiveStaleAnnouncements }];

export async function runScheduledJobs() {
    const results = await Promise.allSettled(JOBS.map((job) => job.run()));

    const failed = [];
    results.forEach((result, index) => {
        if (result.status === "rejected") {
            console.error(`[jobs] ${JOBS[index].name} failed:`, result.reason);
            failed.push(JOBS[index].name);
        }
    });
    // Throw so the failure shows up in CloudWatch metrics and EventBridge retries the run.
    if (failed.length) throw new Error(`Scheduled job(s) failed: ${failed.join(", ")}`);

    return { ok: true, jobs: JOBS.map((job) => job.name) };
}
