import { Form, useActionData, useLoaderData } from 'react-router';

import { EventType } from '@oyster/types';
import {
  Button,
  Checkbox,
  DatePicker,
  ErrorMessage,
  Field,
  getErrors,
  Input,
  Modal,
  Select,
  Textarea,
} from '@oyster/ui';
import { toTitleCase } from '@oyster/utils';

import { Route } from '@/shared/constants';
import type { action, loader } from '@/shared/event-form.server';

export default function EventPage() {
  const { event } = useLoaderData<typeof loader>();

  return (
    <Modal onCloseTo={Route['/events']}>
      <Modal.Header>
        <Modal.Title>{event ? 'Edit Event' : 'Create Event'}</Modal.Title>
        <Modal.CloseButton />
      </Modal.Header>

      <EventForm />
    </Modal>
  );
}

const EVENT_TYPES = Object.values(EventType);

function EventForm() {
  const { event, timezone } = useLoaderData<typeof loader>();
  const { error, errors } = getErrors(useActionData<typeof action>());

  return (
    <Form className="form" method="post">
      <Field error={errors.name} label="Name" labelFor="name" required>
        <Input id="name" name="name" defaultValue={event?.name} required />
      </Field>

      <Field error={errors.type} label="Type" labelFor="type" required>
        {event ? (
          <>
            <input type="hidden" name="type" value={event.type} />
            <p>{event.type === 'irl' ? 'IRL' : toTitleCase(event.type)}</p>
          </>
        ) : (
          <Select id="type" name="type" required>
            {EVENT_TYPES.map((type) => {
              return (
                <option key={type} value={type}>
                  {type === 'irl' ? 'IRL' : toTitleCase(type)}
                </option>
              );
            })}
          </Select>
        )}
      </Field>

      <Field
        error={errors.description}
        label="Description"
        labelFor="description"
      >
        <Textarea
          id="description"
          minRows={2}
          name="description"
          defaultValue={event?.description ?? ''}
        />
      </Field>

      <Field
        error={errors.startTime}
        label={`Start Date/Time (${timezone})`}
        labelFor="startTime"
        required
      >
        <DatePicker
          id="startTime"
          defaultValue={event?.startTime}
          name="startTime"
          type="datetime-local"
          required
        />
      </Field>

      <Field
        error={errors.endTime}
        label="End Date/Time"
        labelFor="endTime"
        required
      >
        <DatePicker
          id="endTime"
          defaultValue={event?.endTime}
          name="endTime"
          type="datetime-local"
          required
        />
      </Field>

      <div>
        <Checkbox
          id="isPublic"
          name="isPublic"
          value="1"
          defaultChecked={event?.isPublic ?? true}
          label="List on the public TurkStack Events page"
        />
        <p className="mt-2 text-sm text-gray-500">
          Anyone can see the name, description, type and times until the event
          ends. Keep private addresses and meeting links out of the description.
        </p>
      </div>

      <ErrorMessage>{error}</ErrorMessage>

      <Button.Group>
        <Button.Submit>{event ? 'Save changes' : 'Create'}</Button.Submit>
      </Button.Group>
    </Form>
  );
}
