/**
 * Is this chosen file a photo the server can take? The server turns every format into WebP. Browsers on Windows give a HEIC (iPhone)
 * file no type at all, so its name decides then. SVG is refused by the server because it can carry script.
 */
export const isImageFile = (file) => {
  const type = String(file?.type || "").toLowerCase()
  if (type) return type.startsWith("image/") && type !== "image/svg+xml"
  return /\.(jpe?g|png|webp|gif|heic|heif|avif|tiff?|bmp)$/i.test(String(file?.name || ""))
}
