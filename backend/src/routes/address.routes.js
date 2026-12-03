const express = require("express");
const prisma = require("../config/prisma");

const router = express.Router();
const addressFields = [
  "recipientName",
  "phone",
  "address",
  "city",
  "state",
  "postalCode",
  "landmark",
];
const requiredFields = addressFields.filter((field) => field !== "landmark");
const addressIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validateAddress(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Delivery address data is required" };
  }
  if (addressFields.some((field) => body[field] !== undefined && typeof body[field] !== "string")) {
    return { error: "Delivery address fields must be text" };
  }
  const values = {};
  for (const field of addressFields) {
    values[field] = String(body[field] || "").trim();
  }
  if (requiredFields.some((field) => !values[field])) {
    return { error: "Complete all required delivery address fields" };
  }
  if (values.recipientName.length < 2 || values.address.length < 5 ||
      values.city.length < 2 || values.state.length < 2) {
    return { error: "Enter a valid recipient name, street address, city, and state" };
  }
  const limits = {
    recipientName: 100,
    phone: 24,
    address: 300,
    city: 100,
    state: 100,
    postalCode: 16,
    landmark: 150,
  };
  if (Object.entries(limits).some(([field, max]) => values[field].length > max)) {
    return { error: "One or more delivery address fields are too long" };
  }
  const phoneDigits = values.phone.replace(/\D/g, "").length;
  if (!/^\+?[\d\s().-]+$/.test(values.phone) || phoneDigits < 7 || phoneDigits > 15) {
    return { error: "Enter a valid phone number" };
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9 -]{1,14}[A-Za-z0-9]$/.test(values.postalCode)) {
    return { error: "Enter a valid postal code" };
  }
  return { values };
}

router.get("/", async (req, res, next) => {
  try {
    const addresses = await prisma.address.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: "desc" },
    });
    res.json({ success: true, data: addresses });
  } catch (error) {
    next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const { values, error } = validateAddress(req.body);
    if (error) return res.status(400).json({ success: false, message: error });
    const address = await prisma.address.create({
      data: { ...values, userId: req.user.id },
    });
    res.status(201).json({ success: true, data: address });
  } catch (error) {
    next(error);
  }
});

router.patch("/:id", async (req, res, next) => {
  try {
    if (!addressIdPattern.test(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid address ID" });
    }
    const { values, error } = validateAddress(req.body);
    if (error) return res.status(400).json({ success: false, message: error });
    const result = await prisma.address.updateMany({
      where: { id: req.params.id, userId: req.user.id },
      data: values,
    });
    if (!result.count) return res.status(404).json({ success: false, message: "Address not found" });
    const address = await prisma.address.findUnique({ where: { id: req.params.id } });
    res.json({ success: true, data: address });
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    if (!addressIdPattern.test(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid address ID" });
    }
    const result = await prisma.address.deleteMany({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!result.count) return res.status(404).json({ success: false, message: "Address not found" });
    res.json({ success: true, message: "Address deleted" });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
