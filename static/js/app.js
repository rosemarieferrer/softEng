/* ==================== GLOBAL STATE & CONSTANTS ==================== */
let currentUser = null;
let currentLoginRole = "student"; // "student" | "ocss" | "oswe"
let currentAuthTab = "login";
let allIncidents = [];
let campusLocations = [];
let auditLogs = [];
let referralsList = [];
let selectedStuCategory = "Safety / security";
let lastSubmittedCaseCode = null;

// OSWE Portal state
let osweFilterMode = "ALL"; // "ALL" | "FOLLOWUP"
let osweOffenseFilter = "";
let osweLocalMeta = {}; // Stores cited_offense, oswe_action, oswe_notes per incident ID

// External Messages state
let activeContactId = "cdrrmo";
const externalContacts = [
  {
    id: "cdrrmo",
    name: "City Disaster Risk Reduction Office",
    short: "External partner • CDRRMO",
    phone: "+63 (085) 342-5100",
  },
  {
    id: "bfp",
    name: "Bureau of Fire Protection — Butuan",
    short: "Emergency fire & rescue • BFP",
    phone: "(085) 341-2222",
  },
  {
    id: "pnp",
    name: "Butuan City Police Office (BCPO)",
    short: "Law enforcement coordination • PNP",
    phone: "(085) 342-5000",
  },
  {
    id: "clinic",
    name: "CSU University Health Services",
    short: "Campus medical & triage • UHS",
    phone: "Local 214",
  },
];

// Coordinates for schematic campus map overlay
const ZONE_PIN_COORDS = [
  { x: 34, y: 32 },
  { x: 54, y: 28 },
  { x: 70, y: 42 },
  { x: 66, y: 64 },
  { x: 42, y: 68 },
  { x: 24, y: 58 },
  { x: 26, y: 42 },
  { x: 50, y: 48 },
];

// Caraga State University Code of Student Conduct — Cited Offenses Catalog
const CSU_CITED_OFFENSES = [
  {
    code: "Sec. 1.1 — Disruption of Peace & Order",
    title: "Disruption of Academic & Campus Peace",
    desc: "Acts causing alarm, commotion, unauthorized assembly, or disturbance within university premises.",
  },
  {
    code: "Sec. 1.2 — Campus Safety & Security Breach",
    title: "Violation of Campus Security Protocols",
    desc: "Unauthorized entry, tampering with safety equipment, or disregard of OCSS security directives.",
  },
  {
    code: "Sec. 1.3 — Damage to University Property",
    title: "Vandalism & Destruction of Facilities",
    desc: "Intentional or negligent damage to university buildings, laboratories, equipment, or grounds.",
  },
  {
    code: "Sec. 1.4 — Fire & Hazardous Materials Violation",
    title: "Possession or Misuse of Flammable / Hazardous Items",
    desc: "Bringing pyrotechnics, open flames, or hazardous substances onto campus without clearance.",
  },
  {
    code: "Sec. 1.5 — Harassment, Bullying, or Physical Harm",
    title: "Acts Endangering Student Welfare & Dignity",
    desc: "Physical assault, intimidation, verbal abuse, or conduct threatening the safety of persons.",
  },
  {
    code: "Sec. 1.6 — Prohibited Substances & Contraband",
    title: "Alcohol, Smoking/Vaping, or Prohibited Items",
    desc: "Possession or consumption of intoxicating liquor, tobacco/vape products, or banned items on campus.",
  },
];

/* ==================== INITIALIZATION ==================== */
document.addEventListener("DOMContentLoaded", () => {
  try {
    osweLocalMeta = JSON.parse(localStorage.getItem("ceas_oswe_meta") || "{}");
  } catch (e) {
    osweLocalMeta = {};
  }

  populateOsweOffenseDropdown();
  renderOsweOffenseCatalog();
  checkExistingSession();
});

function populateOsweOffenseDropdown() {
  const sel = document.getElementById("oswe-modal-offense-select");
  if (!sel) return;
  sel.innerHTML =
    `<option value="">Pending OSWE determination</option>` +
    CSU_CITED_OFFENSES.map(
      (o) =>
        `<option value="${escapeHtml(o.code)}: ${escapeHtml(o.title)}">${escapeHtml(o.code)} — ${escapeHtml(o.title)}</option>`
    ).join("");
}

async function checkExistingSession() {
  try {
    const res = await fetch("/api/auth/me");
    if (res.ok) {
      const data = await res.json();
      if (data && data.user) {
        currentUser = data.user;
        await routeUserToPortal(currentUser);
        return;
      }
    }
  } catch (err) {
    // No active session
  }
  showScreen("auth-screen");
}

/* ==================== SCREEN, LOGO & ROLE ROUTING ==================== */
function showScreen(screenId) {
  ["auth-screen", "student-shell", "app-shell", "oswe-shell"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle("hidden", id !== screenId);
  });
}

async function routeUserToPortal(user) {
  const role = (user.role || "student_faculty").toLowerCase();
  await loadCampusLocations();

  if (role === "ocss") {
    await initOcssWorkspace(user);
  } else if (role === "oswe") {
    await initOswePortal(user);
  } else {
    await initStudentPortal(user);
  }
}

function goToDashboardHome() {
  if (!document.getElementById("app-shell").classList.contains("hidden")) {
    navigate("dashboard");
    refreshOcssData();
    return;
  }

  if (!document.getElementById("oswe-shell").classList.contains("hidden")) {
    const searchEl = document.getElementById("oswe-search");
    const statusEl = document.getElementById("oswe-status-filter");
    if (searchEl) searchEl.value = "";
    if (statusEl) statusEl.value = "ALL";
    closeOsweClassifyModal();
    selectOsweMode("ALL");
    loadOsweWorkspace();
    return;
  }

  if (!document.getElementById("student-shell").classList.contains("hidden")) {
    resetStudentReportForm();
    loadStudentHistory();
  }
}

async function loadCampusLocations() {
  try {
    const res = await fetch("/api/locations");
    if (!res.ok) return;
    campusLocations = await res.json();
    const optionsHtml = campusLocations
      .map((loc) => {
        const zone = (loc.zone || "").trim();
        const label = zone ? `${loc.name} (${zone})` : loc.name;
        return `<option value="${loc.id}">${escapeHtml(label)}</option>`;
      })
      .join("");

    ["stu-area-tag-select", "modal-inc-location"].forEach((id) => {
      const el = document.getElementById(id);
      if (el && optionsHtml) el.innerHTML = optionsHtml;
    });
  } catch (err) {
    // Fallback if offline
  }
}

/* ==================== 1. AUTH PORTAL ==================== */
function setLoginRole(role) {
  currentLoginRole = role;
  ["student", "ocss", "oswe"].forEach((r) => {
    const btn = document.getElementById(`role-btn-${r}`);
    if (btn) btn.classList.toggle("active", r === role);
  });

  const isStudent = role === "student";
  document.getElementById("login-sid-group").classList.toggle("hidden", !isStudent);
  document.getElementById("login-email-group").classList.toggle("hidden", isStudent);
  document.getElementById("login-student-id").required = isStudent;
  document.getElementById("login-email").required = !isStudent;

  document.getElementById("reg-sid-group").classList.toggle("hidden", !isStudent);
  document.getElementById("reg-email-group").classList.toggle("hidden", isStudent);
  document.getElementById("reg-student-id").required = isStudent;
  document.getElementById("reg-email").required = !isStudent;

  const eyebrow = document.getElementById("auth-eyebrow");
  const heroTitle = document.getElementById("auth-hero-title");
  const heroDesc = document.getElementById("auth-hero-desc");
  const subtitle = document.getElementById("auth-subtitle");

  if (role === "student") {
    eyebrow.textContent = "CAMPUS SAFETY COMPANION";
    heroTitle.textContent = "Campus response starts here.";
    heroDesc.textContent =
      "Sign in with your Student ID number and personal password to report emergencies across Caraga State University with live area and GPS tagging.";
    subtitle.textContent = "Log in with your Student ID number and password.";
  } else if (role === "ocss") {
    eyebrow.textContent = "OCSS COMMAND WORKSPACE";
    heroTitle.textContent = "Coordinated campus dispatch.";
    heroDesc.textContent =
      "Sign in with your OCSS personnel email to monitor incoming safety alerts, coordinate external responders, and manage campus incident records.";
    subtitle.textContent = "Sign in with your OCSS personnel email and password.";
  } else {
    eyebrow.textContent = "OSWE CONDUCT INTAKE";
    heroTitle.textContent = "Fair conduct review & follow-up.";
    heroDesc.textContent =
      "Sign in with your OSWE officer credentials to review security referrals and evaluate cited Caraga State University Student Handbook offenses.";
    subtitle.textContent = "Sign in with your OSWE officer email and password.";
  }

  hideAuthError();
}

function switchAuthTab(tab) {
  currentAuthTab = tab;
  document.getElementById("tab-login").classList.toggle("active", tab === "login");
  document.getElementById("tab-register").classList.toggle("active", tab === "register");
  document.getElementById("login-form").classList.toggle("hidden", tab !== "login");
  document.getElementById("register-form").classList.toggle("hidden", tab !== "register");
  document.getElementById("auth-heading").textContent =
    tab === "login" ? "Welcome back" : "Create your account";

  const hintEl = document.getElementById("auth-bottom-hint");
  if (hintEl) {
    hintEl.innerHTML =
      tab === "login"
        ? `Need an account? Switch to <button type="button" class="inline-text-link" data-switch-tab="register" onclick="switchAuthTab('register')">Create account</button> above.`
        : `Already have an account? Switch to <button type="button" class="inline-text-link" data-switch-tab="login" onclick="switchAuthTab('login')">Sign in / Log in</button> above.`;
  }

  hideAuthError();
}

function togglePasswordVisibility(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const isPw = input.type === "password";
  input.type = isPw ? "text" : "password";
  btn.style.opacity = isPw ? "1" : "0.65";
}

function showAuthError(msg) {
  const el = document.getElementById("auth-error");
  el.textContent = msg;
  el.classList.remove("hidden");
}

function hideAuthError() {
  const el = document.getElementById("auth-error");
  if (el) el.classList.add("hidden");
}

async function handleLogin(e) {
  e.preventDefault();
  hideAuthError();

  const submitBtn = document.getElementById("login-submit-btn");
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "Signing in...";
  }

  const isStudent = currentLoginRole === "student";
  const payload = {
    login_type: isStudent ? "student" : "staff",
    student_id: document.getElementById("login-student-id").value.trim(),
    email: document.getElementById("login-email").value.trim(),
    password: document.getElementById("login-password").value,
  };

  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      showAuthError(data.error || "Invalid credentials. Please try again.");
      return;
    }

    const actualRole = data.user.role;
    if (isStudent && actualRole !== "student_faculty") {
      showAuthError("This account belongs to personnel. Please choose OCSS Personnel or OSWE above.");
      return;
    }
    if (currentLoginRole === "ocss" && actualRole !== "ocss") {
      showAuthError("This account is not an OCSS Personnel account.");
      return;
    }
    if (currentLoginRole === "oswe" && actualRole !== "oswe") {
      showAuthError("This account is not an OSWE officer account.");
      return;
    }

    currentUser = data.user;
    document.getElementById("signout-banner").classList.add("hidden");
    await routeUserToPortal(currentUser);
  } catch (err) {
    showAuthError("Unable to reach server. Please check your connection.");
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Log in";
    }
  }
}

async function handleRegister(e) {
  e.preventDefault();
  hideAuthError();

  const submitBtn = document.getElementById("register-submit-btn");
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "Creating account...";
  }

  const roleMap = {
    student: "student_faculty",
    ocss: "ocss",
    oswe: "oswe",
  };

  const payload = {
    role: roleMap[currentLoginRole] || "student_faculty",
    name: document.getElementById("reg-name").value.trim(),
    student_id: document.getElementById("reg-student-id").value.trim(),
    email: document.getElementById("reg-email").value.trim(),
    password: document.getElementById("reg-password").value,
  };

  try {
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      showAuthError(data.error || "Could not create account.");
      return;
    }
    currentUser = data.user;
    showToast("Account created successfully.");
    await routeUserToPortal(currentUser);
  } catch (err) {
    showAuthError("Server error while creating account.");
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Create account";
    }
  }
}

async function handleLogout() {
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } catch (err) {
    // Ignore network error
  }
  currentUser = null;
  showScreen("auth-screen");
  document.getElementById("signout-banner").classList.remove("hidden");
}

function goToOsweSignIn() {
  showScreen("auth-screen");
  setLoginRole("oswe");
  switchAuthTab("login");
}

/* ==================== 2. STUDENT / FACULTY PORTAL ==================== */
async function initStudentPortal(user) {
  showScreen("student-shell");
  const name = user.name || "Student Reporter";
  const sid = user.student_id || "2023-01482";

  document.getElementById("stu-user-badge").textContent = `${name} • ${sid}`;
  document.getElementById("stu-reporter-name").value = name;
  document.getElementById("stu-reporter-id").value = sid;

  resetStudentReportForm();
  await loadStudentHistory();
}

function selectStuCategory(btn) {
  document.querySelectorAll("#stu-category-grid .cat-tile").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  selectedStuCategory = btn.dataset.cat || "Safety / security";
}

function toggleGpsStatus() {
  const checked = document.getElementById("stu-gps-toggle").checked;
  document.getElementById("gps-status-sub").textContent = checked
    ? "Helps responders locate you faster (GPS active)"
    : "Location sharing paused — area tag will still be sent";
}

function getLocationName(inc) {
  if (inc.campus_locations && inc.campus_locations.name) {
    return inc.campus_locations.name;
  }
  const found = campusLocations.find((l) => Number(l.id) === Number(inc.location_id));
  return found ? found.name : "Campus";
}

async function handleStudentSubmitReport(e) {
  e.preventDefault();
  const reporterName = document.getElementById("stu-reporter-name").value.trim();
  const reporterSid = document.getElementById("stu-reporter-id").value.trim();
  const locSelect = document.getElementById("stu-area-tag-select");
  const locationId = locSelect.value;
  const locationName = locSelect.options[locSelect.selectedIndex]?.text || "Campus";
  const room = document.getElementById("stu-area-input").value.trim();
  const details = document.getElementById("stu-details").value.trim();
  const gpsChecked = document.getElementById("stu-gps-toggle").checked;

  const payload = {
    title: `${selectedStuCategory} — ${locationName}`,
    category: selectedStuCategory,
    location_id: Number(locationId),
    room: room,
    gps: gpsChecked ? "8.9554° N, 125.5978° E (CSU Main)" : "",
    reporter_name: reporterName,
    reporter_student_id: reporterSid,
    description: details,
    status: "Under review",
  };

  try {
    const res = await fetch("/api/incidents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const created = await res.json();
    if (!res.ok) {
      showToast(created.error || "Failed to submit report.");
      return;
    }

    lastSubmittedCaseCode = created.case_code || `CSU-${created.id}`;
    const displayLoc = room ? `${locationName} (${room})` : locationName;

    document.getElementById("confirm-summary-text").textContent =
      `${selectedStuCategory} report at ${displayLoc} has been received by CEAS-OCSS.`;
    document.getElementById("confirm-ref-id").textContent = `Reference ID: ${lastSubmittedCaseCode}`;
    document.getElementById("confirm-reporter-line").textContent =
      `Reporter: ${reporterName} (ID: ${reporterSid})`;
    document.getElementById("confirm-status-line").textContent =
      `Status: ${created.status || "Under review"} • Priority dispatch`;

    document.getElementById("stu-report-card").classList.add("hidden");
    document.getElementById("stu-confirm-card").classList.remove("hidden");

    await loadStudentHistory();
    showToast("Emergency report submitted to OCSS.");
  } catch (err) {
    showToast("Network error submitting report.");
  }
}

function resetStudentReportForm() {
  const confirmCard = document.getElementById("stu-confirm-card");
  const reportCard = document.getElementById("stu-report-card");
  if (confirmCard) confirmCard.classList.add("hidden");
  if (reportCard) reportCard.classList.remove("hidden");

  const areaInput = document.getElementById("stu-area-input");
  const detailsInput = document.getElementById("stu-details");
  if (areaInput) areaInput.value = "";
  if (detailsInput) detailsInput.value = "";
}

function trackSubmittedReport() {
  scrollToStudentHistory();
}

function scrollToStudentHistory() {
  const el = document.getElementById("stu-activity-col");
  if (el) el.scrollIntoView({ behavior: "smooth" });
}

async function loadStudentHistory() {
  try {
    const res = await fetch("/api/incidents");
    if (!res.ok) return;
    allIncidents = await res.json();

    const container = document.getElementById("stu-history-list");
    if (!allIncidents || allIncidents.length === 0) {
      container.innerHTML = `<div class="stu-card"><p class="stu-sub" style="margin:0;">No reports submitted yet.</p></div>`;
      return;
    }

    container.innerHTML = allIncidents
      .map((inc) => {
        const badgeClass = getStatusBadgeClass(inc.status);
        const locName = getLocationName(inc);
        return `
          <div class="stu-report-item-card">
            <div>
              <div class="stu-report-title">${escapeHtml(inc.category || "Incident")} — ${escapeHtml(locName)}</div>
              <div class="stu-report-sub">${escapeHtml(inc.description || inc.title || "Submitted via Student Companion")}</div>
              <span class="sid-tag">${escapeHtml(inc.case_code || String(inc.id))}</span>
              <span style="font-size:0.75rem;color:var(--muted);margin-left:8px;">${escapeHtml(formatDateTime(inc.reported_at))}</span>
            </div>
            <span class="pill-badge ${badgeClass}">${escapeHtml(formatDisplayStatus(inc.status))}</span>
          </div>
        `;
      })
      .join("");
  } catch (err) {
    // Ignore error
  }
}

/* ==================== 3. OCSS COMMAND WORKSPACE ==================== */
async function initOcssWorkspace(user) {
  showScreen("app-shell");
  const fullName = user.name || "Safety Administrator";
  const initials = getInitials(fullName);

  document.getElementById("sidebar-user-name").textContent = fullName;
  document.getElementById("header-user-name").textContent = fullName;
  document.getElementById("sidebar-avatar").textContent = initials;
  document.getElementById("header-avatar").textContent = initials;

  const greetingEl = document.getElementById("greeting-name");
  if (greetingEl) greetingEl.textContent = fullName.split(" ")[0];

  await refreshOcssData();
  navigate("dashboard");
}

function navigate(view) {
  ["dashboard", "incidents", "reports", "messages", "map", "settings"].forEach((v) => {
    const sec = document.getElementById(`view-${v}`);
    if (sec) sec.classList.toggle("hidden", v !== view);
  });

  document.querySelectorAll(".sidebar .nav-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === view);
  });

  const labels = {
    dashboard: "Dashboard",
    incidents: "Incidents",
    reports: "Data reports",
    messages: "External messages",
    map: "Incident map",
    settings: "Settings",
  };
  document.getElementById("crumb-current").textContent = labels[view] || "Dashboard";

  if (view === "dashboard") renderDashboardView();
  if (view === "incidents") renderIncidentsTable();
  if (view === "reports") renderReportsView();
  if (view === "messages") renderMessagesView();
  if (view === "map") renderMapView();
}

async function refreshOcssData() {
  try {
    const [incRes, logRes] = await Promise.all([
      fetch("/api/incidents"),
      fetch("/api/audit-logs"),
    ]);
    if (incRes.ok) allIncidents = await incRes.json();
    if (logRes.ok) auditLogs = await logRes.json();

    renderDashboardView();
    renderIncidentsTable();
  } catch (err) {
    showToast("Could not refresh workspace data.");
  }
}

function isResolvedStatus(status) {
  const s = (status || "").toLowerCase();
  return s === "closed" || s === "resolved" || s === "oswe resolved";
}

function formatDisplayStatus(status) {
  const s = (status || "").toLowerCase();
  if (s === "closed" || s === "resolved") return "Resolved";
  if (s === "oswe resolved") return "OSWE resolved";
  if (s === "pending") return "Open";
  return status || "Open";
}

function getStatusBadgeClass(status) {
  const s = (status || "").toLowerCase();
  if (s === "closed" || s === "resolved" || s === "oswe resolved") return "pill-resolved";
  if (s === "referred to oswe" || s === "under oswe review") return "pill-referred";
  if (s === "under review" || s === "verified") return "pill-review";
  return "pill-open";
}

function renderDashboardView() {
  const total = allIncidents.length;
  const resolvedList = allIncidents.filter((i) => isResolvedStatus(i.status));
  const resolvedCount = resolvedList.length;
  const openCount = total - resolvedCount;
  const rate = total > 0 ? ((resolvedCount / total) * 100).toFixed(1) : "0.0";

  const durations = resolvedList
    .map((i) => Number(i.response_time_min))
    .filter((n) => !Number.isNaN(n) && n > 0);
  const avgMin =
    durations.length > 0
      ? (durations.reduce((a, b) => a + b, 0) / durations.length).toFixed(1)
      : "14.5";

  document.getElementById("dash-kpis").innerHTML = `
    <div class="kpi-card kpi-clickable" onclick="openFilteredIncidents('ALL')">
      <div class="kpi-top">
        <span>Total incidents recorded</span>
        <span class="kpi-icon-box">&#9888;</span>
      </div>
      <div class="kpi-val">${total}</div>
      <div class="kpi-foot"><span class="green">&uarr; Live</span> campus incident register</div>
      <span class="kpi-action-hint">View all incidents &rarr;</span>
    </div>

    <div class="kpi-card kpi-clickable" onclick="openFilteredIncidents('RESOLVED_ALL')">
      <div class="kpi-top">
        <span>Successfully resolved</span>
        <span class="kpi-icon-box">&#10003;</span>
      </div>
      <div class="kpi-val">${resolvedCount}</div>
      <div class="kpi-foot"><span class="green">${rate}%</span> resolution rate</div>
      <span class="kpi-action-hint">View resolved list &rarr;</span>
    </div>

    <div class="kpi-card kpi-clickable" onclick="openResponseTimeModal()">
      <div class="kpi-top">
        <span>Average response time</span>
        <span class="kpi-icon-box">&#9201;</span>
      </div>
      <div class="kpi-val">${avgMin} <small>min</small></div>
      <div class="kpi-foot"><span class="green">&check; Active</span> response tracking</div>
      <span class="kpi-action-hint">View response times &rarr;</span>
    </div>

    <div class="kpi-card kpi-clickable" onclick="openFilteredIncidents('OPEN_ACTIVE')">
      <div class="kpi-top">
        <span>Open incidents</span>
        <span class="kpi-icon-box">&#128276;</span>
      </div>
      <div class="kpi-val">${String(openCount).padStart(2, "0")}</div>
      <div class="kpi-foot"><span class="amber">${openCount} require follow-up</span></div>
      <span class="kpi-action-hint">View open cases &rarr;</span>
    </div>
  `;

  const tbody = document.getElementById("recent-resolved-body");
  if (resolvedList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="color:var(--muted);text-align:center;">No resolved incidents yet.</td></tr>`;
  } else {
    tbody.innerHTML = resolvedList
      .slice(0, 6)
      .map(
        (inc) => `
        <tr>
          <td><strong>${escapeHtml(inc.case_code || String(inc.id))}</strong></td>
          <td>${escapeHtml(inc.title || inc.category || "Incident")}</td>
          <td>${escapeHtml(getLocationName(inc))}</td>
          <td>${escapeHtml(formatDateTime(inc.closed_at || inc.reported_at))}</td>
          <td><span class="pill-badge pill-resolved">${escapeHtml(formatDisplayStatus(inc.status))}</span></td>
        </tr>
      `
      )
      .join("");
  }

  const feed = document.getElementById("response-activity-list");
  if (auditLogs && auditLogs.length > 0) {
    feed.innerHTML = auditLogs
      .slice(0, 6)
      .map(
        (log) => `
        <div class="activity-item">
          <div class="act-icon">&#10003;</div>
          <div>
            <div class="act-title">${escapeHtml(log.action || "System update")}</div>
            <div class="act-desc">${escapeHtml(log.details || log.target_ref || "")}</div>
            <div class="act-time">${escapeHtml(formatDateTime(log.created_at))}</div>
          </div>
        </div>
      `
      )
      .join("");
  } else {
    feed.innerHTML = allIncidents
      .slice(0, 6)
      .map(
        (inc) => `
        <div class="activity-item">
          <div class="act-icon">${isResolvedStatus(inc.status) ? "&#10003;" : "&#9888;"}</div>
          <div>
            <div class="act-title">Incident ${escapeHtml(inc.case_code || String(inc.id))} — ${escapeHtml(formatDisplayStatus(inc.status))}</div>
            <div class="act-desc">${escapeHtml(inc.category || "Alert")} &bull; ${escapeHtml(getLocationName(inc))}</div>
            <div class="act-time">${escapeHtml(formatDateTime(inc.reported_at))}</div>
          </div>
        </div>
      `
      )
      .join("");
  }
}

function openFilteredIncidents(filterValue) {
  navigate("incidents");
  const sel = document.getElementById("inc-status-filter");
  if (sel) {
    sel.value = filterValue;
    renderIncidentsTable();
  }
}

function renderIncidentsTable() {
  const query = (document.getElementById("inc-search")?.value || "").toLowerCase();
  const statusFilter = document.getElementById("inc-status-filter")?.value || "ALL";

  const filtered = allIncidents.filter((inc) => {
    const locName = getLocationName(inc);
    const hay = `${inc.case_code || ""} ${inc.reporter_name || ""} ${inc.reporter_student_id || ""} ${inc.title || ""} ${inc.category || ""} ${locName} ${inc.description || ""}`.toLowerCase();
    if (query && !hay.includes(query)) return false;

    if (statusFilter === "ALL") return true;
    if (statusFilter === "RESOLVED_ALL") return isResolvedStatus(inc.status);
    if (statusFilter === "OPEN_ACTIVE") return !isResolvedStatus(inc.status);
    return (inc.status || "").toLowerCase() === statusFilter.toLowerCase();
  });

  const tbody = document.getElementById("incidents-register-body");
  if (!tbody) return;

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:20px;">No matching incident records found.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((inc) => {
      const id = inc.id;
      const badgeClass = getStatusBadgeClass(inc.status);
      const currentStatus = inc.status || "Pending";
      return `
        <tr>
          <td><strong>${escapeHtml(inc.case_code || String(id))}</strong></td>
          <td>
            <div style="font-weight:700;color:var(--navy);">${escapeHtml(inc.reporter_name || "Campus Reporter")}</div>
            <div style="font-size:0.75rem;color:var(--muted);">${escapeHtml(inc.reporter_student_id || "N/A")}</div>
          </td>
          <td>
            <div style="font-weight:700;">${escapeHtml(inc.category || "Incident")}</div>
            <div style="font-size:0.76rem;color:var(--muted);">${escapeHtml(inc.description || inc.title || "")}</div>
          </td>
          <td>${escapeHtml(getLocationName(inc))}</td>
          <td style="font-size:0.78rem;color:var(--muted);">${escapeHtml(formatDateTime(inc.reported_at))}</td>
          <td><span class="pill-badge ${badgeClass}">${escapeHtml(formatDisplayStatus(currentStatus))}</span></td>
          <td>
            <select class="select-sm" onchange="updateIncidentStatus(${id}, this.value)">
              <option value="Pending" ${currentStatus === "Pending" ? "selected" : ""}>Open</option>
              <option value="Under review" ${currentStatus === "Under review" ? "selected" : ""}>Under review</option>
              <option value="Verified" ${currentStatus === "Verified" ? "selected" : ""}>Verified</option>
              <option value="Referred to OSWE" ${currentStatus === "Referred to OSWE" ? "selected" : ""}>Refer to OSWE</option>
              <option value="Closed" ${isResolvedStatus(currentStatus) ? "selected" : ""}>Resolved</option>
            </select>
          </td>
        </tr>
      `;
    })
    .join("");
}

async function updateIncidentStatus(incId, newStatus) {
  try {
    const res = await fetch(`/api/incidents/${incId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    if (!res.ok) {
      const err = await res.json();
      showToast(err.error || "Failed to update status.");
      return;
    }
    await refreshOcssData();
    showToast(
      newStatus === "Referred to OSWE"
        ? "Incident referred to OSWE Conduct Intake."
        : `Status updated to ${formatDisplayStatus(newStatus)}.`
    );
  } catch (err) {
    showToast("Error updating status.");
  }
}

/* ==================== LOG INCIDENT & RESPONSE TIME MODALS ==================== */
function openIncidentModal() {
  document.getElementById("incident-modal").classList.remove("hidden");
}

function closeIncidentModal() {
  document.getElementById("incident-modal").classList.add("hidden");
}

async function handleCreateIncident(e) {
  e.preventDefault();
  const payload = {
    title: document.getElementById("modal-inc-title").value.trim(),
    reporter_name: document.getElementById("modal-inc-rep-name").value.trim() || "OCSS Desk Officer",
    reporter_student_id: document.getElementById("modal-inc-rep-sid").value.trim() || "OCSS-DESK",
    category: document.getElementById("modal-inc-category").value,
    location_id: Number(document.getElementById("modal-inc-location").value),
    status: document.getElementById("modal-inc-status").value,
    description: document.getElementById("modal-inc-desc").value.trim(),
  };

  try {
    const res = await fetch("/api/incidents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json();
      showToast(err.error || "Could not save incident.");
      return;
    }
    closeIncidentModal();
    e.target.reset();
    await refreshOcssData();
    showToast("New incident logged.");
  } catch (err) {
    showToast("Network error logging incident.");
  }
}

function openResponseTimeModal() {
  const modal = document.getElementById("response-time-modal");
  const tbody = document.getElementById("rt-breakdown-body");
  const resolved = allIncidents.filter((i) => isResolvedStatus(i.status));

  if (resolved.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--muted);">No resolved incidents to measure yet.</td></tr>`;
  } else {
    tbody.innerHTML = resolved
      .map(
        (inc) => `
        <tr>
          <td><strong>${escapeHtml(inc.case_code || String(inc.id))}</strong></td>
          <td>${escapeHtml(inc.title || inc.category || "Incident")}</td>
          <td>${escapeHtml(formatDateTime(inc.reported_at))}</td>
          <td>${escapeHtml(formatDateTime(inc.closed_at || inc.reported_at))}</td>
          <td><strong>${escapeHtml(String(inc.response_time_min || 15))} min</strong></td>
        </tr>
      `
      )
      .join("");
  }

  modal.classList.remove("hidden");
}

function closeResponseTimeModal() {
  document.getElementById("response-time-modal").classList.add("hidden");
}

/* ==================== DATA REPORTS VIEW ==================== */
function renderReportsView() {
  const total = allIncidents.length;
  const resolved = allIncidents.filter((i) => isResolvedStatus(i.status)).length;
  const referred = allIncidents.filter((i) => (i.status || "").toLowerCase().includes("oswe")).length;
  const rate = total > 0 ? ((resolved / total) * 100).toFixed(1) : "0.0";

  document.getElementById("reports-kpis").innerHTML = `
    <div class="kpi-card">
      <div class="kpi-top"><span>Total recorded cases</span><span class="kpi-icon-box">&#128202;</span></div>
      <div class="kpi-val">${total}</div>
      <div class="kpi-foot">Active academic term</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-top"><span>Closure efficiency</span><span class="kpi-icon-box">&#10003;</span></div>
      <div class="kpi-val">${rate}%</div>
      <div class="kpi-foot"><span class="green">${resolved} cases closed</span></div>
    </div>
    <div class="kpi-card">
      <div class="kpi-top"><span>OSWE conduct referrals</span><span class="kpi-icon-box">&#9878;</span></div>
      <div class="kpi-val">${referred}</div>
      <div class="kpi-foot">Forwarded for student conduct review</div>
    </div>
  `;

  renderReportsCharts();

  const open = total - resolved - referred;
  const rows = [
    { label: "Resolved / Closed", count: resolved, note: "Verified and closed by OCSS" },
    { label: "Referred to OSWE", count: referred, note: "Under Student Handbook conduct evaluation" },
    { label: "Open / Under Review", count: Math.max(0, open), note: "Active monitoring and responder dispatch" },
  ];

  document.getElementById("resolution-summary-body").innerHTML = rows
    .map((r) => {
      const share = total > 0 ? ((r.count / total) * 100).toFixed(1) : "0.0";
      return `
        <tr>
          <td><strong>${r.label}</strong></td>
          <td>${r.count}</td>
          <td>${share}%</td>
          <td style="color:var(--muted);">${r.note}</td>
        </tr>
      `;
    })
    .join("");
}

function renderReportsCharts() {
  const monthsCount = Number(document.getElementById("chart-period")?.value || 6);
  const sampleMonths = [
    { m: "Jul", rep: 6, res: 5 },
    { m: "Aug", rep: 9, res: 8 },
    { m: "Sep", rep: 12, res: 10 },
    { m: "Oct", rep: 8, res: 7 },
    { m: "Nov", rep: 14, res: 12 },
    {
      m: "Dec",
      rep: Math.max(allIncidents.length, 11),
      res: Math.max(allIncidents.filter((i) => isResolvedStatus(i.status)).length, 7),
    },
  ].slice(-monthsCount);

  const maxVal = Math.max(...sampleMonths.map((x) => x.rep), 15);
  document.getElementById("bar-chart-wrap").innerHTML = sampleMonths
    .map((item) => {
      const hRep = Math.round((item.rep / maxVal) * 140);
      const hRes = Math.round((item.res / maxVal) * 140);
      return `
        <div class="bar-group">
          <div class="bars-pair">
            <div class="bar coral" style="height:${hRep}px;" title="Reported: ${item.rep}"></div>
            <div class="bar navy" style="height:${hRes}px;" title="Resolved: ${item.res}"></div>
          </div>
          <span class="bar-label">${item.m}</span>
        </div>
      `;
    })
    .join("");

  const cats = [
    { name: "Safety / security", color: "#c84b4b" },
    { name: "Facilities", color: "#e5b85c" },
    { name: "Fire / hazard", color: "#183148" },
    { name: "Others", color: "#227948" },
  ];

  const counts = cats.map((c) => ({
    ...c,
    count: allIncidents.filter((i) => (i.category || "").toLowerCase() === c.name.toLowerCase()).length,
  }));
  const total = allIncidents.length || 1;

  let acc = 0;
  const stops = counts
    .map((c) => {
      const start = acc;
      const pct = (c.count / total) * 100;
      acc += pct;
      return `${c.color} ${start.toFixed(1)}% ${acc.toFixed(1)}%`;
    })
    .join(", ");

  document.getElementById("donut-chart-wrap").innerHTML = `
    <div class="donut-ring" style="background: conic-gradient(${stops || "#e5e2dc 0% 100%"});">
      <div class="donut-hole">
        <strong>${allIncidents.length}</strong>
        <span>TOTAL</span>
      </div>
    </div>
    <div class="donut-legend">
      ${counts
        .map(
          (c) => `
          <div class="donut-row" style="cursor:pointer;" onclick="navigate('incidents')">
            <span class="donut-row-left"><i class="dot" style="background:${c.color};"></i> ${c.name}</span>
            <strong>${c.count}</strong>
          </div>
        `
        )
        .join("")}
    </div>
  `;
}

/* ==================== EXTERNAL MESSAGES ==================== */
async function renderMessagesView() {
  const listEl = document.getElementById("external-contacts-list");
  listEl.innerHTML = externalContacts
    .map(
      (c) => `
      <button type="button" class="contact-card ${c.id === activeContactId ? "active" : ""}" onclick="selectExternalContact('${c.id}')">
        <strong>${escapeHtml(c.name)}</strong>
        <span>${escapeHtml(c.short)} &bull; ${escapeHtml(c.phone)}</span>
      </button>
    `
    )
    .join("");

  const active = externalContacts.find((c) => c.id === activeContactId) || externalContacts[0];
  document.getElementById("active-contact-name").textContent = active.name;
  document.getElementById("active-contact-meta").textContent = `${active.short} • ${active.phone}`;

  const incSelect = document.getElementById("msg-incident-select");
  incSelect.innerHTML =
    `<option value="">Link incident case (optional)</option>` +
    allIncidents
      .map(
        (i) =>
          `<option value="${i.id}">${escapeHtml(i.case_code || String(i.id))} — ${escapeHtml(i.category || "Case")}</option>`
      )
      .join("");

  try {
    const res = await fetch("/api/referrals");
    if (res.ok) referralsList = await res.json();
  } catch (err) {
    // Ignore
  }

  const box = document.getElementById("chat-messages-box");
  const officeMsgs = referralsList
    .filter((r) => (r.external_office || "").toLowerCase().includes(active.name.toLowerCase()))
    .reverse();

  let html = `
    <div class="msg-bubble msg-in">
      <div>${escapeHtml(active.name)} coordination desk active. Reference an incident case ID for rapid dispatch.</div>
      <div class="msg-meta">System ready</div>
    </div>
  `;

  html += officeMsgs
    .map((m) => {
      const code = m.incidents && m.incidents.case_code ? `[${m.incidents.case_code}] ` : "";
      return `
        <div class="msg-bubble msg-out">
          <div>${escapeHtml(code + m.message_body)}</div>
          <div class="msg-meta">${escapeHtml(m.channel || "SMS")} • ${escapeHtml(formatDateTime(m.sent_at))}</div>
        </div>
      `;
    })
    .join("");

  box.innerHTML = html;
  box.scrollTop = box.scrollHeight;
}

function selectExternalContact(id) {
  activeContactId = id;
  renderMessagesView();
}

async function handleSendMessage(e) {
  e.preventDefault();
  const input = document.getElementById("chat-input");
  const text = input.value.trim();
  if (!text) return;

  const active = externalContacts.find((c) => c.id === activeContactId) || externalContacts[0];
  const incidentId = document.getElementById("msg-incident-select").value || null;

  try {
    const res = await fetch("/api/referrals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        incident_id: incidentId,
        external_office: active.name,
        contact_number: active.phone,
        message_body: text,
        channel: "SMS",
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      showToast(err.error || "Failed to send message.");
      return;
    }
    input.value = "";
    await renderMessagesView();
    showToast("Coordination message dispatched.");
  } catch (err) {
    showToast("Network error dispatching message.");
  }
}

/* ==================== INCIDENT MAP & SETTINGS VIEWS ==================== */
function renderMapView() {
  const canvas = document.getElementById("campus-map-pins");
  const pinsHtml = allIncidents
    .map((inc, idx) => {
      const pt = ZONE_PIN_COORDS[(Number(inc.location_id || idx)) % ZONE_PIN_COORDS.length];
      let color = "#c84b4b";
      if (isResolvedStatus(inc.status)) color = "#227948";
      else if ((inc.category || "").toLowerCase().includes("facilit")) color = "#e5b85c";
      else if ((inc.category || "").toLowerCase().includes("fire")) color = "#183148";

      return `<div class="map-pin" style="left:${pt.x}%;top:${pt.y}%;background:${color};" title="${escapeHtml(inc.case_code || "")} — ${escapeHtml(getLocationName(inc))}"></div>`;
    })
    .join("");

  canvas.innerHTML = `<div class="campus-road-loop"></div>${pinsHtml}`;

  const summaryEl = document.getElementById("location-summary-list");
  const grouped = {};
  allIncidents.forEach((inc) => {
    const loc = getLocationName(inc);
    grouped[loc] = (grouped[loc] || 0) + 1;
  });

  const entries = Object.entries(grouped);
  summaryEl.innerHTML =
    entries.length === 0
      ? `<p class="panel-sub">No recorded locations yet.</p>`
      : entries
          .map(
            ([loc, count]) => `
            <div class="loc-row">
              <div class="loc-pin-badge">&#128205;</div>
              <div style="flex:1;">
                <strong style="font-size:0.86rem;color:var(--navy);">${escapeHtml(loc)}</strong>
                <div style="font-size:0.76rem;color:var(--muted);">${count} recorded report${count > 1 ? "s" : ""}</div>
              </div>
              <span class="tag-pill">${count}</span>
            </div>
          `
          )
          .join("");
}

function handleSaveSettings(e) {
  e.preventDefault();
  showToast("Workspace preferences saved.");
}

/* ==================== 4. OSWE SINGLE-PAGE TWO-COLUMN PORTAL ==================== */
async function initOswePortal(user) {
  showScreen("oswe-shell");
  const badge = document.getElementById("oswe-user-badge");
  const signInBtn = document.getElementById("oswe-top-signin-btn");
  const logOutBtn = document.getElementById("oswe-top-logout-btn");

  badge.textContent = (user && user.name) || "OSWE Conduct Officer";
  badge.classList.remove("hidden");
  signInBtn.classList.add("hidden");
  logOutBtn.classList.remove("hidden");

  await loadOsweWorkspace();
}

async function loadOsweWorkspace() {
  try {
    const res = await fetch("/api/incidents");
    if (!res.ok) return;
    allIncidents = await res.json();
    updateOsweStatsAndFeed();
  } catch (err) {
    showToast("Unable to load OSWE referrals.");
  }
}

function getOsweReferredIncidents() {
  return allIncidents.filter((inc) => {
    const st = (inc.status || "").toLowerCase();
    return st === "referred to oswe" || st === "under oswe review" || st === "oswe resolved";
  });
}

function getOsweMeta(incId) {
  return osweLocalMeta[String(incId)] || {};
}

function updateOsweStatsAndFeed() {
  const referred = getOsweReferredIncidents();
  const total = referred.length;
  const classified = referred.filter((i) => {
    const meta = getOsweMeta(i.id);
    return meta.cited_offense && !meta.cited_offense.toLowerCase().includes("pending");
  }).length;
  const followup = referred.filter((i) => {
    const st = (i.status || "").toLowerCase();
    return st !== "oswe resolved";
  }).length;

  document.getElementById("oswe-stat-intake").textContent = String(total);
  document.getElementById("oswe-stat-classified").textContent = `${classified}/${total}`;
  document.getElementById("oswe-stat-followup").textContent = String(followup);

  renderOsweFeed();
}

function selectOsweMode(mode) {
  osweFilterMode = mode;
  osweOffenseFilter = "";

  document.getElementById("oswe-card-intake").classList.toggle("oswe-active-card", mode === "ALL");
  document.getElementById("oswe-card-followup").classList.toggle("oswe-active-card", mode === "FOLLOWUP");
  document.getElementById("oswe-active-filter-pill").textContent =
    mode === "FOLLOWUP" ? "Pending follow-ups" : "All OCSS referrals";

  renderOsweFeed();
}

function toggleHandbookDrawer(highlight) {
  const box = document.getElementById("oswe-handbook-box");
  if (!box) return;
  box.classList.remove("hidden");
  if (highlight) {
    box.style.borderColor = "var(--coral)";
    setTimeout(() => {
      box.style.borderColor = "";
    }, 1200);
  }
}

function renderOsweOffenseCatalog() {
  const container = document.getElementById("oswe-offense-catalog");
  if (!container) return;

  container.innerHTML = CSU_CITED_OFFENSES.map(
    (o) => `
      <div class="oswe-offense-card" onclick="filterOsweByOffense('${escapeHtml(o.code)}')">
        <strong>${escapeHtml(o.code)}</strong>
        <p>${escapeHtml(o.desc)}</p>
      </div>
    `
  ).join("");
}

function filterOsweByOffense(code) {
  osweOffenseFilter = code;
  document.getElementById("oswe-active-filter-pill").textContent = code
    ? `Filtered: ${code}`
    : osweFilterMode === "FOLLOWUP"
    ? "Pending follow-ups"
    : "All OCSS referrals";
  renderOsweFeed();
}

function renderOsweFeed() {
  const referred = getOsweReferredIncidents();
  const query = (document.getElementById("oswe-search")?.value || "").toLowerCase();
  const statusFilter = document.getElementById("oswe-status-filter")?.value || "ALL";

  const filtered = referred.filter((inc) => {
    const st = (inc.status || "").toLowerCase();
    const meta = getOsweMeta(inc.id);
    const offense = meta.cited_offense || "";

    if (osweFilterMode === "FOLLOWUP" && st === "oswe resolved") {
      return false;
    }
    if (osweOffenseFilter && !offense.toLowerCase().includes(osweOffenseFilter.toLowerCase())) {
      return false;
    }
    if (statusFilter !== "ALL" && st !== statusFilter.toLowerCase()) {
      return false;
    }
    if (query) {
      const hay = `${inc.case_code || ""} ${inc.reporter_name || ""} ${inc.reporter_student_id || ""} ${offense} ${getLocationName(inc)} ${inc.category || ""}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  document.getElementById("oswe-referred-count").textContent = String(filtered.length);
  const listEl = document.getElementById("oswe-activity-list");

  if (filtered.length === 0) {
    listEl.innerHTML = `<p class="panel-sub" style="padding:14px 4px;">No referred conduct reports match the active filter.</p>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((inc) => {
      const resolved = isResolvedStatus(inc.status);
      const icon = resolved ? "&#10003;" : "&#9888;";
      const badgeClass = getStatusBadgeClass(inc.status);
      const meta = getOsweMeta(inc.id);
      const offenseText = meta.cited_offense || "Pending OSWE determination";
      const isUnassigned = offenseText.toLowerCase().includes("pending");

      return `
        <div class="oswe-activity-row">
          <div class="oswe-act-left">
            <div class="act-icon">${icon}</div>
            <div style="min-width:0;">
              <div class="act-title">
                Incident: ${escapeHtml(inc.title || inc.category || "Conduct Referral")} (${escapeHtml(inc.case_code || String(inc.id))})
                <span class="sid-tag" style="margin-left:6px;">${escapeHtml(inc.reporter_name || "Student")} (${escapeHtml(inc.reporter_student_id || "N/A")})</span>
              </div>
              <div class="act-desc">Area: ${escapeHtml(getLocationName(inc))} &bull; ${escapeHtml(formatDateTime(inc.verified_at || inc.reported_at))}</div>
              <div>
                <span class="offense-pill ${isUnassigned ? "unassigned" : ""}">Cited Offense: ${escapeHtml(offenseText)}</span>
                ${
                  meta.oswe_action
                    ? `<span style="font-size:0.74rem;color:var(--navy);font-weight:600;margin-left:8px;">Action: ${escapeHtml(meta.oswe_action)}</span>`
                    : ""
                }
              </div>
            </div>
          </div>

          <div class="oswe-act-right">
            <span class="pill-badge ${badgeClass}">${escapeHtml(formatDisplayStatus(inc.status))}</span>
            <button type="button" class="btn-white btn-xs" onclick="openOsweClassifyModal(${inc.id})">Classify / Follow-up</button>
          </div>
        </div>
      `;
    })
    .join("");
}

function openOsweClassifyModal(incId) {
  const inc = allIncidents.find((i) => Number(i.id) === Number(incId));
  if (!inc) return;

  const meta = getOsweMeta(inc.id);

  document.getElementById("oswe-modal-inc-id").value = String(inc.id);
  document.getElementById("oswe-modal-case-title").textContent =
    `Classify Cited Offense — ${inc.case_code || inc.id}`;
  document.getElementById("oswe-modal-student-sub").textContent =
    `${inc.reporter_name || "Student"} (${inc.reporter_student_id || "ID N/A"}) • ${getLocationName(inc)}`;

  document.getElementById("oswe-modal-offense-select").value = meta.cited_offense || "";

  const statusSel = document.getElementById("oswe-modal-status-select");
  const validStatuses = ["Referred to OSWE", "Under OSWE review", "OSWE resolved"];
  statusSel.value = validStatuses.includes(inc.status) ? inc.status : "Under OSWE review";

  const actionSel = document.getElementById("oswe-modal-action-select");
  if (meta.oswe_action) actionSel.value = meta.oswe_action;

  document.getElementById("oswe-modal-notes").value = meta.oswe_notes || "";
  document.getElementById("oswe-classify-modal").classList.remove("hidden");
}

function closeOsweClassifyModal() {
  const modal = document.getElementById("oswe-classify-modal");
  if (modal) modal.classList.add("hidden");
}

async function handleSaveOsweDetermination(e) {
  e.preventDefault();
  const incId = document.getElementById("oswe-modal-inc-id").value;
  const newStatus = document.getElementById("oswe-modal-status-select").value;
  const citedOffense =
    document.getElementById("oswe-modal-offense-select").value || "Pending OSWE determination";
  const osweAction = document.getElementById("oswe-modal-action-select").value;
  const osweNotes = document.getElementById("oswe-modal-notes").value.trim();

  osweLocalMeta[String(incId)] = {
    cited_offense: citedOffense,
    oswe_action: osweAction,
    oswe_notes: osweNotes,
  };
  try {
    localStorage.setItem("ceas_oswe_meta", JSON.stringify(osweLocalMeta));
  } catch (err) {
    // Ignore storage quota error
  }

  try {
    const res = await fetch(`/api/incidents/${incId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    if (!res.ok) {
      const err = await res.json();
      showToast(err.error || "Could not update OSWE status.");
      return;
    }
    closeOsweClassifyModal();
    await loadOsweWorkspace();
    showToast("OSWE cited offense determination saved.");
  } catch (err) {
    showToast("Network error saving determination.");
  }
}

/* ==================== UTILITIES ==================== */
function formatDateTime(isoStr) {
  if (!isoStr) return "Today";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return String(isoStr);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getInitials(name) {
  return (name || "SA")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

let toastTimer = null;
function showToast(message) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add("hidden");
  }, 3000);
}