import { Pool, neon } from '@neondatabase/serverless';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from backend/.env or project root if present
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('[Database] Missing DATABASE_URL environment variable.');
}

const sqlClient = DATABASE_URL ? neon(DATABASE_URL) : null;
const pool = DATABASE_URL ? new Pool({ connectionString: DATABASE_URL }) : null;

export const dbPath = 'neon-postgresql';

/**
 * Convert SQLite-style `?` placeholders to PostgreSQL `$1, $2, ...` outside single quotes.
 */
function toPgParams(sql) {
  let idx = 0;
  let inSingleQuote = false;
  let out = '';
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && sql[i - 1] !== '\\') {
      inSingleQuote = !inSingleQuote;
      out += ch;
    } else if (ch === '?' && !inSingleQuote) {
      idx++;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function assertConfigured() {
  if (!sqlClient || !pool) {
    throw new Error('Database is not configured. Set DATABASE_URL environment variable.');
  }
}

let schemaPromise = null;

export async function ensureSchema() {
  assertConfigured();
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const statements = [
        `CREATE TABLE IF NOT EXISTS stores (
          id SERIAL PRIMARY KEY,
          shop_domain VARCHAR(255) NOT NULL UNIQUE,
          access_token TEXT NOT NULL,
          name VARCHAR(255),
          currency VARCHAR(10) DEFAULT 'INR',
          timezone VARCHAR(100) DEFAULT 'Asia/Kolkata',
          is_active INTEGER DEFAULT 1,
          last_synced_at TIMESTAMPTZ,
          auto_sync_interval INTEGER DEFAULT 15,
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS customers (
          id SERIAL PRIMARY KEY,
          shopify_customer_id VARCHAR(255) UNIQUE,
          first_name VARCHAR(255),
          last_name VARCHAR(255),
          full_name VARCHAR(255),
          email VARCHAR(255),
          phone VARCHAR(100),
          address_line1 TEXT,
          address_line2 TEXT,
          city VARCHAR(255),
          province VARCHAR(255),
          zip VARCHAR(50),
          country VARCHAR(100) DEFAULT 'India',
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS products (
          id SERIAL PRIMARY KEY,
          shopify_product_id VARCHAR(255) UNIQUE,
          title TEXT NOT NULL,
          sku VARCHAR(255),
          cost_price DOUBLE PRECISION DEFAULT 0.0,
          selling_price DOUBLE PRECISION DEFAULT 0.0,
          category VARCHAR(255),
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS orders (
          id SERIAL PRIMARY KEY,
          shopify_order_id VARCHAR(255) UNIQUE,
          order_number VARCHAR(255) NOT NULL,
          order_name VARCHAR(255),
          order_date VARCHAR(50) NOT NULL,
          customer_id INTEGER REFERENCES customers(id),
          customer_name VARCHAR(255),
          customer_email VARCHAR(255),
          customer_phone VARCHAR(100),
          shipping_address TEXT,
          city VARCHAR(255),
          province VARCHAR(255),
          zip VARCHAR(50),
          total_price DOUBLE PRECISION NOT NULL DEFAULT 0.0,
          subtotal_price DOUBLE PRECISION DEFAULT 0.0,
          total_discounts DOUBLE PRECISION DEFAULT 0.0,
          total_tax DOUBLE PRECISION DEFAULT 0.0,
          currency VARCHAR(10) DEFAULT 'INR',
          financial_status VARCHAR(50) DEFAULT 'PAID',
          fulfillment_status VARCHAR(50) DEFAULT 'Delivered',
          payment_gateway_names TEXT,
          tracking_number VARCHAR(255),
          tracking_company VARCHAR(255),
          cancel_reason TEXT,
          cancelled_at TIMESTAMPTZ,
          notes TEXT,
          source VARCHAR(50) DEFAULT 'manual',
          is_manual INTEGER DEFAULT 0,
          manual_override INTEGER DEFAULT 0,
          raw_data TEXT,
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS order_items (
          id SERIAL PRIMARY KEY,
          order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
          shopify_line_item_id VARCHAR(255),
          product_id INTEGER REFERENCES products(id),
          product_name TEXT NOT NULL,
          variant_title VARCHAR(255),
          sku VARCHAR(255),
          quantity INTEGER NOT NULL DEFAULT 1,
          price DOUBLE PRECISION NOT NULL DEFAULT 0.0,
          total_discount DOUBLE PRECISION DEFAULT 0.0,
          cost_price DOUBLE PRECISION DEFAULT 0.0,
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS refunds (
          id SERIAL PRIMARY KEY,
          order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
          shopify_refund_id VARCHAR(255) UNIQUE,
          amount DOUBLE PRECISION NOT NULL DEFAULT 0.0,
          note TEXT,
          processed_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS expenses (
          id SERIAL PRIMARY KEY,
          category VARCHAR(100) NOT NULL,
          description TEXT,
          amount DOUBLE PRECISION NOT NULL,
          expense_date VARCHAR(50) NOT NULL,
          source VARCHAR(50) DEFAULT 'manual',
          notes TEXT,
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS sync_logs (
          id SERIAL PRIMARY KEY,
          store_id INTEGER REFERENCES stores(id),
          status VARCHAR(50) NOT NULL,
          orders_fetched INTEGER DEFAULT 0,
          orders_created INTEGER DEFAULT 0,
          orders_updated INTEGER DEFAULT 0,
          error_message TEXT,
          duration_ms INTEGER,
          sync_type VARCHAR(50) DEFAULT 'manual',
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS import_history (
          id SERIAL PRIMARY KEY,
          filename VARCHAR(255) NOT NULL,
          file_type VARCHAR(50) NOT NULL,
          total_rows INTEGER DEFAULT 0,
          imported_rows INTEGER DEFAULT 0,
          skipped_rows INTEGER DEFAULT 0,
          error_count INTEGER DEFAULT 0,
          details TEXT,
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS application_settings (
          key VARCHAR(255) PRIMARY KEY,
          value TEXT,
          updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE TABLE IF NOT EXISTS generated_reports (
          id SERIAL PRIMARY KEY,
          report_type VARCHAR(50) NOT NULL,
          start_date VARCHAR(50) NOT NULL,
          end_date VARCHAR(50) NOT NULL,
          total_orders INTEGER NOT NULL,
          total_sales DOUBLE PRECISION NOT NULL,
          total_expenses DOUBLE PRECISION NOT NULL,
          net_balance DOUBLE PRECISION NOT NULL,
          message_content TEXT NOT NULL,
          customization_settings TEXT,
          generated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )`,
        `CREATE INDEX IF NOT EXISTS idx_orders_date ON orders(order_date)`,
        `CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(financial_status, fulfillment_status)`,
        `CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date)`,
        `CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id)`
      ];
      for (const stmt of statements) {
        await sqlClient.query(stmt);
      }
      console.log('[Database] Connected to Neon PostgreSQL and verified schema.');
    })().catch(err => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

function makeQueryInterface(executor) {
  return {
    async all(sql, ...params) {
      await ensureSchema();
      const pgSql = toPgParams(sql);
      const res = await executor.query(pgSql, params);
      return Array.isArray(res) ? res : res.rows;
    },
    async get(sql, ...params) {
      await ensureSchema();
      const pgSql = toPgParams(sql);
      const res = await executor.query(pgSql, params);
      const rows = Array.isArray(res) ? res : res.rows;
      return rows[0] || null;
    },
    async run(sql, ...params) {
      await ensureSchema();
      const pgSql = toPgParams(sql);
      const res = await executor.query(pgSql, params);
      const rows = Array.isArray(res) ? res : res.rows;
      const rowCount = Array.isArray(res) ? res.length : (res.rowCount ?? 0);
      return {
        lastInsertRowid: rows?.[0]?.id ?? null,
        rowCount
      };
    }
  };
}

const httpInterface = makeQueryInterface({
  query: (text, params) => {
    assertConfigured();
    return sqlClient.query(text, params);
  }
});

const db = {
  ...httpInterface,
  async exec(sql) {
    await ensureSchema();
    assertConfigured();
    return sqlClient.query(sql);
  },
  async transaction(fn) {
    await ensureSchema();
    assertConfigured();
    const client = await pool.connect();
    const tx = makeQueryInterface(client);
    try {
      await client.query('BEGIN');
      const result = await fn(tx);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
};

export default db;
