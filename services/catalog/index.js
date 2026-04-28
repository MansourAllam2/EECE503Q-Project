const { createService, startService } = require('../../shared/service');
const { ok, asyncHandler, createError } = require('../../shared/http');
const { query } = require('../../shared/db');

const app = createService('catalog');

app.get('/products', asyncHandler(async (req, res) => {
  const search = String(req.query.search || '').trim();
  const category = String(req.query.category || '').trim();

  const conditions = ['is_active = TRUE'];
  const params = [];

  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(name ILIKE $${params.length} OR description ILIKE $${params.length} OR sku ILIKE $${params.length})`);
  }

  if (category) {
    params.push(category);
    conditions.push(`category = $${params.length}`);
  }

  const result = await query(
    `SELECT id, sku, name, description, category, price_cents, image_url, stock
     FROM products
     WHERE ${conditions.join(' AND ')}
     ORDER BY created_at DESC`,
    params
  );

  ok(res, { products: result.rows });
}));

app.get('/products/:id', asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT id, sku, name, description, category, price_cents, image_url, stock
     FROM products
     WHERE id = $1 AND is_active = TRUE`,
    [req.params.id]
  );

  if (result.rowCount === 0) {
    throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
  }

  ok(res, { product: result.rows[0] });
}));

app.get('/categories', asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT DISTINCT category FROM products WHERE is_active = TRUE ORDER BY category ASC`
  );
  ok(res, { categories: result.rows.map((row) => row.category) });
}));

startService(app, 'catalog');
