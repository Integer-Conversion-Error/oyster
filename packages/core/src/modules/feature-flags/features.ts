// Only these booleans are sent to the browser. Missing rows default to off.
export const featureNames = [
  'airmeet',
  'airtable',
  'apify',
  'chatbot',
  'community_recaps',
  'compensation',
  'external_resources',
  'family_application',
  'mailchimp',
  'merchandise',
  'mixpanel',
  'opportunity_ai',
  'peer_help',
  'points_page',
  'resume_books',
  'resume_review',
  'send_slack_messages',
  'slack',
  'slack_activity',
  'slack_emoji_updates',
  'sms',
] as const;

export type FeatureFlagName = (typeof featureNames)[number];
export type Features = Record<FeatureFlagName, boolean>;

export function resolveFeatures(
  rows: { name: string; enabled: boolean }[]
): Features {
  const enabled = new Set(
    rows.filter((row) => row.enabled).map((row) => row.name)
  );
  const flags = Object.fromEntries(
    featureNames.map((name) => [name, enabled.has(name)])
  ) as Features;

  // A child switch cannot bypass a disabled integration.
  flags.resume_books &&= flags.airtable;
  flags.peer_help &&= flags.slack;
  flags.slack_activity &&= flags.slack;
  flags.send_slack_messages &&= flags.slack;
  flags.slack_emoji_updates &&= flags.slack;

  return flags;
}
