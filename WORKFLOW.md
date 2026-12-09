# How the Shopkart API works

## Architecture overview

A small Express 4 API (CommonJS, Node) for the Shopkart storefront
([frontend repo](https://github.com/Adityakumarjha087/E-Commerce-Website),
live at https://e-commerce-website-flax-seven.vercel.app). It handles user accounts with MongoDB and JWT, and
exposes PayPal order endpoints. Products are not served here: the storefront reads them from Fake Store API.

```mermaid
flowchart LR
  FE[Shopkart frontend on Vercel] -->|JSON over HTTPS, CORS allow-list| API[Express API on Render]
  API -->|/api/health| H[Readiness report]
  API -->|/api/auth/*| AUTH[routes/auth.js]
  AUTH -->|Mongoose| DB[(MongoDB: users)]
  AUTH -->|sign / verify| JWT[JWT, JWT_SECRET]
  API -->|/api/payment/*| PP[PayPal Orders API]
```

## Request flow

1. `src/server.js` loads `.env`, starts connecting to MongoDB (retrying every 15 s, never crashing the API) and
   applies CORS for the known frontend origins and `express.json()`.
2. `GET /` and `GET /api/health` return `status`, whether the database is connected, a coarse error category
   (`host-not-found`, `authentication`, ...) and whether auth is configured. No secrets or addresses are returned.
3. `/api/auth/*` is guarded: if the database is not connected, or `JWT_SECRET` is missing in production, it answers
   `503` instead of hanging.
4. `POST /api/auth/register` validates name, email and password (6+ characters), rejects existing emails, hashes the
   password (bcrypt, in the model's pre-save hook) and returns a 7-day JWT `{ userId }`.
5. `POST /api/auth/login` checks the password and returns a JWT. Emails are compared lower-cased.
6. `GET /api/auth/user` reads `Authorization: Bearer <token>` and returns the user without the password.
7. `POST /api/payment/orders` (`{ amount }`) creates a PayPal order; `POST /api/payment/capture/:orderID` captures it.
   PayPal sandbox is used unless `NODE_ENV=production`.
8. Unknown routes return `404` JSON; unhandled errors return `500` JSON.

## Main components

| Path | Responsibility |
| --- | --- |
| `src/server.js` | App setup, CORS, MongoDB connection with retry, health check, auth guard, PayPal routes, 404 and error handlers. |
| `src/routes/auth.js` | Register, login and current-user endpoints with express-validator. |
| `src/middleware/auth.js` | Reusable JWT check that loads the user into `req.user` (not mounted on any route yet). |
| `src/models/User.js` | Mongoose user schema and password hashing / comparison. |

## Data model

`users`: `email` (unique, trimmed, lower-cased), `password` (bcrypt hash, minimum 6 characters before hashing),
`name`, `createdAt`. Orders are not stored.

## External services

- **MongoDB Atlas** for users (`MONGO_URI`).
- **PayPal REST API** through `@paypal/checkout-server-sdk`.
- **Render** hosts the service.

## Local setup

```bash
npm ci
cp .env.example .env    # fill in the values
npm run dev             # nodemon, http://localhost:5000
```

Without `MONGO_URI` in development the server falls back to `mongodb://localhost:27017/ecommerce`.

## Tests

There is no automated test suite (`npm test` is a placeholder that exits with an error). Check a running
server with `curl http://localhost:5000/api/health`.

## Deployment

Render web service `E-Commerce-Backend-Website`, auto-deployed from `main` of this repository, start command
`node src/server.js`. Live at https://e-commerce-backend-website.onrender.com (free instance: it sleeps when idle and
the first request can take about a minute).

## Environment variables

`PORT`, `NODE_ENV`, `MONGO_URI`, `JWT_SECRET`, `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`.
