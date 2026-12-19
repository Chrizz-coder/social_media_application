// Run after pnpm --filter @social/api build. No external credentials or database required.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { pubsub, EVENTS } = require('../dist/pubsub');
const { NotificationSubscriptions } = require('../dist/schema/resolvers/notification');
const { UserResolvers } = require('../dist/schema/resolvers/user');
const { safeRedisGet, safeRedisSet, getRedisStatus } = require('../dist/redis');
const { CreatePostInputSchema, UpdateProfileInputSchema } = require('../dist/schema/validators');
const graph = require('../dist/neo4j');
const {
  createFollowRelation,
  deleteFollowRelation,
  getRecommendedUserIds,
} = require('../dist/services/neo4jFollowService');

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

test('recommendations fall back to null when Neo4j is unavailable', async t => {
  t.mock.method(graph, 'getDriver', () => { throw new Error('offline'); });
  t.mock.method(console, 'warn', () => {});
  const ids = await getRecommendedUserIds('user-1', 5);
  assert.equal(ids, null);
});

test('User.email is private and only returned to the account owner', () => {
  const target = { _id: 'user-a', email: 'alice@example.com', username: 'alice' };
  assert.equal(UserResolvers.email(target, {}, { viewer: { _id: 'user-b' } }), '');
  assert.equal(UserResolvers.email(target, {}, { viewer: null }), '');
  assert.equal(UserResolvers.email(target, {}, { viewer: { _id: 'user-a' } }), 'alice@example.com');
});

test('validators reject javascript and data URLs and accept https URLs', () => {
  assert.equal(
    CreatePostInputSchema.safeParse({ content: 'hello', imageUrl: 'javascript:alert(1)' }).success,
    false
  );
  assert.equal(
    UpdateProfileInputSchema.safeParse({ avatarUrl: 'data:text/html,<script>alert(1)</script>' }).success,
    false
  );
  assert.equal(
    CreatePostInputSchema.safeParse({ content: 'hello', imageUrl: 'https://images.unsplash.com/photo-1' }).success,
    true
  );
  assert.equal(
    UpdateProfileInputSchema.safeParse({ displayName: 'Alice', bio: 'Builder', avatarUrl: '' }).success,
    true
  );
});

test('redis helpers degrade gracefully when REDIS_URL is unconfigured', async () => {
  assert.equal(getRedisStatus(), 'unconfigured');
  assert.equal(await safeRedisGet('any-key'), null);
  await safeRedisSet('any-key', 'value', 60);
});

test('redis rejects invalid socket paths like "/" without EACCES crash', () => {
  const prev = process.env.REDIS_URL;
  process.env.REDIS_URL = '/';
  const modPath = require.resolve('../dist/redis');
  delete require.cache[modPath];
  const freshRedis = require('../dist/redis');
  assert.equal(freshRedis.getRedisStatus(), 'invalid');
  assert.equal(freshRedis.redis, null);
  if (prev === undefined) delete process.env.REDIS_URL;
  else process.env.REDIS_URL = prev;
  delete require.cache[modPath];
});

test('verifyNeo4jConnectivity returns unconfigured when env vars are missing', async () => {
  const status = await graph.verifyNeo4jConnectivity();
  assert.equal(status, 'unconfigured');
});
