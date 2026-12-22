// Check the raster container and require image data, not just a MIME type or
// a signature and trailer. This is not a pixel decoder.
function hasPngData(bytes: Buffer) {
  for (let offset = 8; offset + 12 <= bytes.length; ) {
    const size = bytes.readUInt32BE(offset);
    const end = offset + 12 + size;

    if (end > bytes.length) return false;
    if (bytes.toString('latin1', offset + 4, offset + 8) === 'IDAT' && size > 0)
      return true;
    offset = end;
  }

  return false;
}

const startOfScan = Buffer.from([0xff, 0xda]);

export function profileImageType(bytes: Buffer, header: string | null) {
  const type = header?.split(';')[0]?.trim().toLowerCase();

  if (bytes.length < 20) return null;
  const prefix = bytes.subarray(0, 12).toString('hex');

  switch (type) {
    case 'image/jpeg':
      return prefix.startsWith('ffd8ff') &&
        bytes.includes(startOfScan) &&
        bytes.readUInt16BE(bytes.length - 2) === 0xffd9
        ? type
        : null;
    case 'image/png':
      return bytes.length >= 57 &&
        prefix === '89504e470d0a1a0a0000000d' &&
        bytes.toString('latin1', 12, 16) === 'IHDR' &&
        bytes.readUInt32BE(16) > 0 &&
        bytes.readUInt32BE(20) > 0 &&
        hasPngData(bytes) &&
        bytes.subarray(-12).toString('hex') === '0000000049454e44ae426082'
        ? type
        : null;
    case 'image/gif':
      return /^(474946383761|474946383961)/.test(prefix) &&
        bytes.readUInt16LE(6) > 0 &&
        bytes.readUInt16LE(8) > 0 &&
        bytes.includes(0x2c, 13) &&
        bytes.at(-1) === 0x3b
        ? type
        : null;
    case 'image/webp':
      return /^52494646.{8}57454250/.test(prefix) &&
        bytes.readUInt32LE(4) === bytes.length - 8 &&
        bytes.readUInt32LE(16) > 0 &&
        bytes.readUInt32LE(16) <= bytes.length - 20 &&
        ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.toString('latin1', 12, 16))
        ? type
        : null;
    default:
      return null;
  }
}
