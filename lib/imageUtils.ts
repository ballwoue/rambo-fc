/**
 * Kompresi dan validasi gambar di sisi klien sebelum diunggah ke Supabase Storage.
 * Menghasilkan Blob JPEG dengan dimensi maksimal 1600px agar ringan di HP/laptop.
 */
export async function compressImageForUpload(
  file: File,
  maxDimension = 1600,
  quality = 0.82
): Promise<Blob> {
  if (!file.type.startsWith("image/")) {
    throw new Error("File harus berupa gambar (JPG, PNG, WebP).");
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error("Ukuran file terlalu besar (maksimal 15 MB).");
  }

  const imageUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Gagal membaca file gambar."));
      el.src = imageUrl;
    });

    let { width, height } = img;
    if (width > maxDimension || height > maxDimension) {
      if (width >= height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas tidak tersedia untuk kompresi gambar.");
    }
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), "image/jpeg", quality);
    });

    if (!blob) {
      throw new Error("Gagal mengonversi gambar.");
    }
    return blob;
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}
