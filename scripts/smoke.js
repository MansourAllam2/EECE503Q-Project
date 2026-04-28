const axios = require('axios');

const base = process.env.BASE_URL || 'http://localhost:8080';

async function main() {
  const health = await axios.get(`${base}/api/catalog/health`);
  console.log('catalog health:', health.data.status);

  const products = await axios.get(`${base}/api/catalog/products`);
  console.log('products:', products.data.products.length);

  const email = `smoke-${Date.now()}@example.com`;
  const auth = await axios.post(`${base}/api/auth/register`, {
    name: 'Smoke Test',
    email,
    password: 'Password123!'
  });
  console.log('registered:', auth.data.user.email);

  const product = products.data.products[0];
  await axios.post(`${base}/api/cart/items`, { productId: product.id, quantity: 1 }, {
    headers: { Authorization: `Bearer ${auth.data.token}` }
  });
  console.log('cart add ok');

  const checkout = await axios.post(`${base}/api/checkout/`, { shippingAddress: 'Beirut, Lebanon' }, {
    headers: { Authorization: `Bearer ${auth.data.token}` }
  });
  console.log('order:', checkout.data.order.id);
}

main().catch((error) => {
  console.error(error.response?.data || error.message);
  process.exit(1);
});
