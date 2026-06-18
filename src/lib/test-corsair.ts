import { corsair } from './corsair';

async function test() {
  const tenant = corsair.withTenant('test-user-1');
  const messages = await tenant.gmail.api.messages.list({});
  console.log('Messages:', JSON.stringify(messages, null, 2));
}

test();