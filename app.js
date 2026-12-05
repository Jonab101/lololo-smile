
/* ============================================================
   IAWBEG ADMINISTRATION SYSTEM
   Firebase Authentication + Firestore + Cloudinary
   Applicants + Payments + Stories + Homepage + ID Verification
   Updated: Official Verification URL + Public Verification Sync
   ============================================================ */

// ------------------------------------------------------------
// 1. FIREBASE IMPORTS
// ------------------------------------------------------------

import { initializeApp, getApps, getApp } from
  "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  getFirestore,
  collection,
  addDoc,
  getDoc,
  getDocs,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// ------------------------------------------------------------
// 2. FIREBASE CONFIGURATION
// ------------------------------------------------------------

const firebaseConfig = {
  apiKey: "AIzaSyBzw7cxSITD3zVnI4oU6SiXTe_NHPJHpMY",
  authDomain: "grant-df006.firebaseapp.com",
  projectId: "grant-df006",
  storageBucket: "grant-df006.firebasestorage.app",
  messagingSenderId: "872639196824",
  appId: "1:872639196824:web:4ede52df00a34ccad72aed"
};

const app = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

const auth = getAuth(app);
const db = getFirestore(app);

// ------------------------------------------------------------
// 3. ORGANISATION CONFIGURATION
// ------------------------------------------------------------

const ADMIN_EMAIL = "oniovosajonathan9@gmail.com";

// Official published website verification address.
// Do not replace this with the Vercel preview/deployment URL.

const OFFICIAL_VERIFICATION_BASE_URL =
  "https://asian-grant.vercel.app/verification.html";

const CLOUDINARY_CONFIG = {
  cloudName: "dwjydbflp",
  uploadPreset: "Grant_yes"
};

const COLLECTIONS = {
  applicants: "beneficiaries",
  payments: "payments",
  beneficiaries: "beneficiaries",
  programmes: "programmes",
  stories: "publicStories",
  settings: "settings",
  publicVerifications: "publicVerifications"
};

const DEFAULT_SETTINGS = {
  organisationName: "IAWBEG",
  programmePrefix: "IAWBEG",
  programmeWebsite: "https://asian-grant.vercel.app",
  verificationBaseUrl: OFFICIAL_VERIFICATION_BASE_URL,
  idCardValidity: "One Year",
  idCardFooter: "Official Programme Identification",
  defaultVerificationMessage:
    "This programme identification is registered with IAWBEG. Please verify the information through the official verification page."
};

let applicants = [];
let payments = [];
let stories = [];
let currentApplicant = null;
let currentRate = null;
let currentCurrency = "NGN";
let currentSettings = { ...DEFAULT_SETTINGS };

let unsubscribeApplicants = null;
let unsubscribePayments = null;
let unsubscribeStories = null;

// ------------------------------------------------------------
// 4. GENERAL HELPERS
// ------------------------------------------------------------

const $ = id => document.getElementById(id);

function value(id) {
  return $(id)?.value?.trim() || "";
}

function setValue(id, val) {
  if ($(id)) $(id).value = val ?? "";
}

function setText(id, val) {
  if ($(id)) $(id).textContent = val ?? "";
}

function checked(id) {
  return Boolean($(id)?.checked);
}

function showMessage(id, message, type = "info") {
  const element = $(id);
  if (!element) return;

  element.textContent = message;
  element.dataset.type = type;
}

function notify(message) {
  const element = $("softwareNotification");
  if (!element) return;

  element.textContent = message;
  element.classList.add("show");

  setTimeout(() => {
    element.classList.remove("show");
  }, 4000);
}

function escapeHTML(text = "") {
  return String(text).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function formatMoney(amount, currency = "GBP") {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency
  }).format(Number(amount) || 0);
}

function today() {
  return new Date().toISOString().split("T")[0];
}

function generateProgrammeNumber(prefix = "IAWBEG") {
  const year = new Date().getFullYear();
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();

  return `${prefix}-${year}-${random}`;
}

function getApplicant(id) {
  return applicants.find(item => item.id === id);
}

// ------------------------------------------------------------
// 5. CLOUDINARY UPLOAD
// ------------------------------------------------------------

async function uploadToCloudinary(file) {
  if (!file) return null;

  if (!file.type.startsWith("image/") &&
      file.type !== "application/pdf") {
    throw new Error("Unsupported file type.");
  }

  const maxSize = 10 * 1024 * 1024;

  if (file.size > maxSize) {
    throw new Error("File must not exceed 10MB.");
  }

  const endpoint =
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CONFIG.cloudName}/auto/upload`;

  const formData = new FormData();

  formData.append("file", file);
  formData.append("upload_preset", CLOUDINARY_CONFIG.uploadPreset);

  const response = await fetch(endpoint, {
    method: "POST",
    body: formData
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      result.error?.message || "Cloudinary upload failed."
    );
  }

  return {
    url: result.secure_url,
    publicId: result.public_id,
    resourceType: result.resource_type,
    format: result.format
  };
}

// ------------------------------------------------------------
// 6. AUTOMATIC COUNTRY CURRENCY
// ------------------------------------------------------------

const COUNTRY_CURRENCIES = {
  Nigeria: "NGN",
  Indonesia: "IDR",
  Malaysia: "MYR",
  Philippines: "PHP",
  "United Kingdom": "GBP",
  Ghana: "GHS",
  Kenya: "KES",
  Uganda: "UGX",
  Tanzania: "TZS",
  India: "INR",
  Pakistan: "PKR",
  Bangladesh: "BDT",
  Singapore: "SGD",
  "South Africa": "ZAR",
  Cameroon: "XAF",
  Senegal: "XOF"
};

function getCurrencyForCountry(country) {
  return COUNTRY_CURRENCIES[country] || "USD";
}

async function getExchangeRate(currency) {
  if (currency === "GBP") {
    return 1;
  }

  const response = await fetch(
    "https://open.er-api.com/v6/latest/GBP"
  );

  if (!response.ok) {
    throw new Error("Unable to retrieve exchange rates.");
  }

  const data = await response.json();

  if (data.result !== "success" || !data.rates[currency]) {
    throw new Error("Exchange rate unavailable for " + currency);
  }

  return data.rates[currency];
}

async function updateGrantConversion() {
  const country = value("country");
  const amount = Number(value("grantAmountGBP"));

  if (!country || !amount) return;

  currentCurrency = getCurrencyForCountry(country);

  setValue("localCurrency", currentCurrency);
  setValue("targetCurrency", currentCurrency);

  try {
    currentRate = await getExchangeRate(currentCurrency);

    const converted = amount * currentRate;

    setValue("localGrantAmount",
      formatMoney(converted, currentCurrency));

    setValue("grantExchangeRate",
      `1 GBP = ${currentRate} ${currentCurrency}`);

    setValue("grantConversionDate", today());

    updatePaymentConversion();

  } catch (error) {
    showMessage(
      "beneficiaryFormMessage",
      "Currency conversion unavailable. Please try again.",
      "error"
    );
  }
}

async function updatePaymentConversion() {
  const amount = Number(value("amountGBP"));
  const country = getApplicant(value("paymentBeneficiary"))?.country;

  if (!amount || !country) return;

  const currency = getCurrencyForCountry(country);

  try {
    const rate = await getExchangeRate(currency);

    setValue("targetCurrency", currency);
    setValue("convertedAmount",
      formatMoney(amount * rate, currency));

    setValue("exchangeRateValue",
      `1 GBP = ${rate} ${currency}`);

    setValue("conversionDate", today());

  } catch (error) {
    setValue("convertedAmount", "Conversion unavailable");
  }
}

// ------------------------------------------------------------
// 7. AUTHENTICATION
// ------------------------------------------------------------

function showLogin() {
  $("loginScreen")?.removeAttribute("hidden");
  $("softwareApp")?.setAttribute("hidden", "");
}

function showApplication() {
  $("loginScreen")?.setAttribute("hidden", "");
  $("softwareApp")?.removeAttribute("hidden");
}

$("loginForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  const email = value("loginEmail").toLowerCase();
  const password = value("loginPassword");
  const button = $("loginButton");

  if (button) button.disabled = true;

  showMessage("loginError", "Signing in...");

  try {
    const result = await signInWithEmailAndPassword(
      auth,
      email,
      password
    );

    if (result.user.email?.toLowerCase() !== ADMIN_EMAIL) {
      await signOut(auth);
      throw new Error("This account is not authorised as an administrator.");
    }

    showMessage("loginError", "");

  } catch (error) {
    showMessage(
      "loginError",
      error.message || "Unable to sign in.",
      "error"
    );
  } finally {
    if (button) button.disabled = false;
  }
});

$("logoutButton")?.addEventListener("click", async () => {
  await signOut(auth);
  notify("You have signed out.");
});

onAuthStateChanged(auth, async user => {
  if (!user) {
    showLogin();
    stopListeners();
    return;
  }

  if (user.email?.toLowerCase() !== ADMIN_EMAIL) {
    await signOut(auth);
    showLogin();
    showMessage("loginError", "Unauthorised administrator account.");
    return;
  }

  showApplication();

  await loadSettings();
  startListeners();
  setDefaultDates();
});

// ------------------------------------------------------------
// 8. FIRESTORE LIVE DATA
// ------------------------------------------------------------

function stopListeners() {
  if (unsubscribeApplicants) unsubscribeApplicants();
  if (unsubscribePayments) unsubscribePayments();
  if (unsubscribeStories) unsubscribeStories();

  unsubscribeApplicants = null;
  unsubscribePayments = null;
  unsubscribeStories = null;
}

function startListeners() {
  stopListeners();

  unsubscribeApplicants = onSnapshot(
    collection(db, COLLECTIONS.applicants),
    snapshot => {
      applicants = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      renderApplicants();
      renderDashboard();
      populateApplicantSelectors();
      renderIdManagement();
      renderHomepagePublications();
    },
    error => notify("Applicant records could not be loaded.")
  );

  unsubscribePayments = onSnapshot(
    collection(db, COLLECTIONS.payments),
    snapshot => {
      payments = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      renderPayments();
      renderDashboard();
    },
    error => notify("Payment records could not be loaded.")
  );

  unsubscribeStories = onSnapshot(
    collection(db, COLLECTIONS.stories),
    snapshot => {
      stories = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      renderStories();
      renderDashboard();
      renderHomepagePublications();
    },
    error => notify("Stories could not be loaded.")
  );
}

function setDefaultDates() {
  if ($("issueDate") && !$("issueDate").value) {
    setValue("issueDate", today());
  }

  if ($("grantPaymentDate") && !$("grantPaymentDate").value) {
    setValue("grantPaymentDate", today());
  }

  if ($("paymentDate") && !$("paymentDate").value) {
    setValue("paymentDate", today());
  }
}

// ------------------------------------------------------------
// 9. NAVIGATION
// ------------------------------------------------------------

document.querySelectorAll(".nav-link").forEach(button => {
  button.addEventListener("click", () => {
    const page = button.dataset.page;

    document.querySelectorAll(".nav-link").forEach(item =>
      item.classList.remove("active")
    );

    document.querySelectorAll(".page-section").forEach(section =>
      section.classList.remove("active")
    );

    button.classList.add("active");
    $("page-" + page)?.classList.add("active");

    setText(
      "currentPageTitle",
      button.textContent.trim()
    );

    $("sidebar")?.classList.remove("open");
  });
});

$("mobileMenuButton")?.addEventListener("click", () => {
  $("sidebar")?.classList.toggle("open");
});

// ------------------------------------------------------------
// 10. APPLICANT REGISTRATION
// ------------------------------------------------------------

$("beneficiaryPhoto")?.addEventListener("change", event => {
  const file = event.target.files[0];

  if (!file) return;

  const preview = $("photoPreview");
  if (!preview) return;

  preview.src = URL.createObjectURL(file);
  preview.hidden = false;
});

$("country")?.addEventListener("change", updateGrantConversion);
$("grantAmountGBP")?.addEventListener("input", updateGrantConversion);

$("beneficiaryForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  const button = $("saveBeneficiaryButton");

  if (button) button.disabled = true;

  showMessage(
    "beneficiaryFormMessage",
    "Saving applicant record..."
  );

  try {
    const editingId = value("editingBeneficiaryId");

    const existing = editingId
      ? getApplicant(editingId)
      : null;

    let photo = existing?.photo || "";

    const photoFile = $("beneficiaryPhoto")?.files[0];

    if (photoFile) {
      const uploaded = await uploadToCloudinary(photoFile);
      photo = uploaded.url;
    }

    const country = value("country");
    const currency = getCurrencyForCountry(country);
    const grantGBP = Number(value("grantAmountGBP")) || 0;

    let rate = currentRate;

    if (grantGBP && currency) {
      rate = await getExchangeRate(currency);
    }

    const programmeId =
      value("programmeId") ||
      generateProgrammeNumber(currentSettings.programmePrefix);

    const applicantData = {
      fullName: value("fullName"),
      dateOfBirth: value("dateOfBirth"),
      sex: value("sex"),
      nationality: value("nationality"),
      country,
      stateProvince: value("stateProvince"),
      maritalStatus: value("maritalStatus"),
      children: Number(value("children")) || 0,
      occupation: value("occupation"),
      email: value("email"),
      phone: value("phone"),
      residentialAddress: value("residentialAddress"),

      businessName: value("businessName"),
      businessCategory: value("businessCategory"),
      businessPlan: value("businessPlan"),

      programmeId,
      issueDate: value("issueDate") || today(),
      membershipStatus: value("membershipStatus") || "Active",
      grantStatus: "APPROVED",

      grantAmountGBP: grantGBP,
      grantCurrency: "GBP",
      localCurrency: currency,
      localGrantAmount: rate ? grantGBP * rate : 0,
      grantExchangeRate: rate || null,
      grantConversionDate: today(),

      grantPaymentDate: value("grantPaymentDate"),
      grantPaymentReference: value("grantPaymentReference"),

      applicantDescription: value("applicantDescription"),
      encouragementMessage: value("encouragementMessage"),

      publicationConsent: checked("publicationConsent"),
      receiptPublicationConsent: checked("receiptPublicationConsent"),

      photo,
      status: "APPROVED",
      approved: true,
      updatedAt: serverTimestamp()
    };

    if (!existing) {
      applicantData.createdAt = serverTimestamp();
      applicantData.createdBy = auth.currentUser.email;

      const created = await addDoc(
        collection(db, COLLECTIONS.applicants),
        applicantData
      );

      // Publish the public-safe verification record.
      await syncPublicVerification({
        ...applicantData,
        id: created.id
      });

      // Create a payment record only when a grant amount is entered.
      if (grantGBP > 0) {
        await addDoc(collection(db, COLLECTIONS.payments), {
          beneficiaryId: created.id,
          beneficiaryName: applicantData.fullName,
          programmeId,
          amountGBP: grantGBP,
          localCurrency: currency,
          convertedAmount: rate ? grantGBP * rate : 0,
          exchangeRate: rate || null,
          conversionDate: today(),
          paymentDate: applicantData.grantPaymentDate,
          paymentReference: applicantData.grantPaymentReference,
          status: "Pending",
          createdAt: serverTimestamp()
        });
      }

      notify("Applicant registered and verification record processed.");

    } else {
      await updateDoc(
        doc(db, COLLECTIONS.applicants, editingId),
        applicantData
      );

      // Update public record and remove an old ID if it changed.
      await syncPublicVerification(
        {
          ...existing,
          ...applicantData,
          id: editingId
        },
        existing.programmeId
      );

      notify("Applicant record updated successfully.");
    }

    resetApplicantForm();

    showMessage(
      "beneficiaryFormMessage",
      "Applicant record saved successfully.",
      "success"
    );

  } catch (error) {
    console.error("Applicant save/public verification error:", error);

    showMessage(
      "beneficiaryFormMessage",
      error.message || "Unable to save applicant or publish verification record.",
      "error"
    );

  } finally {
    if (button) button.disabled = false;
  }
});

function resetApplicantForm() {
  $("beneficiaryForm")?.reset();

  setValue("editingBeneficiaryId", "");
  setValue("programmeId", "");
  setValue("grantStatus", "APPROVED");
  setValue("grantCurrency", "GBP");

  if ($("photoPreview")) {
    $("photoPreview").src = "";
    $("photoPreview").hidden = true;
  }

  setDefaultDates();
}

$("resetBeneficiaryForm")?.addEventListener(
  "click",
  resetApplicantForm
);

// ------------------------------------------------------------
// 11. APPLICANT DISPLAY AND SEARCH
// ------------------------------------------------------------

function renderApplicants() {
  const container = $("beneficiaryList");
  if (!container) return;

  const search = value("beneficiarySearch").toLowerCase();
  const country = value("beneficiaryCountryFilter");
  const status = value("beneficiaryStatusFilter");

  const filtered = applicants.filter(item => {
    const matchesSearch =
      (item.fullName || "").toLowerCase().includes(search) ||
      (item.programmeId || "").toLowerCase().includes(search);

    const matchesCountry = !country || item.country === country;
    const matchesStatus = !status || item.status === status;

    return matchesSearch && matchesCountry && matchesStatus;
  });

  if (!filtered.length) {
    container.textContent = "No applicant records found.";
    return;
  }

  container.innerHTML = filtered.map(item => `
    <article class="data-item">
      <div>
        <strong>${escapeHTML(item.fullName)}</strong>
        <p>${escapeHTML(item.programmeId || "No programme ID")}</p>
        <p>${escapeHTML(item.country || "")}</p>
        <span>${escapeHTML(item.status || "APPROVED")}</span>
      </div>

      <div class="data-actions">
        <button data-edit="${item.id}">Edit</button>
        <button data-delete="${item.id}">Delete</button>
      </div>
    </article>
  `).join("");
}

$("beneficiarySearch")?.addEventListener("input", renderApplicants);
$("beneficiaryCountryFilter")?.addEventListener("change", renderApplicants);
$("beneficiaryStatusFilter")?.addEventListener("change", renderApplicants);

$("beneficiaryList")?.addEventListener("click", async event => {
  const editId = event.target.dataset.edit;
  const deleteId = event.target.dataset.delete;

  if (editId) editApplicant(editId);

  if (deleteId && confirm("Delete this applicant record?")) {
    try {
      const applicant = getApplicant(deleteId);

      if (applicant?.programmeId) {
        await removePublicVerification(applicant.programmeId);
      }

      await deleteDoc(doc(db, COLLECTIONS.applicants, deleteId));
      notify("Applicant and associated public verification record deleted.");

    } catch (error) {
      console.error(error);
      notify("Unable to delete applicant or public verification record.");
    }
  }
});

function editApplicant(id) {
  const item = getApplicant(id);
  if (!item) return;

  const fields = [
    "fullName", "dateOfBirth", "sex", "nationality",
    "country", "stateProvince", "maritalStatus", "children",
    "occupation", "email", "phone", "residentialAddress",
    "businessName", "businessCategory", "businessPlan",
    "programmeId", "issueDate", "membershipStatus",
    "grantStatus", "grantAmountGBP", "grantCurrency",
    "localCurrency", "localGrantAmount", "grantPaymentDate",
    "grantPaymentReference", "applicantDescription",
    "encouragementMessage"
  ];

  fields.forEach(field => {
    if (item[field] !== undefined) {
      setValue(field, item[field]);
    }
  });

  setValue("editingBeneficiaryId", id);

  if ($("publicationConsent")) {
    $("publicationConsent").checked = !!item.publicationConsent;
  }

  if ($("receiptPublicationConsent")) {
    $("receiptPublicationConsent").checked =
      !!item.receiptPublicationConsent;
  }

  if (item.photo && $("photoPreview")) {
    $("photoPreview").src = item.photo;
    $("photoPreview").hidden = false;
  }

  document.querySelector('[data-page="register"]')?.click();
}

// ------------------------------------------------------------
// 12. APPLICANT SELECTORS
// ------------------------------------------------------------

function populateApplicantSelectors() {
  const selectors = [
    "idBeneficiarySelect",
    "paymentBeneficiary",
    "storyBeneficiary",
    "verificationBeneficiary"
  ];

  selectors.forEach(id => {
    const select = $(id);
    if (!select) return;

    const previous = select.value;

    select.innerHTML =
      '<option value="">Select Applicant</option>';

    applicants.forEach(item => {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent =
        `${item.fullName || "Unnamed"} — ${item.programmeId || ""}`;

      select.appendChild(option);
    });

    if (applicants.some(item => item.id === previous)) {
      select.value = previous;
    }
  });
}

// ------------------------------------------------------------
// 13. DASHBOARD
// ------------------------------------------------------------

function renderDashboard() {
  setText("totalBeneficiaries", applicants.length);

  setText(
    "publishedBeneficiaries",
    applicants.filter(item => item.homepagePublished).length
  );

  setText(
    "totalProgrammeIds",
    applicants.filter(item => item.programmeId).length
  );

  setText(
    "verifiedPayments",
    payments.filter(item => item.status === "Confirmed").length
  );

  setText(
    "publishedStories",
    stories.filter(item => item.published === true).length
  );

  setText(
    "pendingPublication",
    applicants.filter(item => !item.homepagePublished).length
  );

  const recentApplicants = $("recentBeneficiaries");

  if (recentApplicants) {
    recentApplicants.innerHTML = applicants
      .slice(0, 5)
      .map(item => `
        <div class="data-item">
          <strong>${escapeHTML(item.fullName)}</strong>
          <span>${escapeHTML(item.programmeId || "")}</span>
        </div>
      `).join("") || "No applicants yet.";
  }

  const recentPayments = $("recentPayments");

  if (recentPayments) {
    recentPayments.innerHTML = payments
      .slice(0, 5)
      .map(item => `
        <div class="data-item">
          <strong>${escapeHTML(item.beneficiaryName || "")}</strong>
          <span>${escapeHTML(formatMoney(item.amountGBP || 0))}</span>
          <span>${escapeHTML(item.status || "")}</span>
        </div>
      `).join("") || "No payment records yet.";
  }
}

// ------------------------------------------------------------
// 14. GRANT PAYMENT MANAGEMENT
// ------------------------------------------------------------

$("paymentBeneficiary")?.addEventListener(
  "change",
  updatePaymentConversion
);

$("amountGBP")?.addEventListener(
  "input",
  updatePaymentConversion
);

$("paymentForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  showMessage("paymentFormMessage", "Saving payment...");

  try {
    const applicant = getApplicant(value("paymentBeneficiary"));

    if (!applicant) {
      throw new Error("Select an applicant first.");
    }

    const amount = Number(value("amountGBP"));

    if (amount <= 0) {
      throw new Error("Enter a valid payment amount.");
    }

    let receipt = null;

    const file = $("paymentEvidence")?.files[0];

    if (file) {
      receipt = await uploadToCloudinary(file);
    }

    const currency = getCurrencyForCountry(applicant.country);
    const rate = await getExchangeRate(currency);

    await addDoc(collection(db, COLLECTIONS.payments), {
      beneficiaryId: applicant.id,
      beneficiaryName: applicant.fullName,
      programmeId: applicant.programmeId,
      amountGBP: amount,
      paymentDate: value("paymentDate"),
      paymentMethod: value("paymentMethod"),
      paymentReference: value("paymentReference"),
      status: value("paymentStatus") || "Pending",
      localCurrency: currency,
      convertedAmount: amount * rate,
      exchangeRate: rate,
      conversionDate: today(),
      receiptUrl: receipt?.url || "",
      receiptPublicId: receipt?.publicId || "",
      publicPaymentEvidence: checked("publicPaymentEvidence"),
      paymentPublicationConsent: checked("paymentPublicationConsent"),
      createdAt: serverTimestamp()
    });

    showMessage("paymentFormMessage", "Payment record saved.", "success");
    $("paymentForm").reset();

  } catch (error) {
    showMessage("paymentFormMessage", error.message, "error");
  }
});

function renderPayments() {
  const container = $("paymentList");
  if (!container) return;

  container.innerHTML = payments.map(item => `
    <article class="data-item">
      <div>
        <strong>${escapeHTML(item.beneficiaryName || "")}</strong>
        <p>${escapeHTML(item.programmeId || "")}</p>
        <p>${escapeHTML(formatMoney(item.amountGBP || 0))}</p>
        <span>${escapeHTML(item.status || "Pending")}</span>
      </div>

      <div class="data-actions">
        <button data-confirm-payment="${item.id}">Confirm</button>
        <button data-delete-payment="${item.id}">Delete</button>
      </div>
    </article>
  `).join("") || "No payments recorded.";
}

$("paymentList")?.addEventListener("click", async event => {
  const confirmId = event.target.dataset.confirmPayment;
  const deleteId = event.target.dataset.deletePayment;

  try {
    if (confirmId) {
      await updateDoc(
        doc(db, COLLECTIONS.payments, confirmId),
        {
          status: "Confirmed",
          confirmedAt: serverTimestamp()
        }
      );

      notify("Payment confirmed.");
    }

    if (deleteId && confirm("Delete this payment record?")) {
      await deleteDoc(doc(db, COLLECTIONS.payments, deleteId));
      notify("Payment deleted.");
    }

  } catch (error) {
    notify("Payment action failed.");
  }
});

// ------------------------------------------------------------
// 15. ENCOURAGEMENT STORIES
// ------------------------------------------------------------

$("storyForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  showMessage("storyFormMessage", "Saving story...");

  try {
    const applicant = getApplicant(value("storyBeneficiary"));

    if (!applicant) {
      throw new Error("Select an applicant.");
    }

    let photo = applicant.photo || "";

    const file = $("storyPhoto")?.files[0];

    if (file) {
      const uploaded = await uploadToCloudinary(file);
      photo = uploaded.url;
    }

    const authorised = checked("storyConsent");

    await addDoc(collection(db, COLLECTIONS.stories), {
      beneficiaryId: applicant.id,
      beneficiaryName: applicant.fullName,
      programmeId: applicant.programmeId,
      title: value("storyTitle"),
      message: value("storyMessage"),
      photo,
      consent: authorised,
      published: false,
      createdAt: serverTimestamp()
    });

    showMessage(
      "storyFormMessage",
      "Story saved. It is not publicly published yet.",
      "success"
    );

    $("storyForm").reset();

  } catch (error) {
    showMessage("storyFormMessage", error.message, "error");
  }
});

function renderStories() {
  const container = $("storyList");
  if (!container) return;

  container.innerHTML = stories.map(item => `
    <article class="data-item">
      <div>
        <strong>${escapeHTML(item.title || "")}</strong>
        <p>${escapeHTML(item.beneficiaryName || "")}</p>
        <span>${item.published ? "Published" : "Unpublished"}</span>
      </div>

      <div class="data-actions">
        <button data-publish-story="${item.id}">Publish</button>
        <button data-unpublish-story="${item.id}">Unpublish</button>
        <button data-delete-story="${item.id}">Delete</button>
      </div>
    </article>
  `).join("") || "No stories available.";
}

$("storyList")?.addEventListener("click", async event => {
  const publishId = event.target.dataset.publishStory;
  const unpublishId = event.target.dataset.unpublishStory;
  const deleteId = event.target.dataset.deleteStory;

  try {
    if (publishId || unpublishId) {
      const id = publishId || unpublishId;
      const story = stories.find(item => item.id === id);

      if (publishId && !story?.consent) {
        throw new Error("Publication consent is required.");
      }

      await updateDoc(doc(db, COLLECTIONS.stories, id), {
        published: Boolean(publishId),
        publishedAt: publishId ? serverTimestamp() : null
      });

      notify(publishId ? "Story published." : "Story unpublished.");
    }

    if (deleteId && confirm("Delete this story?")) {
      await deleteDoc(doc(db, COLLECTIONS.stories, deleteId));
      notify("Story deleted.");
    }

  } catch (error) {
    notify(error.message || "Story action failed.");
  }
});

// ------------------------------------------------------------
// 16. ID CARD GENERATION
// ------------------------------------------------------------

$("generateProgrammeId")?.addEventListener("click", async () => {
  const applicant = getApplicant(value("idBeneficiarySelect"));

  if (!applicant) {
    notify("Select an applicant first.");
    return;
  }

  try {
    const programmeId = applicant.programmeId ||
      generateProgrammeNumber(currentSettings.programmePrefix);

    const updatedApplicant = {
      ...applicant,
      programmeId,
      status: "APPROVED",
      grantStatus: "APPROVED",
      approved: true,
      membershipStatus: "Active",
      issueDate: applicant.issueDate || today()
    };

    await updateDoc(
      doc(db, COLLECTIONS.applicants, applicant.id),
      {
        programmeId,
        status: "APPROVED",
        grantStatus: "APPROVED",
        approved: true,
        membershipStatus: "Active",
        issueDate: updatedApplicant.issueDate
      }
    );

    await syncPublicVerification(
      updatedApplicant,
      applicant.programmeId
    );

    currentApplicant = updatedApplicant;

    displayIdCard(currentApplicant);
    notify("Programme ID generated and verification record processed.");

  } catch (error) {
    console.error(error);
    notify(error.message || "Unable to generate programme ID.");
  }
});

function displayIdCard(item) {
  currentApplicant = item;

  setText("idCardName", item.fullName);
  setText("idCardProgrammeId", item.programmeId);
  setText("idCardCountry", item.country);
  setText("idCardNationality", item.nationality);
  setText("idCardSex", item.sex);
  setText("idCardMembership", item.membershipStatus);
  setText("idCardMaritalStatus", item.maritalStatus);
  setText("idCardChildren", item.children);
  setText("idCardIssueDate", item.issueDate);
  setText("idCardVerificationStatus", item.grantStatus || "APPROVED");

  setText("barcodeProgrammeId", item.programmeId);

  if ($("idCardPhoto")) {
    $("idCardPhoto").src = item.photo || "";
  }

  setText(
    "idCardFooterText",
    currentSettings.idCardFooter
  );

  const verificationUrl = buildVerificationUrl(item);

  loadQRCode(verificationUrl);
  loadBarcode(item.programmeId);
}

// Always use the official published verification website.
function buildVerificationUrl(item) {
  const programmeId = item?.programmeId || "";

  return `${OFFICIAL_VERIFICATION_BASE_URL}?id=${encodeURIComponent(programmeId)}`;
}

// ------------------------------------------------------------
// 16A. PUBLIC VERIFICATION RECORD MANAGEMENT
// ------------------------------------------------------------

// This collection contains only information intended for public
// verification. Never copy private applicant details into it.

async function removePublicVerification(programmeId) {
  if (!programmeId) return;

  await deleteDoc(
    doc(db, COLLECTIONS.publicVerifications, programmeId)
  );
}

async function syncPublicVerification(applicant, previousProgrammeId = "") {
  if (!applicant) return;

  const programmeId = applicant.programmeId || "";

  // Remove the old public record if the Programme ID has changed.
  if (
    previousProgrammeId &&
    previousProgrammeId !== programmeId
  ) {
    await removePublicVerification(previousProgrammeId);
  }

  // Public verification requires the applicant's consent.
  if (applicant.publicationConsent !== true) {
    if (programmeId) {
      await removePublicVerification(programmeId);
    }

    return;
  }

  // Only approved applicants can have a publicly verifiable record.
  const isApproved =
    applicant.approved === true &&
    String(applicant.status || "").toUpperCase() === "APPROVED" &&
    String(applicant.grantStatus || "").toUpperCase() === "APPROVED";

  if (!programmeId || !isApproved) {
    if (programmeId) {
      await removePublicVerification(programmeId);
    }

    return;
  }

  const publicRecord = {
    programmeId,
    beneficiaryName: applicant.fullName || "",
    photo: applicant.photo || "",
    country: applicant.country || "",
    stateProvince: applicant.stateProvince || "",
    issueDate: applicant.issueDate || "",
    grantAmountGBP: Number(applicant.grantAmountGBP) || 0,
    localGrantAmount: Number(applicant.localGrantAmount) || 0,
    localCurrency: applicant.localCurrency || "GBP",
    status: "APPROVED",
    grantStatus: "APPROVED",
    approved: true,
    verificationMessage:
      applicant.verificationSettings?.message ||
      currentSettings.defaultVerificationMessage,
    publiclyVerifiable: true,
    updatedAt: serverTimestamp()
  };

  await setDoc(
    doc(db, COLLECTIONS.publicVerifications, programmeId),
    publicRecord
  );
}

// ------------------------------------------------------------
// QR CODE AND BARCODE HELPERS
// ------------------------------------------------------------

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = [...document.scripts].find(script =>
      script.src === src
    );

    if (existing) {
      if (existing.dataset.loaded === "true") return resolve();

      existing.addEventListener("load", resolve, { once: true });
      existing.addEventListener("error", reject, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = src;
    script.onload = () => {
      script.dataset.loaded = "true";
      resolve();
    };
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

async function loadQRCode(url) {
  const area = $("idCardQRCode");
  if (!area) return;

  area.innerHTML = "";

  try {
    await loadScript(
      "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"
    );

    new QRCode(area, {
      text: url,
      width: 130,
      height: 130,
      correctLevel: QRCode.CorrectLevel.H
    });

  } catch (error) {
    area.textContent = "QR unavailable";
  }
}

async function loadBarcode(programmeId) {
  const svg = $("idCardBarcode");
  if (!svg) return;

  try {
    await loadScript(
      "https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"
    );

    JsBarcode(svg, programmeId, {
      format: "CODE128",
      displayValue: false,
      height: 45,
      margin: 4
    });

  } catch (error) {
    svg.innerHTML = "";
  }
}

$("idBeneficiarySelect")?.addEventListener("change", () => {
  const item = getApplicant(value("idBeneficiarySelect"));
  if (item) displayIdCard(item);
});

$("idSearch")?.addEventListener("input", renderIdManagement);

function renderIdManagement() {
  const container = $("idManagementList");
  if (!container) return;

  const search = value("idSearch").toLowerCase();

  const filtered = applicants.filter(item =>
    (item.fullName || "").toLowerCase().includes(search) ||
    (item.programmeId || "").toLowerCase().includes(search)
  );

  container.innerHTML = filtered.map(item => `
    <article class="data-item">
      <div>
        <strong>${escapeHTML(item.fullName)}</strong>
        <p>${escapeHTML(item.programmeId || "ID not generated")}</p>
      </div>
      <button data-view-id="${item.id}">View ID</button>
    </article>
  `).join("") || "No programme IDs found.";
}

$("idManagementList")?.addEventListener("click", event => {
  const id = event.target.dataset.viewId;
  const item = getApplicant(id);

  if (item) {
    displayIdCard(item);
    setValue("idBeneficiarySelect", id);
  }
});

// Print ID card
$("printIdCard")?.addEventListener("click", () => {
  if (!currentApplicant) {
    notify("Select an applicant first.");
    return;
  }

  const front = $("idCardFront")?.outerHTML || "";
  const back = $("idCardBack")?.outerHTML || "";

  const printWindow = window.open("", "_blank");

  if (!printWindow) {
    notify("Allow pop-ups to print the ID card.");
    return;
  }

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>IAWBEG Programme ID</title>
      <style>
        body { font-family: Arial; padding: 20px; }
        .id-card { width: 350px; min-height: 210px;
          border: 1px solid #333; padding: 15px;
          margin: 15px auto; box-sizing: border-box; }
        .id-card img { max-width: 100%; }
        .id-card-body { display: flex; gap: 12px; }
        .id-card-photo-area img { width: 90px; height: 110px;
          object-fit: cover; }
        .id-card-qr-area { text-align: center; }
        @media print { body { padding: 0; } }
      </style>
    </head>
    <body>
      ${front}
      ${back}
      <script>
        window.onload = () => window.print();
      <\/script>
    </body>
    </html>
  `);

  printWindow.document.close();
});

// Download ID card as image
$("downloadIdCard")?.addEventListener("click", async () => {
  if (!currentApplicant) {
    notify("Select an applicant first.");
    return;
  }

  try {
    await loadScript(
      "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"
    );

    const canvas = await html2canvas($("idCardFront"), {
      useCORS: true,
      scale: 2
    });

    const link = document.createElement("a");
    link.download = `${currentApplicant.programmeId}-ID.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();

  } catch (error) {
    notify("Unable to download ID card.");
  }
});

$("reissueIdCard")?.addEventListener("click", async () => {
  if (!currentApplicant) {
    notify("Select an applicant first.");
    return;
  }

  if (!confirm("Reissue this applicant's programme ID?")) return;

  const oldProgrammeId = currentApplicant.programmeId;

  const newId = generateProgrammeNumber(
    currentSettings.programmePrefix
  );

  try {
    const updatedApplicant = {
      ...currentApplicant,
      programmeId: newId,
      issueDate: today()
    };

    await updateDoc(
      doc(db, COLLECTIONS.applicants, currentApplicant.id),
      {
        programmeId: newId,
        issueDate: updatedApplicant.issueDate
      }
    );

    await syncPublicVerification(
      updatedApplicant,
      oldProgrammeId
    );

    currentApplicant = updatedApplicant;
    displayIdCard(updatedApplicant);

    notify("New programme ID issued and verification record updated.");

  } catch (error) {
    console.error(error);
    notify(error.message || "Unable to reissue ID.");
  }
});

// ------------------------------------------------------------
// 17. HOMEPAGE PUBLICATION
// ------------------------------------------------------------

$("findHomepageBeneficiary")?.addEventListener("click", () => {
  const programmeId = value("homepageBeneficiary").toLowerCase();

  const applicant = applicants.find(item =>
    (item.programmeId || "").toLowerCase() === programmeId
  );

  if (!applicant) {
    notify("No applicant found with that programme ID.");
    return;
  }

  setValue("homepageBeneficiaryRecordId", applicant.id);
  setValue("homepageDisplayName", applicant.fullName);
  setValue("homepageCountry", applicant.country);
  setValue("homepageState", applicant.stateProvince);
  setValue("homepageGrantGBP", formatMoney(applicant.grantAmountGBP || 0));

  setValue(
    "homepageLocalGrant",
    formatMoney(
      applicant.localGrantAmount || 0,
      applicant.localCurrency || "GBP"
    )
  );

  setText("homepageApplicantName", applicant.fullName);
  setText("homepageApplicantCountry", applicant.country);
  setText("homepageApplicantState", applicant.stateProvince);
  setText("homepageApplicantProgrammeId", applicant.programmeId);
  setText("homepageApplicantGrantAmount", formatMoney(applicant.grantAmountGBP || 0));
  setText("homepageApplicantStatus", applicant.grantStatus || "APPROVED");

  if ($("homepageApplicantPhoto")) {
    $("homepageApplicantPhoto").src = applicant.photo || "";
  }

  $("homepageApplicantPreview")?.removeAttribute("hidden");
});

$("homepageForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  showMessage("homepageFormMessage", "Publishing announcement...");

  try {
    const applicantId = value("homepageBeneficiaryRecordId");
    const applicant = getApplicant(applicantId);

    if (!applicant) {
      throw new Error("Find an applicant first.");
    }

    if (!checked("homepageConsent") || !applicant.publicationConsent) {
      throw new Error("Applicant publication consent is required.");
    }

    let photo = applicant.photo || "";
    const file = $("homepagePhoto")?.files[0];

    if (file) {
      const uploaded = await uploadToCloudinary(file);
      photo = uploaded.url;
    }

    const existing = stories.find(item =>
      item.type === "homepage" &&
      item.beneficiaryId === applicant.id
    );

    const publication = {
      type: "homepage",
      beneficiaryId: applicant.id,
      beneficiaryName: value("homepageDisplayName"),
      programmeId: applicant.programmeId,
      title: value("homepageAnnouncementTitle"),
      description: value("homepageDescription"),
      photo,
      country: applicant.country,
      stateProvince: applicant.stateProvince,
      grantAmountGBP: applicant.grantAmountGBP || 0,
      localGrantAmount: applicant.localGrantAmount || 0,
      localCurrency: applicant.localCurrency || "GBP",
      consent: true,
      published: true,
      updatedAt: serverTimestamp()
    };

    if (existing) {
      await updateDoc(
        doc(db, COLLECTIONS.stories, existing.id),
        publication
      );
    } else {
      publication.createdAt = serverTimestamp();

      await addDoc(
        collection(db, COLLECTIONS.stories),
        publication
      );
    }

    await updateDoc(
      doc(db, COLLECTIONS.applicants, applicant.id),
      { homepagePublished: true }
    );

    showMessage(
      "homepageFormMessage",
      "Announcement published successfully.",
      "success"
    );

  } catch (error) {
    showMessage("homepageFormMessage", error.message, "error");
  }
});

$("unpublishBeneficiary")?.addEventListener("click", async () => {
  const applicantId = value("homepageBeneficiaryRecordId");
  const applicant = getApplicant(applicantId);

  if (!applicant) {
    notify("Find an applicant first.");
    return;
  }

  try {
    const publication = stories.find(item =>
      item.type === "homepage" &&
      item.beneficiaryId === applicant.id
    );

    if (publication) {
      await updateDoc(
        doc(db, COLLECTIONS.stories, publication.id),
        { published: false }
      );
    }

    await updateDoc(
      doc(db, COLLECTIONS.applicants, applicant.id),
      { homepagePublished: false }
    );

    showMessage(
      "homepageFormMessage",
      "Homepage announcement unpublished.",
      "success"
    );

  } catch (error) {
    showMessage("homepageFormMessage", error.message, "error");
  }
});

function renderHomepagePublications() {
  const container = $("homepagePublicationList");
  if (!container) return;

  const publications = stories.filter(item =>
    item.type === "homepage"
  );

  container.innerHTML = publications.map(item => `
    <article class="data-item">
      <div>
        <strong>${escapeHTML(item.beneficiaryName || "")}</strong>
        <p>${escapeHTML(item.programmeId || "")}</p>
        <span>${item.published ? "Published" : "Unpublished"}</span>
      </div>
    </article>
  `).join("") || "No homepage announcements yet.";
}

// ------------------------------------------------------------
// 18. VERIFICATION MANAGEMENT
// ------------------------------------------------------------

$("verificationBeneficiary")?.addEventListener("change", () => {
  const applicant = getApplicant(value("verificationBeneficiary"));

  if (!applicant) return;

  setValue(
    "verificationMembershipStatus",
    applicant.membershipStatus || ""
  );

  setValue(
    "verificationGrantStatus",
    applicant.grantStatus || ""
  );

  setValue(
    "verificationUrl",
    buildVerificationUrl(applicant)
  );

  const settings = applicant.verificationSettings || {};

  setValue(
    "verificationMessage",
    settings.message || currentSettings.defaultVerificationMessage
  );

  setValue(
    "verificationPaymentDisplay",
    settings.paymentDisplay || "amount-only"
  );

  setValue(
    "verificationStoryDisplay",
    settings.storyDisplay || "yes"
  );
});

$("saveVerification")?.addEventListener("click", async () => {
  const applicant = getApplicant(value("verificationBeneficiary"));

  if (!applicant) {
    notify("Select an applicant first.");
    return;
  }

  try {
    const verificationSettings = {
      message: value("verificationMessage"),
      paymentDisplay: value("verificationPaymentDisplay"),
      storyDisplay: value("verificationStoryDisplay"),
      updatedAt: new Date().toISOString()
    };

    await updateDoc(
      doc(db, COLLECTIONS.applicants, applicant.id),
      { verificationSettings }
    );

    // Update the public verification message as well.
    await syncPublicVerification({
      ...applicant,
      verificationSettings
    });

    showMessage(
      "verificationFormMessage",
      "Verification settings and public verification record saved.",
      "success"
    );

  } catch (error) {
    console.error(error);
    showMessage("verificationFormMessage", error.message, "error");
  }
});

$("publishVerification")?.addEventListener("click", async () => {
  const applicant = getApplicant(value("verificationBeneficiary"));

  if (!applicant) {
    notify("Select an applicant first.");
    return;
  }

  try {
    setValue("verificationUrl", buildVerificationUrl(applicant));

    await syncPublicVerification(applicant);

    notify(
      applicant.publicationConsent === true
        ? "Official verification link generated and public record processed."
        : "Link generated, but public record was not created because publication consent is not granted."
    );

  } catch (error) {
    console.error(error);
    notify(error.message || "Unable to publish verification record.");
  }
});

$("copyVerificationUrl")?.addEventListener("click", async () => {
  const url = value("verificationUrl");

  if (!url) {
    notify("Generate a verification link first.");
    return;
  }

  try {
    await navigator.clipboard.writeText(url);
    notify("Verification link copied.");
  } catch (error) {
    notify("Unable to copy the link.");
  }
});

// ------------------------------------------------------------
// 19. ORGANISATION SETTINGS
// ------------------------------------------------------------

async function loadSettings() {
  try {
    const reference = doc(db, COLLECTIONS.settings, "organisation");
    const snapshot = await getDoc(reference);

    if (snapshot.exists()) {
      currentSettings = {
        ...DEFAULT_SETTINGS,
        ...snapshot.data()
      };
    } else {
      currentSettings = { ...DEFAULT_SETTINGS };
    }

    // Always override any old/incorrect saved verification URL.
    currentSettings.verificationBaseUrl =
      OFFICIAL_VERIFICATION_BASE_URL;

    currentSettings.programmeWebsite =
      "https://asian-grant.vercel.app";

    fillSettingsForms();

  } catch (error) {
    console.error("Settings error:", error);

    currentSettings = { ...DEFAULT_SETTINGS };
    fillSettingsForms();
  }
}

function fillSettingsForms() {
  setValue("organisationName", currentSettings.organisationName);
  setValue("programmePrefix", currentSettings.programmePrefix);
  setValue("programmeWebsite", currentSettings.programmeWebsite);
  setValue(
    "verificationBaseUrl",
    OFFICIAL_VERIFICATION_BASE_URL
  );
  setValue("idCardValidity", currentSettings.idCardValidity);
  setValue("idCardFooter", currentSettings.idCardFooter);
  setValue(
    "defaultVerificationMessage",
    currentSettings.defaultVerificationMessage
  );
}

$("programmeSettingsForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  try {
    const data = {
      organisationName: value("organisationName"),
      programmePrefix: value("programmePrefix"),
      programmeWebsite: "https://asian-grant.vercel.app",
      verificationBaseUrl: OFFICIAL_VERIFICATION_BASE_URL,
      updatedAt: serverTimestamp()
    };

    await setDoc(
      doc(db, COLLECTIONS.settings, "organisation"),
      data,
      { merge: true }
    );

    currentSettings = { ...currentSettings, ...data };

    setValue(
      "verificationBaseUrl",
      OFFICIAL_VERIFICATION_BASE_URL
    );

    notify("Organisation settings saved.");

  } catch (error) {
    notify("Unable to save organisation settings.");
  }
});

$("idSettingsForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  try {
    const data = {
      idCardValidity: value("idCardValidity"),
      idCardFooter: value("idCardFooter"),
      updatedAt: serverTimestamp()
    };

    await setDoc(
      doc(db, COLLECTIONS.settings, "organisation"),
      data,
      { merge: true }
    );

    currentSettings = { ...currentSettings, ...data };

    notify("ID card settings saved.");

  } catch (error) {
    notify("Unable to save ID settings.");
  }
});

$("defaultVerificationForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  try {
    const data = {
      defaultVerificationMessage: value("defaultVerificationMessage"),
      updatedAt: serverTimestamp()
    };

    await setDoc(
      doc(db, COLLECTIONS.settings, "organisation"),
      data,
      { merge: true }
    );

    currentSettings = { ...currentSettings, ...data };

    notify("Default verification message saved.");

  } catch (error) {
    notify("Unable to save verification message.");
  }
});

// ------------------------------------------------------------
// 20. ADMINISTRATOR PASSWORD CHANGE
// ------------------------------------------------------------

$("changePasswordForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  const user = auth.currentUser;

  if (!user) {
    notify("Please sign in again.");
    return;
  }

  const currentPassword = value("currentPassword");
  const newPassword = value("newPassword");
  const confirmPassword = value("confirmNewPassword");

  if (newPassword.length < 8) {
    notify("New password must be at least 8 characters.");
    return;
  }

  if (newPassword !== confirmPassword) {
    notify("The new passwords do not match.");
    return;
  }

  try {
    const credential = EmailAuthProvider.credential(
      user.email,
      currentPassword
    );

    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);

    $("changePasswordForm").reset();

    notify("Administrator password updated.");

  } catch (error) {
    notify(error.message || "Password update failed.");
  }
});

// ------------------------------------------------------------
// 21. INITIALISATION
// ------------------------------------------------------------

setDefaultDates();

console.info("IAWBEG administration application loaded.");
