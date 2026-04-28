const { createService, startService } = require('../../shared/service');
const { ok, asyncHandler, createError } = require('../../shared/http');
const { requireAuth, requireRole } = require('../../shared/auth');
const { query } = require('../../shared/db');
const { toCents } = require('../../shared/money');

const app = createService('admin');

app.use(requireAuth, requireRole('admin'));

app.get('/summary', asyncHandler(async (req, res) => {
  const [products, orders, revenue, lowStock] = await Promise.all([
    query('SELECT COUNT(*)::int AS count FROM products WHERE is_active = TRUE'),
    query('SELECT COUNT(*)::int AS count FROM orders'),
    query('SELECT COALESCE(SUM(total_cents), 0)::int AS total_cents FROM orders'),
    query('SELECT COUNT(*)::int AS count FROM products WHERE is_active = TRUE AND stock <= 5')
  ]);

  ok(res, {
    summary: {
      active_products: products.rows[0].count,
      orders: orders.rows[0].count,
      revenue_cents: revenue.rows[0].total_cents,
      low_stock_products: lowStock.rows[0].count
    }
  });
}));

app.get('/products', asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT id, sku, name, description, category, price_cents, image_url, stock, is_active, created_at, updated_at
     FROM products
     ORDER BY updated_at DESC, created_at DESC`
  );
  ok(res, { products: result.rows });
}));

app.post('/products', asyncHandler(async (req, res) => {
  const { sku, name, description, category, imageUrl } = req.body;
  const priceCents = req.body.price_cents ?? toCents(req.body.price);
  const stock = Number(req.body.stock ?? 0);

  if (!sku || !name || !description || !category || !Number.isInteger(Number(priceCents)) || Number(priceCents) < 0 || !Number.isInteger(stock) || stock < 0) {
    throw createError(400, 'INVALID_INPUT', 'sku, name, description, category, valid price, and stock are required');
  }

  const result = await query(
    `INSERT INTO products (sku, name, description, category, price_cents, image_url, stock)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [String(sku).trim(), String(name).trim(), String(description).trim(), String(category).trim(), Number(priceCents), imageUrl || null, stock]
  );

  ok(res, { product: result.rows[0] }, 201);
}));

app.patch('/products/:id', asyncHandler(async (req, res) => {
  const allowed = ['name', 'description', 'category', 'price_cents', 'image_url', 'stock', 'is_active'];
  const updates = [];
  const params = [];

  for (const field of allowed) {
    if (req.body[field] !== undefined) {
      params.push(req.body[field]);
      updates.push(`${field} = $${params.length}`);
    }
  }

  if (req.body.price !== undefined && req.body.price_cents === undefined) {
    const cents = toCents(req.body.price);
    if (cents === null) throw createError(400, 'INVALID_PRICE', 'Invalid price');
    params.push(cents);
    updates.push(`price_cents = $${params.length}`);
  }

  if (!updates.length) {
    throw createError(400, 'NO_UPDATES', 'At least one update field is required');
  }

  params.push(req.params.id);
  const result = await query(
    `UPDATE products SET ${updates.join(', ')}, updated_at = NOW() WHERE id = $${params.length} RETURNING *`,
    params
  );

  if (result.rowCount === 0) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
  ok(res, { product: result.rows[0] });
}));

app.get('/orders', asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT o.id, o.status, o.total_cents, o.shipping_address, o.invoice_status, o.invoice_url, o.created_at,
            u.name AS customer_name, u.email AS customer_email
     FROM orders o
     JOIN users u ON u.id = o.user_id
     ORDER BY o.created_at DESC
     LIMIT 100`
  );
  ok(res, { orders: result.rows });
}));

app.get('/orders/:id', asyncHandler(async (req, res) => {
  const orderResult = await query(
    `SELECT o.*, u.name AS customer_name, u.email AS customer_email
     FROM orders o
     JOIN users u ON u.id = o.user_id
     WHERE o.id = $1`,
    [req.params.id]
  );

  if (orderResult.rowCount === 0) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');

  const itemsResult = await query(
    `SELECT product_id, product_name, quantity, unit_price_cents, line_total_cents
     FROM order_items
     WHERE order_id = $1`,
    [req.params.id]
  );

  ok(res, { order: { ...orderResult.rows[0], items: itemsResult.rows } });
}));

startService(app, 'admin');
