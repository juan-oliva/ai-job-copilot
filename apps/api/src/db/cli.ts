import { parseDatabaseEnv } from '../env.js';
import { migrateDatabase } from './migrate.js';
import { resetDatabase } from './reset.js';

/** Runs the named steps in order, e.g. `node dist/db/cli.js reset migrate`. */
async function run(steps: string[]) {
  const { DATABASE_URL } = parseDatabaseEnv(process.env);
  if (steps.length === 0) throw new Error('Name a step: reset or migrate.');
  for (const step of steps) {
    if (step === 'reset') {
      await resetDatabase(DATABASE_URL);
      console.log('Database reset');
    } else if (step === 'migrate') {
      console.log(`${await migrateDatabase(DATABASE_URL)} applied`);
    } else {
      throw new Error(`Unknown step: ${step}`);
    }
  }
}

try {
  await run(process.argv.slice(2));
} catch (error) {
  // Connection errors can have an empty message and only a code.
  const { message, code } = error as Error & { code?: string };
  console.error(message || code);
  process.exitCode = 1;
}
