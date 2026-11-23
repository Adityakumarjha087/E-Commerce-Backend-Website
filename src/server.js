require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const checkoutNodeJssdk = require('@paypal/checkout-server-sdk');

const app = express();
const PORT = process.env.PORT || 5000;

const MONGO_URI =
  process.env.MONGO_URI || (process.env.NODE_ENV === 'production' ? '' : 'mongodb://localhost:27017/ecommerce');
const RETRY_MS = 15000;

// Fail queries at once while disconnected instead of buffering them
mongoose.set('bufferCommands', false);

// Coarse reason for the health check; never includes the address or credentials
let databaseError = null;
const classify = (err) => {
  const text = `${err.name} ${err.message}`;
  if (/MongoParseError|Invalid (scheme|connection string)|URI/i.test(text)) return 'invalid-uri';
  if (/bad auth|Authentication failed/i.test(text)) return 'authentication';
  if (/ENOTFOUND|ENODATA/i.test(text)) return 'host-not-found';
  if (/querySrv|queryTxt|EAI_AGAIN|ESERVFAIL/i.test(text)) return 'dns-lookup-failed';
  return 'unreachable';
};

// Common copy-and-paste mistakes, named without revealing the value
const uriProblem = () => {
  if (!MONGO_URI) return 'missing';
  if (/["'\s]/.test(MONGO_URI)) return 'quotes-or-spaces';
  if (/[<>]|your_|your-|xxxxx/i.test(MONGO_URI)) return 'placeholder-left';
  if (!/^mongodb(\+srv)?:\/\//.test(MONGO_URI)) return 'wrong-prefix';
  if ((MONGO_URI.match(/@/g) || []).length !== 1) return 'malformed';
  if (!/^mongodb\+srv:\/\/[^@]+@[^/:@]+\.mongodb\.net(\/|\?|$)/.test(MONGO_URI)) return 'not-an-atlas-address';
  return null;
};
const startedAt = new Date().toISOString();

// Connect to MongoDB, retrying so a database outage does not take the API down
const connectDB = async () => {
  if (!MONGO_URI) {
    console.error('MONGO_URI is not set. Sign-in is unavailable until it is configured.');
    return;
  }
  try {
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    databaseError = null;
    console.log('MongoDB Connected...');
  } catch (err) {
    databaseError = classify(err);
    console.error(`MongoDB connection error: ${err.message}. Retrying in ${RETRY_MS / 1000}s`);
    setTimeout(connectDB, RETRY_MS).unref();
  }
};

process.on('unhandledRejection', (err) => {
  console.error('Unhandled Rejection:', err);
});

connectDB();

const databaseReady = () => mongoose.connection.readyState === 1;
const authReady = () => Boolean(process.env.JWT_SECRET) || process.env.NODE_ENV !== 'production';

// CORS Configuration
const corsOptions = {
  origin: [
    'http://localhost:5173', // Vite default dev server
    'http://localhost:3000', // Common React dev server
    'https://e-commerce-website-flax-seven.vercel.app', // Production frontend
    'https://e-commerce-frontend-*.vercel.app', // Wildcard for Vercel preview deployments
    'https://e-commerce-backend-website.vercel.app' // Previous frontend URL (keep for backward compatibility)
  ],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true
};

// Middleware
app.use(cors(corsOptions));
app.use(express.json());

// Health check: reports readiness only, never configuration values
app.get(['/', '/api/health'], (req, res) => {
  res.json({
    status: 'ok',
    database: databaseReady(),
    databaseConfigured: Boolean(MONGO_URI),
    databaseError: databaseReady() ? null : databaseError,
    uriProblem: databaseReady() ? null : uriProblem(),
    startedAt,
    auth: authReady(),
  });
});

// Routes
app.use(
  '/api/auth',
  (req, res, next) => {
    if (databaseReady() && authReady()) return next();
    res.status(503).json({ message: 'Sign-in is temporarily unavailable. Please try again later.' });
  },
  require('./routes/auth')
);

// PayPal configuration
const configureEnvironment = () => {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
  const environment = process.env.NODE_ENV === 'production' 
    ? new checkoutNodeJssdk.core.LiveEnvironment(clientId, clientSecret)
    : new checkoutNodeJssdk.core.SandboxEnvironment(clientId, clientSecret);
  
  return new checkoutNodeJssdk.core.PayPalHttpClient(environment);
};

// Test route
app.get('/api/test', (req, res) => {
  res.json({ message: 'Server is running!' });
});

// Create PayPal order
app.post('/api/payment/orders', async (req, res) => {
  console.log('Received payment order request:', req.body);
  
  try {
    const { amount } = req.body;
    
    if (!amount) {
      console.error('Amount is required');
      return res.status(400).json({ error: 'Amount is required' });
    }

    const request = new checkoutNodeJssdk.orders.OrdersCreateRequest();
    request.prefer("return=representation");
    request.requestBody({
      intent: 'CAPTURE',
      purchase_units: [
        {
          amount: {
            currency_code: "USD",
            value: amount.toString(),
            breakdown: {
              item_total: {
                currency_code: "USD",
                value: amount.toString()
              }
            }
          },
          items: [
            {
              name: "E-commerce Purchase",
              description: "Payment for items in cart",
              quantity: "1",
              unit_amount: {
                currency_code: "USD",
                value: amount.toString()
              }
            }
          ]
        }
      ]
    });

    const client = configureEnvironment();
    const order = await client.execute(request);
    
    console.log('PayPal order created:', order.result.id);
    
    res.json({
      id: order.result.id,
      status: order.result.status,
      links: order.result.links
    });
  } catch (error) {
    console.error('Error creating PayPal order:', {
      message: error.message,
      status: error.statusCode,
      details: error.details,
      stack: error.stack
    });
    res.status(500).json({ 
      error: 'Failed to create PayPal order',
      details: error.message 
    });
  }
});

// Capture PayPal payment
app.post('/api/payment/capture/:orderID', async (req, res) => {
  const { orderID } = req.params;
  
  try {
    const request = new checkoutNodeJssdk.orders.OrdersCaptureRequest(orderID);
    request.requestBody({});

    const client = configureEnvironment();
    const capture = await client.execute(request);
    
    console.log('Payment captured:', capture.result.id);
    
    res.json({
      success: true,
      orderID: capture.result.id,
      status: capture.result.status,
      payer: capture.result.payer,
      purchase_units: capture.result.purchase_units
    });
  } catch (error) {
    console.error('Error capturing payment:', error);
    res.status(500).json({ 
      error: 'Failed to capture payment',
      details: error.message 
    });
  }
});

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Error handling
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong!' });
});

const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
}).on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Please use a different port.`);
    process.exit(1);
  } else {
    console.error('Server error:', err);
    process.exit(1);
  }
});
