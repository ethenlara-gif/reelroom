const DB_NAME = "reelroom-library";
const DB_VERSION = 1;
const STORE = "movies";
const KEY_PREF = "reelroom-omdb-key";
const grid = document.querySelector("#movie-grid");
const emptyState = document.querySelector("#empty-state");
const addDialog = document.querySelector("#add-dialog");
const detailDialog = document.querySelector("#detail-dialog");
const settingsDialog = document.querySelector("#settings-dialog");
let activeFilter = "all";
let selectedMovieId = null;
let currentObjectUrl = null;
let searchTerm = "";

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function storeMovie(movie) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).put(movie);
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error); };
    transaction.onabort = () => { db.close(); reject(transaction.error); };
  });
}

async function readMovies() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => { db.close(); resolve(request.result); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

async function updateMovie(id, changes) {
  const movies = await readMovies();
  const movie = movies.find((item) => item.id === id);
  if (!movie) return;
  await storeMovie({ ...movie, ...changes });
  renderMovies();
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function makePoster(movie, className = "") {
  const poster = movie.poster && movie.poster !== "N/A"
    ? `<img src="${escapeHtml(movie.poster)}" alt="" loading="lazy" />`
    : `<div class="poster-placeholder">${escapeHtml(movie.title)}</div>`;
  return `<div class="${className}" data-tone="${Math.abs(hashCode(movie.title)) % 5}"><span class="poster-mark">REELROOM</span>${poster}</div>`;
}

function hashCode(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0;
  return hash;
}

async function renderMovies() {
  let movies;
  try {
    movies = await readMovies();
  } catch (error) {
    console.error("Could not read the movie library.", error);
    emptyState.classList.add("visible");
    document.querySelector("#empty-title").textContent = "Could not open your movie library";
    document.querySelector("#empty-copy").textContent = "Try reloading this page in a browser with IndexedDB enabled.";
    return;
  }
  const visible = movies
    .filter((movie) => activeFilter !== "favorites" || movie.favorite)
    .filter((movie) => movie.title.toLowerCase().includes(searchTerm.toLowerCase()))
    .sort((a, b) => {
      const sort = document.querySelector("#sort-select").value;
      if (sort === "title") return a.title.localeCompare(b.title);
      if (sort === "year") return (Number(b.year) || 0) - (Number(a.year) || 0);
      return b.addedAt - a.addedAt;
    });

  document.querySelector("#all-count").textContent = movies.length;
  document.querySelector("#movie-count").textContent = `${visible.length} ${visible.length === 1 ? "film" : "films"}`;
  document.querySelector("#library-title").textContent = activeFilter === "favorites" ? "Your favorites" : "Your collection";
  grid.innerHTML = visible.map((movie) => `
    <article class="movie-card" data-movie-id="${escapeHtml(movie.id)}" tabindex="0" role="button" aria-label="View ${escapeHtml(movie.title)} details">
      <div class="poster" data-tone="${Math.abs(hashCode(movie.title)) % 5}">
        ${movie.poster && movie.poster !== "N/A" ? `<img src="${escapeHtml(movie.poster)}" alt="" loading="lazy" />` : `<div class="poster-placeholder">${escapeHtml(movie.title)}</div>`}
        <span class="poster-mark">REELROOM</span>
        <button class="favorite-toggle ${movie.favorite ? "favorited" : ""}" data-favorite-id="${escapeHtml(movie.id)}" aria-label="${movie.favorite ? "Remove from" : "Add to"} favorites">${movie.favorite ? "♥" : "♡"}</button>
        ${movie.file ? '<span class="play-badge">▶ READY TO PLAY</span>' : ""}
      </div>
      <div class="movie-meta"><h3 class="movie-title">${escapeHtml(movie.title)}</h3><span class="movie-year">${escapeHtml(movie.year || "Year unknown")}</span></div>
    </article>`).join("");
  const isEmpty = visible.length === 0;
  emptyState.classList.toggle("visible", isEmpty);
  grid.style.display = isEmpty ? "none" : "grid";
  document.querySelector("#empty-title").textContent = searchTerm ? "No movies found" : activeFilter === "favorites" ? "No favorites yet" : "Your next movie night starts here";
  document.querySelector("#empty-copy").textContent = searchTerm ? "Try another title or clear your search." : activeFilter === "favorites" ? "Tap the heart on a movie to keep it close." : "Add a movie to build a collection that feels like yours.";
  document.querySelector("#empty-add").style.display = activeFilter === "favorites" || searchTerm ? "none" : "inline-flex";
}

function openAddDialog() {
  document.querySelector("#form-error").textContent = "";
  document.querySelector("#movie-form").reset();
  document.querySelector("#file-name").textContent = "Choose a video";
  addDialog.showModal();
  document.querySelector("#movie-title-input").focus();
}

function showMovieDetails(id) {
  selectedMovieId = id;
  detailDialog.showModal();
  loadMovieDetails(id);
}

async function loadMovieDetails(id) {
  const movies = await readMovies();
  const movie = movies.find((item) => item.id === id);
  if (!movie) return;
  const content = document.querySelector("#detail-content");
  content.innerHTML = `
    <div class="detail-poster" data-tone="${Math.abs(hashCode(movie.title)) % 5}">
      ${movie.poster && movie.poster !== "N/A" ? `<img src="${escapeHtml(movie.poster)}" alt="" />` : `<div class="poster-placeholder">${escapeHtml(movie.title)}</div>`}
    </div>
    <div class="detail-info">
      <h2>${escapeHtml(movie.title)}</h2>
      <p class="detail-year">${escapeHtml(movie.year || "Release year not added")}${movie.genre ? ` · ${escapeHtml(movie.genre)}` : ""}${movie.runtime ? ` · ${escapeHtml(movie.runtime)}` : ""}</p>
      <div class="rating-row" id="rating-row">${movie.imdbRating ? `<span class="rating-chip">IMDb <strong>${escapeHtml(movie.imdbRating)}</strong></span>` : ""}${movie.rottenTomatoes ? `<span class="rating-chip">🍅 <strong>${escapeHtml(movie.rottenTomatoes)}</strong> RT</span>` : ""}${movie.metascore ? `<span class="rating-chip">Metascore <strong>${escapeHtml(movie.metascore)}</strong></span>` : ""}</div>
      <p class="detail-plot" id="detail-plot">${escapeHtml(movie.plot || (movie.file ? "Your movie file is ready. Press play to start watching." : "Look up movie details to see its plot and ratings."))}</p>
      <p class="detail-extra">${movie.director ? `Directed by ${escapeHtml(movie.director)}<br>` : ""}${movie.actors ? `Starring ${escapeHtml(movie.actors)}` : ""}</p>
      <div class="detail-actions">
        ${movie.file ? '<button class="primary-button" id="play-movie">▶ Play movie</button>' : ""}
        <button class="secondary-button" id="lookup-movie">⌕ Look up ratings</button>
        <a class="secondary-button" href="https://www.google.com/search?q=${encodeURIComponent(`${movie.title} ${movie.year || ""} movie Rotten Tomatoes score`)}" target="_blank" rel="noreferrer">Google Search ↗</a>
        <button class="secondary-button" id="remove-movie">Remove</button>
      </div>
      <div class="lookup-status" id="lookup-status"></div>
    </div>`;
  document.querySelector("#lookup-movie").addEventListener("click", () => lookupMovie(movie));
  document.querySelector("#remove-movie").addEventListener("click", () => removeMovie(movie.id));
  const playButton = document.querySelector("#play-movie");
  if (playButton) playButton.addEventListener("click", () => playMovie(movie));
  if (!movie.plot && localStorage.getItem(KEY_PREF)) lookupMovie(movie, true);
}

async function lookupMovie(movie, quiet = false) {
  const key = localStorage.getItem(KEY_PREF);
  if (!key) {
    if (!quiet) {
      document.querySelector("#lookup-status").textContent = "Add an OMDb API key in Settings to fetch ratings and movie details.";
      settingsDialog.showModal();
    }
    return;
  }
  const status = document.querySelector("#lookup-status");
  status.textContent = "Looking up movie details…";
  try {
    const query = new URLSearchParams({ apikey: key, t: movie.title });
    if (movie.year) query.set("y", movie.year);
    const response = await fetch(`https://www.omdbapi.com/?${query}`);
    if (!response.ok) throw new Error(`Movie lookup failed (${response.status}).`);
    const result = await response.json();
    if (result.Response === "False") throw new Error(result.Error || "No matching movie was found.");
    const rt = result.Ratings?.find((rating) => rating.Source === "Rotten Tomatoes")?.Value || "";
    await storeMovie({
      ...movie,
      year: result.Year?.slice(0, 4) || movie.year,
      poster: result.Poster || movie.poster,
      plot: result.Plot && result.Plot !== "N/A" ? result.Plot : movie.plot,
      genre: result.Genre !== "N/A" ? result.Genre : "",
      runtime: result.Runtime !== "N/A" ? result.Runtime : "",
      director: result.Director !== "N/A" ? result.Director : "",
      actors: result.Actors !== "N/A" ? result.Actors : "",
      imdbRating: result.imdbRating !== "N/A" ? result.imdbRating : "",
      rottenTomatoes: rt,
      metascore: result.Metascore !== "N/A" ? result.Metascore : "",
    });
    status.textContent = "Movie details updated.";
    await loadMovieDetails(movie.id);
    renderMovies();
  } catch (error) {
    status.textContent = error.message || "Could not look up movie details.";
  }
}

function playMovie(movie) {
  const file = movie.file;
  if (!file) return;
  if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl);
  currentObjectUrl = URL.createObjectURL(file);
  const content = document.querySelector("#detail-content");
  content.innerHTML = `
    <div class="detail-info" style="grid-column:1/-1">
      <button class="video-back" id="video-back">← Back to movie details</button>
      <h2>${escapeHtml(movie.title)}</h2>
      <video class="video-player" src="${currentObjectUrl}" controls autoplay playsinline>Your browser doesn't support HTML video playback.</video>
    </div>`;
  document.querySelector("#video-back").addEventListener("click", () => loadMovieDetails(movie.id));
}

async function removeMovie(id) {
  const db = await openDatabase();
  await new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).delete(id);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
  db.close();
  detailDialog.close();
  renderMovies();
}

document.querySelector("#movie-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const title = form.elements.title.value.trim();
  const year = form.elements.year.value.trim();
  const file = form.elements.file.files[0] || null;
  const error = document.querySelector("#form-error");
  error.textContent = "";
  if (!title) {
    error.textContent = "Enter a movie title.";
    return;
  }
  const movie = {
    id: crypto.randomUUID(),
    title,
    year,
    file,
    addedAt: Date.now(),
    favorite: false,
    plot: "",
    poster: "",
  };
  try {
    await storeMovie(movie);
    addDialog.close();
    activeFilter = "all";
    document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.filter === "all"));
    await renderMovies();
  } catch (storageError) {
    error.textContent = storageError.name === "QuotaExceededError"
      ? "This video is too large for the space available in this browser."
      : "Could not save this movie. Check that browser storage is available.";
  }
});

document.querySelector("#settings-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const key = document.querySelector("#api-key-input").value.trim();
  if (key) localStorage.setItem(KEY_PREF, key);
  else localStorage.removeItem(KEY_PREF);
  settingsDialog.close();
  if (selectedMovieId) loadMovieDetails(selectedMovieId);
});

document.querySelector("#movie-file-input").addEventListener("change", (event) => {
  document.querySelector("#file-name").textContent = event.target.files[0]?.name || "Choose a video";
});
document.querySelector("#search-input").addEventListener("input", (event) => { searchTerm = event.target.value.trim(); renderMovies(); });
document.querySelector("#sort-select").addEventListener("change", renderMovies);
document.querySelectorAll(".nav-item").forEach((item) => item.addEventListener("click", () => {
  activeFilter = item.dataset.filter;
  document.querySelectorAll(".nav-item").forEach((nav) => nav.classList.toggle("active", nav === item));
  renderMovies();
}));
document.querySelector("#movie-grid").addEventListener("click", (event) => {
  const favorite = event.target.closest("[data-favorite-id]");
  if (favorite) {
    event.stopPropagation();
    readMovies().then((movies) => {
      const movie = movies.find((item) => item.id === favorite.dataset.favoriteId);
      if (movie) updateMovie(movie.id, { favorite: !movie.favorite });
    });
    return;
  }
  const card = event.target.closest("[data-movie-id]");
  if (card) showMovieDetails(card.dataset.movieId);
});
document.querySelector("#movie-grid").addEventListener("keydown", (event) => {
  if ((event.key === "Enter" || event.key === " ") && event.target.matches("[data-movie-id]")) {
    event.preventDefault();
    showMovieDetails(event.target.dataset.movieId);
  }
});
document.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", () => document.getElementById(button.dataset.close).close()));
document.querySelector("#add-open").addEventListener("click", openAddDialog);
document.querySelector("#featured-add").addEventListener("click", openAddDialog);
document.querySelector("#empty-add").addEventListener("click", openAddDialog);
document.querySelector("#settings-open").addEventListener("click", () => {
  document.querySelector("#api-key-input").value = localStorage.getItem(KEY_PREF) || "";
  settingsDialog.showModal();
});
document.querySelector("#settings-avatar").addEventListener("click", () => {
  document.querySelector("#api-key-input").value = localStorage.getItem(KEY_PREF) || "";
  settingsDialog.showModal();
});
document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    document.querySelector("#search-input").focus();
  }
});
for (const dialog of [addDialog, detailDialog, settingsDialog]) {
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
}
detailDialog.addEventListener("close", () => {
  if (currentObjectUrl) {
    URL.revokeObjectURL(currentObjectUrl);
    currentObjectUrl = null;
  }
});

document.querySelector("#today-label").textContent = new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric" }).format(new Date()).toUpperCase();
renderMovies();
