const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
});

const DEFAULT_TIMER_SETTING = {
  mode: 'per_question',
  secondsPerQuestion: 30,
  fixedMinutes: 5,
};

let schemaReadyPromise = null;

async function ensureSchema() {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await pool.query(`
        ALTER TABLE questions
        ADD COLUMN IF NOT EXISTS difficulty TEXT NOT NULL DEFAULT 'medium';
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY,
          value JSONB NOT NULL,
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);

      await pool.query(
        `INSERT INTO settings (key, value)
         VALUES ('quiz_timer', $1)
         ON CONFLICT (key) DO NOTHING`,
        [JSON.stringify(DEFAULT_TIMER_SETTING)]
      );
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}

module.exports = {
  query: (text, params) => pool.query(text, params),
  pool,
  ensureSchema,
  DEFAULT_TIMER_SETTING,
};
