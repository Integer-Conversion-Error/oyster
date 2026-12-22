// Only accept raster formats whose signature agrees with the source header.
// No user-controlled suffixes or active documents in the public bucket.
export function profileImageType(bytes: Buffer, header: string | null) {
  const type = header?.split(';')[0]?.trim().toLowerCase();

  if (bytes.length < 12) return null;
  const prefix = bytes.subarray(0, 12).toString('hex');

  switch (type) {
    case 'image/jpeg':
      return prefix.startsWith('ffd8ff') ? type : null;
    case 'image/png':
      return prefix.startsWith('89504e470d0a1a0a') ? type : null;
    case 'image/gif':
      return /^(474946383761|474946383961)/.test(prefix) ? type : null;
    case 'image/webp':
      return /^52494646.{8}57454250/.test(prefix) ? type : null;
    default:
      return null;
  }
}
