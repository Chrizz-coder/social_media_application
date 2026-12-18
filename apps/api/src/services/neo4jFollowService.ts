import { getDriver } from '../neo4j';

// MongoDB owns the follow record. A graph outage must not interrupt the
// counters and notification that follow a successful MongoDB write.
async function syncFollow(
  action: 'follow' | 'unfollow',
  query: string,
  params: Record<string, string>,
): Promise<void> {
  try {
    const session = getDriver().session();
    try {
      await session.executeWrite(
        async (tx) => { await tx.run(query, params); },
        { timeout: 5000 },
      );
    } finally {
      await session.close();
    }
  } catch (error) {
    const reason = error instanceof Error ? error.name : 'UnknownError';
    console.warn('[neo4j] %s sync failed (%s). Check graph configuration and connectivity.', action, reason);
  }
}

export async function createFollowRelation(
  followerId: string,
  followingId: string,
  followerName: string,
  followingName: string,
): Promise<void> {
  // Existing MongoDB users may predate Neo4j or have missed the login sync.
  await syncFollow('follow', `
    MERGE (a:User {id: $followerId})
    ON CREATE SET a.username = $followerName, a.updatedAt = timestamp()
    MERGE (b:User {id: $followingId})
    ON CREATE SET b.username = $followingName, b.updatedAt = timestamp()
    MERGE (a)-[:FOLLOWS]->(b)
  `, { followerId, followingId, followerName, followingName });
}

export async function deleteFollowRelation(
  followerId: string,
  followingId: string,
): Promise<void> {
  await syncFollow('unfollow', `
    MATCH (:User {id: $followerId})-[r:FOLLOWS]->(:User {id: $followingId})
    DELETE r
  `, { followerId, followingId });
}

/**
 * Return friend-of-friend recommendations ordered by mutual follow count.
 * Returns null if Neo4j is unconfigured or temporarily unavailable so callers
 * can fall back to MongoDB gracefully.
 */
export async function getRecommendedUserIds(
  userId: string,
  limit: number,
): Promise<string[] | null> {
  try {
    const session = getDriver().session();
    try {
      const result = await session.executeRead(
        async (tx) =>
          tx.run(
            `
            MATCH (me:User {id: $userId})-[:FOLLOWS]->(:User)-[:FOLLOWS]->(candidate:User)
            WHERE candidate.id <> $userId
              AND NOT (me)-[:FOLLOWS]->(candidate)
            RETURN candidate.id AS id, count(*) AS mutuals
            ORDER BY mutuals DESC
            LIMIT toInteger($limit)
            `,
            { userId, limit },
          ),
        { timeout: 3000 },
      );
      return result.records
        .map((record) => String(record.get('id')))
        .filter(Boolean);
    } finally {
      await session.close();
    }
  } catch (error) {
    const reason = error instanceof Error ? error.name : 'UnknownError';
    console.warn('[neo4j] recommendations failed (%s). Falling back to MongoDB.', reason);
    return null;
  }
}
