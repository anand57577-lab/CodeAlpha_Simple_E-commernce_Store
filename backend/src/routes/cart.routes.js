const express = require("express");
const prisma = require("../config/prisma");

const router = express.Router();

async function getCartRecord(userId) {
  return prisma.cart.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
}

router.get("/", async (req, res, next) => {
  try {
    const cart = await prisma.cart.findUnique({
      where: { userId: req.user.id },
      include: { items: { include: { product: true }, orderBy: { createdAt: "asc" } } },
    });
    const items = cart?.items || [];
    const total = items.reduce((sum, item) => sum + Number(item.product.price) * item.quantity, 0);
    res.json({ success: true, data: { items, total } });
  } catch (error) {
    next(error);
  }
});

router.post("/items", async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    const productId = String(body.productId || "");
    const quantity = Number(body.quantity);
    if (!productId || !Number.isInteger(quantity) || quantity < 1) {
      return res.status(400).json({ success: false, message: "Valid product and quantity are required" });
    }
    const product = await prisma.product.findFirst({ where: { id: productId, isActive: true } });
    if (!product) return res.status(404).json({ success: false, message: "Product not found" });
    if (quantity > product.stock) return res.status(400).json({ success: false, message: "Requested quantity exceeds stock" });

    const cart = await getCartRecord(req.user.id);
    const existing = await prisma.cartItem.findUnique({
      where: { cartId_productId: { cartId: cart.id, productId } },
    });
    const newQuantity = (existing?.quantity || 0) + quantity;
    if (newQuantity > product.stock) return res.status(400).json({ success: false, message: "Requested quantity exceeds stock" });

    await prisma.cartItem.upsert({
      where: { cartId_productId: { cartId: cart.id, productId } },
      create: { cartId: cart.id, productId, quantity },
      update: { quantity: newQuantity },
    });
    res.status(200).json({ success: true, message: "Added to cart" });
  } catch (error) {
    next(error);
  }
});

router.patch("/items/:itemId", async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    const quantity = Number(body.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
      return res.status(400).json({ success: false, message: "Quantity must be at least 1" });
    }
    const item = await prisma.cartItem.findFirst({
      where: { id: req.params.itemId, cart: { userId: req.user.id } },
      include: { product: true },
    });
    if (!item) return res.status(404).json({ success: false, message: "Cart item not found" });
    if (quantity > item.product.stock) return res.status(400).json({ success: false, message: "Requested quantity exceeds stock" });
    await prisma.cartItem.update({ where: { id: item.id }, data: { quantity } });
    res.json({ success: true, message: "Cart updated" });
  } catch (error) {
    next(error);
  }
});

router.delete("/items/:itemId", async (req, res, next) => {
  try {
    const item = await prisma.cartItem.findFirst({ where: { id: req.params.itemId, cart: { userId: req.user.id } } });
    if (!item) return res.status(404).json({ success: false, message: "Cart item not found" });
    await prisma.cartItem.delete({ where: { id: item.id } });
    res.json({ success: true, message: "Item removed" });
  } catch (error) {
    next(error);
  }
});

router.delete("/", async (req, res, next) => {
  try {
    await prisma.cart.deleteMany({ where: { userId: req.user.id } });
    res.json({ success: true, message: "Cart cleared" });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
