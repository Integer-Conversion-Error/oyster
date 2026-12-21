import { type Kysely } from 'kysely';

import { type DB } from '../shared/types';

const prompts = [
  'My favourite place in Türkiye is…',
  'The Turkish dish I could eat every day is…',
  'My most controversial Turkish food opinion is…',
  'Something I miss about Türkiye is…',
  'My favourite Turkish saying is…',
  'Çay or kahve, and why?',
  'If I could live anywhere in Türkiye, it would be…',
  'Ask me about…',
  "Something I'm currently building is…",
  "A technology I'm excited about is…",
  "The best career advice I've received is…",
  'My most controversial tech opinion is…',
  'If I started a company tomorrow, it would…',
  "A problem I'd love to solve is…",
  "I'd love to connect with people who…",
  'Something I can help you with is…',
  "Something I'd love to learn from another member is…",
  "I'm looking for a collaborator to…",
  'The best way to start a conversation with me is…',
  "Outside of tech, you'll find me…",
  'A random skill I have is…',
  'My current obsession is…',
  "If I weren't in tech, I'd be…",
  'Something I could talk about for hours is…',
  'My ideal weekend looks like…',
].map((text, index) => ({ id: 'ts_icebreaker_' + (index + 1), text }));

export async function up(db: Kysely<DB>) {
  const existing = await db
    .selectFrom('icebreakerPrompts')
    .select('text')
    .where('deletedAt', 'is', null)
    .execute();
  const seen = new Set(existing.map(({ text }) => text));
  const missing = prompts.filter(({ text }) => !seen.has(text));
  if (missing.length) {
    await db
      .insertInto('icebreakerPrompts')
      .values(missing)
      .onConflict((oc) => oc.column('id').doUpdateSet({ deletedAt: null }))
      .execute();
  }
}

export async function down(db: Kysely<DB>) {
  await db
    .updateTable('icebreakerPrompts')
    .set({ deletedAt: new Date() })
    .where(
      'id',
      'in',
      prompts.map(({ id }) => id)
    )
    .where('deletedAt', 'is', null)
    .execute();
}
