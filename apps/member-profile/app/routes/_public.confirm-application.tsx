import { Form, type ActionFunctionArgs, useActionData } from 'react-router';
import { confirmApplicationEmail } from '@oyster/core/applications';
import { Button, Public, Text } from '@oyster/ui';

export async function action({ request }: ActionFunctionArgs) {
  const params = new URL(request.url).searchParams;
  const id = params.get('id');
  const token = params.get('token');
  return {
    confirmed:
      !!id &&
      !!token &&
      /^[a-f0-9]{64}$/.test(token) &&
      (await confirmApplicationEmail(id, token)),
  };
}

export default function ConfirmApplication() {
  const result = useActionData<typeof action>();
  return (
    <Public.Content layout="lg">
      <Text color="primary" variant="2xl" weight="600">
        Confirm your application email
      </Text>
      {result ? (
        <Text>
          {result.confirmed
            ? 'Email confirmed. Your application still needs review.'
            : 'This link has expired, was already used or is invalid. Contact the TurkStack team if you need another link.'}
        </Text>
      ) : (
        <Form method="post" className="form">
          <Text>
            Only confirm if you applied to TurkStack with this address.
          </Text>
          <Button.Submit>Confirm my email</Button.Submit>
        </Form>
      )}
    </Public.Content>
  );
}
