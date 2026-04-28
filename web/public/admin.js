const state = { token: localStorage.getItem('shopcloud_admin_token') };
const $ = (id) => document.getElementById(id);
const money = (cents) => `$${(Number(cents || 0) / 100).toFixed(2)}`;

function showMessage(text, type = 'notice') {
  $('message').className = type === 'error' ? 'notice error' : type === 'success' ? 'notice success-box' : 'notice';
  $('message').textContent = text;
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

async function login() {
  const data = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: $('adminEmail').value, password: $('adminPassword').value })
  });

  if (data.user.role !== 'admin') throw new Error('This account is not an admin account');

  state.token = data.token;
  localStorage.setItem('shopcloud_admin_token', data.token);
  showMessage('Admin login successful.', 'success');
  await loadAdmin();
}

function showSections() {
  ['dashboard', 'productSection', 'inventorySection', 'ordersSection'].forEach((id) => {
    $(id).style.display = 'block';
  });
}

async function loadAdmin() {
  showSections();
  await Promise.all([loadSummary(), loadProducts(), loadOrders()]);
}

async function loadSummary() {
  const { summary } = await api('/api/admin/summary');
  $('summary').innerHTML = Object.entries(summary).map(([key, value]) => `
    <div class="card"><span class="muted">${key.replaceAll('_', ' ')}</span><h3>${key.includes('revenue') ? money(value) : value}</h3></div>
  `).join('');
}

async function loadProducts() {
  const { products } = await api('/api/admin/products');
  $('products').innerHTML = `
    <table>
      <thead><tr><th>SKU</th><th>Name</th><th>Category</th><th>Price</th><th>Stock</th><th>Update Stock</th></tr></thead>
      <tbody>
        ${products.map((p) => `
          <tr>
            <td>${p.sku}</td>
            <td>${p.name}</td>
            <td>${p.category}</td>
            <td>${money(p.price_cents)}</td>
            <td>${p.stock}</td>
            <td><input data-id="${p.id}" value="${p.stock}" type="number" style="max-width:90px" /> <button data-id="${p.id}">Save</button></td>
          </tr>
        `).join('')}
      </tbody>
    </table>`;

  $('products').querySelectorAll('button[data-id]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.dataset.id;
      const input = $('products').querySelector(`input[data-id="${id}"]`);
      await api(`/api/admin/products/${id}`, { method: 'PATCH', body: JSON.stringify({ stock: Number(input.value) }) });
      showMessage('Stock updated.', 'success');
      await loadProducts();
      await loadSummary();
    });
  });
}

async function loadOrders() {
  const { orders } = await api('/api/admin/orders');
  $('orders').innerHTML = `
    <table>
      <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th><th>Invoice</th><th>Date</th></tr></thead>
      <tbody>
        ${orders.map((o) => `
          <tr>
            <td>${o.id.slice(0, 8)}...</td>
            <td>${o.customer_name}<br><span class="muted">${o.customer_email}</span></td>
            <td>${money(o.total_cents)}</td>
            <td>${o.status}</td>
            <td>${o.invoice_status}${o.invoice_url ? `<br><span class="muted">${o.invoice_url}</span>` : ''}</td>
            <td>${new Date(o.created_at).toLocaleString()}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>`;
}

$('adminLoginBtn').addEventListener('click', () => login().catch((error) => showMessage(error.message, 'error')));

$('createProductBtn').addEventListener('click', async () => {
  try {
    await api('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify({
        sku: $('sku').value,
        name: $('name').value,
        category: $('category').value,
        price: $('price').value,
        stock: Number($('stock').value),
        imageUrl: $('imageUrl').value,
        description: $('description').value
      })
    });
    showMessage('Product created.', 'success');
    await loadProducts();
    await loadSummary();
  } catch (error) {
    showMessage(error.message, 'error');
  }
});

if (state.token) {
  loadAdmin().catch(() => localStorage.removeItem('shopcloud_admin_token'));
}
