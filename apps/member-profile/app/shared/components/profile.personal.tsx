import { useFeatures } from '@oyster/core/feature-flags/ui';
import { type Country } from '@oyster/core/location/types';
import { CityCombobox, type CityComboboxProps } from '@oyster/core/location/ui';
import {
  APPLICATION_GENDERS,
  FORMATTED_GENDER,
  type Gender,
} from '@oyster/types';
import {
  Checkbox,
  DatePicker,
  Field,
  type FieldProps,
  Select,
} from '@oyster/ui';

import { EthnicityMultiCombobox } from '@/shared/components/ethnicity-combobox';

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

type EthnicityFieldProps = FieldProps<
  Pick<Country, 'code' | 'demonym' | 'flagEmoji'>[]
> & {
  description?: string;
};

export function EthnicityField({
  defaultValue = [],
  description,
  error,
  name,
}: EthnicityFieldProps) {
  return (
    <Field
      description={description}
      error={error}
      labelFor={name}
      label="Ethnicity"
    >
      <EthnicityMultiCombobox
        defaultValues={defaultValue.map((ethnicity) => {
          return {
            label: `${ethnicity.flagEmoji} ${ethnicity.demonym}`,
            value: ethnicity.code!,
          };
        })}
        name={name}
      />
    </Field>
  );
}

export function GenderField({ defaultValue, error, name }: FieldProps<string>) {
  return (
    <Field error={error} label="Gender" labelFor={name} required>
      <Select defaultValue={defaultValue} id={name} name={name} required>
        {defaultValue &&
          !APPLICATION_GENDERS.some((value) => value === defaultValue) && (
            <option value={defaultValue}>
              {FORMATTED_GENDER[defaultValue as Gender]}
            </option>
          )}
        {APPLICATION_GENDERS.map((value) => {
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

type HometownFieldProps = FieldProps<string> &
  CityComboboxProps & { description?: string };

export function HometownField({
  defaultValue,
  defaultLatitude,
  defaultLongitude,
  description,
  error,
  latitudeName,
  longitudeName,
  name,
  required,
}: HometownFieldProps) {
  return (
    <Field
      description={description}
      error={error}
      labelFor={name}
      label="Hometown"
      required={required}
    >
      <CityCombobox
        defaultLatitude={defaultLatitude}
        defaultLongitude={defaultLongitude}
        defaultValue={defaultValue}
        name={name}
        latitudeName={latitudeName}
        longitudeName={longitudeName}
        required={required}
      />
    </Field>
  );
}
