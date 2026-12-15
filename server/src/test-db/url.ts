/** TEST_DATABASE_URL, refused unless the database name ends in `_test`, so tests never touch real data. */
export function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is not set. See README "Database tests".');
  const name = new URL(url).pathname.replace(/^\//, '');
  if (!name.endsWith('_test')) {
    throw new Error(`Refusing to run database tests against "${name}": the name must end in _test.`);
  }
  return url;
}
