document.addEventListener("DOMContentLoaded", async () => {
  if (window.authReady && !(await window.authReady)) return;
  await loadOrdersPage();
});

async function loadOrdersPage() {
  const status = document.getElementById("ordersStatus");
  const list = document.getElementById("ordersList");
  status.textContent = "Loading your orders...";
  list.innerHTML = "";

  try {
    const response = await getOrders();
    const orders = response.data || [];
    if (!orders.length) {
      status.innerHTML = `<div class="orders-empty">
        <span class="orders-empty__icon" aria-hidden="true">▤</span>
        <h2>No orders yet</h2>
        <p>Your purchases will appear here after you place an order.</p>
        <a class="button" href="/products.html">Continue shopping</a>
      </div>`;
      return;
    }

    status.textContent = "";
    list.innerHTML = orders.map(renderOrder).join("");
  } catch (error) {
    status.innerHTML = `<div class="orders-error">
      <h2>We couldn't load your orders</h2>
      <p>${escapeHTML(error.message)}</p>
      <button type="button" id="retryOrders">Try again</button>
    </div>`;
    document.getElementById("retryOrders").addEventListener("click", loadOrdersPage);
  }
}

function renderOrder(order) {
  const status = String(order.orderStatus || "PROCESSING").toUpperCase();
  const statusLabels = {
    PROCESSING: "Processing",
    SHIPPED: "Shipped",
    DELIVERED: "Delivered",
    CANCELLED: "Cancelled",
  };
  const items = (order.items || []).map((item) => `
    <li class="order-product">
      <span>
        <a class="order-product__link" href="/product-details.html?id=${encodeURIComponent(item.productId)}">${escapeHTML(item.productName)}</a>
        <small>Quantity: ${Number(item.quantity)}</small>
      </span>
      <strong>₹${Number(item.subtotal).toFixed(2)}</strong>
    </li>`).join("");

  return `<article class="order-card">
    <header class="order-card__header">
      <div class="order-card__reference">
        <p>Order ID</p>
        <h2>${escapeHTML(order.id)}</h2>
      </div>
      <span class="order-status-badge order-status-badge--${escapeHTML(status.toLowerCase())}">${escapeHTML(statusLabels[status] || status)}</span>
    </header>
    <div class="order-card__summary">
      <div><span>Order date</span><strong>${escapeHTML(new Date(order.createdAt).toLocaleString())}</strong></div>
      <div><span>Total</span><strong>₹${Number(order.totalAmount).toFixed(2)}</strong></div>
      <div><span>Payment</span><strong>${escapeHTML(order.paymentMethod)} · ${escapeHTML(order.paymentStatus)}</strong></div>
    </div>
    <details class="order-card__details">
      <summary>View order details</summary>
      <section>
        <h3>Products</h3>
        ${items ? `<ul class="order-products">${items}</ul>` : `<p>No item details available.</p>`}
      </section>
      <section>
        <h3>Delivery address</h3>
        <pre>${escapeHTML(order.shippingAddress || "No delivery address recorded.")}</pre>
      </section>
    </details>
  </article>`;
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}
