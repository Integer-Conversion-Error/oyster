import { expect, test } from 'bun:test';

import { profileImageType } from './profile-image-type';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

test('uses a canonical type for profile images', () => {
  expect(profileImageType(png, 'Image/PNG; charset=binary')).toBe('image/png');
});

test('blocks empty, mislabeled and active content before storage', () => {
  expect(profileImageType(Buffer.alloc(0), 'image/png')).toBeNull();
  expect(profileImageType(png, 'image/jpeg')).toBeNull();
  expect(profileImageType(png, null)).toBeNull();
  expect(profileImageType(png.subarray(0, -5), 'image/png')).toBeNull();
  expect(
    profileImageType(Buffer.from('<svg onload="test()"/>'), 'image/svg+xml')
  ).toBeNull();
  expect(
    profileImageType(Buffer.from('<html>unavailable</html>'), 'image/png')
  ).toBeNull();
});

test('rejects raster containers missing image data', () => {
  const noData = Buffer.from(png);

  noData.write('tEXt', noData.indexOf('IDAT'));
  expect(profileImageType(noData, 'image/png')).toBeNull();
  const jpeg = Buffer.concat([
    Buffer.from('ffd8ff', 'hex'),
    Buffer.alloc(25),
    Buffer.from('ffd9', 'hex'),
  ]);

  expect(profileImageType(jpeg, 'image/jpeg')).toBeNull();
  const gif = Buffer.from('474946383961010001000000000000000000003b', 'hex');

  expect(profileImageType(gif, 'image/gif')).toBeNull();
  const webp = Buffer.from('524946460c000000574542505650384c00000000', 'hex');

  expect(profileImageType(webp, 'image/webp')).toBeNull();
});
