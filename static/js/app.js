let currentUser = null;
let allIncidents = [];
let allLocations = [];
let allReferrals = [];
let allAuditLogs = [];
let activeContactIdx = 0;
let loginRoleMode = "student";
let selectedStuCategory = "Medical";
let currentGpsCoords = "8.9554° N, 125.5978° E";
let osweViewMode = "ALL";
let osweDeterminations = JSON.parse(localStorage.getItem("ceas_oswe_determinations") || "{}");

const CSU_CITED_OFFENSES = [
  {
    group: "Offenses Against Security",
    summary: "ID-wearing policy (minor/major), failure to comply or identify, unauthorized access to equipment/keys, trespassing, and alcohol policy violations.",
    items: [
      "Offenses Against Security — Violation of CSU ID-Wearing Policy (Minor)",
      "Offenses Against Security — Violation of CSU ID-Wearing Policy (Major)",
      "Offenses Against Security — Failure to Comply or Identify",
      "Offenses Against Security — Unauthorized Access to Computer and Equipment",
      "Offenses Against Security — Unauthorized Entry or Trespassing",
      "Offenses Against Security — Violation of CSU Alcohol Policy",
    ],
  },
  {
    group: "Controlled Substances & Weapons",
    summary: "Possession, use, or distribution of illegal drugs/controlled substances, and possession of firearms, bladed weapons, or dangerous devices.",
    items: [
      "Controlled Substances & Weapons — Unauthorized Possession/Use of Controlled Substances",
      "Controlled Substances & Weapons — Possession of Weapons or Dangerous Devices",
    ],
  },
  {
    group: "Computer Facilities & ICT Systems",
    summary: "Hacking/cracking, unauthorized file or account access, cyber-harassment/stalking, or network interference.",
    items: [
      "Computer Facilities & ICT — Unauthorized Use of Account/Password or File Access",
      "Computer Facilities & ICT — Cyber-Harassment, Threats, or Network Abuse",
    ],
  },
  {
    group: "Mental or Bodily Harm & Discrimination",
    summary: "Physical or verbal abuse, threats, intimidation, harassment, sexual misconduct, reckless endangerment, and intentional discrimination.",
    items: [
      "Mental or Bodily Harm — Physical/Verbal Abuse, Threats, or Reckless Action",
      "Mental or Bodily Harm — Harassment, Sexual Misconduct, or Stalking",
      "Discrimination — Intentional Discrimination",
    ],
  },
  {
    group: "Offenses Against Property",
    summary: "Misuse of university property/equipment, theft, unauthorized access to records, vandalism, and fire safety violations.",
    items: [
      "Offenses Against Property — Misuse or Damage of University Property",
      "Offenses Against Property — Theft or Possession of Stolen Property",
      "Offenses Against Property — Vandalism / Defacement",
      "Offenses Against Property — Fire Safety Violations / False Alarm",
    ],
  },
  {
    group: "Offenses Against Order & Other Listed Offenses",
    summary: "Dress code policy violations, disruption/obstruction of university activities, gambling, bribery, hazing (RA 8049), unauthorized use of CSU logo, and abuse of Student Conduct Code.",
    items: [
      "Offenses Against Order — Dress Code Policy Violation",
      "Offenses Against Order — Disruption or Obstruction of University Functions",
      "Other Listed Offenses — Gambling or Bribery",
      "Other Listed Offenses — Hazing and/or Abusive Affiliation (RA 8049)",
      "Other Listed Offenses — Abuse of University Code of Student Conduct",
    ],
  },
  {
    group: "Offenses Involving Dishonesty",
    summary: "Falsification of records or IDs, giving false statements, academic dishonesty/plagiarism, and tampering with official documents.",
    items: [
      "Offenses Involving Dishonesty — Falsification of Records / False ID / False Information",
      "Offenses Involving Dishonesty — Academic Dishonesty or Plagiarism",
      "Offenses Involving Dishonesty — Tampering with Official Documents",
    ],
  },
  {
    group: "Offenses Against Public Morals",
    summary: "Obscenity, disorderly/lewd/indecent conduct, breach of peace, and moral decadence on campus.",
    items: [
      "Offenses Against Public Morals — Obscenity",
      "Offenses Against Public Morals — Disorderly, Lewd, or Indecent Conduct",
      "Offenses Against Public Morals — Moral Decadence",
    ],
  },
];

const CSU_AREA_TAGS = [
  "Main Gate",
  "HERO Learning Commons",
  "CSU Gymnasium",
  "Masawa Hall",
  "PE Building",
  "Iwag",
  "Batok",
  "Kinaadman",
  "CAA",
  "Hiraya",
  "Hinang",
  "Villares",
  "Kalinaw",
  "Eco Hall",
  "Oval",
  "Green Gate",
  "Annex",
];

const EXTERNAL_CONTACTS = [
  {
    name: "City Disaster Risk Reduction Office",
    meta: "External partner • CDRRMO",
    short: "External partner • CDRRMO",
    phone: "0917-555-0142",
    seedMessages: [
      { dir: "out", text: "Good morning. This is the CSU Campus Safety desk. We are confirming the appropriate coordination contact for campus emergency support.", who: "Campus Safety • 9:04 AM" },
      { dir: "in", text: "Good morning. CDRRMO coordination desk here. Please include the incident reference, location, and callback details in any formal request.", who: "External partner • 9:12 AM" },
      { dir: "out", text: "Acknowledged. We will provide verified incident details through the approved channel when coordination is required.", who: "Campus Safety • 9:16 AM" },
    ],
  },
  {
    name: "Local Emergency Medical Service",
    meta: "Emergency service • EMS",
    short: "Emergency service • EMS",
    phone: "0917-555-0199",
    seedMessages: [
      { dir: "out", text: "CSU Campus Safety checking ambulance dispatch standby protocol for campus medical events.", who: "Campus Safety • 8:30 AM" },
    ],
  },
  {
    name: "Campus Facilities Contractor",
    meta: "Service provider • Facilities",
    short: "Service provider • Facilities",
    phone: "0917-555-0174",
    seedMessages: [
      { dir: "out", text: "Maintenance dispatch line verified for electrical and structural hazard reports.", who: "Campus Safety • Yesterday" },
    ],
  },
  {
    name: "University Security Partner",
    meta: "Security coordination",
    short: "Security coordination",
    phone: "0917-555-0118",
    seedMessages: [
      { dir: "out", text: "Perimeter gate security coordination active.", who: "Campus Safety • Yesterday" },
    ],
  },
];

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

function showToast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  setTimeout(() => t.classList.add("hidden"), 3000);
}

function formatRelativeOrDate(iso) {
  if (!iso) return "Just now";
  const d = new Date(iso);
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 2) return "Just now";
  if (diffMin < 60) return `${diffMin} min ago`;
  return (
    d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) +
    ", " +
    d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
  );
}

function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return (
    d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) +
    ", " +
    d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
  );
}

function statusBadge(status) {
  if (status === "Closed" || status === "OSWE resolved") {
    return `<span class="pill-badge pill-resolved">Resolved</span>`;
  }
  if (status === "Referred to OSWE") {
    return `<span class="pill-badge pill-referred">Referred to OSWE</span>`;
  }
  if (status === "Under OSWE review") {
    return `<span class="pill-badge pill-review">Under OSWE review</span>`;
  }
  if (status === "Under review" || status === "Verified") {
    return `<span class="pill-badge pill-review">${status}</span>`;
  }
  return `<span class="pill-badge pill-open">Open</span>`;
}

function togglePasswordVisibility(inputId, btn) {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  const isHidden = inp.type === "password";
  inp.type = isHidden ? "text" : "password";
  btn.setAttribute("aria-label", isHidden ? "Hide password" : "Show password");
}

function buildAreaTagOptions(locations) {
  const ordered = [];
  CSU_AREA_TAGS.forEach((tagName) => {
    const match = locations.find((l) => l.name.toLowerCase() === tagName.toLowerCase());
    if (match) {
      ordered.push(`<option value="${match.id}">${match.name}</option>`);
    }
  });
  return ordered.length
    ? ordered.join("")
    : locations.map((l) => `<option value="${l.id}">${l.name}</option>`).join("");
}

/* ==================== AUTH ==================== */
function setLoginRole(role) {
  loginRoleMode = role;
  const isStudent = role === "student";
  const isOcss = role === "ocss";
  const isOswe = role === "oswe";

  document.getElementById("role-btn-student").classList.toggle("active", isStudent);
  document.getElementById("role-btn-ocss").classList.toggle("active", isOcss);
  document.getElementById("role-btn-oswe").classList.toggle("active", isOswe);

  document.getElementById("login-sid-group").classList.toggle("hidden", !isStudent);
  document.getElementById("login-student-id").required = isStudent;
  document.getElementById("login-email-group").classList.toggle("hidden", isStudent);
  document.getElementById("login-email").required = !isStudent;

  document.getElementById("login-student-id").value = "";
  document.getElementById("login-email").value = isStudent
    ? ""
    : isOcss
    ? "admin@ceas-ocss.demo"
    : "oswe@carsu.edu.ph";
  document.getElementById("login-password").value = "";

  document.getElementById("reg-sid-group").classList.toggle("hidden", !isStudent);
  document.getElementById("reg-student-id").required = isStudent;
  document.getElementById("reg-email-group").classList.toggle("hidden", isStudent);
  document.getElementById("reg-email").required = !isStudent;

  document.getElementById("auth-eyebrow").textContent = isStudent
    ? "CAMPUS SAFETY COMPANION"
    : isOcss
    ? "AUTHORIZED PERSONNEL PORTAL"
    : "OFFICE OF STUDENT WELFARE & ENGAGEMENT";

  document.getElementById("auth-subtitle").textContent = isStudent
    ? "Log in with your Student ID number and password."
    : isOcss
    ? "Log in with your OCSS personnel account to continue."
    : "Log in with your OSWE staff account to review OCSS-referred reports.";

  if (isStudent) {
    document.getElementById("helper-title").textContent = "Variable Student ID & Password";
    document.getElementById("helper-line-1").textContent =
      "Use your registered Student ID and custom password, or click 'Create account' to register a new ID.";
    document.getElementById("helper-line-2").textContent = "Click here to auto-fill sample ID: 2023-01482";
  } else if (isOcss) {
    document.getElementById("helper-title").textContent = "OCSS Demo account";
    document.getElementById("helper-line-1").textContent = "admin@ceas-ocss.demo";
    document.getElementById("helper-line-2").textContent = "demo1234";
  } else {
    document.getElementById("helper-title").textContent = "OSWE Staff Demo account";
    document.getElementById("helper-line-1").textContent = "oswe@carsu.edu.ph";
    document.getElementById("helper-line-2").textContent = "demo1234";
  }

  document.getElementById("auth-error").classList.add("hidden");
}

function fillDemoCredentials() {
  if (loginRoleMode === "student") {
    document.getElementById("login-student-id").value = "2023-01482";
    document.getElementById("login-password").value = "demo1234";
  } else if (loginRoleMode === "ocss") {
    document.getElementById("login-email").value = "admin@ceas-ocss.demo";
    document.getElementById("login-password").value = "demo1234";
  } else {
    document.getElementById("login-email").value = "oswe@carsu.edu.ph";
    document.getElementById("login-password").value = "demo1234";
  }
}

function switchAuthTab(tab) {
  const isLogin = tab === "login";
  document.getElementById("login-form").classList.toggle("hidden", !isLogin);
  document.getElementById("register-form").classList.toggle("hidden", isLogin);
  document.getElementById("tab-login").classList.toggle("active", isLogin);
  document.getElementById("tab-register").classList.toggle("active", !isLogin);
  document.getElementById("auth-heading").textContent = isLogin ? "Welcome back" : "Create account";
  document.getElementById("auth-subtitle").textContent = isLogin
    ? loginRoleMode === "student"
      ? "Log in with your Student ID number and password."
      : loginRoleMode === "ocss"
      ? "Log in with your OCSS personnel account to continue."
      : "Log in with your OSWE staff account to review OCSS-referred reports."
    : loginRoleMode === "student"
    ? "Register your Student ID number and set your own password."
    : loginRoleMode === "ocss"
    ? "Register an OCSS personnel account."
    : "Register an OSWE staff account.";
  document.getElementById("auth-error").classList.add("hidden");
}

async function handleLogin(e) {
  e.preventDefault();
  document.getElementById("signout-banner").classList.add("hidden");
  try {
    const payload =
      loginRoleMode === "student"
        ? {
            login_type: "student",
            student_id: document.getElementById("login-student-id").value,
            password: document.getElementById("login-password").value,
          }
        : {
            login_type: loginRoleMode,
            email: document.getElementById("login-email").value,
            password: document.getElementById("login-password").value,
          };

    const data = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    await initApp(data.user);
  } catch (err) {
    const el = document.getElementById("auth-error");
    el.textContent = err.message;
    el.classList.remove("hidden");
  }
}

async function handleRegister(e) {
  e.preventDefault();
  document.getElementById("signout-banner").classList.add("hidden");
  try {
    const isStudent = loginRoleMode === "student";
    const data = await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: document.getElementById("reg-name").value,
        student_id: isStudent ? document.getElementById("reg-student-id").value : "",
        email: isStudent ? "" : document.getElementById("reg-email").value,
        password: document.getElementById("reg-password").value,
        role: isStudent ? "student_faculty" : loginRoleMode,
      }),
    });
    await initApp(data.user);
  } catch (err) {
    const el = document.getElementById("auth-error");
    el.textContent = err.message;
    el.classList.remove("hidden");
  }
}

async function handleLogout() {
  await api("/api/auth/logout", { method: "POST" });
  currentUser = null;
  document.getElementById("app-shell").classList.add("hidden");
  document.getElementById("student-shell").classList.add("hidden");
  document.getElementById("oswe-shell").classList.add("hidden");
  document.getElementById("auth-screen").classList.remove("hidden");
  document.getElementById("signout-banner").classList.remove("hidden");
  document.getElementById("login-password").value = "";
}

/* ==================== APP ROUTER ==================== */
async function initApp(user) {
  currentUser = user;
  document.getElementById("auth-screen").classList.add("hidden");

  if (user.role === "student_faculty") {
    document.getElementById("app-shell").classList.add("hidden");
    document.getElementById("oswe-shell").classList.add("hidden");
    document.getElementById("student-shell").classList.remove("hidden");
    const sidText = user.student_id ? ` • ${user.student_id}` : "";
    document.getElementById("stu-user-badge").textContent = `${user.name}${sidText}`;
    document.getElementById("stu-reporter-name").value = user.name || "";
    document.getElementById("stu-reporter-id").value = user.student_id || "";
    await loadStudentPortal();
  } else if (user.role === "oswe") {
    document.getElementById("app-shell").classList.add("hidden");
    document.getElementById("student-shell").classList.add("hidden");
    document.getElementById("oswe-shell").classList.remove("hidden");
    document.getElementById("oswe-user-badge").textContent = user.name || "OSWE Officer";
    document.getElementById("oswe-user-badge").classList.remove("hidden");
    document.getElementById("oswe-top-signin-btn").classList.add("hidden");
    document.getElementById("oswe-top-logout-btn").classList.remove("hidden");
    document.getElementById("oswe-referred-section").classList.remove("hidden");
    await loadOsweWorkspace();
  } else {
    document.getElementById("student-shell").classList.add("hidden");
    document.getElementById("oswe-shell").classList.add("hidden");
    document.getElementById("app-shell").classList.remove("hidden");
    const initials = (user.name || "SA")
      .split(" ")
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
    document.getElementById("sidebar-avatar").textContent = initials;
    document.getElementById("header-avatar").textContent = initials;
    document.getElementById("sidebar-user-name").textContent = user.name;
    document.getElementById("header-user-name").textContent = user.name;
    document.getElementById("greeting-name").textContent = user.name.split(" ")[0];
    await refreshAllData();
    navigate("dashboard");
  }
}

/* ==================== STUDENT / FACULTY DASHBOARD ==================== */
async function loadStudentPortal() {
  const [locations, incidents] = await Promise.all([api("/api/locations"), api("/api/incidents")]);
  allLocations = locations;
  allIncidents = incidents;

  const areaSelect = document.getElementById("stu-area-tag-select");
  areaSelect.innerHTML = buildAreaTagOptions(allLocations);
  detectBrowserGps();
  renderStudentHistory();
}

function selectStuCategory(btn) {
  document.querySelectorAll(".cat-tile").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  selectedStuCategory = btn.dataset.cat;
}

function detectBrowserGps() {
  if ("geolocation" in navigator) {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        currentGpsCoords = `${pos.coords.latitude.toFixed(4)}° N, ${pos.coords.longitude.toFixed(4)}° E`;
      },
      () => {}
    );
  }
}

function toggleGpsStatus() {
  const on = document.getElementById("stu-gps-toggle").checked;
  document.getElementById("gps-status-sub").textContent = on
    ? "Helps responders locate you faster"
    : "Location sharing paused";
}

async function handleStudentSubmitReport(e) {
  e.preventDefault();
  const areaSelect = document.getElementById("stu-area-tag-select");
  const areaTagName = areaSelect.options[areaSelect.selectedIndex]?.text || "Campus";
  const areaIdentifier = document.getElementById("stu-area-input").value.trim();
  const gpsOn = document.getElementById("stu-gps-toggle").checked;
  const desc = document.getElementById("stu-details").value.trim();
  const repName = document.getElementById("stu-reporter-name").value.trim();
  const repId = document.getElementById("stu-reporter-id").value.trim();

  const created = await api("/api/incidents", {
    method: "POST",
    body: JSON.stringify({
      title: `${selectedStuCategory} — ${areaTagName}`,
      category: selectedStuCategory,
      location_id: areaSelect.value,
      reporter_name: repName,
      reporter_student_id: repId,
      room: areaIdentifier,
      gps: gpsOn ? currentGpsCoords : "",
      description: desc,
      status: "Under review",
    }),
  });

  document.getElementById("confirm-summary-text").textContent =
    `${selectedStuCategory} report at ${areaTagName}${areaIdentifier ? ` (${areaIdentifier})` : ""} has been received by CEAS-OCSS.`;
  document.getElementById("confirm-ref-id").textContent = `Reference ID: ${created.case_code}`;
  document.getElementById("confirm-reporter-line").textContent = `Reporter: ${repName} (ID: ${repId})`;
  document.getElementById("confirm-status-line").textContent = `Status: ${created.status} • Priority dispatch`;

  document.getElementById("stu-report-card").classList.add("hidden");
  document.getElementById("stu-confirm-card").classList.remove("hidden");
  document.getElementById("stu-area-input").value = "";
  document.getElementById("stu-details").value = "";

  allIncidents = await api("/api/incidents");
  renderStudentHistory();
}

function trackSubmittedReport() {
  resetStudentReportForm();
  scrollToStudentHistory();
}

function resetStudentReportForm() {
  document.getElementById("stu-confirm-card").classList.add("hidden");
  document.getElementById("stu-report-card").classList.remove("hidden");
}

function scrollToStudentHistory() {
  document.getElementById("stu-activity-col").scrollIntoView({ behavior: "smooth" });
}

function renderStudentHistory() {
  const box = document.getElementById("stu-history-list");
  box.innerHTML = allIncidents.length
    ? allIncidents
        .map((r) => {
          const areaTag = r.campus_locations?.name || "Campus";
          const firstSegment = (r.description || "").split("•")[0]?.trim();
          const areaPart = firstSegment && !firstSegment.startsWith("Reporter:") ? firstSegment : "Campus area";
          const repName = r.reporter_name || currentUser?.name || "Student";
          const repSid = r.reporter_student_id || currentUser?.student_id || "N/A";
          return `
            <div class="stu-report-item-card">
              <div>
                <div class="stu-report-title">${r.category} &bull; ${areaTag}</div>
                <div class="stu-report-sub">${areaPart} &bull; ${formatRelativeOrDate(r.reported_at)}</div>
                <span class="sid-tag">${repName} &bull; ID: ${repSid}</span>
              </div>
              ${statusBadge(r.status)}
            </div>`;
        })
        .join("")
    : `<div class="stu-report-item-card"><div class="stu-report-sub">No reports submitted yet.</div></div>`;
}

/* ==================== OCSS DESKTOP WORKSPACE ==================== */
async function refreshAllData() {
  const [incidents, locations, referrals, logs] = await Promise.all([
    api("/api/incidents"),
    api("/api/locations"),
    api("/api/referrals"),
    api("/api/audit-logs"),
  ]);
  allIncidents = incidents;
  allLocations = locations;
  allReferrals = referrals;
  allAuditLogs = logs;

  document.getElementById("modal-inc-location").innerHTML = buildAreaTagOptions(allLocations);

  document.getElementById("msg-incident-select").innerHTML = allIncidents.length
    ? allIncidents.map((i) => `<option value="${i.id}">${i.case_code} — ${i.title}</option>`).join("")
    : `<option value="">General coordination</option>`;

  renderDashboard();
  renderIncidentsTable();
  renderReportsView();
  renderMessagesView();
  renderMapView();
}

function navigate(view) {
  const titles = {
    dashboard: "Dashboard",
    incidents: "Incidents",
    reports: "Data reports",
    messages: "External messages",
    map: "Incident map",
    settings: "Settings",
  };
  document.getElementById("crumb-current").textContent = titles[view] || "Dashboard";
  document.querySelectorAll(".view-section").forEach((el) => el.classList.add("hidden"));
  document.getElementById(`view-${view}`).classList.remove("hidden");
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === view);
  });
}

function openFilteredIncidents(statusFilter, searchQuery = "") {
  navigate("incidents");
  const filterEl = document.getElementById("inc-status-filter");
  const searchEl = document.getElementById("inc-search");
  if (filterEl) filterEl.value = statusFilter;
  if (searchEl) searchEl.value = searchQuery;
  renderIncidentsTable();
}

function openResponseTimeModal() {
  const resolved = allIncidents.filter((i) => i.status === "Closed" || i.status === "OSWE resolved");
  const times = resolved.map((r) => Number(r.response_time_min)).filter((n) => n > 0);
  const avgTime = times.length ? (times.reduce((a, b) => a + b, 0) / times.length).toFixed(1) : "6.4";

  document.getElementById("rt-modal-subtitle").textContent =
    `Average response time: ${avgTime} min across ${resolved.length} resolved incident(s)`;

  document.getElementById("rt-breakdown-body").innerHTML = resolved.length
    ? resolved
        .map((r) => {
          const mins = Number(r.response_time_min) > 0 ? `${Number(r.response_time_min).toFixed(1)} min` : "Recorded";
          return `
            <tr>
              <td><strong>${r.case_code}</strong></td>
              <td>${r.title}</td>
              <td>${formatDate(r.reported_at)}</td>
              <td>${formatDate(r.closed_at || r.reported_at)}</td>
              <td><strong>${mins}</strong></td>
            </tr>`;
        })
        .join("")
    : `<tr><td colspan="5" style="color:var(--muted)">No resolved incidents with recorded response times yet.</td></tr>`;

  document.getElementById("response-time-modal").classList.remove("hidden");
}

function closeResponseTimeModal() {
  document.getElementById("response-time-modal").classList.add("hidden");
}

function renderDashboard() {
  const total = allIncidents.length;
  const resolved = allIncidents.filter((i) => i.status === "Closed" || i.status === "OSWE resolved");
  const open = allIncidents.filter((i) => i.status !== "Closed" && i.status !== "OSWE resolved");
  const followUp = allIncidents.filter((i) => i.status === "Under review" || i.status === "Pending").length;
  const rate = total ? ((resolved.length / total) * 100).toFixed(1) : "0.0";

  const times = resolved.map((r) => Number(r.response_time_min)).filter((n) => n > 0);
  const avgTime = times.length ? (times.reduce((a, b) => a + b, 0) / times.length).toFixed(1) : "6.4";

  document.getElementById("dash-kpis").innerHTML = `
    <div class="kpi-card kpi-clickable" onclick="openFilteredIncidents('ALL')" title="View all recorded incidents">
      <div class="kpi-top"><span>Total incidents recorded</span><span class="kpi-icon-box">&#9888;</span></div>
      <div class="kpi-val">${total}</div>
      <div class="kpi-foot"><span class="green">&#8593; Live</span> campus incident register</div>
      <span class="kpi-action-hint">View all incidents &rarr;</span>
    </div>
    <div class="kpi-card kpi-clickable" onclick="openFilteredIncidents('RESOLVED_ALL')" title="View resolved incidents">
      <div class="kpi-top"><span>Successfully resolved</span><span class="kpi-icon-box">&#10003;</span></div>
      <div class="kpi-val">${resolved.length}</div>
      <div class="kpi-foot"><span class="green">${rate}%</span> resolution rate</div>
      <span class="kpi-action-hint">View resolved list &rarr;</span>
    </div>
    <div class="kpi-card kpi-clickable" onclick="openResponseTimeModal()" title="View response time breakdown">
      <div class="kpi-top"><span>Average response time</span><span class="kpi-icon-box">&#9201;</span></div>
      <div class="kpi-val">${avgTime} <small>min</small></div>
      <div class="kpi-foot"><span class="green">&#10003; Active</span> response tracking</div>
      <span class="kpi-action-hint">View response times &rarr;</span>
    </div>
    <div class="kpi-card kpi-clickable" onclick="openFilteredIncidents('OPEN_ACTIVE')" title="View open incidents">
      <div class="kpi-top"><span>Open incidents</span><span class="kpi-icon-box">&#128276;</span></div>
      <div class="kpi-val">${String(open.length).padStart(2, "0")}</div>
      <div class="kpi-foot"><span class="amber">${followUp} require follow-up</span></div>
      <span class="kpi-action-hint">View open cases &rarr;</span>
    </div>
  `;

  document.getElementById("recent-resolved-body").innerHTML = resolved.length
    ? resolved
        .slice(0, 5)
        .map(
          (r) => `
          <tr>
            <td><strong>${r.case_code}</strong></td>
            <td>${r.title}</td>
            <td>${r.campus_locations?.name || "-"}</td>
            <td>${formatDate(r.closed_at || r.reported_at)}</td>
            <td>${statusBadge(r.status)}</td>
          </tr>`
        )
        .join("")
    : `<tr><td colspan="5" style="color:var(--muted)">No resolved incidents yet. Mark a case Resolved to see it here.</td></tr>`;

  document.getElementById("response-activity-list").innerHTML = allAuditLogs.length
    ? allAuditLogs
        .slice(0, 4)
        .map((l) => {
          const icon = l.action.includes("resolved") ? "&#10003;" : l.action.includes("message") ? "&#9993;" : "&#9888;";
          return `
            <div class="activity-item">
              <div class="act-icon">${icon}</div>
              <div>
                <div class="act-title">${l.action}</div>
                <div class="act-desc">${l.details || l.target_ref}</div>
                <div class="act-time">${formatDate(l.created_at)}</div>
              </div>
            </div>`;
        })
        .join("")
    : `<p class="panel-sub">No recent activity logged yet.</p>`;
}

function renderReportsCharts() {
  const periodEl = document.getElementById("chart-period");
  const period = Number(periodEl ? periodEl.value : 6);
  const resolvedTotal = allIncidents.filter((i) => i.status === "Closed" || i.status === "OSWE resolved").length;
  const allMonths = [
    { m: "Jun", rep: 14, res: 11 },
    { m: "Jul", rep: 21, res: 17 },
    { m: "Aug", rep: 18, res: 15 },
    { m: "Sep", rep: 28, res: 23 },
    { m: "Oct", rep: 23, res: 20 },
    { m: "Nov", rep: Math.max(allIncidents.length, 1), res: resolvedTotal },
  ];
  const slice = allMonths.slice(-period);
  const maxVal = Math.max(...slice.map((s) => s.rep), 1);

  document.getElementById("bar-chart-wrap").innerHTML = slice
    .map((s) => {
      const hRep = Math.max(10, Math.round((s.rep / maxVal) * 140));
      const hRes = Math.max(s.res > 0 ? 10 : 4, Math.round((s.res / maxVal) * 140));
      return `
        <div class="bar-group" title="${s.m}: ${s.rep} reported, ${s.res} resolved">
          <div class="bars-pair">
            <div class="bar coral" style="height:${hRep}px"></div>
            <div class="bar navy" style="height:${hRes}px"></div>
          </div>
          <div class="bar-label">${s.m}</div>
        </div>`;
    })
    .join("");

  const cats = [
    { name: "Medical", color: "#c84b4b" },
    { name: "Safety / security", color: "#dfa3a0" },
    { name: "Facilities", color: "#e5b85c" },
    { name: "Fire / hazard", color: "#5e9c88" },
    { name: "Other", color: "#e5e2dc" },
  ];
  const total = allIncidents.length;
  const counts = cats.map((c) => ({
    ...c,
    count: allIncidents.filter((i) => (i.category || "Other").toLowerCase() === c.name.toLowerCase()).length,
  }));

  let acc = 0;
  const stops = total
    ? counts
        .map((c) => {
          const pct = (c.count / total) * 100;
          const seg = `${c.color} ${acc}% ${acc + pct}%`;
          acc += pct;
          return seg;
        })
        .join(",")
    : "#c84b4b 0% 34%, #dfa3a0 34% 59%, #e5b85c 59% 78%, #5e9c88 78% 91%, #e5e2dc 91% 100%";

  document.getElementById("donut-chart-wrap").innerHTML = `
    <div class="donut-ring" style="background: conic-gradient(${stops})">
      <div class="donut-hole">
        <strong>${total}</strong>
        <span>INCIDENTS</span>
      </div>
    </div>
    <div class="donut-legend">
      ${counts
        .map((c) => {
          const pct = total ? Math.round((c.count / total) * 100) : 0;
          return `
            <div class="donut-row" style="cursor:pointer;" onclick="openFilteredIncidents('ALL', '${c.name}')" title="Filter ${c.name} incidents (${c.count})">
              <span class="donut-row-left"><i class="dot" style="background:${c.color}"></i> ${c.name} <span style="color:var(--muted);font-size:0.76rem">(${c.count})</span></span>
              <strong>${pct}%</strong>
            </div>`;
        })
        .join("")}
    </div>`;
}

function renderIncidentsTable() {
  const q = (document.getElementById("inc-search").value || "").toLowerCase();
  const st = document.getElementById("inc-status-filter").value;

  const filtered = allIncidents.filter((r) => {
    const matchText =
      r.case_code.toLowerCase().includes(q) ||
      r.title.toLowerCase().includes(q) ||
      (r.reporter_name || "").toLowerCase().includes(q) ||
      (r.reporter_student_id || "").toLowerCase().includes(q) ||
      (r.category || "").toLowerCase().includes(q) ||
      (r.description || "").toLowerCase().includes(q) ||
      (r.campus_locations?.name || "").toLowerCase().includes(q);

    let matchStatus = false;
    if (st === "ALL") {
      matchStatus = true;
    } else if (st === "OPEN_ACTIVE") {
      matchStatus = r.status !== "Closed" && r.status !== "OSWE resolved";
    } else if (st === "RESOLVED_ALL") {
      matchStatus = r.status === "Closed" || r.status === "OSWE resolved";
    } else {
      matchStatus = r.status === st;
    }

    return matchText && matchStatus;
  });

  document.getElementById("incidents-register-body").innerHTML = filtered.length
    ? filtered
        .map(
          (r) => `
          <tr>
            <td><strong>${r.case_code}</strong></td>
            <td>
              <strong>${r.reporter_name || "Campus User"}</strong>
              <div><span class="sid-tag">ID: ${r.reporter_student_id || "N/A"}</span></div>
            </td>
            <td>
              <strong>${r.title}</strong>
              ${r.description ? `<div style="font-size:0.76rem;color:var(--muted);margin-top:2px">${r.description}</div>` : ""}
            </td>
            <td>${r.campus_locations?.name || "-"}</td>
            <td>${formatDate(r.reported_at)}</td>
            <td>${statusBadge(r.status)}</td>
            <td>
              <select class="select-sm" onchange="updateIncidentStatus(${r.id}, this.value)">
                <option value="Under review" ${r.status === "Under review" ? "selected" : ""}>Under review</option>
                <option value="Pending" ${r.status === "Pending" ? "selected" : ""}>Open</option>
                <option value="Verified" ${r.status === "Verified" ? "selected" : ""}>Verified</option>
                <option value="Referred to OSWE" ${r.status === "Referred to OSWE" || r.status === "Under OSWE review" ? "selected" : ""}>Refer to OSWE</option>
                <option value="Closed" ${r.status === "Closed" || r.status === "OSWE resolved" ? "selected" : ""}>Resolved</option>
              </select>
            </td>
          </tr>`
        )
        .join("")
    : `<tr><td colspan="7" style="color:var(--muted)">No matching incident records found.</td></tr>`;
}

async function updateIncidentStatus(id, status) {
  try {
    await api(`/api/incidents/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    showToast(status === "Referred to OSWE" ? "Incident forwarded to OSWE Conduct Portal" : "Incident status updated");
  } catch (err) {
    showToast("Error: " + err.message);
  }
  await refreshAllData();
}

function renderReportsView() {
  const total = allIncidents.length;
  const resolved = allIncidents.filter((i) => i.status === "Closed" || i.status === "OSWE resolved");
  const inProgress = allIncidents.filter((i) => ["Under review", "Verified", "Referred to OSWE", "Under OSWE review"].includes(i.status));
  const pending = allIncidents.filter((i) => i.status === "Pending");
  const rate = total ? ((resolved.length / total) * 100).toFixed(1) : "0.0";

  const times = resolved.map((r) => Number(r.response_time_min)).filter((n) => n > 0);
  const avgTime = times.length ? (times.reduce((a, b) => a + b, 0) / times.length).toFixed(1) : "6.4";

  const freq = {};
  allIncidents.forEach((i) => {
    const c = i.category || "Medical";
    freq[c] = (freq[c] || 0) + 1;
  });
  const topCat = Object.entries(freq).sort((a, b) => b[1] - a[1])[0] || ["Medical", 0];
  const topPct = total ? Math.round((topCat[1] / total) * 100) : 0;

  document.getElementById("reports-kpis").innerHTML = `
    <div class="kpi-card">
      <div class="kpi-top"><span>Cases received</span></div>
      <div class="kpi-val">${total}</div>
      <div class="kpi-foot">Total reports logged during the selected period.</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-top"><span>Cases resolved</span></div>
      <div class="kpi-val">${resolved.length} <span class="kpi-inline-pct">${rate}%</span></div>
      <div class="kpi-foot">Incidents recorded as closed after response and follow-up.</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-top"><span>Average response time</span></div>
      <div class="kpi-val">${avgTime} min</div>
      <div class="kpi-foot">Average time between report submission and resolution.</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-top"><span>Still in progress</span></div>
      <div class="kpi-val">${inProgress.length}</div>
      <div class="kpi-foot">Cases requiring further action or OSWE review.</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-top"><span>Pending verification</span></div>
      <div class="kpi-val">${pending.length}</div>
      <div class="kpi-foot">Reports awaiting review or additional information.</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-top"><span>Most reported category</span></div>
      <div class="kpi-val" style="font-size:1.55rem">${topCat[0]}</div>
      <div class="kpi-foot">${topPct}% of recorded cases in this dataset.</div>
    </div>
  `;

  renderReportsCharts();

  const share = (n) => (total ? `${((n / total) * 100).toFixed(1)}%` : "0%");
  document.getElementById("resolution-summary-body").innerHTML = `
    <tr><td><strong>Resolved &amp; Closed</strong></td><td>${resolved.length}</td><td>${share(resolved.length)}</td><td>Completed</td></tr>
    <tr><td><strong>Under Review / Referred to OSWE</strong></td><td>${inProgress.length}</td><td>${share(inProgress.length)}</td><td>Active monitoring</td></tr>
    <tr><td><strong>Open / Pending</strong></td><td>${pending.length}</td><td>${share(pending.length)}</td><td>Awaiting responder action</td></tr>
  `;
}

function renderMessagesView() {
  document.getElementById("external-contacts-list").innerHTML = EXTERNAL_CONTACTS.map(
    (c, idx) => `
      <button type="button" class="contact-card ${idx === activeContactIdx ? "active" : ""}" onclick="selectContact(${idx})">
        <strong>${c.name}</strong>
        <span>${c.short}</span>
      </button>`
  ).join("");

  const contact = EXTERNAL_CONTACTS[activeContactIdx];
  document.getElementById("active-contact-name").textContent = contact.name;
  document.getElementById("active-contact-meta").textContent = contact.meta;

  const liveForContact = allReferrals
    .filter((r) => (r.external_office || "").toLowerCase().includes(contact.name.split(" ")[0].toLowerCase()) || activeContactIdx === 0)
    .map((r) => ({
      dir: "out",
      text: `${r.incidents?.case_code ? `[${r.incidents.case_code}] ` : ""}${r.message_body}`,
      who: `Campus Safety (${r.channel}) • ${formatDate(r.sent_at)}`,
    }));

  const thread = [...contact.seedMessages, ...liveForContact];
  document.getElementById("chat-messages-box").innerHTML = thread
    .map(
      (m) => `
        <div class="msg-bubble ${m.dir === "out" ? "msg-out" : "msg-in"}">
          <div>${m.text}</div>
          <div class="msg-meta">${m.who}</div>
        </div>`
    )
    .join("");
}

function selectContact(idx) {
  activeContactIdx = idx;
  renderMessagesView();
}

async function handleSendMessage(e) {
  e.preventDefault();
  const input = document.getElementById("chat-input");
  const text = input.value.trim();
  if (!text) return;

  const contact = EXTERNAL_CONTACTS[activeContactIdx];
  const incId = document.getElementById("msg-incident-select").value;
  await api("/api/referrals", {
    method: "POST",
    body: JSON.stringify({
      incident_id: incId || null,
      external_office: contact.name,
      contact_number: contact.phone,
      channel: "SMS",
      message_body: text,
    }),
  });
  input.value = "";
  showToast(`Message dispatched to ${contact.name}`);
  await refreshAllData();
}

function renderMapView() {
  const coords = [
    { top: "36%", left: "34%" },
    { top: "64%", left: "58%" },
    { top: "82%", left: "38%" },
    { top: "28%", left: "66%" },
    { top: "54%", left: "24%" },
    { top: "48%", left: "75%" },
  ];
  const pinsHtml = allLocations
    .slice(0, 6)
    .map((loc, idx) => {
      const locInc = allIncidents.filter((i) => i.location_id === loc.id);
      const hasOpen = locInc.some((i) => i.status !== "Closed");
      const color = hasOpen ? (locInc.some((i) => i.category === "Facilities") ? "#d99b26" : "#c84b4b") : "#227948";
      const pos = coords[idx % coords.length];
      return `<div class="map-pin" style="top:${pos.top};left:${pos.left};background:${color}" title="${loc.name}: ${locInc.length} reports"></div>`;
    })
    .join("");

  document.getElementById("campus-map-pins").innerHTML = `<div class="campus-road-loop"></div>${pinsHtml}`;

  document.getElementById("location-summary-list").innerHTML = allLocations
    .map((loc) => {
      const locInc = allIncidents.filter((i) => i.location_id === loc.id);
      const resCount = locInc.filter((i) => i.status === "Closed").length;
      return `
        <div class="loc-row">
          <div class="loc-pin-badge">&#128205;</div>
          <div>
            <strong style="font-size:0.9rem;color:var(--navy)">${loc.name}</strong>
            <div class="panel-sub">${locInc.length} reports &bull; ${resCount} resolved</div>
          </div>
        </div>`;
    })
    .join("");
}

function openIncidentModal() {
  document.getElementById("incident-modal").classList.remove("hidden");
}

function closeIncidentModal() {
  document.getElementById("incident-modal").classList.add("hidden");
}

async function handleCreateIncident(e) {
  e.preventDefault();
  try {
    await api("/api/incidents", {
      method: "POST",
      body: JSON.stringify({
        title: document.getElementById("modal-inc-title").value,
        reporter_name: document.getElementById("modal-inc-rep-name").value,
        reporter_student_id: document.getElementById("modal-inc-rep-sid").value,
        category: document.getElementById("modal-inc-category").value,
        location_id: document.getElementById("modal-inc-location").value,
        status: document.getElementById("modal-inc-status").value,
        description: document.getElementById("modal-inc-desc").value,
      }),
    });
    e.target.reset();
    closeIncidentModal();
    showToast("New incident logged");
    await refreshAllData();
  } catch (err) {
    showToast("Error: " + err.message);
  }
}

function handleSaveSettings(e) {
  e.preventDefault();
  showToast("Workspace preferences saved");
}

/* ==================== OSWE PORTAL & REFERRED QUEUE FUNCTIONS ==================== */
function openOswePortal() {
  document.getElementById("auth-screen").classList.add("hidden");
  document.getElementById("oswe-shell").classList.remove("hidden");
  document.getElementById("oswe-user-badge").classList.add("hidden");
  document.getElementById("oswe-top-signin-btn").classList.remove("hidden");
  document.getElementById("oswe-top-logout-btn").classList.add("hidden");
  document.getElementById("oswe-referred-section").classList.add("hidden");
  populateOsweOffenseCatalog();
}

function goToOsweSignIn() {
  document.getElementById("oswe-shell").classList.add("hidden");
  document.getElementById("auth-screen").classList.remove("hidden");
  setLoginRole("oswe");
  switchAuthTab("login");
}

function populateOsweOffenseCatalog() {
  const catalogEl = document.getElementById("oswe-offense-catalog");
  if (catalogEl) {
    catalogEl.innerHTML = CSU_CITED_OFFENSES.map(
      (cat) => `
        <div class="oswe-offense-card" onclick="filterOsweByOffense('${cat.group.split(" ")[0]}')" title="Click to filter reports classified under ${cat.group}">
          <strong>${cat.group}</strong>
          <p>${cat.summary}</p>
        </div>`
    ).join("");
  }

  const selectEl = document.getElementById("oswe-modal-offense-select");
  if (selectEl) {
    selectEl.innerHTML =
      `<option value="">— Pending OSWE Determination —</option>` +
      CSU_CITED_OFFENSES.map(
        (cat) =>
          `<optgroup label="${cat.group}">` +
          cat.items.map((item) => `<option value="${item}">${item}</option>`).join("") +
          `</optgroup>`
      ).join("");
  }
}

function toggleHandbookDrawer(forceState) {
  const box = document.getElementById("oswe-handbook-box");
  if (typeof forceState === "boolean") {
    box.classList.toggle("hidden", !forceState);
  } else {
    box.classList.toggle("hidden");
  }
  document.getElementById("oswe-card-offense").classList.toggle("oswe-active-card", !box.classList.contains("hidden"));
}

function filterOsweByOffense(keyword) {
  const searchEl = document.getElementById("oswe-search");
  if (searchEl) {
    searchEl.value = keyword;
  }
  renderOsweFeed();
  document.getElementById("oswe-referred-section").scrollIntoView({ behavior: "smooth" });
}

function selectOsweMode(mode) {
  osweViewMode = mode;
  document.getElementById("oswe-card-intake").classList.toggle("oswe-active-card", mode === "ALL");
  document.getElementById("oswe-card-followup").classList.toggle("oswe-active-card", mode === "FOLLOWUP");

  const statusFilter = document.getElementById("oswe-status-filter");
  const searchEl = document.getElementById("oswe-search");
  const pillEl = document.getElementById("oswe-active-filter-pill");

  if (mode === "FOLLOWUP") {
    if (statusFilter) statusFilter.value = "ALL";
    if (pillEl) pillEl.textContent = "Pending OSWE review & follow-up";
  } else {
    if (statusFilter) statusFilter.value = "ALL";
    if (searchEl) searchEl.value = "";
    if (pillEl) pillEl.textContent = "All OCSS referrals";
  }

  renderOsweFeed();
  document.getElementById("oswe-referred-section").scrollIntoView({ behavior: "smooth" });
}

async function loadOsweWorkspace() {
  populateOsweOffenseCatalog();
  allIncidents = await api("/api/incidents");

  const totalCount = allIncidents.length;
  const classifiedCount = allIncidents.filter((r) => Boolean(osweDeterminations[r.id]?.offense)).length;
  const followUpCount = allIncidents.filter((r) => r.status !== "OSWE resolved").length;

  document.getElementById("oswe-referred-count").textContent = totalCount;
  document.getElementById("oswe-stat-intake").textContent = totalCount;
  document.getElementById("oswe-stat-classified").textContent = `${classifiedCount}/${totalCount}`;
  document.getElementById("oswe-stat-followup").textContent = followUpCount;

  renderOsweFeed();
}

function renderOsweFeed() {
  const q = (document.getElementById("oswe-search").value || "").toLowerCase();
  const st = document.getElementById("oswe-status-filter").value;

  const filtered = allIncidents.filter((r) => {
    const det = osweDeterminations[r.id] || {};
    const matchText =
      r.case_code.toLowerCase().includes(q) ||
      r.title.toLowerCase().includes(q) ||
      (r.reporter_name || "").toLowerCase().includes(q) ||
      (r.reporter_student_id || "").toLowerCase().includes(q) ||
      (r.description || "").toLowerCase().includes(q) ||
      (r.campus_locations?.name || "").toLowerCase().includes(q) ||
      (det.offense || "").toLowerCase().includes(q) ||
      (det.action || "").toLowerCase().includes(q);

    const matchStatus = st === "ALL" || r.status === st;
    const matchMode = osweViewMode !== "FOLLOWUP" || r.status !== "OSWE resolved";

    return matchText && matchStatus && matchMode;
  });

  document.getElementById("oswe-activity-list").innerHTML = filtered.length
    ? filtered
        .map((r) => {
          const det = osweDeterminations[r.id] || {};
          const icon = r.status === "OSWE resolved" ? "&#10003;" : det.offense ? "&#9878;" : "&#9888;";
          const offenseBadge = det.offense
            ? `<span class="offense-pill">Cited Offense: ${det.offense}</span>`
            : `<span class="offense-pill unassigned">Cited Offense: Pending OSWE determination</span>`;
          const actionLine = det.action
            ? `<div class="act-time" style="margin-top:4px;color:var(--navy);font-weight:600;">Follow-up: ${det.action}${det.notes ? ` &bull; "${det.notes}"` : ""}</div>`
            : "";

          return `
            <div class="oswe-activity-row">
              <div class="oswe-act-left">
                <div class="act-icon">${icon}</div>
                <div>
                  <div class="act-title">
                    <strong>${r.case_code}</strong> &bull; ${r.title}
                    <span class="sid-tag" style="margin-left:6px;">${r.reporter_name || "Student"} (${r.reporter_student_id || "N/A"})</span>
                  </div>
                  <div class="act-desc">
                    Location: <strong>${r.campus_locations?.name || "Campus"}</strong>
                    ${r.description ? ` &bull; ${r.description}` : ""}
                  </div>
                  <div>${offenseBadge}</div>
                  ${actionLine}
                  <div class="act-time">Reported ${formatDate(r.reported_at)}</div>
                </div>
              </div>
              <div class="oswe-act-right">
                ${statusBadge(r.status)}
                <button type="button" class="btn-white btn-xs" onclick="openOsweClassifyModal(${r.id})">
                  Classify / Follow-up
                </button>
              </div>
            </div>`;
        })
        .join("")
    : `<p class="panel-sub" style="padding:12px 0;">No OCSS-referred conduct reports match the current filter.</p>`;
}

function openOsweClassifyModal(id) {
  const inc = allIncidents.find((i) => i.id === id);
  if (!inc) return;

  populateOsweOffenseCatalog();
  const det = osweDeterminations[id] || {};

  document.getElementById("oswe-modal-inc-id").value = id;
  document.getElementById("oswe-modal-case-title").textContent = `${inc.case_code} — ${inc.title}`;
  document.getElementById("oswe-modal-student-sub").textContent =
    `Student: ${inc.reporter_name || "Unidentified"} (ID: ${inc.reporter_student_id || "N/A"}) • Location: ${inc.campus_locations?.name || "Campus"}`;

  document.getElementById("oswe-modal-offense-select").value = det.offense || "";
  document.getElementById("oswe-modal-status-select").value = inc.status || "Referred to OSWE";
  document.getElementById("oswe-modal-action-select").value = det.action || "Pending initial assessment";
  document.getElementById("oswe-modal-notes").value = det.notes || "";

  document.getElementById("oswe-classify-modal").classList.remove("hidden");
}

function closeOsweClassifyModal() {
  document.getElementById("oswe-classify-modal").classList.add("hidden");
}

async function handleSaveOsweDetermination(e) {
  e.preventDefault();
  const id = Number(document.getElementById("oswe-modal-inc-id").value);
  const offense = document.getElementById("oswe-modal-offense-select").value;
  const status = document.getElementById("oswe-modal-status-select").value;
  const action = document.getElementById("oswe-modal-action-select").value;
  const notes = document.getElementById("oswe-modal-notes").value.trim();

  osweDeterminations[id] = { offense, action, notes };
  localStorage.setItem("ceas_oswe_determinations", JSON.stringify(osweDeterminations));

  try {
    await api(`/api/incidents/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    showToast("OSWE cited offense & follow-up saved");
  } catch (err) {
    showToast("Error: " + err.message);
  }

  closeOsweClassifyModal();
  await loadOsweWorkspace();
}

/* ==================== BOOTSTRAP ==================== */
(async () => {
  try {
    const { user } = await api("/api/auth/me");
    if (user) await initApp(user);
  } catch {}
})();