// Run due scheduled publishing jobs once (for a Railway cron service or manual use).
import "dotenv/config";
import { runDueJobs } from "../src/lib/mission";
import { retryPendingSignups } from "../src/lib/newsletter/signup";
import { db } from "../src/lib/db";

const jobs = await runDueJobs();
const signups = await retryPendingSignups().catch((e) => { console.error("signup retry failed:", e instanceof Error ? e.message : e); return 0; });
console.log(JSON.stringify({ ran: jobs.length, failed: jobs.filter((j) => !j.ok).length, signupsSynced: signups }));
await db.$disconnect();
