let currentUser = null;
let allIncidents = [];
let allLocations = [];
let allReferrals = [];
let allAuditLogs = [];
let activeContactIdx = 0;
let loginRoleMode = "student";
let selectedStuCategory = "Medical";
let currentGpsCoords = "8.9554° N, 125.5978° E";

const BUILDING_ROOMS = {
  "Main Library": ["2nd Floor Reading Area", "1st Floor Circulation Desk", "Computer Section", "Main Entrance"],
  "Admin Building": ["Registrar Lobby", "2nd Floor Cashier", "Main Hallway", "Front Steps"],
  "Administration Building": ["Main Lobby", "Registrar Office", "2nd Floor Hallway"],
  "East Gate": ["Guardhouse Checkpoint", "Pedestrian Turnstile", "Parking Area"],
  "Science Building": ["Room 104", "Room 204 Lecture Hall", "Chemistry Wing", "1st Floor Corridor"],
  "Laboratory": ["Biology Lab 1", "Physics Lab", "Chemical Storage"],
  "Gymnasium": ["Main Court", "Bleachers Area", "Entrance Lobby"],
};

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

  const bSelect = document.getElementById("stu-building-select");
  bSelect.innerHTML = allLocations.map((l) => `<option value="${l.id}">${l.name}</option>`).join("");
  updateRoomOptions();
  detectBrowserGps();
  renderStudentHistory();
}

function selectStuCategory(btn) {
  document.querySelectorAll(".cat-tile").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  selectedStuCategory = btn.dataset.cat;
}

function updateRoomOptions() {
  const bSelect = document.getElementById("stu-building-select");
  const buildingName = bSelect.options[bSelect.selectedIndex]?.text || "Main Library";
  const rooms = BUILDING_ROOMS[buildingName] || ["Main Lobby", "2nd Floor Corridor", "Outdoor Area"];
  document.getElementById("stu-room-select").innerHTML = rooms.map((r) => `<option>${r}</option>`).join("");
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
  const bSelect = document.getElementById("stu-building-select");
  const buildingName = bSelect.options[bSelect.selectedIndex]?.text || "Campus";
  const room = document.getElementById("stu-room-select").value;
  const gpsOn = document.getElementById("stu-gps-toggle").checked;
  const desc = document.getElementById("stu-details").value.trim();
  const repName = document.getElementById("stu-reporter-name").value.trim();
  const repId = document.getElementById("stu-reporter-id").value.trim();

  const created = await api("/api/incidents", {
    method: "POST",
    body: JSON.stringify({
      title: `${selectedStuCategory} — ${buildingName}`,
      category: selectedStuCategory,
      location_id: bSelect.value,
      reporter_name: repName,
      reporter_student_id: repId,
      room: room,
      gps: gpsOn ? currentGpsCoords : "",
      description: desc,
      status: "Under review",
    }),
  });

  document.getElementById("confirm-summary-text").textContent =
    `${selectedStuCategory} report at ${buildingName} (${room}) has been received by CEAS-OCSS.`;
  document.getElementById("confirm-ref-id").textContent = `Reference ID: ${created.case_code}`;
  document.getElementById("confirm-reporter-line").textContent = `Reporter: ${repName} (ID: ${repId})`;
  document.getElementById("confirm-status-line").textContent = `Status: ${created.status} • Priority dispatch`;

  document.getElementById("stu-report-card").classList.add("hidden");
  document.getElementById("stu-confirm-card").classList.remove("hidden");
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
          const building = r.campus_locations?.name || "Campus";
          const firstSegment = (r.description || "").split("•")[0]?.trim();
          const roomPart = firstSegment && !firstSegment.startsWith("Reporter:") ? firstSegment : "Campus area";
          const repName = r.reporter_name || currentUser?.name || "Student";
          const repSid = r.reporter_student_id || currentUser?.student_id || "N/A";
          return `
            <div class="stu-report-item-card">
              <div>
                <div class="stu-report-title">${r.category} &bull; ${building}</div>
                <div class="stu-report-sub">${roomPart} &bull; ${formatRelativeOrDate(r.reported_at)}</div>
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

  document.getElementById("modal-inc-location").innerHTML = allLocations
    .map((l) => `<option value="${l.id}">${l.name}</option>`)
    .join("");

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

function renderDashboard() {
  const total = allIncidents.length;
  const resolved = allIncidents.filter((i) => i.status === "Closed" || i.status === "OSWE resolved");
  const open = allIncidents.filter((i) => i.status !== "Closed" && i.status !== "OSWE resolved");
  const followUp = allIncidents.filter((i) => i.status === "Under review" || i.status === "Pending").length;
  const rate = total ? ((resolved.length / total) * 100).toFixed(1) : "0.0";

  const times = resolved.map((r) => Number(r.response_time_min)).filter((n) => n > 0);
  const avgTime = times.length ? (times.reduce((a, b) => a + b, 0) / times.length).toFixed(1) : "6.4";

  document.getElementById("dash-kpis").innerHTML = `
    <div class="kpi-card">
      <div class="kpi-top"><span>Total incidents recorded</span><span class="kpi-icon-box">&#9888;</span></div>
      <div class="kpi-val">${total}</div>
      <div class="kpi-foot"><span class="green">&#8593; Live</span> campus incident register</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-top"><span>Successfully resolved</span><span class="kpi-icon-box">&#10003;</span></div>
      <div class="kpi-val">${resolved.length}</div>
      <div class="kpi-foot"><span class="green">${rate}%</span> resolution rate</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-top"><span>Average response time</span><span class="kpi-icon-box">&#9201;</span></div>
      <div class="kpi-val">${avgTime} <small>min</small></div>
      <div class="kpi-foot"><span class="green">&#10003; Active</span> response tracking</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-top"><span>Open incidents</span><span class="kpi-icon-box">&#128276;</span></div>
      <div class="kpi-val">${String(open.length).padStart(2, "0")}</div>
      <div class="kpi-foot"><span class="amber">${followUp} require follow-up</span></div>
    </div>
  `;

  renderDashboardCharts();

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

function renderDashboardCharts() {
  const period = Number(document.getElementById("chart-period").value || 6);
  const allMonths = [
    { m: "Jun", rep: 14, res: 11 },
    { m: "Jul", rep: 21, res: 17 },
    { m: "Aug", rep: 18, res: 15 },
    { m: "Sep", rep: 28, res: 23 },
    { m: "Oct", rep: 23, res: 20 },
    { m: "Nov", rep: Math.max(33, allIncidents.length), res: Math.max(29, allIncidents.filter((i) => i.status === "Closed").length) },
  ];
  const slice = allMonths.slice(-period);
  const maxVal = Math.max(...slice.map((s) => s.rep), 1);

  document.getElementById("bar-chart-wrap").innerHTML = slice
    .map((s) => {
      const hRep = Math.round((s.rep / maxVal) * 145);
      const hRes = Math.round((s.res / maxVal) * 145);
      return `
        <div class="bar-group">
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
            <div class="donut-row">
              <span class="donut-row-left"><i class="dot" style="background:${c.color}"></i> ${c.name}</span>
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
    const matchStatus = st === "ALL" || r.status === st;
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
}

function goToOsweSignIn() {
  document.getElementById("oswe-shell").classList.add("hidden");
  document.getElementById("auth-screen").classList.remove("hidden");
  setLoginRole("oswe");
  switchAuthTab("login");
}

function toggleHandbookDrawer() {
  document.getElementById("oswe-handbook-box").classList.toggle("hidden");
}

async function loadOsweWorkspace() {
  allIncidents = await api("/api/incidents");
  document.getElementById("oswe-referred-count").textContent = allIncidents.length;
  renderOsweTable();
}

function renderOsweTable() {
  const q = (document.getElementById("oswe-search").value || "").toLowerCase();
  const st = document.getElementById("oswe-status-filter").value;

  const filtered = allIncidents.filter((r) => {
    const matchText =
      r.case_code.toLowerCase().includes(q) ||
      r.title.toLowerCase().includes(q) ||
      (r.reporter_name || "").toLowerCase().includes(q) ||
      (r.reporter_student_id || "").toLowerCase().includes(q) ||
      (r.campus_locations?.name || "").toLowerCase().includes(q);
    const matchStatus = st === "ALL" || r.status === st;
    return matchText && matchStatus;
  });

  document.getElementById("oswe-register-body").innerHTML = filtered.length
    ? filtered
        .map(
          (r) => `
          <tr>
            <td><strong>${r.case_code}</strong></td>
            <td>
              <strong>${r.reporter_name || "Unidentified Student"}</strong>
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
              <select class="select-sm" onchange="updateOsweReviewStatus(${r.id}, this.value)">
                <option value="Referred to OSWE" ${r.status === "Referred to OSWE" ? "selected" : ""}>Newly referred</option>
                <option value="Under OSWE review" ${r.status === "Under OSWE review" ? "selected" : ""}>Under OSWE review</option>
                <option value="OSWE resolved" ${r.status === "OSWE resolved" ? "selected" : ""}>Review completed</option>
              </select>
            </td>
          </tr>`
        )
        .join("")
    : `<tr><td colspan="7" style="color:var(--muted)">No OCSS-referred conduct reports in the queue yet.</td></tr>`;
}

async function updateOsweReviewStatus(id, status) {
  try {
    await api(`/api/incidents/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    showToast("OSWE review status updated");
  } catch (err) {
    showToast("Error: " + err.message);
  }
  await loadOsweWorkspace();
}

/* ==================== BOOTSTRAP ==================== */
(async () => {
  try {
    const { user } = await api("/api/auth/me");
    if (user) await initApp(user);
  } catch {}
})();