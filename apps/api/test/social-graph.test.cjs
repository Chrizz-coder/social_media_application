// Run after pnpm --filter @social/api build. No external credentials or database required.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { pubsub, EVENTS } = require('../dist/pubsub');
const { NotificationSubscriptions } = require('../dist/schema/resolvers/notification');
const graph = require('../dist/neo4j');
const { createFollowRelation, deleteFollowRelation } = require('../dist/services/neo4jFollowService');

test('notification subscription filters other recipients', { timeout: 3000 }, async () => {
  const stream = await NotificationSubscriptions.notificationReceived.subscribe(
    null, {}, { viewer: { _id: 'bob' } }
  );
  try {
    const next = stream.next();
    await new Promise(resolve => setImmediate(resolve));
    for (const recipient of ['alice', 'bob']) {
      await pubsub.publish(EVENTS.NOTIFICATION_RECEIVED, { notificationReceived: { recipient } });
    }
    assert.equal((await next).value.notificationReceived.recipient, 'bob');
  } finally {
    await stream.return();
  }
});

test('a driver setup failure does not reject follow or unfollow', async t => {
  t.mock.method(graph, 'getDriver', () => { throw new Error('missing config'); });
  const warning = t.mock.method(console, 'warn', () => {});
  await createFollowRelation('1', '2', 'alice', 'bob');
  await deleteFollowRelation('1', '2');
  assert.equal(warning.mock.callCount(), 2);
});

test('failed graph writes release their session even when close rejects', async t => {
  const close = t.mock.fn(async () => { throw new Error('close'); });
  const executeWrite = t.mock.fn(async () => { throw new Error('offline'); });
  t.mock.method(graph, 'getDriver', () => ({ session: () => ({ executeWrite, close }) }));
  t.mock.method(console, 'warn', () => {});
  await createFollowRelation('1', '2', 'alice', 'bob');
  assert.equal(executeWrite.mock.callCount(), 1);
  assert.equal(close.mock.callCount(), 1);
});
