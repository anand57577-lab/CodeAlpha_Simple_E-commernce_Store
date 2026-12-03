document.addEventListener("DOMContentLoaded", async () => {
  await initStorefront();
});

const shopState = {
  search: "",
  categories: [],
  minPrice: "",
  maxPrice: "",
  availability: "",
  sort: "recommended",
  page: 1,
  limit: 12,
  products: [],
  totalPages: 1,
  total: 0,
};

let searchTimer;

async function initStorefront() {
  bindHeader();
  bindFilters();
  await Promise.all([loadProfileAndCart(), loadProducts()]);
}

function bindHeader() {
  const searchForm = document.getElementById("headerSearchForm");
  const searchInput = document.getElementById("headerSearch");
  const clearButton = document.getElementById("headerSearchClear");
  const profileButton = document.getElementById("profileButton");
  const profileDropdown = document.getElementById("profileDropdown");
  const sortSelect = document.getElementById("sortSelect");

  searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    shopState.search = searchInput.value.trim();
    clearButton.hidden = !shopState.search;
    shopState.page = 1;
    loadProducts();
  });
  searchInput.addEventListener("input", () => {
    clearButton.hidden = !searchInput.value;
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      shopState.search = searchInput.value.trim();
      shopState.page = 1;
      loadProducts();
    }, 350);
  });
  clearButton.addEventListener("click", () => {
    searchInput.value = "";
    shopState.search = "";
    clearButton.hidden = true;
    shopState.page = 1;
    loadProducts();
  });
  sortSelect.addEventListener("change", () => {
    shopState.sort = sortSelect.value;
    shopState.page = 1;
    loadProducts();
  });
  profileButton.addEventListener("click", () => {
    const open = profileDropdown.hidden;
    profileDropdown.hidden = !open;
    profileButton.setAttribute("aria-expanded", String(open));
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".profile-menu")) {
      profileDropdown.hidden = true;
      profileButton.setAttribute("aria-expanded", "false");
    }
  });
  document.getElementById("logoutButton").addEventListener("click", async () => {
    try {
      await logoutUser();
    } finally {
      sessionStorage.removeItem("customerLoginVerified");
      sessionStorage.removeItem("adminLoginVerified");
      sessionStorage.removeItem("adminDisplayName");
      sessionStorage.removeItem("adminDisplayEmail");
      window.location.href = "/login.html";
    }
  });
  document.getElementById("loadMore").addEventListener("click", () => {
    shopState.page += 1;
    loadProducts(true);
  });
}

function bindFilters() {
  const sidebar = document.getElementById("filterSidebar");
  const backdrop = document.getElementById("filterBackdrop");
  const openDrawer = () => {
    sidebar.classList.add("is-open");
    backdrop.classList.add("is-open");
    document.body.classList.add("drawer-open");
  };
  const closeDrawer = () => {
    sidebar.classList.remove("is-open");
    backdrop.classList.remove("is-open");
    document.body.classList.remove("drawer-open");
  };
  document.getElementById("filterToggle").addEventListener("click", openDrawer);
  document.getElementById("filterClose").addEventListener("click", closeDrawer);
  backdrop.addEventListener("click", closeDrawer);
  document.getElementById("applyFilters").addEventListener("click", () => {
    readFilterInputs();
    shopState.page = 1;
    loadProducts();
    closeDrawer();
  });
  document.querySelectorAll('input[name="availability"]').forEach((input) => {
    input.addEventListener("change", () => {
      readFilterInputs();
      if (window.matchMedia("(min-width: 900px)").matches) {
        shopState.page = 1;
        loadProducts();
      }
    });
  });
  let priceTimer;
  ["minPrice", "maxPrice"].forEach((id) => {
    document.getElementById(id).addEventListener("input", () => {
      readFilterInputs();
      if (window.matchMedia("(min-width: 900px)").matches) {
        window.clearTimeout(priceTimer);
        priceTimer = window.setTimeout(() => {
          shopState.page = 1;
          loadProducts();
        }, 450);
      }
    });
  });
  document.getElementById("clearFilters").addEventListener("click", clearFilters);
}

function readFilterInputs() {
  shopState.categories = [...document.querySelectorAll('[name="category"]:checked')].map((input) => input.value);
  shopState.minPrice = document.getElementById("minPrice").value;
  shopState.maxPrice = document.getElementById("maxPrice").value;
  shopState.availability = document.querySelector('input[name="availability"]:checked')?.value || "";
  renderActiveFilters();
}

async function clearFilters() {
  shopState.categories = [];
  shopState.minPrice = "";
  shopState.maxPrice = "";
  shopState.availability = "";
  shopState.search = "";
  shopState.page = 1;
  document.getElementById("headerSearch").value = "";
  document.getElementById("headerSearchClear").hidden = true;
  document.getElementById("minPrice").value = "";
  document.getElementById("maxPrice").value = "";
  document.querySelectorAll('[name="category"]').forEach((input) => { input.checked = false; });
  document.querySelector('input[name="availability"][value=""]').checked = true;
  renderActiveFilters();
  await loadProducts();
  document.getElementById("filterSidebar").classList.remove("is-open");
  document.getElementById("filterBackdrop").classList.remove("is-open");
  document.body.classList.remove("drawer-open");
}

async function loadProfileAndCart() {
  const profileName = document.getElementById("profileName");
  const profileFullName = document.getElementById("profileFullName");
  const profileEmail = document.getElementById("profileEmail");
  const profileAvatar = document.getElementById("profileAvatar");
  const profileOrders = document.getElementById("profileOrders");
  const profileAdmin = document.getElementById("profileAdmin");
  const profileSignIn = document.getElementById("profileSignIn");
  const profileRegister = document.getElementById("profileRegister");
  const logoutButton = document.getElementById("logoutButton");

  try {
    const profileResponse = await getCurrentUser();
    const user = profileResponse.data;
    const initials = String(user.name || "U").split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
    profileName.textContent = user.role === "ADMIN" ? "Admin" : user.name;
    profileFullName.textContent = user.name;
    profileEmail.textContent = user.email;
    profileAvatar.textContent = initials;
    profileOrders.hidden = user.role !== "CUSTOMER";
    profileAdmin.hidden = user.role !== "ADMIN";
    profileSignIn.hidden = true;
    profileRegister.hidden = true;
    logoutButton.hidden = false;

    if (user.role === "CUSTOMER") {
      try {
        const cartResponse = await getCart();
        updateCartCount(cartResponse.data?.items || []);
      } catch (error) {
        updateCartCount([]);
        showToast("Your cart could not be loaded. Please try again.", true);
      }
    } else {
      updateCartCount([]);
    }
  } catch (error) {
    profileName.textContent = "Sign in";
    profileFullName.textContent = "Guest";
    profileEmail.textContent = "";
    profileAvatar.textContent = "G";
    profileOrders.hidden = true;
    profileAdmin.hidden = true;
    profileSignIn.hidden = false;
    profileRegister.hidden = false;
    logoutButton.hidden = true;
    updateCartCount([]);
    if (error.status !== 401) {
      showToast("Your account details could not be loaded.", true);
    }
  }
}

async function loadProducts(append = false) {
  const grid = document.getElementById("productGrid");
  const status = document.getElementById("statusMessage");
  if (!append) grid.innerHTML = '<div class="skeleton-card"></div><div class="skeleton-card"></div><div class="skeleton-card"></div><div class="skeleton-card"></div>';
  status.textContent = "Loading products...";

  const params = {
    page: shopState.page,
    limit: shopState.limit,
    sort: shopState.sort,
  };
  if (shopState.search) params.search = shopState.search;
  if (shopState.categories.length) params.category = shopState.categories.join(",");
  if (shopState.minPrice !== "") params.minPrice = shopState.minPrice;
  if (shopState.maxPrice !== "") params.maxPrice = shopState.maxPrice;
  if (shopState.availability) params.availability = shopState.availability;

  try {
    const response = await getProducts(params);
    const products = response.data || [];
    const categories = [...new Set(products.length ? products.map((product) => product.category).filter(Boolean) : [])];
    if (!shopState.categories.length && document.getElementById("categoryFilters").children.length === 0) {
      await populateCategories();
    } else if (categories.length) {
      mergeCategoryFilters(categories);
    }

    shopState.totalPages = response.pagination?.totalPages || 1;
    shopState.total = response.pagination?.total ?? products.length;
    if (!append) shopState.products = products;
    else shopState.products = [...shopState.products, ...products];

    status.textContent = "";
    renderProducts();
    document.getElementById("loadMore").hidden = shopState.page >= shopState.totalPages;
  } catch (error) {
    status.innerHTML = `<div class="error-state"><strong>We couldn't load products.</strong><span>${escapeHTML(error.message)}</span><button type="button" id="retryProducts">Retry</button></div>`;
    grid.innerHTML = "";
    document.getElementById("retryProducts").addEventListener("click", () => loadProducts());
  }
}

async function populateCategories() {
  const response = await getProducts({ page: 1, limit: 50, sort: "recommended" });
  const categories = [...new Set((response.data || []).map((product) => product.category).filter(Boolean))].sort();
  mergeCategoryFilters(categories);
}

function mergeCategoryFilters(categories) {
  const container = document.getElementById("categoryFilters");
  const existing = [...container.querySelectorAll('[name="category"]')].map((input) => input.value);
  const combined = [...new Set([...existing, ...categories])].sort();
  container.innerHTML = combined.map((category) =>
    `<label><input type="checkbox" name="category" value="${escapeHTML(category)}" ${shopState.categories.includes(category) ? "checked" : ""}> ${escapeHTML(category)}</label>`
  ).join("");
  container.querySelectorAll('[name="category"]').forEach((input) => input.addEventListener("change", () => {
    readFilterInputs();
    if (window.matchMedia("(min-width: 900px)").matches) {
      shopState.page = 1;
      loadProducts();
    }
  }));
}

function renderProducts() {
  const grid = document.getElementById("productGrid");
  const count = document.getElementById("productCount");
  const searchSummary = document.getElementById("searchSummary");
  const shownCount = shopState.total || shopState.products.length;
  count.textContent = `${shownCount} ${shownCount === 1 ? "product" : "products"}`;
  searchSummary.textContent = shopState.search ? `Results for "${shopState.search}"` : "";
  renderActiveFilters();

  if (!shopState.products.length) {
    grid.innerHTML = `<div class="empty-state">
      <span aria-hidden="true">⌕</span>
      <h2>No products found.</h2>
      <p>${shopState.search ? `No matches for "${escapeHTML(shopState.search)}". Try clearing search or changing filters.` : "Try changing or clearing your filters."}</p>
      <button type="button" id="emptyClearFilters">Clear filters</button>
    </div>`;
    document.getElementById("emptyClearFilters").addEventListener("click", clearFilters);
    return;
  }
  grid.innerHTML = shopState.products.map(createProductCard).join("");
  grid.querySelectorAll("img[data-fallback]").forEach((image) => {
    image.addEventListener("error", () => { image.src = image.dataset.fallback; }, { once: true });
  });
  grid.querySelectorAll("[data-add-cart]").forEach((button) => {
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await addToCart(button.dataset.addCart, 1);
        await refreshCartCount();
        showToast("Product added to cart");
      } catch (error) {
        showToast(error.message, true);
      } finally {
        button.disabled = false;
      }
    });
  });
  grid.querySelectorAll("[data-buy-now]").forEach((button) => {
    button.addEventListener("click", () => {
      const query = new URLSearchParams({ buyNow: button.dataset.buyNow, quantity: "1" });
      window.location.assign(`/checkout.html?${query}`);
    });
  });
}

function renderActiveFilters() {
  const container = document.getElementById("activeFilters");
  const chips = [];
  if (shopState.search) chips.push(["search", `Search: ${shopState.search}`]);
  shopState.categories.forEach((category) => chips.push(["category", category]));
  if (shopState.minPrice) chips.push(["min", `Min ₹${shopState.minPrice}`]);
  if (shopState.maxPrice) chips.push(["max", `Max ₹${shopState.maxPrice}`]);
  if (shopState.availability) chips.push(["availability", shopState.availability === "in" ? "In stock" : "Out of stock"]);
  container.innerHTML = chips.map(([key, label]) => `<button type="button" data-chip="${escapeHTML(key)}">${escapeHTML(label)} <span>&times;</span></button>`).join("");
  container.querySelectorAll("[data-chip]").forEach((button) => button.addEventListener("click", () => removeActiveFilter(button.dataset.chip)));
}

async function removeActiveFilter(key) {
  if (key === "search") {
    shopState.search = "";
    document.getElementById("headerSearch").value = "";
  } else if (key === "category") {
    shopState.categories = [];
    document.querySelectorAll('[name="category"]').forEach((input) => { input.checked = false; });
  } else if (key === "min") {
    shopState.minPrice = "";
    document.getElementById("minPrice").value = "";
  } else if (key === "max") {
    shopState.maxPrice = "";
    document.getElementById("maxPrice").value = "";
  } else if (key === "availability") {
    shopState.availability = "";
    document.querySelector('input[name="availability"][value=""]').checked = true;
  }
  shopState.page = 1;
  await loadProducts();
}

async function refreshCartCount() {
  const response = await getCart();
  updateCartCount(response.data?.items || []);
}

function updateCartCount(items) {
  const count = items.reduce((total, item) => total + Number(item.quantity || 0), 0);
  document.getElementById("cartCount").textContent = String(count);
}

function showToast(message, isError = false) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.toggle("is-error", isError);
  toast.hidden = false;
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => { toast.hidden = true; }, 2600);
}

function createProductCard(product) {
  const id = encodeURIComponent(product.id);
  const name = escapeHTML(product.name || "Unnamed product");
  const description = escapeHTML(product.description || "");
  const category = escapeHTML(product.category || "Uncategorized");
  const price = Number(product.price || 0).toFixed(2);
  const stock = Number(product.stock || 0);
  const imageUrl = escapeHTML(productImageSource(product.imageUrl));
  return `<article class="shop-card">
    <a class="shop-card__image" href="/product-details.html?id=${id}">
      <img src="${imageUrl}" alt="${name}" loading="lazy" data-fallback="/images/product-placeholder.svg">
    </a>
    <div class="shop-card__body">
      <p class="shop-card__category">${category}</p>
      <h2><a href="/product-details.html?id=${id}">${name}</a></h2>
      <p class="shop-card__description">${description}</p>
      <div class="shop-card__meta">
        <strong>₹${price}</strong>
        <span class="stock ${stock > 0 ? "stock--in" : "stock--out"}">${stock > 0 ? "In stock" : "Out of stock"}</span>
      </div>
      <div class="shop-card__actions">
        <button type="button" data-add-cart="${id}" ${stock < 1 ? "disabled" : ""}>Add to cart</button>
        <button type="button" class="shop-card__buy-now" data-buy-now="${id}" ${stock < 1 ? "disabled" : ""}>Buy now</button>
        <a href="/product-details.html?id=${id}">View details</a>
      </div>
    </div>
  </article>`;
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const replacements = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return replacements[character];
  });
}