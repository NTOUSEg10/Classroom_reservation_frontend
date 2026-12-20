// Floor plan photos are shrunk in the browser before upload. The detector
// works on a 1600 px wide copy and the plan it keeps is that size, so a long
// edge of 2560 px loses nothing it uses (checked against the hand-traced
// fixtures), and a phone photo drops from ~10 MB to 1–2 MB.

/** Longest side sent to the server, in pixels. */
export const PHOTO_EDGE = 2560;
/** Upload limit; the API refuses larger photos. */
export const PHOTO_LIMIT = 5 * 1024 * 1024;

const SENT_AS_IS = ["image/jpeg", "image/png", "image/webp"];

/** Size that fits within edge × edge, keeping the aspect ratio. */
export function fitWithin(width: number, height: number, edge = PHOTO_EDGE) {
  const scale = Math.min(1, edge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Whether a photo has to be re-encoded before it can be sent. */
export function needsShrink(
  type: string,
  size: number,
  width: number,
  height: number,
) {
  return (
    !SENT_AS_IS.includes(type) ||
    size > PHOTO_LIMIT ||
    Math.max(width, height) > PHOTO_EDGE
  );
}

/** The photo to upload: the file itself when small enough, else a JPEG copy
 * shrunk to PHOTO_EDGE (upright, following the photo's EXIF orientation). */
export async function shrinkPhoto(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("無法讀取這張照片，請改用 JPG、PNG 或 WebP。");
  }
  try {
    if (!needsShrink(file.type, file.size, bitmap.width, bitmap.height)) {
      return file;
    }
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("無法處理這張照片，請換一個瀏覽器再試。");
    // JPEG has no transparency: put see-through PNG areas on white paper.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, width, height);
    const name = `${file.name.replace(/\.[^.]*$/, "") || "photo"}.jpg`;
    for (const quality of [0.9, 0.8, 0.7]) {
      const blob = await new Promise<Blob | null>((done) =>
        canvas.toBlob(done, "image/jpeg", quality),
      );
      if (!blob) break;
      if (blob.size <= PHOTO_LIMIT) {
        return new File([blob], name, { type: "image/jpeg" });
      }
    }
    throw new Error("無法把照片壓到 5MB 以內，請換一張照片。");
  } finally {
    bitmap.close();
  }
}
