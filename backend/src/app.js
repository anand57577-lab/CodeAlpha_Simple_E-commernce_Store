const express = require("express");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const cors = require("cors");
const { frontendPath, uploadDirectory } = require("./config/storage");

const productRoutes = require("./routes/product.routes");
const authRoutes = require("./routes/auth.routes");
const cartRoutes = require("./routes/cart.routes");
const orderRoutes = require("./routes/order.routes");
const addressRoutes = require("./routes/address.routes");
const adminRoutes = require("./routes/admin.routes");
const { requireAuth, requireCustomer } = require("./middleware/auth.middleware");

const app = express();

app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS || 0));
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      "default-src": ["'self'"],
      "base-uri": ["'self'"],
      "connect-src": ["'self'"],
      "font-src": ["'self'", "data:"],
      "form-action": ["'self'"],
      "frame-ancestors": ["'none'"],
      "img-src": ["'self'", "data:", "https:"],
      "object-src": ["'none'"],
      "script-src": ["'self'"],
      "script-src-attr": ["'none'"],
      "style-src": ["'self'"],
      "style-src-attr": ["'none'"],
      "upgrade-insecure-requests": process.env.NODE_ENV === "production" ? [] : null,
    },
  },
}));
if (process.env.FRONTEND_URL) {
  app.use(cors({ origin: new URL(process.env.FRONTEND_URL).origin, credentials: true }));
}
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

// API health check
app.get("/api/v1/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "E-commerce API is running",
  });
});

// API routes
app.use("/api/v1/products", productRoutes);
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/cart", requireAuth, cartRoutes);
app.use("/api/v1/orders", requireAuth, requireCustomer, orderRoutes);
app.use("/api/v1/addresses", requireAuth, addressRoutes);
app.use("/api/v1/admin", adminRoutes);

// Serve persistent product uploads and frontend files from the same origin.
app.use("/uploads", express.static(uploadDirectory, {
  dotfiles: "deny",
  index: false,
}));
app.use("/uploads", (req, res) => {
  res.status(404).json({ success: false, message: "Image not found" });
});
app.use(express.static(frontendPath));

// Handle unknown API routes
app.use("/api", (req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found",
  });
});

// Global error handler
app.use((err, req, res, next) => {
  const requestedStatus = Number(
    err.status || err.statusCode || (String(err.code || "").startsWith("LIMIT_") ? 400 : 0)
  );
  const status = Number.isInteger(requestedStatus) && requestedStatus >= 400 && requestedStatus < 500
    ? requestedStatus
    : 500;
  if (process.env.NODE_ENV === "production") {
    console.error("Request failed", { status, code: err.code || "unknown" });
  } else {
    console.error(err);
  }

  res.status(status).json({
    success: false,
    message: status < 500
      ? err.code === "LIMIT_FILE_SIZE" ? "Uploaded image must be 5 MB or smaller" : err.message
      : "Internal server error",
  });
});

module.exports = app;