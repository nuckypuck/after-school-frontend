// app.js - CST3144 After-School Lessons front-end (M00949455)
// Vue 3, Options API, loaded from vendor/vue.global.prod.js (no build tools).
// The HTML template is inside #app in index.html.

// ---------------------------------------------------------------------------
// 1. API address
// Page opened locally (e.g. VS Code Live Server): uses the local back-end.
// Opened anywhere else (GitHub Pages): uses the back-end on Render.
// ---------------------------------------------------------------------------
const RENDER_API = "https://m00949455-after-school.onrender.com";
const LOCAL_API = "http://localhost:3000";
const isLocalPage = ["localhost", "127.0.0.1"].includes(window.location.hostname);
const API_URL = isLocalPage ? LOCAL_API : RENDER_API;

// ---------------------------------------------------------------------------
// 2. Theme storage
// [AI-GENERATED] Dark / Light Mode switch code and math are written by an LLM.
// The browser's localStorage remembers the light/dark choice between visits.
// It can be blocked (e.g. some private modes), so every use is wrapped in
// try/catch: if it fails, the toggle still works - it just isn't remembered.
// (The first theme is chosen by a small script in index.html's <head>.)
// ---------------------------------------------------------------------------
const THEME_KEY = "after-school-theme";

function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch (e) {
    /* storage blocked: the choice lasts for this visit only */
  }
}

// ---------------------------------------------------------------------------
// 3. Theme wave timing and geometry
// [AI-GENERATED] Dark / Light Mode switch code and math are written by an LLM.
// The wave is a circle growing out of the toggle button. It starts slowly,
// then speeds up sharply ("ease-in-expo" curve). The same curve drives the
// reveal, the edge glow and the bounces, so they all match.
// ---------------------------------------------------------------------------
const WAVE_MS = 650;          // circle grows to cover the whole screen
const WAVE_HOLD_MS = 250;     // whole border stays lit for this long...
const WAVE_FADE_MS = 300;     // ...then fades out over this long
const WAVE_CURVE = [0.7, 0, 0.84, 0];
const WAVE_EASING = `cubic-bezier(${WAVE_CURVE.join(", ")})`;

// Elements that bounce as the wave passes them (later steps add lesson
// cards etc. by giving them the data-wave attribute).
const WAVE_SELECTOR = ".rail > *, .page > *, [data-wave]";

// A CSS cubic-bezier is a curve of points (x = time, y = progress), both
// rising from 0 to 1 as the curve parameter s goes from 0 to 1.
function bezierPoint(s, a, b) {
  return 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
}
// Find the curve parameter s where `pick` (x or y) equals `target`.
// Both rise steadily, so a binary search finds it.
function solveCurve(target, pickA, pickB) {
  let low = 0, high = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (low + high) / 2;
    if (bezierPoint(mid, pickA, pickB) < target) low = mid; else high = mid;
  }
  return (low + high) / 2;
}
// Progress of the wave (0..1) at a fraction of its duration (0..1).
function waveProgressAt(timeFraction) {
  const [x1, y1, x2, y2] = WAVE_CURVE;
  return bezierPoint(solveCurve(timeFraction, x1, x2), y1, y2);
}
// Time (ms) at which the wave reaches a given progress (0..1).
function waveTimeFor(progress) {
  const [x1, y1, x2, y2] = WAVE_CURVE;
  return bezierPoint(solveCurve(progress, y1, y2), x1, x2) * WAVE_MS;
}

// Is the element's box fully visible: inside the window and inside every
// scrolling (or clipping) panel around it?
function isFullyVisible(el, box, width, height) {
  let top = 0, left = 0, bottom = height, right = width;
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    if (getComputedStyle(p).overflowY === "visible") continue;
    const r = p.getBoundingClientRect();
    top = Math.max(top, r.top); left = Math.max(left, r.left);
    bottom = Math.min(bottom, r.bottom); right = Math.min(right, r.right);
  }
  const slack = 1; // ignore sub-pixel rounding
  return box.top >= top - slack && box.bottom <= bottom + slack &&
         box.left >= left - slack && box.right <= right + slack;
}

// Which part of each screen edge is inside a circle of radius r centred at
// (cx, cy)? Returned as CSS clip-path insets that show only that part.
function edgeInsets(r, cx, cy, width, height) {
  // Lit span along an edge that is `distance` away from the centre:
  const span = (distance, centre, length) => {
    if (r <= distance) return null; // circle hasn't reached this edge yet
    const half = Math.sqrt(r * r - distance * distance);
    const from = Math.max(0, centre - half);
    const to = Math.min(length, centre + half);
    return to > from ? [from, to] : null;
  };
  const across = (sp) => (sp ? `inset(0 ${width - sp[1]}px 0 ${sp[0]}px)` : "inset(0 100% 0 0)");
  const down = (sp) => (sp ? `inset(${sp[0]}px 0 ${height - sp[1]}px 0)` : "inset(0 0 100% 0)");
  return {
    top: across(span(cy, cx, width)),
    bottom: across(span(height - cy, cx, width)),
    left: down(span(cx, cy, height)),
    right: down(span(width - cx, cy, height)),
  };
}

// ---------------------------------------------------------------------------
// 4. Lesson data: fallbacks
// Each value shown on a card follows the same order:
//   1. the actual data from the API
//   2. if that is missing or broken, something formed from the data I do have
//   3. if nothing can be formed, a clear "unavailable" message
// ---------------------------------------------------------------------------

// Shown (one picked at random) when the lessons take more than 3 seconds,
// usually because the free Render server is waking up.
const WAKE_MESSAGES = [
  "Students need good sleep, so do we! Waking up...",
  "Long night studying, give us a sec to wake up!",
  "Just finishing our coffee, lessons on the way...",
  "Hitting snooze one last time... nearly there!",
  "The register is being taken, hang tight!",
  "Sharpening pencils, back in a moment...",
  "Free tier, early mornings. Waking the server up...",
  "Five more minutes, Miss! (It's actually only a few seconds.)",
];
const SLOW_AFTER_MS = 3000;

const priceFormat = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });

// A non-empty trimmed string, or null.
function cleanText(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

// A number from a number or a numeric string ("100" -> 100), or null.
function cleanNumber(value) {
  if (typeof value === "string" && value.trim() !== "") value = Number(value);
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

// ---- Search helpers ----
const SEARCH_DELAY_MS = 250; // wait this long after the last key press
const SEARCH_MAX = 50;       // same limit as the back-end
const MAX_SUGGESTIONS = 6;

// Split text into pieces, marking the parts that match the search, so the
// template can wrap them in <mark> ("Maths", "at" -> M | at | hs).
// Uses plain text (no v-html), so typed text can never become HTML.
function highlightParts(text, query) {
  const q = query.trim().toLowerCase();
  if (!q) return [{ text, match: false }];
  const lower = text.toLowerCase();
  const parts = [];
  let from = 0;
  let at = lower.indexOf(q);
  while (at !== -1) {
    if (at > from) parts.push({ text: text.slice(from, at), match: false });
    parts.push({ text: text.slice(at, at + q.length), match: true });
    from = at + q.length;
    at = lower.indexOf(q, from);
  }
  if (from < text.length) parts.push({ text: text.slice(from), match: false });
  return parts;
}

// Backup search (only if the search server can't be reached): the same four
// fields as the back-end, checked in the lessons already on the page.
function localMatches(lessons, query) {
  const q = query.trim().toLowerCase();
  return lessons
    .filter((l) => [l.topic, l.location, l.price, l.space]
      .some((value) => value !== undefined && value !== null && String(value).toLowerCase().includes(q)))
    .map((l) => l.key);
}

// Sort options shown as buttons. `field` is the prepared value compared.
const SORT_OPTIONS = [
  { key: "topic", label: "Subject", field: "sortTopic" },
  { key: "location", label: "Location", field: "sortLocation" },
  { key: "price", label: "Price", field: "priceValue" },
  { key: "space", label: "Spaces", field: "spaceValue" },
];

// Compare two values: text in British English order ignoring capitals,
// numbers by size.
function compareValues(a, b) {
  if (typeof a === "string" && typeof b === "string") {
    return a.localeCompare(b, "en-GB", { sensitivity: "base" });
  }
  return a - b;
}

// Prepare one lesson from the API for display. The original fields are kept
// as they are (later steps send them back to the API); the extra fields are
// only for showing it.
function prepareLesson(raw, index) {
  const topic = cleanText(raw.topic);
  const image = cleanText(raw.image);
  const price = cleanNumber(raw.price);
  const space = cleanNumber(raw.space);

  // Icon sources, tried in order: the lesson's own image, then a file name
  // formed from the subject (e.g. "Maths" -> maths.svg).
  const iconSources = [];
  if (image) iconSources.push(`${API_URL}/images/${encodeURIComponent(image)}`);
  if (topic) {
    const formed = `${API_URL}/images/${encodeURIComponent(topic.toLowerCase().replace(/\s+/g, "-"))}.svg`;
    if (!iconSources.includes(formed)) iconSources.push(formed);
  }

  return {
    ...raw,
    key: cleanText(raw._id) || `lesson-${index}`,
    sortTopic: topic,                     // null when missing (sorted last)
    sortLocation: cleanText(raw.location),
    topicText: topic || "Subject unavailable",
    locationText: cleanText(raw.location) || "Location unavailable",
    priceValue: price !== null && price >= 0 ? price : null,
    spaceValue: space !== null && space >= 0 ? Math.floor(space) : null,
    startSpace: space !== null && space >= 0 ? Math.floor(space) : null, // spaces when loaded
    iconSources,
    iconStep: 0, // which source is being tried; past the end = badge
    // Last resort for the icon: first two letters of the subject, or "?"
    badge: topic ? topic.slice(0, 2) : "?",
    badgeLabel: topic ? `${topic} lesson icon` : "Lesson image unavailable",
  };
}

// ---------------------------------------------------------------------------
// 5. Checkout checks
// The same rules as the back-end (server.js), so the user sees the problem
// before the order is sent.
// ---------------------------------------------------------------------------

// Name: letters and spaces only, at least two words, each starting with a
// capital, 50 characters at most (no limit on a single word).
const NAME_PATTERN = /^[A-Z][a-zA-Z]*( [A-Z][a-zA-Z]*)+$/;
const NAME_MAX = 50;

// Remove spaces at the ends and turn runs of spaces into one.
function tidyName(raw) {
  return raw.trim().replace(/\s+/g, " ");
}

// { value } when valid, { error } when not.
function checkName(raw) {
  const name = tidyName(raw);
  if (name === "") return { error: "Name is required" };
  if (name.length > NAME_MAX) return { error: `Name is too long (max ${NAME_MAX} characters)` };
  if (/[^A-Za-z ]/.test(name)) return { error: "Name can only contain letters A-Z and spaces" };
  if (name.split(" ").length < 2) return { error: "Please enter your first and last name" };
  if (!NAME_PATTERN.test(name)) return { error: "Each name must start with a capital letter" };
  return { value: name };
}

// Capital letter at the start of each word; the rest stays as typed
// ("mcDonald" -> "McDonald"). Added when the user leaves the field.
function capitaliseWords(text) {
  return text.replace(/(^|\s)([a-z])/g, (match, space, letter) => space + letter.toUpperCase());
}

// Phone: built from the back-end's GET /countries (dialling codes and number
// patterns from Google's libphonenumber). The UK entry is also kept here so
// UK numbers still work if that list can't be loaded.
const HOME_REGION = "GB";
const UK_FALLBACK = { region: "GB", dialCode: "44", nationalPrefix: "0", pattern: "[1-357-9]\\d{9}|[18]\\d{8}|8\\d{6}" };

// Extra words people search the UK by.
const SEARCH_ALIASES = { GB: ["uk", "united kingdom", "great britain", "britain", "england", "scotland", "wales", "northern ireland"] };

const regionNames = new Intl.DisplayNames(["en-GB"], { type: "region" });

// One country from the API, ready for the country box.
function prepareCountry(raw) {
  let name = raw.region;
  try { name = regionNames.of(raw.region) || name; } catch { /* keep the code */ }
  return {
    region: raw.region,
    dialCode: raw.dialCode,
    nationalPrefix: raw.nationalPrefix || "",
    regex: new RegExp(`^(?:${raw.pattern})$`), // whole number must match
    name,
    short: raw.region === "GB" ? "UK" : raw.region, // shown on the button
    search: [name.toLowerCase(), raw.region.toLowerCase(), ...(SEARCH_ALIASES[raw.region] || [])],
  };
}

// UK first, then A-Z by name.
function compareCountries(a, b) {
  if (a.region === HOME_REGION) return -1;
  if (b.region === HOME_REGION) return 1;
  return a.name.localeCompare(b.name, "en-GB");
}

// "United Kingdom (+44)", as in the back-end's messages.
function countryLabel(country) {
  return `${country.name} (+${country.dialCode})`;
}

// Remove spaces, dashes and brackets: "(07123) 456-789" -> "07123456789".
function tidyPhone(raw) {
  return raw.replace(/[\s\-()]/g, "");
}

// Same rules as the back-end: digits only; a leading "+44" or "0044" for the
// chosen country is removed; the national prefix (e.g. the UK's 0) is
// dropped when the rest is valid; then it must match the country's pattern.
// { value: { national, typed } } when valid, { error } when not.
function checkPhone(raw, country) {
  let digits = tidyPhone(raw);
  if (digits === "") return { error: "Phone is required" };

  const international = digits.match(/^(?:\+|00)(.*)$/);
  if (international) {
    digits = international[1];
    if (!/^\d+$/.test(digits)) return { error: "Phone can only contain digits 0-9" };
    if (!digits.startsWith(country.dialCode)) {
      return { error: `This number has a different country code to +${country.dialCode}. Choose its country in the box.` };
    }
    digits = digits.slice(country.dialCode.length);
  } else if (!/^\d+$/.test(digits)) {
    return { error: "Phone can only contain digits 0-9" };
  }

  let national = digits;
  const prefix = country.nationalPrefix;
  if (prefix && national.startsWith(prefix) && country.regex.test(national.slice(prefix.length))) {
    national = national.slice(prefix.length); // 07123456789 -> 7123456789
  }
  if (!country.regex.test(national)) return { error: `Phone number is not valid for ${countryLabel(country)}` };
  return { value: { national, typed: digits } };
}

// ---------------------------------------------------------------------------
// 6. Order history (kept in this browser only)
// Not part of the brief: every checkout attempt is saved here so the Orders
// page can show what was booked, and what went wrong if something failed.
// Stored in localStorage, which can be blocked; then it lasts for this visit.
// ---------------------------------------------------------------------------
const ORDERS_KEY = "after-school-orders";
const OBJECT_ID = /^[0-9a-f]{24}$/i;

// The saved list, or [] if there is none (or it can't be read).
function loadOrderLog() {
  try {
    const saved = JSON.parse(localStorage.getItem(ORDERS_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

// Save the list; false if the browser blocks storage.
function saveOrderLog(list) {
  try {
    localStorage.setItem(ORDERS_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

// "+44 •••••••789": only the last 3 digits are kept in the log.
function maskPhone(dialCode, digits) {
  return `+${dialCode} ${"•".repeat(Math.max(0, digits.length - 3))}${digits.slice(-3)}`;
}

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

// The error message from a failed API response, or a general one.
async function errorFrom(res) {
  try {
    const body = await res.json();
    if (body && typeof body.error === "string") return body.error;
  } catch { /* not JSON */ }
  return `The server replied with an error (${res.status}).`;
}

// ---------------------------------------------------------------------------
// 7. The Vue app
// ---------------------------------------------------------------------------
const app = Vue.createApp({
  // State: values the page shows. Changing one updates the page automatically.
  data() {
    return {
      apiUrl: API_URL,
      page: "lessons", // which page is showing: "lessons" or "cart"
      theme: document.documentElement.dataset.theme || "light", // "light" or "dark"
      waveRunning: false, // true while the theme wave is playing
      lessons: [],          // lessons from the API, prepared by prepareLesson
      loadState: "loading", // "loading", "slow", "error" or "ready"
      loadError: "",        // message shown when loading fails
      wakeMessage: "",      // the message shown while the server wakes up
      sortOptions: SORT_OPTIONS,
      sortKey: "topic",     // "topic", "location", "price" or "space"
      sortOrder: "asc",     // "asc" or "desc"
      cart: [],             // [{ key, spaces }] in the order first added
      announcement: "",     // short message read out by screen readers
      name: "",             // checkout name, as typed
      nameTouched: false,   // true once the user has left the name field
      countries: [prepareCountry(UK_FALLBACK)], // replaced by the full list once loaded
      countriesFailed: false, // true if the full list couldn't be loaded
      phoneRegion: HOME_REGION,
      phone: "",            // phone number, as typed
      phoneTouched: false,  // true once the user has left the phone field
      pickerOpen: false,    // country list showing?
      countryQuery: "",     // text in the country search box
      activeIndex: 0,       // highlighted row in the country list
      checkoutState: "idle", // "idle", "sending" or "done"
      checkoutError: "",    // shown under the checkout button when it fails
      confirmation: "",     // the "Order submitted" message
      orderLog: loadOrderLog(), // checkout attempts, newest first
      orderLogSaved: true,  // false if the browser blocks storage
      confirmClear: false,  // showing "Are you sure?" for clearing the history
      searchText: "",       // what's typed in the search box
      searchKeys: null,     // keys of matching lessons; null = not searching
      searchState: "idle",  // "idle", "searching", "done" or "fallback"
      searchedFor: "",      // the text the current results are for
      suggestOpen: false,   // autocomplete list showing?
      suggestIndex: -1,     // highlighted suggestion (-1 = none)
      teachers: [],         // from GET /teachers
      teachersState: "loading", // "loading", "ready" or "error"
      teacherId: null,      // the chosen teacher, or null for all lessons
      teacherKeys: null,    // keys of the chosen teacher's lessons
      teacherState: "idle", // "idle", "loading", "done" or "fallback"
    };
  },

  // Values worked out from the state.
  computed: {
    // The cards to show: the sorted lessons, or only the matches when searching.
    // Only one filter applies at a time: a search or a chosen teacher.
    visibleLessons() {
      const filter = this.searchKeys !== null ? this.searchKeys
        : this.teacherId !== null && this.teacherKeys !== null ? this.teacherKeys
        : null;
      if (filter === null) return this.sortedLessons;
      const keys = new Set(filter);
      return this.sortedLessons.filter((lesson) => keys.has(lesson.key));
    },

    // "Mathew Matics"
    chosenTeacherName() {
      const teacher = this.teachers.find((t) => t.id === this.teacherId);
      return teacher ? `${teacher.first} ${teacher.last}` : "";
    },

    // Line under the search box.
    searchStatus() {
      if (this.searchState === "searching") return "Searching…";
      if (this.searchKeys === null) return "";
      const n = this.searchKeys.length;
      const found = n === 0
        ? `No lessons match “${this.searchedFor}”`
        : `${n} ${n === 1 ? "lesson matches" : "lessons match"} “${this.searchedFor}”`;
      return this.searchState === "fallback"
        ? `${found}. Search server unavailable – showing matches from this page.`
        : found;
    },

    // Autocomplete: subjects and locations that start with what's typed.
    suggestions() {
      const q = this.searchText.trim().toLowerCase();
      if (!q) return [];
      const names = new Set();
      for (const lesson of this.lessons) {
        for (const name of [lesson.sortTopic, lesson.sortLocation]) {
          if (name && name.toLowerCase().startsWith(q) && name.toLowerCase() !== q) names.add(name);
        }
      }
      return [...names].sort((a, b) => a.localeCompare(b, "en-GB")).slice(0, MAX_SUGGESTIONS);
    },

    // id of the highlighted suggestion, for screen readers
    activeSuggestionId() {
      return this.suggestIndex >= 0 ? `suggestion-${this.suggestIndex}` : null;
    },

    // Each cart entry with its lesson attached (for the cart page).
    cartItems() {
      return this.cart
        .map((item) => ({ ...item, lesson: this.lessons.find((l) => l.key === item.key) }))
        .filter((item) => item.lesson);
    },

    // Total spaces in the cart (the number on the cart badge).
    cartCount() {
      return this.cart.reduce((total, item) => total + item.spaces, 0);
    },

    // Total price, or null if any lesson in the cart has no price.
    cartTotal() {
      let total = 0;
      for (const item of this.cartItems) {
        const line = this.lineTotal(item);
        if (line === null) return null;
        total += line;
      }
      return total;
    },

    // "3 spaces in 2 lessons"
    cartSummary() {
      const spaces = `${this.cartCount} ${this.cartCount === 1 ? "space" : "spaces"}`;
      const lessons = `${this.cart.length} ${this.cart.length === 1 ? "lesson" : "lessons"}`;
      return `${spaces} in ${lessons}`;
    },

    // Name check result: { value } or { error }. Checked as it will look
    // once capitals are added, so "samy wanas" already counts as valid.
    nameCheck() {
      return checkName(capitaliseWords(this.name));
    },

    // The country chosen in the country box.
    selectedCountry() {
      return this.countries.find((c) => c.region === this.phoneRegion) || this.countries[0];
    },

    // Phone check result: { value } or { error }
    phoneCheck() {
      return checkPhone(this.phone, this.selectedCountry);
    },

    // Countries matching the search: by name, code ("GB", "UK") or dial
    // code ("+44", "44").
    filteredCountries() {
      const query = this.countryQuery.trim().toLowerCase();
      if (!query) return this.countries;
      const dial = query.replace(/^\+/, "");
      return this.countries.filter((c) =>
        c.search.some((word) => word.includes(query)) ||
        (/^\d+$/.test(dial) && c.dialCode.startsWith(dial))
      );
    },

    // id of the highlighted row, for screen readers
    activeOptionId() {
      const country = this.filteredCountries[this.activeIndex];
      return country ? `country-${country.region}` : null;
    },

    // Checkout only works with something in the cart, valid details, and
    // not while an order is being sent.
    canCheckout() {
      return this.cartCount > 0 && !!this.nameCheck.value && !!this.phoneCheck.value
        && this.checkoutState !== "sending";
    },

    // "3 orders on this device"
    orderLogSummary() {
      const n = this.orderLog.length;
      return `${n} ${n === 1 ? "order" : "orders"} on this device`;
    },

    // Screen-reader label for the cart button, e.g. "Cart, 3 spaces"
    cartLabel() {
      if (this.cartCount === 0) return "Cart (empty)";
      return `Cart, ${this.cartCount} ${this.cartCount === 1 ? "space" : "spaces"}`;
    },

    // The lessons in the chosen order. Sorts a copy, so `lessons` itself
    // stays in the order the API sent them.
    sortedLessons() {
      const field = SORT_OPTIONS.find((o) => o.key === this.sortKey).field;
      const direction = this.sortOrder === "asc" ? 1 : -1;
      return [...this.lessons].sort((a, b) => {
        const x = a[field];
        const y = b[field];
        // Missing values always go last, whichever order is chosen.
        if (x === null && y !== null) return 1;
        if (y === null && x !== null) return -1;
        if (x !== null && y !== null) {
          const result = compareValues(x, y) * direction;
          if (result !== 0) return result;
        }
        // Ties: subject A-Z, then location A-Z, so the order never jumps about.
        return compareValues(a.sortTopic ?? "\uffff", b.sortTopic ?? "\uffff")
          || compareValues(a.sortLocation ?? "\uffff", b.sortLocation ?? "\uffff");
      });
    },

    // "https://m00949455-after-school.onrender.com" -> "m00949455-after-school.onrender.com"
    apiLabel() {
      return this.apiUrl.replace(/^https?:\/\//, "");
    },
  },

  // Actions (button clicks etc.)
  methods: {
    // Loads the lessons from the back-end (GET /lessons).
    async loadLessons() {
      this.loadState = "loading";
      const slowTimer = setTimeout(() => {
        this.wakeMessage = WAKE_MESSAGES[Math.floor(Math.random() * WAKE_MESSAGES.length)];
        if (this.loadState === "loading") this.loadState = "slow";
      }, SLOW_AFTER_MS);

      try {
        const res = await fetch(`${this.apiUrl}/lessons`);
        if (!res.ok) throw new Error(`The server replied with an error (${res.status}).`);
        const data = await res.json();
        if (!Array.isArray(data)) throw new Error("The server sent lessons in an unexpected format.");
        this.lessons = data
          .filter((item) => item && typeof item === "object")
          .map(prepareLesson);
        this.loadState = "ready";
        this.searchCache.clear(); // spaces may have changed, so old results are stale
        if (this.searchText.trim()) this.runSearch(this.searchText.trim());
      } catch (err) {
        console.error("Loading lessons failed:", err);
        // fetch itself fails (TypeError) when the server can't be reached at all
        this.loadError = err instanceof TypeError
          ? "Couldn't reach the lessons server. Check your connection and try again."
          : `Couldn't load the lessons. ${err.message}`;
        this.loadState = "error";
      } finally {
        clearTimeout(slowTimer);
      }
    },

    // Change the sort; sortedLessons re-sorts the cards.
    setSort(key, order) {
      this.sortKey = key;
      this.sortOrder = order;
    },

    // Only lessons with a known number of spaces above 0 can be added.
    canAdd(lesson) {
      return lesson.spaceValue !== null && lesson.spaceValue > 0;
    },

    // Add one space of a lesson to the cart, taking one off its spaces.
    addToCart(lesson) {
      if (!this.canAdd(lesson)) return;
      this.resetCheckout(); // a new cart starts a new checkout
      lesson.spaceValue--;
      const item = this.cart.find((i) => i.key === lesson.key);
      if (item) item.spaces++;
      else this.cart.push({ key: lesson.key, spaces: 1 });
      this.announcement = `${lesson.topicText} added to cart`;
    },

    // Take one space of a lesson out of the cart, giving it back to the lesson.
    removeOne(item) {
      const entry = this.cart.find((i) => i.key === item.key);
      if (!entry) return;
      item.lesson.spaceValue++;
      entry.spaces--;
      if (entry.spaces === 0) this.cart = this.cart.filter((i) => i !== entry);
      this.afterRemove(`One ${item.lesson.topicText} space removed`);
    },

    // Take a whole lesson out of the cart, giving all its spaces back.
    removeAll(item) {
      const entry = this.cart.find((i) => i.key === item.key);
      if (!entry) return;
      item.lesson.spaceValue += entry.spaces;
      this.cart = this.cart.filter((i) => i !== entry);
      this.afterRemove(`${item.lesson.topicText} removed from cart`);
    },

    // An empty cart can't be opened, so go back to the lessons.
    afterRemove(message) {
      this.announcement = message;
      if (this.cart.length === 0) this.page = "lessons";
    },

    // ---- Checkout: POST the order, then PUT each lesson's new spaces ----
    async checkout() {
      if (!this.canCheckout) return;
      const items = this.cartItems;
      const country = this.selectedCountry;
      const name = this.nameCheck.value;
      const phone = this.phoneCheck.value;

      // What gets saved in the order history, whatever happens.
      const record = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        time: new Date().toISOString(),
        name,
        phone: maskPhone(country.dialCode, phone.national),
        lines: items.map((item) => ({
          topic: item.lesson.topicText,
          location: item.lesson.locationText,
          spaces: item.spaces,
          price: item.lesson.priceValue,
        })),
        total: this.cartTotal,
        orderId: null,
        status: "failed", // "ok", "partial" or "failed"
        problems: [],
      };

      // Lessons without a real database id can't be ordered.
      const missingId = items.find((item) => !OBJECT_ID.test(item.lesson._id || ""));
      if (missingId) {
        this.failCheckout(record, `${missingId.lesson.topicText} can't be ordered (it has no lesson id). Remove it and try again.`);
        return;
      }

      this.checkoutState = "sending";
      this.checkoutError = "";

      // 1. POST /orders - save the order
      try {
        const res = await fetch(`${this.apiUrl}/orders`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            phoneRegion: country.region,
            phone: phone.typed,
            items: items.map((item) => ({ lessonId: item.lesson._id, spaces: item.spaces })),
          }),
        });
        if (!res.ok) throw new Error(await errorFrom(res));
        const saved = await res.json();
        record.orderId = saved.orderId || null;
      } catch (err) {
        console.error("Order failed:", err);
        this.failCheckout(record, err instanceof TypeError
          ? "Couldn't reach the server. Check your connection and try again."
          : err.message);
        return;
      }

      // 2. PUT /lessons/:id - save each lesson's new number of spaces
      const updates = await Promise.allSettled(items.map(async (item) => {
        const res = await fetch(`${this.apiUrl}/lessons/${item.lesson._id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ space: item.lesson.spaceValue }),
        });
        if (!res.ok) throw new Error(await errorFrom(res));
      }));
      updates.forEach((update, i) => {
        if (update.status === "rejected") {
          console.error(`Updating spaces for ${items[i].lesson.topicText} failed:`, update.reason);
          record.problems.push(`${items[i].lesson.topicText}: the remaining spaces couldn't be updated`);
        }
      });
      record.status = record.problems.length ? "partial" : "ok";
      this.addToLog(record);

      // 3. Confirm, empty the cart and form, and reload the real spaces
      this.confirmation = `Thank you, ${name}: ${this.cartSummary} ${this.cartCount === 1 ? "is" : "are"} booked.`;
      this.cart = [];
      this.name = "";
      this.nameTouched = false;
      this.phone = "";
      this.phoneTouched = false;
      this.checkoutState = "done";
      this.announcement = "Order submitted";
      this.loadLessons();
    },

    // Checkout didn't go through: show why, keep the cart, log it.
    failCheckout(record, message) {
      record.problems.push(message);
      this.addToLog(record);
      this.checkoutError = message;
      this.checkoutState = "idle";
    },

    // Back to a fresh checkout form.
    resetCheckout() {
      if (this.checkoutState === "done") {
        this.checkoutState = "idle";
        this.confirmation = "";
      }
      this.checkoutError = "";
    },

    // After an order: back to the lessons.
    backToLessons() {
      this.resetCheckout();
      this.page = "lessons";
    },

    // ---- Search: loads matching lessons from the back-end (GET /search?q=) ----
    // Called (after a short pause) whenever the search text changes.
    async runSearch(text) {
      // Same text as a search done earlier this visit: reuse its results.
      if (this.searchCache.has(text)) {
        this.searchKeys = this.searchCache.get(text);
        this.searchedFor = text;
        this.searchState = "done";
        return;
      }

      // Cancel the previous request if it hasn't come back yet, so an older,
      // slower reply can never replace newer results.
      if (this.searchController) this.searchController.abort();
      const controller = new AbortController();
      this.searchController = controller;
      this.searchState = "searching";

      try {
        const res = await fetch(`${this.apiUrl}/search?q=${encodeURIComponent(text)}`, { signal: controller.signal });
        if (!res.ok) throw new Error(await errorFrom(res));
        const data = await res.json();
        if (!Array.isArray(data)) throw new Error("The server sent search results in an unexpected format.");
        // The server decides which lessons match; the cards come from the
        // lessons on the page, so spaces in the cart still show correctly.
        const keys = data.map((l) => l._id).filter(Boolean);
        this.searchCache.set(text, keys);
        this.searchKeys = keys;
        this.searchState = "done";
      } catch (err) {
        if (err.name === "AbortError") return; // replaced by a newer search
        console.error("Search failed:", err);
        this.searchKeys = localMatches(this.lessons, text);
        this.searchState = "fallback";
      } finally {
        if (this.searchController === controller) this.searchController = null;
      }
      this.searchedFor = text;
    },

    // Clear the search and show every lesson again.
    clearSearch() {
      this.searchText = "";
      this.closeSuggestions();
      this.$refs.searchBox.focus();
    },

    // Pieces of a card's text with the search match marked.
    highlight(text) {
      return highlightParts(text, this.searchKeys === null ? "" : this.searchedFor);
    },

    // ---- Autocomplete list ----
    // A suggestion with the typed text marked.
    suggestionParts(name) {
      return highlightParts(name, this.searchText);
    },

    onSearchInput() {
      this.suggestOpen = true;
      this.suggestIndex = -1;
    },

    closeSuggestions() {
      this.suggestOpen = false;
      this.suggestIndex = -1;
    },

    chooseSuggestion(name) {
      this.searchText = name;
      this.closeSuggestions();
    },

    // Arrow keys move through suggestions, Enter picks, Escape closes the
    // list (or clears the search if the list is already closed).
    onSearchKey(event) {
      const count = this.suggestOpen ? this.suggestions.length : 0;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (!count) return;
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        this.suggestIndex = (this.suggestIndex + step + count) % count;
      } else if (event.key === "Enter") {
        event.preventDefault();
        if (count && this.suggestIndex >= 0) this.chooseSuggestion(this.suggestions[this.suggestIndex]);
        else this.closeSuggestions();
      } else if (event.key === "Escape") {
        event.preventDefault();
        if (count) this.closeSuggestions();
        else this.searchText = "";
      }
    },

    // ---- Teachers ----
    // Loads every teacher from the back-end (GET /teachers).
    async loadTeachers() {
      this.teachersState = "loading";
      try {
        const res = await fetch(`${this.apiUrl}/teachers`);
        if (!res.ok) throw new Error(await errorFrom(res));
        const data = await res.json();
        if (!Array.isArray(data)) throw new Error("The server sent teachers in an unexpected format.");
        this.teachers = data
          .filter((t) => t && typeof t._id === "string")
          .map((t) => {
            const first = cleanText(t.firstName) || "";
            const last = cleanText(t.lastName) || "";
            return {
              id: t._id,
              first,
              last,
              initials: (first[0] || "") + (last.replace(/^[A-Z]\. /, "")[0] || ""), // "Rook E. Mistake" -> RM
              lessonIds: Array.isArray(t.lessonIds) ? t.lessonIds.map(String) : [],
            };
          });
        this.teachersState = "ready";
      } catch (err) {
        console.error("Loading teachers failed:", err);
        this.teachersState = "error";
      }
    },

    // Loads one teacher's lessons (GET /teachers/:id/lessons) and returns
    // their keys. Remembered for the visit, and shared if already loading.
    teacherLessons(teacher) {
      if (!this.teacherCache.has(teacher.id)) {
        const request = fetch(`${this.apiUrl}/teachers/${teacher.id}/lessons`)
          .then(async (res) => {
            if (!res.ok) throw new Error(await errorFrom(res));
            const data = await res.json();
            if (!data || !Array.isArray(data.lessons)) throw new Error("The server sent a teacher's lessons in an unexpected format.");
            return data.lessons.map((l) => l._id).filter(Boolean);
          })
          .catch((err) => {
            this.teacherCache.delete(teacher.id); // let the next try ask again
            throw err;
          });
        this.teacherCache.set(teacher.id, request);
      }
      return this.teacherCache.get(teacher.id);
    },

    // Hovering or tabbing to a tile starts loading early, so the click is instant.
    prefetchTeacher(teacher) {
      this.teacherLessons(teacher).catch(() => { /* handled when clicked */ });
    },

    // Show only this teacher's lessons (clicking the chosen one again shows all).
    async chooseTeacher(teacher) {
      if (this.teacherId === teacher.id) {
        this.clearTeacher();
        return;
      }
      this.searchText = ""; // one filter at a time
      this.teacherId = teacher.id;
      this.teacherKeys = null;
      this.teacherState = "loading";
      try {
        const keys = await this.teacherLessons(teacher);
        if (this.teacherId !== teacher.id) return; // another teacher was chosen meanwhile
        this.teacherKeys = keys;
        this.teacherState = "done";
      } catch (err) {
        if (this.teacherId !== teacher.id) return;
        console.error("Loading the teacher's lessons failed:", err);
        // Backup: the lesson ids already in the teachers list.
        this.teacherKeys = teacher.lessonIds;
        this.teacherState = "fallback";
      }
      this.announcement = `Showing ${this.teacherKeys.length} lessons taught by ${this.chosenTeacherName}`;
    },

    clearTeacher() {
      this.teacherId = null;
      this.teacherKeys = null;
      this.teacherState = "idle";
    },

    // 2 -> "2 lessons", 1 -> "1 lesson"
    lessonCountText(n) {
      return `${n} ${n === 1 ? "lesson" : "lessons"}`;
    },

    // ---- Order history ----
    addToLog(record) {
      this.orderLog = [record, ...this.orderLog];
      this.orderLogSaved = saveOrderLog(this.orderLog);
    },

    clearOrderLog() {
      this.orderLog = [];
      this.orderLogSaved = saveOrderLog([]);
      this.confirmClear = false;
    },

    // "6 Dec 2026, 15:42"
    orderTime(iso) {
      return dateFormat.format(new Date(iso));
    },

    // Orders button: open the order history, or go back to the lessons.
    toggleOrders() {
      this.confirmClear = false;
      this.page = this.page === "orders" ? "lessons" : "orders";
    },

    // Cart button: open the cart, or go back to the lessons if it's open.
    toggleCart() {
      this.page = this.page === "cart" ? "lessons" : "cart";
    },

    // Name typed: keep it exactly as typed for now.
    onNameInput(event) {
      this.name = event.target.value;
    },

    // Leaving the name field: tidy the spaces, add capitals and start
    // showing errors.
    onNameBlur() {
      this.name = capitaliseWords(tidyName(this.name));
      this.nameTouched = true;
    },

    // Loads the country list from the back-end (GET /countries).
    async loadCountries() {
      try {
        const res = await fetch(`${this.apiUrl}/countries`);
        if (!res.ok) throw new Error(`The server replied with an error (${res.status}).`);
        const data = await res.json();
        if (!Array.isArray(data.countries) || data.countries.length === 0) {
          throw new Error("The server sent countries in an unexpected format.");
        }
        const list = [];
        for (const raw of data.countries) {
          try { list.push(prepareCountry(raw)); } catch { /* skip one with a broken pattern */ }
        }
        if (!list.some((c) => c.region === HOME_REGION)) list.push(prepareCountry(UK_FALLBACK));
        this.countries = list.sort(compareCountries);
      } catch (err) {
        console.error("Loading countries failed:", err);
        this.countriesFailed = true; // keep the built-in UK entry
      }
    },

    // Leaving the phone field: tidy it and start showing errors. A leading
    // +44 / 0044 for the chosen country is removed.
    onPhoneBlur() {
      const check = this.phoneCheck;
      this.phone = check.value ? check.value.typed : tidyPhone(this.phone);
      this.phoneTouched = true;
    },

    // ---- Country box (a searchable list) ----
    openPicker() {
      this.pickerOpen = true;
      this.countryQuery = "";
      const index = this.countries.findIndex((c) => c.region === this.phoneRegion);
      this.activeIndex = Math.max(0, index);
      this.$nextTick(() => {
        this.$refs.countrySearch.focus();
        this.scrollToActive();
      });
    },

    closePicker(returnFocus) {
      this.pickerOpen = false;
      if (returnFocus) this.$nextTick(() => this.$refs.countryButton.focus());
    },

    chooseCountry(country) {
      this.phoneRegion = country.region;
      this.closePicker(true);
    },

    // Arrow keys move the highlight, Enter picks, Escape closes.
    onPickerKey(event) {
      const count = this.filteredCountries.length;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (!count) return;
        const step = event.key === "ArrowDown" ? 1 : -1;
        this.activeIndex = (this.activeIndex + step + count) % count;
        this.scrollToActive();
      } else if (event.key === "Enter") {
        event.preventDefault();
        const country = this.filteredCountries[this.activeIndex];
        if (country) this.chooseCountry(country);
      } else if (event.key === "Escape") {
        event.preventDefault();
        this.closePicker(true);
      }
    },

    // Typing a search starts from the top match.
    onCountrySearch() {
      this.activeIndex = 0;
      this.scrollToActive();
    },

    // Close the list when focus moves outside the country box.
    onPickerFocusOut(event) {
      if (!event.currentTarget.contains(event.relatedTarget)) this.pickerOpen = false;
    },

    scrollToActive() {
      this.$nextTick(() => {
        const row = this.activeOptionId && document.getElementById(this.activeOptionId);
        if (row) row.scrollIntoView({ block: "nearest" });
      });
    },

    // Price x spaces for one cart entry, or null if the price is missing.
    lineTotal(item) {
      return item.lesson.priceValue === null ? null : item.lesson.priceValue * item.spaces;
    },

    // [AI-GENERATED] Lesson spaces fill effect code and math are written by an LLM.
    // How full the card's background bar is: spaces left out of the lesson's
    // capacity. Capacity is 5 (the brief's spaces per lesson), or more if a
    // lesson was loaded with more than 5.
    fillFraction(lesson) {
      if (lesson.spaceValue === null) return 0;
      const capacity = Math.max(5, lesson.startSpace ?? 0);
      return Math.min(1, lesson.spaceValue / capacity);
    },
    // [AI-GENERATED] end of fill effect.

    // 100 -> "£100.00"
    priceText(price) {
      return price === null ? "Price unavailable" : priceFormat.format(price);
    },

    // 5 -> "5 spaces left", 1 -> "1 space left", 0 -> "Full"
    spacesText(space) {
      if (space === null) return "Spaces unavailable";
      if (space === 0) return "Full";
      return `${space} ${space === 1 ? "space" : "spaces"} left`;
    },

    // Switch between light and dark, with a wave spreading out of the toggle.
    // [AI-GENERATED] Dark / Light Mode switch code and math are written by an LLM.
    toggleTheme(event) {
      // Ignore presses while a wave is still running: starting a second one
      // on top of the first crashed the page in testing.
      if (this.waveRunning) return;

      const next = this.theme === "dark" ? "light" : "dark";

      // Changing one attribute on <html> re-colours the whole page (styles.css).
      const applyTheme = () => {
        this.theme = next;
        document.documentElement.dataset.theme = next;
        saveTheme(next);
      };

      // No wave if the browser lacks the View Transitions API, or the user
      // has asked their device for reduced motion: switch instantly instead.
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!document.startViewTransition || reduceMotion) {
        applyTheme();
        return;
      }

      this.waveRunning = true;

      // ---- Geometry: where the wave starts, and how far it has to go ----
      const width = window.innerWidth;
      const height = window.innerHeight;
      const button = event.currentTarget.getBoundingClientRect();
      const cx = button.left + button.width / 2; // centre of the toggle
      const cy = button.top + button.height / 2;
      // The wave is finished when it reaches the furthest corner.
      const maxRadius = Math.max(
        Math.hypot(cx, cy), Math.hypot(width - cx, cy),
        Math.hypot(cx, height - cy), Math.hypot(width - cx, height - cy)
      );

      // ---- Elements on screen that will bounce ----
      // Each gets its own layer name, so the browser animates it separately,
      // plus the moment the wave first touches it (its nearest point).
      const targets = [...document.querySelectorAll(WAVE_SELECTOR)]
        .map((el) => {
          const box = el.getBoundingClientRect();
          const dx = Math.max(box.left - cx, 0, cx - box.right);
          const dy = Math.max(box.top - cy, 0, cy - box.bottom);
          const far = Math.hypot(
            Math.max(Math.abs(box.left - cx), Math.abs(box.right - cx)),
            Math.max(Math.abs(box.top - cy), Math.abs(box.bottom - cy))
          );
          return {
            el,
            box,
            delay: waveTimeFor(Math.min(1, Math.hypot(dx, dy) / maxRadius)), // first touch
            coveredAt: waveTimeFor(Math.min(1, far / maxRadius)),            // fully covered
          };
        })
        // Only elements fully in view: one half-scrolled out of its panel
        // would be drawn uncut on top of everything during the wave.
        .filter(({ el, box }) => box.width > 0 && isFullyVisible(el, box, width, height));
      targets.forEach(({ el }, i) => (el.style.viewTransitionName = `wave-${i}`));

      // ---- The four glowing screen edges, each on its own layer ----
      const sides = ["top", "bottom", "left", "right"];
      const edges = sides.map((side) => {
        const edge = document.createElement("div");
        edge.className = `theme-edge theme-edge--${side}`;
        edge.setAttribute("aria-hidden", "true");
        edge.style.viewTransitionName = `edge-${side}`;
        document.body.appendChild(edge);
        return edge;
      });

      // The browser pictures the page now (old theme), runs this function,
      // then pictures it again (new theme). The animations below move
      // between the two pictures.
      const transition = document.startViewTransition(async () => {
        applyTheme();
        edges.forEach((edge) => edge.classList.add("is-on")); // lit in the new picture only
        await this.$nextTick(); // let Vue redraw the sun/moon icon first
      });

      // Animate one part of the transition, e.g. "::view-transition-new(root)"
      const animatePart = (part, keyframes, options) =>
        document.documentElement.animate(keyframes, { ...options, pseudoElement: part });

      // Start everything in the same instant, so it all stays in step.
      transition.ready.then(() => {
        // (a) The new theme, uncovered as a circle growing from the toggle.
        animatePart("::view-transition-new(root)", {
          clipPath: [`circle(0px at ${cx}px ${cy}px)`, `circle(${maxRadius}px at ${cx}px ${cy}px)`],
        }, { duration: WAVE_MS, easing: WAVE_EASING, fill: "both" });

        // (b) The screen edges light up only where the circle touches them.
        // The lit part changes shape as the circle grows, so I work it out at
        // 40 moments along the way and let the browser blend between them.
        const total = WAVE_MS + WAVE_HOLD_MS + WAVE_FADE_MS;
        const steps = 40;
        const frames = { top: [], bottom: [], left: [], right: [] };
        for (let k = 0; k <= steps; k++) {
          const radius = maxRadius * waveProgressAt(k / steps);
          const insets = edgeInsets(radius, cx, cy, width, height);
          const offset = (k / steps) * (WAVE_MS / total); // position on the timeline
          sides.forEach((side) => frames[side].push({ clipPath: insets[side], offset }));
        }
        sides.forEach((side) => {
          frames[side].push({ clipPath: "inset(0 0 0 0)", offset: 1 }); // stays fully lit
          animatePart(`::view-transition-old(edge-${side})`, { opacity: [0, 0] }, { duration: total });
          animatePart(`::view-transition-new(edge-${side})`, frames[side], { duration: total, fill: "both" });
          // (c) Whole border lit: hold, then fade out.
          animatePart(`::view-transition-new(edge-${side})`, { opacity: [1, 0] },
            { duration: WAVE_FADE_MS, delay: WAVE_MS + WAVE_HOLD_MS, fill: "forwards" });
        });

        // (d) Each element changes theme exactly where the wave edge is: its
        // new picture is uncovered by the same growing circle (measured from
        // the element's own corner). It bounces as the wave reaches it; the
        // old picture bounces with it so the two stay lined up, and is hidden
        // once the circle has covered the whole element.
        // A springy bounce: a jump, then smaller and smaller wobbles.
        const wobble = { easing: "ease-in-out" };
        const bounce = [
          { transform: "translateY(0)", ...wobble },
          { transform: "translateY(-8px) scale(1.035)", offset: 0.16, ...wobble },
          { transform: "translateY(4px) scale(0.99)", offset: 0.34, ...wobble },
          { transform: "translateY(-3px) scale(1.01)", offset: 0.52, ...wobble },
          { transform: "translateY(1.5px)", offset: 0.68, ...wobble },
          { transform: "translateY(-0.5px)", offset: 0.84, ...wobble },
          { transform: "translateY(0)" },
        ];
        targets.forEach(({ box, delay, coveredAt }, i) => {
          const x = cx - box.left;
          const y = cy - box.top;
          animatePart(`::view-transition-new(wave-${i})`, {
            clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${maxRadius}px at ${x}px ${y}px)`],
          }, { duration: WAVE_MS, easing: WAVE_EASING, fill: "both" });
          animatePart(`::view-transition-old(wave-${i})`, { opacity: [1, 0] },
            { duration: 1, delay: coveredAt, fill: "both" });
          const move = { duration: 800, delay };
          animatePart(`::view-transition-new(wave-${i})`, bounce, move);
          animatePart(`::view-transition-old(wave-${i})`, bounce, move);
        });
      });

      // When the transition is over, remove the edges and the layer names.
      transition.finished.finally(() => {
        edges.forEach((edge) => edge.remove());
        targets.forEach(({ el }) => (el.style.viewTransitionName = ""));
        this.waveRunning = false;
      });
    },
    // [AI-GENERATED] end of toggleTheme.
  },

  // Leaving the cart page after an order clears the confirmation.
  watch: {
    // Search as you type: wait until typing pauses, then ask the server.
    searchText(text) {
      clearTimeout(this.searchTimer);
      const query = text.trim();
      if (query) this.clearTeacher(); // one filter at a time
      if (!query) {
        if (this.searchController) this.searchController.abort();
        this.searchKeys = null;
        this.searchState = "idle";
        this.searchedFor = "";
        return;
      }
      this.searchTimer = setTimeout(() => this.runSearch(query), SEARCH_DELAY_MS);
    },

    page(newPage) {
      if (newPage !== "cart") this.resetCheckout();
    },
  },

  // Runs once, when the app has started.
  mounted() {
    console.info(`After-School Lessons: using API at ${this.apiUrl}`);
    // Search helpers that don't need to update the page (not reactive).
    this.searchCache = new Map(); // search text -> matching lesson keys
    this.searchTimer = null;
    this.searchController = null;
    this.teacherCache = new Map(); // teacher id -> promise of their lesson keys

    this.loadLessons();
    this.loadCountries();
    this.loadTeachers();
  },
});

app.mount("#app");
