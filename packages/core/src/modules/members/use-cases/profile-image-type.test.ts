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
