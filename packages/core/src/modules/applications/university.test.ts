import { test, expect } from 'bun:test';
import { hasUniversityPriority, universityForDomain } from './university';
test('recognizes universities and student subdomains across countries', () => {
  expect(universityForDomain('STU.ITU.EDU.TR')).toBe(
    'Istanbul Technical University'
  );
  expect(universityForDomain('boun.edu.tr')).toBe('Boğaziçi University');
  expect(universityForDomain('mail.utoronto.ca')).toBe('University of Toronto');
});
test('unknown and malformed domains require manual review', () => {
  for (const value of [
    'unknown.edu.tr',
    'gmail.com',
    'edu.tr',
    'itu.edu.tr.example.org',
    'notitu.edu.tr',
    'x..itu.edu.tr',
    '',
  ])
    expect(universityForDomain(value)).toBeNull();
});

test('priority requires confirmation and a recognized university inbox', () => {
  const student = {
    applicantType: 'student',
    email: 'applicant@stu.itu.edu.tr',
    emailVerifiedAt: new Date(),
  };
  expect(hasUniversityPriority(student)).toBe(true);
  expect(hasUniversityPriority({ ...student, emailVerifiedAt: null })).toBe(
    false
  );
  for (const email of [
    'applicant@gmail.com',
    'applicant@unknown.edu',
    'applicant@itu.edu.tr.example.org',
  ])
    expect(hasUniversityPriority({ ...student, email })).toBe(false);
});

test('only professors among professionals receive university priority', () => {
  const applicant = {
    applicantType: 'professional',
    email: 'faculty@boun.edu.tr',
    emailVerifiedAt: new Date(),
  };
  for (const position of [
    'Assistant Professor',
    'Associate Professor of CS',
    'Prof. Dr.',
    'Doç. Dr.',
    'Dr. Öğretim Üyesi',
    'Profesör',
  ]) {
    expect(hasUniversityPriority({ ...applicant, position })).toBe(true);
    expect(
      hasUniversityPriority({ ...applicant, position, emailVerifiedAt: null })
    ).toBe(false);
    expect(
      hasUniversityPriority({
        ...applicant,
        position,
        email: 'faculty@gmail.com',
      })
    ).toBe(false);
  }
  for (const position of [
    'Software Engineer',
    'Professional',
    'IT staff',
    null,
  ])
    expect(hasUniversityPriority({ ...applicant, position })).toBe(false);
});
