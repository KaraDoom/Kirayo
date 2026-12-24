import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { processPhoto } from "../src/lib/photos.ts";

const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#888" } });

test("photos are resized and lose their location data", async () => {
  const upload = await picture(2400, 1800)
    .withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "28/1 27/1 0/1" } })
    .jpeg()
    .toBuffer();
  assert.ok((await sharp(upload).metadata()).exif);
  const result = await processPhoto(upload);
  assert.deepEqual([result.width, result.height], [1600, 1200]);
  for (const file of [result.large, result.small]) {
    const metadata = await sharp(file).metadata();
    assert.equal(metadata.format, "webp");
    assert.equal(metadata.exif, undefined);
  }
});

test("files that aren't usable photos are refused", async () => {
  await assert.rejects(processPhoto(Buffer.from("<script>")), /couldn't read/);
  await assert.rejects(processPhoto(await picture(300, 200).png().toBuffer()), /too small/);
});
