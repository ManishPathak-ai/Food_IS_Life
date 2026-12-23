let menuData = [];
let cart = [];
let currentCategory = 'All';
let isAdminView = false;
let currentUser = JSON.parse(localStorage.getItem('qb_user')) || null;
let ownerSecret = sessionStorage.getItem('qb_owner_secret') || "";
let upiConfig = { upiId: "quickbite@okaxis", merchantName: "QuickBite Foods" };

window.onload = async function() {
  updateUserUI();
  updateOwnerBtnUI();
  await loadMenuFromServer();
  await loadUpiConfig();
};

async function loadMenuFromServer() {
  try {
    const res = await fetch('/api/menu');
    menuData = await res.json();
    displayMenu(menuData);
    if (isAdminView) renderAdminMenu();
  } catch (err) {
    console.error("Server error:", err);
  }
}

async function loadUpiConfig() {
  try {
    const res = await fetch('/api/upi-config');
    if (res.ok) {
      upiConfig = await res.json();
      const upiInput = document.getElementById('ownerUpiId');
      const nameInput = document.getElementById('ownerMerchantName');
      if (upiInput) upiInput.value = upiConfig.upiId;
      if (nameInput) nameInput.value = upiConfig.merchantName;
    }
  } catch (err) {
    console.error(err);
  }
}

async function saveUpiSettings() {
  const upiId = document.getElementById('ownerUpiId').value.trim();
  const merchantName = document.getElementById('ownerMerchantName').value.trim();
  if (!upiId) return alert("कृपया अपनी UPI ID दर्ज करें!");

  const res = await fetch('/api/upi-config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret: ownerSecret, upiId, merchantName })
  });

  if (res.ok) {
    const data = await res.json();
    upiConfig = data.upiConfig;
    alert("आपकी UPI ID सफलतापूर्वक सेव हो गई है! अब ग्राहक इसी ID पर पेमेंट करेंगे।");
  }
}

// ==================== OWNER AUTH & ADMIN ====================
function handleOwnerClick() {
  if (!ownerSecret) {
    document.getElementById('ownerModal').classList.add('open');
  } else {
    toggleAdminView();
  }
}

async function verifyOwnerLogin() {
  const secret = document.getElementById('ownerPassInput').value.trim();
  if (!secret) return alert("कृपया पासवर्ड डालें!");

  const res = await fetch('/api/owner/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret })
  });

  const data = await res.json();
  if (!res.ok) return alert(data.error);

  ownerSecret = secret;
  sessionStorage.setItem('qb_owner_secret', secret);
  document.getElementById('ownerPassInput').value = "";
  closeModal('ownerModal');
  updateOwnerBtnUI();
  toggleAdminView();
}

function logoutOwner() {
  ownerSecret = "";
  sessionStorage.removeItem('qb_owner_secret');
  isAdminView = false;
  document.getElementById('customerView').style.display = 'block';
  document.getElementById('adminView').style.display = 'none';
  updateOwnerBtnUI();
}

function updateOwnerBtnUI() {
  const btn = document.getElementById('modeSwitchBtn');
  if (!ownerSecret) {
    btn.innerText = "🔒 Owner Login";
  } else {
    btn.innerText = isAdminView ? "🏠 Customer App" : "👨‍🍳 Admin Panel";
  }
}

async function toggleAdminView() {
  isAdminView = !isAdminView;
  document.getElementById('customerView').style.display = isAdminView ? 'none' : 'block';
  document.getElementById('adminView').style.display = isAdminView ? 'block' : 'none';
  updateOwnerBtnUI();
  if (isAdminView) {
    await loadUpiConfig();
    renderAdminMenu();
    await loadAllOrdersForAdmin();
  }
}

// ==================== MENU & FILTER ====================
function displayMenu(items) {
  const foodGrid = document.getElementById('foodGrid');
  if (!foodGrid) return;
  foodGrid.innerHTML = items.length ? "" : "<p>कोई खाना नहीं मिला!</p>";

  items.forEach(function(item) {
    const mediaHtml = item.image
      ? `<img src="${item.image}" alt="${item.name}" class="food-img" onerror="this.style.display='none'">`
      : `<div style="height:150px; background:#fff0f1; display:flex; align-items:center; justify-content:center; font-size:4rem;">${item.emoji || "🍽️"}</div>`;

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

async function addNewMenuItem() {
  const name = document.getElementById('newFoodName').value.trim();
  const restaurant = document.getElementById('newFoodRest').value.trim();
  const price = parseInt(document.getElementById('newFoodPrice').value, 10);
  const category = document.getElementById('newFoodCat').value;
  const image = document.getElementById('newFoodImg').value.trim();

  if (!name || !restaurant || !price) return alert("कृपया सारी जानकारी भरें!");

  const emojiMap = { Pizza: "🍕", Biryani: "🍛", Burger: "🍔", Dessert: "🍨", Others: "🍟" };
  const item = { name, restaurant, price, category, emoji: emojiMap[category] || "🍽️", image };

  const res = await fetch('/api/menu', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret: ownerSecret, item })
  });

  if (res.ok) {
    alert(name + " मेन्यू में जुड़ गया है!");
    document.getElementById('newFoodName').value = "";
    document.getElementById('newFoodRest').value = "";
    document.getElementById('newFoodPrice').value = "";
    document.getElementById('newFoodImg').value = "";
    await loadMenuFromServer();
  }
}

function renderAdminMenu() {
  const list = document.getElementById('adminMenuList');
  if (!list) return;
  list.innerHTML = menuData.map(item => `
    <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 0; border-bottom:1px solid #f1f2f6;">
      <div><strong>${item.name}</strong> <small>(₹${item.price} • ${item.category})</small></div>
      <button onclick="deleteMenuItem(${item.id})" style="background:#ff4757; color:white; border:none; padding:4px 10px; border-radius:4px; cursor:pointer;">Delete</button>
    </div>
  `).join("");
}

async function deleteMenuItem(id) {
  if (!confirm("क्या आप इस आइटम को मेन्यू से हटाना चाहते हैं?")) return;
  const res = await fetch(`/api/menu/${id}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret: ownerSecret })
  });
  if (res.ok) {
    await loadMenuFromServer();
  }
}

// ==================== OTP LOGIN ====================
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
  document.getElementById('otpCodeInput').value = "";
}

function showSmsToast(message) {
  const toast = document.getElementById('smsToast');
  document.getElementById('smsToastText').innerHTML = message;
  toast.style.display = 'block';
  setTimeout(() => {
    toast.style.display = 'none';
  }, 12000);
}

async function sendOtp() {
  const phone = document.getElementById('userPhoneInput').value.trim();
  if (phone.length < 10) return alert("कृपया सही 10 अंकों का मोबाइल नंबर डालें!");

  const res = await fetch('/api/send-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone })
  });
  const data = await res.json();
  if (!res.ok) return alert(data.error);

  document.getElementById('displayPhone').innerText = phone;
  document.getElementById('otpStep1').style.display = 'none';
  document.getElementById('otpStep2').style.display = 'block';

  showSmsToast(`आपका QuickBite लॉगिन OTP <strong>${data.demoOtp}</strong> है। (2 मिनट तक मान्य)`);
}

async function verifyOtp() {
  const phone = document.getElementById('userPhoneInput').value.trim();
  const name = document.getElementById('userNameInput').value.trim();
  const otp = document.getElementById('otpCodeInput').value.trim();

  if (otp.length < 4) return alert("कृपया 4 अंकों का OTP दर्ज करें!");

  const res = await fetch('/api/verify-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, otp, name })
  });
  const data = await res.json();
  if (!res.ok) return alert(data.error);

  currentUser = data.user;
  localStorage.setItem('qb_user', JSON.stringify(currentUser));
  updateUserUI();
  closeModal('authModal');
  document.getElementById('smsToast').style.display = 'none';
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

// ==================== CART & PAYMENT (UPI + COD) ====================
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

function proceedToCheckout() {
  if (!currentUser) {
    alert("ऑर्डर करने से पहले कृपया OTP Login करें!");
    toggleCart();
    resetOtpForm();
    document.getElementById('authModal').classList.add('open');
    return;
  }
  if (cart.length === 0) return alert("कार्ट खाली है!");

  const address = document.getElementById('userAddress').value.trim();
  if (!address) return alert("कृपया अपना डिलीवरी पता लिखें!");

  const paymentMethod = document.getElementById('paymentMethod').value;
  const totalAmount = document.getElementById('grandTotal').innerText;

  if (paymentMethod === "Cash on Delivery (COD)") {
    submitOrderToServer(paymentMethod, "N/A (COD)");
  } else {
    // GPay / PhonePe UPI Modal खोलें
    const upiLink = `upi://pay?pa=${encodeURIComponent(upiConfig.upiId)}&pn=${encodeURIComponent(upiConfig.merchantName)}&am=${totalAmount}&cu=INR&tn=${encodeURIComponent("QuickBite Order")}`;
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(upiLink)}`;

    document.getElementById('upiPayAmount').innerText = totalAmount;
    document.getElementById('upiQrImg').src = qrUrl;
    document.getElementById('displayUpiId').innerText = `UPI ID: ${upiConfig.upiId}`;
    document.getElementById('directUpiAppBtn').href = upiLink;
    document.getElementById('utrInput').value = "";

    toggleCart();
    document.getElementById('upiPaymentModal').classList.add('open');
  }
}

function confirmUpiOrder() {
  const utr = document.getElementById('utrInput').value.trim();
  if (utr.length < 6) {
    return alert("कृपया GPay / PhonePe पेमेंट के बाद मिला Transaction / UTR नंबर दर्ज करें!");
  }
  closeModal('upiPaymentModal');
  submitOrderToServer("GPay / PhonePe (UPI)", utr);
}

async function submitOrderToServer(paymentMethod, utrNumber) {
  const address = document.getElementById('userAddress').value.trim();
  const payload = {
    customer: currentUser.name,
    phone: currentUser.phone,
    items: cart.map(i => `${i.name} (x${i.qty})`).join(", "),
    total: document.getElementById('grandTotal').innerText,
    address: address,
    payment: paymentMethod,
    utrNumber: utrNumber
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
    if (document.getElementById('cartDrawer').classList.contains('open')) {
      toggleCart();
    }
    alert("🎉 आपका ऑर्डर सफलतापूर्वक बुक हो गया है!");
    openTrackModal();
  }
}

// ==================== TRACKING & ADMIN HISTORY ====================
async function openTrackModal() {
  if (!currentUser) {
    alert("अपने ऑर्डर्स देखने के लिए कृपया पहले OTP Login करें!");
    resetOtpForm();
    document.getElementById('authModal').classList.add('open');
    return;
  }
  const res = await fetch(`/api/orders?phone=${currentUser.phone}`);
  const myOrders = await res.json();
  const box = document.getElementById('trackingDetails');

  if (!myOrders.length) {
    box.innerHTML = "<p>आपने अभी तक कोई ऑर्डर नहीं किया है।</p>";
  } else {
    box.innerHTML = myOrders.map(o => `
      <div style="border:1px solid #dfe6e9; padding:12px; border-radius:8px; margin-bottom:14px;">
        <div style="display:flex; justify-content:space-between;">
          <strong>Order #${o.id}</strong>
          <span style="color:#e23744; font-weight:bold;">₹${o.total}</span>
        </div>
        <p style="font-size:0.85rem; margin:4px 0;">${o.items}</p>
        <p style="font-size:0.8rem; color:#636e72;">💳 ${o.paymentStatus} • 📍 ${o.address}</p>
        <div class="track-steps" style="margin-top:10px; margin-bottom:4px;">
          <div class="step ${o.stage >= 1 ? 'done' : ''}">1. ऑर्डर कन्फर्म (Placed)</div>
          <div class="step ${o.stage >= 2 ? 'done' : ''}">2. खाना बन रहा है (Preparing 🍳)</div>
          <div class="step ${o.stage >= 3 ? 'done' : ''}">3. रास्ते में है (Out for Delivery 🛵)</div>
          <div class="step ${o.stage >= 4 ? 'done' : ''}">4. डिलीवर हो गया (Delivered 🎉)</div>
        </div>
      </div>
    `).join("");
  }
  document.getElementById('trackModal').classList.add('open');
}

async function loadAllOrdersForAdmin() {
  const res = await fetch('/api/orders');
  const allOrders = await res.json();
  const box = document.getElementById('adminOrderBox');
  if (!box) return;

  if (!allOrders.length) {
    box.innerHTML = "<p>अभी तक कोई ऑर्डर नहीं आया है।</p>";
    return;
  }

  const stageNames = { 1: "Placed", 2: "Preparing 🍳", 3: "Out for Delivery 🛵", 4: "Delivered 🎉" };
  box.innerHTML = allOrders.map(o => `
    <div style="border:1px solid #dfe6e9; padding:12px; border-radius:8px; margin-bottom:12px; background:#fafafa;">
      <div style="display:flex; justify-content:space-between;">
        <strong>#${o.id} - ${o.customer} (${o.phone})</strong>
        <span style="background:#ffeaa7; padding:2px 8px; border-radius:10px; font-size:0.8rem; font-weight:bold;">${stageNames[o.stage]}</span>
      </div>
      <p style="font-size:0.85rem; margin:5px 0;"><strong>आइटम्स:</strong> ${o.items}</p>
      <p style="font-size:0.82rem; color:#2d3436;"><strong>बिल:</strong> ₹${o.total} | <strong>पेमेंट:</strong> ${o.paymentStatus}</p>
      <p style="font-size:0.8rem; color:#636e72;">📍 ${o.address} • 🕒 ${o.createdAt}</p>
      <div style="margin-top:8px;">
        <button class="status-btn" onclick="updateOrderStage('${o.id}', 2)">🍳 Preparing</button>
        <button class="status-btn" onclick="updateOrderStage('${o.id}', 3)">🛵 Out for Delivery</button>
        <button class="status-btn" style="background:#2ed573;" onclick="updateOrderStage('${o.id}', 4)">🎉 Delivered</button>
      </div>
    </div>
  `).join("");
}

async function updateOrderStage(orderId, newStage) {
  const res = await fetch(`/api/orders/${orderId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret: ownerSecret, stage: newStage })
  });
  if (res.ok) {
    await loadAllOrdersForAdmin();
  }
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}
