export const portraitMinSide = 96;
export const portraitMaxBytes = 350 * 1024;
export const portraitMaxPixels = 16_000_000;
export const originalMaxMB = 15;
export const originalMaxMP = 64;

function dataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function encode(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error())),
      type,
      quality,
    ),
  );
}

export async function preparePortrait(file: File) {
  const image = new Image();
  const url = URL.createObjectURL(file);
  const canvas = document.createElement("canvas");
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error());
      image.src = url;
    });
    const { naturalWidth: width, naturalHeight: height } = image;
    const short = Math.min(width, height);
    const long = Math.max(width, height);
    if (short < portraitMinSide) return "tooSmall";
    if (width * height > originalMaxMP * 1_000_000) return "tooLarge";
    // Leave room for base64 and the rest of the profile in a 512 KiB request.
    const budget = Math.min(portraitMaxBytes, 320 * 1024);
    if (file.size <= budget && width * height <= portraitMaxPixels)
      return await dataUrl(file);

    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error();
    // Keep the server's subject-aware crop. Trim only extreme panoramas.
    let type = "image/webp";
    for (const [edge, quality] of [
      [1600, 0.92],
      [1200, 0.86],
      [960, 0.8],
      [800, 0.74],
      [640, 0.64],
    ]) {
      const scale = Math.max(portraitMinSide / short, Math.min(1, edge / long));
      const w = Math.round(width * scale),
        h = Math.round(height * scale);
      canvas.width = Math.min(edge, w);
      canvas.height = Math.min(edge, h);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(
        image,
        (canvas.width - w) / 2,
        (canvas.height - h) / 2,
        w,
        h,
      );
      if (type === "image/webp") {
        const blob = await encode(canvas, type, quality);
        if (blob.size <= budget) return await dataUrl(blob);
        // Browsers without WebP encoding return PNG. Matte transparency for JPEG.
        if (blob.type !== "image/png") continue;
        type = "image/jpeg";
      }
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const jpeg = await encode(canvas, type, quality);
      if (jpeg.size <= budget) return await dataUrl(jpeg);
    }
    throw new Error();
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = canvas.height = 0;
  }
}
