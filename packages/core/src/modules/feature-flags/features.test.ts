import { expect, test } from 'bun:test';

import { db } from '@oyster/db';

import { isJobEnabled } from '@/infrastructure/bull';
import { addOpportunity, editOpportunity } from '@/modules/opportunities';
import { featureNames, resolveFeatures } from './features';
import {
  featureMiddleware,
  getFeatures,
} from './queries/is-feature-flag-enabled';

test('missing flags are disabled and only known names are exposed', () => {
  expect(Object.values(resolveFeatures([])).every((value) => !value)).toBe(
    true
  );
  expect(
    Object.keys(resolveFeatures([{ name: 'unknown', enabled: true }]))
  ).toEqual([...featureNames]);
});

test('resume books cannot write to a disabled Airtable integration', () => {
  const books = { name: 'resume_books', enabled: true };

  expect(resolveFeatures([books]).resume_books).toBe(false);
  expect(
    resolveFeatures([books, { name: 'airtable', enabled: true }]).resume_books
  ).toBe(true);
});

test('route guards pick up owner edits, including deletion', async () => {
  const [guard] = featureMiddleware('compensation');

  expect(await guard().catch((error) => error.status)).toBe(404);
  await db
    .insertInto('featureFlags')
    .values({
      name: 'compensation',
      id: 'offer-test',
      enabled: true,
      displayName: 'Offers',
    })
    .execute();
  await guard();
  await db
    .deleteFrom('featureFlags')
    .where('name', '=', 'compensation')
    .execute();
  expect(await guard().catch((error) => error.status)).toBe(404);
});

test('optional jobs are off without blocking normal membership or email', async () => {
  for (const job of [
    'notification.slack.send',
    'notification.sms.send',
    'event.register',
    'event.sync',
    'mailchimp.add',
    'airtable.record.create.member',
    'slack.invite',
    'student.linkedin.sync',
    'gamification.activity.completed',
    'student.points.recurring',
    'peer_help.finish_reminder',
    'offer.share',
    'resume_review.check',
    'opportunity.create',
  ]) {
    expect(await isJobEnabled(job)).toBe(false);
  }

  for (const job of [
    'student.created',
    'application.review',
    'notification.email.send',
    'event.attended',
    'one_time_code.expire',
  ]) {
    expect(await isJobEnabled(job)).toBe(true);
  }
});

test('Slack-dependent switches cannot bypass the master switch', async () => {
  await db
    .insertInto('featureFlags')
    .values(
      ['chatbot', 'send_slack_messages', 'peer_help'].map((name) => ({
        name,
        displayName: name,
        enabled: true,
        id: name,
      }))
    )
    .execute();
  expect((await getFeatures()).peer_help).toBe(false);
  expect(await isJobEnabled('notification.slack.send')).toBe(false);
  expect(await isJobEnabled('slack.thread.sync_embedding')).toBe(false);
  await db
    .insertInto('featureFlags')
    .values({ name: 'slack', displayName: 'Slack', enabled: true, id: 'slack' })
    .execute();
  expect(await isJobEnabled('slack.thread.sync_embedding')).toBe(true);
  expect(await isJobEnabled('notification.slack.send')).toBe(true);
  expect(await isJobEnabled('slack.secured_the_bag.reminder')).toBe(false);
});

test('manual opportunity edits publish without a browser or AI', async () => {
  const result = await addOpportunity({
    link: 'https://example.invalid/job',
    postedBy: '1',
  });

  if (!result.ok) throw new Error(result.error);
  const id = result.data.id;
  const getDraft = () =>
    db
      .selectFrom('opportunities')
      .select('refinedAt')
      .where('id', '=', id)
      .executeTakeFirstOrThrow();

  expect((await getDraft()).refinedAt).toBeNull();
  await db
    .insertInto('opportunityTags')
    .values({ id: 'tag', color: 'blue-100', name: 'Test' })
    .execute();
  await editOpportunity(id, {
    companyId: '1',
    companyName: null,
    title: 'Engineer',
    description: 'A job',
    tags: ['tag'],
    expiresAt: '2030-01-01',
  });
  expect((await getDraft()).refinedAt).not.toBeNull();
});
