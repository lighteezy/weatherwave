// ── State ──
let currentCity = null; // Stores the last successfully searched city name

// Weather code -> description + emoji
// Maps Open-Meteo WMO weather codes to text and emoji
function describeCode(code) {
  const map = {
    0:  ['Clear sky', '☀️'],
    1:  ['Mainly clear', '🌤️'],
    2:  ['Partly cloudy', '⛅'],
    3:  ['Overcast', '☁️'],
    45: ['Foggy', '🌫️'],
    48: ['Icy fog', '🌫️'],
    51: ['Light drizzle', '🌦️'],
    53: ['Drizzle', '🌦️'],
    55: ['Heavy drizzle', '🌧️'],
    61: ['Light rain', '🌧️'],
    63: ['Rain', '🌧️'],
    65: ['Heavy rain', '🌧️'],
    71: ['Light snow', '🌨️'],
    73: ['Snow', '❄️'],
    75: ['Heavy snow', '❄️'],
    77: ['Snow grains', '🌨️'],
    80: ['Rain showers', '🌦️'],
    81: ['Rain showers', '🌦️'],
    82: ['Violent showers', '⛈️'],
    85: ['Snow showers', '🌨️'],
    86: ['Heavy snow showers', '❄️'],
    95: ['Thunderstorm', '⛈️'],
    96: ['Thunderstorm + hail', '⛈️'],
    99: ['Thunderstorm + hail', '⛈️'],
  };
  return map[code] || ['Unknown', '🌡️'];
}

// Geocoding: city name -> lat/lon using Open-Meteo Geocoding API
async function geocodeCity(city) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Geocoding request failed.');
  const data = await res.json();
  if (!data.results || data.results.length === 0) throw new Error(`City "${city}" not found.`);
  return data.results[0]; // returns { name, country, latitude, longitude }
}

// Fetch weather data from Open-Meteo
async function fetchWeather(lat, lon) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}`
    + `&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,precipitation,weather_code`
    + `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum`
    + `&timezone=auto&forecast_days=5`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Weather API request failed.');
  return res.json();
}

// UI Helpers

// Show an error message in the error box
function showError(msg) {
  const el = document.getElementById('error-msg');
  el.textContent = msg;
  el.style.display = 'block';
}

// Hide the error message box
function hideError() {
  document.getElementById('error-msg').style.display = 'none';
}

// Toggle the loading spinner
function setLoading(on) {
  document.getElementById('loading').style.display = on ? 'block' : 'none';
}

// Main search function
// Accepts an optional cityOverride
async function searchWeather(cityOverride) {
  const input = document.getElementById('city-input');
  const city = cityOverride || input.value.trim();

  // Validate input
  if (!city) { showError('Please enter a city name.'); return; }

  hideError();
  setLoading(true);

  // Hide previous results while loading
  document.getElementById('current-weather').style.display = 'none';
  document.getElementById('forecast').style.display = 'none';

  try {
    // Step 1: Geocode the city name to get coordinates
    const geo = await geocodeCity(city);

    // Step 2: Fetch weather for those coordinates
    const data = await fetchWeather(geo.latitude, geo.longitude);
    const cur = data.current;
    const daily = data.daily;

    // Save city name for the "Save to Favorites" button
    currentCity = geo.name + (geo.country ? `, ${geo.country}` : '');

    // Clear input field after successful search
    if (!cityOverride) input.value = '';

    // Render Current Weather
    const [desc, emoji] = describeCode(cur.weather_code);

    document.getElementById('cw-city').textContent = currentCity;
    document.getElementById('cw-coords').textContent =
      `${geo.latitude.toFixed(2)}°N, ${geo.longitude.toFixed(2)}°E`;
    document.getElementById('cw-temp').textContent = `${Math.round(cur.temperature_2m)}°C`;
    document.getElementById('cw-desc').textContent = `${emoji} ${desc}`;
    document.getElementById('cw-feels').textContent = `${Math.round(cur.apparent_temperature)}°C`;
    document.getElementById('cw-humidity').textContent = `${cur.relative_humidity_2m}%`;
    document.getElementById('cw-wind').textContent = `${Math.round(cur.wind_speed_10m)} km/h`;
    document.getElementById('cw-precip').textContent = `${cur.precipitation} mm`;

    document.getElementById('current-weather').style.display = 'block';

    // Render 5-Day Forecast
    const grid = document.getElementById('forecast-grid');
    grid.innerHTML = ''; // Clear previous forecast cards

    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    for (let i = 0; i < daily.time.length; i++) {
      const date = new Date(daily.time[i]);
      const dayName = i === 0 ? 'Today' : days[date.getDay()];
      const [fdesc, femoji] = describeCode(daily.weather_code[i]);
      const tMin = Math.round(daily.temperature_2m_min[i]);
      const tMax = Math.round(daily.temperature_2m_max[i]);
      const precip = daily.precipitation_sum[i];

      // Normalize bar width to a visual scale -10°C to 35°C range
      const barW = Math.max(20, Math.min(100, ((tMax + 10) / 45) * 100));

      // Create forecast card element dynamically
      const card = document.createElement('div');
      card.className = 'forecast-card';
      card.innerHTML = `
        <div class="forecast-day">${dayName}</div>
        <div class="forecast-icon">${femoji}</div>
        <div class="forecast-desc">${fdesc}</div>
        <div class="temp-bar-wrap">
          <div class="temp-range"><span>${tMin}°</span><span>${tMax}°</span></div>
          <div class="temp-bar" style="width:${barW}%"></div>
        </div>
        <div class="forecast-precip">💧 ${precip} mm</div>
      `;
      grid.appendChild(card);
    }

    document.getElementById('forecast').style.display = 'block';

  } catch (err) {
    // Error handling: display user-friendly message if API call fails
    showError(err.message || 'Something went wrong. Please try again.');
  } finally {
    // Always hide the loading spinner when done
    setLoading(false);
  }
}

// localStorage: Favorites

// Read saved favorites from localStorage
function getFavorites() {
  try {
    return JSON.parse(localStorage.getItem('ww_favorites')) || [];
  } catch {
    return []; // Return empty array if data is corrupted
  }
}

// Write favorites array to localStorage
function saveFavorites(list) {
  localStorage.setItem('ww_favorites', JSON.stringify(list));
}

// Save currently displayed city to favorites
function saveFavorite() {
  if (!currentCity) return;
  const favs = getFavorites();

  // Prevent duplicates
  if (favs.includes(currentCity)) {
    showError(`"${currentCity}" is already in your favorites.`);
    return;
  }

  favs.push(currentCity);
  saveFavorites(favs);
  renderFavorites();
}

// Remove a city from favorites
function removeFavorite(city) {
  const favs = getFavorites().filter(f => f !== city);
  saveFavorites(favs);
  renderFavorites();
}

// Render saved favorites as clickable chips in the UI
function renderFavorites() {
  const favs = getFavorites();
  const section = document.getElementById('favorites-section');
  const list = document.getElementById('fav-list');
  list.innerHTML = ''; // Clear existing chips

  // Hide section if no favorites
  if (favs.length === 0) {
    section.style.display = 'none';
    return;
  }

  section.style.display = 'block';

  // Create a chip for each saved city
  favs.forEach(city => {
    const chip = document.createElement('div');
    chip.className = 'fav-chip';
    chip.innerHTML = `
      <button onclick="searchWeather('${city.replace(/'/g, "\\'")}')">${city}</button>
      <button class="remove" onclick="removeFavorite('${city.replace(/'/g, "\\'")}')">✕</button>
    `;
    list.appendChild(chip);
  });
}

// Event Listeners

// Allow pressing Enter in the search input to trigger search
document.getElementById('city-input').addEventListener('keydown', e => {
  if (e.key === 'Enter') searchWeather();
});

// On page load: restore saved favorites from localStorage
renderFavorites();