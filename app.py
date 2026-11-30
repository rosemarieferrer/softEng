import csv
import io
import os
import re
from datetime import datetime, timezone
from functools import wraps
from dotenv import load_dotenv
from flask import Flask, Response, jsonify, render_template, request, session
from supabase import Client, create_client
from werkzeug.security import check_password_hash, generate_password_hash

load_dotenv()

app = Flask(__name__)
app.secret_key = os.getenv("FLASK_SECRET_KEY", "ceas-super-secret-key-change-me")
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
if os.getenv("VERCEL") == "1":
    app.config["SESSION_COOKIE_SECURE"] = True

SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_KEY = os.getenv("SUPABASE_KEY", "")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise RuntimeError("Missing SUPABASE_URL or SUPABASE_KEY environment variables.")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

OSWE_STATUSES = ("Referred to OSWE", "Under OSWE review", "OSWE resolved")


@app.errorhandler(Exception)
def handle_exception(e):
    if request.path.startswith("/api/"):
        return jsonify({"error": str(e)}), 500
    raise e


def student_id_to_internal_email(student_id: str) -> str:
    """Normalizes any Student ID (e.g. 2023-01482) into a unique internal auth key."""
    cleaned = re.sub(r"[^a-zA-Z0-9._-]", "", (student_id or "").strip().lower())
    return f"{cleaned}@student.carsu.local"


def parse_user_identity(full_name_raw, email=""):
    """Extracts clean name and Student ID from stored full name ('Juan Dela Cruz [2023-01482]')."""
    raw = (full_name_raw or "").strip()
    m = re.match(r"^(.*?)\s*\[([^\]]+)\]$", raw)
    if m:
        return m.group(1).strip(), m.group(2).strip()
    if email.endswith("@student.carsu.local"):
        return raw, email.split("@")[0].upper()
    if email in ("student@carsu.edu.ph", "student@ceas.demo"):
        return (raw or "Juan Dela Cruz"), "2023-01482"
    return raw, ""


def ensure_demo_users():
    """Seeds default OCSS, OSWE, and sample Student ID accounts."""
    demo_accounts = [
        ("Safety Administrator", "admin@ceas-ocss.demo", "demo1234", "ocss"),
        ("Safety Administrator", "ocss@ceas.demo", "demo1234", "ocss"),
        ("OSWE Conduct Officer", "oswe@carsu.edu.ph", "demo1234", "oswe"),
        (
            "Juan Dela Cruz [2023-01482]",
            student_id_to_internal_email("2023-01482"),
            "demo1234",
            "student_faculty",
        ),
    ]
    for full_name, email, pw, role in demo_accounts:
        exists = supabase.table("users").select("id").eq("email", email).execute().data
        if not exists:
            supabase.table("users").insert(
                {
                    "full_name": full_name,
                    "email": email,
                    "password_hash": generate_password_hash(pw),
                    "role": role,
                }
            ).execute()


def ensure_default_locations():
    """Seeds default campus buildings if table is empty."""
    existing = supabase.table("campus_locations").select("id").limit(1).execute().data
    if not existing:
        defaults = [
            {"name": "Main Library", "zone": "Academic Core", "is_active": True},
            {"name": "Admin Building", "zone": "Central Administration", "is_active": True},
            {"name": "East Gate", "zone": "Perimeter Access", "is_active": True},
            {"name": "Science Building", "zone": "Academic Core", "is_active": True},
            {"name": "Laboratory", "zone": "Science Complex", "is_active": True},
            {"name": "Gymnasium", "zone": "Sports Complex", "is_active": True},
        ]
        supabase.table("campus_locations").insert(defaults).execute()


def log_audit(action, target_ref, details=""):
    user = session.get("user")
    supabase.table("audit_logs").insert(
        {
            "actor_id": user["id"] if user else None,
            "actor_role": user["role"] if user else "system",
            "action": action,
            "target_ref": target_ref,
            "details": details,
        }
    ).execute()


def role_required(*allowed_roles):
    def decorator(f):
        @wraps(f)
        def wrapped(*args, **kwargs):
            user = session.get("user")
            if not user:
                return jsonify({"error": "Unauthorized"}), 401
            if allowed_roles and user["role"] not in allowed_roles:
                return jsonify({"error": "Forbidden for your role"}), 403
            return f(*args, **kwargs)

        return wrapped

    return decorator


# ==================== VIEWS & HEALTH ====================


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "service": "CEAS-OCSS"})


# ==================== AUTH ====================


@app.route("/api/auth/me", methods=["GET"])
def auth_me():
    return jsonify({"user": session.get("user")})


@app.route("/api/auth/login", methods=["POST"])
def auth_login():
    ensure_demo_users()
    ensure_default_locations()
    data = request.get_json() or {}
    login_type = data.get("login_type", "student")
    password = data.get("password") or ""

    if login_type == "student":
        student_id = (data.get("student_id") or "").strip()
        if not student_id or not password:
            return jsonify({"error": "Student ID number and password are required."}), 400
        lookup_email = student_id_to_internal_email(student_id)
        res = supabase.table("users").select("*").eq("email", lookup_email).limit(1).execute()
        if not res.data or not check_password_hash(res.data[0]["password_hash"], password):
            return jsonify({"error": "Invalid Student ID number or password."}), 401
    else:
        email = (data.get("email") or "").strip().lower()
        if not email or not password:
            return jsonify({"error": "Email address and password are required."}), 400
        res = supabase.table("users").select("*").eq("email", email).limit(1).execute()
        if not res.data or not check_password_hash(res.data[0]["password_hash"], password):
            return jsonify({"error": "Invalid email or password."}), 401

    u = res.data[0]
    clean_name, parsed_sid = parse_user_identity(u["full_name"], u["email"])
    session["user"] = {
        "id": u["id"],
        "name": clean_name,
        "student_id": parsed_sid,
        "email": u["email"],
        "role": u["role"],
    }
    return jsonify({"user": session["user"]})


@app.route("/api/auth/register", methods=["POST"])
def auth_register():
    ensure_default_locations()
    data = request.get_json() or {}
    full_name = (data.get("name") or "").strip()
    student_id = (data.get("student_id") or "").strip()
    password = data.get("password") or ""
    role = data.get("role", "student_faculty")

    if role not in ("student_faculty", "ocss", "oswe"):
        return jsonify({"error": "Invalid role."}), 400
    if not full_name or len(password) < 6:
        return jsonify({"error": "Full name and a password (min 6 characters) are required."}), 400

    if role == "student_faculty":
        if not student_id:
            return jsonify({"error": "Student ID number is required."}), 400
        auth_email = student_id_to_internal_email(student_id)
        if supabase.table("users").select("id").eq("email", auth_email).execute().data:
            return jsonify({"error": f"Student ID '{student_id}' is already registered. Please log in."}), 409
    else:
        auth_email = (data.get("email") or "").strip().lower()
        if not auth_email:
            return jsonify({"error": "Personnel email address is required."}), 400
        if supabase.table("users").select("id").eq("email", auth_email).execute().data:
            return jsonify({"error": "Email already registered."}), 409

    stored_name = f"{full_name} [{student_id}]" if student_id else full_name
    res = (
        supabase.table("users")
        .insert(
            {
                "full_name": stored_name,
                "email": auth_email,
                "password_hash": generate_password_hash(password),
                "role": role,
            }
        )
        .execute()
    )
    u = res.data[0]
    session["user"] = {
        "id": u["id"],
        "name": full_name,
        "student_id": student_id,
        "email": u["email"],
        "role": u["role"],
    }
    return jsonify({"user": session["user"]}), 201


@app.route("/api/auth/logout", methods=["POST"])
def auth_logout():
    session.pop("user", None)
    return jsonify({"ok": True})


# ==================== CAMPUS LOCATIONS ====================


@app.route("/api/locations", methods=["GET"])
@role_required("student_faculty", "ocss", "oswe")
def get_locations():
    ensure_default_locations()
    res = (
        supabase.table("campus_locations")
        .select("*")
        .eq("is_active", True)
        .order("name")
        .execute()
    )
    return jsonify(res.data)


# ==================== INCIDENTS ====================


@app.route("/api/incidents", methods=["GET"])
@role_required("student_faculty", "ocss", "oswe")
def get_incidents():
    user = session["user"]
    query = (
        supabase.table("incidents")
        .select("*, campus_locations(name, zone), users:reporter_id(full_name, email)")
        .order("reported_at", desc=True)
    )
    if user["role"] == "student_faculty":
        query = query.eq("reporter_id", user["id"])
    elif user["role"] == "oswe":
        # Only reports explicitly forwarded/referred by OCSS appear in OSWE
        query = query.in_("status", list(OSWE_STATUSES))

    rows = query.execute().data

    for r in rows:
        u_obj = r.get("users") or {}
        rep_name, rep_sid = parse_user_identity(u_obj.get("full_name"), u_obj.get("email", ""))
        desc = r.get("description") or ""
        m = re.search(r"Reporter:\s*([^(]+)\(([^)]+)\)", desc)
        if m:
            rep_name = m.group(1).strip()
            rep_sid = m.group(2).strip()
        r["reporter_name"] = rep_name or "Campus Reporter"
        r["reporter_student_id"] = rep_sid or "N/A"

    return jsonify(rows)


@app.route("/api/incidents", methods=["POST"])
@role_required("student_faculty", "ocss")
def create_incident():
    user = session["user"]
    data = request.get_json() or {}
    title = (data.get("title") or "").strip()
    category = (data.get("category") or "Other").strip()
    location_id = data.get("location_id")
    room = (data.get("room") or "").strip()
    gps = (data.get("gps") or "").strip()
    description = (data.get("description") or "").strip()
    status = data.get("status", "Under review")
    rep_name = (data.get("reporter_name") or user.get("name") or "").strip()
    rep_sid = (data.get("reporter_student_id") or user.get("student_id") or "").strip()

    if not location_id:
        return jsonify({"error": "Campus building location is required."}), 400
    if not title:
        title = f"{category} report"

    meta_parts = []
    if room:
        meta_parts.append(room)
    if rep_name:
        meta_parts.append(f"Reporter: {rep_name} ({rep_sid or 'N/A'})")
    if gps:
        meta_parts.append(f"GPS: {gps}")
    if description:
        meta_parts.append(description)
    full_desc = " • ".join(meta_parts)

    latest = supabase.table("incidents").select("id").order("id", desc=True).limit(1).execute().data
    next_num = (latest[0]["id"] + 1) if latest else 1
    case_code = f"CSU-{next_num:03d}"

    now_iso = datetime.now(timezone.utc).isoformat()
    payload = {
        "case_code": case_code,
        "reporter_id": user["id"],
        "location_id": int(location_id),
        "title": title,
        "category": category,
        "description": full_desc,
        "status": status,
    }
    if status == "Closed":
        payload["closed_at"] = now_iso
        payload["response_time_min"] = 5.0

    created = supabase.table("incidents").insert(payload).execute().data[0]
    created["reporter_name"] = rep_name
    created["reporter_student_id"] = rep_sid

    who_tag = f"{rep_name} ({rep_sid})" if rep_sid else rep_name
    log_audit("Incident report received", case_code, f"{category} by {who_tag} • {room or 'Campus'}")
    return jsonify(created), 201


@app.route("/api/incidents/<int:incident_id>/status", methods=["PATCH"])
@role_required("ocss", "oswe")
def update_incident_status(incident_id):
    data = request.get_json() or {}
    new_status = data.get("status")
    allowed_statuses = (
        "Pending",
        "Verified",
        "Under review",
        "Sanctioned",
        "Closed",
        "Referred to OSWE",
        "Under OSWE review",
        "OSWE resolved",
    )
    if new_status not in allowed_statuses:
        return jsonify({"error": "Invalid status."}), 400

    existing = supabase.table("incidents").select("*").eq("id", incident_id).limit(1).execute().data
    if not existing:
        return jsonify({"error": "Incident not found."}), 404

    now_dt = datetime.now(timezone.utc)
    update_data = {"status": new_status}
    if new_status in ("Verified", "Referred to OSWE"):
        update_data["verified_at"] = now_dt.isoformat()
    elif new_status in ("Closed", "OSWE resolved"):
        update_data["closed_at"] = now_dt.isoformat()
        if data.get("response_time_min") is not None:
            update_data["response_time_min"] = float(data["response_time_min"])
        elif existing[0].get("reported_at"):
            reported_dt = datetime.fromisoformat(existing[0]["reported_at"].replace("Z", "+00:00"))
            mins = round((now_dt - reported_dt).total_seconds() / 60, 1)
            update_data["response_time_min"] = max(mins, 1.0)

    updated = supabase.table("incidents").update(update_data).eq("id", incident_id).execute().data[0]
    if new_status == "Referred to OSWE":
        action_label = f"Incident {updated['case_code']} referred to OSWE"
    elif new_status in ("Closed", "OSWE resolved"):
        action_label = f"Incident {updated['case_code']} marked resolved"
    else:
        action_label = f"Incident {updated['case_code']} updated to {new_status}"

    log_audit(action_label, updated["case_code"], f"{updated['title']} • Status: {new_status}")
    return jsonify(updated)


# ==================== EXTERNAL REFERRALS & MESSAGES ====================


@app.route("/api/referrals", methods=["GET"])
@role_required("ocss")
def get_referrals():
    res = (
        supabase.table("referrals")
        .select("*, incidents(case_code, title)")
        .order("sent_at", desc=True)
        .execute()
    )
    return jsonify(res.data)


@app.route("/api/referrals", methods=["POST"])
@role_required("ocss")
def send_referral():
    data = request.get_json() or {}
    incident_id = data.get("incident_id")
    external_office = (data.get("external_office") or "").strip()
    contact_number = (data.get("contact_number") or "").strip()
    message_body = (data.get("message_body") or "").strip()
    channel = data.get("channel", "SMS")

    if not external_office or not message_body:
        return jsonify({"error": "External office and message are required."}), 400

    inc_id = int(incident_id) if incident_id else None
    case_ref = "GENERAL"
    if inc_id:
        inc = supabase.table("incidents").select("case_code").eq("id", inc_id).limit(1).execute().data
        case_ref = inc[0]["case_code"] if inc else f"INC-{inc_id}"
    else:
        latest_inc = supabase.table("incidents").select("id,case_code").order("id", desc=True).limit(1).execute().data
        if latest_inc:
            inc_id = latest_inc[0]["id"]
            case_ref = latest_inc[0]["case_code"]

    payload = {
        "sent_by": session["user"]["id"],
        "external_office": external_office,
        "contact_number": contact_number,
        "message_body": message_body,
        "channel": channel,
        "delivery_status": "Sent",
    }
    if inc_id:
        payload["incident_id"] = inc_id

    created = supabase.table("referrals").insert(payload).execute().data[0]
    log_audit("External message sent", case_ref, f"{external_office} notified via {channel}.")
    return jsonify(created), 201


# ==================== AUDIT LOGS & CSV EXPORT ====================


@app.route("/api/audit-logs", methods=["GET"])
@role_required("ocss", "oswe")
def get_audit_logs():
    res = (
        supabase.table("audit_logs")
        .select("*")
        .order("created_at", desc=True)
        .limit(20)
        .execute()
    )
    return jsonify(res.data)


@app.route("/api/reports/export", methods=["GET"])
@role_required("ocss")
def export_csv():
    rows = (
        supabase.table("incidents")
        .select("case_code,title,category,status,response_time_min,reported_at,closed_at,users:reporter_id(full_name,email)")
        .order("reported_at", desc=True)
        .execute()
        .data
    )
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        ["Case ID", "Student / Reporter", "Student ID", "Title", "Category", "Status", "Response Time (min)", "Reported At", "Closed At"]
    )
    for r in rows:
        u_obj = r.get("users") or {}
        rep_name, rep_sid = parse_user_identity(u_obj.get("full_name"), u_obj.get("email", ""))
        writer.writerow(
            [
                r.get("case_code") or "",
                rep_name,
                rep_sid,
                r.get("title") or "",
                r.get("category") or "",
                r.get("status") or "",
                r.get("response_time_min") or "",
                r.get("reported_at") or "",
                r.get("closed_at") or "",
            ]
        )
    return Response(
        output.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=ceas_ocss_incident_report.csv"},
    )


if __name__ == "__main__":
    app.run(debug=True, port=5000)