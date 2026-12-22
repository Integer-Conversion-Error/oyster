import { db } from '@oyster/db';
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
  const response = await fetch(pictureUrl);

  if (!response.ok) {
    return;
  }

  return saveProfilePicture(memberId, await response.blob());
}

export async function saveProfilePicture(memberId: string, file: Blob) {
  if (!file.size || file.size > 5 * 1024 * 1024) return;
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
    await deleteObject({ bucket, key });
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
  // Serialize replacements for one member. An upload failure leaves the
  // current row and object alone, and a failed delete rolls the update back.
  await db.transaction().execute(async (trx) => {
    const { profilePictureKey: key } = await trx
      .selectFrom('students')
      .select('profilePictureKey')
      .where('id', '=', memberId)
      .forUpdate()
      .executeTakeFirstOrThrow();

    await trx
      .updateTable('students')
      .set(next)
      .where('id', '=', memberId)
      .execute();

    if (key && /^members\/[\w-]+(?:\.\w+)?$/.test(key)) {
      await deleteObject({ bucket: publicBucket(), key });
    }
  });
}
