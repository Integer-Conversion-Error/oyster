import type { Kysely } from 'kysely';

// Stable IDs let rollback remove only the switches inserted by this migration.
export const switches = {
  airmeet: 'Airmeet event sync and registration',
  airtable: 'Airtable synchronization',
  apify: 'LinkedIn imports via Apify',
  chatbot: 'Ask AI and Slack thread indexing',
  community_recaps: 'Community recaps',
  compensation: 'Offers and compensation',
  external_resources: 'ColorStack links and social accounts',
  mailchimp: 'Mailchimp audience sync',
  merchandise: 'ColorStack merchandise',
  mixpanel: 'Mixpanel analytics',
  opportunity_ai: 'AI opportunity extraction and tagging',
  peer_help: 'Peer help',
  points_page: 'Points and gamification',
  resume_books: 'Resume books and sponsorships',
  resume_review: 'AI resume reviews',
  send_slack_messages: 'Send Slack notifications',
  slack: 'Slack integration and login',
  slack_activity: 'Slack streaks and leaderboards',
  slack_emoji_updates: 'Slack emoji updates',
  sms: 'Twilio SMS',
};

export async function up(db: Kysely<any>) {
  await db
    .insertInto('feature_flags')
    .values(
      Object.entries(switches).map(([name, display_name]) => ({
        id: 'optional_' + name,
        name,
        display_name,
        enabled: false,
      }))
    )
    .onConflict((oc) => oc.column('name').doNothing())
    .execute();
}

export async function down(db: Kysely<any>) {
  await db
    .deleteFrom('feature_flags')
    .where(
      'id',
      'in',
      Object.keys(switches).map((name) => 'optional_' + name)
    )
    .execute();
}
