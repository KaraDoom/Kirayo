import { createHmac } from "node:crypto";

// Netlify runs this on the published site only. It asks the app to close overdue
// bookings and send waiting emails. See src/lib/jobs.ts.
export default async function checkDeadlines() {
  const { URL: site, APP_SECRET } = process.env;
  if (!site || !APP_SECRET) throw new Error("URL and APP_SECRET are required");
  const key = createHmac("sha256", APP_SECRET).update("kirayo-jobs").digest("hex");
  const response = await fetch(`${site}/api/jobs/deadlines`, { method: "POST", headers: { Authorization: `Bearer ${key}` } });
  if (!response.ok) throw new Error(`The deadline check answered ${response.status}`);
}

export const config = { schedule: "*/15 * * * *" };
