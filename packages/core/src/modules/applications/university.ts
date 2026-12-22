import universities from './universities.json';

const names = new Map(Object.entries(universities));
names.set('boun.edu.tr', 'Boğaziçi University');
names.set('odtu.edu.tr', 'Middle East Technical University');

export function universityForDomain(value: string) {
  let domain = value.toLowerCase().trim();
  if (
    domain.length > 253 ||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)
  )
    return null;
  while (domain.includes('.')) {
    const name = names.get(domain);
    if (name) return name;
    domain = domain.slice(domain.indexOf('.') + 1);
  }
  return null;
}

type AcademicApplicant = {
  applicantType?: string | null;
  position?: string | null;
};

const professorTitle = new RegExp(
  String.raw`(?:^|[^\p{L}\p{N}])(?:prof(?:essor|esör)?|doç(?:ent)?|öğretim\s+üyesi)(?![\p{L}\p{N}])`,
  'iu'
);

export function isAcademicApplicant({
  applicantType,
  position,
}: AcademicApplicant) {
  if (applicantType === 'student') return true;
  if (applicantType !== 'professional') return false;
  return professorTitle.test(position ?? '');
}

export function hasUniversityPriority(
  application: AcademicApplicant & {
    email: string;
    emailVerifiedAt: Date | string | null;
  }
) {
  return (
    !!application.emailVerifiedAt &&
    isAcademicApplicant(application) &&
    !!universityForDomain(application.email.split('@')[1] ?? '')
  );
}
