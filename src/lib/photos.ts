import "server-only";
import sharp from "sharp";
import { UserError } from "./errors.ts";

/**
 * Turns an upload into two WebP files. Re-encoding also drops the metadata that
 * phones add, which can include the exact location of the space.
 */
export async function processPhoto(upload: Buffer) {
  try {
    const image = sharp(upload, { limitInputPixels: 60_000_000 }).rotate();
    const large = await image
      .clone()
      .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    const small = await image.clone().resize(640, 640, { fit: "inside", withoutEnlargement: true }).webp({ quality: 76 }).toBuffer();
    if (large.info.width < 600 || large.info.height < 400) {
      throw new UserError("That photo is too small. Use one at least 600 pixels wide and 400 tall.");
    }
    return { large: large.data, small, width: large.info.width, height: large.info.height };
  } catch (error) {
    if (error instanceof UserError) throw error;
    throw new UserError("We couldn't read that file. Use a JPG, PNG or WebP photo.");
  }
}
