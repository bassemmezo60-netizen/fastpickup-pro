```javascript
const SB_PROJECT = 'qxqlmsyxrtyktnwhpivg';
const SB_URL = 'https://' + SB_PROJECT + '.supabase.co';
const SB_KEY = 'sb_publishable_8HFNdWcceULNbJ8VNrhe1w_qdWenP6o';
const HEADERS = {
  'apikey': SB_KEY,
  'Authorization': 'Bearer ' + SB_KEY,
  'Content-Type': 'application/json',
  'Prefer': 'return=representation'
};

let currentUser = null;
let allUsers = [];
let allShipments = [];
let allAttendance = [];
let allAreas = [];
let mainMap = null;
let pickMap = null;
let pickMarker = null;
let html5QrCode = null;
let currentPrintData = null;

const DEFAULT_AREAS = [
  "حدائق اكتوبر", "الشيخ زايد", "الصحراوي والخمائل والقرية الذكية", "الحي 7 الي 12",
  "المتميز وغرب سوميد", "الحي 1 الي 6", "فيصل", "الهرم", "حدائق الاهرام",
  "ضواحي الجيزة بالجيزة", "المهندسين والدقي", "اوسيم والوراق", "امبابة وبولاق",
  "السادات", "الصف", "بني سويف", "المنيا", "الفيوم", "القاهرة كلها",
  "التجمعات", "بدر", "الشروق", "كنسل كارفور", "كنسل امان", "كنسل امازون", "بيك امان", "كنسل توبي"
];

async function sbFetch(path, options) {
  options = options || {};
  const res = await fetch(SB_URL + '/rest/v1/' + path, {
    method: options.method || 'GET',
    headers: Object.assign({}, HEADERS, options.headers || {}),
    body: options.body || undefined
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText);
  }
  const txt = await res.text();
  return txt ? JSON.parse(txt) : [];
}

async function handleLogin() {
  const u = document.getElementById('loginUser').value.trim();
  const p = document.getElementById('loginPass').value.trim();
  const pin = document.getElementById('loginPin').value.trim();
  const msg = document.getElementById('loginMsg');
  msg.style.color = '#2563eb';
  msg.textContent = 'جاري التحقق من السحابة...';

  try {
    const q = 'users?username=eq.' + encodeURIComponent(u) + '&password=eq.' + encodeURIComponent(p) + '&security_pin=eq.' + encodeURIComponent(pin);
    const users = await sbFetch(q);
    if (users && users.length > 0) {
      currentUser = users[0];
      localStorage.setItem('fp_user', JSON.stringify(currentUser));
      initApp();
    } else {
      msg.style.color = '#dc2626';
      msg.textContent = 'بيانات الدخول أو كود الحماية غير صحيحة';
    }
  } catch (e) {
    msg.style.color = '#dc2626';
    msg.textContent = 'خطأ في الاتصال: ' + e.message;
  }
}

function logout() {
  localStorage.removeItem('fp_user');
  location.reload();
}

window.addEventListener('DOMContentLoaded', function() {
  const btn = document.getElementById('loginBtn');
  if (btn) btn.addEventListener('click', handleLogin);
  const saved = localStorage.getItem('fp_user');
  if (saved) {
    currentUser = JSON.parse(saved);
    initApp();
  }
});

async function initApp() {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('currentUserBadge').textContent = currentUser.name + ' (' + currentUser.role + ')';
  initMaps();
  await loadAllData();
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}

function showSection(id, el) {
  document.querySelectorAll('.section').forEach(function(s) { s.classList.remove('active'); });
  document.getElementById(id).classList.add('active');
  document.querySelectorAll('.nav-item').forEach(function(n) { n.classList.remove('active'); });
  if (el) el.classList.add('active');
  document.getElementById('pageTitle').textContent = el ? el.textContent : 'FastPickup ERP';
  if (window.innerWidth <= 768) document.getElementById('sidebar').classList.remove('open');
  if (id === 'dashboard' && mainMap) setTimeout(function() { mainMap.invalidateSize(); }, 200);
  if (id === 'newShipment' && pickMap) setTimeout(function() { pickMap.invalidateSize(); }, 200);
}

function initMaps() {
  if (typeof L === 'undefined') return;
  if (!mainMap) {
    mainMap = L.map('map').setView([30.0444, 31.2357], 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(mainMap);
  }
  if (!pickMap) {
    pickMap = L.map('pickMap').setView([30.0444, 31.2357], 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(pickMap);
    pickMap.on('click', function(e) { setPickMarker(e.latlng.lat, e.latlng.lng); });
  }
}

function setPickMarker(lat, lng) {
  if (pickMarker) pickMap.removeLayer(pickMarker);
  pickMarker = L.marker([lat, lng]).addTo(pickMap);
  document.getElementById('shCoords').value = lat.toFixed(6) + ', ' + lng.toFixed(6);
}

function getCurrentLocationForShipment() {
  if (!navigator.geolocation) return alert('المتصفح لا يدعم GPS');
  navigator.geolocation.getCurrentPosition(function(pos) {
    pickMap.setView([pos.coords.latitude, pos.coords.longitude], 15);
    setPickMarker(pos.coords.latitude, pos.coords.longitude);
  }, function() { alert('يرجى تفعيل صلاحية الموقع GPS'); });
}

async function shareMyLiveLocation() {
  if (!navigator.geolocation || !currentUser) return;
  navigator.geolocation.getCurrentPosition(async function(pos) {
    await sbFetch('live_locations', {
      method: 'POST',
      headers: { 'Prefer': 'resolution=merge-duplicates' },
      body: JSON.stringify({
        user_id: currentUser.id,
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        updated_at: new Date().toISOString()
      })
    });
    loadRadarMarkers();
  });
}

async function loadRadarMarkers() {
  if (!mainMap) return;
  try {
    const locs = await sbFetch('live_locations?select=*');
    locs.forEach(function(l) {
      const u = allUsers.find(function(x) { return x.id === l.user_id; });
      if (l.lat && l.lng) L.marker([l.lat, l.lng]).addTo(mainMap).bindPopup(u ? u.name : 'مندوب');
    });
    allShipments.forEach(function(s) {
      if (s.lat && s.lng && s.status !== 'delivered') {
        L.circleMarker([s.lat, s.lng], { color: '#dc2626', radius: 7 }).addTo(mainMap).bindPopup(s.tracking_number + ' - ' + s.customer_name);
      }
    });
  } catch (e) {}
}

async function loadAllData() {
  try {
    const res = await Promise.all([
      sbFetch('users?order=id.asc'),
      sbFetch('shipments?order=id.desc'),
      sbFetch('attendance?order=id.desc'),
      sbFetch('areas?select=*')
    ]);
    allUsers = res[0];
    allShipments = res[1];
    allAttendance = res[2];
    allAreas = res[3].length > 0 ? res[3].map(function(x) { return x.name; }) : DEFAULT_AREAS;
    populateDropdowns();
    renderStats();
    renderShipmentsTable(allShipments);
    renderAccountPortal();
    renderAttendanceTable();
    renderUsersTable();
    loadRadarMarkers();
  } catch (e) { console.error(e); }
}

function populateDropdowns() {
  const merchants = allUsers.filter(function(u) { return u.role === 'merchant' || u.role === 'admin'; });
  const couriers = allUsers.filter(function(u) { return u.role === 'courier'; });
  const drivers = allUsers.filter(function(u) { return u.role === 'driver'; });

  const shM = document.getElementById('shMerchant');
  const accF = document.getElementById('accountFilterSelect');
  const shC = document.getElementById('shCourier');
  const shD = document.getElementById('shDriver');
  const shA = document.getElementById('shArea');

  shM.innerHTML = '';
  accF.innerHTML = '';
  merchants.forEach(function(m) {
    const opt1 = document.createElement('option');
    opt1.value = m.id;
    opt1.setAttribute('data-prefix', m.track_prefix);
    opt1.textContent = m.name + ' (' + m.track_prefix + ')';
    shM.appendChild(opt1);

    const opt2 = opt1.cloneNode(true);
    accF.appendChild(opt2);
  });

  shC.innerHTML = '';
  const defC = document.createElement('option');
  defC.value = '';
  defC.textContent = '-- اختر المندوب --';
  shC.appendChild(defC);
  couriers.forEach(function(c) {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.name;
    shC.appendChild(opt);
  });

  shD.innerHTML = '';
  const defD = document.createElement('option');
  defD.value = '';
  defD.textContent = '-- بدون سائق --';
  shD.appendChild(defD);
  drivers.forEach(function(d) {
    const opt = document.createElement('option');
    opt.value = d.id;
    opt.textContent = d.name;
    shD.appendChild(opt);
  });

  shA.innerHTML = '';
  allAreas.forEach(function(a) {
    const opt = document.createElement('option');
    opt.value = a;
    opt.textContent = a;
    shA.appendChild(opt);
  });
}

function renderStats() {
  document.getElementById('stTotal').textContent = allShipments.length;
  document.getElementById('stDelivered').textContent = allShipments.filter(function(s) { return s.status === 'delivered' || s.status === 'picked_up'; }).length;
  document.getElementById('stPending').textContent = allShipments.filter(function(s) { return s.status === 'pending' || s.status === 'out_for_delivery'; }).length;
  document.getElementById('stCancelled').textContent = allShipments.filter(function(s) { return ['cancelled', 'postponed', 'delivery_failed'].indexOf(s.status) !== -1; }).length;
}

async function createShipment() {
  const mSelect = document.getElementById('shMerchant');
  const selectedOpt = mSelect.options[mSelect.selectedIndex];
  const prefix = selectedOpt ? selectedOpt.getAttribute('data-prefix') : 'FP';
  const trackNum = (prefix || 'FP') + '-' + Math.floor(100000 + Math.random() * 900000);
  const coords = document.getElementById('shCoords').value.split(',');
  const payload = {
    tracking_number: trackNum,
    merchant_id: parseInt(mSelect.value) || null,
    courier_id: parseInt(document.getElementById('shCourier').value) || null,
    driver_id: parseInt(document.getElementById('shDriver').value) || null,
    operation_type: document.getElementById('shType').value,
    customer_name: document.getElementById('shName').value.trim(),
