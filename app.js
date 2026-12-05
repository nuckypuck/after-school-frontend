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
// 2. The Vue app
// ---------------------------------------------------------------------------
const app = Vue.createApp({
  // State: values the page shows. Changing one updates the page automatically.
  data() {
    return {
      apiUrl: API_URL,
      page: "lessons", // which page is showing: "lessons" or "cart"
    };
  },

  // Values worked out from the state.
  computed: {
    // "https://m00949455-after-school.onrender.com" -> "m00949455-after-school.onrender.com"
    apiLabel() {
      return this.apiUrl.replace(/^https?:\/\//, "");
    },
  },

  // Actions (button clicks etc.) are added here in later steps.
  methods: {},

  // Runs once, when the app has started.
  mounted() {
    console.info(`After-School Lessons: using API at ${this.apiUrl}`);
  },
});

app.mount("#app");
