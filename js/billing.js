
import { client, getSession } from './neon.js';

// =====================================
// AUTHENTICATION
// =====================================

const session = await getSession();

if (!session) {
  window.location.href = 'index.html';
  throw new Error('Not authenticated');
}

const $ = (id) => document.getElementById(id);

const userEmail = session.user?.email || '';
const shopKey = userEmail
  ? `credtrack_shop_name_${userEmail.toLowerCase()}`
  : '';

let shopName = String(
  session.user?.name ||
  (shopKey ? localStorage.getItem(shopKey) : '') ||
  ''
).trim();

if (!shopName) {
  shopName = (
    window.prompt('Apni shop ka naam enter karein:', 'My Shop') || ''
  ).trim() || 'My Shop';

  if (shopKey && shopName !== 'My Shop') {
    localStorage.setItem(shopKey, shopName);
  }
}

// =====================================
// STATE
// =====================================

let selectedCustomer = null;
let selectedProduct = null;

let items = [];
let allCustomers = [];
let allProducts = [];

let savingBill = false;
let generatingPDF = false;

// =====================================
// HELPERS
// =====================================

const money = (value) => {
  return Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
};

const todayLabel = () => {
  return new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });
};

const todayISO = () => {
  const date = new Date();
  const local = new Date(
    date.getTime() - date.getTimezoneOffset() * 60000
  );

  return local.toISOString().slice(0, 10);
};

const safeText = (value) => String(value ?? '');

function showMessage(element, message, type = 'error') {
  if (!element) return;

  element.textContent = message;
  element.className = `msg ${type}`;
}

// =====================================
// LOGOUT
// =====================================

$('logoutBtn')?.addEventListener('click', async () => {
  try {
    await client.auth.signOut();
  } catch (error) {
    console.error('Logout error:', error);
  }

  window.location.href = 'index.html';
});

// =====================================
// LOAD CUSTOMERS AND PRODUCTS
// =====================================

async function loadRefs() {
  const [customerResult, productResult] = await Promise.all([
    client.from('customers').select('*').order('name'),
    client.from('products').select('*').order('name')
  ]);

  if (customerResult.error) throw customerResult.error;
  if (productResult.error) throw productResult.error;

  allCustomers = customerResult.data || [];
  allProducts = productResult.data || [];
}

try {
  await loadRefs();
} catch (error) {
  console.error('Data loading error:', error);
  alert(`Customers/products load nahi hue: ${error.message || error}`);
}

// =====================================
// ELEMENT REFERENCES
// =====================================

const custSearch = $('customerSearch');
const custSugg = $('customerSuggestions');

const itemProd = $('itemProduct');
const prodSugg = $('productSuggestions');

// =====================================
// SUGGESTION ELEMENT
// =====================================

function makeSuggestion(label, meta, onPick) {
  const element = document.createElement('div');
  element.className = 'suggestion-item';

  const name = document.createElement('span');
  name.textContent = label;

  const detail = document.createElement('span');
  detail.className = 'sugg-meta';
  detail.textContent = meta || '';

  element.append(name, detail);
  element.addEventListener('click', onPick);

  return element;
}

// =====================================
// CUSTOMER SEARCH
// =====================================

custSearch.addEventListener('input', function () {
  const query = this.value.trim().toLowerCase();

  custSugg.replaceChildren();

  if (!query) {
    custSugg.classList.add('hidden');
    return;
  }

  const matches = allCustomers.filter(customer =>
    safeText(customer.name).toLowerCase().includes(query) ||
    safeText(customer.phone).includes(query)
  );

  if (!matches.length) {
    custSugg.classList.add('hidden');
    return;
  }

  matches.forEach(customer => {
    custSugg.appendChild(
      makeSuggestion(
        customer.name,
        customer.phone,
        () => selectCustomer(customer)
      )
    );
  });

  custSugg.classList.remove('hidden');
});

// =====================================
// SELECT CUSTOMER
// =====================================

function selectCustomer(customer) {
  selectedCustomer = customer;

  $('scName').textContent = customer.name || '';
  $('scPhone').textContent = customer.phone || '';

  $('selectedCustomerBox').classList.remove('hidden');

  custSearch.value = customer.name || '';
  custSugg.classList.add('hidden');
}

window.selectCustomer = selectCustomer;

// =====================================
// CLEAR CUSTOMER
// =====================================

function clearCustomer() {
  selectedCustomer = null;

  custSearch.value = '';
  $('selectedCustomerBox').classList.add('hidden');
}

window.clearCustomer = clearCustomer;

// =====================================
// NEW CUSTOMER BOX
// =====================================

function toggleNewCustomer() {
  $('newCustomerBox').classList.toggle('hidden');
}

window.toggleNewCustomer = toggleNewCustomer;

// =====================================
// SAVE NEW CUSTOMER
// =====================================

async function saveNewCustomer() {
  const name = $('newCustName').value.trim();
  const phone = $('newCustPhone').value.trim();
  const message = $('newCustMsg');

  if (!name || !/^[0-9]{10}$/.test(phone)) {
    showMessage(message, 'Name aur valid 10-digit phone number daalo.');
    return;
  }

  if (allCustomers.some(customer => safeText(customer.phone) === phone)) {
    showMessage(message, 'Ye phone number already registered hai.');
    return;
  }

  const { data, error } = await client
    .from('customers')
    .insert({ name, phone })
    .select();

  if (error) {
    showMessage(message, error.message);
    return;
  }

  const created = data?.[0];

  if (!created) {
    showMessage(message, 'Customer save hua, lekin response empty mila.');
    return;
  }

  allCustomers.push(created);
  selectCustomer(created);

  $('newCustName').value = '';
  $('newCustPhone').value = '';

  message.textContent = '';
  $('newCustomerBox').classList.add('hidden');
}

window.saveNewCustomer = saveNewCustomer;

// =====================================
// PRODUCT SEARCH
// =====================================

itemProd.addEventListener('input', function () {
  const query = this.value.trim().toLowerCase();

  selectedProduct = null;
  prodSugg.replaceChildren();

  if (!query) {
    prodSugg.classList.add('hidden');
    return;
  }

  const matches = allProducts.filter(product =>
    safeText(product.name).toLowerCase().includes(query)
  );

  if (!matches.length) {
    prodSugg.classList.add('hidden');
    return;
  }

  matches.forEach(product => {
    prodSugg.appendChild(
      makeSuggestion(
        product.name,
        `₹${money(product.price)}`,
        () => {
          selectedProduct = product;
          itemProd.value = product.name;
          $('itemPrice').value = product.price;
          prodSugg.classList.add('hidden');
        }
      )
    );
  });

  prodSugg.classList.remove('hidden');
});

// =====================================
// CLOSE SUGGESTIONS
// =====================================

document.addEventListener('click', (event) => {
  if (
    !event.target.closest('#customerSearch') &&
    !event.target.closest('#customerSuggestions')
  ) {
    custSugg.classList.add('hidden');
  }

  if (
    !event.target.closest('#itemProduct') &&
    !event.target.closest('#productSuggestions')
  ) {
    prodSugg.classList.add('hidden');
  }
});

// =====================================
// ADD ITEM
// =====================================

function addItem() {
  const name = itemProd.value.trim();
  const qty = Number($('itemQty').value);
  const price = Number($('itemPrice').value);

  const message = $('itemMsg');

  if (
    !name ||
    !Number.isFinite(qty) ||
    qty <= 0 ||
    !Number.isFinite(price) ||
    price <= 0
  ) {
    showMessage(message, 'Product, quantity aur price sahi daalo.');
    return;
  }

  items.push({
    productId: selectedProduct?.id || null,
    name,
    qty,
    price,
    amount: Number((qty * price).toFixed(2))
  });

  itemProd.value = '';
  $('itemQty').value = '1';
  $('itemPrice').value = '';

  selectedProduct = null;
  message.textContent = '';

  renderItems();
}

window.addItem = addItem;

// =====================================
// REMOVE ITEM
// =====================================

function removeItem(index) {
  if (index < 0 || index >= items.length) return;

  items.splice(index, 1);
  renderItems();
}

window.removeItem = removeItem;

// =====================================
// TOTAL
// =====================================

function getGrandTotal() {
  return Number(
    items.reduce((sum, item) => sum + Number(item.amount || 0), 0)
      .toFixed(2)
  );
}

// =====================================
// RENDER ITEMS
// =====================================

function renderItems() {
  const list = $('itemsList');
  list.replaceChildren();

  $('itemsEmpty').style.display =
    items.length ? 'none' : 'inline';

  items.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = 'item-row';

    const info = document.createElement('div');
    info.className = 'item-info';

    const name = document.createElement('div');
    name.className = 'item-name';
    name.textContent = item.name;

    const detail = document.createElement('div');
    detail.className = 'item-detail';
    detail.textContent = `${item.qty} × ₹${money(item.price)}`;

    info.append(name, detail);

    const amount = document.createElement('div');
    amount.className = 'item-amount';
    amount.textContent = `₹${money(item.amount)}`;

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'item-del';
    remove.textContent = '×';
    remove.setAttribute('aria-label', 'Remove item');
    remove.addEventListener('click', () => removeItem(index));

    row.append(info, amount, remove);
    list.appendChild(row);
  });

  const total = getGrandTotal();

  $('subtotal').textContent = `₹${money(total)}`;
  $('grandTotal').textContent = `₹${money(total)}`;

  updatePaymentSummary();
}

// =====================================
// PAYMENT CALCULATION
// =====================================

function getPaymentStatus() {
  return document.querySelector(
    'input[name="paymentStatus"]:checked'
  )?.value || 'paid';
}

function getPaymentDetails() {
  const total = getGrandTotal();
  const status = getPaymentStatus();

  let received = 0;

  if (status === 'paid') {
    received = total;
  } else if (status === 'partial') {
    received = Number($('receivedAmount').value);
  }

  if (!Number.isFinite(received)) {
    received = 0;
  }

  const remaining = Number(
    Math.max(0, total - received).toFixed(2)
  );

  return {
    status,
    total,
    received: Number(received.toFixed(2)),
    remaining
  };
}

function updatePaymentSummary() {
  const total = getGrandTotal();
  const status = getPaymentStatus();

  $('partialPaymentBox').classList.toggle(
    'hidden',
    status !== 'partial'
  );

  const details = getPaymentDetails();

  $('paymentBillTotal').textContent = `₹${money(total)}`;
  $('paymentReceived').textContent = `₹${money(details.received)}`;
  $('paymentRemaining').textContent = `₹${money(details.remaining)}`;

  const message = $('paymentMsg');

  if (status === 'partial' && $('receivedAmount').value !== '') {
    if (
      details.received <= 0 ||
      details.received >= total
    ) {
      showMessage(
        message,
        'Partial payment ke liye received amount total se zyada 0 aur kam hona chahiye.'
      );
    } else {
      message.textContent = '';
    }
  } else {
    message.textContent = '';
  }
}

// =====================================
// PAYMENT INPUT EVENTS
// =====================================

document.querySelectorAll('input[name="paymentStatus"]').forEach(input => {
  input.addEventListener('change', updatePaymentSummary);
});

$('receivedAmount').addEventListener('input', updatePaymentSummary);

// =====================================
// VALIDATE BILL AND PAYMENT
// =====================================

function validateBill() {
  if (!selectedCustomer) {
    alert('Pehle customer select karo.');
    return false;
  }

  if (!items.length) {
    alert('Kam se kam ek product add karo.');
    return false;
  }

  if (items.some(item =>
    !item.name ||
    !Number.isFinite(item.qty) ||
    item.qty <= 0 ||
    !Number.isFinite(item.price) ||
    item.price <= 0
  )) {
    alert('Bill mein product details invalid hain.');
    return false;
  }

  const total = getGrandTotal();

  if (!Number.isFinite(total) || total <= 0) {
    alert('Bill total valid nahi hai.');
    return false;
  }

  const details = getPaymentDetails();

  if (details.status === 'partial') {
    if (
      !Number.isFinite(details.received) ||
      details.received <= 0 ||
      details.received >= total
    ) {
      alert('Partial payment mein received amount 0 se zyada aur bill total se kam hona chahiye.');
      return false;
    }
  }

  return true;
}

// =====================================
// PAYMENT STATUS LABEL
// =====================================

function paymentStatusLabel(status) {
  if (status === 'paid') return 'Paid in Full';
  if (status === 'partial') return 'Partial Payment';
  return 'Udhaar';
}

// =====================================
// WHATSAPP BILL TEXT
// =====================================

function buildBillText() {
  const payment = getPaymentDetails();

  let message = `*${shopName}*
Bill Date: ${todayLabel()}
------------------------
Customer: ${selectedCustomer.name}
Phone: ${selectedCustomer.phone}

`;

  items.forEach(item => {
    message += `• ${item.name}
  ${item.qty} × ₹${money(item.price)} = ₹${money(item.amount)}
`;
  });

  message += `------------------------
*Bill Total: ₹${money(payment.total)}*
Payment Status: ${paymentStatusLabel(payment.status)}
Amount Received: ₹${money(payment.received)}
Remaining Udhaar: ₹${money(payment.remaining)}

Thank you for your business! 🙏`;

  return message;
}

// =====================================
// BUILD DATABASE ROWS
// =====================================

function buildEntryRows() {
  const payment = getPaymentDetails();

  let remainingReceived = payment.received;

  return items.map(item => {
    const paidForThisItem = Number(
      Math.min(item.amount, remainingReceived).toFixed(2)
    );

    remainingReceived = Number(
      Math.max(0, remainingReceived - paidForThisItem).toFixed(2)
    );

    const outstanding = Number(
      Math.max(0, item.amount - paidForThisItem).toFixed(2)
    );

    return {
      customer_id: selectedCustomer.id,
      type: 'udhaar',
      product_name: item.name,
      qty: item.qty,
      price: item.price,
      amount: item.amount,
      date: todayISO(),
      settled: outstanding <= 0,
      paid_amount: paidForThisItem
    };
  });
}

// =====================================
// SAVE BILL
// =====================================

async function persistBill() {
  if (!validateBill()) return false;

  if (savingBill) {
    alert('Bill save ho raha hai. Please wait.');
    return false;
  }

  savingBill = true;

  const buttons = [
    $('whatsappBtn'),
    $('saveBillBtn'),
    $('pdfBtn')
  ];

  buttons.forEach(button => {
    if (button) button.disabled = true;
  });

  try {
    const rows = buildEntryRows();

    // Existing entries columns only.
    // No description column is sent.
    const { error } = await client
      .from('entries')
      .insert(rows);

    if (error) throw error;

    return true;

  } catch (error) {
    console.error('Bill save failed:', error);
    alert(`Bill save nahi hua: ${error.message || error}`);
    return false;

  } finally {
    savingBill = false;

    buttons.forEach(button => {
      if (button) button.disabled = false;
    });
  }
}

// =====================================
// SAVE BILL ONLY
// =====================================

async function saveBillOnly() {
  if (!await persistBill()) return;

  const payment = getPaymentDetails();

  alert(
    `Bill saved successfully!\n\n` +
    `Total: ₹${money(payment.total)}\n` +
    `Received: ₹${money(payment.received)}\n` +
    `Remaining Udhaar: ₹${money(payment.remaining)}`
  );

  window.location.href = 'dashboard.html';
}

window.saveBillOnly = saveBillOnly;

// =====================================
// SAVE AND SEND WHATSAPP
// =====================================

async function saveBillAndWhatsApp() {
  if (!validateBill()) return;

  // Open tab immediately to avoid popup blocker.
  const whatsappWindow = window.open('about:blank', '_blank');

  if (!whatsappWindow) {
    alert('Popup blocked. Browser mein popups allow karke dobara try karo.');
    return;
  }

  const message = buildBillText();
  const phone = `91${String(selectedCustomer.phone).replace(/\D/g, '')}`;

  if (!await persistBill()) {
    whatsappWindow.close();
    return;
  }

  const url =
    `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

  whatsappWindow.location.href = url;
}

window.saveBillAndWhatsApp = saveBillAndWhatsApp;

// =====================================
// FILL BILL TEMPLATE
// =====================================

function fillBillTemplate() {
  if (!validateBill()) {
    throw new Error('Customer, items or payment details incomplete.');
  }

  const payment = getPaymentDetails();

  $('btShopName').textContent = shopName;
  $('btDate').textContent = `Date: ${todayLabel()}`;

  $('btCustName').textContent = selectedCustomer.name || '';
  $('btCustPhone').textContent =
    `Phone: ${selectedCustomer.phone || ''}`;

  const tbody = $('btItems');
  tbody.replaceChildren();

  items.forEach(item => {
    const row = document.createElement('tr');

    [
      item.name,
      item.qty,
      `₹${money(item.price)}`,
      `₹${money(item.amount)}`
    ].forEach(value => {
      const cell = document.createElement('td');
      cell.textContent = String(value);
      row.appendChild(cell);
    });

    tbody.appendChild(row);
  });

  $('btTotal').textContent = `₹${money(payment.total)}`;
  $('btPaymentStatus').textContent =
    paymentStatusLabel(payment.status);

  $('btReceived').textContent =
    `₹${money(payment.received)}`;

  $('btRemaining').textContent =
    `₹${money(payment.remaining)}`;
}

// =====================================
// PDF DOWNLOAD
// =====================================

async function downloadPDF() {
  if (!validateBill()) return;

  if (generatingPDF) return;

  if (typeof window.html2pdf !== 'function') {
    alert('PDF library load nahi hui. Internet check karke page refresh karo.');
    return;
  }

  generatingPDF = true;

  const pdfButton = $('pdfBtn');
  const oldText = pdfButton.textContent;

  pdfButton.disabled = true;
  pdfButton.textContent = 'Generating PDF...';

  let clone = null;

  try {
    fillBillTemplate();

    const source = $('billTemplate');
    clone = source.cloneNode(true);

    clone.removeAttribute('id');
    clone.removeAttribute('aria-hidden');
    clone.classList.remove('bill-template');

    Object.assign(clone.style, {
      display: 'block',
      position: 'fixed',
      left: '0',
      top: '0',
      width: '700px',
      maxWidth: 'none',
      height: 'auto',
      minHeight: '0',
      boxSizing: 'border-box',
      padding: '40px',
      margin: '0',
      opacity: '1',
      visibility: 'visible',
      transform: 'none',
      overflow: 'visible',
      background: '#ffffff',
      color: '#1A1F1C',
      zIndex: '2147483647',
      pointerEvents: 'none',
      fontFamily: 'Arial, sans-serif'
    });

    document.body.appendChild(clone);

    await new Promise(resolve => {
      requestAnimationFrame(() => {
        requestAnimationFrame(resolve);
      });
    });

    if (document.fonts?.ready) {
      await document.fonts.ready;
    }

    const customerName = String(selectedCustomer.name || 'Customer')
      .replace(/[^a-z0-9-_]/gi, '-')
      .slice(0, 40);

    await window.html2pdf()
      .set({
        margin: [8, 8, 8, 8],

        filename:
          `CredTrack-Bill-${customerName}-${Date.now()}.pdf`,

        image: {
          type: 'jpeg',
          quality: 0.98
        },

        html2canvas: {
          scale: 2,
          useCORS: true,
          backgroundColor: '#ffffff',
          logging: false,
          scrollX: 0,
          scrollY: 0,
          windowWidth: 900
        },

        jsPDF: {
          unit: 'mm',
          format: 'a4',
          orientation: 'portrait'
        },

        pagebreak: {
          mode: ['css', 'legacy'],
          avoid: ['tr', '.bt-head', '.bt-customer', '.bt-total']
        }
      })
      .from(clone)
      .save();

  } catch (error) {
    console.error('PDF generation failed:', error);
    alert(`PDF generate nahi hui: ${error.message || error}`);

  } finally {
    if (clone?.parentNode) {
      clone.remove();
    }

    generatingPDF = false;
    pdfButton.disabled = false;
    pdfButton.textContent = oldText || '⬇ Download PDF';
  }
}

window.downloadPDF = downloadPDF;

// =====================================
// PRINT BILL
// =====================================

function printBill() {
  if (!validateBill()) return;

  try {
    fillBillTemplate();

    requestAnimationFrame(() => {
      window.print();
    });

  } catch (error) {
    console.error('Print error:', error);
    alert(`Print nahi ho paaya: ${error.message || error}`);
  }
}

window.printBill = printBill;

// =====================================
// INITIAL RENDER
// =====================================

renderItems();
updatePaymentSummary();
