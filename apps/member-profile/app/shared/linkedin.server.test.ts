import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import { flowSchema, retryApplication } from '@/shared/linkedin.server';

test('expired flows only retain safe application routing data', () => {
  for (const type of ['student', 'professional']) {
    const flow = {
      type,
      referral: 'abc&next=outside',
      expires: 1,
      state: 'old',
    };

    assert.equal(flowSchema.safeParse(flow).success, false);
    const retry = new URL(retryApplication(flow), 'https://example.org');

    assert.equal(retry.pathname, '/apply');
    assert.deepEqual(Object.fromEntries(retry.searchParams), {
      type,
      r: flow.referral,
      linkedin: 'retry',
    });
  }

  assert.equal(retryApplication(null), '/apply?linkedin=retry');
  assert.equal(retryApplication({ type: 'other' }), '/apply?linkedin=retry');
});
