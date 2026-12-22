import { db } from '@oyster/db';
import { MemberStatus } from '@oyster/types';
import { id } from '@oyster/utils';

import {
  deleteObject,
  putObject,
  R2_PUBLIC_BUCKET_NAME,
  R2_PUBLIC_BUCKET_URL,
} from '@/infrastructure/s3';
import { profileImageType } from './profile-image-type';

type UploadProfilePictureInput = {
  memberId: string;
  pictureUrl: string;
};

// Only used by server-side LinkedIn and Slack imports. The member action
// accepts a file, never a client-supplied URL, object key or bucket.
export async function uploadProfilePicture({
  memberId,
  pictureUrl,
}: UploadProfilePictureInput) {
  const member = await db
    .selectFrom('students')
    .select('id')
    .where('id', '=', memberId)
    .where('status', '=', MemberStatus.ACTIVE)
    .executeTakeFirst();

  if (!member) return;
  const response = await fetch(pictureUrl, {
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    return;
  }

  if (!response.body) return;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;

  for (;;) {
    const { done, value } = await reader.read();

    if (done) break;
    size += value.byteLength;

    if (size > MAX_BYTES) {
      await reader.cancel();

      return;
    }

    chunks.push(value);
  }

  return saveProfilePicture(
    memberId,
    new Blob(chunks, { type: response.headers.get('content-type') || '' })
  );
}

const MAX_BYTES = 5 * 1024 * 1024;

export async function saveProfilePicture(memberId: string, file: Blob) {
  if (!file.size || file.size > MAX_BYTES) return;
  const buffer = Buffer.from(await file.arrayBuffer());
  const contentType = profileImageType(buffer, file.type);

  if (!contentType) return;

  const bucket = publicBucket();
  const key = `members/${id()}.${contentType.slice('image/'.length)}`;
  const picture = {
    profilePicture: `${R2_PUBLIC_BUCKET_URL.replace(/\/$/, '')}/${key}`,
    profilePictureKey: key,
  };

  await putObject({
    bucket,
    content: buffer,
    contentType,
    key,
  });

  try {
    await replacePicture(memberId, picture);
  } catch (error) {
    // An interrupted commit or failed compensation can leave the NEW key
    // referenced. Never delete a potentially current profile picture.
    const current = await db
      .selectFrom('students')
      .select('profilePictureKey')
      .where('id', '=', memberId)
      .executeTakeFirst();

    if (current?.profilePictureKey !== key) await deleteObject({ bucket, key });
    throw error;
  }

  return picture;
}

export function removeProfilePicture(memberId: string) {
  return replacePicture(memberId, {
    profilePicture: null,
    profilePictureKey: null,
  });
}

function publicBucket() {
  // The storage client falls back to the private bucket for an empty name.
  if (
    !R2_PUBLIC_BUCKET_NAME ||
    !R2_PUBLIC_BUCKET_URL ||
    R2_PUBLIC_BUCKET_NAME === process.env.R2_BUCKET_NAME
  ) {
    throw new Error('A separate public profile image bucket is required.');
  }

  return R2_PUBLIC_BUCKET_NAME;
}

async function replacePicture(
  memberId: string,
  next: {
    profilePicture: string | null;
    profilePictureKey: string | null;
  }
) {
  // Keep the old object until the database confirms the new reference.
  // Membership can change while the upload is in progress.
  const previous = await db.transaction().execute(async (trx) => {
    const current = await trx
      .selectFrom('students')
      .select(['profilePicture', 'profilePictureKey'])
      .where('id', '=', memberId)
      .where('status', '=', MemberStatus.ACTIVE)
      .forUpdate()
      .executeTakeFirstOrThrow();

    await trx
      .updateTable('students')
      .set(next)
      .where('id', '=', memberId)
      .execute();

    return current;
  });
  const key = previous.profilePictureKey;

  if (!key || !/^members\/[\w-]+(?:\.\w+)?$/.test(key)) return;

  try {
    await deleteObject({ bucket: publicBucket(), key });
  } catch (error) {
    // Restore only our change, never overwrite a later successful upload.
    await db
      .updateTable('students')
      .set(previous)
      .where('id', '=', memberId)
      .where(
        'profilePictureKey',
        next.profilePictureKey ? '=' : 'is',
        next.profilePictureKey
      )
      .execute();
    throw error;
  }
}
