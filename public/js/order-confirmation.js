/* ============================================================
   Dar Al Ghuraba Books — Order Confirmation Logic
   ============================================================ */

document.addEventListener('DOMContentLoaded', () => {
  initConfirmation();
});

async function initConfirmation() {
  const container = document.getElementById('conf-card-content');
  if (!container) return;

  const params = new URLSearchParams(window.location.search);
  const orderId = params.get('orderId');

  if (!orderId) {
    container.innerHTML = `
      <div style="text-align: center; padding: 40px 20px;">
        <h2 style="color: var(--text-primary); font-family: 'Cinzel', serif;">No Order Specified</h2>
        <p style="color: var(--text-secondary); margin: 12px 0 24px;">Please check the link or return to the bookstore.</p>
        <a href="/catalog.html" class="btn-action btn-primary-action" style="display: inline-flex;">Return to Store</a>
      </div>
    `;
    return;
  }

  try {
    const order = await fetchOrderDetails(orderId);
    renderConfirmationDetails(order);

    // If Safepay webhook arrives a moment after redirect, re-check briefly
    if (order.paymentMethod === 'safepay' && order.paymentStatus === 'pending') {
      let attempts = 0;
      const pollInterval = setInterval(async () => {
        attempts += 1;
        try {
          const refreshed = await fetchOrderDetails(orderId);
          if (refreshed.paymentStatus !== 'pending' || attempts >= 4) {
            clearInterval(pollInterval);
            renderConfirmationDetails(refreshed);
          }
        } catch {
          clearInterval(pollInterval);
        }
      }, 2500);
    }
  } catch (err) {
    console.error('Order fetch error:', err);
    container.innerHTML = `
      <div style="text-align: center; padding: 40px 20px;">
        <h2 style="color: #E74C3C; font-family: 'Cinzel', serif;">Order Not Found</h2>
        <p style="color: var(--text-secondary); margin: 12px 0 24px;">
          We couldn't load details for order <strong>${escapeHtml(orderId)}</strong>.<br>
          If you have placed an order, please reach out to us with your Order ID on WhatsApp.
        </p>
        <a href="/catalog.html" class="btn-action btn-primary-action" style="display: inline-flex;">Return to Store</a>
      </div>
    `;
  }
}

async function fetchOrderDetails(orderId) {
  const res = await fetch(`/api/checkout/order/${encodeURIComponent(orderId)}`);
  const json = await res.json();

  if (!json.success || !json.data) {
    throw new Error(json.message || 'Order could not be retrieved.');
  }

  return json.data;
}

function renderConfirmationDetails(order) {
  const isPaid = order.paymentStatus === 'paid';
  const isFailed = order.paymentStatus === 'failed';

  const paymentMethodLabels = {
    safepay: 'Visa / Mastercard (Safepay)',
    jazzcash: 'JazzCash',
    easypaisa: 'Easypaisa',
    cod: 'Cash on Delivery (COD)',
    whatsapp: 'Direct WhatsApp Confirmation',
  };
  const paymentLabel = paymentMethodLabels[order.paymentMethod] || order.paymentMethod;

  // Update Hero Section
  const iconEl = document.querySelector('.conf-icon-circle');
  const titleEl = document.querySelector('.conf-title');
  const subtitleEl = document.querySelector('.conf-subtitle');
  const badgeEl = document.getElementById('order-id-badge');

  if (iconEl) iconEl.textContent = isPaid ? '✓' : isFailed ? '!' : '📦';
  if (titleEl) {
    titleEl.textContent = isPaid
      ? 'Payment Successful & Order Confirmed!'
      : isFailed
        ? 'Payment Not Completed'
        : 'JazakAllah Khair! Order Received';
  }
  if (subtitleEl) {
    subtitleEl.innerHTML = isPaid
      ? `Thank you for your purchase. A confirmation receipt has been sent to <strong>${escapeHtml(order.customer?.email || '')}</strong>.`
      : isFailed
        ? `Your payment for this order was not completed. Please contact us on WhatsApp or try checking out again.`
        : `Your order has been received and is now being processed. Confirmation details have been sent to <strong>${escapeHtml(order.customer?.email || '')}</strong>.`;
  }
  if (badgeEl) {
    badgeEl.innerHTML = `Order ID: <span>${escapeHtml(order.orderId)}</span> <button type="button" id="btn-copy-order-id" style="margin-left: 8px; padding: 2px 8px; border-radius: 5px; border: 1px solid var(--border-subtle); background: var(--bg-secondary); color: var(--text-primary); font-size: 0.78rem; cursor: pointer;">Copy</button>`;
    document.getElementById('btn-copy-order-id')?.addEventListener('click', () => copyOrderId(order.orderId));
  }

  // Update Status Card
  const payStatusEl = document.getElementById('status-payment');
  const orderStatusEl = document.getElementById('status-order');
  const methodEl = document.getElementById('status-method');

  if (payStatusEl) {
    const badgeClass = isPaid ? 'paid' : isFailed ? 'failed' : 'pending';
    const label = String(order.paymentStatus || 'pending').toUpperCase();
    payStatusEl.innerHTML = `<span class="status-badge ${badgeClass}">${escapeHtml(label)}</span>`;
  }
  if (orderStatusEl) {
    orderStatusEl.textContent = String(order.orderStatus || 'pending').replace(/^\w/, (c) => c.toUpperCase());
  }
  if (methodEl) {
    methodEl.textContent = paymentLabel;
  }

  // Populate Items Table
  const tbody = document.getElementById('conf-items-tbody');
  if (tbody) {
    tbody.innerHTML = (order.items || [])
      .map((item) => {
        const unitPrice = Number(item.price ?? item.priceAtPurchase ?? 0);
        const qty = Number(item.quantity || 1);
        const lineTotal = unitPrice * qty;
        return `
          <tr>
            <td>${escapeHtml(item.title)}</td>
            <td style="text-align: center;">${qty}</td>
            <td style="text-align: right;">Rs. ${lineTotal.toLocaleString()}</td>
          </tr>
        `;
      })
      .join('');
  }

  // Totals
  const subtotalEl = document.getElementById('conf-subtotal');
  const shippingEl = document.getElementById('conf-shipping');
  const totalEl = document.getElementById('conf-total');

  if (subtotalEl) subtotalEl.textContent = `Rs. ${(order.subtotal || 0).toLocaleString()}`;
  if (shippingEl) shippingEl.textContent = `Rs. ${(order.shippingCost || 0).toLocaleString()}`;
  if (totalEl) totalEl.textContent = `Rs. ${(order.totalAmount || 0).toLocaleString()}`;

  // Update WhatsApp link with Order ID
  const waLink = document.getElementById('conf-whatsapp-link');
  if (waLink) {
    const msg = encodeURIComponent(`Assalamu Alaikum, I am inquiring about my Order ${order.orderId}`);
    waLink.href = `https://wa.me/923708998986?text=${msg}`;
  }
}

function copyOrderId(id) {
  if (!navigator.clipboard) return;
  navigator.clipboard.writeText(id).then(() => {
    const btn = document.getElementById('btn-copy-order-id');
    if (btn) {
      btn.textContent = 'Copied!';
      setTimeout(() => {
        btn.textContent = 'Copy';
      }, 2000);
    }
  });
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
