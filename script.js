const card = document.getElementById("weatherCard");
const canvas = document.getElementById("weatherCanvas");
const ctx = canvas.getContext("2d");
const flash = document.getElementById("lightningFlash");
const glassPanel = document.getElementById("glassPanel");
const audioToggle = document.getElementById("audioToggle");
const searchForm = document.getElementById("searchForm");
const cityInput = document.getElementById("cityInput");

const PRESETS = {
  rain: {
    city: "📍 London",
    temp: "14°",
    condition: "Light Rain",
    highLow: "H:16° L:11°",
    humidity: "88%",
    wind: "18 km/h",
    feels: "12°",
    rainCount: 115,
    windForce: 65,
    hourly: [
      { time: "Now", icon: "🌧️", temp: "14°" },
      { time: "2 PM", icon: "🌧️", temp: "14°" },
      { time: "3 PM", icon: "🌦️", temp: "15°" },
      { time: "4 PM", icon: "☁️", temp: "13°" },
      { time: "5 PM", icon: "🌧️", temp: "12°" }
    ]
  },
  storm: {
    city: "📍 Kochi",
    temp: "26°",
    condition: "Thunderstorm",
    highLow: "H:29° L:24°",
    humidity: "94%",
    wind: "32 km/h",
    feels: "28°",
    rainCount: 195,
    windForce: 145,
    hourly: [
      { time: "Now", icon: "⛈️", temp: "26°" },
      { time: "8 PM", icon: "⛈️", temp: "25°" },
      { time: "9 PM", icon: "🌧️", temp: "25°" },
      { time: "10 PM", icon: "🌧️", temp: "24°" },
      { time: "11 PM", icon: "☁️", temp: "24°" }
    ]
  },
  clear: {
    city: "📍 Mumbai",
    temp: "24°",
    condition: "Clear Night",
    highLow: "H:31° L:22°",
    humidity: "68%",
    wind: "6 km/h",
    feels: "25°",
    rainCount: 0,
    windForce: 0,
    hourly: [
      { time: "Now", icon: "🌙", temp: "24°" },
      { time: "10 PM", icon: "🌙", temp: "24°" },
      { time: "11 PM", icon: "🌙", temp: "23°" },
      { time: "12 AM", icon: "🌙", temp: "23°" },
      { time: "1 AM", icon: "🌙", temp: "22°" }
    ]
  },
  sunny: {
    city: "📍 Dubai",
    temp: "33°",
    condition: "Clear & Sunny",
    highLow: "H:35° L:25°",
    humidity: "42%",
    wind: "12 km/h",
    feels: "34°",
    rainCount: 0,
    windForce: 0,
    hourly: [
      { time: "Now", icon: "☀️", temp: "33°" },
      { time: "1 PM", icon: "☀️", temp: "34°" },
      { time: "2 PM", icon: "☀️", temp: "35°" },
      { time: "3 PM", icon: "🌤️", temp: "34°" },
      { time: "4 PM", icon: "🌤️", temp: "32°" }
    ]
  }
};

// Procedural Web Audio API Sound Engine (No external MP3 files needed)
class WeatherAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.rainGain = null;
    this.windGain = null;
    this.breezeGain = null;
    this.muted = true;
    this.initialized = false;
  }

  init() {
    if (this.initialized) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0;
    this.masterGain.connect(this.ctx.destination);

    // 2-second looping pink/white noise buffer
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.96300 * b1 + white * 0.2965164;
      b2 = 0.57000 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18;
    }

    // 1. Rain ambience layer
    const rainSource = this.ctx.createBufferSource();
    rainSource.buffer = noiseBuffer;
    rainSource.loop = true;

    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = "bandpass";
    rainFilter.frequency.value = 1100;
    rainFilter.Q.value = 0.6;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;

    rainSource.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    rainSource.start();

    // 2. Storm wind layer with slow LFO swirl
    const windSource = this.ctx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 340;
    windFilter.Q.value = 2.8;

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.18;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 130;
    lfo.connect(lfoGain);
    lfoGain.connect(windFilter.frequency);
    lfo.start();

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;

    windSource.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSource.start();

    // 3. Soft night/day air layer
    const breezeSource = this.ctx.createBufferSource();
    breezeSource.buffer = noiseBuffer;
    breezeSource.loop = true;

    const breezeFilter = this.ctx.createBiquadFilter();
    breezeFilter.type = "lowpass";
    breezeFilter.frequency.value = 260;

    this.breezeGain = this.ctx.createGain();
    this.breezeGain.gain.value = 0;

    breezeSource.connect(breezeFilter);
    breezeFilter.connect(this.breezeGain);
    this.breezeGain.connect(this.masterGain);
    breezeSource.start();

    this.initialized = true;
  }

  unlock(mode) {
    this.init();
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
    if (this.muted) {
      this.muted = false;
      audioToggle.textContent = "🔊";
      this.masterGain.gain.setTargetAtTime(0.85, this.ctx.currentTime, 0.25);
    }
    this.setMode(mode);
  }

  toggleMute(mode) {
    this.init();
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
    this.muted = !this.muted;
    audioToggle.textContent = this.muted ? "🔇" : "🔊";
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.2);
    if (!this.muted) {
      this.setMode(mode);
    }
  }

  setMode(mode) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const levels = {
      rain:  { rain: 0.42, wind: 0.08, breeze: 0.05 },
      storm: { rain: 0.78, wind: 0.42, breeze: 0.05 },
      clear: { rain: 0.00, wind: 0.02, breeze: 0.26 },
      sunny: { rain: 0.00, wind: 0.04, breeze: 0.22 }
    }[mode] || { rain: 0.35, wind: 0.05, breeze: 0.05 };

    this.rainGain.gain.setTargetAtTime(levels.rain, now, 0.4);
    this.windGain.gain.setTargetAtTime(levels.wind, now, 0.4);
    this.breezeGain.gain.setTargetAtTime(levels.breeze, now, 0.4);
  }

  playThunder() {
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Sharp initial lightning crack
    const crackLen = Math.floor(this.ctx.sampleRate * 0.25);
    const crackBuf = this.ctx.createBuffer(1, crackLen, this.ctx.sampleRate);
    const crackData = crackBuf.getChannelData(0);
    for (let i = 0; i < crackLen; i++) {
      crackData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.04));
    }

    const crackSrc = this.ctx.createBufferSource();
    crackSrc.buffer = crackBuf;

    const crackFilter = this.ctx.createBiquadFilter();
    crackFilter.type = "highpass";
    crackFilter.frequency.value = 600;

    const crackGain = this.ctx.createGain();
    crackGain.gain.setValueAtTime(0.7, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    crackSrc.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(this.masterGain);
    crackSrc.start(now);

    // 2. Deep rolling thunder rumble
    const rumbleDuration = 2.6;
    const rumbleLen = Math.floor(this.ctx.sampleRate * rumbleDuration);
    const rumbleBuf = this.ctx.createBuffer(1, rumbleLen, this.ctx.sampleRate);
    const rumbleData = rumbleBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < rumbleLen; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      rumbleData[i] = last * 3.5;
    }

    const rumbleSrc = this.ctx.createBufferSource();
    rumbleSrc.buffer = rumbleBuf;

    const rumbleFilter = this.ctx.createBiquadFilter();
    rumbleFilter.type = "lowpass";
    rumbleFilter.frequency.setValueAtTime(190, now + 0.08);
    rumbleFilter.frequency.exponentialRampToValueAtTime(65, now + rumbleDuration);

    const rumbleGain = this.ctx.createGain();
    rumbleGain.gain.setValueAtTime(0.001, now);
    rumbleGain.gain.linearRampToValueAtTime(1.1, now + 0.14);
    rumbleGain.gain.exponentialRampToValueAtTime(0.001, now + rumbleDuration);

    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(this.masterGain);
    rumbleSrc.start(now + 0.05);
  }
}

const weatherAudio = new WeatherAudio();

let currentMode = "rain";
let drops = [];
let splashes = [];
let stars = [];
let bolt = [];
let lit = 0;
let lastTime = performance.now();

function resizeCanvas() {
  const rect = card.getBoundingClientRect();
  canvas.width = rect.width * devicePixelRatio;
  canvas.height = rect.height * devicePixelRatio;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
}

function createDrop() {
  const z = 0.35 + Math.random() * 0.65; // depth
  return {
    x: Math.random() * card.clientWidth,
    y: Math.random() * card.clientHeight,
    z,
    vy: 650 + 700 * z, // closer = faster
    len: 10 + 16 * z
  };
}

function createStars() {
  stars = Array.from({ length: 38 }, () => ({
    x: Math.random() * card.clientWidth,
    y: Math.random() * (card.clientHeight * 0.55),
    r: 0.6 + Math.random() * 1.4,
    phase: Math.random() * Math.PI * 2
  }));
}

function splash(x, y, z) {
  for (let i = 0; i < 3; i++) {
    splashes.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 95 * z,
      vy: -(40 + Math.random() * 75) * z,
      life: 1
    });
  }
}

function triggerLightning(targetX = card.clientWidth * (0.3 + Math.random() * 0.4)) {
  lit = 1;
  bolt = [];
  let x = targetX;
  let y = 0;
  const endY = glassPanel.offsetTop;

  while (y < endY) {
    bolt.push({ x, y });
    y += 18 + Math.random() * 22;
    x += (Math.random() - 0.5) * 34;
  }
  bolt.push({ x, y: endY });
  weatherAudio.playThunder();
}

function renderHourly(hourly) {
  const hourlyList = document.getElementById("hourlyList");
  hourlyList.innerHTML = hourly
    .map(
      (h) => `
      <div class="hour-item">
        <span>${h.time}</span>
        <span class="icon">${h.icon}</span>
        <strong>${h.temp}</strong>
      </div>`
    )
    .join("");
}

function applyMode(mode, keepCityData = false) {
  currentMode = mode;
  const data = PRESETS[mode];
  card.dataset.weather = mode;

  if (!keepCityData) {
    document.getElementById("locationName").textContent = data.city;
    document.getElementById("tempDisplay").textContent = data.temp;
    document.getElementById("conditionText").textContent = data.condition;
    document.getElementById("highLowText").textContent = data.highLow;
    document.getElementById("humidityVal").textContent = data.humidity;
    document.getElementById("windVal").textContent = data.wind;
    document.getElementById("feelsVal").textContent = data.feels;
    renderHourly(data.hourly);
  }

  drops = Array.from({ length: data.rainCount }, createDrop);
  weatherAudio.setMode(mode);
  if (mode === "storm") triggerLightning();
}

function animate(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  const w = card.clientWidth;
  const h = card.clientHeight;
  const panelTop = glassPanel.offsetTop;
  const wind = PRESETS[currentMode].windForce;

  ctx.clearRect(0, 0, w, h);

  // Twinkling stars in Night mode
  if (currentMode === "clear") {
    for (const s of stars) {
      const alpha = 0.35 + 0.65 * Math.abs(Math.sin(now * 0.002 + s.phase));
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Raindrops & splashes on top of the glass panel
  ctx.lineCap = "round";
  for (const p of drops) {
    p.y += p.vy * dt;
    p.x += wind * p.z * dt;

    if (p.z > 0.75 && p.y >= panelTop && p.y <= panelTop + 14) {
      splash(p.x, panelTop, p.z); // hits the glass
      p.y = -10;
      p.x = Math.random() * w;
    }

    if (p.y > h) {
      p.y = -10;
      p.x = Math.random() * w;
    }
    if (p.x > w) p.x = 0;

    const dx = wind * p.z * 0.025;
    ctx.strokeStyle = `rgba(215, 232, 255, ${0.22 + p.z * 0.45})`;
    ctx.lineWidth = 0.8 + p.z * 1.1;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x - dx, p.y - p.len);
    ctx.stroke();
  }

  // Splash droplets
  for (let i = splashes.length - 1; i >= 0; i--) {
    const s = splashes[i];
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 320 * dt;
    s.life -= dt * 3.2;

    if (s.life <= 0) {
      splashes.splice(i, 1);
      continue;
    }

    ctx.fillStyle = `rgba(225, 240, 255, ${s.life * 0.75})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Random lightning in Storm mode
  if (currentMode === "storm" && Math.random() < 0.008 && lit < 0.05) {
    triggerLightning();
  }

  // Lightning bolt rendering
  if (lit > 0.01 && bolt.length > 1) {
    ctx.save();
    ctx.strokeStyle = `rgba(235, 245, 255, ${lit})`;
    ctx.lineWidth = 2.4;
    ctx.shadowColor = "#9cc4ff";
    ctx.shadowBlur = 22; // lightning glow
    ctx.beginPath();
    ctx.moveTo(bolt[0].x, bolt[0].y);
    for (let i = 1; i < bolt.length; i++) {
      ctx.lineTo(bolt[i].x, bolt[i].y);
    }
    ctx.stroke();
    ctx.restore();
  }

  flash.style.opacity = lit * 0.45;
  lit *= Math.pow(0.04, dt);

  requestAnimationFrame(animate);
}

// Live City Search via Open-Meteo API
function weatherCodeToMode(code, isDay) {
  if (code >= 95) return { mode: "storm", label: "Thunderstorm", icon: "⛈️" };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { mode: "rain", label: "Rain Showers", icon: "🌧️" };
  }
  if (!isDay) return { mode: "clear", label: code <= 2 ? "Clear Night" : "Cloudy Night", icon: "🌙" };
  return { mode: "sunny", label: code <= 2 ? "Clear & Sunny" : "Partly Cloudy", icon: code <= 2 ? "☀️" : "⛅" };
}

async function fetchCityWeather(cityName) {
  const geoRes = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName)}&count=1&language=en&format=json`
  );
  const geoData = await geoRes.json();
  if (!geoData.results || !geoData.results.length) {
    throw new Error("City not found");
  }

  const place = geoData.results[0];
  const weatherRes = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m&hourly=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto`
  );
  const wData = await weatherRes.json();
  const cur = wData.current;
  const mapped = weatherCodeToMode(cur.weather_code, cur.is_day === 1);

  document.getElementById("locationName").textContent = `📍 ${place.name}`;
  document.getElementById("tempDisplay").textContent = `${Math.round(cur.temperature_2m)}°`;
  document.getElementById("conditionText").textContent = mapped.label;
  document.getElementById("highLowText").textContent = `H:${Math.round(wData.daily.temperature_2m_max[0])}° L:${Math.round(wData.daily.temperature_2m_min[0])}°`;
  document.getElementById("humidityVal").textContent = `${cur.relative_humidity_2m}%`;
  document.getElementById("windVal").textContent = `${Math.round(cur.wind_speed_10m)} km/h`;
  document.getElementById("feelsVal").textContent = `${Math.round(cur.apparent_temperature)}°`;

  const nowIdx = Math.max(0, wData.hourly.time.findIndex((t) => t >= cur.time));
  const nextFive = [];
  for (let i = 0; i < 5; i++) {
    const idx = nowIdx + i;
    if (wData.hourly.time[idx]) {
      const hourStr = i === 0 ? "Now" : new Date(wData.hourly.time[idx]).toLocaleTimeString([], { hour: "numeric" });
      const hInfo = weatherCodeToMode(wData.hourly.weather_code[idx], cur.is_day === 1);
      nextFive.push({
        time: hourStr,
        icon: hInfo.icon,
        temp: `${Math.round(wData.hourly.temperature_2m[idx])}°`
      });
    }
  }
  renderHourly(nextFive);

  document.querySelectorAll(".tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.mode === mapped.mode);
  });
  applyMode(mapped.mode, true);
}

searchForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const query = cityInput.value.trim();
  if (!query) return;
  const btn = searchForm.querySelector("button");
  btn.textContent = "...";
  try {
    await fetchCityWeather(query);
    cityInput.value = "";
  } catch {
    cityInput.value = "";
    cityInput.placeholder = "City not found — try again";
  } finally {
    btn.textContent = "Go";
  }
});

// Audio mute/unmute toggle
audioToggle.addEventListener("click", (e) => {
  e.stopPropagation();
  weatherAudio.toggleMute(currentMode);
});

// Tap anywhere on card (except controls) to unlock sound & strike lightning
card.addEventListener("click", (e) => {
  if (e.target.closest(".tab") || e.target.closest(".search-bar") || e.target.closest(".audio-btn")) {
    return;
  }
  if (weatherAudio.muted) {
    weatherAudio.unlock(currentMode);
  }
  const rect = card.getBoundingClientRect();
  triggerLightning(e.clientX - rect.left);
});

// Switch weather modes
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    if (weatherAudio.muted) {
      weatherAudio.unlock(btn.dataset.mode);
    }
    applyMode(btn.dataset.mode);
  });
});

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
createStars();
applyMode("rain");
requestAnimationFrame(animate);
