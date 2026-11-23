# E-commerce Backend with PayPal Integration

This is the backend server for the e-commerce store, handling payment processing with PayPal.

## Setup Instructions

1. **Install Dependencies**
   ```bash
   cd backend
   npm install
   ```

2. **Configure Environment Variables**
   - Copy `.env.example` to `.env`
   - Update the following variables in `.env`:
     ```
     PORT=5000
     NODE_ENV=development
     MONGO_URI=your_mongodb_connection_string
     JWT_SECRET=your_long_random_secret
     JWT_EXPIRE=30d
     PAYPAL_CLIENT_ID=your_paypal_client_id
     PAYPAL_CLIENT_SECRET=your_paypal_client_secret
     ```

3. **Start the Development Server**
   ```bash
   npm run dev
   ```
   The server will start on `http://localhost:5000`

## Available Endpoints

- `POST /api/payment/orders` - Create a new PayPal order
- `POST /api/payment/capture/:orderID` - Capture an approved payment
- `GET /api/test` - Health check

## Frontend Integration

The frontend should be configured to make requests to the backend API. Update the `VITE_APP_API_URL` in the frontend's `.env` file to point to your backend server.

## Production Deployment

For production, make sure to:
1. Set `NODE_ENV=production`
2. Configure HTTPS
3. Use environment variables for sensitive data
4. Set up proper CORS configuration
5. Implement rate limiting and security headers
