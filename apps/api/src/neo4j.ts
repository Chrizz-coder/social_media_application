import neo4j, { Driver } from 'neo4j-driver';

// One lazy driver per API process. Each operation owns its session.
let _driver: Driver | null = null;

export function isNeo4jConfigured(): boolean {
  return Boolean(
    process.env.NEO4J_URI &&
    process.env.NEO4J_USERNAME &&
    process.env.NEO4J_PASSWORD
  );
}

export function getDriver(): Driver {
  if (_driver) return _driver;

  const URI      = process.env.NEO4J_URI;
  const USER     = process.env.NEO4J_USERNAME;
  const PASSWORD = process.env.NEO4J_PASSWORD;

  if (!URI || !USER || !PASSWORD) {
    throw new Error(
      '[neo4j] Missing NEO4J_URI, NEO4J_USERNAME, or NEO4J_PASSWORD. ' +
      'Neo4j features will be unavailable.',
    );
  }

  _driver = neo4j.driver(URI, neo4j.auth.basic(USER, PASSWORD), {
    connectionTimeout: 4000,
    connectionAcquisitionTimeout: 5000,
    maxTransactionRetryTime: 0,
  });

  return _driver;
}

export async function verifyNeo4jConnectivity(): Promise<'connected' | 'unreachable' | 'unconfigured'> {
  if (!isNeo4jConfigured()) return 'unconfigured';
  try {
    const driver = getDriver();
    await Promise.race([
      driver.verifyConnectivity(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Neo4j health check timeout')), 2500)
      ),
    ]);
    return 'connected';
  } catch {
    return 'unreachable';
  }
}

export async function closeDriver(): Promise<void> {
  if (!_driver) return;
  const driver = _driver;
  _driver = null;
  try {
    await driver.close();
  } catch {
    // Ignore close errors during shutdown
  }
}
