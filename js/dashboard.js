
import { client, getSession } from './neon.js';

const $ = id => document.getElementById(id);
const money = n => Number(n || 0).toLocaleString('en-IN', {
  minimumFractionDigits: 2, maximumFractionDigits: 2
});
const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 10);
};
const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const session = await getSession();
if (!session) {
  location.href = 'index.html';
  throw new Error('Not authenticated');
}

const email = session.user?.email || '';
const shopName = session.user?.name ||
  (email ? localStorage.getItem(`credtrack_shop_name_${email.toLowerCase()}`) : '') ||
  'My Shop';

$('shopNameDisplay').textContent = shopName;

$('logoutBtn').addEventListener('click', async () => {
  const { error } = await client.auth.signOut();
  if (error) alert(error.message);
  location.href = 'index.html';
});

let products = [];
let customers = [];
let entries = [];
let editingProductId = null;
let busy = false;

async function loadAll() {
  const [p, c, e] = await Promise.all([
    client.from('products').select('*').order('created_at', { ascending: false }),
    client.from('customers').select('*').order('created_at', { ascending: false }),
    client.from('entries').select('*').order('date', { ascending: false })
  ]);

  for (const result of [p, c, e]) {
    if (result.error) throw result.error;
  }

  products = p.data || [];
  customers = c.data || [];
  entries = e.data || [];
  renderProducts();
  renderCustomers();
  renderStats();
}

function balanceFor(customerId) {
  return entries.reduce((balance, entry) => {
    if (String(entry.customer_id) !== String(customerId)) return balance;

    if (entry.type === 'udhaar') {
      balance += Math.max(0, Number(entry.amount || 0) - Number(entry.paid_amount || 0));
    } else if (entry.type === 'advance') {
      balance -= Number(entry.amount || 0);
    }
    return balance;
  }, 0);
}

function renderStats() {
  const outstanding = entries.reduce((sum, e) => {
    if (e.type !== 'udhaar') return sum;
    return sum + Math.max(0, Number(e.amount || 0) - Number(e.paid_amount || 0));
  }, 0);

  const collected = entries.reduce((sum, e) => {
    return sum + (e.type === 'udhaar' ? Number(e.paid_amount || 0) : 0);
  }, 0);

  $('totalCustomers').textContent = customers.length;
  $('totalOutstanding').textContent = `₹${money(outstanding)}`;
  $('totalCollected').textContent = `₹${money(collected)}`;
}

function renderProducts() {
  const list = $('productList');
  list.replaceChildren();

  if (!products.length) {
    const p = document.createElement('p');
    p.className = 'empty-text';
    p.textContent = 'No products added yet.';
    list.append(p);
    return;
  }

  products.forEach(product => {
    const row = document.createElement('div');
    row.className = 'product-chip';
    row.innerHTML = `
      <span>${safe(product.name)}</span>
      <span class="chip-price">₹${money(product.price)}</span>
      <button class="chip-btn" type="button" data-edit>✎</button>
      <button class="chip-btn chip-del" type="button" data-delete>×</button>
    `;
    row.querySelector('[data-edit]').addEventListener('click', () => editProduct(product.id));
    row.querySelector('[data-delete]').addEventListener('click', () => deleteProduct(product.id));
    list.append(row);
  });
}

$('productForm').addEventListener('submit', async event => {
  event.preventDefault();
  const name = $('prodName').value.trim();
  const price = Number($('prodPrice').value);
  const msg = $('prodMsg');

  if (!name || !Number.isFinite(price) || price <= 0) return;

  msg.textContent = 'Saving...';
  msg.className = 'msg';

  try {
    let result;

    if (editingProductId !== null) {
      result = await client.from('products')
        .update({ name, price }).eq('id', editingProductId);
    } else {
      if (products.some(p => p.name.toLowerCase() === name.toLowerCase())) {
        msg.textContent = 'Product already exists.';
        msg.className = 'msg error';
        return;
      }
      result = await client.from('products').insert({ name, price });
    }

    if (result.error) throw result.error;

    cancelEditProduct();
    msg.textContent = 'Product saved.';
    msg.className = 'msg success';
    await loadAll();
  } catch (error) {
    msg.textContent = error.message || 'Product save failed.';
    msg.className = 'msg error';
  }
});

function editProduct(id) {
  const p = products.find(x => String(x.id) === String(id));
  if (!p) return;

  editingProductId = p.id;
  $('prodName').value = p.name;
  $('prodPrice').value = p.price;
  $('prodSubmitBtn').textContent = 'Update Product';
  $('prodCancelBtn').classList.remove('hidden');
}
window.editProduct = editProduct;

function cancelEditProduct() {
  editingProductId = null;
  $('productForm').reset();
  $('prodSubmitBtn').textContent = 'Add Product';
  $('prodCancelBtn').classList.add('hidden');
}
window.cancelEditProduct = cancelEditProduct;

async function deleteProduct(id) {
  if (!confirm('Delete this product?')) return;
  const { error } = await client.from('products').delete().eq('id', id);
  if (error) return alert(error.message);
  await loadAll();
}
window.deleteProduct = deleteProduct;

$('customerForm').addEventListener('submit', async event => {
  event.preventDefault();

  const name = $('custName').value.trim();
  const phone = $('custPhone').value.trim();
  const msg = $('custMsg');

  if (!name || !/^[0-9]{10}$/.test(phone)) {
    msg.textContent = 'Name aur 10-digit phone number enter karo.';
    msg.className = 'msg error';
    return;
  }

  if (customers.some(c => String(c.phone) === phone)) {
    msg.textContent = 'Customer already exists.';
    msg.className = 'msg error';
    return;
  }

  msg.textContent = 'Saving...';
  msg.className = 'msg';

  const { error } = await client.from('customers').insert({ name, phone });
  if (error) {
    msg.textContent = error.message;
    msg.className = 'msg error';
    return;
  }

  $('customerForm').reset();
  msg.textContent = 'Customer added.';
  msg.className = 'msg success';
  await loadAll();
});

async function deleteCustomer(id) {
  if (!confirm('Customer aur uske saare ledger records delete karne hain?')) return;

  const a = await client.from('entries').delete().eq('customer_id', id);
  if (a.error) return alert(a.error.message);

  const b = await client.from('customers').delete().eq('id', id);
  if (b.error) return alert(b.error.message);

  await loadAll();
}
window.deleteCustomer = deleteCustomer;

function renderCustomers() {
  const list = $('customerList');
  list.replaceChildren();
  $('emptyState').style.display = customers.length ? 'none' : 'inline';

  customers.forEach(customer => {
    const balance = balanceFor(customer.id);
    const status = balance > 0.005 ? 'Due' : balance < -0.005 ? 'Advance' : 'Settled';

    const card = document.createElement('div');
    card.className = 'customer-card';
    card.innerHTML = `
      <div class="cust-info">
        <div class="cust-name">${safe(customer.name)}</div>
        <div class="cust-phone">${safe(customer.phone)}</div>
      </div>
      <div class="cust-balance">
        <div class="balance-amount ${balance > 0 ? 'due' : balance < 0 ? 'paid' : ''}">
          ₹${money(Math.abs(balance))}
        </div>
        <div class="balance-label">${status}</div>
      </div>
      <div class="cust-actions">
        <button class="btn-sm btn-udhaar" data-udhaar type="button">+ Udhaar</button>
        <button class="btn-sm btn-pay" data-payment type="button">+ Payment</button>
        <button class="btn-sm btn-wa" data-wa type="button">WhatsApp</button>
        <button class="btn-sm btn-history" data-history type="button">History</button>
        <button class="btn-sm btn-del" data-delete type="button">Del</button>
      </div>
    `;

    card.querySelector('[data-udhaar]').addEventListener('click', () => openModal(customer.id, 'udhaar'));
    card.querySelector('[data-payment]').addEventListener('click', () => openModal(customer.id, 'payment'));
    card.querySelector('[data-wa]').addEventListener('click', () => sendWhatsApp(customer.id));
    card.querySelector('[data-history]').addEventListener('click', () => showHistory(customer.id));
    card.querySelector('[data-delete]').addEventListener('click', () => deleteCustomer(customer.id));
    list.append(card);
  });
}

function openModal(customerId, type) {
  $('entryModal').classList.remove('hidden');
  $('entryCustomerId').value = customerId;
  $('entryType').value = type;
  $('modalTitle').textContent = type === 'udhaar' ? 'Record Udhaar' : 'Record Payment';
  $('entrySubmitBtn').textContent = type === 'udhaar' ? 'Save Udhaar' : 'Save Payment';
  $('entryQty').value = 1;
  $('entryPrice').value = '';
  $('entryAmount').value = '';
  $('entryDesc').value = '';
  $('entryProductInput').value = type === 'payment' ? 'Payment received' : '';
  $('entryProductInput').placeholder = type === 'payment' ? 'Payment received' : 'Type product name...';
  $('entryProductInput').readOnly = type === 'payment';
  $('entryQty').readOnly = false;
  $('productSuggestions').classList.add('hidden');
  if (type === 'payment') $('entryQty').value = 1;
}
window.openModal = openModal;

function closeModal() {
  $('entryModal').classList.add('hidden');
  $('entryProductInput').readOnly = false;
  $('entryQty').readOnly = false;
  $('entryQty').readOnly = false;
}
window.closeModal = closeModal;

const productInput = $('entryProductInput');
const suggestions = $('productSuggestions');

productInput.addEventListener('input', function () {
  if ($('entryType').value === 'payment') return;

  const query = this.value.trim().toLowerCase();
  suggestions.replaceChildren();

  if (!query) return suggestions.classList.add('hidden');

  const matches = products.filter(p => p.name.toLowerCase().includes(query));
  if (!matches.length) return suggestions.classList.add('hidden');

  matches.forEach(product => {
    const item = document.createElement('div');
    item.className = 'suggestion-item';
    item.textContent = `${product.name} — ₹${money(product.price)}`;
    item.addEventListener('click', () => {
      productInput.value = product.name;
      $('entryPrice').value = product.price;
      suggestions.classList.add('hidden');
      calculateAmount();
    });
    suggestions.append(item);
  });

  suggestions.classList.remove('hidden');
});

document.addEventListener('click', e => {
  if (!e.target.closest('.autocomplete-wrap')) suggestions.classList.add('hidden');
});

function calculateAmount() {
  const qty = Number($('entryQty').value) || 0;
  const price = Number($('entryPrice').value) || 0;
  $('entryAmount').value = qty > 0 && price > 0 ? (qty * price).toFixed(2) : '';
}
$('entryQty').addEventListener('input', calculateAmount);
$('entryPrice').addEventListener('input', calculateAmount);

async function applyPayment(customerId, amount) {
  const pending = entries
    .filter(e => String(e.customer_id) === String(customerId) && e.type === 'udhaar')
    .map(e => ({
      ...e,
      due: Math.max(0, Number(e.amount || 0) - Number(e.paid_amount || 0))
    }))
    .filter(e => e.due > 0.005)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || Number(a.id) - Number(b.id));

  let remaining = amount;

  for (const entry of pending) {
    if (remaining <= 0.005) break;

    const applied = Math.min(entry.due, remaining);
    const newPaid = Number(entry.paid_amount || 0) + applied;

    const { error } = await client.from('entries')
      .update({
        paid_amount: newPaid,
        settled: newPaid >= Number(entry.amount) - 0.005
      })
      .eq('id', entry.id);

    if (error) throw error;
    remaining = Number((remaining - applied).toFixed(2));
  }

  if (remaining > 0.005) {
    const { error } = await client.from('entries').insert({
      customer_id: customerId,
      type: 'advance',
      product_name: 'Advance payment',
      qty: 1,
      price: remaining,
      amount: remaining,
      date: today(),
      settled: false,
      paid_amount: 0
    });
    if (error) throw error;
  }

  // Keep a separate payment record for history. It is not added again to the balance.
  const { error } = await client.from('entries').insert({
    customer_id: customerId,
    type: 'payment',
    product_name: 'Payment received',
    qty: 1,
    price: amount,
    amount,
    date: today(),
    settled: true,
    paid_amount: amount
  });
  if (error) throw error;
}

$('entryForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;

  const customerId = Number($('entryCustomerId').value);
  const type = $('entryType').value;
  const productName = productInput.value.trim();
  const qty = Number($('entryQty').value);
  const price = Number($('entryPrice').value);
  const amount = Number($('entryAmount').value);

  if (!customerId || !productName || !Number.isFinite(amount) || amount <= 0 ||
      !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price <= 0) {
    alert('Amount aur details sahi enter karo.');
    return;
  }

  busy = true;
  $('entrySubmitBtn').disabled = true;

  try {
    if (type === 'payment') {
      await applyPayment(customerId, amount);
    } else {
      const { error } = await client.from('entries').insert({
        customer_id: customerId,
        type: 'udhaar',
        product_name: productName,
        qty,
        price,
        amount,
        date: today(),
        settled: false,
        paid_amount: 0
      });
      if (error) throw error;
    }

    closeModal();
    await loadAll();
  } catch (error) {
    console.error(error);
    alert(`Save failed: ${error.message || error}. Customer history dobara check kar lena.`);
  } finally {
    busy = false;
    $('entrySubmitBtn').disabled = false;
  }
});

function showHistory(customerId) {
  const customer = customers.find(c => String(c.id) === String(customerId));
  if (!customer) return;

  $('historyModal')?.remove();

  const overlay = document.createElement('div');
  overlay.className = 'modal';
  overlay.id = 'historyModal';

  const card = document.createElement('div');
  card.className = 'modal-card';

  const heading = document.createElement('div');
  heading.className = 'modal-header';
  heading.innerHTML = `<h3>${safe(customer.name)} — History</h3>`;
  const close = document.createElement('button');
  close.className = 'modal-close';
  close.type = 'button';
  close.textContent = '×';
  close.addEventListener('click', () => overlay.remove());
  heading.append(close);
  card.append(heading);

  const rows = entries
    .filter(e => String(e.customer_id) === String(customerId))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));

  if (!rows.length) {
    const empty = document.createElement('p');
    empty.textContent = 'No records yet.';
    card.append(empty);
  }

  rows.forEach(entry => {
    const row = document.createElement('div');
    row.className = 'history-row';

    const label = document.createElement('span');
    label.textContent = `${entry.date} — ${entry.product_name || entry.type}`;

    const amount = document.createElement('span');
    if (entry.type === 'udhaar') {
      const due = Math.max(0, Number(entry.amount) - Number(entry.paid_amount || 0));
      amount.textContent = `Bill ₹${money(entry.amount)} | Paid ₹${money(entry.paid_amount)} | Due ₹${money(due)}`;
    } else {
      amount.textContent = `${entry.type === 'advance' ? 'Advance' : 'Payment'} ₹${money(entry.amount)}`;
    }

    row.append(label, amount);
    card.append(row);
  });

  overlay.append(card);
  overlay.addEventListener('click', e => {
    if (e.target === overlay) overlay.remove();
  });
  document.body.append(overlay);
}
window.showHistory = showHistory;

function sendWhatsApp(customerId) {
  const customer = customers.find(c => String(c.id) === String(customerId));
  if (!customer) return;

  const balance = balanceFor(customerId);
  const dueEntries = entries.filter(e =>
    String(e.customer_id) === String(customerId) &&
    e.type === 'udhaar' &&
    Number(e.amount) > Number(e.paid_amount || 0)
  );

  let message = `Namaste ${customer.name} ji 🙏\n\nAapka ${shopName} ka hisaab:\n`;
  dueEntries.forEach(e => {
    message += `${e.date}: ${e.product_name} — Due ₹${money(Number(e.amount) - Number(e.paid_amount || 0))}\n`;
  });
  message += `\nTotal outstanding: ₹${money(Math.max(0, balance))}`;

  if (balance < -0.005) message += `\nAdvance: ₹${money(Math.abs(balance))}`;
  message += '\n\nDhanyavaad!';

  window.open(`https://wa.me/91${String(customer.phone).replace(/\D/g, '')}?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
}
window.sendWhatsApp = sendWhatsApp;

try {
  await loadAll();
} catch (error) {
  console.error('Dashboard load error:', error);
  alert(`Dashboard load nahi hua: ${error.message || error}`);
}
