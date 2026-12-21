import { expect, test } from 'bun:test';
import { ReferFriendInput } from '../referrals/referrals.types';
import { ApplyInput } from './applications.types';

const applicant = {
  email: 'Ada@Example.com',
  firstName: 'Ada',
  lastName: 'Kaya',
  linkedInUrl: 'https://www.linkedin.com/in/ada-example',
  gender: 'prefer_not_to_say',
  otherDemographics: ['prefer_not_to_say'],
  contribution: 'Share design reviews.',
  goals: 'Meet other designers.',
  codeOfConduct: '1',
};

test('members can apply and be referred without a school email or education record', () => {
  const result = ApplyInput.parse(applicant);
  expect(result.email).toBe('ada@example.com');
  expect(result.graduationYear).toBeUndefined();
  expect(
    ReferFriendInput.parse({ ...applicant, referrerId: 'member' }).email
  ).toBe(result.email);
});

test('students and graduates can include academic details', () => {
  const record = ApplyInput.parse({
    ...applicant,
    email: 'ada@uni.edu.tr',
    educationLevel: 'masters',
    major: 'computer_science',
    graduationYear: '2020',
    graduationMonth: '6',
  });
  expect(record.graduationYear).toBe(2020);
});

test('applications still require a valid email, LinkedIn and consent', () => {
  for (const invalid of [
    { email: 'invalid' },
    { linkedInUrl: '' },
    { codeOfConduct: undefined },
  ]) {
    expect(ApplyInput.safeParse({ ...applicant, ...invalid }).success).toBe(
      false
    );
  }
});
