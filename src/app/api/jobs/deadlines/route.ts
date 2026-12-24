import { isJobKey, runScheduledWork } from "@/lib/jobs";

export async function POST(request: Request) {
  const key = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!isJobKey(key)) return new Response("Not found", { status: 404 });
  await runScheduledWork();
  return Response.json({ ok: true });
}
