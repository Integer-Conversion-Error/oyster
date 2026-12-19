# Feature flags

Owners can edit switches in **Admin Dashboard → Feature Flags** at
`/feature-flags`. Refresh an open page after changing a switch. No rebuild
is needed. Server checks use PostgreSQL, including for direct URLs and POSTs.

Run `bun db:migrate` from the Oyster workspace to install the switches.
The migration inserts disabled rows and preserves any existing settings.
Development seeding restores the optional rows as disabled. Missing rows
are off. Deleting a switch leaves its data intact.

The pre-existing `family_application` switch still controls public applications.
Create and enable it separately when ready to accept applications.

## Optional features

| Switch | What enabling it does |
| --- | --- |
| `chatbot` | Show Ask AI and allow Slack thread indexing and bot answers. Configure Anthropic, Cohere, OpenAI and Pinecone. |
| `resume_review` | Enable AI resume feedback and review checks. Configure Anthropic. |
| `opportunity_ai` | Extract opportunity details, generate tags and run browser checks. Configure Anthropic and the browser endpoint. Manual posting works with this off. |
| `compensation` | Show Offers. Location cleanup uses Anthropic. Importing offers also requires Slack. |
| `peer_help` | Show Peer Help and run reminders. Requires `slack` for introductions. |
| `points_page` | Enable points, rewards, grants and gamification administration. |
| `slack_activity` | Show Slack streaks and the activity leaderboard. Requires `slack`. |
| `community_recaps` | Show weekly recaps. The points leaderboard and Slack announcements respect their own switches. |
| `resume_books` | Enable resume books, sponsorships and Google Drive authorization. Requires `airtable` and Google Drive credentials. |
| `external_resources` | Show upstream social, chapter, booking and resource links. Review the destinations first. Member-submitted resources are independent. |
| `merchandise` | Show the upstream store and its link. |

## Integrations

Provision credentials before enabling an integration. The three applications
can start without credentials for disabled services. See
[the integration guide](./how-to-enable-integrations.md) for setup.

| Switch | What enabling it does |
| --- | --- |
| `slack` | Enable Slack sign-in, callbacks, event ingestion, invites and account sync. |
| `send_slack_messages` | Allow outgoing Slack notifications when Slack is enabled. |
| `slack_emoji_updates` | Allow Slack emoji announcements when Slack is enabled. |
| `airmeet` | Sync virtual events and register attendees remotely. Local registration remains available. |
| `airtable` | Synchronize external records. |
| `mailchimp` | Synchronize audience membership. Transactional email remains independent. |
| `apify` | Import LinkedIn profile and company data. LinkedIn sign-in is independent. |
| `mixpanel` | Track events and member profiles. |
| `sms` | Allow Twilio SMS jobs. |

The list of recognized names lives in
[features.ts](../packages/core/src/modules/feature-flags/features.ts).
[Job requirements](../packages/core/src/modules/feature-flags/job-features.ts)
are checked before enqueue and again when processing. Workers skip disabled
jobs, including existing scheduled runs. Skipped runs are not replayed.
Disabling a feature does not cancel a request already in progress.
