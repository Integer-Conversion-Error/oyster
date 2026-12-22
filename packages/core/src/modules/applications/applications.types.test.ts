import { expect, test } from 'bun:test';
import { ReferFriendInput } from '../referrals/referrals.types';
import { ApplyInput } from './applications.types';

const applicant = {
  applicantType: 'professional',
  position: 'Designer',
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

const student = {
  ...applicant,
  applicantType: 'student',
  studentPath: 'education',
  email: 'ada@uni.edu.tr',
  schoolId: 'other',
  otherSchool: 'University',
  educationLevel: 'masters',
  major: 'computer_science',
  graduationYear: String(new Date().getFullYear() + 3),
  graduationMonth: '6',
};

test('student applications support undergraduate, masters, and doctoral programs', () => {
  for (const educationLevel of ['undergraduate', 'masters', 'phd'] as const) {
    const result = ApplyInput.parse({ ...student, educationLevel });
    expect(result.educationLevel).toBe(educationLevel);
    expect(result.position).toBeUndefined();
  }
});

test('enrolled students must supply a school and valid program dates', () => {
  for (const invalid of [
    { otherSchool: '' },
    { major: undefined },
    { educationLevel: undefined },
    { graduationYear: 2000 },
    { graduationMonth: '14' },
    { studentPath: undefined },
  ]) {
    expect(ApplyInput.safeParse({ ...student, ...invalid }).success).toBe(
      false
    );
  }
});

test('interns need a role and host but do not need a degree', () => {
  const intern = {
    ...applicant,
    applicantType: 'student',
    studentPath: 'internship',
    organization: 'Example',
  };
  expect(ApplyInput.parse(intern).graduationYear).toBeUndefined();
  expect(ApplyInput.safeParse({ ...intern, organization: '' }).success).toBe(
    false
  );
});

test('professionals need a role but can use a personal email and omit an employer', () => {
  const professor = ApplyInput.parse({
    ...student,
    applicantType: 'professional',
    position: 'Professor',
  });
  expect(professor.studentPath).toBeUndefined();
  expect(professor.educationLevel).toBeUndefined();
  for (const invalid of [
    { applicantType: undefined },
    { position: '  ' },
    { evidenceUrl: 'javascript:alert(0)' },
    { linkedInUrl: 'https://example.com/linkedin.com/in/ada' },
  ]) {
    expect(ApplyInput.safeParse({ ...applicant, ...invalid }).success).toBe(
      false
    );
  }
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
