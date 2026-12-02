import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { processPhoto } from "./photos";

/** A JPEG as a phone makes it: EXIF with GPS position, rotated by EXIF. */
async function phoneJpeg(width: number, height: number) {
  return new Uint8Array(
    await sharp({
      create: { width, height, channels: 3, background: "#3366cc" },
    })
      .withExif({
        IFD0: { Make: "PhoneMaker", Model: "Phone 1" },
        IFD3: {
          GPSLatitudeRef: "N",
          GPSLatitude: "59/1 26/1 0/1",
          GPSLongitudeRef: "E",
          GPSLongitude: "24/1 45/1 0/1",
        },
      })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer(),
  );
}

describe("processPhoto", () => {
  it("removes all metadata, turns the photo upright and makes it smaller", async () => {
    const input = await phoneJpeg(3000, 1500);
    expect((await sharp(input).metadata()).exif).toBeDefined();

    const photo = await processPhoto(input);
    expect(photo).not.toBeNull();
    const meta = await sharp(photo!.bytes).metadata();
    expect(meta.format).toBe("jpeg");
    expect(meta.exif).toBeUndefined();
    expect(meta.icc).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
    // Orientation 6 = rotated 90°: portrait, longest side 2000
    expect([photo!.width, photo!.height]).toEqual([1000, 2000]);
    expect([meta.width, meta.height]).toEqual([1000, 2000]);
    expect(Buffer.from(photo!.bytes).includes("PhoneMaker")).toBe(false);
  });

  it("keeps small photos at their size and accepts PNG", async () => {
    const png = await sharp({
      create: { width: 40, height: 30, channels: 4, background: "#0000" },
    })
      .png()
      .toBuffer();
    const photo = await processPhoto(new Uint8Array(png));
    expect([photo?.width, photo?.height]).toEqual([40, 30]);
  });

  it("refuses what is not a photo", async () => {
    expect(
      await processPhoto(new TextEncoder().encode("<svg></svg>")),
    ).toBeNull();
    // Looks like a JPEG, but is broken
    expect(
      await processPhoto(new Uint8Array([0xff, 0xd8, 0xff, 0, 1, 2])),
    ).toBeNull();
  });
});
