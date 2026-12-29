import 'dotenv/config';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/**
 * Stops scripts that delete or overwrite data from running against a database that is not on
 * this computer, unless the person running it names that database in CONFIRM_DATABASE_HOST.
 */
export function confirmDatabase(what: string) {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set.');
  const { hostname, pathname } = new URL(process.env.DATABASE_URL);
  console.log(`Target database: ${hostname}${pathname}`);

  if (LOCAL_HOSTS.includes(hostname) || process.env.CONFIRM_DATABASE_HOST === hostname) return;

  console.error(
    `❌ Stopped. This script ${what}, and the target is not a local database.\n` +
      `   Back it up first. If you are sure, run it again with CONFIRM_DATABASE_HOST=${hostname}`
  );
  process.exit(1);
}
