const state = {
  token: localStorage.getItem('shopcloud_token'),
  user: JSON.parse(localStorage.getItem('shopcloud_user') || 'null')
};

const $ = (id) => document.getElementById(id);

function money(cents) {
  return `$${(Number(cents || 0) / 100).toFixed(2)}`;
}

function showMessage(text, type = 'notice') {
  $('message').className = type === 'error' ? 'notice error' : type === 'success' ? 'notice success-box' : 'notice';
  $('message').textContent = text;
}

function authHeaders() {
  return state.token ? { Authorization: `Bearer ${state.token}` } : {};
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error?.message || 'Request failed');
  }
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
  $('userStatus').textContent = state.user ? `Logged in as ${state.user.name} (${state.user.email})` : 'Not logged in';
}

async function loadProducts() {
  const search = $('searchInput').value.trim();
  const data = await api(`/api/catalog/products${search ? `?search=${encodeURIComponent(search)}` : ''}`);
  const container = $('products');
  container.innerHTML = '';

  data.products.forEach((product) => {
    const card = document.createElement('div');
    card.className = 'card product-card stack';
    card.innerHTML = `
      <img src="${product.image_url || ''}" alt="${product.name}" />
      <div class="row"><span class="badge">${product.category}</span><span class="price">${money(product.price_cents)}</span></div>
      <h3>${product.name}</h3>
      <p class="muted">${product.description}</p>
      <p class="muted">Stock: ${product.stock}</p>
      <button ${product.stock <= 0 ? 'disabled' : ''}>Add to cart</button>
    `;
    card.querySelector('button').addEventListener('click', () => addToCart(product.id));
    container.appendChild(card);
  });
}

async function loadCart() {
  if (!state.token) {
    $('cart').innerHTML = '<p class="muted">Log in to see your cart.</p>';
    return;
  }
  const data = await api('/api/cart/');
  renderCart(data.cart);
}

function renderCart(cart) {
  const container = $('cart');
  container.innerHTML = '';
  if (!cart.items.length) {
    container.innerHTML = '<p class="muted">Your cart is empty.</p>';
    return;
  }

  cart.items.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'cart-item card';
    row.innerHTML = `
      <div><strong>${item.name}</strong><br><span class="muted">${money(item.price_cents)} each</span></div>
      <input type="number" min="0" value="${item.quantity}" style="width: 90px" />
      <button class="danger">Remove</button>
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
  total.className = 'row';
  total.innerHTML = `<strong>Total</strong><strong>${money(cart.total_cents)}</strong>`;
  container.appendChild(total);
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
    await loadCart();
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
    await loadCart();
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
    await loadProducts();
    await loadCart();
  } catch (error) {
    showMessage(error.message, 'error');
  }
});

$('searchInput').addEventListener('input', () => loadProducts().catch(console.error));

renderUser();
loadProducts().catch((error) => showMessage(error.message, 'error'));
loadCart().catch(console.error);
