# ProductVault — CodeVector Take-Home Task

A backend that lets someone browse ~200,000 products (newest first), filter by category, and paginate through them — correctly and fast.

 
**GitHub:** [https://github.com/Anushri2717/codevector-products]

---

## Stack

| Layer     | Choice     |
|-----------|------------|
| Runtime   | Node.js    |
| Framework | Express    |
| Database  | PostgreSQL (Neon) |
| Hosting   | Render     |

---

## Running locally

```bash
# 1. Clone the repo
cd codevector-products/backend
npm install
cp .env.example .env
# paste your DATABASE_URL inside .env

# 4. Seed the database (run once)
node seed.js
node index.js

# 6. Open browser
http://localhost:3000
```

---

## API

**GET /api/products**

| Param    | Description                        |
|----------|------------------------------------|
| category | Filter by category (optional)      |
| cursor   | Pagination cursor (optional)       |
| limit    | Page size, max 100 (default 20)    |

Response:
```json
{
  "products": [...],
  "nextCursor": "base64string",
  "hasNextPage": true
}
```

**GET /api/categories** — returns list of all categories  
**GET /health** — health check

---

## What I chose and why

**Keyset (cursor) pagination over offset pagination.**

Offset pagination breaks when data changes:
- User is on page 3 (`OFFSET 40`)
- 50 new products get inserted
- Every row shifts down — user sees duplicates or misses products

Keyset pagination fixes this by anchoring to the last seen row:
```sql
WHERE (created_at, id) < ($cursor_created_at, $cursor_id)
ORDER BY created_at DESC, id DESC
LIMIT 20
```
No matter how many rows are inserted, "everything after this exact row" is always stable.

**Why `(created_at, id)` composite?**  
`created_at` alone can have ties (bulk inserts often land at the same timestamp). `id` is a serial that always breaks the tie uniquely.

**Two indexes for fast queries:**
```sql
CREATE INDEX idx_products_created_id  ON products (created_at DESC, id DESC);
CREATE INDEX idx_products_cat_created ON products (category, created_at DESC, id DESC);
```
First covers unfiltered pagination. Second covers category-filtered pagination. Both make every query O(log n) regardless of dataset size.

**Bulk seed insert:**  
200,000 rows inserted in batches of 5,000 using multi-row `INSERT ... VALUES (...)`. One DB round trip per 5,000 rows instead of 200,000 individual inserts. Takes ~15 seconds on Neon free tier.

---

## What I'd improve with more time

1. **Per-category count** — currently the UI shows "200,000 products" always. A real count per category needs either a `COUNT(*)` query or a separate counts table maintained by triggers.
2. **Search** — a `tsvector` full-text search index on `name` would let users search by product name.
3. **Rate limiting** — no protection against API abuse currently.
4. **Jump to page N** — keyset pagination is forward-only by nature. For random page access you'd need a hybrid approach.
5. **updated_at trigger** — currently `updated_at` is set manually. A Postgres trigger would auto-update it on every row change.

---

## How I used AI

I used Claude throughout this task.

**What it helped with:**
- Drafting the initial Express boilerplate and route structure
- Writing the multi-row batch insert string construction in `seed.js`
- Generating the CSS skeleton for the dark-themed UI — I gave it the color palette and it drafted the card styles
- Confirming that `(created_at, id) < ($1, $2)` works as a row-value comparison in Postgres (I verified in the docs too)

**What it got wrong — that I caught:**
- It initially suggested encoding the cursor inside the SQL query on the backend side — that made no sense. The correct place to base64-encode is in JS before sending to the client.
- It suggested adding a `UNIQUE` constraint on `created_at` to avoid ties. That would break the bulk insert entirely since many rows share the same timestamp. The correct fix is the composite `(created_at, id)` keyset.
- It initially wrote the seed script using individual inserts in a loop — I corrected this to batch inserts of 5,000 rows at a time.

