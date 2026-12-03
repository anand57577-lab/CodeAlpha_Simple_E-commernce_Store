const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const prisma = require("../config/prisma");
const { uploadDirectory } = require("../config/storage");
const { requireAuth, requireAdmin } = require("../middleware/auth.middleware");

const router = express.Router();
router.use(requireAuth, requireAdmin);

const imageExtensions = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
};
fs.mkdirSync(uploadDirectory, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination(req, file, callback) {
      callback(null, uploadDirectory);
    },
    filename(req, file, callback) {
      const extension = imageExtensions[file.mimetype][0];
      callback(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${extension}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, callback) {
    const acceptedExtensions = imageExtensions[file.mimetype];
    const extension = path.extname(file.originalname).toLowerCase();
    if (!acceptedExtensions || !acceptedExtensions.includes(extension)) {
      const error = new Error("Upload a JPG, PNG, or WebP image with a matching file extension");
      error.status = 400;
      return callback(error);
    }
    callback(null, true);
  },
});

async function verifyUploadedImage(req, res, next) {
  if (!req.file) return next();

  let handle;
  try {
    handle = await fs.promises.open(req.file.path, "r");
    const header = Buffer.alloc(12);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    const isValid = req.file.mimetype === "image/jpeg"
      ? bytesRead >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff
      : req.file.mimetype === "image/png"
        ? bytesRead >= 8 && header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
        : bytesRead >= 12 && header.toString("ascii", 0, 4) === "RIFF" &&
          header.toString("ascii", 8, 12) === "WEBP";
    await handle.close();
    handle = null;
    if (!isValid) {
      await fs.promises.unlink(req.file.path);
      return res.status(400).json({ success: false, message: "The uploaded file is not a valid image" });
    }
    return next();
  } catch (error) {
    if (handle) await handle.close();
    try {
      await fs.promises.unlink(req.file.path);
    } catch (cleanupError) {
      if (cleanupError.code !== "ENOENT") return next(cleanupError);
    }
    return next(error);
  }
}

router.get("/dashboard", async (req, res, next) => {
  try {
    const [productCount, customerCount, orderCount, pendingCount, completedCount, lowStock, recentOrders, sales] =
      await Promise.all([
        prisma.product.count(),
        prisma.user.count({ where: { role: "CUSTOMER", isActive: true } }),
        prisma.order.count(),
        prisma.order.count({ where: { orderStatus: "PROCESSING" } }),
        prisma.order.count({ where: { orderStatus: "DELIVERED" } }),
        prisma.product.findMany({ where: { stock: { lte: 10 }, isActive: true }, orderBy: { stock: "asc" }, take: 10 }),
        prisma.order.findMany({
          include: { user: { select: { name: true, email: true, phone: true } } },
          orderBy: { createdAt: "desc" },
          take: 8,
        }),
        prisma.order.aggregate({
          where: { paymentStatus: "PAID", orderStatus: { not: "CANCELLED" } },
          _sum: { totalAmount: true },
        }),
      ]);
    res.json({
      success: true,
      data: {
        totalProducts: productCount,
        totalCustomers: customerCount,
        totalOrders: orderCount,
        pendingOrders: pendingCount,
        completedOrders: completedCount,
        totalSales: Number(sales._sum.totalAmount || 0),
        lowStock,
        recentOrders,
      },
    });
  } catch (error) {
    next(error);
  }
});

router.get("/products", async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 12)));
    const search = String(req.query.search || "").trim();
    const category = String(req.query.category || "").trim();
    const where = {};
    if (search) where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ];
    if (category) where.category = category;
    const [items, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy: req.query.sort === "name" ? { name: "asc" } :
          req.query.sort === "price-asc" ? { price: "asc" } :
          req.query.sort === "price-desc" ? { price: "desc" } : { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.product.count({ where }),
    ]);
    res.json({ success: true, data: items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) {
    next(error);
  }
});

router.post("/products", upload.single("image"), verifyUploadedImage, async (req, res, next) => {
  try {
    const { name, description, category, price, stock, isActive = "true" } = req.body;
    if (!String(name || "").trim() || !String(description || "").trim() || !String(category || "").trim()) {
      if (req.file) fs.unlinkSync(req.file.path);
      return res.status(400).json({ success: false, message: "Name, description, and category are required" });
    }
    const numericPrice = Number(price);
    const numericStock = Number(stock);
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      if (req.file) fs.unlinkSync(req.file.path);
      return res.status(400).json({ success: false, message: "Enter a valid price" });
    }
    if (!Number.isInteger(numericStock) || numericStock < 0) {
      if (req.file) fs.unlinkSync(req.file.path);
      return res.status(400).json({ success: false, message: "Enter a valid stock quantity" });
    }
    const imageUrl = req.file ? `/uploads/${req.file.filename}` : "/images/product-placeholder.svg";
    const product = await prisma.product.create({
      data: {
        name: String(name).trim(),
        description: String(description).trim(),
        category: String(category).trim(),
        price: numericPrice,
        stock: numericStock,
        imageUrl,
        isActive: isActive !== "false",
      },
    });
    res.status(201).json({ success: true, data: product });
  } catch (error) {
    if (req.file) fs.unlinkSync(req.file.path);
    next(error);
  }
});

router.get("/products/:id", async (req, res, next) => {
  try {
    const product = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!product) return res.status(404).json({ success: false, message: "Product not found" });
    res.json({ success: true, data: product });
  } catch (error) {
    next(error);
  }
});

router.patch("/products/:id", upload.single("image"), verifyUploadedImage, async (req, res, next) => {
  try {
    const existing = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      if (req.file) fs.unlinkSync(req.file.path);
      return res.status(404).json({ success: false, message: "Product not found" });
    }
    const data = {};
    if (req.body.name !== undefined) data.name = String(req.body.name).trim();
    if (req.body.description !== undefined) data.description = String(req.body.description).trim();
    if (req.body.category !== undefined) data.category = String(req.body.category).trim();
    if (req.body.price !== undefined) {
      const value = Number(req.body.price);
      if (!Number.isFinite(value) || value < 0) {
        if (req.file) fs.unlinkSync(req.file.path);
        return res.status(400).json({ success: false, message: "Enter a valid price" });
      }
      data.price = value;
    }
    if (req.body.stock !== undefined) {
      const value = Number(req.body.stock);
      if (!Number.isInteger(value) || value < 0) {
        if (req.file) fs.unlinkSync(req.file.path);
        return res.status(400).json({ success: false, message: "Enter a valid stock quantity" });
      }
      data.stock = value;
    }
    if (req.body.isActive !== undefined) data.isActive = req.body.isActive !== "false";
    if (req.file) data.imageUrl = `/uploads/${req.file.filename}`;
    const product = await prisma.product.update({ where: { id: req.params.id }, data });
    res.json({ success: true, data: product });
  } catch (error) {
    if (req.file) fs.unlinkSync(req.file.path);
    next(error);
  }
});

router.delete("/products/:id", async (req, res, next) => {
  try {
    const references = await prisma.orderItem.count({ where: { productId: req.params.id } });
    if (references > 0) {
      await prisma.product.update({ where: { id: req.params.id }, data: { isActive: false } });
      return res.json({ success: true, message: "Product deactivated because it belongs to existing order history", data: { deactivated: true } });
    }
    await prisma.product.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: "Product deleted" });
  } catch (error) {
    next(error);
  }
});

router.get("/orders", async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 12)));
    const search = String(req.query.search || "").trim();
    const orderStatus = String(req.query.orderStatus || "").trim();
    const paymentStatus = String(req.query.paymentStatus || "").trim();
    const where = {};
    if (orderStatus) where.orderStatus = orderStatus;
    if (paymentStatus) where.paymentStatus = paymentStatus;
    if (search) {
      where.OR = [
        { user: { is: { name: { contains: search, mode: "insensitive" } } } },
        { user: { is: { email: { contains: search, mode: "insensitive" } } } },
      ];
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(search)) {
        where.OR.unshift({ id: { equals: search } });
      }
    }
    const [items, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true, phone: true } },
          items: true,
        },
        orderBy: { createdAt: req.query.sort === "oldest" ? "asc" : "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.order.count({ where }),
    ]);
    res.json({ success: true, data: items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) {
    next(error);
  }
});

router.get("/orders/:id", async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true, createdAt: true } },
        items: true,
      },
    });
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });
    res.json({ success: true, data: order });
  } catch (error) {
    next(error);
  }
});

router.patch("/orders/:id/status", async (req, res, next) => {
  try {
    const allowed = ["PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"];
    const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    const orderStatus = String(body.orderStatus || "").trim().toUpperCase();
    if (!allowed.includes(orderStatus)) {
      return res.status(400).json({ success: false, message: "Invalid order status" });
    }
    const existing = await prisma.order.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: "Order not found" });
    if (existing.orderStatus === "DELIVERED" && orderStatus !== "DELIVERED") {
      return res.status(400).json({ success: false, message: "Delivered orders cannot be changed" });
    }
    if (existing.orderStatus === "CANCELLED" && orderStatus !== "CANCELLED") {
      return res.status(400).json({ success: false, message: "Cancelled orders cannot be reopened" });
    }
    const order = await prisma.order.update({ where: { id: req.params.id }, data: { orderStatus } });
    res.json({ success: true, data: order });
  } catch (error) {
    next(error);
  }
});

router.get("/customers", async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 12)));
    const search = String(req.query.search || "").trim();
    const where = { role: "CUSTOMER" };
    if (search) where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
    ];
    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          isActive: true,
          createdAt: true,
          orders: { select: { id: true, totalAmount: true, createdAt: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.user.count({ where }),
    ]);
    const data = users.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      isActive: user.isActive,
      createdAt: user.createdAt,
      orderCount: user.orders.length,
      totalOrderValue: user.orders.reduce((sum, order) => sum + Number(order.totalAmount), 0),
    }));
    res.json({ success: true, data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) {
    next(error);
  }
});

router.get("/customers/:id", async (req, res, next) => {
  try {
    const user = await prisma.user.findFirst({
      where: { id: req.params.id, role: "CUSTOMER" },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        isActive: true,
        createdAt: true,
        addresses: {
          orderBy: { createdAt: "desc" },
        },
        orders: {
          include: { items: true },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!user) return res.status(404).json({ success: false, message: "Customer not found" });
    res.json({
      success: true,
      data: {
        ...user,
        orderCount: user.orders.length,
        totalOrderValue: user.orders.reduce((sum, order) => sum + Number(order.totalAmount), 0),
      },
    });
  } catch (error) {
    next(error);
  }
});

router.post("/customers/:id/deactivate", async (req, res, next) => {
  try {
    if (req.params.id === req.user.id) {
      return res.status(400).json({ success: false, message: "You cannot deactivate your own admin account" });
    }
    const customer = await prisma.user.findFirst({
      where: { id: req.params.id, role: "CUSTOMER" },
      select: { id: true, isActive: true },
    });
    if (!customer) return res.status(404).json({ success: false, message: "Customer not found" });
    if (!customer.isActive) {
      return res.status(409).json({ success: false, message: "Customer account is already deactivated" });
    }

    await prisma.$transaction([
      prisma.cart.deleteMany({ where: { userId: customer.id } }),
      prisma.address.deleteMany({ where: { userId: customer.id } }),
      prisma.user.update({
        where: { id: customer.id },
        data: { isActive: false },
      }),
    ]);
    res.json({
      success: true,
      message: "Customer account deactivated; order and financial history were preserved",
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
