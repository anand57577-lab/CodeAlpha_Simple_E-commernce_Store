const express = require("express");
const prisma = require("../config/prisma");

const router = express.Router();
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function formatShippingAddress(address, orderNotes = "") {
  return [
    address.recipientName,
    address.phone,
    address.address,
    address.landmark,
    address.city,
    address.state,
    address.postalCode,
    orderNotes,
  ].filter(Boolean).join("\n");
}

router.post("/checkout", async (req, res, next) => {
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return res.status(400).json({ success: false, message: "Checkout details are required" });
  }
  const idempotencyKey = String(body.idempotencyKey || "").trim();
  try {
    if (!uuidPattern.test(String(body.addressId || ""))) {
      return res.status(400).json({ success: false, message: "Select a valid delivery address" });
    }
    if (!uuidPattern.test(idempotencyKey)) {
      return res.status(400).json({ success: false, message: "A valid idempotency key is required" });
    }
    if (body.orderNotes !== undefined && typeof body.orderNotes !== "string") {
      return res.status(400).json({ success: false, message: "Delivery notes must be text" });
    }
    if (body.items !== undefined &&
        (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 50)) {
      return res.status(400).json({ success: false, message: "Checkout items must contain between 1 and 50 products" });
    }
    const orderNotes = String(body.orderNotes || "").trim();
    if (orderNotes.length > 500) {
      return res.status(400).json({ success: false, message: "Order notes must be 500 characters or fewer" });
    }

    const existing = await prisma.order.findUnique({ where: { idempotencyKey } });
    if (existing) {
      if (existing.userId !== req.user.id) return res.status(403).json({ success: false, message: "Forbidden" });
      return res.status(200).json({ success: true, data: existing, duplicate: true });
    }

    const address = await prisma.address.findFirst({
      where: { id: body.addressId, userId: req.user.id },
      select: {
        recipientName: true,
        phone: true,
        address: true,
        city: true,
        state: true,
        postalCode: true,
        landmark: true,
      },
    });
    if (!address) return res.status(404).json({ success: false, message: "Delivery address not found" });
    const shippingAddress = formatShippingAddress(address, orderNotes);

    const order = await prisma.$transaction(async (tx) => {
      let cart = null;
      let checkoutItems;
      if (body.items !== undefined) {
        const requestedItems = body.items.map((item) => ({
          productId: String(item?.productId || ""),
          quantity: Number(item?.quantity),
        }));
        const ids = requestedItems.map((item) => item.productId);
        if (requestedItems.some((item) => !uuidPattern.test(item.productId) ||
            !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100) ||
            new Set(ids).size !== ids.length) {
          throw Object.assign(new Error("Checkout contains an invalid product or quantity"), { status: 400 });
        }
        const products = await tx.product.findMany({
          where: { id: { in: ids }, isActive: true },
        });
        const productsById = new Map(products.map((product) => [product.id, product]));
        checkoutItems = requestedItems.map((item) => {
          const product = productsById.get(item.productId);
          if (!product) {
            throw Object.assign(new Error("A selected product is no longer available"), { status: 400 });
          }
          return { ...item, product };
        });
      } else {
        cart = await tx.cart.findUnique({
          where: { userId: req.user.id },
          include: { items: { include: { product: true } } },
        });
        if (!cart?.items.length) throw Object.assign(new Error("Your cart is empty"), { status: 400 });
        checkoutItems = cart.items;
      }

      let totalCents = 0;
      const orderItems = [];
      for (const item of checkoutItems) {
        const unitPrice = Number(item.product.price);
        if (!item.product.isActive || !Number.isFinite(unitPrice) || unitPrice < 0 ||
            !Number.isInteger(item.quantity) || item.quantity < 1) {
          throw Object.assign(new Error(`A cart item is invalid or unavailable: ${item.product.name}`), { status: 400 });
        }

        const stockReservation = await tx.product.updateMany({
          where: {
            id: item.productId,
            isActive: true,
            stock: { gte: item.quantity },
          },
          data: { stock: { decrement: item.quantity } },
        });
        if (stockReservation.count !== 1) {
          throw Object.assign(new Error(`Insufficient stock for ${item.product.name}`), { status: 400 });
        }

        const unitPriceCents = Math.round(unitPrice * 100);
        const subtotalCents = unitPriceCents * item.quantity;
        totalCents += subtotalCents;
        orderItems.push({
          productId: item.product.id,
          productName: item.product.name,
          quantity: item.quantity,
          unitPrice: item.product.price,
          subtotal: (subtotalCents / 100).toFixed(2),
        });
      }

      const created = await tx.order.create({
        data: {
          userId: req.user.id,
          totalAmount: (totalCents / 100).toFixed(2),
          shippingAddress,
          addressSnapshot: { ...address },
          paymentMethod: "COD",
          paymentStatus: "PENDING",
          orderStatus: "PROCESSING",
          idempotencyKey,
          items: { create: orderItems },
        },
        include: { items: true },
      });

      if (cart) await tx.cart.delete({ where: { id: cart.id } });
      return created;
    });

    res.status(201).json({ success: true, message: "Order placed successfully", data: order });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ success: false, message: error.message });
    if (error.code === "P2002" && idempotencyKey) {
      const existing = await prisma.order.findUnique({ where: { idempotencyKey } });
      if (existing?.userId === req.user.id) {
        return res.status(200).json({ success: true, data: existing, duplicate: true });
      }
    }
    next(error);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const orders = await prisma.order.findMany({
      where: { userId: req.user.id },
      include: { items: true },
      orderBy: { createdAt: "desc" },
    });
    res.json({ success: true, data: orders });
  } catch (error) {
    next(error);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const order = await prisma.order.findFirst({
      where: { id: req.params.id, userId: req.user.id },
      include: { items: true },
    });
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });
    res.json({ success: true, data: order });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
