const { createService, startService } = require('../../shared/service');
const { ok, asyncHandler, createError } = require('../../shared/http');
const { query } = require('../../shared/db');

const app = createService('catalog');

function buildOrderBy(sort) {
  switch (sort) {
    case 'price-asc':
      return 'price_cents ASC, name ASC';
    case 'price-desc':
      return 'price_cents DESC, name ASC';
    case 'stock-asc':
      return 'stock ASC, name ASC';
    case 'newest':
      return 'created_at DESC';
    case 'name':
      return 'name ASC';
    default:
      return 'created_at DESC';
  }
}

app.get('/products', asyncHandler(async (req, res) => {
  const search = String(req.query.search || '').trim();
  const category = String(req.query.category || '').trim();
  const inStock = String(req.query.inStock || '').trim() === 'true';
  const sort = String(req.query.sort || 'newest').trim();

  const conditions = ['is_active = TRUE'];
  const params = [];

  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(name ILIKE $${params.length} OR description ILIKE $${params.length} OR sku ILIKE $${params.length} OR category ILIKE $${params.length})`);
  }

  if (category) {
    params.push(category);
    conditions.push(`category = $${params.length}`);
  }

  if (inStock) {
    conditions.push('stock > 0');
  }

  const result = await query(
    `SELECT id, sku, name, description, category, price_cents, image_url, stock
     FROM products
     WHERE ${conditions.join(' AND ')}
     ORDER BY ${buildOrderBy(sort)}`,
    params
  );

  ok(res, {
    products: result.rows,
    filters: { search, category, inStock, sort },
    count: result.rowCount
  });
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
    `SELECT category, COUNT(*)::int AS products, COALESCE(SUM(stock), 0)::int AS total_stock
     FROM products
     WHERE is_active = TRUE
     GROUP BY category
     ORDER BY category ASC`
  );
  ok(res, { categories: result.rows });
}));

startService(app, 'catalog');
