const API_KEY = "GnEcMJno0AyDWwHc6kWK9WSqYbucVFuOEauv7Eel";
const API_URL = "https://api.nasa.gov/planetary/apod";
const APOD_START_DATE = "1995-06-16";

const dateForm = document.getElementById("date-form");
const dateInput = document.getElementById("apod-date");
const todayButton = document.getElementById("today-button");
const statusField = document.getElementById("status");
const galleryGrid = document.getElementById("gallery-grid");

const GALLERY_SIZE = 9;
const CHUNK_DAYS = 30;

dateInput.min = APOD_START_DATE;
dateInput.max = getTodayISO();
dateInput.value = getTodayISO();

function getTodayISO() {
  return new Date().toISOString().slice(0, 10);
}

function setStatus(message, isError = false) {
  statusField.textContent = message;
  statusField.style.color = isError ? "#ff9d1e" : "#2e8540";
}

function toISODate(date) {
  return date.toISOString().slice(0, 10);
}

function getDateWindow(endDateValue, count) {
  const endDate = new Date(`${endDateValue}T00:00:00`);
  const minDate = new Date(`${APOD_START_DATE}T00:00:00`);
  const startDate = new Date(endDate);
  startDate.setDate(startDate.getDate() - (count - 1));

  if (startDate < minDate) {
    return {
      start: APOD_START_DATE,
      end: endDateValue,
    };
  }

  return {
    start: toISODate(startDate),
    end: endDateValue,
  };
}

async function fetchApodsInRange(startDate, endDate) {
  const query = new URLSearchParams({
    api_key: API_KEY,
    start_date: startDate,
    end_date: endDate,
  });

  const response = await fetch(`${API_URL}?${query.toString()}`);

  if (!response.ok) {
    throw new Error(`NASA API error: ${response.status}`);
  }

  const data = await response.json();
  return Array.isArray(data) ? data : [data];
}

function filterAndSortImages(apods) {
  return apods
    .filter((item) => item.media_type === "image")
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

async function preloadImage(url) {
  return new Promise((resolve) => {
    const image = new Image();

    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
    image.src = url;
  });
}

async function preloadApodImages(apods) {
  const checks = await Promise.all(apods.map((item) => preloadImage(item.url)));
  return apods.filter((_, index) => checks[index]);
}

async function fetchRecentImages(endDateValue, count) {
  const minDate = new Date(`${APOD_START_DATE}T00:00:00`);
  const seenDates = new Set();
  const collected = [];
  let cursor = new Date(`${endDateValue}T00:00:00`);

  while (collected.length < count && cursor >= minDate) {
    const windowEnd = toISODate(cursor);
    const windowStartDate = new Date(cursor);
    windowStartDate.setDate(windowStartDate.getDate() - (CHUNK_DAYS - 1));

    if (windowStartDate < minDate) {
      windowStartDate.setTime(minDate.getTime());
    }

    const windowStart = toISODate(windowStartDate);
    const data = await fetchApodsInRange(windowStart, windowEnd);
    const imageItems = filterAndSortImages(data);

    for (const item of imageItems) {
      if (seenDates.has(item.date)) {
        continue;
      }

      seenDates.add(item.date);
      collected.push(item);

      if (collected.length === count) {
        break;
      }
    }

    cursor.setDate(windowStartDate.getDate() - 1);
  }

  return collected.slice(0, count);
}

function renderGallery(apods) {
  galleryGrid.innerHTML = "";

  if (!apods.length) {
    galleryGrid.innerHTML = '<div class="loading-shell">No gallery items found.</div>';
    return;
  }

  const sortedApods = [...apods].sort((a, b) => new Date(b.date) - new Date(a.date));

  for (const item of sortedApods) {
    const card = document.createElement("article");
    card.className = "gallery-item";

    const thumb = document.createElement("img");
    thumb.className = "gallery-thumb";
    thumb.src = item.url;
    thumb.alt = item.title;
    thumb.loading = "lazy";

    const meta = document.createElement("div");
    meta.className = "gallery-meta";

    const title = document.createElement("h3");
    title.className = "gallery-title";
    title.textContent = item.title;

    const date = document.createElement("p");
    date.className = "gallery-date";
    date.textContent = item.date;

    const detailButton = document.createElement("button");
    detailButton.type = "button";
    detailButton.className = "detail-button";
    detailButton.textContent = "View Details";

    const explanation = document.createElement("p");
    explanation.className = "gallery-explanation";
    explanation.hidden = true;
    explanation.textContent = item.explanation;

    const fullImageLink = document.createElement("a");
    fullImageLink.className = "detail-link";
    fullImageLink.href = item.hdurl || item.url;
    fullImageLink.target = "_blank";
    fullImageLink.rel = "noopener noreferrer";
    fullImageLink.textContent = "Open Original";
    fullImageLink.hidden = true;

    detailButton.addEventListener("click", () => {
      const isHidden = explanation.hidden;
      explanation.hidden = !isHidden;
      fullImageLink.hidden = !isHidden;
      detailButton.textContent = isHidden ? "Hide Details" : "View Details";
      setStatus(`Showing details for ${item.date}.`);
    });

    meta.append(title, date, detailButton, explanation, fullImageLink);
    card.append(thumb, meta);
    galleryGrid.appendChild(card);
  }
}

async function loadLatestApod() {
  const latestDate = getTodayISO();
  galleryGrid.innerHTML = '<div class="loading-shell">Loading gallery...</div>';
  setStatus("Fetching latest gallery from NASA...");

  try {
    const imageApods = await fetchRecentImages(latestDate, GALLERY_SIZE);
    const readyApods = await preloadApodImages(imageApods);
    renderGallery(readyApods);

    if (readyApods[0]) {
      dateInput.value = readyApods[0].date;
    }

    setStatus(`Loaded ${readyApods.length} recent images.`);
  } catch (error) {
    galleryGrid.innerHTML = '<div class="loading-shell">Unable to load gallery.</div>';
    setStatus("Could not fetch the gallery right now. Please try again.", true);
    console.error(error);
  }
}

async function loadGalleryForDate(endDateValue) {
  galleryGrid.innerHTML = '<div class="loading-shell">Loading gallery...</div>';
  setStatus("Fetching selected gallery window...");

  try {
    const imageApods = await fetchRecentImages(endDateValue, GALLERY_SIZE);
    const readyApods = await preloadApodImages(imageApods);
    renderGallery(readyApods);
    setStatus(`Loaded ${readyApods.length} images up to ${endDateValue}.`);
  } catch (error) {
    galleryGrid.innerHTML = '<div class="loading-shell">Unable to load gallery.</div>';
    setStatus("Could not load that date range right now.", true);
    console.error(error);
  }
}

dateForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const selectedDate = dateInput.value;
  loadGalleryForDate(selectedDate);
});

todayButton.addEventListener("click", () => {
  const today = getTodayISO();
  dateInput.value = today;
  loadGalleryForDate(today);
});

loadLatestApod();
