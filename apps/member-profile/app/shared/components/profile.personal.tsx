import { useFeatures } from '@oyster/core/feature-flags/ui';
import { FORMATTED_GENDER, type Gender } from '@oyster/types';
import {
  Checkbox,
  DatePicker,
  Field,
  type FieldProps,
  Input,
  Select,
} from '@oyster/ui';

import { connections, languages, provinces } from '@/shared/community';

export function BirthdateNotificationField({
  defaultValue,
  error,
  name,
}: FieldProps<boolean>) {
  if (!useFeatures().slack) return null;

  return (
    <Field error={error}>
      <Checkbox
        color="gold-100"
        defaultChecked={defaultValue}
        label="Wish me a happy birthday in the Family Slack! 🎈"
        name={name}
        value="1"
      />
    </Field>
  );
}

export function BirthdateField({
  defaultValue,
  error,
  name,
}: FieldProps<string>) {
  return (
    <Field
      description={
        useFeatures().slack
          ? "We'll wish you a happy birthday in the #birthdays Slack channel!"
          : undefined
      }
      error={error}
      label="Birthdate"
      labelFor={name}
    >
      <DatePicker
        defaultValue={defaultValue}
        id={name}
        name={name}
        type="date"
      />
    </Field>
  );
}

const GENDERS_IN_ORDER: Gender[] = [
  'cisgender_man',
  'cisgender_woman',
  'transgender_man',
  'transgender_woman',
  'non_binary',
  'prefer_not_to_say',
];

export function GenderField({ defaultValue, error, name }: FieldProps<string>) {
  return (
    <Field error={error} label="Gender" labelFor={name} required>
      <Select defaultValue={defaultValue} id={name} name={name} required>
        {GENDERS_IN_ORDER.map((value) => {
          return (
            <option key={value} value={value}>
              {FORMATTED_GENDER[value]}
            </option>
          );
        })}
      </Select>
    </Field>
  );
}

type CommunityDetails = {
  memleket: string | null;
  languagesSpoken: string[];
  turkiyeConnections: string[];
};

export function CommunityFields({
  member,
  errors,
}: {
  member: CommunityDetails;
  errors: Partial<Record<keyof CommunityDetails, string>>;
}) {
  return (
    <>
      <Field
        label="Hometown (Memleket)"
        labelFor="memleket"
        error={errors.memleket}
        description="Which province in Türkiye do you call home? Leave blank if none applies."
      >
        <Input
          id="memleket"
          name="memleket"
          list="provinces"
          defaultValue={member.memleket ?? ''}
          placeholder="Search 81 provinces"
          autoComplete="off"
        />
        <datalist id="provinces">
          {provinces.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      </Field>
      <Field
        label="Languages Spoken"
        error={errors.languagesSpoken}
        required
        description="Choose at least one language. Members can find you by language and hometown when you join the directory."
      >
        <div className="grid grid-cols-2 gap-3">
          {languages.map((language) => (
            <Checkbox
              key={language}
              id={'language-' + language}
              label={language}
              name="languagesSpoken"
              value={language}
              defaultChecked={member.languagesSpoken.includes(language)}
            />
          ))}
        </div>
        <label className="text-sm" htmlFor="otherLanguages">
          Other languages (separate with commas)
        </label>
        <Input
          id="otherLanguages"
          name="otherLanguages"
          placeholder="e.g. Armenian, Italian"
          defaultValue={member.languagesSpoken
            .filter((l) => !languages.includes(l))
            .join(', ')}
        />
      </Field>
      <Field
        label="Connection to Türkiye"
        error={errors.turkiyeConnections}
        description="Optional. Select all that apply. Your answers stay off your directory profile."
      >
        <div className="grid gap-3">
          {Object.entries(connections).map(([value, label]) => (
            <Checkbox
              key={value}
              id={'connection-' + value}
              name="turkiyeConnections"
              value={value}
              label={label}
              defaultChecked={member.turkiyeConnections.includes(value)}
            />
          ))}
        </div>
      </Field>
    </>
  );
}
