import { bootstrapOwners } from '@oyster/core/admins/bootstrap';
import { db } from '@oyster/db';

try {
  if (process.env.ENVIRONMENT === 'production') {
    const created = await bootstrapOwners(process.env.INITIAL_OWNERS);

    console.log(`Initial owner setup complete. Created ${created} owners.`);
  }
} finally {
  await db.destroy();
}
