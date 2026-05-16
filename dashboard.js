/* ═══════════════════════════════════════════════════════════════
   VEHICLE DASHBOARD — dashboard.js
   Features: Manual Drive (↑↓), Gear Shifting (G/B), Alerts
   ═══════════════════════════════════════════════════════════════ */

'use strict';

/* ──────────────────────────────────────────────
   VEHICLE STATE
   ────────────────────────────────────────────── */
const state = {
  // Driving
  speed:        0,        // km/h  (current)
  rpm:          0.8,      // ×1000
  gear:         'D',      // P | R | N | D
  gearIndex:    1,        // for D1-D6 simulation
  accelerating: false,
  braking:      false,
  maxSpeed:     240,

  // Fuel
  fuelPct:      0.68,     // 0.0 – 1.0
  tankLitres:   55,

  // Engine Temp
  engineTemp:   92,       // °C

  // Trip
  tripKm:       0,
  odoKm:        12847,
  topSpeed:     0,
  driveSecs:    0,
  speedSamples: [],       // for avg speed

  // Alerts (flags to prevent spam)
  alerts: {
    lowFuel:    false,
    veryLowFuel:false,
    overheat:   false,
    overspeed:  false,
  }
};

/* Gear D speed limits (km/h) */
const GEAR_SPEED_LIMITS = [0, 30, 60, 100, 140, 180, 240];
const SPEED_LIMIT = 120;

/* ──────────────────────────────────────────────
   FRONT-CAM VIDEO — Pothole timestamps (seconds)
   These mark moments in sdv.mp4 where a pothole
   is visible. Edit to match your actual video.
   ────────────────────────────────────────────── */
const POTHOLE_TIMESTAMPS = [5, 18, 34, 52, 70, 90]; // seconds into video
const POTHOLE_WINDOW     = 2.5;  // warn ±2.5s around each timestamp

/* DOM refs for camera */
let camVideo, camSpeedVal, camRateBadge, camPausedOverlay, potholeAlert;

function initCamVideo() {
  camVideo         = document.getElementById('frontCamVideo');
  camSpeedVal      = document.getElementById('camSpeedVal');
  camRateBadge     = document.getElementById('camRateBadge');
  camPausedOverlay = document.getElementById('camPausedOverlay');
  potholeAlert     = document.getElementById('potholeAlert');

  if (!camVideo) return;
  // Autoplay on first user gesture (browsers block autoplay otherwise)
  camVideo.play().catch(() => {
    document.addEventListener('click', () => camVideo.play(), { once: true });
    document.addEventListener('keydown', () => camVideo.play(), { once: true });
  });
}

let potholeAlertTimeout = null;

function updateCamVideo() {
  if (!camVideo) return;
  const spd = state.speed;

  /* ── UPDATE speed HUD ── */
  camSpeedVal.textContent = Math.round(spd);

  /* ── PLAYBACK RATE ──
     speed 0       → paused (brake applied) or 0.05× idle
     speed 1-40    → 0.3× – 1.0× (slow, city feel)
     speed 40-120  → 1.0× – 2.5× (normal to fast)
     speed 120-240 → 2.5× – 4.0× (highway, very fast)
  */
  if (state.braking && spd < 5) {
    // Nearly stopped with brake — pause video
    if (!camVideo.paused) camVideo.pause();
    camPausedOverlay.classList.remove('hidden');
    camRateBadge.textContent = '⏸';
    camRateBadge.className = 'cam-rate-badge fast';
  } else {
    if (camVideo.paused) camVideo.play().catch(()=>{});
    camPausedOverlay.classList.add('hidden');

    let rate;
    if (spd <= 0) {
      rate = 0.08; // idle crawl
    } else if (spd <= 40) {
      rate = 0.3 + (spd / 40) * 0.7;       // 0.3 → 1.0
    } else if (spd <= 120) {
      rate = 1.0 + ((spd - 40) / 80) * 1.5; // 1.0 → 2.5
    } else {
      rate = 2.5 + ((spd - 120) / 120) * 1.5; // 2.5 → 4.0
    }
    // Braking: scale rate down proportionally
    if (state.braking) rate = Math.max(0.05, rate * 0.25);

    rate = Math.min(4, Math.max(0.05, rate));
    camVideo.playbackRate = rate;

    const rateStr = rate.toFixed(1) + '×';
    camRateBadge.textContent = rateStr;
    camRateBadge.className = 'cam-rate-badge' +
      (rate >= 3 ? ' vfast' : rate >= 1.5 ? ' fast' : '');
  }

  /* ── POTHOLE DETECTION ──
     If current video time is near a pothole timestamp AND speed > 40,
     show the pothole warning.
  */
  if (spd > 40) {
    const t = camVideo.currentTime;
    const nearPothole = POTHOLE_TIMESTAMPS.some(
      pt => Math.abs(t - pt) < POTHOLE_WINDOW
    );
    if (nearPothole) {
      potholeAlert.classList.remove('hidden');
      // Also fire a dashboard alert (non-spamming)
      if (!potholeAlertTimeout) {
        queueAlert('overheat', '🕳️', 'POTHOLE DETECTED',
          `Pothole ahead — speed ${Math.round(spd)} km/h. Slow down!`);
        potholeAlertTimeout = setTimeout(() => { potholeAlertTimeout = null; }, 6000);
      }
    } else {
      potholeAlert.classList.add('hidden');
    }
  } else {
    potholeAlert.classList.add('hidden');
  }

  /* ── CAR GLOW intensity reflects speed ── */
  const glowIntensity = 0.2 + (spd / 240) * 0.6;
  document.getElementById('carGlow').style.background =
    `radial-gradient(ellipse, rgba(30,144,255,${glowIntensity}) 0%, transparent 70%)`;
}


const $ = id => document.getElementById(id);
const speedValEl    = $('speedVal');
const rpmValEl      = $('rpmVal');
const odoValEl      = $('odoVal');
const tripDistEl    = $('tripDist');
const avgSpeedEl    = $('avgSpeed');
const topSpeedEl    = $('topSpeedVal');
const driveTimeEl   = $('driveTime');
const fuelPctEl     = $('fuelPctDisplay');
const fuelBarFill   = $('fuelBarFill');
const fuelRangeEl   = $('fuelRange');
const fuelIconEl    = $('fuelIcon');
const tempValEl     = $('tempValDisplay');
const tempBarFill   = $('tempBarFill');
const tempIconEl    = $('tempIcon');
const systemStatus  = $('systemStatus');
const alertOverlay  = $('alertOverlay');
const alertToast    = $('alertToast');
const alertIconEl   = $('alertIcon');
const alertTitleEl  = $('alertTitle');
const alertMsgEl    = $('alertMsg');
const alertBadge    = $('alertBadge');

/* ──────────────────────────────────────────────
   CANVAS DRAWING — SPEEDOMETER
   ────────────────────────────────────────────── */
function drawSpeedo(speed) {
  const canvas = $('speedCanvas');
  const ctx    = canvas.getContext('2d');
  const cx = 140, cy = 150, r = 120;
  ctx.clearRect(0, 0, 280, 280);

  const startAngle = Math.PI * 0.75;
  const endAngle   = Math.PI * 2.25;
  const totalArc   = endAngle - startAngle;

  // Track BG
  ctx.beginPath();
  ctx.arc(cx, cy, r, startAngle, endAngle);
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 16; ctx.lineCap = 'round'; ctx.stroke();

  // Blue zone (0–180)
  const blueEnd = startAngle + totalArc * (180 / 240);
  const g1 = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
  g1.addColorStop(0, '#1e90ff'); g1.addColorStop(1, '#00cfff');
  ctx.beginPath(); ctx.arc(cx, cy, r, startAngle, blueEnd);
  ctx.strokeStyle = g1; ctx.lineWidth = 16; ctx.lineCap = 'round'; ctx.stroke();

  // Red zone (180–240)
  ctx.beginPath(); ctx.arc(cx, cy, r, blueEnd, endAngle);
  ctx.strokeStyle = '#ff2030'; ctx.lineWidth = 16; ctx.lineCap = 'round'; ctx.stroke();

  // Speed fill glow arc
  if (speed > 0) {
    const fillEnd = startAngle + totalArc * (speed / 240);
    const fg = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
    fg.addColorStop(0, '#1e90ff'); fg.addColorStop(0.7, '#00d4ff'); fg.addColorStop(1, '#1e90ff');
    ctx.beginPath(); ctx.arc(cx, cy, r + 2, startAngle, fillEnd);
    ctx.strokeStyle = fg; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.shadowColor = '#1e90ff'; ctx.shadowBlur = 12; ctx.stroke(); ctx.shadowBlur = 0;
  }

  // Tick marks & labels
  [0,20,40,60,80,100,120,140,160,180,200,220,240].forEach(v => {
    const angle = startAngle + totalArc * (v / 240);
    const big   = v % 40 === 0;
    const len   = big ? 18 : 10;
    const x1 = cx + (r - 26) * Math.cos(angle);
    const y1 = cy + (r - 26) * Math.sin(angle);
    const x2 = cx + (r - 26 - len) * Math.cos(angle);
    const y2 = cy + (r - 26 - len) * Math.sin(angle);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.strokeStyle = big ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = big ? 2 : 1; ctx.stroke();
    if (big) {
      const lx = cx + (r - 50) * Math.cos(angle);
      const ly = cy + (r - 50) * Math.sin(angle);
      ctx.font = 'bold 13px Orbitron, monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(v, lx, ly);
    }
  });

  // Speed limit marker (120 km/h)
  const limitAngle = startAngle + totalArc * (SPEED_LIMIT / 240);
  const lmx1 = cx + (r - 8) * Math.cos(limitAngle);
  const lmy1 = cy + (r - 8) * Math.sin(limitAngle);
  const lmx2 = cx + (r - 30) * Math.cos(limitAngle);
  const lmy2 = cy + (r - 30) * Math.sin(limitAngle);
  ctx.beginPath(); ctx.moveTo(lmx1, lmy1); ctx.lineTo(lmx2, lmy2);
  ctx.strokeStyle = '#ffd600'; ctx.lineWidth = 2.5; ctx.stroke();

  // Needle
  const needleAngle = startAngle + totalArc * Math.min(speed, 240) / 240;
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(needleAngle);
  const ng = ctx.createLinearGradient(0, 0, r - 40, 0);
  ng.addColorStop(0, 'rgba(255,255,255,0.9)'); ng.addColorStop(1, 'rgba(30,144,255,0)');
  ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(r - 40, 0);
  ctx.strokeStyle = ng; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.shadowColor = '#1e90ff'; ctx.shadowBlur = 10; ctx.stroke(); ctx.shadowBlur = 0;
  ctx.restore();

  // Center dot
  ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#1e90ff'; ctx.shadowColor = '#1e90ff'; ctx.shadowBlur = 20; ctx.fill(); ctx.shadowBlur = 0;
  ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
}

/* ──────────────────────────────────────────────
   CANVAS DRAWING — MINI GAUGE (fuel / temp)
   ────────────────────────────────────────────── */
function drawMiniGauge(id, pct, color1, color2) {
  const canvas = $(id);
  const ctx    = canvas.getContext('2d');
  const cx = 35, cy = 38, r = 28;
  ctx.clearRect(0, 0, 70, 70);

  const start = Math.PI * 0.8, end = Math.PI * 2.2;
  ctx.beginPath(); ctx.arc(cx, cy, r, start, end);
  ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.stroke();

  if (pct > 0) {
    const fillEnd = start + (end - start) * Math.min(pct, 1);
    const g = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
    g.addColorStop(0, color1); g.addColorStop(1, color2);
    ctx.beginPath(); ctx.arc(cx, cy, r, start, fillEnd);
    ctx.strokeStyle = g; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.shadowColor = color2; ctx.shadowBlur = 8; ctx.stroke(); ctx.shadowBlur = 0;
  }

  ctx.beginPath(); ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,144,255,0.15)'; ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(30,144,255,0.3)'; ctx.lineWidth = 1; ctx.stroke();
}

/* ──────────────────────────────────────────────
   CANVAS DRAWING — RPM GAUGE
   ────────────────────────────────────────────── */
function drawRPM(rpm) {
  const canvas = $('rpmCanvas');
  const ctx    = canvas.getContext('2d');
  const cx = 30, cy = 130, r = 200;
  ctx.clearRect(0, 0, 240, 140);

  const startAngle = Math.PI * 1.1, endAngle = Math.PI * 1.9;
  const total = endAngle - startAngle;

  ctx.beginPath(); ctx.arc(cx, cy, r, startAngle, endAngle);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 18; ctx.lineCap = 'round'; ctx.stroke();

  const blueEnd = startAngle + total * (6 / 8);
  const g1 = ctx.createLinearGradient(cx, cy - r, cx + r, cy);
  g1.addColorStop(0, '#1e90ff'); g1.addColorStop(1, '#00cfff');
  ctx.beginPath(); ctx.arc(cx, cy, r, startAngle, blueEnd);
  ctx.strokeStyle = g1; ctx.lineWidth = 18; ctx.lineCap = 'round'; ctx.stroke();

  ctx.beginPath(); ctx.arc(cx, cy, r, blueEnd, endAngle);
  ctx.strokeStyle = '#ff2030'; ctx.lineWidth = 18; ctx.lineCap = 'round'; ctx.stroke();

  if (rpm > 0) {
    const fillEnd = startAngle + total * (Math.min(rpm, 8) / 8);
    const fg = ctx.createLinearGradient(cx, cy - r, cx + r, cy);
    fg.addColorStop(0, '#1e90ff'); fg.addColorStop(1, '#00d4ff');
    ctx.beginPath(); ctx.arc(cx, cy, r + 1, startAngle, fillEnd);
    ctx.strokeStyle = fg; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.shadowColor = '#1e90ff'; ctx.shadowBlur = 14; ctx.stroke(); ctx.shadowBlur = 0;
  }

  for (let i = 0; i <= 8; i++) {
    const ang = startAngle + total * (i / 8);
    const lx  = cx + (r - 28) * Math.cos(ang);
    const ly  = cy + (r - 28) * Math.sin(ang);
    ctx.font = '11px Orbitron, monospace';
    ctx.fillStyle = i >= 6 ? '#ff4040' : 'rgba(255,255,255,0.5)';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(i, lx, ly);
    const tx1 = cx + (r - 10) * Math.cos(ang), ty1 = cy + (r - 10) * Math.sin(ang);
    const tx2 = cx + (r - 18) * Math.cos(ang), ty2 = cy + (r - 18) * Math.sin(ang);
    ctx.beginPath(); ctx.moveTo(tx1, ty1); ctx.lineTo(tx2, ty2);
    ctx.strokeStyle = i >= 6 ? 'rgba(255,64,48,0.6)' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5; ctx.stroke();
  }
}

/* ──────────────────────────────────────────────
   ALERT SYSTEM
   ────────────────────────────────────────────── */
let alertQueue  = [];
let alertActive = false;

function queueAlert(type, icon, title, msg) {
  // Don't duplicate active type
  if (alertQueue.some(a => a.type === type)) return;
  alertQueue.push({ type, icon, title, msg });
  if (!alertActive) showNextAlert();
}

function showNextAlert() {
  if (alertQueue.length === 0) { alertActive = false; return; }
  alertActive = true;
  const a = alertQueue.shift();

  alertToast.className = `alert-toast type-${a.type}`;
  alertIconEl.textContent  = a.icon;
  alertTitleEl.textContent = a.title;
  alertMsgEl.textContent   = a.msg;
  alertBadge.style.display = 'block';

  if (a.type === 'fuel' || a.type === 'overheat') {
    alertOverlay.classList.remove('hidden');
  }

  alertToast.classList.remove('hidden');

  // Auto-dismiss after 5s
  setTimeout(() => dismissAlert(), 5000);
}

function dismissAlert() {
  alertToast.classList.add('hidden');
  alertOverlay.classList.add('hidden');
  setTimeout(() => {
    alertActive = false;
    if (alertQueue.length > 0) showNextAlert();
    else alertBadge.style.display = 'none';
  }, 300);
}
window.dismissAlert = dismissAlert;

/* ──────────────────────────────────────────────
   ALERT CHECKS (called every physics tick)
   ────────────────────────────────────────────── */
function checkAlerts() {
  const { fuelPct, engineTemp, speed, alerts } = state;

  // ── LOW FUEL (15%) ──
  if (fuelPct <= 0.15 && fuelPct > 0.05 && !alerts.lowFuel) {
    alerts.lowFuel = true;
    queueAlert('fuel','⛽','LOW FUEL WARNING',`Fuel at ${Math.round(fuelPct*100)}% — approx. ${Math.round(fuelPct*500)} km remaining.`);
    $('wi-lights').classList.add('active');
  }
  // ── VERY LOW FUEL (5%) ──
  if (fuelPct <= 0.05 && !alerts.veryLowFuel) {
    alerts.veryLowFuel = true;
    queueAlert('fuel','🚨','CRITICAL FUEL LEVEL',`Less than ${Math.round(fuelPct*500)} km range! Find a fuel station immediately.`);
  }
  // Reset flag if refuelled (demo: won't happen but good practice)
  if (fuelPct > 0.20) { alerts.lowFuel = false; alerts.veryLowFuel = false; }

  // ── OVERHEAT (108°C) ──
  if (engineTemp >= 108 && !alerts.overheat) {
    alerts.overheat = true;
    queueAlert('overheat','🌡️','ENGINE OVERHEAT',`Engine temp ${Math.round(engineTemp)}°C — reduce speed to cool down.`);
    $('wi-engine').classList.add('active');
  }
  if (engineTemp < 105) { alerts.overheat = false; $('wi-engine').classList.remove('active'); }

  // ── OVERSPEED (120 km/h) ──
  if (speed > SPEED_LIMIT && !alerts.overspeed) {
    alerts.overspeed = true;
    queueAlert('speed','🚦','SPEED LIMIT EXCEEDED',`Current speed ${Math.round(speed)} km/h — limit is ${SPEED_LIMIT} km/h.`);
    speedValEl.classList.add('overspeed');
  }
  if (speed <= SPEED_LIMIT) {
    alerts.overspeed = false;
    speedValEl.classList.remove('overspeed');
  }

  // ── SYSTEM STATUS BADGE ──
  if (fuelPct <= 0.05 || engineTemp >= 115) {
    systemStatus.className = 'all-normal danger';
    systemStatus.textContent = '⚠ Critical Warning';
  } else if (fuelPct <= 0.15 || engineTemp >= 108 || speed > SPEED_LIMIT) {
    systemStatus.className = 'all-normal warning';
    systemStatus.textContent = '⚠ Check Warnings';
  } else {
    systemStatus.className = 'all-normal';
    systemStatus.textContent = '✓ All Systems Normal';
  }
}

/* ──────────────────────────────────────────────
   FUEL DISPLAY UPDATE
   ────────────────────────────────────────────── */
function updateFuelDisplay() {
  const pct  = Math.max(0, state.fuelPct);
  const disp = Math.round(pct * 100);
  const range = Math.round(pct * 500);

  fuelPctEl.innerHTML = `${disp}<span style="font-size:18px;color:var(--text-dim)">%</span>`;
  fuelPctEl.className = `fuel-pct${pct < 0.15 ? ' low' : ''}`;
  fuelRangeEl.innerHTML = `— <span>${range} km</span> Range`;
  fuelBarFill.style.width = (pct * 100) + '%';

  let barColor = 'linear-gradient(to right,#ff3040,#ffd600,#00e676)';
  if (pct < 0.15)      barColor = 'linear-gradient(to right,#ff1020,#ff4040)';
  else if (pct < 0.30) barColor = 'linear-gradient(to right,#ff3040,#ffd600)';
  fuelBarFill.style.background = barColor;

  const c1 = pct < 0.15 ? '#ff1020' : pct < 0.30 ? '#ff6d00' : '#ffd600';
  const c2 = pct < 0.15 ? '#ff4040' : pct < 0.30 ? '#ffd600' : '#00e676';
  drawMiniGauge('fuelCanvas', pct, c1, c2);
  fuelIconEl.style.fill = pct < 0.15 ? '#ff3040' : 'var(--text-dim)';
}

/* ──────────────────────────────────────────────
   TEMP DISPLAY UPDATE
   ────────────────────────────────────────────── */
function updateTempDisplay() {
  const t   = Math.min(Math.max(state.engineTemp, 60), 130);
  const pct = (t - 60) / 70;

  tempValEl.innerHTML = `${Math.round(t)}<span style="font-size:18px;color:var(--text-dim)">°C</span>`;
  tempValEl.className = `temp-val${t >= 115 ? ' danger' : t >= 108 ? ' hot' : ''}`;

  tempBarFill.style.width = (pct * 100) + '%';
  let barColor = 'linear-gradient(to right,#42a5f5,#ff3040)';
  if (t > 110) barColor = 'linear-gradient(to right,#ffd600,#ff1020)';
  tempBarFill.style.background = barColor;

  const c1 = t > 110 ? '#ff6d00' : '#42a5f5';
  const c2 = t > 110 ? '#ff1020' : '#ff3040';
  drawMiniGauge('tempCanvas', pct, c1, c2);
  tempIconEl.style.fill = t >= 115 ? '#ff3040' : t >= 108 ? '#ffd600' : 'var(--text-dim)';
}

/* ──────────────────────────────────────────────
   GEAR SELECTOR
   ────────────────────────────────────────────── */
function setGear(gear) {
  const prev = state.gear;
  state.gear = gear;
  if (gear === 'D') state.gearIndex = Math.max(state.gearIndex, 1);

  // Update DOM
  document.querySelectorAll('.gear').forEach(el => {
    el.classList.toggle('active', el.dataset.gear === gear);
  });

  // Animate active gear badge
  const activeEl = document.querySelector(`.gear[data-gear="${gear}"]`);
  if (activeEl) {
    activeEl.classList.add('flash');
    setTimeout(() => activeEl.classList.remove('flash'), 300);
  }

  // Behavior per gear
  if (gear === 'P') { state.speed = 0; state.rpm = 0.6; }
  if (gear === 'N') { state.rpm  = Math.max(state.rpm * 0.4, 0.6); }
  if (gear === 'R') { state.gearIndex = 0; }

  // Gear shift notification
  if (prev !== gear) {
    queueAlert('gear', '⚙️', `Gear: ${gear}`,
      gear === 'D' ? 'Drive mode engaged' :
      gear === 'R' ? 'Reverse engaged — check surroundings' :
      gear === 'N' ? 'Neutral — engine idling' :
      'Park — brakes applied');
  }
}

// Gear click handlers
document.querySelectorAll('.gear').forEach(el => {
  el.addEventListener('click', () => setGear(el.dataset.gear));
});

/* Shift up / down within D gears */
function shiftUp() {
  if (state.gear !== 'D') { setGear('D'); return; }
  if (state.gearIndex < 6) {
    state.gearIndex++;
    flashGearLabel(`D${state.gearIndex}`);
  }
}
function shiftDown() {
  if (state.gear === 'P' || state.gear === 'R') return;
  if (state.gearIndex > 1) {
    state.gearIndex--;
    flashGearLabel(`D${state.gearIndex}`);
  } else {
    setGear('N');
  }
}

let gearLabelTimeout;
function flashGearLabel(label) {
  const el = document.querySelector('.gear[data-gear="D"]');
  if (!el) return;
  el.textContent = label;
  clearTimeout(gearLabelTimeout);
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 300);
  gearLabelTimeout = setTimeout(() => { el.textContent = 'D'; }, 1200);
}

/* ──────────────────────────────────────────────
   PHYSICS ENGINE (runs at 60fps via rAF)
   ────────────────────────────────────────────── */
const ACCEL_RATE  = 18;   // km/h per second per gear factor
const BRAKE_RATE  = 40;   // km/h per second
const COAST_RATE  = 6;    // natural deceleration
const FUEL_TICK   = 1/60; // seconds per frame

let lastTimestamp = null;

function physicsLoop(timestamp) {
  if (!lastTimestamp) lastTimestamp = timestamp;
  const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.1); // seconds, capped
  lastTimestamp = timestamp;

  // ── SPEED PHYSICS ──
  const gearFactor  = state.gearIndex / 6;       // higher gear = slower accel but higher top
  const gearTopSpeed = GEAR_SPEED_LIMITS[state.gearIndex] || 0;

  if (state.gear === 'P') {
    state.speed = 0;
  } else if (state.gear === 'N') {
    // Coast to stop
    state.speed = Math.max(0, state.speed - COAST_RATE * dt);
  } else if (state.gear === 'R') {
    // Reverse: max 30 km/h
    if (state.accelerating) state.speed = Math.min(30, state.speed + ACCEL_RATE * 0.5 * dt);
    else if (state.braking)  state.speed = Math.max(0, state.speed - BRAKE_RATE * dt);
    else                     state.speed = Math.max(0, state.speed - COAST_RATE * dt);
  } else {
    // Drive
    if (state.accelerating) {
      const accel = ACCEL_RATE * (1 + gearFactor * 0.5) * dt;
      state.speed = Math.min(gearTopSpeed, state.speed + accel);
    } else if (state.braking) {
      state.speed = Math.max(0, state.speed - BRAKE_RATE * dt);
    } else {
      state.speed = Math.max(0, state.speed - COAST_RATE * dt);
    }

    // Auto upshift / downshift
    if (state.speed > gearTopSpeed * 0.97 && state.gearIndex < 6) shiftUp();
    if (state.speed < GEAR_SPEED_LIMITS[state.gearIndex - 1] * 0.5 && state.gearIndex > 1) {
      state.gearIndex--;
      flashGearLabel(`D${state.gearIndex}`);
    }
  }

  // ── RPM ──
  if (state.gear === 'P' || state.gear === 'N') {
    state.rpm = state.accelerating ? Math.min(2.5, state.rpm + 1.5 * dt) : Math.max(0.7, state.rpm - 1.2 * dt);
  } else {
    const rpmTarget = state.gear === 'R'
      ? 1.5 + (state.speed / 30) * 2
      : 0.8 + (state.speed / gearTopSpeed) * 6.5 + (Math.random() * 0.15 - 0.075);
    state.rpm += (rpmTarget - state.rpm) * 0.12;
    state.rpm  = Math.max(0.6, Math.min(7.9, state.rpm));
  }

  // ── TRIP / ODO ──
  const kmThisFrame = (state.speed * dt) / 3600;
  state.tripKm += kmThisFrame;
  state.odoKm  += kmThisFrame;
  if (state.speed > state.topSpeed) state.topSpeed = state.speed;

  // Speed samples for avg (keep last 60)
  state.speedSamples.push(state.speed);
  if (state.speedSamples.length > 3600) state.speedSamples.shift();

  // ── FUEL DEPLETION ──
  if (state.fuelPct > 0 && state.gear !== 'P' && state.speed > 0) {
    const litresPer100 = 5 + (state.speed / 240) * 12;
    const litresUsed   = (kmThisFrame / 100) * litresPer100;
    state.fuelPct -= litresUsed / state.tankLitres;
    state.fuelPct  = Math.max(0, state.fuelPct);
  }

  // ── ENGINE TEMP ──
  const targetTemp = state.gear === 'P'
    ? 75 + Math.random() * 2
    : 80 + (state.speed / 240) * 38 + (state.rpm > 5 ? 8 : 0) + (Math.random() * 3 - 1.5);
  state.engineTemp += (targetTemp - state.engineTemp) * 0.015;

  // ── RENDER ──
  renderDashboard();
  checkAlerts();
  updateCamVideo();

  requestAnimationFrame(physicsLoop);
}

/* ──────────────────────────────────────────────
   RENDER — update all DOM / canvas
   ────────────────────────────────────────────── */
let renderThrottle = 0;
function renderDashboard() {
  const spd = Math.round(state.speed);

  // Speed & RPM (every frame — smooth)
  speedValEl.textContent = spd;
  rpmValEl.textContent   = state.rpm.toFixed(1);
  drawSpeedo(state.speed);
  drawRPM(state.rpm);

  // Throttle heavier updates to every ~6 frames
  renderThrottle++;
  if (renderThrottle < 6) return;
  renderThrottle = 0;

  // ODO / Trip
  odoValEl.textContent  = `${Math.round(state.odoKm).toLocaleString()} km`;
  tripDistEl.textContent = `${state.tripKm.toFixed(1)} km`;
  topSpeedEl.textContent = `${Math.round(state.topSpeed)} km/h`;

  const avgSpd = state.speedSamples.length
    ? state.speedSamples.reduce((a,b) => a+b, 0) / state.speedSamples.length
    : 0;
  avgSpeedEl.textContent = `${Math.round(avgSpd)} km/h`;

  // Fuel & temp
  updateFuelDisplay();
  updateTempDisplay();
}

/* ──────────────────────────────────────────────
   DRIVE TIMER
   ────────────────────────────────────────────── */
setInterval(() => {
  if (state.gear !== 'P') state.driveSecs++;
  const h = String(Math.floor(state.driveSecs / 3600)).padStart(2, '0');
  const m = String(Math.floor((state.driveSecs % 3600) / 60)).padStart(2, '0');
  const s = String(state.driveSecs % 60).padStart(2, '0');
  driveTimeEl.textContent = `${h}:${m}:${s}`;
}, 1000);

/* ──────────────────────────────────────────────
   CLOCK
   ────────────────────────────────────────────── */
function updateClock() {
  const now  = new Date();
  let h      = now.getHours(), m = now.getMinutes();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  $('clockDisplay').textContent =
    `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')} ${ampm}`;
}
updateClock();
setInterval(updateClock, 10000);

/* ──────────────────────────────────────────────
   KEYBOARD CONTROLS
   ────────────────────────────────────────────── */
const keyMap = {
  'ArrowUp':   'accel',
  'ArrowDown': 'brake',
  'KeyG':      'shiftUp',
  'KeyB':      'shiftDown',
  'KeyN':      'neutral',
  'KeyP':      'park',
  'KeyR':      'reverse',
  'KeyD':      'drive',
};

function getKeyBadge(action) {
  const map = { accel:'↑', brake:'↓', shiftUp:'G', shiftDown:'B', neutral:'N' };
  return map[action];
}

const accelBtn = createPedalBtn('⬆', 'ACCEL', 'accel');
const brakeBtn = createPedalBtn('⬇', 'BRAKE', 'brake');

function createPedalBtn(arrow, label, type) {
  const wrap = document.createElement('div');
  wrap.className = 'pedal-btn';
  wrap.innerHTML = `<span style="font-size:16px">${arrow}</span><span>${label}</span>`;
  wrap.addEventListener('pointerdown', () => {
    if (type === 'accel') { state.accelerating = true; wrap.classList.add('accel-active'); }
    else                  { state.braking      = true; wrap.classList.add('brake-active'); }
  });
  const stop = () => {
    if (type === 'accel') { state.accelerating = false; wrap.classList.remove('accel-active'); }
    else                  { state.braking      = false; wrap.classList.remove('brake-active'); }
  };
  wrap.addEventListener('pointerup',    stop);
  wrap.addEventListener('pointerleave', stop);
  return wrap;
}

// Pedal indicators panel
const pedalPanel = document.createElement('div');
pedalPanel.className = 'pedal-indicators';
pedalPanel.appendChild(accelBtn);
pedalPanel.appendChild(brakeBtn);
document.body.appendChild(pedalPanel);

document.addEventListener('keydown', e => {
  const action = keyMap[e.code];
  if (!action) return;
  e.preventDefault();

  if (action === 'accel')     { state.accelerating = true; accelBtn.classList.add('accel-active'); }
  else if (action === 'brake'){ state.braking      = true; brakeBtn.classList.add('brake-active'); }
  else if (action === 'shiftUp')   shiftUp();
  else if (action === 'shiftDown') shiftDown();
  else if (action === 'neutral')   setGear('N');
  else if (action === 'park')      setGear('P');
  else if (action === 'reverse')   setGear('R');
  else if (action === 'drive')     setGear('D');

  // Visual key badge feedback
  const badge = document.querySelector(`.key-badge[data-key="${e.code}"]`);
  if (badge) { badge.classList.add('pressed'); }
});

document.addEventListener('keyup', e => {
  const action = keyMap[e.code];
  if (action === 'accel') { state.accelerating = false; accelBtn.classList.remove('accel-active'); }
  if (action === 'brake') { state.braking      = false; brakeBtn.classList.remove('brake-active'); }

  const badge = document.querySelector(`.key-badge[data-key="${e.code}"]`);
  if (badge) badge.classList.remove('pressed');
});

// Tag key badges with codes for visual feedback
document.querySelectorAll('.key-badge').forEach(b => {
  const txt = b.textContent.trim();
  const codeMap = { '↑':'ArrowUp','↓':'ArrowDown','N':'KeyN','G':'KeyG','B':'KeyB' };
  if (codeMap[txt]) b.dataset.key = codeMap[txt];
});

/* ──────────────────────────────────────────────
   NAV CLICK
   ────────────────────────────────────────────── */
document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active','nav-bg'));
    item.classList.add('active','nav-bg');
  });
});

/* ──────────────────────────────────────────────
   BOOT SEQUENCE
   ────────────────────────────────────────────── */
// Initial gear → Drive
setGear('D');
state.gearIndex = 1;

// Initial renders
drawSpeedo(0);
drawMiniGauge('fuelCanvas', 0.68, '#ffd600', '#00e676');
drawMiniGauge('tempCanvas', 0.70, '#42a5f5', '#ff3040');
drawRPM(0.8);
updateFuelDisplay();
updateTempDisplay();

// Start physics loop
requestAnimationFrame(physicsLoop);

// Init front camera
initCamVideo();

// Boot message
setTimeout(() => {
  queueAlert('gear','🚗','Dashboard Ready','Use ↑ to accelerate, ↓ to brake. G / B to shift gears.');
}, 800);
