// Photos of fault reports: re-encoded on the server, so what we store and
// serve has no metadata (EXIF with GPS position, camera, time) and a sane
// size, whatever the phone sent.
import sharp from "sharp";
import { detectPhotoType } from "@/lib/faults";

/** Longest side of a stored photo, in pixels. */
const MAX_SIDE = 2000;
/** Refuse images that would need too much memory to decode. */
const MAX_INPUT_PIXELS = 50_000_000;

export type ProcessedPhoto = {
  bytes: Uint8Array;
  width: number;
  height: number;
};

/**
 * A JPEG, PNG or WebP turned into a JPEG of at most MAX_SIDE pixels, turned
 * upright by its EXIF orientation, without any metadata. null if the bytes
 * are not such an image (or a broken one).
 */
export async function processPhoto(
  bytes: Uint8Array,
): Promise<ProcessedPhoto | null> {
  if (!detectPhotoType(bytes)) return null;
  try {
    // sharp writes no metadata unless asked to (keepMetadata/withMetadata)
    const { data, info } = await sharp(bytes, {
      limitInputPixels: MAX_INPUT_PIXELS,
      failOn: "error",
    })
      .rotate()
      .resize({
        width: MAX_SIDE,
        height: MAX_SIDE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .flatten({ background: "#ffffff" }) // transparent PNGs
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    return {
      bytes: new Uint8Array(data),
      width: info.width,
      height: info.height,
    };
  } catch {
    return null;
  }
}
