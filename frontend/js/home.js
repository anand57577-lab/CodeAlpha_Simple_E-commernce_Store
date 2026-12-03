document.addEventListener("DOMContentLoaded", loadFeaturedProducts);

async function loadFeaturedProducts() {
  const status = document.getElementById("statusMessage");
  const grid = document.getElementById("featuredGrid");

  try {
    const response = await getProducts({ page: 1, limit: 4, sort: "recommended" });
    const products = response.data || [];
    if (!products.length) {
      status.textContent = "No products are available right now.";
      return;
    }

    grid.innerHTML = products.map((product) => {
      const id = encodeURIComponent(product.id);
      const name = escapeHTML(product.name || "Unnamed product");
      const category = escapeHTML(product.category || "Uncategorized");
      const image = escapeHTML(productImageSource(product.imageUrl));
      const price = Number(product.price || 0).toFixed(2);
      return `<article class="shop-card">
        <a class="shop-card__image" href="/product-details.html?id=${id}">
          <img src="${image}" alt="${name}" loading="lazy" data-fallback="/images/product-placeholder.svg">
        </a>
        <div class="shop-card__body">
          <p class="shop-card__category">${category}</p>
          <h2><a href="/product-details.html?id=${id}">${name}</a></h2>
          <div class="shop-card__meta"><strong>₹${price}</strong></div>
          <a href="/product-details.html?id=${id}">View details</a>
        </div>
      </article>`;
    }).join("");

    grid.querySelectorAll("img[data-fallback]").forEach((image) => {
      image.addEventListener("error", () => { image.src = image.dataset.fallback; }, { once: true });
    });
  } catch {
    status.textContent = "Featured products are temporarily unavailable.";
  }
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
