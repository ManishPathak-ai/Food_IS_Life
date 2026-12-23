const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const OWNER_SECRET = process.env.OWNER_SECRET || "Manish1998@";
const DB_FILE = path.join(__dirname, 'database.json');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const initialData = {
  upiConfig: {
    upiId: "surbhi.pathak@ybl",
    merchantName: "QuickBite Foods"
  },
  menu: [
    { id: 1, name: "Margherita Cheese Pizza", restaurant: "Pizza Hut", price: 249, category: "Pizza", emoji: "🍕", image: "" },
    { id: 2, name: "Hyderabadi Dum Biryani", restaurant: "Biryani Blues", price: 299, category: "Biryani", emoji: "🍛", image: "" },
    { id: 3, name: "Crispy Paneer Burger", restaurant: "Burger King", price: 149, category: "Burger", emoji: "🍔", image: "" },
    { id: 4, name: "Pepperoni Feast Pizza", restaurant: "Domino's", price: 349, category: "Pizza", emoji: "🍕", image: "" },
    { id: 5, name: "Chicken Tikka Biryani", restaurant: "Behrouz Biryani", price: 329, category: "Biryani", emoji: "🍲", image: "" },
    { id: 6, name: "Chocolate Lava Cake", restaurant: "Sweet Truth", price: 119, category: "Dessert", emoji: "🍰", image: "" }
  ],
  users: [],
  orders: []
};

const otpStore = {};

function readDB() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(initialData, null, 2));
  }
  const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
  if (!db.upiConfig) {
    db.upiConfig = initialData.upiConfig;
  }
  return db;
}

function writeDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// 1. Get Menu & UPI Config
app.get('/api/menu', (req, res) => {
  const db = readDB();
  res.json(db.menu);
});

app.get('/api/upi-config', (req, res) => {
  const db = readDB();
  res.json(db.upiConfig);
});

// Update UPI ID (Owner Only)
app.put('/api/upi-config', (req, res) => {
  const { secret, upiId, merchantName } = req.body;
  if (secret !== OWNER_SECRET) return res.status(403).json({ error: "गलत Owner Password!" });
  const db = readDB();
  db.upiConfig = {
    upiId: upiId || db.upiConfig.upiId,
    merchantName: merchantName || db.upiConfig.merchantName
  };
  writeDB(db);
  res.json({ success: true, upiConfig: db.upiConfig });
});

// 2. Owner Verify
app.post('/api/owner/verify', (req, res) => {
  const { secret } = req.body;
  if (secret === OWNER_SECRET) {
    res.json({ success: true });
  } else {
    res.status(401).json({ error: "गलत गुप्त पासवर्ड! कृपया सही पासवर्ड डालें।" });
  }
});

// 3. Add Menu Item (Owner Only)
app.post('/api/menu', (req, res) => {
  const { secret, item } = req.body;
  if (secret !== OWNER_SECRET) return res.status(403).json({ error: "Unauthorized!" });
  const db = readDB();
  const newItem = { id: Date.now(), ...item };
  db.menu.unshift(newItem);
  writeDB(db);
  res.json({ success: true, item: newItem });
});

// 4. Delete Menu Item (Owner Only)
app.delete('/api/menu/:id', (req, res) => {
  const { secret } = req.body;
  if (secret !== OWNER_SECRET) return res.status(403).json({ error: "Unauthorized!" });
  const db = readDB();
  const idToDelete = Number(req.params.id);
  db.menu = db.menu.filter(i => i.id !== idToDelete);
  writeDB(db);
  res.json({ success: true });
});

// 5. OTP Send & Verify
app.post('/api/send-otp', (req, res) => {
  const { phone } = req.body;
  if (!phone || phone.length < 10) {
    return res.status(400).json({ error: "कृपया सही 10 अंकों का मोबाइल नंबर डालें!" });
  }
  const otp = Math.floor(1000 + Math.random() * 9000).toString();
  otpStore[phone] = { otp, expiresAt: Date.now() + 2 * 60 * 1000 };
  console.log(`\n📲 [SMS DEMO] ${phone} पर भेजा गया OTP है: ${otp}\n`);
  res.json({ success: true, message: "OTP भेज दिया गया है!", demoOtp: otp });
});

app.post('/api/verify-otp', (req, res) => {
  const { phone, otp, name } = req.body;
  const record = otpStore[phone];
  if (!record) return res.status(400).json({ error: "पहले OTP भेजें!" });
  if (Date.now() > record.expiresAt) {
    delete otpStore[phone];
    return res.status(400).json({ error: "OTP एक्सपायर हो गया है! कृपया दोबारा भेजें।" });
  }
  if (record.otp !== otp) {
    return res.status(400).json({ error: "गलत OTP! कृपया सही 4 अंकों का कोड डालें।" });
  }

  delete otpStore[phone];
  const db = readDB();
  let user = db.users.find(u => u.phone === phone);
  if (!user) {
    user = { name: name || ("User " + phone.slice(-4)), phone };
    db.users.push(user);
    writeDB(db);
  } else if (name) {
    user.name = name;
    writeDB(db);
  }
  res.json({ success: true, user });
});

// 6. Place Order (UPI / Cash on Delivery)
app.post('/api/orders', (req, res) => {
  const db = readDB();
  const { customer, phone, items, total, address, payment, utrNumber } = req.body;
  const newOrder = {
    id: "QB" + Math.floor(1000 + Math.random() * 9000),
    customer,
    phone,
    items,
    total,
    address,
    payment,
    utrNumber: utrNumber || "N/A (COD)",
    paymentStatus: payment === "Cash on Delivery (COD)" ? "Pending (COD)" : "UPI Paid (UTR: " + utrNumber + ")",
    stage: 1,
    createdAt: new Date().toLocaleString()
  };
  db.orders.unshift(newOrder);
  writeDB(db);
  res.json({ success: true, order: newOrder });
});

// 7. Get Orders
app.get('/api/orders', (req, res) => {
  const db = readDB();
  const { phone } = req.query;
  if (phone) {
    return res.json(db.orders.filter(o => o.phone === phone));
  }
  res.json(db.orders);
});

// 8. Update Order Stage (Owner Only)
app.put('/api/orders/:id', (req, res) => {
  const { secret, stage } = req.body;
  if (secret !== OWNER_SECRET) return res.status(403).json({ error: "Unauthorized!" });
  const db = readDB();
  const order = db.orders.find(o => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: "ऑर्डर नहीं मिला!" });
  order.stage = stage;
  if (stage === 4 && order.payment === "Cash on Delivery (COD)") {
    order.paymentStatus = "Paid (Cash Collected)";
  }
  writeDB(db);
  res.json({ success: true, order });
});

app.listen(PORT, () => {
  console.log(`✅ QuickBite Server चल रहा है: http://localhost:${PORT}`);
  console.log(`🔑 Owner Password: ${OWNER_SECRET}`);
});
