
// ============================================================
// IAWBEG ADMINISTRATION SOFTWARE
// Firebase + Authentication + Firestore + Cloudinary
// ============================================================

// ---------------- FIREBASE IMPORTS ---------------------------

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  getFirestore,
  collection,
  doc,
  addDoc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";


// ---------------- FIREBASE CONFIGURATION ---------------------

const firebaseConfig = {
  apiKey: "AIzaSyAE45Ppxu6g2wdv5loPKeReTyn5amOyAY8",
  authDomain: "iawbeg.firebaseapp.com",
  projectId: "iawbeg",
  storageBucket: "iawbeg.firebasestorage.app",
  messagingSenderId: "20944573985",
  appId: "1:20944573985:web:bae17ff67abe6281d17560"
};

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);

const authReady = setPersistence(auth, browserLocalPersistence);


// ---------------- CLOUDINARY CONFIGURATION ------------------

const CLOUDINARY_CONFIG = {
  cloudName: "kjdnenpl",
  uploadPreset: "iawbeg_unsigned"
};


// ---------------- APPLICATION STATE --------------------------

let beneficiaries = [];
let payments = [];
let stories = [];
let homepagePosts = [];

let selectedBeneficiary = null;
let selectedHomepageBeneficiary = null;
let exchangeRates = null;
let exchangeRateDate = null;

let unsubscribeBeneficiaries = null;
let unsubscribePayments = null;
let unsubscribeStories = null;
let unsubscribeHomepage = null;

const $ = id => document.getElementById(id);

const currencyMap = {
  "Indonesia": "IDR",
  "Malaysia": "MYR",
  "Philippines": "PHP",
  "Nigeria": "NGN",
  "United Kingdom": "GBP"
};


// ---------------- GENERAL HELPERS ----------------------------

function notify(message, type = "success") {
  const element = $("softwareNotification");

  if (element) {
    element.textContent = message;
    element.className = "software-notification show";

    element.style.background =
      type === "error" ? "#b52d2d" : "#173d2d";

    setTimeout(() => {
      element.classList.remove("show");
    }, 4500);
  } else {
    alert(message);
  }
}

function setMessage(id, message, type = "") {
  const element = $(id);
  if (!element) return;

  element.textContent = message;
  element.className = "form-message";

  if (type) element.classList.add(type);
}

function value(id) {
  return $(id)?.value?.trim() || "";
}

function checked(id) {
  return Boolean($(id)?.checked);
}

function setValue(id, val) {
  if ($(id)) {
    $(id).value = val ?? "";
  }
}

function escapeHTML(input = "") {
  return String(input).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function formatMoney(amount, currency = "GBP") {
  const number = Number(amount || 0);

  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "IDR" ? 0 : 2
    }).format(number);
  } catch {
    return `${currency} ${number.toLocaleString()}`;
  }
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function makeToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));

  return Array.from(bytes)
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

function makeProgrammeId() {
  const prefix = value("programmePrefix") || "IAWBEG";
  const random = Math.floor(100000 + Math.random() * 900000);

  return `${prefix}-${new Date().getFullYear()}-${random}`;
}

function getBeneficiary(id) {
  return beneficiaries.find(item => item.id === id);
}

function getByProgrammeId(programmeId) {
  if (!programmeId) return undefined;

  return beneficiaries.find(
    item => item.programmeId?.toLowerCase() === programmeId.toLowerCase()
  );
}

function getCurrency(country) {
  return currencyMap[country] || "USD";
}

function requireLogin() {
  if (!auth.currentUser) {
    throw new Error("Please sign in again.");
  }
}


// ---------------- CLOUDINARY UPLOAD -------------------------
// Unsigned uploads: no signing endpoint or API secret required.
// The upload preset must be configured as UNSIGNED in Cloudinary.

async function uploadCloudinaryImage(file, folder) {
  requireLogin();

  if (!file) return null;

  if (!file.type.startsWith("image/")) {
    throw new Error("Please select an image file.");
  }

  if (file.size > 8 * 1024 * 1024) {
    throw new Error("Image must not exceed 8MB.");
  }

  const allowedFolders = [
    "iawbeg/beneficiaries",
    "iawbeg/stories",
    "iawbeg/homepage"
  ];

  if (!allowedFolders.includes(folder)) {
    throw new Error("Invalid upload folder.");
  }

  const formData = new FormData();

  formData.append("file", file);
  formData.append("upload_preset", CLOUDINARY_CONFIG.uploadPreset);
  formData.append("folder", folder);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CONFIG.cloudName}/image/upload`,
    {
      method: "POST",
      body: formData
    }
  );

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error("Cloudinary returned an unreadable response.");
  }

  if (!response.ok) {
    throw new Error(
      result.error?.message || "Cloudinary image upload failed."
    );
  }

  if (!result.secure_url) {
    throw new Error("Cloudinary did not return an image URL.");
  }

  return {
    imageUrl: result.secure_url,
    publicId: result.public_id
  };
}


// ---------------- EXCHANGE RATE SERVICE ---------------------

async function loadExchangeRates() {
  const response = await fetch(
    "https://open.er-api.com/v6/latest/GBP"
  );

  if (!response.ok) {
    throw new Error("Exchange-rate service is unavailable.");
  }

  const data = await response.json();

  if (data.result !== "success" || !data.rates) {
    throw new Error("Could not retrieve exchange rates.");
  }

  exchangeRates = data.rates;
  exchangeRateDate = data.time_last_update_utc || new Date().toISOString();

  return exchangeRates;
}

async function convertGBP(amount, currency) {
  if (!exchangeRates) {
    await loadExchangeRates();
  }

  const rate = exchangeRates[currency];

  if (!rate) {
    throw new Error(`Exchange rate for ${currency} is unavailable.`);
  }

  return {
    originalAmount: Number(amount),
    originalCurrency: "GBP",
    localCurrency: currency,
    exchangeRate: Number(rate),
    localAmount: Number(amount) * Number(rate),
    conversionDate: new Date().toISOString(),
    rateSourceDate: exchangeRateDate
  };
}

async function updateApplicantConversion() {
  const country = value("country");
  const amount = Number(value("grantAmountGBP"));

  if (!country || !amount || amount <= 0) return;

  try {
    const currency = getCurrency(country);
    const conversion = await convertGBP(amount, currency);

    setValue("grantCurrency", "GBP");
    setValue("localCurrency", currency);

    setValue(
      "localGrantAmount",
      formatMoney(conversion.localAmount, currency)
    );

    setValue("grantExchangeRate", conversion.exchangeRate);
    setValue("grantConversionDate", conversion.conversionDate);
  } catch (error) {
    notify(error.message, "error");
  }
}

async function updatePaymentConversion() {
  const beneficiary = getBeneficiary(value("paymentBeneficiary"));
  const amount = Number(value("amountGBP"));

  if (!beneficiary || !amount || amount <= 0) return;

  try {
    const currency = getCurrency(beneficiary.country);
    const conversion = await convertGBP(amount, currency);

    setValue("targetCurrency", currency);

    setValue(
      "convertedAmount",
      formatMoney(conversion.localAmount, currency)
    );

    setValue("exchangeRateValue", conversion.exchangeRate);
    setValue("conversionDate", conversion.conversionDate);
  } catch (error) {
    notify(error.message, "error");
  }
}


// ---------------- AUTHENTICATION -----------------------------

$("loginForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  const button = $("loginButton");

  try {
    if (button) {
      button.disabled = true;
      button.textContent = "Signing in...";
    }

    await authReady;

    await signInWithEmailAndPassword(
      auth,
      value("loginEmail"),
      value("loginPassword")
    );

  } catch (error) {
    setMessage("loginError", error.message, "error");
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Sign In";
    }
  }
});

$("logoutButton")?.addEventListener("click", async () => {
  try {
    await signOut(auth);
    notify("You have signed out.");
  } catch (error) {
    notify(error.message, "error");
  }
});

onAuthStateChanged(auth, user => {
  if (user) {
    $("loginScreen")?.setAttribute("hidden", "");
    $("softwareApp")?.removeAttribute("hidden");

    startRealtimeListeners();
    loadSettings();
  } else {
    stopRealtimeListeners();

    $("softwareApp")?.setAttribute("hidden", "");
    $("loginScreen")?.removeAttribute("hidden");
  }
});


// ---------------- REAL-TIME FIRESTORE LISTENERS --------------

function stopRealtimeListeners() {
  [
    unsubscribeBeneficiaries,
    unsubscribePayments,
    unsubscribeStories,
    unsubscribeHomepage
  ].forEach(unsubscribe => {
    if (typeof unsubscribe === "function") unsubscribe();
  });

  unsubscribeBeneficiaries = null;
  unsubscribePayments = null;
  unsubscribeStories = null;
  unsubscribeHomepage = null;
}

function startRealtimeListeners() {
  stopRealtimeListeners();

  unsubscribeBeneficiaries = onSnapshot(
    collection(db, "beneficiaries"),
    snapshot => {
      beneficiaries = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      renderBeneficiaries();
      renderDashboard();
      populateApplicantSelects();
      renderIdManagement();
    },
    error => notify(error.message, "error")
  );

  unsubscribePayments = onSnapshot(
    collection(db, "payments"),
    snapshot => {
      payments = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      renderPayments();
      renderDashboard();
    },
    error => notify(error.message, "error")
  );

  unsubscribeStories = onSnapshot(
    collection(db, "stories"),
    snapshot => {
      stories = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      renderStories();
      renderDashboard();
    },
    error => notify(error.message, "error")
  );

  unsubscribeHomepage = onSnapshot(
    collection(db, "publicStories"),
    snapshot => {
      homepagePosts = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      renderHomepagePublications();
      renderDashboard();
    },
    error => notify(error.message, "error")
  );
}


// ---------------- DASHBOARD ----------------------------------

function renderDashboard() {
  const approved = beneficiaries.filter(
    item => item.grantStatus === "APPROVED"
  );

  const published = homepagePosts.filter(
    item => item.published === true
  );

  const confirmed = payments.filter(
    item => item.paymentStatus === "Confirmed"
  );

  const publishedStories = stories.filter(
    item => item.published === true
  );

  const pending = approved.filter(
    item => !published.some(post => post.beneficiaryId === item.id)
  ).length;

  const totalIds = beneficiaries.filter(item => item.programmeId).length;

  if ($("totalBeneficiaries")) {
    $("totalBeneficiaries").textContent = beneficiaries.length;
  }

  if ($("publishedBeneficiaries")) {
    $("publishedBeneficiaries").textContent = published.length;
  }

  if ($("totalProgrammeIds")) {
    $("totalProgrammeIds").textContent = totalIds;
  }

  if ($("verifiedPayments")) {
    $("verifiedPayments").textContent = confirmed.length;
  }

  if ($("publishedStories")) {
    $("publishedStories").textContent = publishedStories.length;
  }

  if ($("pendingPublication")) {
    $("pendingPublication").textContent = pending;
  }

  const recentApplicants = [...beneficiaries]
    .sort((a, b) =>
      (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)
    )
    .slice(0, 5);

  if ($("recentBeneficiaries")) {
    $("recentBeneficiaries").innerHTML = recentApplicants.map(item => `
      <div class="data-item">
        <h4>${escapeHTML(item.fullName)}</h4>
        <p>${escapeHTML(item.programmeId || "ID not generated")} · ${escapeHTML(item.country || "")}</p>
      </div>
    `).join("");
  }

  const recentPayments = [...payments]
    .sort((a, b) =>
      (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)
    )
    .slice(0, 5);

  if ($("recentPayments")) {
    $("recentPayments").innerHTML = recentPayments.map(item => `
      <div class="data-item">
        <h4>${escapeHTML(item.beneficiaryName || "Applicant")}</h4>
        <p>${formatMoney(item.amountGBP, "GBP")} · ${escapeHTML(item.paymentStatus || "")}</p>
      </div>
    `).join("");
  }
}


// ---------------- APPLICANT REGISTRATION ---------------------

$("beneficiaryPhoto")?.addEventListener("change", event => {
  const file = event.target.files[0];

  if (!file) return;

  const preview = $("photoPreview");

  if (preview) {
    preview.src = URL.createObjectURL(file);
    preview.hidden = false;
  }
});

$("country")?.addEventListener("change", updateApplicantConversion);
$("grantAmountGBP")?.addEventListener("change", updateApplicantConversion);

$("beneficiaryForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  const button = $("saveBeneficiaryButton");

  try {
    requireLogin();

    if (button) {
      button.disabled = true;
      button.textContent = "Saving applicant...";
    }

    const editingId = value("editingBeneficiaryId");
    const existing = editingId ? getBeneficiary(editingId) : null;

    const country = value("country");
    const grantAmount = Number(value("grantAmountGBP") || 0);

    let conversion = null;

    if (grantAmount > 0) {
      conversion = await convertGBP(grantAmount, getCurrency(country));
    }

    let photo = existing?.photo || null;

    const photoFile = $("beneficiaryPhoto")?.files?.[0];

    if (photoFile) {
      const uploaded = await uploadCloudinaryImage(
        photoFile,
        "iawbeg/beneficiaries"
      );

      photo = uploaded.imageUrl;
    }

    const record = {
      fullName: value("fullName"),
      dateOfBirth: value("dateOfBirth"),
      sex: value("sex"),
      nationality: value("nationality"),
      country,
      stateProvince: value("stateProvince"),
      maritalStatus: value("maritalStatus"),
      children: Number(value("children") || 0),
      occupation: value("occupation"),
      email: value("email"),
      phone: value("phone"),
      residentialAddress: value("residentialAddress"),

      businessName: value("businessName"),
      businessCategory: value("businessCategory"),
      businessPlan: value("businessPlan"),

      programmeId: value("programmeId") || existing?.programmeId || "",
      issueDate: value("issueDate"),
      membershipStatus: value("membershipStatus") || "Active",
      grantStatus: existing?.grantStatus || "APPROVED",

      grantAmountGBP: grantAmount,
      grantCurrency: "GBP",
      localCurrency: conversion?.localCurrency || "",
      localGrantAmount: conversion?.localAmount || 0,
      grantExchangeRate: conversion?.exchangeRate || 0,
      grantConversionDate: conversion?.conversionDate || "",
      exchangeRateSourceDate: conversion?.rateSourceDate || "",

      grantPaymentDate: value("grantPaymentDate"),
      grantPaymentReference: value("grantPaymentReference"),

      applicantDescription: value("applicantDescription"),
      encouragementMessage: value("encouragementMessage"),

      publicationConsent: checked("publicationConsent"),
      receiptPublicationConsent: checked("receiptPublicationConsent"),

      photo,
      updatedAt: serverTimestamp()
    };

    if (!record.fullName || !record.country || !record.stateProvince) {
      throw new Error("Please complete the required applicant details.");
    }

    if (editingId) {
      await updateDoc(
        doc(db, "beneficiaries", editingId),
        record
      );

      notify("Applicant record updated.");
    } else {
      record.createdAt = serverTimestamp();
      record.createdBy = auth.currentUser.uid;

      const newRecord = await addDoc(
        collection(db, "beneficiaries"),
        record
      );

      notify("Applicant successfully registered.");

      setValue("editingBeneficiaryId", newRecord.id);
    }

    resetBeneficiaryForm(false);

  } catch (error) {
    setMessage("beneficiaryFormMessage", error.message, "error");
    notify(error.message, "error");
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Save Applicant Record";
    }
  }
});

function resetBeneficiaryForm(clearId = true) {
  $("beneficiaryForm")?.reset();

  if (clearId) setValue("editingBeneficiaryId", "");

  if ($("photoPreview")) {
    $("photoPreview").src = "";
    $("photoPreview").hidden = true;
  }

  setValue("grantCurrency", "GBP");
  setValue("grantStatus", "APPROVED");
}

$("resetBeneficiaryForm")?.addEventListener("click", () => {
  resetBeneficiaryForm();
});


// ---------------- APPLICANT RECORDS --------------------------

function renderBeneficiaries() {
  const search = value("beneficiarySearch").toLowerCase();
  const country = value("beneficiaryCountryFilter");
  const status = value("beneficiaryStatusFilter");

  const filtered = beneficiaries.filter(item => {
    const matchesSearch =
      !search ||
      item.fullName?.toLowerCase().includes(search) ||
      item.programmeId?.toLowerCase().includes(search);

    const matchesCountry = !country || item.country === country;
    const matchesStatus = !status || item.grantStatus === status;

    return matchesSearch && matchesCountry && matchesStatus;
  });

  if (!$("beneficiaryList")) return;

  $("beneficiaryList").innerHTML = filtered.map(item => `
    <div class="beneficiary-item">
      <h4>${escapeHTML(item.fullName)}</h4>
      <p>Programme ID: ${escapeHTML(item.programmeId || "Not generated")}</p>
      <p>${escapeHTML(item.country || "")} · ${escapeHTML(item.stateProvince || "")}</p>
      <p>Status: ${escapeHTML(item.grantStatus || "Not generated")}</p>
      <button type="button" data-edit-beneficiary="${item.id}">Edit Record</button>
      <button type="button" data-delete-beneficiary="${item.id}">Delete Record</button>
    </div>
  `).join("");
}

["beneficiarySearch", "beneficiaryCountryFilter", "beneficiaryStatusFilter"]
  .forEach(id => {
    $(id)?.addEventListener("input", renderBeneficiaries);
    $(id)?.addEventListener("change", renderBeneficiaries);
  });

$("beneficiaryList")?.addEventListener("click", async event => {
  const target = event.target.closest("button");
  if (!target) return;

  const editId = target.dataset.editBeneficiary;
  const deleteId = target.dataset.deleteBeneficiary;

  if (editId) {
    const item = getBeneficiary(editId);
    if (!item) return;

    populateBeneficiaryForm(item);
    document.querySelector('[data-page="register"]')?.click();
  }

  if (deleteId) {
    if (!confirm("Delete this applicant record? This cannot be undone.")) return;

    try {
      await deleteDoc(doc(db, "beneficiaries", deleteId));
      notify("Applicant record deleted.");
    } catch (error) {
      notify(error.message, "error");
    }
  }
});

function populateBeneficiaryForm(item) {
  const fields = [
    "fullName", "dateOfBirth", "sex", "nationality",
    "country", "stateProvince", "maritalStatus", "children",
    "occupation", "email", "phone", "residentialAddress",
    "businessName", "businessCategory", "businessPlan",
    "programmeId", "issueDate", "membershipStatus",
    "grantStatus", "grantAmountGBP", "grantCurrency",
    "localCurrency", "grantExchangeRate", "grantConversionDate",
    "grantPaymentDate", "grantPaymentReference",
    "applicantDescription", "encouragementMessage"
  ];

  setValue("editingBeneficiaryId", item.id);

  fields.forEach(field => {
    setValue(field, item[field]);
  });

  if ($("publicationConsent")) {
    $("publicationConsent").checked = !!item.publicationConsent;
  }

  if ($("receiptPublicationConsent")) {
    $("receiptPublicationConsent").checked = !!item.receiptPublicationConsent;
  }

  if (item.photo && $("photoPreview")) {
    $("photoPreview").src = item.photo;
    $("photoPreview").hidden = false;
  }
}


// ---------------- APPLICANT SELECT MENUS ---------------------

function populateApplicantSelects() {
  const selects = [
    "idBeneficiarySelect",
    "paymentBeneficiary",
    "storyBeneficiary",
    "verificationBeneficiary"
  ];

  selects.forEach(id => {
    const select = $(id);
    if (!select) return;

    const previous = select.value;

    select.innerHTML = '<option value="">Select Applicant</option>';

    beneficiaries.forEach(item => {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent =
        `${item.fullName} (${item.programmeId || "No ID"})`;

      select.appendChild(option);
    });

    if (previous) select.value = previous;
  });
}


// ---------------- ID CARD GENERATION ------------------------

$("idBeneficiarySelect")?.addEventListener("change", event => {
  selectedBeneficiary = getBeneficiary(event.target.value);

  if (selectedBeneficiary) {
    displayIdCard(selectedBeneficiary);
  }
});

async function displayIdCard(item) {
  if (!item) return;

  const fields = {
    idCardName: item.fullName || "",
    idCardProgrammeId: item.programmeId || "Not generated",
    idCardCountry: item.country || "",
    idCardNationality: item.nationality || "",
    idCardSex: item.sex || "",
    idCardMembership: item.membershipStatus || "",
    idCardMaritalStatus: item.maritalStatus || "",
    idCardChildren: item.children ?? "",
    idCardIssueDate: item.issueDate || "",
    idCardVerificationStatus: item.grantStatus || "APPROVED",
    barcodeProgrammeId: item.programmeId || ""
  };

  Object.entries(fields).forEach(([id, text]) => {
    if ($(id)) $(id).textContent = text;
  });

  if ($("idCardPhoto")) {
    if (item.photo) {
      $("idCardPhoto").src = item.photo;
    } else {
      $("idCardPhoto").removeAttribute("src");
    }
  }

  await renderIdCode(item);
}

async function renderIdCode(item) {
  if (!item.verificationToken) return;

  const baseUrl =
    value("verificationBaseUrl") ||
    `${location.origin}/verify.html`;

  const verificationUrl =
    `${baseUrl}?id=${encodeURIComponent(item.verificationToken)}`;

  try {
    const QRCode = await import(
      "https://cdn.jsdelivr.net/npm/qrcode@1.5.4/+esm"
    );

    if ($("idCardQRCode")) {
      $("idCardQRCode").innerHTML = "";

      const canvas = document.createElement("canvas");

      await QRCode.toCanvas(canvas, verificationUrl, {
        width: 100,
        margin: 1
      });

      $("idCardQRCode").appendChild(canvas);
    }
  } catch {
    if ($("idCardQRCode")) {
      $("idCardQRCode").textContent = "QR generation unavailable";
    }
  }

  try {
    const module = await import(
      "https://cdn.jsdelivr.net/npm/jsbarcode@3.12.1/+esm"
    );

    const JsBarcode = module.default || module;

    if ($("idCardBarcode")) {
      JsBarcode(
        "#idCardBarcode",
        item.programmeId || "IAWBEG",
        {
          format: "CODE128",
          width: 1.4,
          height: 35,
          displayValue: false
        }
      );
    }
  } catch {
    if ($("idCardBarcode")) {
      $("idCardBarcode").innerHTML = "";
    }
  }
}

$("generateProgrammeId")?.addEventListener("click", async () => {
  const id = value("idBeneficiarySelect");
  const item = getBeneficiary(id);

  if (!item) {
    notify("Select an applicant first.", "error");
    return;
  }

  try {
    requireLogin();

    const programmeId = item.programmeId || makeProgrammeId();
    const verificationToken = item.verificationToken || makeToken();
    const issueDate = item.issueDate || today();

    await updateDoc(
      doc(db, "beneficiaries", item.id),
      {
        programmeId,
        verificationToken,
        issueDate,
        grantStatus: "APPROVED",
        membershipStatus: item.membershipStatus || "Active",
        updatedAt: serverTimestamp()
      }
    );

    const updated = {
      ...item,
      programmeId,
      verificationToken,
      issueDate,
      grantStatus: "APPROVED"
    };

    await setDoc(
      doc(db, "publicProfiles", verificationToken),
      makePublicProfile(updated)
    );

    selectedBeneficiary = updated;

    await displayIdCard(updated);

    notify("Programme ID generated and approved.");
  } catch (error) {
    notify(error.message, "error");
  }
});

function makePublicProfile(item) {
  const extendedConsent = item.publicationConsent === true;

  return {
    isPublic: true,
    fullName: item.fullName || "",
    programmeId: item.programmeId || "",
    grantStatus: "APPROVED",
    country: item.country || "",
    stateProvince: item.stateProvince || "",
    photo: extendedConsent ? item.photo || "" : "",
    nationality: extendedConsent ? item.nationality || "" : "",
    applicantDescription: extendedConsent ? item.applicantDescription || "" : "",
    encouragementMessage: extendedConsent ? item.encouragementMessage || "" : "",
    grantAmountGBP: extendedConsent ? item.grantAmountGBP || 0 : 0,
    localCurrency: extendedConsent ? item.localCurrency || "" : "",
    localGrantAmount: extendedConsent ? item.localGrantAmount || 0 : 0,
    grantExchangeRate: extendedConsent ? item.grantExchangeRate || 0 : 0,
    grantConversionDate: extendedConsent ? item.grantConversionDate || "" : "",
    publicationConsent: extendedConsent,
    updatedAt: serverTimestamp()
  };
}


// ---------------- ID MANAGEMENT LIST ------------------------

function renderIdManagement() {
  const search = value("idSearch").toLowerCase();

  const filtered = beneficiaries.filter(item =>
    !search ||
    item.fullName?.toLowerCase().includes(search) ||
    item.programmeId?.toLowerCase().includes(search)
  );

  if (!$("idManagementList")) return;

  $("idManagementList").innerHTML = filtered.map(item => `
    <div class="data-item">
      <h4>${escapeHTML(item.fullName)}</h4>
      <p>${escapeHTML(item.programmeId || "No programme ID")}</p>
      <p>${escapeHTML(item.grantStatus || "Not generated")}</p>
      <button type="button" data-view-id="${item.id}">View ID Card</button>
    </div>
  `).join("");
}

$("idSearch")?.addEventListener("input", renderIdManagement);

$("idManagementList")?.addEventListener("click", event => {
  const target = event.target.closest("button");
  const id = target?.dataset.viewId;

  if (!id) return;

  const item = getBeneficiary(id);

  if (item) {
    selectedBeneficiary = item;
    setValue("idBeneficiarySelect", item.id);
    displayIdCard(item);
  }
});


// ---------------- ID CARD DOWNLOAD AND PRINT ----------------

$("printIdCard")?.addEventListener("click", () => {
  window.print();
});

$("downloadIdCard")?.addEventListener("click", async () => {
  try {
    if (!selectedBeneficiary) {
      throw new Error("Select an applicant first.");
    }

    const module = await import(
      "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/+esm"
    );

    const html2canvas = module.default;

    for (const id of ["idCardFront", "idCardBack"]) {
      if (!$(id)) continue;

      const canvas = await html2canvas($(id), {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff"
      });

      const link = document.createElement("a");

      link.download =
        `${selectedBeneficiary.programmeId || "IAWBEG"}-${id}.png`;

      link.href = canvas.toDataURL("image/png");
      link.click();
    }
  } catch (error) {
    notify(error.message || "Could not download ID card.", "error");
  }
});

$("reissueIdCard")?.addEventListener("click", async () => {
  const item = getBeneficiary(value("idBeneficiarySelect"));

  if (!item) {
    notify("Select an applicant first.", "error");
    return;
  }

  if (!confirm("Reissue this applicant's ID card?")) return;

  try {
    const newToken = makeToken();

    await updateDoc(
      doc(db, "beneficiaries", item.id),
      {
        verificationToken: newToken,
        updatedAt: serverTimestamp()
      }
    );

    await setDoc(
      doc(db, "publicProfiles", newToken),
      makePublicProfile({
        ...item,
        verificationToken: newToken
      })
    );

    if (item.verificationToken) {
      await deleteDoc(
        doc(db, "publicProfiles", item.verificationToken)
      );
    }

    notify("ID card reissued with a new verification link.");
  } catch (error) {
    notify(error.message, "error");
  }
});


// ---------------- GRANT PAYMENT MANAGEMENT ------------------

$("paymentBeneficiary")?.addEventListener(
  "change",
  updatePaymentConversion
);

$("amountGBP")?.addEventListener(
  "change",
  updatePaymentConversion
);

$("paymentForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  try {
    requireLogin();

    const beneficiary = getBeneficiary(value("paymentBeneficiary"));

    if (!beneficiary) {
      throw new Error("Select an applicant.");
    }

    const amount = Number(value("amountGBP"));

    if (!amount || amount <= 0) {
      throw new Error("Enter a valid payment amount.");
    }

    const conversion = await convertGBP(
      amount,
      getCurrency(beneficiary.country)
    );

    if ($("paymentEvidence")?.files?.length) {
      throw new Error(
        "Payment receipt upload requires private document storage. The receipt has not been uploaded."
      );
    }

    const record = {
      beneficiaryId: beneficiary.id,
      beneficiaryName: beneficiary.fullName,
      programmeId: beneficiary.programmeId || "",

      amountGBP: amount,
      originalCurrency: "GBP",
      localCurrency: conversion.localCurrency,
      localAmount: conversion.localAmount,
      exchangeRate: conversion.exchangeRate,
      conversionDate: conversion.conversionDate,
      rateSourceDate: conversion.rateSourceDate,

      paymentDate: value("paymentDate"),
      paymentMethod: value("paymentMethod"),
      paymentReference: value("paymentReference"),
      paymentStatus: value("paymentStatus"),

      publicPaymentEvidence: false,
      paymentPublicationConsent: checked("paymentPublicationConsent"),

      createdAt: serverTimestamp(),
      createdBy: auth.currentUser.uid
    };

    await addDoc(collection(db, "payments"), record);

    notify("Payment record saved.");

    $("paymentForm").reset();

    setMessage(
      "paymentFormMessage",
      "Payment saved successfully.",
      "success"
    );

  } catch (error) {
    setMessage("paymentFormMessage", error.message, "error");
    notify(error.message, "error");
  }
});

function renderPayments() {
  if (!$("paymentList")) return;

  $("paymentList").innerHTML = payments.map(item => `
    <div class="payment-item">
      <h4>${escapeHTML(item.beneficiaryName || "Applicant")}</h4>
      <p>Original: ${formatMoney(item.amountGBP, "GBP")}</p>
      <p>Local: ${formatMoney(item.localAmount, item.localCurrency || "GBP")}</p>
      <p>Payment Date: ${escapeHTML(item.paymentDate || "")}</p>
      <p>Reference: ${escapeHTML(item.paymentReference || "")}</p>
      <span class="${item.paymentStatus === "Confirmed" ? "status-success" : "status-pending"}">
        ${escapeHTML(item.paymentStatus || "Pending")}
      </span>
      <button type="button" data-delete-payment="${item.id}">Delete Record</button>
    </div>
  `).join("");
}

$("paymentList")?.addEventListener("click", async event => {
  const target = event.target.closest("button");
  const id = target?.dataset.deletePayment;

  if (!id) return;

  if (!confirm("Delete this payment record?")) return;

  try {
    await deleteDoc(doc(db, "payments", id));
    notify("Payment record deleted.");
  } catch (error) {
    notify(error.message, "error");
  }
});


// ---------------- ENCOURAGEMENT STORIES ----------------------

$("storyForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  try {
    requireLogin();

    const beneficiary = getBeneficiary(value("storyBeneficiary"));

    if (!beneficiary) {
      throw new Error("Select an applicant.");
    }

    if (!checked("storyConsent")) {
      throw new Error("Applicant publication consent is required.");
    }

    let photo = "";

    const file = $("storyPhoto")?.files?.[0];

    if (file) {
      const uploaded = await uploadCloudinaryImage(
        file,
        "iawbeg/stories"
      );

      photo = uploaded.imageUrl;
    }

    const story = {
      beneficiaryId: beneficiary.id,
      beneficiaryName: beneficiary.fullName,
      programmeId: beneficiary.programmeId || "",
      title: value("storyTitle"),
      message: value("storyMessage"),
      photo,
      consent: true,
      published: false,
      createdAt: serverTimestamp(),
      createdBy: auth.currentUser.uid
    };

    await addDoc(collection(db, "stories"), story);

    $("storyForm").reset();

    notify("Applicant story saved.");
  } catch (error) {
    setMessage("storyFormMessage", error.message, "error");
    notify(error.message, "error");
  }
});

function renderStories() {
  if (!$("storyList")) return;

  $("storyList").innerHTML = stories.map(item => `
    <div class="story-item">
      <h4>${escapeHTML(item.title)}</h4>
      <p>${escapeHTML(item.beneficiaryName || "")}</p>
      <p>${escapeHTML(item.message || "")}</p>
      <p>${item.published ? "Published" : "Not published"}</p>
      <button type="button" data-publish-story="${item.id}">
        ${item.published ? "Unpublish Story" : "Publish Story"}
      </button>
      <button type="button" data-delete-story="${item.id}">Delete Story</button>
    </div>
  `).join("");
}

$("storyList")?.addEventListener("click", async event => {
  const target = event.target.closest("button");
  if (!target) return;

  const publishId = target.dataset.publishStory;
  const deleteId = target.dataset.deleteStory;

  try {
    if (publishId) {
      const item = stories.find(story => story.id === publishId);
      if (!item) return;

      if (item.published) {
        await updateDoc(doc(db, "stories", publishId), {
          published: false
        });

        await deleteDoc(doc(db, "publicStories", publishId));
      } else {
        await updateDoc(doc(db, "stories", publishId), {
          published: true
        });

        await setDoc(
          doc(db, "publicStories", publishId),
          {
            storyId: publishId,
            title: item.title,
            message: item.message,
            photo: item.photo || "",
            beneficiaryName: item.beneficiaryName,
            programmeId: item.programmeId,
            published: true,
            createdAt: serverTimestamp()
          }
        );
      }

      notify("Story publication updated.");
    }

    if (deleteId) {
      if (!confirm("Delete this story?")) return;

      await deleteDoc(doc(db, "stories", deleteId));
      await deleteDoc(doc(db, "publicStories", deleteId));

      notify("Story deleted.");
    }
  } catch (error) {
    notify(error.message, "error");
  }
});


// ---------------- HOMEPAGE PUBLISHING -----------------------

$("findHomepageBeneficiary")?.addEventListener("click", () => {
  const programmeId = value("homepageBeneficiary");
  const item = getByProgrammeId(programmeId);

  if (!item) {
    selectedHomepageBeneficiary = null;

    if ($("homepageApplicantPreview")) {
      $("homepageApplicantPreview").hidden = true;
    }

    notify("No applicant found with that programme ID.", "error");
    return;
  }

  if (item.grantStatus !== "APPROVED") {
    notify("Only approved applicants can be published.", "error");
    return;
  }

  if (!item.publicationConsent) {
    notify("Applicant publication consent has not been recorded.", "error");
    return;
  }

  selectedHomepageBeneficiary = item;

  setValue("homepageBeneficiaryRecordId", item.id);
  setValue("homepageDisplayName", item.fullName);
  setValue("homepageCountry", item.country);
  setValue("homepageState", item.stateProvince);
  setValue("homepageGrantGBP", formatMoney(item.grantAmountGBP, "GBP"));

  setValue(
    "homepageLocalGrant",
    formatMoney(item.localGrantAmount, item.localCurrency || "GBP")
  );

  const previewFields = {
    homepageApplicantName: item.fullName,
    homepageApplicantCountry: item.country,
    homepageApplicantState: item.stateProvince,
    homepageApplicantProgrammeId: item.programmeId,
    homepageApplicantGrantAmount: formatMoney(item.grantAmountGBP, "GBP"),
    homepageApplicantStatus: item.grantStatus
  };

  Object.entries(previewFields).forEach(([id, text]) => {
    if ($(id)) $(id).textContent = text || "";
  });

  if (item.photo && $("homepageApplicantPhoto")) {
    $("homepageApplicantPhoto").src = item.photo;
  }

  $("homepageApplicantPreview").hidden = false;

  notify("Applicant record found.");
});

$("homepageForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  try {
    requireLogin();

    const beneficiaryId = value("homepageBeneficiaryRecordId");
    const item = getBeneficiary(beneficiaryId);

    if (!item || item.grantStatus !== "APPROVED") {
      throw new Error("Find an approved applicant first.");
    }

    if (!item.publicationConsent || !checked("homepageConsent")) {
      throw new Error("Applicant publication consent is required.");
    }

    if (!item.verificationToken) {
      throw new Error("Generate the applicant's programme ID first.");
    }

    let photo = item.photo || "";

    const file = $("homepagePhoto")?.files?.[0];

    if (file) {
      const uploaded = await uploadCloudinaryImage(
        file,
        "iawbeg/homepage"
      );

      photo = uploaded.imageUrl;
    }

    const existing = homepagePosts.find(
      post => post.beneficiaryId === item.id
    );

    const postId = existing?.id || item.id;

    const post = {
      beneficiaryId: item.id,
      verificationToken: item.verificationToken,
      fullName: value("homepageDisplayName"),
      title: value("homepageAnnouncementTitle"),
      description: value("homepageDescription"),
      photo,
      country: item.country,
      stateProvince: item.stateProvince,
      programmeId: item.programmeId,
      grantAmountGBP: item.grantAmountGBP || 0,
      localCurrency: item.localCurrency || "",
      localGrantAmount: item.localGrantAmount || 0,
      encouragementMessage: item.encouragementMessage || "",
      published: true,
      updatedAt: serverTimestamp(),
      publishedBy: auth.currentUser.uid
    };

    await setDoc(
      doc(db, "publicStories", postId),
      {
        ...post,
        createdAt: existing?.createdAt || serverTimestamp()
      }
    );

    notify("Applicant announcement published to the homepage.");

  } catch (error) {
    setMessage("homepageFormMessage", error.message, "error");
    notify(error.message, "error");
  }
});

$("unpublishBeneficiary")?.addEventListener("click", async () => {
  const beneficiaryId = value("homepageBeneficiaryRecordId");

  if (!beneficiaryId) {
    notify("Find an applicant first.", "error");
    return;
  }

  const post = homepagePosts.find(
    item => item.beneficiaryId === beneficiaryId
  );

  if (!post) {
    notify("No homepage announcement was found.", "error");
    return;
  }

  if (!confirm("Remove this announcement from the public homepage?")) return;

  try {
    await updateDoc(
      doc(db, "publicStories", post.id),
      { published: false }
    );

    notify("Homepage announcement unpublished.");
  } catch (error) {
    notify(error.message, "error");
  }
});

function renderHomepagePublications() {
  const published = homepagePosts.filter(
    item => item.published === true && item.beneficiaryId
  );

  if (!$("homepagePublicationList")) return;

  $("homepagePublicationList").innerHTML = published.map(item => `
    <div class="publication-item">
      <h4>${escapeHTML(item.fullName || "")}</h4>
      <p>${escapeHTML(item.programmeId || "")}</p>
      <p>${escapeHTML(item.country || "")}</p>
      <span class="status-success">Published</span>
      <button type="button" data-remove-publication="${item.id}">
        Unpublish
      </button>
    </div>
  `).join("");
}

$("homepagePublicationList")?.addEventListener("click", async event => {
  const target = event.target.closest("button");
  const id = target?.dataset.removePublication;

  if (!id) return;

  try {
    await updateDoc(doc(db, "publicStories", id), {
      published: false
    });

    notify("Announcement unpublished.");
  } catch (error) {
    notify(error.message, "error");
  }
});


// ---------------- VERIFICATION MANAGEMENT -------------------

$("verificationBeneficiary")?.addEventListener("change", () => {
  const item = getBeneficiary(value("verificationBeneficiary"));

  if (!item) return;

  setValue("verificationMembershipStatus", item.membershipStatus);
  setValue("verificationGrantStatus", item.grantStatus);

  setValue(
    "verificationMessage",
    item.verificationMessage || "This programme ID has been approved."
  );

  const baseUrl =
    value("verificationBaseUrl") ||
    `${location.origin}/verify.html`;

  setValue(
    "verificationUrl",
    item.verificationToken
      ? `${baseUrl}?id=${encodeURIComponent(item.verificationToken)}`
      : ""
  );
});

$("saveVerification")?.addEventListener("click", async () => {
  const item = getBeneficiary(value("verificationBeneficiary"));

  if (!item) {
    notify("Select an applicant first.", "error");
    return;
  }

  try {
    await updateDoc(doc(db, "beneficiaries", item.id), {
      verificationMessage: value("verificationMessage"),
      updatedAt: serverTimestamp()
    });

    notify("Verification settings saved.");
  } catch (error) {
    notify(error.message, "error");
  }
});

$("publishVerification")?.addEventListener("click", async () => {
  const item = getBeneficiary(value("verificationBeneficiary"));

  if (!item) {
    notify("Select an applicant first.", "error");
    return;
  }

  if (!item.verificationToken) {
    notify("Generate the programme ID first.", "error");
    return;
  }

  try {
    await setDoc(
      doc(db, "publicProfiles", item.verificationToken),
      {
        ...makePublicProfile(item),
        verificationMessage: value("verificationMessage"),
        membershipStatus: item.membershipStatus || "Active",
        showPayment: value("verificationPaymentDisplay") !== "no",
        showStory: value("verificationStoryDisplay") === "yes"
      }
    );

    notify("Public verification profile updated.");
  } catch (error) {
    notify(error.message, "error");
  }
});

$("copyVerificationUrl")?.addEventListener("click", async () => {
  const url = value("verificationUrl");

  if (!url) {
    notify("Select an applicant with a generated ID.", "error");
    return;
  }

  try {
    await navigator.clipboard.writeText(url);
    notify("Verification link copied.");
  } catch {
    notify("Could not copy the link.", "error");
  }
});


// ---------------- SETTINGS -----------------------------------

async function loadSettings() {
  try {
    const settingsRef = doc(db, "settings", "programme");
    const snapshot = await getDoc(settingsRef);

    if (snapshot.exists()) {
      const data = snapshot.data();

      setValue("organisationName", data.organisationName);
      setValue("programmePrefix", data.programmePrefix);
      setValue("programmeWebsite", data.programmeWebsite);
      setValue("verificationBaseUrl", data.verificationBaseUrl);
    }

    const idSnapshot = await getDoc(doc(db, "settings", "idCard"));

    if (idSnapshot.exists()) {
      const data = idSnapshot.data();

      setValue("idCardValidity", data.validity);
      setValue("idCardFooter", data.footer);
    }

    const verificationSnapshot = await getDoc(
      doc(db, "settings", "verification")
    );

    if (verificationSnapshot.exists()) {
      setValue(
        "defaultVerificationMessage",
        verificationSnapshot.data().message
      );
    }
  } catch (error) {
    notify(error.message, "error");
  }
}

$("programmeSettingsForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  try {
    await setDoc(
      doc(db, "settings", "programme"),
      {
        organisationName: value("organisationName"),
        programmePrefix: value("programmePrefix"),
        programmeWebsite: value("programmeWebsite"),
        verificationBaseUrl: value("verificationBaseUrl"),
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );

    notify("Organisation settings saved.");
  } catch (error) {
    notify(error.message, "error");
  }
});

$("idSettingsForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  try {
    await setDoc(
      doc(db, "settings", "idCard"),
      {
        validity: value("idCardValidity"),
        footer: value("idCardFooter"),
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );

    notify("ID card settings saved.");
  } catch (error) {
    notify(error.message, "error");
  }
});

$("defaultVerificationForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  try {
    await setDoc(
      doc(db, "settings", "verification"),
      {
        message: value("defaultVerificationMessage"),
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );

    notify("Default verification message saved.");
  } catch (error) {
    notify(error.message, "error");
  }
});


// ---------------- ADMINISTRATOR PASSWORD --------------------

$("changePasswordForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  try {
    const user = auth.currentUser;

    if (!user || !user.email) {
      throw new Error("Administrator is not signed in.");
    }

    const current = value("currentPassword");
    const next = value("newPassword");
    const confirmNext = value("confirmNewPassword");

    if (next.length < 6) {
      throw new Error("New password must contain at least 6 characters.");
    }

    if (next !== confirmNext) {
      throw new Error("The new passwords do not match.");
    }

    const credential = EmailAuthProvider.credential(
      user.email,
      current
    );

    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, next);

    $("changePasswordForm").reset();

    notify("Administrator password updated.");
  } catch (error) {
    notify(error.message, "error");
  }
});


// ---------------- NAVIGATION ---------------------------------

document.querySelectorAll(".nav-link").forEach(button => {
  button.addEventListener("click", () => {
    const page = button.dataset.page;

    document.querySelectorAll(".nav-link").forEach(link => {
      link.classList.remove("active");
    });

    document.querySelectorAll(".page-section").forEach(section => {
      section.classList.remove("active");
    });

    button.classList.add("active");

    $(`page-${page}`)?.classList.add("active");

    const title = button.textContent.trim();

    if ($("currentPageTitle")) {
      $("currentPageTitle").textContent = title;
    }

    $("sidebar")?.classList.remove("open");
  });
});

$("mobileMenuButton")?.addEventListener("click", () => {
  $("sidebar")?.classList.toggle("open");
});


// ---------------- INITIAL SETUP ------------------------------

loadExchangeRates().catch(error => {
  console.warn("Exchange rates not loaded:", error.message);
});

console.log("IAWBEG administration application loaded.");
