// app.js - CST3144 After-School Lessons front-end (M00949455)
// Vue 3, Options API, loaded from vendor/vue.global.prod.js (no build tools).
// The HTML template is inside #app in index.html.

// ---------------------------------------------------------------------------
// 1. API address
// Opened from my own computer (e.g. VS Code Live Server)? Use my local Express
// server. Opened anywhere else (GitHub Pages)? Use the live server on Render.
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
const WAVE_SELECTOR = ".rail > *, .panel-mid > *, .panel-main > *, [data-wave]";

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
// 4. The Vue app
// ---------------------------------------------------------------------------
const app = Vue.createApp({
  // State: values the page shows. Changing one updates the page automatically.
  data() {
    return {
      apiUrl: API_URL,
      page: "lessons", // which page is showing: "lessons" or "cart"
      theme: document.documentElement.dataset.theme || "light", // "light" or "dark"
      waveRunning: false, // true while the theme wave is playing
    };
  },

  // Values worked out from the state.
  computed: {
    // "https://m00949455-after-school.onrender.com" -> "m00949455-after-school.onrender.com"
    apiLabel() {
      return this.apiUrl.replace(/^https?:\/\//, "");
    },
  },

  // Actions (button clicks etc.)
  methods: {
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
        .filter(({ box }) => box.bottom > 0 && box.top < height && box.width > 0);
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
        const bounce = [
          { transform: "translateY(0)" },
          { transform: "translateY(-6px) scale(1.03)", offset: 0.35 },
          { transform: "translateY(2px)", offset: 0.7 },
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
          const move = { duration: 380, easing: "ease-out", delay };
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

  // Runs once, when the app has started.
  mounted() {
    console.info(`After-School Lessons: using API at ${this.apiUrl}`);
  },
});

app.mount("#app");
