document.addEventListener("DOMContentLoaded", async () => {
  if (window.authReady && !(await window.authReady)) return;

  const checkoutForm = document.getElementById("checkoutForm");
  const addressForm = document.getElementById("addressForm");
  const checkoutStatus = document.getElementById("checkoutStatus");
  const addressStatus = document.getElementById("addressStatus");
  const addressSelect = document.getElementById("addressSelect");
  const selectedAddressSummary = document.getElementById("selectedAddressSummary");
  const editAddressButton = document.getElementById("editAddressButton");
  const deleteAddressButton = document.getElementById("deleteAddressButton");
  const saveAddressButton = document.getElementById("saveAddressButton");
  const buyNowParams = new URLSearchParams(window.location.search);
  const buyNowProductId = buyNowParams.get("buyNow");
  const buyNowQuantity = Number(buyNowParams.get("quantity") || 1);
  let directItem = null;
  let addresses = [];
  let editingAddressId = "";
  let submitting = false;

  document.getElementById("newAddressButton").addEventListener("click", () => openAddressForm());
  document.getElementById("cancelAddressButton").addEventListener("click", closeAddressForm);
  addressSelect.addEventListener("change", renderSelectedAddress);
  editAddressButton.addEventListener("click", () => {
    const address = selectedAddress();
    if (address) openAddressForm(address);
  });
  deleteAddressButton.addEventListener("click", async () => {
    const address = selectedAddress();
    if (!address || !window.confirm("Delete this saved delivery address?")) return;
    deleteAddressButton.disabled = true;
    try {
      await deleteAddress(address.id);
      addresses = addresses.filter((entry) => entry.id !== address.id);
      renderAddresses();
      addressStatus.textContent = "Address deleted.";
    } catch (error) {
      addressStatus.textContent = error.message;
      deleteAddressButton.disabled = false;
    }
  });

  addressForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!addressForm.reportValidity()) return;
    saveAddressButton.disabled = true;
    addressStatus.textContent = "Saving address...";
    const payload = Object.fromEntries(new FormData(addressForm));
    try {
      const response = editingAddressId
        ? await updateAddress(editingAddressId, payload)
        : await createAddress(payload);
      const saved = response.data;
      const existingIndex = addresses.findIndex((address) => address.id === saved.id);
      if (existingIndex < 0) addresses.unshift(saved);
      else addresses[existingIndex] = saved;
      addressSelect.value = saved.id;
      renderAddresses();
      closeAddressForm();
      addressStatus.textContent = "Address saved.";
    } catch (error) {
      addressStatus.textContent = error.message;
    } finally {
      saveAddressButton.disabled = false;
    }
  });

  checkoutForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submitting) return;
    if (!selectedAddress()) {
      checkoutStatus.textContent = "Add or select a delivery address before placing your order.";
      return;
    }
    submitting = true;
    const placeOrderButton = document.getElementById("placeOrderButton");
    placeOrderButton.disabled = true;
    checkoutStatus.textContent = "Placing your order...";
    try {
      const payload = {
        addressId: addressSelect.value,
        orderNotes: document.getElementById("orderNotes").value.trim(),
        idempotencyKey: crypto.randomUUID(),
      };
      if (directItem) payload.items = [directItem];
      const response = await checkout(payload);
      checkoutStatus.textContent = `Order confirmed. Order ID: ${response.data.id}`;
      window.setTimeout(() => { window.location.href = "/orders.html"; }, 1200);
    } catch (error) {
      checkoutStatus.textContent = error.message;
      submitting = false;
      placeOrderButton.disabled = false;
    }
  });

  try {
    const [checkoutSource, addressResponse] = await Promise.all([
      buyNowProductId ? getProductById(buyNowProductId) : getCart(),
      getAddresses(),
    ]);
    addresses = addressResponse.data || [];
    renderAddresses();
    let items;
    let total;
    if (buyNowProductId) {
      const product = checkoutSource.data;
      if (!Number.isInteger(buyNowQuantity) || buyNowQuantity < 1 ||
          buyNowQuantity > Number(product.stock) || Number(product.stock) < 1) {
        throw new Error("The selected product quantity is unavailable. Return to the product page and try again.");
      }
      directItem = { productId: product.id, quantity: buyNowQuantity };
      items = [{ product, quantity: buyNowQuantity }];
      total = Number(product.price) * buyNowQuantity;
    } else {
      items = checkoutSource.data.items || [];
      total = Number(checkoutSource.data.total || 0);
    }
    if (!items.length) {
      checkoutStatus.textContent = "Your cart is empty. Add products before checking out.";
      document.getElementById("placeOrderButton").disabled = true;
    }
    document.getElementById("orderSummary").innerHTML = items.map((item) =>
      `<p>${escapeHTML(item.product.name)} × ${item.quantity} — ₹${(Number(item.product.price) * item.quantity).toFixed(2)}</p>`
    ).join("") + `<h3>Total: ₹${total.toFixed(2)}</h3>`;
    if (!addresses.length) openAddressForm();
  } catch (error) {
    checkoutStatus.textContent = `Could not load checkout: ${error.message}`;
    document.getElementById("placeOrderButton").disabled = true;
  }

  function selectedAddress() {
    return addresses.find((address) => address.id === addressSelect.value);
  }

  function renderAddresses() {
    const selectedId = addressSelect.value;
    addressSelect.innerHTML = '<option value="">Select a saved address</option>' +
      addresses.map((address) => `<option value="${escapeHTML(address.id)}">${escapeHTML(address.recipientName)} — ${escapeHTML(address.city)}, ${escapeHTML(address.state)} (${escapeHTML(address.postalCode)})</option>`).join("");
    if (addresses.some((address) => address.id === selectedId)) {
      addressSelect.value = selectedId;
    } else if (addresses.length) {
      addressSelect.value = addresses[0].id;
    }
    renderSelectedAddress();
  }

  function renderSelectedAddress() {
    const address = selectedAddress();
    selectedAddressSummary.textContent = address
      ? [address.recipientName, address.phone, address.address, address.landmark, `${address.city}, ${address.state} ${address.postalCode}`].filter(Boolean).join(" · ")
      : "Choose a saved address, or add a new one.";
    editAddressButton.disabled = !address;
    deleteAddressButton.disabled = !address;
  }

  function openAddressForm(address = null) {
    editingAddressId = address?.id || "";
    addressForm.reset();
    document.getElementById("addressFormHeading").textContent = address ? "Edit delivery address" : "Add delivery address";
    saveAddressButton.textContent = address ? "Update address" : "Save address";
    if (address) {
      for (const [field, value] of Object.entries(address)) {
        if (addressForm.elements[field]) addressForm.elements[field].value = value || "";
      }
    }
    addressForm.hidden = false;
    addressStatus.textContent = "";
  }

  function closeAddressForm() {
    addressForm.hidden = true;
    editingAddressId = "";
  }
});

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}
