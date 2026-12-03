const test = require("node:test");
const assert = require("node:assert/strict");
const { validateEnvironment } = require("../src/config/env");

const validEnvironment = {
  DATABASE_URL: "postgresql://test:test@127.0.0.1:5432/store?schema=public",
  JWT_SECRET: "a".repeat(32),
  NODE_ENV: "production",
};

test("validates a production configuration and applies safe defaults", () => {
  const config = validateEnvironment(validEnvironment);
  assert.equal(config.nodeEnv, "production");
  assert.equal(config.port, 5000);
  assert.equal(config.frontendOrigin, "");
  assert.equal(config.trustProxyHops, 0);
  assert.equal(config.jwtSecretNeedsRotation, false);
});

test("reports missing required variables by name only", () => {
  assert.throws(
    () => validateEnvironment({ NODE_ENV: "production" }),
    /DATABASE_URL, JWT_SECRET/
  );
});

test("rejects weak production secrets without echoing the secret", () => {
  const secret = "do-not-print-this";
  assert.throws(
    () => validateEnvironment({ ...validEnvironment, JWT_SECRET: secret }),
    (error) => error.message.includes("at least 32 bytes") && !error.message.includes(secret)
  );
});

test("rejects invalid database URLs, ports, frontend origins, and proxy hops", () => {
  assert.throws(() => validateEnvironment({ ...validEnvironment, DATABASE_URL: "mysql://db" }), /PostgreSQL/);
  assert.throws(() => validateEnvironment({ ...validEnvironment, PORT: "70000" }), /PORT/);
  assert.throws(() => validateEnvironment({ ...validEnvironment, FRONTEND_URL: "https://shop.example/path" }), /origin/);
  assert.throws(() => validateEnvironment({ ...validEnvironment, TRUST_PROXY_HOPS: "-1" }), /TRUST_PROXY_HOPS/);
});

test("allows a short development secret but reports it for rotation", () => {
  const config = validateEnvironment({ ...validEnvironment, NODE_ENV: "development", JWT_SECRET: "local-only" });
  assert.equal(config.jwtSecretNeedsRotation, true);
});
