import { expect, spyOn, test } from 'bun:test';

import { db } from '@oyster/db';
import { APPLICATION_GENDERS } from '@oyster/types';

import * as bull from '@/infrastructure/bull';
import { acceptApplication, apply } from './applications';
import { ApplyInput } from './applications.types';
import { backgrounds, searchKey } from './turkic-background';

const example = {
  firstName: 'Deniz',
  lastName: 'Example',
  email: 'deniz@example.com',
  linkedInUrl: 'https://www.linkedin.com/in/deniz-example',
  communityConnection: 'roots',
  careerStage: 'professional',
  gender: 'prefer_not_to_say',
  turkicBackgrounds: ['turkiye', 'ahiska', 'ahiska', 'other'],
  otherTurkicBackground: '  Family community  ',
  contribution: 'Mentoring',
  goals: 'Finding collaborators',
  codeOfConduct: '1',
};

test('only supported choices and meaningful write-ins are accepted', () => {
  for (const gender of APPLICATION_GENDERS) {
    expect(ApplyInput.safeParse({ ...example, gender }).success).toBe(true);
  }

  for (const invalid of [
    { gender: 'cisgender_man' },
    { codeOfConduct: '0' },
    { communityConnection: 'unknown' },
    { turkicBackgrounds: ['unrecognized'] },
    { otherTurkicBackground: '  ' },
    { careerStage: 'student' },
  ]) {
    expect(ApplyInput.safeParse({ ...example, ...invalid }).success).toBe(
      false
    );
  }

  expect(searchKey(backgrounds.ahiska)).toContain('ahiska');
  expect(searchKey(backgrounds.turkiye)).toContain('turkiye');
});

test('allies and private applicants can skip ancestry and stale answers are discarded', () => {
  for (const communityConnection of ['ally', 'private']) {
    const parsed = ApplyInput.parse({
      ...example,
      communityConnection,
      race: ['other'],
      otherDemographics: ['low_income'],
    });

    expect(parsed.turkicBackgrounds).toEqual([]);
    expect(parsed.otherTurkicBackground).toBeUndefined();
    expect(parsed).not.toHaveProperty('race');
    expect(parsed).not.toHaveProperty('otherDemographics');
  }

  expect(
    ApplyInput.parse({ ...example, turkicBackgrounds: undefined })
      .turkicBackgrounds
  ).toEqual([]);
});

test('students can enter a school and field of study outside the lists', () => {
  const student = ApplyInput.parse({
    ...example,
    careerStage: 'student',
    schoolId: 'other',
    otherSchool: 'Example University',
    major: 'other',
    otherMajor: 'Design',
    educationLevel: 'masters',
    graduationMonth: '5',
    graduationYear: '2029',
  });

  expect(student.schoolId).toBeUndefined();
  expect(student.otherSchool).toBe('Example University');
  expect(student.otherMajor).toBe('Design');
  expect(student.graduationYear).toBe(2029);
});

test('accepting a professional keeps backgrounds on the application, without inventing education dates', async () => {
  spyOn(bull, 'job').mockImplementation(() => {});
  const parsed = ApplyInput.parse({ ...example, gender: 'female' });

  await apply(parsed);
  const record = await db
    .selectFrom('applications')
    .selectAll()
    .where('email', '=', example.email)
    .executeTakeFirstOrThrow();

  expect(record.turkicBackgrounds).toEqual(['turkiye', 'ahiska', 'other']);
  expect(record.otherTurkicBackground).toBe('Family community');
  expect(record.communityConnection).toBe('roots');
  expect(record.careerStage).toBe('professional');
  expect(record.otherDemographics).toEqual([]);
  expect(record.race).toEqual([]);
  await db
    .insertInto('admins')
    .values({
      id: 'reviewer',
      firstName: 'Test',
      lastName: 'Reviewer',
      role: 'owner',
      email: 'test@example.com',
    })
    .execute();
  await acceptApplication(record.id, 'reviewer');
  const member = await db
    .selectFrom('students')
    .selectAll()
    .where('applicationId', '=', record.id)
    .executeTakeFirstOrThrow();

  expect(member.graduationYear).toBeNull();
  expect(member.gender).toBe('female');
  expect(member.race).toEqual([]);
  expect(member).not.toHaveProperty('turkicBackgrounds');
});
