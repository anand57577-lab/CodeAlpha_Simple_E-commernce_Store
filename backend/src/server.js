require("dotenv").config();

const { validateEnvironment } = require("./config/env");
let config;
try {
  config = validateEnvironment();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const app = require("./app");
const prisma = require("./config/prisma");

async function startServer() {
  try {
    await prisma.$connect();

    console.log("Database connected successfully");
    if (config.jwtSecretNeedsRotation) {
      console.warn("JWT_SECRET is shorter than 32 bytes; rotate it before production deployment.");
    }

    const server = app.listen(config.port, "0.0.0.0", () => {
      console.log(`Server running on port ${config.port}`);
    });
    server.on("error", (error) => {
      console.error(`HTTP server failed to start (${error.code || "unknown error"})`);
      prisma.$disconnect().finally(() => process.exit(1));
    });

    const shutdown = () => {
      server.close(() => {
        prisma.$disconnect().then(() => process.exit(0)).catch(() => process.exit(1));
      });
    };
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  } catch (error) {
    console.error(`Failed to connect to the database (${error.code || "unknown error"})`);
    process.exit(1);
  }
}

startServer();