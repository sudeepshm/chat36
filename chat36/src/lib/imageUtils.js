export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const ALLOWED_IMAGE_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export function validateImageFile(file) {
  if (!file) {
    return { valid: false, error: 'No file selected.' };
  }
  if (!ALLOWED_IMAGE_TYPES[file.type]) {
    return {
      valid: false,
      error: 'Only JPEG, PNG, and WebP images are allowed.',
    };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return {
      valid: false,
      error: 'Image must be 5 MB or smaller.',
    };
  }
  return { valid: true, error: null };
}

/**
 * Re-encodes the image via an offscreen canvas to strip EXIF, GPS, camera,
 * and other identifying metadata before uploading to Cloud Storage.
 */
export async function stripImageMetadata(file) {
  const validation = validateImageFile(file);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const ext = ALLOWED_IMAGE_TYPES[file.type];
  const randomName = `${crypto.randomUUID()}.${ext}`;

  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();

  const quality = file.type === 'image/png' ? undefined : 0.92;
  const cleanBlob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to process image.'));
      },
      file.type,
      quality
    );
  });

  if (cleanBlob.size > MAX_IMAGE_BYTES) {
    throw new Error('Processed image exceeds the 5 MB limit.');
  }

  return {
    blob: cleanBlob,
    storagePath: `images/${randomName}`,
    contentType: file.type,
  };
}
