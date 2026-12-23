/** Crops to a portrait and re-encodes. Drawing it again also drops hidden data such as where the photo was taken. */
export async function preparePhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("That file is not a photo");
  const img = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw new Error("We could not open that photo. Try a JPG or PNG."); });
  const ratio = 4 / 5, w = Math.min(img.width, img.height * ratio), h = w / ratio;
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(1080, Math.round(w)); canvas.height = Math.round(canvas.width / ratio);
  canvas.getContext("2d")!.drawImage(img, (img.width - w) / 2, (img.height - h) * 0.35, w, h, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("We could not read that photo"))), "image/jpeg", 0.86));
}
