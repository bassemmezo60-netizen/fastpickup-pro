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
  } catch (e) {
    console.error(e);
  }
}
<script src="/app.js"></script>
</body>
</html>
