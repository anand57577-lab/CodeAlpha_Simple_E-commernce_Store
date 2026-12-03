document.addEventListener("DOMContentLoaded", async () => {
  if (window.authReady && !(await window.authReady)) return;
  await loadProductDetails();
});

async function loadProductDetails() {
  const status = document.getElementById("detailsStatus");
  const details = document.getElementById("productDetails");

  const productId = new URLSearchParams(window.location.search).get("id");

  if (!productId) {
    status.textContent = "No product was selected.";
    return;
  }

  try {
    const response = await getProductById(productId);

    // Supports a direct product object or common API response wrappers.
    const product =
      response?.product ??
      response?.data?.product ??
      response?.data ??
      response;

    if (!product || !product.id) {
      status.textContent = "Product not found.";
      return;
    }

    const quantityInput = document.getElementById("quantity");
    const cartMessage = document.getElementById("cartMessage");
    const addButton = document.getElementById("addToCartButton");
    const buyButton = document.getElementById("buyNowButton");
    const stock = Number(product.stock ?? 0);
    quantityInput.max = String(stock);
    addButton.disabled = stock < 1;
    buyButton.disabled = stock < 1;

    function selectedQuantity() {
      const quantity = Number(quantityInput.value);
      if (!Number.isInteger(quantity) || quantity < 1) {
        cartMessage.textContent = "Enter a valid quantity.";
        return null;
      }
      if (quantity > stock) {
        cartMessage.textContent = "Requested quantity exceeds available stock.";
        return null;
      }
      return quantity;
    }

    addButton.addEventListener("click", async () => {
      const quantity = selectedQuantity();
      if (quantity === null) return;
      addButton.disabled = true;
      cartMessage.textContent = "Adding to cart...";
      try {
        await addToCart(product.id, quantity);
        cartMessage.textContent = "Product added to your cart.";
      } catch (error) {
        cartMessage.textContent = error.message;
      } finally {
        addButton.disabled = stock < 1;
      }
    });

    buyButton.addEventListener("click", () => {
      const quantity = selectedQuantity();
      if (quantity === null) return;
      const query = new URLSearchParams({ buyNow: product.id, quantity: String(quantity) });
      window.location.assign(`/checkout.html?${query}`);
    });

    document.getElementById("productName").textContent =
      product.name ?? "Unnamed product";

    document.getElementById("productCategory").textContent =
      product.category ?? "";

    document.getElementById("productPrice").textContent =
      `₹${Number(product.price ?? 0).toFixed(2)}`;

    document.getElementById("productDescription").textContent =
      product.description ?? "No description available.";

    const image = document.getElementById("productImage");
    image.src = productImageSource(product.imageUrl);
    image.alt = product.name ?? "Product image";
    image.onerror = () => {
      image.onerror = null;
      image.src = "/images/product-placeholder.svg";
    };
    const stockMessage = document.getElementById("productStock");
    stockMessage.textContent = stock > 0
      ? `${stock} available`
      : "Currently out of stock";
    stockMessage.classList.toggle("is-unavailable", stock < 1);

    details.hidden = false;
    status.textContent = "";
  } catch (error) {
    status.textContent = "Could not load this product. Please try again.";
  }
}