const state = { token: localStorage.getItem('shopcloud_admin_token') };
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

function logout() {
  state.token = null;
  localStorage.removeItem('shopcloud_admin_token');
  ['dashboard', 'adminWorkspace', 'inventorySection', 'ordersSection'].forEach((id) => {
    $(id).style.display = 'none';
  });
  showMessage('Logged out.', 'notice');
}

function showSections() {
  ['dashboard', 'adminWorkspace', 'inventorySection', 'ordersSection'].forEach((id) => {
    $(id).style.display = 'block';
  });
}

async function loadAdmin() {
  showSections();
  await Promise.all([loadSummary(), loadProducts(), loadOrders(), loadLowStock()]);
}

async function loadSummary() {
  const { summary } = await api('/api/admin/summary');
  const labels = {
    active_products: 'Active products',
    total_orders: 'Total orders',
    revenue_cents: 'Revenue',
    low_stock_products: 'Low stock',
    pending_invoices: 'Pending invoices',
    orders_last_24h: 'Orders last 24h'
  };
  $('summary').innerHTML = Object.entries(summary).map(([key, value]) => `
    <div class="card">
      <span class="muted">${escapeHtml(labels[key] || key.replaceAll('_', ' '))}</span>
      <h3>${key.includes('revenue') ? money(value) : Number(value).toLocaleString()}</h3>
    </div>
  `).join('');
}

function stockLabel(stock) {
  if (stock <= 0) return '<span class="pill bad">Out</span>';
  if (stock <= 5) return '<span class="pill warn">Low</span>';
  return '<span class="pill good">OK</span>';
}

async function loadProducts() {
  const { products } = await api('/api/admin/products');
  $('products').innerHTML = `
    <table>
      <thead><tr><th>SKU</th><th>Name</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>
        ${products.map((p) => `
          <tr>
            <td><span class="sku">${escapeHtml(p.sku)}</span></td>
            <td><strong>${escapeHtml(p.name)}</strong><br><span class="muted">${escapeHtml(p.description).slice(0, 80)}${p.description.length > 80 ? '...' : ''}</span></td>
            <td>${escapeHtml(p.category)}</td>
            <td>${money(p.price_cents)}</td>
            <td>${Number(p.stock)} ${stockLabel(p.stock)}</td>
            <td>${p.is_active ? '<span class="pill good">Active</span>' : '<span class="pill neutral">Hidden</span>'}</td>
            <td>
              <div class="action-row">
                <input data-stock-id="${p.id}" value="${Number(p.stock)}" type="number" min="0" />
                <button data-save-stock="${p.id}">Save</button>
                <button class="secondary" data-toggle-active="${p.id}" data-active="${p.is_active}">${p.is_active ? 'Hide' : 'Show'}</button>
              </div>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>`;

  $('products').querySelectorAll('button[data-save-stock]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.dataset.saveStock;
      const input = $('products').querySelector(`input[data-stock-id="${id}"]`);
      await api(`/api/admin/products/${id}`, { method: 'PATCH', body: JSON.stringify({ stock: Number(input.value) }) });
      showMessage('Stock updated.', 'success');
      await Promise.all([loadProducts(), loadSummary(), loadLowStock()]);
    });
  });

  $('products').querySelectorAll('button[data-toggle-active]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.dataset.toggleActive;
      const isActive = button.dataset.active === 'true';
      await api(`/api/admin/products/${id}`, { method: 'PATCH', body: JSON.stringify({ is_active: !isActive }) });
      showMessage(isActive ? 'Product hidden from catalog.' : 'Product restored to catalog.', 'success');
      await Promise.all([loadProducts(), loadSummary(), loadLowStock()]);
    });
  });
}

async function loadLowStock() {
  const { products } = await api('/api/admin/products?lowStock=true');
  const container = $('lowStock');
  container.innerHTML = '';
  if (!products.length) {
    container.innerHTML = '<div class="empty-state">No low-stock products right now.</div>';
    return;
  }

  products.slice(0, 6).forEach((product) => {
    const card = document.createElement('div');
    card.className = 'low-stock-card';
    card.innerHTML = `
      <div>
        <strong>${escapeHtml(product.name)}</strong><br>
        <span class="muted">${escapeHtml(product.sku)} · ${escapeHtml(product.category)}</span>
      </div>
      <span class="pill ${product.stock <= 0 ? 'bad' : 'warn'}">${Number(product.stock)} left</span>
    `;
    container.appendChild(card);
  });
}

async function loadOrders() {
  const status = $('orderStatusFilter').value;
  const { orders } = await api(`/api/admin/orders${status ? `?status=${encodeURIComponent(status)}` : ''}`);
  if (!orders.length) {
    $('orders').innerHTML = '<div class="empty-state">No orders found.</div>';
    $('orderDetails').innerHTML = '';
    return;
  }

  $('orders').innerHTML = `
    <table>
      <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th><th>Invoice</th><th>Items</th><th>Date</th><th>Actions</th></tr></thead>
      <tbody>
        ${orders.map((o) => `
          <tr>
            <td><strong>${escapeHtml(shortId(o.id))}</strong></td>
            <td>${escapeHtml(o.customer_name)}<br><span class="muted">${escapeHtml(o.customer_email)}</span></td>
            <td>${money(o.total_cents)}</td>
            <td><span class="pill ${o.status === 'cancelled' ? 'bad' : o.status === 'shipped' ? 'good' : 'neutral'}">${escapeHtml(o.status)}</span></td>
            <td><span class="pill ${o.invoice_status === 'sent' ? 'good' : 'warn'}">${escapeHtml(o.invoice_status)}</span>${o.invoice_url ? `<br><span class="muted">${escapeHtml(o.invoice_url)}</span>` : ''}</td>
            <td>${Number(o.item_lines || 0)}</td>
            <td>${new Date(o.created_at).toLocaleString()}</td>
            <td>
              <div class="action-row">
                <button class="secondary" data-view-order="${o.id}">View</button>
                <select data-status-for="${o.id}">
                  ${['confirmed', 'processing', 'shipped', 'cancelled'].map((s) => `<option value="${s}" ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}
                </select>
                <button data-update-status="${o.id}">Update</button>
              </div>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>`;

  $('orders').querySelectorAll('button[data-view-order]').forEach((button) => {
    button.addEventListener('click', () => loadOrderDetails(button.dataset.viewOrder).catch((error) => showMessage(error.message, 'error')));
  });

  $('orders').querySelectorAll('button[data-update-status]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.dataset.updateStatus;
      const statusInput = $('orders').querySelector(`select[data-status-for="${id}"]`);
      await api(`/api/admin/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status: statusInput.value }) });
      showMessage('Order status updated.', 'success');
      await Promise.all([loadOrders(), loadSummary()]);
    });
  });
}

async function loadOrderDetails(orderId) {
  const { order } = await api(`/api/admin/orders/${orderId}`);
  $('orderDetails').innerHTML = `
    <div class="card stack">
      <div class="row">
        <div>
          <h2 class="section-title">Order ${escapeHtml(shortId(order.id))}</h2>
          <p class="muted">${escapeHtml(order.customer_name)} · ${escapeHtml(order.customer_email)} · ${new Date(order.created_at).toLocaleString()}</p>
        </div>
        <strong class="price">${money(order.total_cents)}</strong>
      </div>
      <p><strong>Shipping:</strong> ${escapeHtml(order.shipping_address)}</p>
      <div class="action-row">
        <span class="pill neutral">Status: ${escapeHtml(order.status)}</span>
        <span class="pill ${order.invoice_status === 'sent' ? 'good' : 'warn'}">Invoice: ${escapeHtml(order.invoice_status)}</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Product</th><th>Quantity</th><th>Unit price</th><th>Line total</th></tr></thead>
          <tbody>
            ${order.items.map((item) => `
              <tr>
                <td>${escapeHtml(item.product_name)}</td>
                <td>${Number(item.quantity)}</td>
                <td>${money(item.unit_price_cents)}</td>
                <td>${money(item.line_total_cents)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}

$('adminLoginBtn').addEventListener('click', () => login().catch((error) => showMessage(error.message, 'error')));
$('adminLogoutBtn').addEventListener('click', logout);
$('refreshAdminBtn').addEventListener('click', () => loadAdmin().catch((error) => showMessage(error.message, 'error')));
$('reloadProductsBtn').addEventListener('click', () => loadProducts().catch((error) => showMessage(error.message, 'error')));
$('loadLowStockBtn').addEventListener('click', () => loadLowStock().catch((error) => showMessage(error.message, 'error')));
$('orderStatusFilter').addEventListener('change', () => loadOrders().catch((error) => showMessage(error.message, 'error')));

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
    ['sku', 'name', 'category', 'price', 'stock', 'imageUrl', 'description'].forEach((id) => { $(id).value = ''; });
    showMessage('Product created.', 'success');
    await Promise.all([loadProducts(), loadSummary(), loadLowStock()]);
  } catch (error) {
    showMessage(error.message, 'error');
  }
});

if (state.token) {
  loadAdmin().catch(() => {
    localStorage.removeItem('shopcloud_admin_token');
    state.token = null;
  });
}
