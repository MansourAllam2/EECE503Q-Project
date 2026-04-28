const state = {
  token: localStorage.getItem('shopcloud_token'),
  user: JSON.parse(localStorage.getItem('shopcloud_user') || 'null'),
  categories: [],
  products: [],
  cart: { items: [], total_cents: 0, item_count: 0 }
};

const $ = (id) => document.getElementById(id);
const money = (cents) => `$${(Number(cents || 0) / 100).toFixed(2)}`;
const shortId = (id) => id ? `${id.slice(0, 8)}...` : '-';

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function showMessage(text, type = 'notice') {
  const box = $('message');
  box.className = type === 'error' ? 'notice error' : type === 'success' ? 'notice success-box' : 'notice';
  box.textContent = text;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(options.headers || {})
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || 'Request failed');
  return data;
}

function persistAuth(user, token) {
  state.user = user;
  state.token = token;
  localStorage.setItem('shopcloud_user', JSON.stringify(user));
  localStorage.setItem('shopcloud_token', token);
  renderUser();
}

function renderUser() {
  $('userStatus').textContent = state.user ? `${state.user.name} (${state.user.email})` : 'Not logged in';
  $('cartStatus').textContent = state.user ? 'Authenticated customer session' : 'Log in to create a cart';
}

function stockPill(stock) {
  if (stock <= 0) return '<span class="pill bad stock-pill">Out of stock</span>';
  if (stock <= 5) return '<span class="pill warn stock-pill">Low stock</span>';
  return '<span class="pill good stock-pill">In stock</span>';
}

async function loadCategories() {
  const data = await api('/api/catalog/categories');
  state.categories = data.categories || [];
  const current = $('categoryFilter').value;
  $('categoryFilter').innerHTML = '<option value="">All categories</option>' + state.categories.map((item) => {
    const category = typeof item === 'string' ? item : item.category;
    const count = typeof item === 'string' ? '' : ` (${item.products})`;
    return `<option value="${escapeHtml(category)}">${escapeHtml(category)}${count}</option>`;
  }).join('');
  $('categoryFilter').value = current;
}

function getProductQuery() {
  const params = new URLSearchParams();
  const search = $('searchInput').value.trim();
  const category = $('categoryFilter').value;
  const sort = $('sortSelect').value;
  const inStock = $('inStockOnly').checked;

  if (search) params.set('search', search);
  if (category) params.set('category', category);
  if (sort) params.set('sort', sort);
  if (inStock) params.set('inStock', 'true');
  return params.toString();
}

async function loadProducts() {
  const query = getProductQuery();
  const data = await api(`/api/catalog/products${query ? `?${query}` : ''}`);
  state.products = data.products || [];
  $('productCount').textContent = `${data.count ?? state.products.length} product${(data.count ?? state.products.length) === 1 ? '' : 's'}`;
  renderProducts(state.products);
}

function renderProducts(products) {
  const container = $('products');
  container.innerHTML = '';

  if (!products.length) {
    container.innerHTML = '<div class="empty-state">No products match the current filters.</div>';
    return;
  }

  products.forEach((product) => {
    const card = document.createElement('article');
    card.className = 'card product-card';
    card.innerHTML = `
      <div class="product-image-wrap">
        <img src="${escapeHtml(product.image_url || '')}" alt="${escapeHtml(product.name)}" />
        ${stockPill(product.stock)}
      </div>
      <div class="product-body">
        <div class="row">
          <span class="badge">${escapeHtml(product.category)}</span>
          <span class="sku">${escapeHtml(product.sku)}</span>
        </div>
        <h3>${escapeHtml(product.name)}</h3>
        <p class="muted product-description">${escapeHtml(product.description)}</p>
        <div class="row">
          <span class="price">${money(product.price_cents)}</span>
          <span class="muted">Stock: ${Number(product.stock)}</span>
        </div>
        <button ${product.stock <= 0 ? 'disabled' : ''}>Add to cart</button>
      </div>
    `;
    card.querySelector('button').addEventListener('click', () => addToCart(product.id));
    container.appendChild(card);
  });
}

async function loadCart() {
  if (!state.token) {
    state.cart = { items: [], total_cents: 0, item_count: 0 };
    $('cart').innerHTML = '<div class="empty-state">Log in to see your cart.</div>';
    $('cartStatus').textContent = 'Cart not loaded';
    return;
  }
  const data = await api('/api/cart/');
  state.cart = data.cart;
  renderCart(data.cart);
}

function renderCart(cart) {
  const container = $('cart');
  container.innerHTML = '';
  $('cartStatus').textContent = `${cart.item_count || 0} item${(cart.item_count || 0) === 1 ? '' : 's'} · ${money(cart.total_cents)}`;

  if (!cart.items.length) {
    container.innerHTML = '<div class="empty-state">Your cart is empty. Add a product from the catalog.</div>';
    return;
  }

  cart.items.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'cart-row';
    row.innerHTML = `
      <img src="${escapeHtml(item.image_url || '')}" alt="${escapeHtml(item.name)}" />
      <div>
        <strong>${escapeHtml(item.name)}</strong><br>
        <span class="muted">${escapeHtml(item.sku)} · ${money(item.price_cents)} each</span>
      </div>
      <div class="cart-actions">
        <input type="number" min="0" value="${Number(item.quantity)}" />
        <button class="danger">Remove</button>
      </div>
    `;
    row.querySelector('input').addEventListener('change', async (event) => {
      await api(`/api/cart/items/${item.product_id}`, {
        method: 'PATCH',
        body: JSON.stringify({ quantity: Number(event.target.value) })
      });
      await loadCart();
    });
    row.querySelector('button').addEventListener('click', async () => {
      await api(`/api/cart/items/${item.product_id}`, { method: 'DELETE' });
      await loadCart();
    });
    container.appendChild(row);
  });

  const total = document.createElement('div');
  total.className = 'row total-row';
  total.innerHTML = `<strong>Total</strong><strong class="price">${money(cart.total_cents)}</strong>`;
  container.appendChild(total);
}

async function loadOrders() {
  const container = $('orders');
  if (!state.token) {
    container.innerHTML = '<div class="empty-state">Log in to see your orders.</div>';
    return;
  }

  const data = await api('/api/checkout/orders');
  const orders = data.orders || [];
  container.innerHTML = '';

  if (!orders.length) {
    container.innerHTML = '<div class="empty-state">No orders yet. Checkout your first cart to create one.</div>';
    return;
  }

  orders.forEach((order) => {
    const card = document.createElement('div');
    card.className = 'order-card';
    const invoiceClass = order.invoice_status === 'sent' ? 'good' : 'warn';
    const statusClass = order.status === 'cancelled' ? 'bad' : order.status === 'shipped' ? 'good' : 'neutral';
    card.innerHTML = `
      <div>
        <h3>Order ${escapeHtml(shortId(order.id))}</h3>
        <p class="muted">${new Date(order.created_at).toLocaleString()} · ${escapeHtml(order.shipping_address)}</p>
        <div class="action-row">
          <span class="pill ${statusClass}">${escapeHtml(order.status)}</span>
          <span class="pill ${invoiceClass}">Invoice ${escapeHtml(order.invoice_status)}</span>
        </div>
      </div>
      <strong class="price">${money(order.total_cents)}</strong>
    `;
    container.appendChild(card);
  });
}

async function addToCart(productId) {
  if (!state.token) {
    showMessage('Please log in before adding items to cart.', 'error');
    return;
  }
  await api('/api/cart/items', { method: 'POST', body: JSON.stringify({ productId, quantity: 1 }) });
  showMessage('Item added to cart.', 'success');
  await loadCart();
}

$('registerBtn').addEventListener('click', async () => {
  try {
    const data = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: $('registerName').value,
        email: $('registerEmail').value,
        password: $('registerPassword').value
      })
    });
    persistAuth(data.user, data.token);
    showMessage('Registration successful.', 'success');
    await Promise.all([loadCart(), loadOrders()]);
  } catch (error) {
    showMessage(error.message, 'error');
  }
});

$('loginBtn').addEventListener('click', async () => {
  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: $('loginEmail').value, password: $('loginPassword').value })
    });
    persistAuth(data.user, data.token);
    showMessage('Login successful.', 'success');
    await Promise.all([loadCart(), loadOrders()]);
  } catch (error) {
    showMessage(error.message, 'error');
  }
});

$('logoutBtn').addEventListener('click', () => {
  state.user = null;
  state.token = null;
  localStorage.removeItem('shopcloud_user');
  localStorage.removeItem('shopcloud_token');
  renderUser();
  loadCart();
  loadOrders();
});

$('clearCartBtn').addEventListener('click', async () => {
  try {
    await api('/api/cart/', { method: 'DELETE' });
    await loadCart();
  } catch (error) {
    showMessage(error.message, 'error');
  }
});

$('checkoutBtn').addEventListener('click', async () => {
  try {
    const data = await api('/api/checkout/', {
      method: 'POST',
      body: JSON.stringify({ shippingAddress: $('shippingAddress').value })
    });
    showMessage(`${data.message} Order ID: ${data.order.id}`, 'success');
    await Promise.all([loadProducts(), loadCart(), loadOrders()]);
  } catch (error) {
    showMessage(error.message, 'error');
  }
});

let searchTimer;
$('searchInput').addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => loadProducts().catch((error) => showMessage(error.message, 'error')), 250);
});
$('categoryFilter').addEventListener('change', () => loadProducts().catch((error) => showMessage(error.message, 'error')));
$('sortSelect').addEventListener('change', () => loadProducts().catch((error) => showMessage(error.message, 'error')));
$('inStockOnly').addEventListener('change', () => loadProducts().catch((error) => showMessage(error.message, 'error')));
$('refreshOrdersBtn').addEventListener('click', () => loadOrders().catch((error) => showMessage(error.message, 'error')));

renderUser();
loadCategories()
  .then(loadProducts)
  .catch((error) => showMessage(error.message, 'error'));
loadCart().catch(console.error);
loadOrders().catch(console.error);
