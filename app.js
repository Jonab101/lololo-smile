
/* =========================================================
   IAWBEG PUBLIC WEBSITE
   Firebase + Live Homepage + Mobile Menu
   Automatic Country, Language, Currency and Time Zone
   ========================================================= */

import {
  initializeApp,
  getApps,
  getApp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
  getFirestore,
  collection,
  query,
  where,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

/* =========================================================
   1. FIREBASE CONFIGURATION
   ========================================================= */

const firebaseConfig = {
  apiKey: "AIzaSyAE45pPxu6g2wdv5loPKeReTyn5amOYAY8",
  authDomain: "iawbeg.firebaseapp.com",
  projectId: "iawbeg",
  storageBucket: "iawbeg.firebasestorage.app",
  messagingSenderId: "20944573985",
  appId: "1:20944573985:web:bae17ff67abe6281d17560"
};

const app = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

const db = getFirestore(app);

/* =========================================================
   2. GLOBAL VISITOR LOCATION SETTINGS
   ========================================================= */

const visitor = {
  country: "",
  countryCode: "",
  language: "en",
  currency: "GBP",
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  locationDetected: false
};

const LANGUAGE_OPTIONS = [
  "en",
  "fr",
  "zh",
  "ja",
  "ko",
  "th",
  "fil",
  "id",
  "es",
  "de",
  "hi"
];

const COUNTRY_SETTINGS = {
  NG: { language: "en", currency: "NGN" },
  GB: { language: "en", currency: "GBP" },
  US: { language: "en", currency: "USD" },
  CA: { language: "en", currency: "CAD" },
  AU: { language: "en", currency: "AUD" },
  NZ: { language: "en", currency: "NZD" },

  FR: { language: "fr", currency: "EUR" },
  BE: { language: "fr", currency: "EUR" },
  SN: { language: "fr", currency: "XOF" },
  CI: { language: "fr", currency: "XOF" },
  CM: { language: "fr", currency: "XAF" },
  CD: { language: "fr", currency: "CDF" },
  ML: { language: "fr", currency: "XOF" },
  BF: { language: "fr", currency: "XOF" },
  NE: { language: "fr", currency: "XOF" },
  TG: { language: "fr", currency: "XOF" },
  BJ: { language: "fr", currency: "XOF" },
  CH: { language: "fr", currency: "CHF" },

  CN: { language: "zh", currency: "CNY" },
  TW: { language: "zh", currency: "TWD" },
  HK: { language: "zh", currency: "HKD" },
  MO: { language: "zh", currency: "MOP" },

  JP: { language: "ja", currency: "JPY" },
  KR: { language: "ko", currency: "KRW" },
  TH: { language: "th", currency: "THB" },
  PH: { language: "fil", currency: "PHP" },
  ID: { language: "id", currency: "IDR" },

  ES: { language: "es", currency: "EUR" },
  MX: { language: "es", currency: "MXN" },
  CO: { language: "es", currency: "COP" },
  AR: { language: "es", currency: "ARS" },
  CL: { language: "es", currency: "CLP" },
  PE: { language: "es", currency: "PEN" },

  DE: { language: "de", currency: "EUR" },
  AT: { language: "de", currency: "EUR" },

  IN: { language: "hi", currency: "INR" }
};

const LANGUAGE_ALIASES = {
  tl: "fil",
  zh: "zh",
  "zh-cn": "zh",
  "zh-tw": "zh",
  fil: "fil",
  en: "en",
  fr: "fr",
  ja: "ja",
  ko: "ko",
  th: "th",
  id: "id",
  es: "es",
  de: "de",
  hi: "hi"
};

let googleTranslateReady = false;
let translationInitialized = false;
let googleTranslateScriptLoading = false;

/* =========================================================
   3. GENERAL HELPERS
   ========================================================= */

const $ = (selector) => document.querySelector(selector);

const escapeHTML = (value) => {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    };

    return entities[character];
  });
};

function getValue(object, paths, fallback = "") {
  for (const path of paths) {
    const value = path.split(".").reduce((current, key) => {
      return current && current[key] !== undefined
        ? current[key]
        : undefined;
    }, object);

    if (value !== undefined && value !== null && value !== "") {
      return value;
    }
  }

  return fallback;
}

function validImageURL(value) {
  if (!value) return "";

  try {
    const url = new URL(value);

    if (url.protocol === "https:" || url.protocol === "http:") {
      return url.href;
    }
  } catch {
    return "";
  }

  return "";
}

function safeLink(value) {
  if (!value) return "";

  try {
    const url = new URL(value, window.location.origin);

    if (url.protocol === "https:" || url.protocol === "http:") {
      return url.href;
    }
  } catch {
    return "";
  }

  return "";
}

/* =========================================================
   4. MONEY FORMATTING
   ========================================================= */

function formatGBP(value) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) return "";

  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    maximumFractionDigits: 2
  }).format(amount);
}

function formatLocalMoney(value, currency) {
  if (value === "" || value === null || value === undefined) {
    return "";
  }

  const amount = Number(value);
  const selectedCurrency = currency || visitor.currency;

  if (!Number.isFinite(amount)) {
    return `${value} ${selectedCurrency || ""}`.trim();
  }

  if (selectedCurrency && /^[A-Z]{3}$/.test(selectedCurrency)) {
    try {
      return new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: selectedCurrency,
        maximumFractionDigits: 2
      }).format(amount);
    } catch {
      // Use fallback.
    }
  }

  return `${amount.toLocaleString()} ${selectedCurrency || ""}`.trim();
}

/* =========================================================
   5. TIME ZONE AND DATE FORMATTING
   ========================================================= */

function formatDate(value) {
  if (!value) return "";

  let date = value;

  if (typeof value.toDate === "function") {
    date = value.toDate();
  } else {
    date = new Date(value);
  }

  if (Number.isNaN(date.getTime())) return "";

  try {
    return new Intl.DateTimeFormat(undefined, {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: visitor.timeZone
    }).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

function formatTime(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
      timeZone: visitor.timeZone
    }).format(date);
  } catch {
    return date.toLocaleTimeString();
  }
}

/* =========================================================
   6. GOOGLE TRANSLATION ENGINE
   ========================================================= */

function prepareTranslationElement() {
  if ($("#google_translate_element")) return;

  const element = document.createElement("div");

  element.id = "google_translate_element";

  element.style.position = "absolute";
  element.style.width = "1px";
  element.style.height = "1px";
  element.style.overflow = "hidden";
  element.style.clip = "rect(0, 0, 0, 0)";
  element.style.whiteSpace = "nowrap";

  document.body.appendChild(element);
}

function loadGoogleTranslate() {
  if (googleTranslateScriptLoading || googleTranslateReady) return;

  prepareTranslationElement();

  googleTranslateScriptLoading = true;

  window.googleTranslateElementInit = function () {
    if (!window.google || !window.google.translate) return;

    new window.google.translate.TranslateElement(
      {
        pageLanguage: "en",
        includedLanguages: LANGUAGE_OPTIONS.join(","),
        autoDisplay: false
      },
      "google_translate_element"
    );

    googleTranslateReady = true;
    googleTranslateScriptLoading = false;

    if (visitor.language !== "en") {
      setTimeout(() => {
        applyGoogleLanguage(visitor.language);
      }, 800);
    }
  };

  const script = document.createElement("script");

  script.src =
    "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";

  script.async = true;

  script.onerror = () => {
    googleTranslateScriptLoading = false;
    console.warn("The translation service could not be loaded.");
  };

  document.head.appendChild(script);
}

function applyGoogleLanguage(language) {
  if (!LANGUAGE_OPTIONS.includes(language)) return;

  visitor.language = language;

  document.documentElement.setAttribute("lang", language);

  try {
    const cookieValue = language === "en"
      ? "/en/en"
      : `/en/${language}`;

    document.cookie =
      `googtrans=${cookieValue};path=/;max-age=31536000;SameSite=Lax`;

    document.cookie =
      `googtrans=${cookieValue};path=/;domain=${window.location.hostname};max-age=31536000;SameSite=Lax`;
  } catch {
    // Translation can still work through the Google selector.
  }

  if (!googleTranslateReady) {
    loadGoogleTranslate();
    return;
  }

  const combo = document.querySelector(".goog-te-combo");

  if (combo) {
    combo.value = language;
    combo.dispatchEvent(new Event("change"));
  } else {
    setTimeout(() => {
      const retryCombo = document.querySelector(".goog-te-combo");

      if (retryCombo) {
        retryCombo.value = language;
        retryCombo.dispatchEvent(new Event("change"));
      }
    }, 1000);
  }

  updateLanguageSelector(language);
}

function updateLanguageSelector(language) {
  const selector = $("#languageSelector");

  if (!selector) return;

  if (Array.from(selector.options).some((option) => option.value === language)) {
    selector.value = language;
  }
}

function setupLanguageSelector() {
  const selector = $("#languageSelector");

  if (!selector) return;

  selector.addEventListener("change", () => {
    const selectedLanguage = selector.value;

    if (!LANGUAGE_OPTIONS.includes(selectedLanguage)) return;

    try {
      localStorage.setItem("iawbeg_preferred_language", selectedLanguage);
    } catch {
      // Continue without saved preference.
    }

    applyGoogleLanguage(selectedLanguage);
  });
}

/* =========================================================
   7. AUTOMATIC COUNTRY AND LOCATION DETECTION
   ========================================================= */

function getBrowserLanguage() {
  const browserLanguage =
    navigator.language ||
    navigator.userLanguage ||
    "en";

  const normalized = browserLanguage.toLowerCase();

  return LANGUAGE_ALIASES[normalized] ||
    LANGUAGE_ALIASES[normalized.split("-")[0]] ||
    "en";
}

function getSavedLanguage() {
  try {
    const saved = localStorage.getItem("iawbeg_preferred_language");

    if (LANGUAGE_OPTIONS.includes(saved)) {
      return saved;
    }
  } catch {
    // Continue with automatic detection.
  }

  return "";
}

function setVisitorLocation(data) {
  const countryCode = String(data.country_code || "").toUpperCase();

  const settings = COUNTRY_SETTINGS[countryCode] || {
    language: getBrowserLanguage(),
    currency: data.currency?.code || "GBP"
  };

  visitor.country = data.country || "";
  visitor.countryCode = countryCode;
  visitor.currency = data.currency?.code || settings.currency;
  visitor.timeZone =
    data.timezone?.id ||
    Intl.DateTimeFormat().resolvedOptions().timeZone ||
    "UTC";

  visitor.locationDetected = true;

  const savedLanguage = getSavedLanguage();

  visitor.language = savedLanguage || settings.language;

  updateLanguageSelector(visitor.language);

  if (!translationInitialized) {
    translationInitialized = true;
    loadGoogleTranslate();
  } else {
    applyGoogleLanguage(visitor.language);
  }

  document.documentElement.setAttribute("lang", visitor.language);

  document.documentElement.dataset.country = countryCode;

  document.documentElement.dataset.timezone = visitor.timeZone;
}

async function detectVisitorLocation() {
  const savedLanguage = getSavedLanguage();

  if (savedLanguage) {
    visitor.language = savedLanguage;
    updateLanguageSelector(savedLanguage);
  }

  try {
    const response = await fetch("https://ipwho.is/", {
      method: "GET",
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error("Location service unavailable.");
    }

    const data = await response.json();

    if (!data.success) {
      throw new Error("Location could not be detected.");
    }

    setVisitorLocation(data);

  } catch (error) {
    console.warn("Automatic location detection unavailable:", error);

    visitor.language = savedLanguage || getBrowserLanguage();

    updateLanguageSelector(visitor.language);

    visitor.timeZone =
      Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

    if (!translationInitialized) {
      translationInitialized = true;
      loadGoogleTranslate();
    } else {
      applyGoogleLanguage(visitor.language);
    }
  }
}

/* =========================================================
   8. MOBILE NAVIGATION
   ========================================================= */

function setupNavigation() {
  const menuButton =
    $("#mobileMenuToggle") ||
    $("#menuToggle") ||
    $(".mobile-menu-toggle");

  const navigation =
    $("#mainNavigation") ||
    $("#navLinks") ||
    $(".main-navigation") ||
    $(".nav-links");

  if (!menuButton || !navigation) return;

  menuButton.setAttribute("aria-expanded", "false");
  menuButton.setAttribute("aria-controls", navigation.id || "mainNavigation");

  menuButton.addEventListener("click", () => {
    const isOpen = navigation.classList.toggle("active");

    menuButton.setAttribute("aria-expanded", String(isOpen));

    menuButton.setAttribute(
      "aria-label",
      isOpen ? "Close navigation menu" : "Open navigation menu"
    );

    menuButton.innerHTML = isOpen
      ? '<i class="fas fa-times" aria-hidden="true"></i>'
      : '<i class="fas fa-bars" aria-hidden="true"></i>';
  });

  navigation.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      navigation.classList.remove("active");

      menuButton.setAttribute("aria-expanded", "false");
      menuButton.setAttribute("aria-label", "Open navigation menu");

      menuButton.innerHTML =
        '<i class="fas fa-bars" aria-hidden="true"></i>';
    });
  });

  document.addEventListener("click", (event) => {
    if (
      !navigation.contains(event.target) &&
      !menuButton.contains(event.target)
    ) {
      navigation.classList.remove("active");

      menuButton.setAttribute("aria-expanded", "false");
      menuButton.setAttribute("aria-label", "Open navigation menu");

      menuButton.innerHTML =
        '<i class="fas fa-bars" aria-hidden="true"></i>';
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 768) {
      navigation.classList.remove("active");
      menuButton.setAttribute("aria-expanded", "false");
    }
  });
}

/* =========================================================
   9. APPROVED APPLICANTS
   ========================================================= */

const applicantsContainer = $("#approvedApplicantsList");
const applicantsDots = $("#applicantsDots");

let applicantRefreshTimer = null;

function isApplicantAnnouncement(data) {
  const type = String(data.type || data.category || "").toLowerCase();

  return (
    type.includes("applicant") ||
    type.includes("beneficiar") ||
    Boolean(
      getValue(data, [
        "programmeId",
        "applicantName",
        "fullName",
        "applicant.fullName",
        "profileToken",
        "verificationToken"
      ])
    )
  );
}

function getApplicantCard(data) {
  const name = getValue(data, [
    "applicant.fullName",
    "fullName",
    "applicantName",
    "name"
  ], "Approved Applicant");

  const country = getValue(data, [
    "applicant.country",
    "country"
  ]);

  const state = getValue(data, [
    "applicant.state",
    "state"
  ]);

  const photo = validImageURL(getValue(data, [
    "applicant.photoURL",
    "photoURL",
    "photoUrl",
    "imageURL",
    "imageUrl",
    "photo"
  ]));

  const encouragement = getValue(data, [
    "encouragement",
    "wordsOfEncouragement",
    "message",
    "description",
    "applicant.encouragement"
  ]);

  const gbpAmount = getValue(data, [
    "grantAmountGBP",
    "amountGBP",
    "originalGBP",
    "grantGBP",
    "applicant.grantAmountGBP"
  ]);

  const localAmount = getValue(data, [
    "localAmount",
    "grantAmountLocal",
    "convertedAmount",
    "applicant.localAmount"
  ]);

  const currency = getValue(data, [
    "localCurrency",
    "currency",
    "currencyCode",
    "applicant.localCurrency"
  ], visitor.currency);

  const token = getValue(data, [
    "profileToken",
    "verificationToken",
    "qrToken",
    "publicToken",
    "token",
    "applicant.profileToken"
  ]);

  const suppliedVerificationURL = safeLink(getValue(data, [
    "verificationUrl",
    "verifyUrl",
    "profileUrl"
  ]));

  let verificationURL = suppliedVerificationURL;

  if (!verificationURL && token) {
    verificationURL =
      `${window.location.origin}/verify.html?id=${encodeURIComponent(token)}`;
  }

  const location = [state, country]
    .filter(Boolean)
    .map(escapeHTML)
    .join(", ");

  const grantGBP = gbpAmount !== ""
    ? `<div class="applicant-grant">
         <strong>${escapeHTML(formatGBP(gbpAmount))}</strong>
         <span>Original grant amount</span>
       </div>`
    : "";

  const grantLocal = localAmount !== ""
    ? `<div class="applicant-grant">
         <strong>${escapeHTML(formatLocalMoney(localAmount, currency))}</strong>
         <span>Local currency equivalent</span>
       </div>`
    : "";

  const photoHTML = photo
    ? `<img src="${escapeHTML(photo)}"
            alt="${escapeHTML(name)}"
            class="applicant-photo"
            loading="lazy">`
    : `<div class="applicant-photo applicant-photo-placeholder">
         <span>IAWBEG</span>
       </div>`;

  const viewLink = verificationURL
    ? `<a class="applicant-verify-link"
          href="${escapeHTML(verificationURL)}">
          View approved status
       </a>`
    : "";

  return `
    <article class="applicant-card">
      <div class="applicant-card-image">
        ${photoHTML}
        <span class="approved-badge">
          <i class="fas fa-check-circle" aria-hidden="true"></i>
          APPROVED
        </span>
      </div>

      <div class="applicant-card-content">
        <h3>${escapeHTML(name)}</h3>

        ${location
          ? `<p class="applicant-country">${location}</p>`
          : ""}

        <div class="applicant-grants">
          ${grantGBP}
          ${grantLocal}
        </div>

        ${encouragement
          ? `<p class="applicant-message">
               ${escapeHTML(encouragement)}
             </p>`
          : ""}

        ${viewLink}
      </div>
    </article>
  `;
}

function updateApplicantDots() {
  if (!applicantsDots || !applicantsContainer) return;

  const cards = Array.from(
    applicantsContainer.querySelectorAll(".applicant-card")
  );

  if (!cards.length) {
    applicantsDots.innerHTML = "";
    return;
  }

  applicantsDots.innerHTML = cards.map((_, index) => `
    <button
      type="button"
      class="applicant-dot ${index === 0 ? "active" : ""}"
      aria-label="Go to applicant ${index + 1}"
      data-index="${index}">
    </button>
  `).join("");

  applicantsDots.querySelectorAll(".applicant-dot").forEach((dot) => {
    dot.addEventListener("click", () => {
      const index = Number(dot.dataset.index);
      const card = cards[index];

      if (card) {
        card.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
          inline: "start"
        });
      }
    });
  });
}

function setupApplicantSlider() {
  const previous = $("#applicantsPrev");
  const next = $("#applicantsNext");

  if (!applicantsContainer) return;

  if (previous) {
    previous.addEventListener("click", () => {
      applicantsContainer.scrollBy({
        left: -applicantsContainer.clientWidth,
        behavior: "smooth"
      });
    });
  }

  if (next) {
    next.addEventListener("click", () => {
      applicantsContainer.scrollBy({
        left: applicantsContainer.clientWidth,
        behavior: "smooth"
      });
    });
  }

  applicantsContainer.addEventListener("scroll", () => {
    if (!applicantsDots) return;

    const cards = Array.from(
      applicantsContainer.querySelectorAll(".applicant-card")
    );

    if (!cards.length) return;

    const currentIndex = Math.round(
      applicantsContainer.scrollLeft /
      Math.max(cards[0].offsetWidth + 20, 1)
    );

    applicantsDots.querySelectorAll(".applicant-dot").forEach((dot, index) => {
      dot.classList.toggle("active", index === currentIndex);
    });
  });
}

function renderApplicants(records) {
  if (!applicantsContainer) return;

  if (!records.length) {
    applicantsContainer.innerHTML = `
      <div class="homepage-empty-state">
        <p>Approved applicant announcements will appear here.</p>
      </div>
    `;

    if (applicantsDots) applicantsDots.innerHTML = "";
    return;
  }

  applicantsContainer.innerHTML = records
    .map((record) => getApplicantCard(record))
    .join("");

  updateApplicantDots();
}

/* =========================================================
   10. PUBLIC STORIES
   ========================================================= */

const storiesContainer = $("#publicStoriesList");

function getStoryCard(data) {
  const title = getValue(data, [
    "title",
    "headline"
  ], "IAWBEG Update");

  const description = getValue(data, [
    "description",
    "content",
    "message",
    "story"
  ]);

  const image = validImageURL(getValue(data, [
    "imageURL",
    "imageUrl",
    "photoURL",
    "photoUrl",
    "image"
  ]));

  const date = formatDate(getValue(data, [
    "createdAt",
    "publishedAt",
    "date"
  ]));

  const imageHTML = image
    ? `<img src="${escapeHTML(image)}"
            alt="${escapeHTML(title)}"
            loading="lazy">`
    : "";

  return `
    <article class="story-card">
      ${imageHTML}

      <div class="story-card-content">
        ${date
          ? `<span class="story-date">${escapeHTML(date)}</span>`
          : ""}

        <h3>${escapeHTML(title)}</h3>

        ${description
          ? `<p>${escapeHTML(description)}</p>`
          : ""}
      </div>
    </article>
  `;
}

function renderStories(records) {
  if (!storiesContainer) return;

  if (!records.length) {
    storiesContainer.innerHTML = `
      <div class="homepage-empty-state">
        <p>New IAWBEG stories and updates will appear here.</p>
      </div>
    `;
    return;
  }

  storiesContainer.innerHTML = records
    .map((record) => getStoryCard(record))
    .join("");
}

/* =========================================================
   11. LIVE FIRESTORE HOMEPAGE CONTENT
   ========================================================= */

function showHomepageError(message) {
  const containers = [
    applicantsContainer,
    storiesContainer
  ].filter(Boolean);

  containers.forEach((container) => {
    container.innerHTML = `
      <div class="homepage-error-state">
        <p>${escapeHTML(message)}</p>
      </div>
    `;
  });
}

function loadHomepageContent() {
  const publicStoriesQuery = query(
    collection(db, "publicStories"),
    where("published", "==", true)
  );

  onSnapshot(
    publicStoriesQuery,
    (snapshot) => {
      const records = snapshot.docs.map((document) => ({
        id: document.id,
        ...document.data()
      }));

      records.sort((a, b) => {
        const dateA = getValue(a, ["publishedAt", "createdAt"]);
        const dateB = getValue(b, ["publishedAt", "createdAt"]);

        const timeA = dateA?.toMillis
          ? dateA.toMillis()
          : new Date(dateA || 0).getTime();

        const timeB = dateB?.toMillis
          ? dateB.toMillis()
          : new Date(dateB || 0).getTime();

        return timeB - timeA;
      });

      const applicantAnnouncements = records.filter(
        isApplicantAnnouncement
      );

      const publicStories = records.filter(
        (record) => !isApplicantAnnouncement(record)
      );

      renderApplicants(applicantAnnouncements);
      renderStories(publicStories);
    },
    (error) => {
      console.error("Homepage content error:", error);

      showHomepageError(
        "We could not load homepage updates right now. Please refresh the page."
      );
    }
  );
}

/* =========================================================
   12. AUTOMATIC APPLICANT SLIDING
   ========================================================= */

function startApplicantAutoSlide() {
  if (!applicantsContainer) return;

  if (applicantRefreshTimer) {
    clearInterval(applicantRefreshTimer);
  }

  applicantRefreshTimer = setInterval(() => {
    const cards = applicantsContainer.querySelectorAll(".applicant-card");

    if (cards.length < 2) return;

    if (
      applicantsContainer.matches(":hover") ||
      applicantsContainer.contains(document.activeElement)
    ) {
      return;
    }

    const atEnd =
      applicantsContainer.scrollLeft +
      applicantsContainer.clientWidth >=
      applicantsContainer.scrollWidth - 10;

    if (atEnd) {
      applicantsContainer.scrollTo({
        left: 0,
        behavior: "smooth"
      });
    } else {
      applicantsContainer.scrollBy({
        left: applicantsContainer.clientWidth,
        behavior: "smooth"
      });
    }
  }, 5000);
}

/* =========================================================
   13. SMOOTH PAGE LINKS
   ========================================================= */

function setupSmoothLinks() {
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener("click", (event) => {
      const targetID = link.getAttribute("href");

      if (!targetID || targetID === "#") return;

      const target = document.querySelector(targetID);

      if (!target) return;

      event.preventDefault();

      target.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    });
  });
}

/* =========================================================
   14. CURRENT YEAR
   ========================================================= */

function setupCurrentYear() {
  const yearElement = $("#currentYear");

  if (yearElement) {
    yearElement.textContent = new Date().getFullYear();
  }
}

/* =========================================================
   15. INITIALIZE PUBLIC WEBSITE
   ========================================================= */

function initializeHomepage() {
  setupNavigation();
  setupSmoothLinks();
  setupApplicantSlider();
  setupLanguageSelector();
  setupCurrentYear();

  loadHomepageContent();

  startApplicantAutoSlide();

  detectVisitorLocation();
}

initializeHomepage();
