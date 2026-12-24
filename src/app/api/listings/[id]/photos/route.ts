import { settings } from "@/config/settings";
import { NotAllowedError, UserError } from "@/lib/errors";
import { addPhoto } from "@/lib/listings/manage";
import { getManagedListing } from "@/lib/listings/queries";
import { processPhoto } from "@/lib/photos";
import { currentUser } from "@/lib/session";

const limit = settings.listing.maxPhotoUploadBytes;

async function readUpload(request: Request): Promise<Buffer> {
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new UserError(`Photos can be up to ${limit / 1024 / 1024} MB each.`);
    }
    parts.push(value);
  }
  return Buffer.concat(parts);
}

/** Takes one photo as the raw request body. */
export async function POST(request: Request, { params }: RouteContext<"/api/listings/[id]/photos">) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) {
    return Response.json({ error: "Upload photos from the Kirayo website." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return Response.json({ error: "Sign in again to add photos." }, { status: 401 });
  const { id } = await params;
  try {
    // Before reading the file, so strangers can't make the server process images.
    if (!(await getManagedListing(id, user))) throw new NotAllowedError();
    await addPhoto(user, id, await processPhoto(await readUpload(request)));
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof NotAllowedError) return Response.json({ error: error.message }, { status: 404 });
    if (error instanceof UserError) return Response.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
