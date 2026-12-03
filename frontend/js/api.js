// Relative API URL — works in development and production
const API_BASE_URL = "/api/v1";

// Common API request function
async function apiRequest(endpoint, options = {}) {
  const isFormData = options.body instanceof FormData;
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    credentials: "include",
    headers: isFormData ? (options.headers || {}) : {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const responseText = await response.text();
  let data = {};
  try {
    data = responseText ? JSON.parse(responseText) : {};
  } catch {
    data = {};
  }

  if (!response.ok) {
    if (response.status === 401) {
      window.dispatchEvent(new CustomEvent("auth:required"));
    }
    const message = data.message || (response.status === 429
      ? "Too many attempts. Please try again later."
      : "Something went wrong");
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return data;
}

// Get all products
async function getProducts(params = {}) {
  const query = new URLSearchParams(params).toString();

  return apiRequest(`/products${query ? `?${query}` : ""}`);
}

// Get product details
async function getProductById(id) {
  return apiRequest(`/products/${encodeURIComponent(id)}`);
}

function productImageSource(value) {
  const fallback = "/images/product-placeholder.svg";
  if (typeof value !== "string") return fallback;
  if (value.startsWith("/images/") || value.startsWith("/uploads/")) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : fallback;
  } catch {
    return fallback;
  }
}

async function registerUser(payload) {
  return apiRequest("/auth/register", { method: "POST", body: JSON.stringify(payload) });
}

async function loginUser(payload) {
  return apiRequest("/auth/login", { method: "POST", body: JSON.stringify(payload) });
}

async function logoutUser() {
  return apiRequest("/auth/logout", { method: "POST", body: "{}" });
}

async function getCurrentUser() {
  return apiRequest("/auth/me");
}

async function getCart() {
  return apiRequest("/cart");
}

async function addCartItem(productId, quantity = 1) {
  return apiRequest("/cart/items", { method: "POST", body: JSON.stringify({ productId, quantity }) });
}

async function updateCartItem(itemId, quantity) {
  return apiRequest(`/cart/items/${encodeURIComponent(itemId)}`, { method: "PATCH", body: JSON.stringify({ quantity }) });
}

async function removeCartItem(itemId) {
  return apiRequest(`/cart/items/${encodeURIComponent(itemId)}`, { method: "DELETE" });
}

async function clearCart() {
  return apiRequest("/cart", { method: "DELETE" });
}

async function getAddresses() {
  return apiRequest("/addresses");
}

async function createAddress(payload) {
  return apiRequest("/addresses", { method: "POST", body: JSON.stringify(payload) });
}

async function updateAddress(addressId, payload) {
  return apiRequest(`/addresses/${encodeURIComponent(addressId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

async function deleteAddress(addressId) {
  return apiRequest(`/addresses/${encodeURIComponent(addressId)}`, { method: "DELETE" });
}

async function checkout(payload) {
  return apiRequest("/orders/checkout", { method: "POST", body: JSON.stringify(payload) });
}

async function getOrders() {
  return apiRequest("/orders");
}

async function adminRequest(endpoint, options = {}) {
  return apiRequest(`/admin${endpoint}`, options);
}