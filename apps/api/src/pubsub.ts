import { PubSub } from 'graphql-subscriptions';

export const EVENTS = {
  NOTIFICATION_RECEIVED: 'NOTIFICATION_RECEIVED',
  POST_ADDED: 'POST_ADDED',
  NEW_STORY: 'NEW_STORY',
} as const;

export const pubsub = new PubSub();
