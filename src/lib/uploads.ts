import "server-only";
import { settings } from "../config/settings.ts";
import type { User } from "./auth.ts";
import { NotAllowedError, UserError } from "./errors.ts";
import { processPhoto } from "./photos.ts";
import { currentUser } from "./session.ts";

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

type Photo = Awaited<ReturnType<typeof processPhoto>>;

/**
 * Takes one photo as the raw request body. `check` runs before the file is
 * read, so strangers can't make the server process images.
 */
export async function receivePhoto(request: Request, check: (user: User) => Promise<void>, save: (user: User, photo: Photo) => Promise<void>) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) {
    return Response.json({ error: "Upload photos from the Kirayo website." }, { status: 403 });
  }
  const user = await currentUser();
  if (!user) return Response.json({ error: "Sign in again to add photos." }, { status: 401 });
  try {
    await check(user);
    await save(user, await processPhoto(await readUpload(request)));
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof NotAllowedError) return Response.json({ error: error.message }, { status: 404 });
    if (error instanceof UserError) return Response.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
