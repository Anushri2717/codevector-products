require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const path    = require('path');
const { Pool } = require('pg');

const app  = express();
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

app.use(cors());
app.use(express.json());

const VALID_CATEGORIES = [
  'Electronics', 'Clothing', 'Books', 'Home & Garden', 'Sports',
  'Toys', 'Beauty', 'Automotive', 'Food & Grocery', 'Jewelry'
];
const PAGE_SIZE = 20;

app.get('/api/products', async (req, res) => {
  try {
    const limit    = Math.min(parseInt(req.query.limit) || PAGE_SIZE, 100);
    const category = req.query.category || null;
    const cursorRaw = req.query.cursor || null;

    if (category && !VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({ error: 'Invalid category' });
    }

    let cursorCreatedAt = null;
    let cursorId        = null;
    if (cursorRaw) {
      try {
        const decoded = JSON.parse(Buffer.from(cursorRaw, 'base64').toString('utf8'));
        cursorCreatedAt = decoded.created_at;
        cursorId        = decoded.id;
      } catch {
        return res.status(400).json({ error: 'Invalid cursor' });
      }
    }

    const params = [];
    const conditions = [];

    if (category) {
      params.push(category);
      conditions.push(`category = $${params.length}`);
    }

    if (cursorCreatedAt && cursorId) {
      params.push(cursorCreatedAt, cursorId);
      conditions.push(
        `(created_at, id) < ($${params.length - 1}::timestamptz, $${params.length})`
      );
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    params.push(limit + 1);

    const sql = `
      SELECT id, name, category, price, created_at, updated_at
      FROM   products
      ${where}
      ORDER  BY created_at DESC, id DESC
      LIMIT  $${params.length}
    `;

    const { rows } = await pool.query(sql, params);

    const hasNextPage = rows.length > limit;
    const products    = hasNextPage ? rows.slice(0, limit) : rows;

    let nextCursor = null;
    if (hasNextPage && products.length > 0) {
      const last = products[products.length - 1];
      nextCursor = Buffer.from(
        JSON.stringify({ created_at: last.created_at, id: last.id })
      ).toString('base64');
    }

    res.json({ products, nextCursor, hasNextPage });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/categories', (_req, res) => {
  res.json({ categories: VALID_CATEGORIES });
});

app.get('/health', (_req, res) => res.json({ ok: true }));

app.use(express.static(path.join(__dirname, '../frontend')));
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));