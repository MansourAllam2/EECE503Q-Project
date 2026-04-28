const axios = require('axios');
const { createService, startService } = require('../../shared/service');
const { ok, asyncHandler, createError } = require('../../shared/http');
const { requireAuth } = require('../../shared/auth');
const { getCart, saveCart, clearCart } = require('../../shared/cart-store');
const config = require('../../shared/config');

const app = createService('cart');

function calculateCart(cart) {
  const totalCents = cart.items.reduce((sum, item) => sum + item.price_cents * item.quantity, 0);
  return { ...cart, total_cents: totalCents, item_count: cart.items.reduce((sum, item) => sum + item.quantity, 0) };
}

async function getProduct(productId) {
  try {
    const response = await axios.get(`${config.catalogServiceUrl}/products/${productId}`, { timeout: 3000 });
    return response.data.product;
  } catch {
    throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
  }
}

app.get('/', requireAuth, asyncHandler(async (req, res) => {
  const cart = await getCart(req.user.sub);
  ok(res, { cart: calculateCart(cart) });
}));

app.post('/items', requireAuth, asyncHandler(async (req, res) => {
  const productId = String(req.body.productId || '').trim();
  const quantity = Number(req.body.quantity || 1);

  if (!productId || !Number.isInteger(quantity) || quantity <= 0) {
    throw createError(400, 'INVALID_INPUT', 'productId and positive integer quantity are required');
  }

  const product = await getProduct(productId);
  if (product.stock < quantity) {
    throw createError(409, 'INSUFFICIENT_STOCK', 'Requested quantity exceeds available stock');
  }

  const cart = await getCart(req.user.sub);
  const existing = cart.items.find((item) => item.product_id === product.id);
  if (existing) {
    existing.quantity += quantity;
  } else {
    cart.items.push({
      product_id: product.id,
      sku: product.sku,
      name: product.name,
      quantity,
      price_cents: product.price_cents,
      image_url: product.image_url
    });
  }

  await saveCart(req.user.sub, cart);
  ok(res, { cart: calculateCart(cart) }, 201);
}));

app.patch('/items/:productId', requireAuth, asyncHandler(async (req, res) => {
  const quantity = Number(req.body.quantity);
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw createError(400, 'INVALID_INPUT', 'quantity must be a positive integer or zero');
  }

  const cart = await getCart(req.user.sub);
  const item = cart.items.find((current) => current.product_id === req.params.productId);
  if (!item) {
    throw createError(404, 'ITEM_NOT_FOUND', 'Cart item not found');
  }

  if (quantity === 0) {
    cart.items = cart.items.filter((current) => current.product_id !== req.params.productId);
  } else {
    item.quantity = quantity;
  }

  await saveCart(req.user.sub, cart);
  ok(res, { cart: calculateCart(cart) });
}));

app.delete('/items/:productId', requireAuth, asyncHandler(async (req, res) => {
  const cart = await getCart(req.user.sub);
  cart.items = cart.items.filter((item) => item.product_id !== req.params.productId);
  await saveCart(req.user.sub, cart);
  ok(res, { cart: calculateCart(cart) });
}));

app.delete('/', requireAuth, asyncHandler(async (req, res) => {
  await clearCart(req.user.sub);
  ok(res, { cart: calculateCart({ items: [] }) });
}));

startService(app, 'cart');
