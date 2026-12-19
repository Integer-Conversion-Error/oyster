import { type FeatureFlagName } from './features';

// Match whole queue names or specific jobs on shared queues. Email and
// local membership/event processing must work without any integrations.
const requirements: Record<string, FeatureFlagName[]> = {
  airtable: ['airtable'],
  'event.register': ['airmeet'],
  'event.registered': ['airtable'],
  'event.recent.sync': ['airmeet'],
  'event.sync': ['airmeet'],
  'event.upcoming.notification': ['slack'],
  feed: ['slack'],
  gamification: ['points_page'],
  mailchimp: ['mailchimp'],
  'notification.slack.send': ['send_slack_messages'],
  'notification.slack.ephemeral.send': ['send_slack_messages'],
  'notification.sms.send': ['sms'],
  offer: ['compensation', 'slack'],
  'opportunity.check_expired': ['opportunity_ai'],
  'opportunity.check_expired.all': ['opportunity_ai'],
  'opportunity.create': ['slack', 'opportunity_ai'],
  peer_help: ['peer_help'],
  'profile.views.notification.monthly': ['slack'],
  resume_review: ['resume_review'],
  slack: ['slack'],
  'slack.chatbot.message': ['slack', 'chatbot'],
  'slack.message.answer': ['slack', 'chatbot'],
  'slack.question.answer.private': ['slack', 'chatbot'],
  'slack.thread.sync_embedding': ['slack', 'chatbot'],
  'slack.secured_the_bag.reminder': ['slack', 'compensation'],
  'student.birthdate.daily': ['slack'],
  'student.linkedin.sync': ['apify'],
  'student.points.recurring': ['points_page'],
  'student.statuses.backfill': ['slack_activity'],
  'student.statuses.new': ['slack_activity'],
};

export function jobFeatures(name: string): FeatureFlagName[] {
  const queue = name.split('.')[0];

  if (Object.hasOwn(requirements, name)) return requirements[name];

  return Object.hasOwn(requirements, queue) ? requirements[queue] : [];
}
