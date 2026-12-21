export function formatHeadline({
  graduationYear,
  headline,
  school,
}: {
  graduationYear: string | number | null;
  headline: string | null;
  school: string | null | undefined;
}) {
  return (
    headline ||
    (school && graduationYear
      ? `${school} ’${String(graduationYear).slice(-2)}`
      : school || 'TurkStack member')
  );
}

export function formatName({
  firstName,
  lastName,
  preferredName,
}: {
  firstName: string;
  lastName: string;
  preferredName: string | null;
}) {
  return preferredName
    ? `${firstName} (${preferredName}) ${lastName}`
    : `${firstName} ${lastName}`;
}
