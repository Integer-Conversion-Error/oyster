import React, { useState } from 'react';

import { ErrorMessage, Field, Input, Radio, Select } from '@oyster/ui';

import { type ApplyInput } from './applications.types';
import {
  type Background,
  backgrounds,
  careerStages,
  communities,
  connections,
  countries,
  searchKey,
} from './turkic-background';

type Errors = Partial<Record<keyof ApplyInput, string>>;

export function CareerField({
  errors,
  children,
}: React.PropsWithChildren<{ errors: Errors }>) {
  const [student, setStudent] = useState(false);

  return (
    <>
      <Field
        label="Where are you in your career?"
        labelFor="careerStage"
        required
        error={errors.careerStage}
      >
        <Select
          id="careerStage"
          name="careerStage"
          required
          onChange={(e) => setStudent(e.currentTarget.value === 'student')}
        >
          {Object.entries(careerStages).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      {student && children}
    </>
  );
}

export function CommunityFields({ errors }: { errors: Errors }) {
  const [roots, setRoots] = useState(false);

  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-2 text-lg font-semibold text-primary">
        Turkic Background
      </legend>
      <p className="text-sm text-gray-600">
        How do you connect with the Turkic community? Allies are welcome,
        whether you want to learn, mentor or support other members.
      </p>
      <Radio.Group>
        {Object.entries(connections).map(([key, label]) => (
          <Radio
            id={'connection-' + key}
            name="communityConnection"
            key={key}
            value={key}
            required
            label={label}
            onChange={() => setRoots(key === 'roots')}
          />
        ))}
      </Radio.Group>
      <ErrorMessage>{errors.communityConnection}</ErrorMessage>
      {roots && <BackgroundPicker errors={errors} />}
    </fieldset>
  );
}

function BackgroundPicker({ errors }: { errors: Errors }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Background[]>([]);
  const filter = searchKey(query.trim());

  function toggle(key: Background) {
    setSelected((values) =>
      values.includes(key) ? values.filter((v) => v !== key) : [...values, key]
    );
  }

  function choice(key: Background) {
    return (
      <label
        key={key}
        className="flex cursor-pointer items-start gap-2 py-1 text-sm"
      >
        <input
          className="mt-1 shrink-0 accent-primary focus-visible:ring-2"
          type="checkbox"
          checked={selected.includes(key)}
          onChange={() => toggle(key)}
        />
        {backgrounds[key]}
      </label>
    );
  }

  function matches(group: Record<string, string>) {
    return (Object.keys(group) as Background[]).filter((key) =>
      searchKey(backgrounds[key]).includes(filter)
    );
  }

  const places = matches(countries);
  const groups = matches(communities);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-gray-200 p-4">
      <label className="font-medium" htmlFor="background-search">
        Countries and communities (optional)
      </label>
      <p className="text-sm text-gray-600" id="background-help">
        Choose as many as you like, including family roots outside your current
        country. These details stay on your application and won’t appear on your
        public profile.
      </p>
      <input
        type="search"
        id="background-search"
        aria-describedby="background-help"
        placeholder="Search, e.g. Kazakh, Tatar or Ahıska"
        className="w-full rounded-lg border border-gray-300 p-2 text-sm focus:border-primary"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.preventDefault();
        }}
      />
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Selected backgrounds">
          {selected.map((key) => (
            <React.Fragment key={key}>
              <input type="hidden" name="turkicBackgrounds" value={key} />
              <button
                type="button"
                className="rounded-lg bg-primary px-2 py-1 text-sm text-white"
                aria-label={'Remove ' + backgrounds[key]}
                onClick={() => toggle(key)}
              >
                {backgrounds[key]} ×
              </button>
            </React.Fragment>
          ))}
        </div>
      )}
      <div key={filter} style={{ maxHeight: '16rem', overflowY: 'auto' }}>
        {(
          [
            ['Countries', places],
            ['Communities', groups],
          ] as const
        ).map(([heading, keys]) => {
          return (
            keys.length > 0 && (
              <fieldset
                key={heading}
                className="mb-2 grid gap-x-3 sm:grid-cols-2"
              >
                <legend className="mb-1 text-sm font-semibold">
                  {heading}
                </legend>
                {keys.map(choice)}
              </fieldset>
            )
          );
        })}
        {!places.length && !groups.length && (
          <p className="text-sm text-gray-600">
            No matches. Choose Other to use your own words.
          </p>
        )}
      </div>
      {choice('other')}
      {selected.includes('other') && (
        <Field
          label="How would you describe your background?"
          labelFor="otherTurkicBackground"
          required
          error={errors.otherTurkicBackground}
        >
          <Input
            id="otherTurkicBackground"
            name="otherTurkicBackground"
            required
          />
        </Field>
      )}
      <ErrorMessage>{errors.turkicBackgrounds}</ErrorMessage>
    </div>
  );
}
