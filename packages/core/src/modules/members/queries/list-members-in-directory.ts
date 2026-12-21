import { sql } from 'kysely';

import { db } from '@oyster/db';

import { type ListMembersInDirectoryWhere } from '@/modules/members/members.types';

type GetMembersOptions = {
  viewer?: { id: string; savedOnly: boolean };
  limit: number;
  page: number;
  where: ListMembersInDirectoryWhere; // TODO: These should all be optional...
};

export async function listMembersInDirectory(options: GetMembersOptions) {
  const { limit, page, where, viewer } = options;
  const {
    company,
    language,
    graduationYear,
    hometown,
    joinedDirectoryAfter,
    joinedDirectoryBefore,
    locationLatitude,
    locationLongitude,
    school,
    search,
  } = where || {};

  const query = db
    .selectFrom('students')
    .leftJoin('savedProfiles', (join) =>
      join
        .onRef('savedProfiles.profileId', '=', 'students.id')
        .on('savedProfiles.ownerId', '=', viewer?.id ?? null)
    )
    .$if(!!viewer?.savedOnly, (q) =>
      q.where('savedProfiles.profileId', 'is not', null)
    )
    .$if(!!search, (query) => {
      return query.where((eb) => {
        return eb.or([
          eb('students.email', 'ilike', `%${search}%`),
          eb('students.firstName', 'ilike', `%${search}%`),
          eb('students.headline', 'ilike', `%${search}%`),
          eb('students.lastName', 'ilike', `%${search}%`),
          eb('students.preferredName', 'ilike', `%${search}%`),
          eb(sql`first_name || ' ' || last_name`, 'ilike', `%${search}%`),
        ]);
      });
    })
    .$if(!!company, (query) => {
      return query.where((eb) => {
        return eb.exists(
          eb
            .selectFrom('workExperiences')
            .leftJoin('companies', 'companies.id', 'workExperiences.companyId')
            .whereRef('workExperiences.studentId', '=', 'students.id')
            .where('companies.id', '=', company)
            .where('workExperiences.deletedAt', 'is', null)
        );
      });
    })
    .$if(!!language, (query) =>
      query.where(sql<boolean>`${language} = ANY(students.languages_spoken)`)
    )
    .$if(!!graduationYear?.length, (query) => {
      return query.where(
        'students.graduationYear',
        'in',
        graduationYear.map(String)
      );
    })
    .$if(!!hometown, (query) => query.where('students.memleket', '=', hometown))
    .$if(!!locationLatitude && !!locationLongitude, (query) => {
      return query.where(
        sql`students.current_location_coordinates <@> point(${locationLongitude}, ${locationLatitude})`,
        '<=',
        25
      );
    })
    .$if(!!school, (query) => {
      return query.where((eb) => {
        return eb.or([
          eb('students.schoolId', '=', school),
          eb.exists(
            eb
              .selectFrom('educations')
              .whereRef('educations.studentId', '=', 'students.id')
              .where('educations.schoolId', '=', school)
              .where('educations.deletedAt', 'is', null)
          ),
        ]);
      });
    })
    .$if(!!joinedDirectoryAfter, (query) => {
      return query.where(
        'joinedMemberDirectoryAt',
        '>=',
        joinedDirectoryAfter!
      );
    })
    .$if(!!joinedDirectoryBefore, (query) => {
      return query.where(
        'joinedMemberDirectoryAt',
        '<=',
        joinedDirectoryBefore!
      );
    })
    .where('joinedMemberDirectoryAt', 'is not', null);

  const [members, { count }] = await Promise.all([
    query
      .select([
        sql<boolean>`saved_profiles.profile_id is not null`.as('saved'),
        'students.firstName',
        'students.headline',
        'students.id',
        'students.lastName',
        'students.preferredName',
        'students.profilePicture',
      ])
      .$if(!!viewer?.savedOnly, (q) =>
        q.orderBy('savedProfiles.savedAt', 'desc')
      )
      .orderBy('students.joinedMemberDirectoryAt', 'desc')
      .orderBy('students.id')
      .limit(limit)
      .offset((page - 1) * limit)
      .execute(),

    query
      .select((eb) => eb.fn.countAll().as('count'))
      .executeTakeFirstOrThrow(),
  ]);

  return {
    members,
    totalCount: Number(count),
  };
}
