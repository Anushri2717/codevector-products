require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const CATEGORIES = [
  'Electronics', 'Clothing', 'Books', 'Home & Garden', 'Sports',
  'Toys', 'Beauty', 'Automotive', 'Food & Grocery', 'Jewelry'
];
const ADJECTIVES = ['Premium', 'Classic', 'Modern', 'Vintage', 'Ultra', 'Pro', 'Smart', 'Eco', 'Lite', 'Max'];
const NOUNS = ['Widget', 'Gadget', 'Device', 'Tool', 'Kit', 'Set', 'Pack', 'Bundle', 'Unit', 'System'];

async function seed() {
  const client = await pool.connect();
  try {
    console.log('Creating table...');
    await client.query(`
      DROP TABLE IF EXISTS products;
      CREATE TABLE products (
        id          SERIAL PRIMARY KEY,
        name        TEXT NOT NULL,
        category    TEXT NOT NULL,
        price       NUMERIC(10, 2) NOT NULL,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE INDEX idx_products_created_id  ON products (created_at DESC, id DESC);
      CREATE INDEX idx_products_cat_created ON products (category, created_at DESC, id DESC);
    `);

    console.log('Seeding 200,000 products...');
    const BATCH = 5000;
    const TOTAL = 200_000;

    for (let offset = 0; offset < TOTAL; offset += BATCH) {
      const rows = [];
      for (let i = 0; i < BATCH; i++) {
        const adj  = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
        const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
        const num  = offset + i + 1;
        const name = `${adj} ${noun} #${num}`;
        const cat  = CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];
        const price = (Math.random() * 999 + 1).toFixed(2);
        const daysAgo = Math.floor(Math.random() * 730);
        const secsAgo = Math.floor(Math.random() * 86400);
        rows.push(`('${name}', '${cat}', ${price}, NOW() - INTERVAL '${daysAgo} days ${secsAgo} seconds', NOW() - INTERVAL '${daysAgo} days ${secsAgo} seconds')`);
      }

      await client.query(
        `INSERT INTO products (name, category, price, created_at, updated_at) VALUES ${rows.join(',')}`
      );

      if ((offset / BATCH) % 5 === 0) {
        console.log(`  Inserted ${offset + BATCH} / ${TOTAL}`);
      }
    }

    const { rows: [{ count }] } = await client.query('SELECT COUNT(*) FROM products');
    console.log(`Done. Total products: ${count}`);
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch(err => { console.error(err); process.exit(1); });