// Only accept raster formats whose signature agrees with the source header.
// No user-controlled suffixes or active documents in the public bucket.
export function profileImageType(bytes: Buffer, header: string | null) {
  const type = header?.split(';')[0]?.trim().toLowerCase();

  if (bytes.length < 20) return null;
  const prefix = bytes.subarray(0, 12).toString('hex');

  switch (type) {
    case 'image/jpeg':
      return prefix.startsWith('ffd8ff') &&
        bytes.readUInt16BE(bytes.length - 2) === 0xffd9
        ? type
        : null;
    case 'image/png':
      return bytes.length >= 57 &&
        prefix === '89504e470d0a1a0a0000000d' &&
        bytes.toString('ascii', 12, 16) === 'IHDR' &&
        bytes.readUInt32BE(16) > 0 &&
        bytes.readUInt32BE(20) > 0 &&
        bytes.subarray(-12).toString('hex') === '0000000049454e44ae426082'
        ? type
        : null;
    case 'image/gif':
      return /^(474946383761|474946383961)/.test(prefix) &&
        bytes.readUInt16LE(6) > 0 &&
        bytes.readUInt16LE(8) > 0 &&
        bytes.at(-1) === 0x3b
        ? type
        : null;
    case 'image/webp':
      return /^52494646.{8}57454250/.test(prefix) &&
        bytes.readUInt32LE(4) === bytes.length - 8 &&
        ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.toString('ascii', 12, 16))
        ? type
        : null;
    default:
      return null;
  }
}
