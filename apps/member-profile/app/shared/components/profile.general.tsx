import { useState } from 'react';

import { CityCombobox, type CityComboboxProps } from '@oyster/core/location/ui';
import { nullableField, Student } from '@oyster/types';
import { Field, type FieldProps, Input, Text } from '@oyster/ui';

export const locationFields = {
  currentLocation: nullableField(Student.shape.currentLocation),
  currentLocationLatitude: nullableField(Student.shape.currentLocationLatitude),
  currentLocationLongitude: nullableField(
    Student.shape.currentLocationLongitude
  ),
};

export function CurrentLocationField({
  autocomplete,
  defaultValue,
  defaultLatitude,
  defaultLongitude,
  error,
  latitudeName,
  longitudeName,
  name,
}: FieldProps<string> &
  Omit<CityComboboxProps, 'required'> & {
    autocomplete: boolean;
  }) {
  return (
    <Field
      description="Optional. Enter your city to help nearby members find you if you join the directory."
      error={error}
      labelFor={name}
      label="Current Location"
    >
      {autocomplete ? (
        <CityCombobox
          defaultLatitude={defaultLatitude}
          defaultLongitude={defaultLongitude}
          defaultValue={defaultValue}
          name={name}
          latitudeName={latitudeName}
          longitudeName={longitudeName}
        />
      ) : (
        <Input
          defaultValue={defaultValue}
          id={name}
          name={name}
          placeholder="e.g. Ottawa, Canada"
        />
      )}
    </Field>
  );
}

type PreferredNameFieldProps = FieldProps<string> & {
  firstName: string;
  lastName: string;
};

export function PreferredNameField({
  defaultValue,
  error,
  firstName,
  lastName,
  name,
}: PreferredNameFieldProps) {
  const [value, setValue] = useState(defaultValue);

  return (
    <Field
      description="If you go by a different name, let us know here."
      error={error}
      label="Preferred Name"
      labelFor={name}
    >
      <Input
        defaultValue={defaultValue}
        id={name}
        name={name}
        onChange={(e) => setValue(e.currentTarget.value)}
      />

      {value && (
        <Text className="mt-2" color="gray-500" variant="sm">
          Your full name will appear as "{firstName} ({value}) {lastName}".
        </Text>
      )}
    </Field>
  );
}
