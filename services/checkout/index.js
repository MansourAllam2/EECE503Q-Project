const { createService, startService } = require('../../shared/service');
const { ok, asyncHandler, createError } = require('../../shared/http');
const { requireAuth } = require('../../shared/auth');
const { getCart, clearCart } = require('../../shared/cart-store');
const { query, withTransaction } = require('../../shared/db');
const { publishInvoiceEvent } = require('../../shared/queue');

const app = createService('checkout');

async function loadOrderForUser(orderId, userId) {
  const orderResult = await query(
    `SELECT id, user_id, status, total_cents, shipping_address, invoice_status, invoice_url, created_at
     FROM orders
     WHERE id = $1 AND user_id = $2`,
    [orderId, userId]
  );

  if (orderResult.rowCount === 0) {
    throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
  }

  const itemsResult = await query(
    `SELECT product_id, product_name, quantity, unit_price_cents, line_total_cents
     FROM order_items
     WHERE order_id = $1
     ORDER BY product_name ASC`,
    [orderId]
  );

  return { ...orderResult.rows[0], items: itemsResult.rows };
}

app.get('/orders', requireAuth, asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT id, status, total_cents, shipping_address, invoice_status, invoice_url, created_at
     FROM orders
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 25`,
    [req.user.sub]
  );
  ok(res, { orders: result.rows });
}));

app.get('/orders/:id', requireAuth, asyncHandler(async (req, res) => {
  const order = await loadOrderForUser(req.params.id, req.user.sub);
  ok(res, { order });
}));

app.post('/', requireAuth, asyncHandler(async (req, res) => {
  const shippingAddress = String(req.body.shippingAddress || '').trim();
  if (!shippingAddress) {
    throw createError(400, 'INVALID_INPUT', 'shippingAddress is required');
  }

  const cart = await getCart(req.user.sub);
  if (!cart.items.length) {
    throw createError(400, 'EMPTY_CART', 'Cart is empty');
  }

  const order = await withTransaction(async (client) => {
    let totalCents = 0;
    const checkedItems = [];

    for (const item of cart.items) {
      const productResult = await client.query(
        'SELECT id, name, price_cents, stock FROM products WHERE id = $1 AND is_active = TRUE FOR UPDATE',
        [item.product_id]
      );

      if (productResult.rowCount === 0) {
        throw createError(404, 'PRODUCT_NOT_FOUND', `Product ${item.product_id} no longer exists`);
      }

      const product = productResult.rows[0];
      if (product.stock < item.quantity) {
        throw createError(409, 'INSUFFICIENT_STOCK', `${product.name} has only ${product.stock} units left`);
      }

      const lineTotal = product.price_cents * item.quantity;
      totalCents += lineTotal;
      checkedItems.push({ ...item, product_name: product.name, unit_price_cents: product.price_cents, line_total_cents: lineTotal });
    }

    const orderResult = await client.query(
      `INSERT INTO orders (user_id, total_cents, shipping_address, status, invoice_status)
       VALUES ($1, $2, $3, 'confirmed', 'pending')
       RETURNING id, user_id, status, total_cents, shipping_address, invoice_status, created_at`,
      [req.user.sub, totalCents, shippingAddress]
    );

    const createdOrder = orderResult.rows[0];

    for (const item of checkedItems) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price_cents, line_total_cents)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [createdOrder.id, item.product_id, item.product_name, item.quantity, item.unit_price_cents, item.line_total_cents]
      );

      await client.query('UPDATE products SET stock = stock - $1, updated_at = NOW() WHERE id = $2', [item.quantity, item.product_id]);
    }

    return { ...createdOrder, items: checkedItems };
  });

  await clearCart(req.user.sub);

  await publishInvoiceEvent({
    type: 'invoice.requested',
    orderId: order.id,
    userId: req.user.sub,
    customerEmail: req.user.email,
    customerName: req.user.name,
    createdAt: new Date().toISOString()
  });

  ok(res, { order, message: 'Order confirmed. Invoice generation has been queued.' }, 201);
}));

startService(app, 'checkout');
