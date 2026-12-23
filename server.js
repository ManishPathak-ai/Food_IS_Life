const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'database.json');

// मालिक (Owner) का गुप्त पासवर्ड (आप इसे यहाँ या Render के Environment Variables में बदल सकते हैं)
const OWNER_SECRET = process.env.OWNER_SECRET || "admin123";

// अस्थायी OTP स्टोर करने के लिए मेमोरी
const otpStore = {};

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const initialData = {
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

function readDB() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(initialData, null, 2));
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
}

function writeDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

function verifyOwner(req, res, next) {
  const pass = req.headers['x-owner-pass'];
  if (pass !== OWNER_SECRET) {
    return res.status(403).json({ error: "गलत Owner पासवर्ड! आपको इसकी अनुमति नहीं है।" });
  }
  next();
}

// 1. Owner Login चेक
app.post('/api/owner/verify', (req, res) => {
  const { password } = req.body;
  if (password === OWNER_SECRET) {
    return res.json({ success: true });
  }
  return res.status(401).json({ error: "गलत Owner पासवर्ड!" });
});

// ==================== OTP LOGIN APIs ====================

app.post('/api/send-otp', (req, res) => {
  const { phone } = req.body;
  if (!phone || phone.length < 10) {
    return res.status(400).json({ error: "कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें!" });
  }

  const otp = Math.floor(1000 + Math.random() * 9000).toString();
  otpStore[phone] = {
    otp: otp,
    expiresAt: Date.now() + 2 * 60 * 1000
  };

  console.log(`📲 [SMS DEMO] ${phone} पर भेजा गया OTP है: ${otp}`);

  res.json({
    success: true,
    message: "OTP भेज दिया गया है!",
    demoOtp: otp
  });
});

app.post('/api/verify-otp', (req, res) => {
  const { phone, otp, name } = req.body;
  const record = otpStore[phone];

  if (!record) {
    return res.status(400).json({ error: "पहले 'Send OTP' बटन दबाकर OTP मंगाएं!" });
  }
  if (Date.now() > record.expiresAt) {
    delete otpStore[phone];
    return res.status(400).json({ error: "OTP की समय-सीमा समाप्त हो गई है। दोबारा OTP भेजें!" });
  }
  if (record.otp !== otp) {
    return res.status(400).json({ error: "❌ गलत OTP! कृपया सही 4 अंकों का कोड डालें।" });
  }

  delete otpStore[phone];

  const db = readDB();
  let user = db.users.find(u => u.phone === phone);

  if (!user) {
    user = {
      name: name && name.trim() ? name.trim() : `Customer (${phone.slice(-4)})`,
      phone: phone
    };
    db.users.push(user);
    writeDB(db);
  } else if (name && name.trim()) {
    user.name = name.trim();
    writeDB(db);
  }

  res.json({ success: true, user });
});

// ==================== MENU & ORDERS APIs ====================

app.get('/api/menu', (req, res) => {
  const db = readDB();
  res.json(db.menu);
});

app.post('/api/menu', verifyOwner, (req, res) => {
  const db = readDB();
  const newItem = { id: Date.now(), ...req.body };
  db.menu.unshift(newItem);
  writeDB(db);
  res.json({ success: true, item: newItem });
});

app.delete('/api/menu/:id', verifyOwner, (req, res) => {
  const db = readDB();
  const id = Number(req.params.id);
  db.menu = db.menu.filter(item => item.id !== id);
  writeDB(db);
  res.json({ success: true });
});

app.post('/api/orders', (req, res) => {
  const db = readDB();
  const newOrder = {
    id: "QB" + Math.floor(1000 + Math.random() * 9000),
    ...req.body,
    stage: 1,
    createdAt: new Date().toLocaleString()
  };
  db.orders.unshift(newOrder);
  writeDB(db);
  res.json({ success: true, order: newOrder });
});

app.get('/api/orders', (req, res) => {
  const db = readDB();
  res.json(db.orders);
});

app.put('/api/orders/:id', verifyOwner, (req, res) => {
  const db = readDB();
  const order = db.orders.find(o => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: "ऑर्डर नहीं मिला!" });
  
  order.stage = req.body.stage;
  writeDB(db);
  res.json({ success: true, order });
});

app.listen(PORT, () => {
  console.log(`✅ QuickBite Server चल रहा है: http://localhost:${PORT}`);
  console.log(`🔑 Owner Password: ${OWNER_SECRET}`);
});
