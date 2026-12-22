# How to Implement a Database Migration

## Context

We are using [PostgreSQL](https://www.postgresql.org) as our primary database,
and [Kysely](https://kysely.dev) as our query builder to communicate with our
database. Kysely also supports classic "up"/"down" migrations.

## Where Our Migrations Live

All of our database migrations live in our `@oyster/db` package, specifically
[here](../packages/db/src/migrations).

## How to Run Migrations

We have a [`migrate`](../packages/db/src/scripts/migrate.ts) script, which
effectively executes any migrations that haven't been executed yet. To run this
script:

```sh
bun db:migrate
```

Note: Kysely automatically knows which migrations have been executed or not
because it has its own internal table within our database where it stores the
migrations it's executed (and when it executed them). You'll be able to verify
that a migration has run successfully if it shows up in this query:

```sql
select * from kysely_migrations;
```

## How to Create a Migration

To create a migration file, run:

```sh
bun db:migration:create
```

In the prompt, you'll need to enter a name for your migration, and then your
migration file will be created! Boom! 💥

## Rehearse a TurkStack release

From the Oyster root with Docker running, use the release candidate's migration
directory and installed dependencies.

```sh
bun packages/db/src/scripts/verify-release.ts
bun test ./packages/core/src/modules/applications/university.test.ts
```

The first command creates disposable PostgreSQL 15 databases on loopback and
supplies their URLs to the migration and type generation commands. It exercises
a fresh install and both historical upgrade paths. The
[historical ledgers](../packages/db/src/test/release-histories.ts) record the
98 events and 102 community migration names before the merge. The verifier
rejects a missing name before running migrations. Leave these snapshots
unchanged when adding migrations so each new file runs against populated data.
The events branch already has public listings. The community branch has saved
profiles and application verification but lacks public event flags.
Both have members, profile image references, pending applications and events.
The test compares stored values,
migration names and timestamps, event visibility and verification state,
repeats the upgrade, then compares generated types across all three databases.
It also checks the subscriber table when the newsletter migration is included.

Before deploying, confirm the staging connection points at an isolated restore
of the latest verified backup. Keep workers, mail and external integrations off.
Record the candidate revision, backup checksum, previous image digest, ledger,
row counts and aggregate checks of existing application, member and event data.
Run `bun db:migrate` twice on this staging copy. The second run must apply
nothing. Compare the original columns and file references with the snapshot.
Existing event visibility, verification timestamps and saved profile pairs must
match, and events that predate public listing must remain private. Compare
`packages/db/dist/db.d.ts` with a fresh install of the same revision. Keep
member records and database URLs out of test reports.

## Roll back safely

If rehearsal fails, stop rollout. Before any live migration, pause writes and
workers and take a fresh verified backup. If a deployment fails, keep writes
paused and preserve the failed state for diagnosis. When the previous image
is compatible with the new schema, restore that image and leave the additive
schema intact. Otherwise restore the pre-release dump to a **new, isolated**
PostgreSQL 15 database with `pg_restore --exit-on-error --no-owner --no-acl`.
Verify the recorded ledger, counts, application decisions, event visibility
and profile references. Reconcile any writes since the backup before switching
the old image to the recovered database. Check login, app health and one
controlled worker job before resuming writes and normal job processing.

## Common Errors

```
Error: corrupted migrations: previously executed migration <SOME_MIGRATION_NAME> is missing.
```

Compare the ledger with the release's migration filenames. Kysely identifies
the two parallel community and event migrations by their full names, including
the suffix after their shared timestamp. Keep previously applied names intact.
Restore missing files from the matching revision before retrying in isolation.
Never reset a populated database or edit its ledger to bypass this error.
