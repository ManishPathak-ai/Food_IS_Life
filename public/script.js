let menuData = [];
let allOrders = [];
let cart = [];
let currentCategory = 'All';
let isAdminView = false;
let currentUser = JSON.parse(localStorage.getItem('qb_user')) || null;
let ownerPassword = sessionStorage.getItem('qb_owner_pass') || null;

window.onload = async function() {
  updateUserUI();
  updateOwnerBtnUI();
  await loadMenuFromServer();
  await loadOrdersFromServer();
};

async function loadMenuFromServer() {
  try {
    const res = await fetch('/api/menu');
    menuData = await res.json();
    displayMenu(menuData);
    renderAdminMenu();
  } catch (err) {
    alert("सर्वर से कनेक्ट नहीं हो पा रहा है! सुनिश्चित करें कि 'npm start' चल रहा है।");
  }
}

async function loadOrdersFromServer() {
  try {
    const res = await fetch('/api/orders');
    allOrders = await res.json();
    renderAdminOrders();
  } catch (err) {
    console.error(err);
  }
}

// ==================== SMS TOAST POPUP ====================
function showSmsPopup(phone, otp) {
  const toast = document.getElementById('smsToast');
  const text = document.getElementById('smsToastText');
  text.innerHTML = `मोबाइल <b>${phone}</b> के लिए आपका QuickBite OTP <b style="font-size:1.2rem; color:#fffa65;">${otp}</b> है। (2 मिनट तक वैध)`;
  toast.style.display = 'block';

  setTimeout(() => {
    toast.style.display = 'none';
  }, 12000);
}

// ==================== OTP AUTHENTICATION ====================
function handleAuthClick() {
  if (currentUser) {
    if (confirm("क्या आप " + currentUser.name + " के अकाउंट से Logout करना चाहते हैं?")) {
      currentUser = null;
      localStorage.removeItem('qb_user');
      updateUserUI();
    }
  } else {
    resetOtpForm();
    document.getElementById('authModal').classList.add('open');
  }
}

function resetOtpForm() {
  document.getElementById('otpStep1').style.display = 'block';
  document.getElementById('otpStep2').style.display = 'none';
  document.getElementById('otpCodeInput').value = '';
}

async function sendOtp() {
  const phone = document.getElementById('userPhoneInput').value.trim();
  if (phone.length !== 10 || isNaN(phone)) {
    return alert("कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें!");
  }

  const res = await fetch('/api/send-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone })
  });

  const data = await res.json();
  if (!res.ok) return alert(data.error);

  document.getElementById('otpStep1').style.display = 'none';
  document.getElementById('otpStep2').style.display = 'block';
  document.getElementById('otpSentMsg').innerText = `✅ +91-${phone} पर 4 अंकों का OTP भेजा गया है।`;

  if (data.demoOtp) {
    showSmsPopup(phone, data.demoOtp);
  }
}

async function verifyOtp() {
  const name = document.getElementById('userNameInput').value.trim();
  const phone = document.getElementById('userPhoneInput').value.trim();
  const otp = document.getElementById('otpCodeInput').value.trim();

  if (otp.length !== 4) {
    return alert("कृपया 4 अंकों का OTP दर्ज करें!");
  }

  const res = await fetch('/api/verify-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, otp, name })
  });

  const data = await res.json();
  if (!res.ok) return alert(data.error);

  currentUser = data.user;
  localStorage.setItem('qb_user', JSON.stringify(currentUser));
  document.getElementById('smsToast').style.display = 'none';
  updateUserUI();
  closeModal('authModal');
}

function updateUserUI() {
  const authBtn = document.getElementById('authBtn');
  const heading = document.getElementById('welcomeHeading');
  if (currentUser) {
    authBtn.innerText = "👤 " + currentUser.name;
    heading.innerText = "नमस्ते " + currentUser.name + ", आज क्या मंगवाना चाहेंगे?";
  } else {
    authBtn.innerText = "📱 OTP Login";
    heading.innerText = "गरमा-गरम खाना, सीधे आपके दरवाज़े पर!";
  }
}

// ==================== OWNER AUTHENTICATION ====================
function openOwnerLogin() {
  if (ownerPassword) {
    toggleAdminView();
  } else {
    document.getElementById('ownerModal').classList.add('open');
  }
}

async function verifyOwnerLogin() {
  const password = document.getElementById('ownerPassInput').value.trim();
  if (!password) return alert("कृपया Owner पासवर्ड डालें!");

  const res = await fetch('/api/owner/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password })
  });

  if (!res.ok) {
    return alert("❌ गलत पासवर्ड! सिर्फ़ मालिक ही Admin Panel खोल सकता है।");
  }

  ownerPassword = password;
  sessionStorage.setItem('qb_owner_pass', password);
  document.getElementById('ownerPassInput').value = "";
  closeModal('ownerModal');
  updateOwnerBtnUI();
  toggleAdminView(true);
}

function logoutOwner() {
  ownerPassword = null;
  sessionStorage.removeItem('qb_owner_pass');
  updateOwnerBtnUI();
  toggleAdminView(false);
}

function updateOwnerBtnUI() {
  const btn = document.getElementById('modeSwitchBtn');
  if (!ownerPassword) {
    btn.innerText = '🔒 Owner Login';
  } else {
    btn.innerText = isAdminView ? '🏠 Customer App' : '👑 Admin Panel';
  }
}

function toggleAdminView(forceAdmin) {
  isAdminView = typeof forceAdmin === 'boolean' ? forceAdmin : !isAdminView;
  document.getElementById('customerView').style.display = isAdminView ? 'none' : 'block';
  document.getElementById('adminView').style.display = isAdminView ? 'block' : 'none';
  updateOwnerBtnUI();
  if (isAdminView) {
    loadMenuFromServer();
    loadOrdersFromServer();
  }
}

// ==================== MENU & FILTER ====================
function displayMenu(items) {
  const foodGrid = document.getElementById('foodGrid');
  if (!foodGrid) return;
  foodGrid.innerHTML = items.length ? "" : "<p>कोई खाना नहीं मिला!</p>";

  items.forEach(function(item) {
    const mediaHtml = item.image
      ? `<img src="${item.image}" alt="${item.name}" class="food-img">`
      : `<div class="food-img-box">${item.emoji || "🍽️"}</div>`;

    foodGrid.innerHTML += `
      <div class="food-card">
        ${mediaHtml}
        <div class="food-info">
          <div>
            <div class="food-title">${item.name}</div>
            <div class="food-rest">🏪 ${item.restaurant} • ${item.category}</div>
          </div>
          <div class="food-bottom">
            <span class="food-price">₹${item.price}</span>
            <button class="add-btn" onclick="addToCart(${item.id})">+ Add</button>
          </div>
        </div>
      </div>`;
  });
}

function filterCategory(category, btn) {
  currentCategory = category;
  document.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  filterFood();
}

function filterFood() {
  const q = document.getElementById('searchInput').value.toLowerCase();
  const filtered = menuData.filter(item =>
    (currentCategory === 'All' || item.category === currentCategory) &&
    (item.name.toLowerCase().includes(q) || item.restaurant.toLowerCase().includes(q))
  );
  displayMenu(filtered);
}

// ==================== OWNER MENU ADD & DELETE ====================
async function addNewMenuItem() {
  if (!ownerPassword) return alert("पहले Owner Login करें!");

  const name = document.getElementById('newFoodName').value.trim();
  const restaurant = document.getElementById('newFoodRest').value.trim();
  const price = parseInt(document.getElementById('newFoodPrice').value, 10);
  const category = document.getElementById('newFoodCat').value;
  const image = document.getElementById('newFoodImg').value.trim();

  if (!name || !restaurant || !price) return alert("कृपया सारी जानकारी भरें!");

  const emojiMap = { Pizza: "🍕", Biryani: "🍛", Burger: "🍔", Dessert: "🍨", Others: "🍟" };
  const payload = { name, restaurant, price, category, emoji: emojiMap[category] || "🍽️", image };

  const res = await fetch('/api/menu', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-owner-pass': ownerPassword
    },
    body: JSON.stringify(payload)
  });

  if (res.ok) {
    alert("✅ " + name + " मेन्यू में जुड़ गया है!");
    document.getElementById('newFoodName').value = "";
    document.getElementById('newFoodRest').value = "";
    document.getElementById('newFoodPrice').value = "";
    document.getElementById('newFoodImg').value = "";
    await loadMenuFromServer();
  } else {
    alert("अनुमति अस्वीकृत! कृपया दोबारा Owner Login करें।");
  }
}

function renderAdminMenu() {
  const list = document.getElementById('adminMenuList');
  if (!list) return;
  list.innerHTML = menuData.map(item => `
    <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 0; border-bottom:1px solid #eee;">
      <div><strong>${item.name}</strong> <small>(₹${item.price} • ${item.category})</small></div>
      <button onclick="deleteMenuItem(${item.id})" style="background:#ff4757; color:white; border:none; padding:4px 10px; border-radius:5px; cursor:pointer;">Delete</button>
    </div>
  `).join("");
}

async function deleteMenuItem(id) {
  if (!ownerPassword) return alert("पहले Owner Login करें!");
  if (!confirm("क्या आप वाकई इस आइटम को मेन्यू से हटाना चाहते हैं?")) return;

  const res = await fetch(`/api/menu/${id}`, {
    method: 'DELETE',
    headers: { 'x-owner-pass': ownerPassword }
  });

  if (res.ok) {
    await loadMenuFromServer();
  } else {
    alert("डिलीट करने की अनुमति नहीं है!");
  }
}

// ==================== CART & ORDER ====================
function addToCart(id) {
  const existing = cart.find(i => i.id === id);
  if (existing) existing.qty += 1;
  else {
    const item = menuData.find(i => i.id === id);
    if (item) cart.push({ id: item.id, name: item.name, price: item.price, qty: 1 });
  }
  updateCartUI();
}

function changeQty(id, delta) {
  const item = cart.find(i => i.id === id);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) cart = cart.filter(i => i.id !== id);
  updateCartUI();
}

function updateCartUI() {
  const cartItemsDiv = document.getElementById('cartItems');
  const deliveryFee = 40;
  let totalQty = 0, subTotal = 0;

  if (cart.length === 0) {
    cartItemsDiv.innerHTML = '<p class="empty-msg">आपकी कार्ट खाली है।</p>';
    document.getElementById('cartCount').innerText = "0";
    document.getElementById('subTotal').innerText = "0";
    document.getElementById('grandTotal').innerText = "0";
    return;
  }

  cartItemsDiv.innerHTML = "";
  cart.forEach(item => {
    totalQty += item.qty;
    subTotal += item.price * item.qty;
    cartItemsDiv.innerHTML += `
      <div class="cart-item">
        <div><strong>${item.name}</strong><br><small>₹${item.price} × ${item.qty}</small></div>
        <div class="qty-controls">
          <button class="qty-btn" onclick="changeQty(${item.id}, -1)">-</button>
          <span>${item.qty}</span>
          <button class="qty-btn" onclick="changeQty(${item.id}, 1)">+</button>
        </div>
      </div>`;
  });

  document.getElementById('cartCount').innerText = totalQty;
  document.getElementById('subTotal').innerText = subTotal;
  document.getElementById('grandTotal').innerText = subTotal + deliveryFee;
}

function toggleCart() {
  document.getElementById('cartDrawer').classList.toggle('open');
  document.getElementById('cartOverlay').classList.toggle('open');
}

async function placeOrder() {
  if (!currentUser) {
    alert("ऑर्डर करने से पहले कृपया OTP Login करें!");
    toggleCart();
    resetOtpForm();
    document.getElementById('authModal').classList.add('open');
    return;
  }
  if (cart.length === 0) return alert("कार्ट खाली है!");

  const address = document.getElementById('userAddress').value.trim();
  if (!address) return alert("डिलीवरी पता लिखें!");

  const payload = {
    customer: currentUser.name,
    phone: currentUser.phone,
    items: cart.map(i => `${i.name} (x${i.qty})`).join(", "),
    total: document.getElementById('grandTotal').innerText,
    address: address,
    payment: document.getElementById('paymentMethod').value
  };

  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (res.ok) {
    cart = [];
    document.getElementById('userAddress').value = "";
    updateCartUI();
    toggleCart();
    await openTrackModal();
  }
}

// ==================== ORDER HISTORY & TRACKING ====================
async function openTrackModal() {
  await loadOrdersFromServer();
  renderTrackingUI();
  document.getElementById('trackModal').classList.add('open');
}

function renderTrackingUI() {
  const box = document.getElementById('trackingDetails');
  const myOrders = currentUser
    ? allOrders.filter(o => o.phone === currentUser.phone)
    : allOrders;

  if (!myOrders.length) {
    box.innerHTML = "<p>अभी तक कोई ऑर्डर नहीं किया गया है।</p>";
    return;
  }

  box.innerHTML = myOrders.map((order, idx) => {
    const s = order.stage;
    const statusText = ["", "Order Placed", "Preparing Food 🍳", "Out for Delivery 🛵", "Delivered 🎉"][s] || "Order Placed";
    return `
      <div style="border:1px solid #eee; padding:12px; border-radius:8px; margin-bottom:12px; background:${idx === 0 ? '#f9fffb' : '#fff'};">
        <p><strong>Order #${order.id}</strong> • ₹${order.total} <small>(${order.createdAt})</small></p>
        <p><small>🍽️ ${order.items}</small></p>
        <p><small>📍 ${order.address} | 💳 ${order.payment}</small></p>
        <p style="margin-top:6px; color:#2ed573; font-weight:bold;">वर्तमान स्थिति: ${statusText}</p>
      </div>`;
  }).join("");
}

function renderAdminOrders() {
  const box = document.getElementById('adminOrderBox');
  if (!box) return;
  if (!allOrders.length) {
    box.innerHTML = "<p>अभी तक कोई ऑर्डर नहीं आया है।</p>";
    return;
  }
  box.innerHTML = allOrders.map(order => `
    <div style="border:1px solid #dfe6e9; padding:12px; border-radius:8px; margin-bottom:12px; background:#fdfdfd;">
      <p><strong>Order #${order.id}</strong> — ${order.customer} (${order.phone || 'N/A'})</p>
      <p><small>🕒 ${order.createdAt}</small></p>
      <p><small>🍽️ आइटम्स: ${order.items}</small></p>
      <p><small>📍 पता: ${order.address}</small></p>
      <p><small>💰 बिल: ₹${order.total} (${order.payment})</small></p>
      <p style="margin-top:8px;"><strong>स्टेटस बदलें (वर्तमान स्टेज: ${order.stage}/4):</strong></p>
      <button class="status-btn" onclick="updateOrderStage('${order.id}', 2)">🍳 Preparing</button>
      <button class="status-btn" onclick="updateOrderStage('${order.id}', 3)">🛵 Out for Delivery</button>
      <button class="status-btn" style="background:#2ed573;" onclick="updateOrderStage('${order.id}', 4)">🎉 Delivered</button>
    </div>
  `).join("");
}

async function updateOrderStage(orderId, newStage) {
  if (!ownerPassword) return alert("पहले Owner Login करें!");

  const res = await fetch(`/api/orders/${orderId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'x-owner-pass': ownerPassword
    },
    body: JSON.stringify({ stage: newStage })
  });

  if (res.ok) {
    await loadOrdersFromServer();
    alert("✅ Order #" + orderId + " का स्टेटस अपडेट हो गया है!");
  } else {
    alert("अनुमति अस्वीकृत!");
  }
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}
