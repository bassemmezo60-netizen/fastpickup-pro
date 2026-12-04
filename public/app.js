const SB_URL = 'https://supabase.co';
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
    const err = await res.text();
    throw new Error(err);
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
  msg.textContent = 'جاري الاتصال بالسحابة...';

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

async function initApp() {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('currentUserBadge').textContent = currentUser.name + ' (' + currentUser.role + ')';
  initMaps();
  await loadAllData();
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
    pickMap.on('click', function(e) {
      if (pickMarker) pickMap.removeLayer(pickMarker);
      pickMarker = L.marker([e.latlng.lat, e.latlng.lng]).addTo(pickMap);
      document.getElementById('shCoords').value = e.latlng.lat.toFixed(6) + ', ' + e.latlng.lng.toFixed(6);
    });
  }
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

function populateDropdowns() {
  const merchants = allUsers.filter(function(u) { return u.role === 'merchant' || u.role === 'admin'; });
  const couriers = allUsers.filter(function(u) { return u.role === 'courier'; });
  const drivers = allUsers.filter(function(u) { return u.role === 'driver'; });

  const shM = document.getElementById('shMerchant');
  const accF = document.getElementById('accountFilterSelect');
  shM.innerHTML = '';
  accF.innerHTML = '';
  merchants.forEach(function(m) {
    const o1 = document.createElement('option');
    o1.value = m.id;
    o1.setAttribute('data-prefix', m.track_prefix);
    o1.textContent = m.name + ' (' + m.track_prefix + ')';
    shM.appendChild(o1);
    accF.appendChild(o1.cloneNode(true));
  });

  const shC = document.getElementById('shCourier');
  shC.innerHTML = '<option value="">-- اختر المندوب --</option>';
  couriers.forEach(function(c) {
    const o = document.createElement('option');
    o.value = c.id;
    o.textContent = c.name;
    shC.appendChild(o);
  });

  const shD = document.getElementById('shDriver');
  shD.innerHTML = '<option value="">-- بدون سائق --</option>';
  drivers.forEach(function(d) {
    const o = document.createElement('option');
    o.value = d.id;
    o.textContent = d.name;
    shD.appendChild(o);
  });

  const shA = document.getElementById('shArea');
  shA.innerHTML = '';
  allAreas.forEach(function(a) {
    const o = document.createElement('option');
    o.value = a;
    o.textContent = a;
    shA.appendChild(o);
  });
}

function renderStats() {
  document.getElementById('stTotal').textContent = allShipments.length;
  document.getElementById('stDelivered').textContent = allShipments.filter(function(s) { return s.status === 'delivered' || s.status === 'picked_up'; }).length;
  document.getElementById('stPending').textContent = allShipments.filter(function(s) { return s.status === 'pending' || s.status === 'out_for_delivery'; }).length;
  document.getElementById('stCancelled').textContent = allShipments.filter(function(s) { return ['cancelled', 'postponed', 'delivery_failed'].indexOf(s.status) !== -1; }).length;
}

function makeRow(items) {
  const tr = document.createElement('tr');
  items.forEach(function(item) {
    const td = document.createElement('td');
    if (typeof item === 'string' || typeof item === 'number') td.textContent = item;
    else if (item) td.appendChild(item);
    tr.appendChild(td);
  });
  return tr;
}

function renderShipmentsTable(list) {
  const tbody = document.getElementById('shipmentsTableBody');
  tbody.innerHTML = '';
  list.forEach(function(s) {
    const m = allUsers.find(function(u) { return u.id === s.merchant_id; });
    const c = allUsers.find(function(u) { return u.id === s.courier_id; });
    const d = allUsers.find(function(u) { return u.id === s.driver_id; });
    const crew = (c ? c.name : 'غير مسند') + (d ? ' + ' + d.name : '');

    const box = document.createElement('div');
    const pBtn = document.createElement('button');
    pBtn.type = 'button';
    pBtn.className = 'btn btn-primary';
    pBtn.style.padding = '4px 8px';
    pBtn.textContent = 'طباعة';
    pBtn.onclick = function() { openPrintModal(s); };
    box.appendChild(pBtn);

    if (s.lat && s.lng) {
      const aGps = document.createElement('a');
      aGps.href = 'https://google.com' + s.lat + ',' + s.lng;
      aGps.target = '_blank';
      aGps.textContent = ' [خريطة]';
      box.appendChild(aGps);
    }
    if (s.product_photo_url) {
      const a1 = document.createElement('a');
      a1.href = s.product_photo_url;
      a1.target = '_blank';
      a1.textContent = ' [المنتج]';
      box.appendChild(a1);
    }
    if (s.waybill_photo_url) {
      const a2 = document.createElement('a');
      a2.href = s.waybill_photo_url;
      a2.target = '_blank';
      a2.textContent = ' [البوليصة]';
      box.appendChild(a2);
    }

    tbody.appendChild(makeRow([
      s.tracking_number, m ? m.name : '-', s.operation_type,
      s.customer_name + ' (' + s.customer_phone + ')',
      (s.area || '') + ' - ' + s.address,
      (s.item_description || '-') + ' (' + s.pieces + ')',
      crew, s.status + (s.notes ? ' - ' + s.notes : ''), box
    ]));
  });
}

function renderAccountPortal() {
  const mId = parseInt(document.getElementById('accountFilterSelect').value);
  const list = allShipments.filter(function(s) { return s.merchant_id === mId; });
  const total = list.reduce(function(a, b) { return a + Number(b.cod_amount || 0); }, 0);
  document.getElementById('accountSummary').textContent = 'إجمالي الشحنات: ' + list.length + ' | إجمالي المبالغ: ' + total + ' ج.م';

  const tbody = document.getElementById('accountTableBody');
  tbody.innerHTML = '';
  list.forEach(function(s) {
    const pDiv = document.createElement('div');
    if (s.product_photo_url) {
      const a1 = document.createElement('a');
      a1.href = s.product_photo_url;
      a1.target = '_blank';
      a1.textContent = '[المنتج] ';
      pDiv.appendChild(a1);
    }
    if (s.waybill_photo_url) {
      const a2 = document.createElement('a');
      a2.href = s.waybill_photo_url;
      a2.target = '_blank';
      a2.textContent = '[البوليصة]';
      pDiv.appendChild(a2);
    }
    tbody.appendChild(makeRow([
      s.tracking_number, s.operation_type, s.customer_name, s.address,
      s.item_description || '-', s.cod_amount + ' ج.م', s.status, pDiv
    ]));
  });
}

function renderAttendanceTable() {
  const tbody = document.getElementById('attendanceTableBody');
  tbody.innerHTML = '';
  allAttendance.forEach(function(a) {
    const u = allUsers.find(function(x) { return x.id === a.user_id; });
    const cin = a.check_in ? new Date(a.check_in).toLocaleTimeString('ar-EG') : '-';
    const cout = a.check_out ? new Date(a.check_out).toLocaleTimeString('ar-EG') : '-';
    const loc = a.lat ? (a.lat.toFixed(4) + ',' + a.lng.toFixed(4)) : '-';
    tbody.appendChild(makeRow([u ? u.name : String(a.user_id), a.date, cin, cout, loc]));
  });
}

function renderUsersTable() {
  const tbody = document.getElementById('usersTableBody');
  tbody.innerHTML = '';
  allUsers.forEach(function(u) {
    let actionEl = 'المدير';
    if (u.username !== 'admin') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-danger';
      btn.style.padding = '4px 8px';
      btn.textContent = 'حذف';
      btn.onclick = async function() {
        if (!confirm('حذف الحساب؟')) return;
        await sbFetch('users?id=eq.' + u.id, { method: 'DELETE' });
        await loadAllData();
      };
      actionEl = btn;
    }
    tbody.appendChild(makeRow([u.name, u.username, u.role, u.track_prefix, u.phone || '-', actionEl]));
  });
}

function openPrintModal(s) {
  currentPrintData = s;
  document.getElementById('prTrack').textContent = s.tracking_number;
  document.getElementById('prName').textContent = s.customer_name;
  document.getElementById('prPhone').textContent = s.customer_phone;
  document.getElementById('prAddress').textContent = (s.area || '') + ' - ' + s.address;
  document.getElementById('prItem').textContent = s.item_description || 'طرد';
  document.getElementById('prPieces').textContent = s.pieces || 1;
  document.getElementById('prCod').textContent = s.cod_amount || 0;
  if (typeof QRious !== 'undefined') {
    new QRious({ element: document.getElementById('prQrCanvas'), value: s.tracking_number, size: 80, level: 'H' });
  }
  document.getElementById('printModal').style.display = 'flex';
}

async function printViaBluetooth() {
  if (!currentPrintData) return;
  try {
    if (!navigator.bluetooth) { window.print(); return; }
    const dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb'] });
    const srv = await dev.gatt.connect();
    const svc = await srv.getPrimaryService('000018f0-0000-1000-8000-00805f9b34fb');
    const chr = await svc.getCharacteristic('00002af1-0000-1000-8000-00805f9b34fb');
    const s = currentPrintData;
    await chr.writeValue(new TextEncoder().encode('\nFastPickup\nTrack: ' + s.tracking_number + '\nClient: ' + s.customer_name + '\nPhone: ' + s.customer_phone + '\nCOD: ' + s.cod_amount + ' EGP\n----------\n\n'));
    alert('تم الإرسال لطابعة البلوتوث!');
  } catch (e) { window.print(); }
}

function exportToExcel(arr, name) {
  if (!arr || !arr.length) return alert('لا توجد بيانات');
  const keys = Object.keys(arr[0]);
  const csv = [keys.join(',')].concat(arr.map(function(r) {
    return keys.map(function(k) { return '"' + String(r[k] == null ? '' : r[k]).replace(/"/g, '""') + '"'; }).join(',');
  })).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
  a.download = name + '.csv';
  a.click();
}

async function uploadPhoto(file, folder) {
  if (!file) return null;
  const path = folder + '/' + Date.now() + '_' + file.name.replace(/[^a-zA-Z0-9.]/g, '');
  const res = await fetch(SB_URL + '/storage/v1/object/pickup-media/' + path, {
    method: 'POST',
    headers: { 'apikey': SB_KEY, 'Authorization': 'Bearer ' + SB_KEY },
    body: file
  });
  return res.ok ? (SB_URL + '/storage/v1/object/public/pickup-media/' + path) : null;
}

window.addEventListener('DOMContentLoaded', function() {
    console.error
