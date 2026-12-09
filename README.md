# Shopkart API

Express and MongoDB backend for the Shopkart store: user accounts with JWT and PayPal order endpoints.

- **Live API:** https://e-commerce-backend-website.onrender.com (health: `/api/health`)
- **Storefront:** https://e-commerce-website-flax-seven.vercel.app ([frontend repository](https://github.com/Adityakumarjha087/E-Commerce-Website))
- **How it works:** [WORKFLOW.md](WORKFLOW.md)

## Setup

```bash
npm ci
cp .env.example .env
npm run dev          # http://localhost:5000
```

Set these in `.env`:

```
PORT=5000
NODE_ENV=development
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_long_random_secret
PAYPAL_CLIENT_ID=your_paypal_client_id
PAYPAL_CLIENT_SECRET=your_paypal_client_secret
```

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Readiness: database connection and auth configuration |
| POST | `/api/auth/register` | Create an account (`name`, `email`, `password`), returns `{ token }` |
| POST | `/api/auth/login` | Sign in (`email`, `password`), returns `{ token }` |
| GET | `/api/auth/user` | Current user, needs `Authorization: Bearer <token>` |
| POST | `/api/payment/orders` | Create a PayPal order (`amount`) |
| POST | `/api/payment/capture/:orderID` | Capture an approved PayPal order |
| GET | `/api/test` | Simple liveness check |

## Deployment

Deployed on Render from `main` (`node src/server.js`). The storefront calls it through `VITE_API_URL`.
