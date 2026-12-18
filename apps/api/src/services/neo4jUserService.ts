import { getDriver } from '../neo4j';

export async function upsertUserNode(id: string, username: string): Promise<void> {
  try {
    const session = getDriver().session();
    try {
      await session.executeWrite(
        (tx) =>
          tx.run(
            `
            MERGE (u:User {id: $id})
            SET u.username  = $username,
                u.updatedAt = timestamp()
            `,
            { id, username }
          ),
        { timeout: 5000 }
      );
    } finally {
      await session.close();
    }
  } catch (error) {
    const reason = error instanceof Error ? error.name : 'UnknownError';
    console.warn('[neo4j] user upsert failed (%s). Check graph configuration and connectivity.', reason);
  }
}

export async function deleteUserNode(id: string): Promise<void> {
  try {
    const session = getDriver().session();
    try {
      await session.executeWrite(
        (tx) =>
          tx.run(
            `
            MATCH (u:User {id: $id})
            DETACH DELETE u
            `,
            { id }
          ),
        { timeout: 5000 }
      );
    } finally {
      await session.close();
    }
  } catch (error) {
    const reason = error instanceof Error ? error.name : 'UnknownError';
    console.warn('[neo4j] user delete failed (%s). Check graph configuration and connectivity.', reason);
  }
}
