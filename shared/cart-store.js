const redis = require('./redis');

function cartKey(userId) {
  return `cart:${userId}`;
}

async function getCart(userId) {
  const raw = await redis.get(cartKey(userId));
  if (!raw) return { items: [] };
  try {
    const cart = JSON.parse(raw);
    return { items: Array.isArray(cart.items) ? cart.items : [] };
  } catch {
    return { items: [] };
  }
}

async function saveCart(userId, cart) {
  await redis.set(cartKey(userId), JSON.stringify(cart), 'EX', 60 * 60 * 24 * 7);
  return cart;
}

async function clearCart(userId) {
  await redis.del(cartKey(userId));
}

module.exports = { getCart, saveCart, clearCart };
