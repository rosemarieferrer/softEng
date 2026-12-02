# CEAS-OCSS — CARSU Emergency Alert System

**CEAS-OCSS** is a unified, web-based campus safety, emergency dispatch, and student conduct referral platform built for **Caraga State University (CSU) – Main Campus** (Ampayon, Butuan City, Philippines). It connects students, faculty, security personnel, and student welfare officers in real time to streamline incident reporting, response tracking, external agency coordination, and Student Handbook due-process workflows.

---

## Key Features

### 1. Unified Role-Based Authentication Portal
* Single entry point supporting three distinct operational roles: **Student / Faculty**, **OCSS Personnel**, and **OSWE**.
* Institutional ID authentication (**Student / Employee ID**) for campus reporters and credential-based access for OCSS/OSWE staff.
* Secure session state handling, password visibility toggles, and instant role-based view routing.

### 2. Student & Faculty Companion Portal
* **One-Tap Category Selection:** Report incidents across four primary classifications—`Safety / security`, `Facilities`, `Fire / hazard`, and `Others`.
* **Smart Campus Location Tagging:** Select from 16 official CSU campus area tags (e.g., *Oval*, *Kinaadman*, *Hiraya*, *Hinang*, *Kalinaw*, *Batok*, *Main Gate*, *Green Gate*), specify room/landmark details, and toggle live campus GPS coordinates.
* **Live Activity & Case Tracking:** Generates a unique tracking ID (`CSU-XXX`) upon submission and displays real-time status updates (`Under review`, `Verified`, `Resolved`, `Referred to OSWE`).

### 3. OCSS Desktop Command Workspace
* **Real-Time Overview Dashboard:** Displays live KPIs (*Total incidents recorded*, *Successfully resolved*, *Average response time*, *Open incidents*), a real-time **Response activity** audit feed, and a **Recently resolved incidents** table.
* **Incident Records Register:** Search, filter, verify, resolve, log manual walk-in/radio reports (`+ Log incident`), or forward conduct cases to OSWE with built-in referral guardrails.
* **Data Reports & Analytics:** Interactive monthly volume/resolution bar charts, category distribution donut charts, and outcome summaries.
* **External Partner Coordination:** Direct dispatch messaging channel linked to incident case IDs for **CDRRMO**, **Bureau of Fire Protection (BFP)**, **Butuan City Police Office (BCPO)**, and **CSU University Health Services (UHS)**.
* **Interactive Incident Map:** Campus zone overlay plotting active and resolved reports by location frequency.

### 4. OSWE Conduct Intake & Review Portal
* **Centralized Referral Queue:** Tracks all conduct-related incidents forwarded by OCSS security personnel.
* **CSU Code of Student Conduct Quick-Reference:** Built-in reference catalog (*Sec. 1.1 Disruption of Peace & Order*, *Sec. 1.2 Campus Safety & Security Breach*, *Sec. 1.3 Damage to University Property*, *Sec. 1.6 Prohibited Substances & Contraband*).
* **Classify / Follow-Up Workflow:** Enables OSWE officers to assign cited handbook provisions, record follow-up actions (counseling, conferences, or referral to the Committee on Student Discipline), and uphold student due process.

---

## Tech Stack
* **Frontend:** HTML5, CSS3 (Responsive Grid & Flexbox), Vanilla JavaScript (ES6+)
* **Backend & Database:** Supabase (PostgreSQL REST API & Real-Time Persistence)
* **Version Control:** Git & GitHub Desktop

---

## Project Structure

```text
CEAS-OCSS/
├── index.html              # Unified SPA shell (Auth, Student, OCSS, and OSWE portals)
├── static/
│   ├── css/
│   │   └── style.css       # Responsive layout, theme variables, and portal styling
│   └── js/
│       └── app.js          # Authentication, Supabase API integration, KPI logic, and UI rendering
└── README.md               # Project documentation

Developed for the Office of Campus Safety and Security (OCSS) and the Office of Student Welfare and Engagement (OSWE) at Caraga State University, College of Computing and Information Sciences (CCIS).
