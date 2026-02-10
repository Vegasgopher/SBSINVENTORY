import pg from 'pg';

const pool = new pg.Pool({
  host: process.env.PGHOST || '127.0.0.1',
  port: Number(process.env.PGPORT) || 5432,
  user: process.env.PGUSER || 'claude',
  database: process.env.PGDATABASE || 'sbs_inventory',
});

export default pool;
