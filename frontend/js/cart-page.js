document.addEventListener("DOMContentLoaded", async () => {
  if (window.authReady && !(await window.authReady)) return;
  const status = document.getElementById("cartStatus");
  document.getElementById("clearCartButton").addEventListener("click", async () => {
    try {
      await clearCart();
      await loadCartPage();
    } catch (error) {
      status.textContent = error.message;
    }
  });
  await loadCartPage();
});

async function loadCartPage() {
  const itemsElement = document.getElementById("cartItems");
  const status = document.getElementById("cartStatus");
  const totalElement = document.getElementById("cartTotal");
  const checkoutButton = document.getElementById("checkoutButton");
  status.textContent = "Loading your cart...";
  try {
    const response = await getCart();
    const items = response.data?.items || [];
    if (!items.length) {
      itemsElement.innerHTML = "";
      status.textContent = "Your cart is empty.";
      totalElement.textContent = "Total: ₹0.00";
      checkoutButton.hidden = true;
      return;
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
    itemsElement.innerHTML = items.map((item) => {
      const price = Number(item.product.price);
      return `<article class="cart-item">
        <h3>${escapeHTML(item.product.name)}</h3>
        <p>Price: ₹${price.toFixed(2)}</p>
        <div>
          <button type="button" data-action="decrease" data-id="${item.id}" ${item.quantity <= 1 ? "disabled" : ""}>-</button>
          <span>${item.quantity}</span>
          <button type="button" data-action="increase" data-id="${item.id}">+</button>
          <button type="button" data-action="remove" data-id="${item.id}">Remove</button>
        </div>
        <p>Subtotal: ₹${(price * item.quantity).toFixed(2)}</p>
      </article>`;
    }).join("");
    totalElement.textContent = `Total: ₹${Number(response.data.total).toFixed(2)}`;
    checkoutButton.hidden = false;
    status.textContent = "";
    itemsElement.querySelectorAll("button").forEach((button) => button.addEventListener("click", async () => {
      const item = items.find((entry) => entry.id === button.dataset.id);
      try {
        if (button.dataset.action === "remove") await removeCartItem(item.id);
        if (button.dataset.action === "increase") await updateCartItem(item.id, item.quantity + 1);
        if (button.dataset.action === "decrease") await updateCartItem(item.id, item.quantity - 1);
        await loadCartPage();
      } catch (error) {
        status.textContent = error.message;
      }
    }));
  } catch (error) {
    status.textContent = `Could not load your cart: ${error.message}`;
  }
}