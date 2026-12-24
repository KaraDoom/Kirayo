import { getReportPhoto } from "@/lib/reports";
import { currentUser } from "@/lib/session";

export async function GET(request: Request, { params }: RouteContext<"/report-photos/[id]">) {
  const user = await currentUser();
  const size = new URL(request.url).searchParams.get("size") === "small" ? "small" : "large";
  const photo = user && (await getReportPhoto(user, (await params).id, size));
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(photo), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store" } });
}
