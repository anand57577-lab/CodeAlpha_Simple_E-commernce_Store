const path = require("path");

const allowedEnvironments = new Set(["development", "test", "production"]);

function validateEnvironment(env = process.env) {
  const required = ["DATABASE_URL", "JWT_SECRET", "NODE_ENV"];
  const missing = required.filter((name) => !String(env[name] || "").trim());
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }

  if (!allowedEnvironments.has(env.NODE_ENV)) {
    throw new Error("NODE_ENV must be development, test, or production");
  }

  let databaseUrl;
  try {
    databaseUrl = new URL(env.DATABASE_URL);
  } catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL connection URL");
  }
  if (!["postgres:", "postgresql:"].includes(databaseUrl.protocol)) {
    throw new Error("DATABASE_URL must use the PostgreSQL protocol");
  }

  const jwtSecretBytes = Buffer.byteLength(env.JWT_SECRET, "utf8");
  if (env.NODE_ENV === "production" && jwtSecretBytes < 32) {
    throw new Error("JWT_SECRET must be at least 32 bytes in production");
  }

  const port = Number(env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535");
  }

  let frontendOrigin = "";
  if (env.FRONTEND_URL) {
    let url;
    try {
      url = new URL(env.FRONTEND_URL);
    } catch {
      throw new Error("FRONTEND_URL must be a valid HTTP(S) origin");
    }
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
        url.pathname !== "/" || url.search || url.hash) {
      throw new Error("FRONTEND_URL must contain only an HTTP(S) origin");
    }
    frontendOrigin = url.origin;
  }

  const trustProxyHops = Number(env.TRUST_PROXY_HOPS || 0);
  if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 10) {
    throw new Error("TRUST_PROXY_HOPS must be an integer between 0 and 10");
  }

  const frontendPath = path.resolve(__dirname, "../../../frontend");
  const uploadDirectory = path.resolve(env.UPLOAD_DIR || path.join(frontendPath, "uploads"));

  return {
    nodeEnv: env.NODE_ENV,
    port,
    frontendOrigin,
    trustProxyHops,
    uploadDirectory,
    jwtSecretNeedsRotation: jwtSecretBytes < 32,
  };
}

module.exports = { validateEnvironment };
