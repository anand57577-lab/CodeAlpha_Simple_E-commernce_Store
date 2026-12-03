document.addEventListener("DOMContentLoaded", initAdmin);

const adminState = { view: "overview" };

async function initAdmin() {
  try {
    const response = await getCurrentUser();
    if (response.data.role !== "ADMIN") {
      sessionStorage.removeItem("adminLoginVerified");
      sessionStorage.removeItem("adminDisplayName");
      sessionStorage.removeItem("adminDisplayEmail");
      window.location.href = response.data.role === "CUSTOMER" ? "/products.html" : "/admin-login.html";
      return;
    }
    const user = response.data;
    document.getElementById("adminName").textContent = user.name;
    document.getElementById("adminEmail").textContent = user.email;
    document.getElementById("adminAvatar").textContent = initials(user.name);
    sessionStorage.setItem("adminLoginVerified", "true");
    sessionStorage.setItem("adminDisplayName", user.name);
    sessionStorage.setItem("adminDisplayEmail", user.email);
  } catch {
    sessionStorage.removeItem("adminLoginVerified");
    sessionStorage.removeItem("adminDisplayName");
    sessionStorage.removeItem("adminDisplayEmail");
    window.location.href = "/admin-login.html";
    return;
  }

  window.addEventListener("auth:required", () => {
    sessionStorage.removeItem("adminLoginVerified");
    sessionStorage.removeItem("adminDisplayName");
    sessionStorage.removeItem("adminDisplayEmail");
    window.location.href = "/admin-login.html";
  });
  bindLayout();
  bindProductDialog();
  bindDetailDialog();
  await loadOverview();
}

function bindLayout() {
  const sidebar = document.getElementById("adminSidebar");
  const backdrop = document.getElementById("adminBackdrop");
  const close = () => {
    sidebar.classList.remove("is-open");
    backdrop.classList.remove("is-open");
  };
  document.getElementById("adminMenu").addEventListener("click", () => {
    sidebar.classList.add("is-open");
    backdrop.classList.add("is-open");
  });
  document.getElementById("sidebarClose").addEventListener("click", close);
  backdrop.addEventListener("click", close);

  document.querySelectorAll("[data-view]").forEach((button) => button.addEventListener("click", () => {
    switchView(button.dataset.view);
    close();
  }));

  document.getElementById("adminLogout").addEventListener("click", async () => {
    try {
      await logoutUser();
    } finally {
      sessionStorage.removeItem("customerLoginVerified");
      sessionStorage.removeItem("adminLoginVerified");
      sessionStorage.removeItem("adminDisplayName");
      sessionStorage.removeItem("adminDisplayEmail");
      window.location.href = "/admin-login.html";
    }
  });
}

function switchView(view) {
  adminState.view = view;
  document.querySelectorAll(".admin-view").forEach((section) => { section.hidden = true; });
  document.querySelectorAll("[data-view]").forEach((button) => button.classList.toggle("is-active", button.dataset.view === view));
  const labels = { overview: "Dashboard Overview", products: "Products", orders: "Orders", customers: "Customers" };
  document.getElementById("adminPageTitle").textContent = labels[view];
  document.getElementById(`${view}View`).hidden = false;
  if (view === "overview") loadOverview();
  if (view === "products") loadProducts();
  if (view === "orders") loadOrders();
  if (view === "customers") loadCustomers();
}

function bindDetailDialog() {
  const dialog = document.getElementById("detailDialog");
  document.getElementById("detailDialogClose").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
}

async function loadOverview() {
  const view = document.getElementById("overviewView");
  view.innerHTML = loadingMarkup();
  try {
    const response = await adminRequest("/dashboard");
    const data = response.data;
    view.innerHTML = `
      <div class="admin-page-heading"><div><p>Store performance</p><h1>Dashboard overview</h1></div></div>
      <div class="admin-stat-grid">
        ${statCard("Total products", data.totalProducts)}
        ${statCard("Total customers", data.totalCustomers)}
        ${statCard("Total orders", data.totalOrders)}
        ${statCard("Pending orders", data.pendingOrders)}
        ${statCard("Completed orders", data.completedOrders)}
        ${statCard("Paid sales", `₹${Number(data.totalSales).toFixed(2)}`)}
      </div>
      <div class="admin-content-grid">
        <section class="admin-panel">
          <div class="admin-panel__header"><div><p>Latest activity</p><h2>Recent orders</h2></div></div>
          ${recentOrdersTable(data.recentOrders)}
        </section>
        <section class="admin-panel admin-low-stock">
          <div class="admin-panel__header"><div><p>Inventory</p><h2>Low stock</h2></div></div>
          ${lowStockList(data.lowStock)}
        </section>
      </div>`;
    view.querySelectorAll("[data-view-order]").forEach((button) => {
      button.addEventListener("click", () => openDetail("order", button.dataset.viewOrder));
    });
  } catch (error) {
    view.innerHTML = errorMarkup(error.message, loadOverview);
  }
}

function bindProductDialog() {
    const dialog = document.getElementById("productDialog");
    const form = document.getElementById("productForm");
    document.getElementById("productDialogClose").addEventListener("click", () => dialog.close());
    document.getElementById("productCancel").addEventListener("click", () => dialog.close());
    document.getElementById("productImage").addEventListener("change", (event) => {
      const file = event.target.files[0];
      const preview = document.getElementById("productImagePreview");
      if (!file) { preview.hidden = true; return; }
      preview.src = URL.createObjectURL(file);
      preview.hidden = false;
    });
    dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
    form.addEventListener("submit", saveProduct);
  }

  async function loadProducts() {
    const view = document.getElementById("productsView");
    view.innerHTML = `<div class="admin-page-heading"><div><p>Catalog</p><h1>Products</h1></div><button type="button" class="admin-button" id="addProduct">Add product</button></div>
      <div class="admin-toolbar"><input id="productSearch" type="search" placeholder="Search products"><select id="productSort"><option value="newest">Newest</option><option value="name">Name A-Z</option><option value="price-asc">Price low-high</option><option value="price-desc">Price high-low</option></select></div>
      <div class="admin-panel" id="productTableWrap">${loadingMarkup()}</div>`;
    document.getElementById("addProduct").addEventListener("click", () => openProductDialog());
    let timer;
    document.getElementById("productSearch").addEventListener("input", (event) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => fetchProducts(event.target.value), 350);
    });
    document.getElementById("productSort").addEventListener("change", (event) => fetchProducts(document.getElementById("productSearch").value, event.target.value));
    await fetchProducts();
  }

  async function fetchProducts(search = "", sort = "newest") {
    const wrap = document.getElementById("productTableWrap");
    if (!wrap) return;
    wrap.innerHTML = loadingMarkup();
    try {
      const params = new URLSearchParams({ page: "1", limit: "50", sort });
      if (search) params.set("search", search);
      const response = await adminRequest(`/products?${params}`);
      wrap.innerHTML = productTable(response.data);
      bindProductTableActions();
    } catch (error) {
      wrap.innerHTML = errorMarkup(error.message, () => fetchProducts(search, sort));
    }
  }

  function bindProductTableActions() {
    document.querySelectorAll("[data-edit-product]").forEach((button) => button.addEventListener("click", () => openProductDialog(button.dataset.editProduct)));
    document.querySelectorAll("[data-delete-product]").forEach((button) => button.addEventListener("click", async () => {
      if (!window.confirm("Deactivate or delete this product? Existing order history will be preserved.")) return;
      try {
        await adminRequest(`/products/${encodeURIComponent(button.dataset.deleteProduct)}`, { method: "DELETE" });
        await fetchProducts(document.getElementById("productSearch")?.value || "");
      } catch (error) {
        document.getElementById("adminStatus").textContent = error.message;
      }
    }));
    document.querySelectorAll("[data-view-product]").forEach((button) => button.addEventListener("click", () => openDetail("product", button.dataset.viewProduct)));
  }

  async function openProductDialog(id) {
    const dialog = document.getElementById("productDialog");
    const form = document.getElementById("productForm");
    form.reset();
    document.getElementById("productId").value = id || "";
    document.getElementById("productDialogTitle").textContent = id ? "Edit product" : "Add product";
    document.getElementById("productImagePreview").hidden = true;
    document.getElementById("productFormStatus").textContent = "";
    if (id) {
      try {
        const response = await adminRequest(`/products/${encodeURIComponent(id)}`);
        const product = response.data;
        document.getElementById("productName").value = product.name || "";
        document.getElementById("productCategory").value = product.category || "";
        document.getElementById("productDescription").value = product.description || "";
        document.getElementById("productPrice").value = Number(product.price);
        document.getElementById("productStock").value = product.stock;
        document.getElementById("productActive").value = product.isActive ? "true" : "false";
        if (product.imageUrl) {
          const preview = document.getElementById("productImagePreview");
          preview.src = productImageSource(product.imageUrl);
          preview.onerror = () => {
            preview.onerror = null;
            preview.src = "/images/product-placeholder.svg";
          };
          preview.hidden = false;
        }
      } catch (error) {
        document.getElementById("productFormStatus").textContent = error.message;
      }
    }
    dialog.showModal();
  }

  async function saveProduct(event) {
    event.preventDefault();
    const form = document.getElementById("productForm");
    const status = document.getElementById("productFormStatus");
    const save = document.getElementById("productSave");
    save.disabled = true;
    status.textContent = "Saving product...";
    const id = document.getElementById("productId").value;
    const formData = new FormData(form);
    try {
      await apiRequest(`/admin/products${id ? `/${encodeURIComponent(id)}` : ""}`, {
        method: id ? "PATCH" : "POST",
        body: formData,
        headers: {},
      });
      status.textContent = "Product saved successfully.";
      save.disabled = false;
      document.getElementById("productDialog").close();
      await fetchProducts(document.getElementById("productSearch")?.value || "");
    } catch (error) {
      status.textContent = error.message;
      save.disabled = false;
    }
  }

  async function loadOrders() {
    const view = document.getElementById("ordersView");
    view.innerHTML = `<div class="admin-page-heading"><div><p>Sales</p><h1>Orders</h1></div></div>
      <div class="admin-toolbar"><input id="orderSearch" type="search" placeholder="Search order or customer"><select id="orderStatusFilter"><option value="">All order statuses</option><option>PROCESSING</option><option>SHIPPED</option><option>DELIVERED</option><option>CANCELLED</option></select></div>
      <div class="admin-panel" id="orderTableWrap">${loadingMarkup()}</div>`;
    let timer;
    document.getElementById("orderSearch").addEventListener("input", (event) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => fetchOrders(event.target.value, document.getElementById("orderStatusFilter").value), 350);
    });
    document.getElementById("orderStatusFilter").addEventListener("change", (event) => fetchOrders(document.getElementById("orderSearch").value, event.target.value));
    await fetchOrders();
  }

  async function fetchOrders(search = "", orderStatus = "") {
    const wrap = document.getElementById("orderTableWrap");
    wrap.innerHTML = loadingMarkup();
    try {
      const params = new URLSearchParams({ page: "1", limit: "50" });
      if (search) params.set("search", search);
      if (orderStatus) params.set("orderStatus", orderStatus);
      const response = await adminRequest(`/orders?${params}`);
      wrap.innerHTML = orderTable(response.data);
      wrap.querySelectorAll("[data-view-order]").forEach((button) => button.addEventListener("click", () => openDetail("order", button.dataset.viewOrder)));
    } catch (error) {
      wrap.innerHTML = errorMarkup(error.message, () => fetchOrders(search, orderStatus));
    }
  }

  async function loadCustomers() {
    const view = document.getElementById("customersView");
    view.innerHTML = `<div class="admin-page-heading"><div><p>Accounts</p><h1>Customers</h1></div></div>
      <div class="admin-toolbar"><input id="customerSearch" type="search" placeholder="Search name or email"></div>
      <div class="admin-panel" id="customerTableWrap">${loadingMarkup()}</div>`;
    let timer;
    document.getElementById("customerSearch").addEventListener("input", (event) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => fetchCustomers(event.target.value), 350);
    });
    await fetchCustomers();
  }

  async function fetchCustomers(search = "") {
    const wrap = document.getElementById("customerTableWrap");
    wrap.innerHTML = loadingMarkup();
    try {
      const params = new URLSearchParams({ page: "1", limit: "50" });
      if (search) params.set("search", search);
      const response = await adminRequest(`/customers?${params}`);
      wrap.innerHTML = customerTable(response.data);
      wrap.querySelectorAll("[data-view-customer]").forEach((button) => button.addEventListener("click", () => openDetail("customer", button.dataset.viewCustomer)));
      wrap.querySelectorAll("[data-deactivate-customer]").forEach((button) => button.addEventListener("click", async () => {
        if (!window.confirm("Deactivate this customer account? Their order and financial history will be preserved.")) return;
        button.disabled = true;
        try {
          await adminRequest(`/customers/${encodeURIComponent(button.dataset.deactivateCustomer)}/deactivate`, {
            method: "POST",
            body: "{}",
          });
          document.getElementById("adminStatus").textContent = "Customer account deactivated; order history preserved.";
          await fetchCustomers(search);
        } catch (error) {
          document.getElementById("adminStatus").textContent = error.message;
          button.disabled = false;
        }
      }));
    } catch (error) {
      wrap.innerHTML = errorMarkup(error.message, () => fetchCustomers(search));
    }
}

async function openDetail(type, id) {
      const dialog = document.getElementById("detailDialog");
      const title = document.getElementById("detailDialogTitle");
      const content = document.getElementById("detailDialogContent");
      content.innerHTML = loadingMarkup();
      dialog.showModal();
      try {
        if (type === "product") {
          const response = await adminRequest(`/products/${encodeURIComponent(id)}`);
          const product = response.data;
          title.textContent = product.name;
          content.innerHTML = `<div class="admin-detail-grid">
            ${product.imageUrl ? `<img class="admin-detail-image" src="${escapeHTML(productImageSource(product.imageUrl))}" alt="${escapeHTML(product.name)}">` : ""}
            <div><p><strong>Category:</strong> ${escapeHTML(product.category)}</p><p><strong>Price:</strong> ₹${Number(product.price).toFixed(2)}</p><p><strong>Stock:</strong> ${product.stock}</p><p><strong>Status:</strong> ${product.isActive ? "Active" : "Inactive"}</p><p>${escapeHTML(product.description)}</p></div>
          </div>`;
        } else if (type === "order") {
          const response = await adminRequest(`/orders/${encodeURIComponent(id)}`);
          const order = response.data;
          title.textContent = `Order ${order.id}`;
          content.innerHTML = orderDetailMarkup(order);
          const statusSelect = document.getElementById("detailOrderStatus");
          if (statusSelect) statusSelect.addEventListener("change", async () => {
            const nextStatus = statusSelect.value;
            if (!window.confirm(`Change order status to ${nextStatus}?`)) {
              statusSelect.value = order.orderStatus;
              return;
            }
            statusSelect.disabled = true;
            try {
              await adminRequest(`/orders/${encodeURIComponent(order.id)}/status`, {
                method: "PATCH",
                body: JSON.stringify({ orderStatus: nextStatus }),
              });
              order.orderStatus = nextStatus;
              document.getElementById("detailStatus").textContent = `Order status updated to ${nextStatus}. Payment status is unchanged.`;
              await fetchOrders(document.getElementById("orderSearch")?.value || "", document.getElementById("orderStatusFilter")?.value || "");
            } catch (error) {
              document.getElementById("detailStatus").textContent = error.message;
              statusSelect.value = order.orderStatus;
            } finally {
              statusSelect.disabled = false;
            }
          });
        } else if (type === "customer") {
          const response = await adminRequest(`/customers/${encodeURIComponent(id)}`);
          const customer = response.data;
          title.textContent = customer.name;
          content.innerHTML = customerDetailMarkup(customer);
          content.querySelectorAll("[data-open-order]").forEach((button) => button.addEventListener("click", () => openDetail("order", button.dataset.openOrder)));
          const deactivateButton = content.querySelector("[data-deactivate-customer]");
          if (deactivateButton) deactivateButton.addEventListener("click", async () => {
            if (!window.confirm("Deactivate this customer account? Their order and financial history will be preserved.")) return;
            deactivateButton.disabled = true;
            try {
              await adminRequest(`/customers/${encodeURIComponent(customer.id)}/deactivate`, {
                method: "POST",
                body: "{}",
              });
              dialog.close();
              document.getElementById("adminStatus").textContent = "Customer account deactivated; order history preserved.";
              await fetchCustomers(document.getElementById("customerSearch")?.value || "");
            } catch (error) {
              document.getElementById("customerActionStatus").textContent = error.message;
              deactivateButton.disabled = false;
            }
          });
        }
      } catch (error) {
        content.innerHTML = errorMarkup(error.message);
      }
    }

    function statCard(label, value) {
      return `<article class="admin-stat"><span>${escapeHTML(label)}</span><strong>${escapeHTML(String(value))}</strong></article>`;
    }

    function loadingMarkup() {
      return `<div class="admin-loading"><span></span><p>Loading data...</p></div>`;
    }

    function errorMarkup(message, retry) {
      const retryButton = retry ? `<button type="button" class="admin-button admin-button--secondary" data-admin-retry>Retry</button>` : "";
      const html = `<div class="admin-error"><strong>Unable to load data</strong><p>${escapeHTML(message)}</p>${retryButton}</div>`;
      if (retry) window.setTimeout(() => {
        document.querySelectorAll("[data-admin-retry]").forEach((button) => button.onclick = retry);
      });
      return html;
    }

    function recentOrdersTable(orders) {
      if (!orders?.length) return `<div class="admin-empty">No orders yet.</div>`;
      return `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Total</th><th>Payment</th><th>Status</th><th>Delivery address</th><th></th></tr></thead><tbody>${orders.map((order) =>
        `<tr><td>${escapeHTML(order.id)}</td><td>${escapeHTML(order.user?.name || "Unknown")}</td><td>${formatDate(order.createdAt)}</td><td>₹${Number(order.totalAmount).toFixed(2)}</td><td>${escapeHTML(order.paymentStatus)}</td><td><span class="admin-status-badge">${escapeHTML(order.orderStatus)}</span></td><td class="admin-address-cell">${escapeHTML(String(order.shippingAddress || "").split("\n").slice(0, 3).join(", "))}</td><td><button type="button" class="admin-link-button" data-view-order="${escapeHTML(order.id)}">View</button></td></tr>`
      ).join("")}</tbody></table></div>`;
    }

    function lowStockList(products) {
      if (!products?.length) return `<div class="admin-empty">No low-stock products.</div>`;
      return `<div class="admin-low-list">${products.map((product) =>
        `<div><span>${escapeHTML(product.name)}</span><strong>${product.stock} left</strong></div>`
      ).join("")}</div>`;
    }

    function productTable(products) {
      if (!products?.length) return `<div class="admin-empty">No products found.</div>`;
      return `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead><tbody>${products.map((product) =>
        `<tr><td><strong>${escapeHTML(product.name)}</strong></td><td>${escapeHTML(product.category)}</td><td>₹${Number(product.price).toFixed(2)}</td><td>${product.stock}</td><td><span class="admin-status-badge ${product.isActive ? "is-active" : "is-muted"}">${product.isActive ? "Active" : "Inactive"}</span></td><td class="admin-row-actions"><button type="button" class="admin-link-button" data-view-product="${escapeHTML(product.id)}">View</button><button type="button" class="admin-link-button" data-edit-product="${escapeHTML(product.id)}">Edit</button><button type="button" class="admin-link-button is-danger" data-delete-product="${escapeHTML(product.id)}">Delete</button></td></tr>`
      ).join("")}</tbody></table></div>`;
    }

    function orderTable(orders) {
      if (!orders?.length) return `<div class="admin-empty">No orders found.</div>`;
      return `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Total</th><th>Payment status</th><th>Order status</th><th>Delivery address</th><th></th></tr></thead><tbody>${orders.map((order) =>
        `<tr><td>${escapeHTML(order.id)}</td><td><strong>${escapeHTML(order.user?.name || "Unknown")}</strong><span class="admin-cell-secondary">${escapeHTML(order.user?.email || "")}</span><span class="admin-cell-secondary">${escapeHTML(order.user?.phone || "")}</span></td><td>${formatDate(order.createdAt)}</td><td>₹${Number(order.totalAmount).toFixed(2)}</td><td>${escapeHTML(order.paymentStatus)}</td><td><span class="admin-status-badge">${escapeHTML(order.orderStatus)}</span></td><td class="admin-address-cell">${escapeHTML(String(order.shippingAddress || "").split("\n").slice(0, 3).join(", "))}</td><td><button type="button" class="admin-link-button" data-view-order="${escapeHTML(order.id)}">View</button></td></tr>`
      ).join("")}</tbody></table></div>`;
    }

    function customerTable(customers) {
      if (!customers?.length) return `<div class="admin-empty">No customers found.</div>`;
      return `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Customer</th><th>Email</th><th>Status</th><th>Registered</th><th>Orders</th><th>Total value</th><th></th></tr></thead><tbody>${customers.map((customer) =>
        `<tr><td><strong>${escapeHTML(customer.name)}</strong></td><td>${escapeHTML(customer.email)}</td><td><span class="admin-status-badge ${customer.isActive ? "is-active" : "is-muted"}">${customer.isActive ? "Active" : "Deactivated"}</span></td><td>${formatDate(customer.createdAt)}</td><td>${customer.orderCount}</td><td>₹${Number(customer.totalOrderValue).toFixed(2)}</td><td class="admin-row-actions"><button type="button" class="admin-link-button" data-view-customer="${escapeHTML(customer.id)}">View</button>${customer.isActive ? `<button type="button" class="admin-link-button is-danger" data-deactivate-customer="${escapeHTML(customer.id)}">Deactivate</button>` : ""}</td></tr>`
      ).join("")}</tbody></table></div>`;
    }

    function orderDetailMarkup(order) {
      const options = ["PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"].map((status) =>
        `<option value="${status}" ${order.orderStatus === status ? "selected" : ""}>${status}</option>`
      ).join("");
      return `<div class="admin-detail-sections">
        <section><h3>Customer</h3><p><strong>${escapeHTML(order.user.name)}</strong></p><p>${escapeHTML(order.user.email)}</p><p>${escapeHTML(order.user.phone || "No phone")}</p></section>
        <section><h3>Order</h3><p><strong>Date:</strong> ${formatDate(order.createdAt)}</p><p><strong>Payment:</strong> ${escapeHTML(order.paymentMethod)}</p><p><strong>Payment status:</strong> ${escapeHTML(order.paymentStatus)}</p><label>Order status<select id="detailOrderStatus">${options}</select></label><p id="detailStatus" role="status"></p></section>
        <section class="admin-detail-full"><h3>Delivery address</h3><pre>${escapeHTML(order.shippingAddress)}</pre></section>
        <section class="admin-detail-full"><h3>Items</h3><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Product</th><th>Quantity</th><th>Unit price</th><th>Subtotal</th></tr></thead><tbody>${order.items.map((item) =>
          `<tr><td>${escapeHTML(item.productName)}</td><td>${item.quantity}</td><td>₹${Number(item.unitPrice).toFixed(2)}</td><td>₹${Number(item.subtotal).toFixed(2)}</td></tr>`
        ).join("")}</tbody></table></div><p class="admin-detail-total">Total: ₹${Number(order.totalAmount).toFixed(2)}</p></section>
      </div>`;
    }

    function customerDetailMarkup(customer) {
      return `<div class="admin-detail-sections">
        <section><h3>Customer information</h3><p><strong>${escapeHTML(customer.name)}</strong></p><p>${escapeHTML(customer.email)}</p><p>${escapeHTML(customer.phone || "No phone")}</p><p>Registered ${formatDate(customer.createdAt)}</p><p><strong>Account:</strong> ${customer.isActive ? "Active" : "Deactivated"}</p>${customer.isActive ? `<button type="button" class="admin-link-button is-danger" data-deactivate-customer>Deactivate account</button>` : ""}<p id="customerActionStatus" role="status"></p></section>
        <section><h3>Summary</h3><p><strong>Orders:</strong> ${customer.orderCount}</p><p><strong>Total value:</strong> ₹${Number(customer.totalOrderValue).toFixed(2)}</p></section>
        <section class="admin-detail-full"><h3>Saved delivery locations</h3>${customer.addresses?.length ? customer.addresses.map((address) =>
          `<article class="admin-address-card"><p><strong>${escapeHTML(address.recipientName)}</strong> · ${escapeHTML(address.phone)}</p><p>${escapeHTML(address.address)}</p><p>${escapeHTML([address.landmark, address.city, address.state, address.postalCode].filter(Boolean).join(", "))}</p></article>`
        ).join("") : `<div class="admin-empty">No saved delivery locations.</div>`}</section>
        <section class="admin-detail-full"><h3>Order history</h3>${customer.orders?.length ? `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Order</th><th>Date</th><th>Total</th><th>Status</th><th></th></tr></thead><tbody>${customer.orders.map((order) =>
          `<tr><td>${escapeHTML(order.id.slice(0, 8))}</td><td>${formatDate(order.createdAt)}</td><td>₹${Number(order.totalAmount).toFixed(2)}</td><td>${escapeHTML(order.orderStatus)}</td><td><button type="button" class="admin-link-button" data-open-order="${escapeHTML(order.id)}">Open</button></td></tr>`
        ).join("")}</tbody></table></div>` : `<div class="admin-empty">No orders.</div>`}</section>
      </div>`;
    }

function initials(name) {
  return String(name || "A").split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}

function formatDate(value) {
  return new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}
