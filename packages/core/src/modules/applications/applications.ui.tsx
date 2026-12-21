import React, { type PropsWithChildren, useContext, useState } from 'react';

import {
  APPLICATION_GENDERS,
  FORMATTED_GENDER,
  type Gender,
  Major,
} from '@oyster/types';
import {
  Field,
  type FieldProps,
  Input,
  Radio,
  Select,
  Textarea,
} from '@oyster/ui';
import { run, toTitleCase } from '@oyster/utils';

import {
  type EducationLevel,
  FORMATTED_EDUCATION_LEVEL,
} from '@/modules/education/education.types';
import {
  MajorCombobox,
  SchoolCombobox,
} from '@/modules/education/education.ui';

export {
  ApplicationStatus,
  ApplyInput,
  ApplicationFields,
} from '@/modules/applications/applications.types';

export { CareerField, CommunityFields } from './community-fields';
export { backgrounds, connections, careerStages } from './turkic-background';

const ApplicationContext = React.createContext({
  isOtherMajor: false,
  isOtherSchool: false,
  readOnly: false,
  setIsOtherMajor: (_: boolean) => {},
  setIsOtherSchool: (_: boolean) => {},
});

export const Application = ({
  children,
  readOnly,
}: PropsWithChildren<{ readOnly: boolean }>) => {
  const [isOtherMajor, setIsOtherMajor] = useState(false);
  const [isOtherSchool, setIsOtherSchool] = useState(false);

  return (
    <ApplicationContext.Provider
      value={{
        isOtherMajor,
        isOtherSchool,
        readOnly,
        setIsOtherMajor,
        setIsOtherSchool,
      }}
    >
      {children}
    </ApplicationContext.Provider>
  );
};

Application.ContributionField = function ContributionField({
  defaultValue,
  error,
  name,
}: FieldProps<string>) {
  const { readOnly } = useContext(ApplicationContext);

  return (
    <Field
      description="For example, you might share what you’re learning, organize a meetup or mentor someone."
      error={error}
      label="What would you like to share with the TurkStack community?"
      labelFor={name}
      required
    >
      <Textarea
        defaultValue={defaultValue}
        id={name}
        name={name}
        readOnly={readOnly}
        required
      />
    </Field>
  );
};

const EDUCATION_LEVELS_IN_ORDER: EducationLevel[] = [
  'undergraduate',
  'masters',
  'phd',
  'bootcamp',
  'other',
];

Application.EducationLevelField = function EducationLevelField({
  defaultValue,
  error,
  name,
}: FieldProps<EducationLevel>) {
  const { readOnly } = useContext(ApplicationContext);

  return (
    <Field error={error} label="Education Level" labelFor={name} required>
      <Radio.Group>
        {EDUCATION_LEVELS_IN_ORDER.map((value: EducationLevel) => {
          return (
            <Radio
              key={value}
              defaultChecked={defaultValue === value}
              id={name + value}
              label={FORMATTED_EDUCATION_LEVEL[value]}
              name={name}
              readOnly={readOnly}
              required
              value={value}
            />
          );
        })}
      </Radio.Group>
    </Field>
  );
};

Application.EmailField = function EmailField({
  defaultValue,
  error,
  name,
}: FieldProps<string>) {
  const { readOnly } = useContext(ApplicationContext);

  return (
    <Field
      description="Use an email address you’ll keep access to. A personal email is fine."
      error={error}
      label="Email"
      labelFor={name}
      required
    >
      <Input
        defaultValue={defaultValue}
        id={name}
        name={name}
        readOnly={readOnly}
        required
        type="email"
      />
    </Field>
  );
};

Application.GenderField = function GenderField({
  defaultValue,
  error,
  name,
}: FieldProps<Gender>) {
  const { readOnly } = useContext(ApplicationContext);

  return (
    <Field error={error} label="Gender" labelFor={name} required>
      <Radio.Group>
        {APPLICATION_GENDERS.map((value: Gender) => {
          return (
            <Radio
              key={value}
              defaultChecked={defaultValue === value}
              id={name + value}
              label={FORMATTED_GENDER[value]}
              name={name}
              readOnly={readOnly}
              required
              value={value}
            />
          );
        })}
      </Radio.Group>
    </Field>
  );
};

Application.GoalsField = function GoalsField({
  defaultValue,
  error,
  name,
}: FieldProps<string>) {
  const { readOnly } = useContext(ApplicationContext);

  return (
    <Field
      error={error}
      label="What would you like to learn or find through TurkStack?"
      labelFor={name}
      required
    >
      <Textarea
        defaultValue={defaultValue}
        id={name}
        name={name}
        readOnly={readOnly}
        required
      />
    </Field>
  );
};

const MONTHS_IN_ORDER = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const YEARS_IN_ORDER = run(() => {
  const years: number[] = [];

  const CURRENT_YEAR = new Date().getFullYear();

  for (let year = CURRENT_YEAR - 1; year <= CURRENT_YEAR + 5; year++) {
    years.push(year);
  }

  return years;
});

type GraduationDateFieldProps = {
  month: FieldProps<number>;
  year: FieldProps<number>;
};

Application.GraduationDateField = function GraduationDateField({
  month,
  year,
}: GraduationDateFieldProps) {
  const { readOnly } = useContext(ApplicationContext);

  return (
    <div className="grid gap-[inherit] sm:grid-cols-2 sm:gap-2">
      <Field
        error={month.error}
        label="Expected Graduation Month"
        labelFor={month.name}
        required
      >
        <Select
          defaultValue={month.defaultValue}
          id={month.name}
          name={month.name}
          readOnly={readOnly}
          required
        >
          {MONTHS_IN_ORDER.map((value, index) => {
            return (
              <option key={value} value={index + 1}>
                {value}
              </option>
            );
          })}
        </Select>
      </Field>

      <Field
        error={year.error}
        label="Expected Graduation Year"
        labelFor={year.name}
        required
      >
        <Select
          defaultValue={year.defaultValue}
          id={year.name}
          name={year.name}
          readOnly={readOnly}
          required
        >
          {YEARS_IN_ORDER.map((value) => {
            return (
              <option key={value} value={value}>
                {value}
              </option>
            );
          })}
        </Select>
      </Field>
    </div>
  );
};

Application.LinkedInField = function LinkedInField({
  defaultValue,
  error,
  name,
}: FieldProps<string>) {
  const { readOnly } = useContext(ApplicationContext);

  return (
    <Field
      description="Paste the link to your own LinkedIn profile."
      error={error}
      label="LinkedIn Profile/URL"
      labelFor={name}
      required
    >
      <Input
        defaultValue={defaultValue}
        id={name}
        name={name}
        placeholder="https://www.linkedin.com/in/your-name"
        readOnly={readOnly}
        required
      />
    </Field>
  );
};

Application.MajorField = function MajorField({
  defaultValue,
  error,
  name,
}: FieldProps<Major>) {
  const { readOnly, setIsOtherMajor } = useContext(ApplicationContext);

  function onSelect(e: React.MouseEvent<HTMLButtonElement>) {
    setIsOtherMajor(e.currentTarget.value === Major.OTHER);
  }

  return (
    <Field
      description="Choose the closest match or select Other to enter your field."
      error={error}
      label="Major"
      labelFor={name}
      required
    >
      <MajorCombobox
        defaultDisplayValue={defaultValue && toTitleCase(defaultValue)}
        defaultValue={defaultValue}
        name={name}
        onSelect={onSelect}
        readOnly={readOnly}
      />
    </Field>
  );
};

Application.OtherMajorField = function OtherMajorField({
  defaultValue,
  error,
  name,
}: FieldProps<string>) {
  const { isOtherMajor, readOnly } = useContext(ApplicationContext);

  if (!isOtherMajor && !defaultValue) {
    return null;
  }

  return (
    <Field error={error} label="Other Major" labelFor={name} required>
      <Input
        defaultValue={defaultValue}
        id={name}
        name={name}
        readOnly={readOnly}
        required
      />
    </Field>
  );
};

Application.OtherSchoolField = function OtherSchoolField({
  defaultValue,
  error,
  name,
}: FieldProps<string>) {
  const { isOtherSchool, readOnly } = useContext(ApplicationContext);

  if (!isOtherSchool && !defaultValue) {
    return null;
  }

  return (
    <Field
      description="Please use the full name of your school."
      error={error}
      label="Other School"
      labelFor={name}
      required
    >
      <Input
        defaultValue={defaultValue}
        id={name}
        name={name}
        readOnly={readOnly}
        required
      />
    </Field>
  );
};

Application.SchoolField = function SchoolField({
  defaultValue = '',
  error,
  name,
}: FieldProps<string>) {
  const { readOnly, setIsOtherSchool } = useContext(ApplicationContext);

  function onSelect(e: React.MouseEvent<HTMLButtonElement>) {
    setIsOtherSchool(e.currentTarget.value === 'other');
  }

  return (
    <Field
      description='If you do not see your school listed, please choose the "Other" option.'
      error={error}
      label="School"
      labelFor={name}
      required
    >
      <SchoolCombobox
        defaultValue={{ id: '', name: defaultValue }}
        name={name}
        onSelect={onSelect}
        readOnly={readOnly}
      />
    </Field>
  );
};
