import { isJobKey, runScheduledWork } from "@/lib/jobs";

async function run(request: Request) {
  const key = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!isJobKey(key)) return new Response("Not found", { status: 404 });
  await runScheduledWork();
  return Response.json({ ok: true });
}

// Netlify's function sends POST. Vercel's schedule sends GET.
export { run as GET, run as POST };
