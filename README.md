# AAA Store

Vanilla HTML/CSS/JavaScript served by an Express application, with PostgreSQL and Prisma. The recommended deployment is one Node.js web service serving both the frontend and `/api/v1` on the same origin, plus a managed PostgreSQL database.

#Live Link: https://aaa-store.onrender.com

## Requirements

- Node.js 20 or newer
- npm
- PostgreSQL

## Configure the environment

Run commands from `backend`. Copy `backend/.env.example` to `backend/.env` for local work and replace placeholders. The example uses `127.0.0.1` because the local PostgreSQL service in this environment listens on IPv4, not IPv6 `localhost`. Never commit `.env`.

Required at startup:

- `DATABASE_URL`: PostgreSQL connection URL.
- `JWT_SECRET`: authentication signing secret. Production requires at least 32 bytes.
- `NODE_ENV`: `development`, `test`, or `production`.

Optional:

- `PORT`: listening port; defaults to `5000` and uses the deployment platform's assigned value when supplied.
- `FRONTEND_URL`: optional exact CORS allowlist origin for cross-origin API clients. Leave blank for the built-in frontend. A separately hosted UI must use a same-origin reverse proxy because the frontend API URLs are intentionally relative.
- `TRUST_PROXY_HOPS`: number of trusted reverse-proxy hops; defaults to `0`. Set only to the actual trusted hop count and prevent direct public access to the app when proxy headers are trusted.
- `UPLOAD_DIR`: directory for product-image uploads. Defaults to `frontend/uploads`; production must use durable storage.
- `ADMIN_EMAIL` and `ADMIN_PASSWORD`: set only when running `npm run seed:admin`. The seed script will not promote an existing customer account.

Generate a production JWT secret with a cryptographically secure random generator and keep it stable between restarts. Store all production values in the hosting platform's secret/environment manager.

## Local setup

Start PostgreSQL, configure `backend/.env`, then run in PowerShell:

```powershell
Set-Location 'C:\path\to\ecommerce-store\backend'
npm ci
npm run db:generate
npm run db:deploy
npm run dev
```

Open the application at `http://localhost:5000`. Express serves the HTML, CSS, JavaScript, and uploaded images; do not use VS Code Live Server.

To add sample products, run `npm run seed`. It skips products already present. Create an administrator separately with `ADMIN_EMAIL` and `ADMIN_PASSWORD` configured in the process environment, then run `npm run seed:admin`; do not store deployment credentials in source control.

On Windows, OneDrive or antivirus locks on `node_modules` can make `npm ci` fail with `EBUSY`. Pause sync or run the project from a non-synced directory, then retry the clean install.

## Production deployment

Configure the required environment variables with the hosting provider, including its PostgreSQL URL and assigned `PORT`. Set `NODE_ENV=production` and a strong `JWT_SECRET`. Build and release steps from `backend`:

```powershell
npm ci
npm run db:generate
npm run db:deploy
npm start
```

`npm run db:deploy` runs `prisma migrate deploy` and applies committed migrations without resetting data. Never use `prisma db push` or a database reset for production deployment. The Prisma CLI is needed for release/migration steps; the running HTTP server uses the generated Prisma Client.

The server binds to `0.0.0.0` and serves the frontend and API on the same origin. Configure TLS at the hosting provider or trusted reverse proxy; production auth cookies are `Secure`, `HttpOnly`, and `SameSite=Lax`. Keep `FRONTEND_URL` blank for same-origin hosting. If using a reverse proxy, route the frontend and `/api` through one public origin and configure `TRUST_PROXY_HOPS` only for known proxy hops.

Uploaded images are written to `UPLOAD_DIR` and served under `/uploads/`. Container filesystems may be ephemeral: attach a persistent volume, set `UPLOAD_DIR` to its mount path, and copy any existing `frontend/uploads` files before switching the application. This project does not currently integrate an object-storage provider.

Check `GET /api/v1/health` after deployment. The provider must supply a reachable PostgreSQL database, persistent image storage, a public HTTPS origin, and environment secrets. No provider-specific deployment manifest is included because a hosting platform has not been selected.

## Verification

From `backend`:

```powershell
npm test
npx prisma validate
npx prisma migrate status
npm audit
```

`npm test` covers startup environment validation. The repository has no automated browser/end-to-end suite; verify registration/login, product browsing, cart, checkout, order history, admin product/customer/order workflows, and authorization against the deployment environment before launch.
