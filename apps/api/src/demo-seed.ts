/**
 * Optional, non-destructive demo dataset script for local development.
 *
 * - Never calls deleteMany / never wipes existing records.
 * - Refuses to run when NODE_ENV === 'production' unless --allow-prod-demo is passed explicitly.
 * - Idempotently upserts sample demo accounts and posts so new local environments
 *   can showcase feed, discovery, comments, and Neo4j graph edges immediately.
 */

import { connectDB, closeDB } from './db';
import { User } from './models/User';
import { Post } from './models/Post';
import { Follow } from './models/Follow';
import { upsertUserNode } from './services/neo4jUserService';
import { createFollowRelation } from './services/neo4jFollowService';
import { parseHashtags, upsertHashtags } from './schema/resolvers/hashtag';
import { closeDriver } from './neo4j';

async function run() {
  const allowProd = process.argv.includes('--allow-prod-demo');
  if (process.env.NODE_ENV === 'production' && !allowProd) {
    throw new Error('Refusing to run demo-seed in production without --allow-prod-demo.');
  }

  await connectDB();

  const demoUsers = [
    {
      email: 'maya.demo@example.com',
      username: 'maya_builds',
      displayName: 'Maya Lin',
      bio: 'Full-stack engineer exploring distributed systems and minimalist UI.',
      isVerified: true,
    },
    {
      email: 'arjun.demo@example.com',
      username: 'arjun_dev',
      displayName: 'Arjun Patel',
      bio: 'Backend & graph databases. Always testing edge cases.',
      isVerified: false,
    },
    {
      email: 'elena.demo@example.com',
      username: 'elena_design',
      displayName: 'Elena Rostova',
      bio: 'Product designer focusing on accessible typography and calm interfaces.',
      isVerified: true,
    },
  ];

  const userDocs: Array<{ _id: any; username: string }> = [];
  for (const u of demoUsers) {
    const doc = await User.findOneAndUpdate(
      { username: u.username },
      { $setOnInsert: u },
      { new: true, upsert: true }
    );
    userDocs.push(doc);
    await upsertUserNode(String(doc._id), doc.username);
  }

  const samplePosts = [
    {
      author: userDocs[0]._id,
      content: 'Shipped our GraphQL + Neo4j social graph sync with graceful MongoDB fallbacks. #engineering #graphql #neo4j',
    },
    {
      author: userDocs[1]._id,
      content: 'Tip for portfolio projects: handle cold starts and empty states cleanly so first-time visitors never hit dead ends. #webdev #career',
    },
    {
      author: userDocs[2]._id,
      content: 'Refining light and dark contrast tokens across the feed—subtle borders and clean spacing beat noisy gradients every time. #design #uiux',
    },
  ];

  for (const p of samplePosts) {
    const existing = await Post.exists({ author: p.author, content: p.content });
    if (!existing) {
      const hashtags = parseHashtags(p.content);
      await Post.create({ author: p.author, content: p.content, hashtags });
      if (hashtags.length > 0) {
        await upsertHashtags(hashtags, 'postCount');
      }
    }
  }

  // Idempotent follow edges between demo accounts
  const edges: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 0],
  ];
  for (const [fromIdx, toIdx] of edges) {
    const a = userDocs[fromIdx];
    const b = userDocs[toIdx];
    const exists = await Follow.exists({ follower: a._id, following: b._id });
    if (!exists) {
      await Follow.create({ follower: a._id, following: b._id });
      await User.findByIdAndUpdate(b._id, { $inc: { followerCount: 1 } });
      await User.findByIdAndUpdate(a._id, { $inc: { followingCount: 1 } });
    }
    await createFollowRelation(String(a._id), String(b._id), a.username, b.username);
  }

  console.log('Demo seed complete (non-destructive upsert).');
}

run()
  .catch((err) => {
    console.error('Demo seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.allSettled([closeDriver(), closeDB()]);
  });
