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
let mainMap = null, pickMap = null, pickMarker = null, html5QrCode = null, currentPrintData = null;

const DEFAULT_AREAS = [
    "حدائق اكتوبر", "الشيخ زايد", "الصحراوي والخمائل والقرية الذكية", "الحي 7 الي 12",
    "المتميز وغرب سوميد", "الحي 1 الي 6", "فيصل", "الهرم", "حدائق الاهرام",
    "ضواحي الجيزة بالجيزة", "المهندسين والدقي", "اوسيم والوراق", "امبابة وبولاق",
    "السادات", "الصف", "بني سويف", "المنيا", "الفيوم", "القاهرة كلها",
    "التجمعات", "بدر", "الشروق", "كنسل كارفور", "كنسل امان", "كنسل امازون", "بيك امان", "كنسل توبي"
];

async function sbFetch(path, options = {}) {
    const res = await fetch(SB_URL + '/rest/v1/' + path, {
        ...options,
        headers: { ...HEADERS, ...(options.headers || {}) }
    });
    if (!res.ok) throw new Error(await res.text());
    const txt = await res.text();
    return txt ? JSON.parse(txt) : [];
}

async function handleLogin() {
    const u = document.getElementById('loginUser').value.trim();
    const p = document.getElementById('loginPass').value.trim();
    const pin = document.getElementById('loginPin').value.trim();
    const msg = document.getElementById('loginMsg');
    msg.style.color = '#2563eb';
    msg.textContent = '⏳ جاري الاتصال بالسحابة والتحقق...';

    try {
        const users = await sbFetch(`users?username=eq.${encodeURIComponent(u)}&password=eq.${encodeURIComponent(p)}&security_pin=eq.${encodeURIComponent(pin)}`);
        if (users && users.length > 0) {
            currentUser = users[0];
            localStorage.setItem('fp_user', JSON.stringify(currentUser));
            initApp();
        } else {
            msg.style.color = '#dc2626';
            msg.textContent = '❌ بيانات الدخول أو كود الحماية غير صحيحة';
        }
    } catch (e) {
        msg.style.color = '#dc2626';
        msg.textContent = '❌ خطأ في الاتصال: ' + e.message;
    }
}

function logout() {
    localStorage.removeItem('fp_user');
    location.reload();
}

window.addEventListener('DOMContentLoaded', () => {
    const saved = localStorage.getItem('fp_user');
    if (saved) {
        currentUser = JSON.parse(saved);
        initApp();
    }
});

async function initApp() {
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('currentUserBadge').textContent = `👤 ${currentUser.name} (${currentUser.role})`;
    initMaps();
    await loadAllData();
}

function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('open');
}

function showSection(id, el) {
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    if (el) el.classList.add('active');
    document.getElementById('pageTitle').textContent = el ? el.textContent : 'FastPickup ERP';
    if (window.innerWidth <= 768) document.getElementById('sidebar').classList.remove('open');
    if (id === 'dashboard' && mainMap) setTimeout(() => mainMap.invalidateSize(), 200);
    if (id === 'newShipment' && pickMap) setTimeout(() => pickMap.invalidateSize(), 200);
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
        pickMap.on('click', e => setPickMarker(e.latlng.lat, e.latlng.lng));
    }
}

function setPickMarker(lat, lng) {
    if (pickMarker) pickMap.removeLayer(pickMarker);
    pickMarker = L.marker([lat, lng]).addTo(pickMap);
    document.getElementById('shCoords').value = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

function getCurrentLocationForShipment() {
    if (!navigator.geolocation) return alert('المتصفح لا يدعم GPS');
    navigator.geolocation.getCurrentPosition(pos => {
        pickMap.setView([pos.coords.latitude, pos.coords.longitude], 15);
        setPickMarker(pos.coords.latitude, pos.coords.longitude);
    }, () => alert('يرجى تفعيل صلاحية الموقع GPS'));
}

async function shareMyLiveLocation() {
    if (!navigator.geolocation || !currentUser) return;
    navigator.geolocation.getCurrentPosition(async pos => {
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
        locs.forEach(l => {
            const u = allUsers.find(x => x.id === l.user_id);
            if (l.lat && l.lng) L.marker([l.lat, l.lng]).addTo(mainMap).bindPopup(`<b>🚚 ${u ? u.name : 'مندوب'}</b>`);
        });
        allShipments.forEach(s => {
            if (s.lat && s.lng && s.status !== 'delivered') {
                L.circleMarker([s.lat, s.lng], { color: '#dc2626', radius: 7 }).addTo(mainMap).bindPopup(`<b>📦 ${s.tracking_number}</b><br>${s.customer_name}`);
            }
        });
    } catch (e) {}
}

async function loadAllData() {
    try {
        const [u, s, a, ar] = await Promise.all([
            sbFetch('users?order=id.asc'),
            sbFetch('shipments?order=id.desc'),
            sbFetch('attendance?order=id.desc'),
            sbFetch('areas?select=*')
        ]);
        allUsers = u;
        allShipments = s;
        allAttendance = a;
        allAreas = ar.length > 0 ? ar.map(x => x.name) : DEFAULT_AREAS;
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

function populateDropdowns() {
    const merchants = allUsers.filter(u => u.role === 'merchant' || u.role === 'admin');
    const couriers = allUsers.filter(u => u.role === 'courier');
    const drivers = allUsers.filter(u => u.role === 'driver');
    document.getElementById('shMerchant').innerHTML = merchants.map(m => `<option value="${m.id}" data-prefix="${m.track_prefix}">${m.name} (${m.track_prefix})</option>`).join('');
    document.getElementById('accountFilterSelect').innerHTML = merchants.map(m => `<option value="${m.id}">${m.name} (${m.track_prefix})</option>`).join('');
    document.getElementById('shCourier').innerHTML = `<option value="">-- اختر المندوب --</option>` + couriers.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
    document.getElementById('shDriver').innerHTML = `<option value="">-- بدون سائق --</option>` + drivers.map(d => `<option value="${d.id}">${d.name}</option>`).join('');
    document.getElementById('shArea').innerHTML = allAreas.map(a => `<option value="${a}">${a}</option>`).join('');
}

function renderStats() {
    document.getElementById('stTotal').textContent = allShipments.length;
    document.getElementById('stDelivered').textContent = allShipments.filter(s => s.status === 'delivered' || s.status === 'picked_up').length;
    document.getElementById('stPending').textContent = allShipments.filter(s => s.status === 'pending' || s.status === 'out_for_delivery').length;
    document.getElementById('stCancelled').textContent = allShipments.filter(s => ['cancelled', 'postponed', 'delivery_failed'].includes(s.status)).length;
}

async function createShipment() {
    const mSelect = document.getElementById('shMerchant');
    const prefix = mSelect.options[mSelect.selectedIndex]?.dataset?.prefix || 'FP';
    const trackNum = `${prefix}-${Math.floor(100000 + Math.random() * 900000)}`;
    const coords = document.getElementById('shCoords').value.split(',');
    const payload = {
        tracking_number: trackNum,
        merchant_id: parseInt(mSelect.value) || null,
        courier_id: parseInt(document.getElementById('shCourier').value) || null,
        driver_id: parseInt(document.getElementById('shDriver').value) || null,
        operation_type: document.getElementById('shType').value,
        customer_name: document.getElementById('shName').value.trim(),
        customer_phone: document.getElementById('shPhone').value.trim(),
        area: document.getElementById('shArea').value,
        address: document.getElementById('shAddress').value.trim(),
        item_description: document.getElementById('shItem').value.trim(),
        pieces: parseInt(document.getElementById('shPieces').value) || 1,
        cod_amount: parseFloat(document.getElementById('shCod').value) || 0,
        lat: coords[0] ? parseFloat(coords[0]) : null,
        lng: coords[1] ? parseFloat(coords[1]) : null
    };
    if (!payload.customer_name || !payload.customer_phone) return alert('يرجى إدخال اسم العميل ورقم الهاتف');
    await sbFetch('shipments', { method: 'POST', body: JSON.stringify(payload) });
    alert(`✅ تم إصدار البوليصة بنجاح برقم تراك: ${trackNum}`);
    await loadAllData();
    openPrintModal(payload);
}

function renderShipmentsTable(list) {
    document.getElementById('shipmentsTableBody').innerHTML = list.map(s => {
        const m = allUsers.find(u => u.id === s.merchant_id)?.name || '-';
