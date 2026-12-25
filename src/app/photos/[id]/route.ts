import { getPhoto } from "@/lib/listings/queries";
import { currentUser } from "@/lib/session";

export async function GET(request: Request, { params }: RouteContext<"/photos/[id]">) {
  const { id } = await params;
  const size = new URL(request.url).searchParams.get("size") === "small" ? "small" : "large";
  const photo = await getPhoto(id, size, currentUser);
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(photo.bytes), {
    headers: {
      "Content-Type": "image/webp",
      // Short, so photos of a listing that is taken down don't linger.
      "Cache-Control": photo.isPublic ? "public, max-age=3600" : "private, no-store",
    },
  });
}
