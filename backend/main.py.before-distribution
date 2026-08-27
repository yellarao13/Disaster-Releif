import base64
import hashlib
import hmac
import json
import logging
import os
import secrets
import smtplib
import sqlite3
import time
from datetime import datetime, timezone
from email.message import EmailMessage
from pathlib import Path

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, EmailStr
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")
logging.getLogger("uvicorn.access").disabled = True
DB_PATH = BASE_DIR / "disaster_relief.db"
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

app = FastAPI(title="DisasterRelief API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:5174", "http://127.0.0.1:5174"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ADMIN_USERNAME = os.getenv("DISASTERRELIEF_ADMIN_USERNAME", os.getenv("DISASTERRELIEF_ADMIN_USERNAME", "admin"))
ADMIN_PASSWORD = os.getenv("DISASTERRELIEF_ADMIN_PASSWORD", os.getenv("DISASTERRELIEF_ADMIN_PASSWORD", ""))
OTP_MINUTES = 10


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = db()
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            username TEXT NOT NULL UNIQUE,
            email TEXT NOT NULL UNIQUE,
            phone TEXT NOT NULL UNIQUE,
            role TEXT NOT NULL CHECK(role IN ('Field Worker','Coordinator')),
            password_hash TEXT NOT NULL,
            active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            last_login TEXT,
            last_logout TEXT
        );
        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS otp_requests (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            purpose TEXT NOT NULL,
            email TEXT NOT NULL,
            code_hash TEXT NOT NULL,
            payload TEXT,
            expires_at INTEGER NOT NULL,
            used INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS reports (
            id TEXT PRIMARY KEY,
            area TEXT NOT NULL,
            severity TEXT NOT NULL,
            reason TEXT NOT NULL,
            population INTEGER NOT NULL,
            food INTEGER NOT NULL,
            water INTEGER NOT NULL,
            medical INTEGER NOT NULL,
            score INTEGER NOT NULL,
            time TEXT NOT NULL,
            lat REAL NOT NULL,
            lng REAL NOT NULL,
            emergency_type TEXT NOT NULL,
            description TEXT,
            submitted_by INTEGER NOT NULL,
            photo_path TEXT
        );
        CREATE TABLE IF NOT EXISTS resources (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            category TEXT NOT NULL,
            item_name TEXT NOT NULL,
            quantity REAL NOT NULL,
            unit TEXT NOT NULL,
            location TEXT NOT NULL,
            created_by INTEGER NOT NULL,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            role TEXT,
            title TEXT NOT NULL,
            body TEXT NOT NULL,
            created_at TEXT NOT NULL,
            read INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sender_id INTEGER NOT NULL,
            sender_role TEXT NOT NULL,
            recipient_id INTEGER,
            recipient_role TEXT,
            body TEXT NOT NULL,
            created_at TEXT NOT NULL,
            read INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            actor_username TEXT NOT NULL,
            actor_role TEXT NOT NULL,
            action TEXT NOT NULL,
            details TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        """
    )
    conn.commit()
    conn.close()


init_db()


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 220_000)
    return base64.urlsafe_b64encode(salt).decode() + "$" + base64.urlsafe_b64encode(digest).decode()


def verify_password(password: str, stored: str) -> bool:
    try:
        salt_b64, digest_b64 = stored.split("$", 1)
        salt = base64.urlsafe_b64decode(salt_b64.encode())
        expected = base64.urlsafe_b64decode(digest_b64.encode())
        actual = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 220_000)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def valid_password(password: str) -> bool:
    return (
        8 <= len(password) <= 15
        and any(c.isupper() for c in password)
        and any(c.islower() for c in password)
        and any(c.isdigit() for c in password)
        and any(not c.isalnum() for c in password)
    )


def create_session(user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    conn = db()
    conn.execute("INSERT INTO sessions(token,user_id,created_at) VALUES(?,?,?)", (token, user_id, now_iso()))
    conn.commit()
    conn.close()
    return token


def current_user(authorization: str | None):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Authentication required")
    token = authorization.split(" ", 1)[1]
    conn = db()
    row = conn.execute(
        "SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND u.active=1", (token,)
    ).fetchone()
    conn.close()
    if not row:
        raise HTTPException(401, "Session expired. Please login again.")
    return dict(row), token


def require_admin(authorization: str | None):
    if not authorization or not authorization.startswith("Admin "):
        raise HTTPException(401, "Administrator authentication required")
    token = authorization.split(" ", 1)[1]
    if not ADMIN_PASSWORD or not token:
        raise HTTPException(401, "Administrator session is invalid")
    conn = db()
    row = conn.execute("SELECT created_at FROM sessions WHERE token=? AND user_id=0", (token,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(401, "Administrator session expired")
    return {"id": 0, "username": ADMIN_USERNAME, "role": "Admin", "name": ADMIN_USERNAME, "email": "", "phone": ""}, token


def audit(username, role, action, details=""):
    timestamp = datetime.now().astimezone().strftime("%Y-%m-%d %H:%M:%S")
    conn = db()
    conn.execute(
        "INSERT INTO audit_logs(actor_username,actor_role,action,details,created_at) VALUES(?,?,?,?,?)",
        (username, role, action, "", timestamp),
    )
    conn.commit()
    conn.close()
    print(f"[{timestamp}] USERNAME: {username} | TYPE: {role} | ACTION: {action}", flush=True)




def send_email(to_email: str, subject: str, body: str):
    host = os.getenv("DISASTERRELIEF_SMTP_HOST", os.getenv("DISASTERRELIEF_SMTP_HOST"))
    port = int(os.getenv("DISASTERRELIEF_SMTP_PORT", os.getenv("DISASTERRELIEF_SMTP_PORT", "587")))
    username = os.getenv("DISASTERRELIEF_SMTP_USERNAME", os.getenv("DISASTERRELIEF_SMTP_USERNAME"))
    password = os.getenv("DISASTERRELIEF_SMTP_PASSWORD", os.getenv("DISASTERRELIEF_SMTP_PASSWORD"))
    sender_email = os.getenv("DISASTERRELIEF_FROM_EMAIL", os.getenv("DISASTERRELIEF_FROM_EMAIL", username or "no-reply@disasterrelief.local"))
    sender = f"DisasterRelief Team <{sender_email}>"
    if not host:
        return False
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = sender
    msg["To"] = to_email
    msg.set_content(body)
    with smtplib.SMTP(host, port, timeout=20) as server:
        server.starttls()
        if username and password:
            server.login(username, password)
        server.send_message(msg)
    return True


def issue_otp(purpose: str, email: str, payload=None):
    code = f"{secrets.randbelow(1_000_000):06d}"
    expires = int(time.time()) + OTP_MINUTES * 60
    conn = db()
    conn.execute("UPDATE otp_requests SET used=1 WHERE email=? AND purpose=? AND used=0", (email, purpose))
    conn.execute(
        "INSERT INTO otp_requests(purpose,email,code_hash,payload,expires_at) VALUES(?,?,?,?,?)",
        (purpose, email.lower().strip(), hashlib.sha256(code.encode()).hexdigest(), json.dumps(payload or {}), expires),
    )
    conn.commit()
    conn.close()
    subject = "DisasterRelief verification code"
    body = (
        "Dear User!\n\n"
        f"Your DisasterRelief portal verification code is: {code}\n\n"
        f"This code expires in {OTP_MINUTES} minutes.\n"
        "DO NOT SHARE THIS OTP WITH ANYONE.\n"
        "DisasterRelief Team"
    )
    sent = False
    try:
        sent = send_email(email, subject, body)
    except Exception:
        sent = False
    if not sent:
        raise HTTPException(503, "Email delivery is not configured on this server.")
    return {"sent": True, "message": "Verification code sent to your email."}


class AdminLogin(BaseModel):
    username: str
    password: str


class LoginIn(BaseModel):
    role: str
    identifier: str
    password: str


class SignupRequest(BaseModel):
    name: str
    username: str
    email: EmailStr
    phone: str
    role: str
    password: str


class OtpVerify(BaseModel):
    email: EmailStr
    otp: str


class ForgotRequest(BaseModel):
    email: EmailStr


class ResetPassword(BaseModel):
    email: EmailStr
    otp: str
    new_password: str


class ProfileUpdate(BaseModel):
    name: str
    username: str
    email: EmailStr
    phone: str


class ResourceIn(BaseModel):
    category: str
    item_name: str
    quantity: float = Field(..., ge=0)
    unit: str
    location: str


class MessageIn(BaseModel):
    recipient_id: int | None = None
    recipient_role: str | None = None
    body: str = Field(..., min_length=1, max_length=2000)


class ReportIn(BaseModel):
    area: str
    people_affected: int = Field(..., ge=1)
    food: int = Field(0, ge=0)
    water: int = Field(0, ge=0)
    medical: int = Field(0, ge=0)
    emergency_type: str = "Other"
    description: str = ""
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    photo_data: str | None = None


@app.get("/health")
def health():
    return {"status": "ok", "service": "DisasterRelief"}


@app.post("/auth/admin/login")
def admin_login(data: AdminLogin):
    if not ADMIN_PASSWORD:
        raise HTTPException(500, "Administrator password is not configured on the server.")
    if data.username != ADMIN_USERNAME or not hmac.compare_digest(data.password, ADMIN_PASSWORD):
        raise HTTPException(401, "Invalid administrator credentials")
    token = secrets.token_urlsafe(32)
    conn = db()
    conn.execute("INSERT OR REPLACE INTO sessions(token,user_id,created_at) VALUES(?,?,?)", (token, 0, now_iso()))
    conn.commit()
    conn.close()
    audit(ADMIN_USERNAME, "Admin", "LOGIN", "Administrator logged in")
    return {"authenticated": True, "role": "Admin", "username": ADMIN_USERNAME, "token": token, "name": ADMIN_USERNAME, "email": "", "phone": ""}


@app.post("/auth/login")
def login(data: LoginIn):
    if data.role not in ("Field Worker", "Coordinator"):
        raise HTTPException(400, "Invalid role")
    conn = db()
    row = conn.execute(
        "SELECT * FROM users WHERE (lower(username)=lower(?) OR lower(email)=lower(?)) AND role=? AND active=1",
        (data.identifier, data.identifier, data.role),
    ).fetchone()
    if not row or not verify_password(data.password, row["password_hash"]):
        conn.close()
        raise HTTPException(401, "Invalid username/email or password")
    conn.execute("UPDATE users SET last_login=? WHERE id=?", (now_iso(), row["id"]))
    conn.commit()
    conn.close()
    token = create_session(row["id"])
    audit(row["username"], row["role"], "LOGIN", "User logged in")
    return {"authenticated": True, "token": token, "role": row["role"], "username": row["username"], "name": row["name"], "email": row["email"], "phone": row["phone"]}


@app.post("/auth/signup/request-otp")
def signup_request(data: SignupRequest):
    if data.role not in ("Field Worker", "Coordinator"):
        raise HTTPException(400, "Only Field Worker or Coordinator accounts can be created.")
    if not valid_password(data.password):
        raise HTTPException(400, "Password must be 8-15 characters and include one capital, one small letter, one digit and one special character.")
    conn = db()
    if conn.execute("SELECT 1 FROM users WHERE lower(email)=lower(?)", (data.email,)).fetchone():
        conn.close(); raise HTTPException(409, "This email is already used.")
    if conn.execute("SELECT 1 FROM users WHERE phone=?", (data.phone,)).fetchone():
        conn.close(); raise HTTPException(409, "This phone number is already used.")
    if conn.execute("SELECT 1 FROM users WHERE lower(username)=lower(?)", (data.username,)).fetchone():
        conn.close(); raise HTTPException(409, "This username is already used.")
    conn.close()
    payload = data.model_dump()
    return issue_otp("signup", data.email, payload)


@app.post("/auth/signup/verify")
def signup_verify(data: OtpVerify):
    conn = db()
    row = conn.execute(
        "SELECT * FROM otp_requests WHERE purpose='signup' AND lower(email)=lower(?) AND used=0 ORDER BY id DESC LIMIT 1",
        (data.email,),
    ).fetchone()
    if not row or row["expires_at"] < int(time.time()) or not hmac.compare_digest(row["code_hash"], hashlib.sha256(data.otp.encode()).hexdigest()):
        conn.close(); raise HTTPException(400, "Invalid or expired verification code.")
    payload = json.loads(row["payload"] or "{}")
    try:
        conn.execute(
            "INSERT INTO users(name,username,email,phone,role,password_hash,created_at) VALUES(?,?,?,?,?,?,?)",
            (payload["name"], payload["username"], payload["email"], payload["phone"], payload["role"], hash_password(payload["password"]), now_iso()),
        )
        conn.execute("UPDATE otp_requests SET used=1 WHERE id=?", (row["id"],))
        conn.commit()
    except sqlite3.IntegrityError:
        conn.close(); raise HTTPException(409, "Email, phone number or username is already used.")
    conn.close()
    audit(payload["username"], payload["role"], "ACCOUNT_CREATED", "Account created after email OTP verification")
    return {"verified": True, "message": "Account created successfully. You can now login."}


@app.post("/auth/forgot/request-otp")
def forgot_request(data: ForgotRequest):
    conn = db()
    exists = conn.execute("SELECT 1 FROM users WHERE lower(email)=lower(?) AND active=1", (data.email,)).fetchone()
    conn.close()
    # Do not reveal whether an address exists.
    if exists:
        return issue_otp("reset", data.email)
    return {"sent": True, "message": "If this email is registered, a verification code has been sent."}


@app.post("/auth/forgot/reset")
def forgot_reset(data: ResetPassword):
    if not valid_password(data.new_password):
        raise HTTPException(400, "Password must be 8-15 characters and include one capital, one small letter, one digit and one special character.")
    conn = db()
    row = conn.execute(
        "SELECT * FROM otp_requests WHERE purpose='reset' AND lower(email)=lower(?) AND used=0 ORDER BY id DESC LIMIT 1", (data.email,)
    ).fetchone()
    if not row or row["expires_at"] < int(time.time()) or not hmac.compare_digest(row["code_hash"], hashlib.sha256(data.otp.encode()).hexdigest()):
        conn.close(); raise HTTPException(400, "Invalid or expired verification code.")
    user = conn.execute("SELECT * FROM users WHERE lower(email)=lower(?) AND active=1", (data.email,)).fetchone()
    if not user:
        conn.close(); raise HTTPException(400, "Unable to reset this account.")
    conn.execute("UPDATE users SET password_hash=? WHERE id=?", (hash_password(data.new_password), user["id"]))
    conn.execute("UPDATE otp_requests SET used=1 WHERE id=?", (row["id"],))
    conn.execute("DELETE FROM sessions WHERE user_id=?", (user["id"],))
    conn.commit(); conn.close()
    audit(user["username"], user["role"], "PASSWORD_RESET", "Password reset through verified email OTP")
    return {"reset": True, "message": "Password updated successfully. Your old password is no longer valid."}


@app.get("/auth/me")
def me(authorization: str | None = Header(default=None)):
    if authorization and authorization.startswith("Admin "):
        user, _ = require_admin(authorization); return user
    user, _ = current_user(authorization)
    return {k: user[k] for k in ("id", "name", "username", "email", "phone", "role", "created_at")}


@app.post("/auth/logout")
def logout(authorization: str | None = Header(default=None)):
    if not authorization:
        return {"ok": True}
    if authorization.startswith("Admin "):
        token = authorization.split(" ", 1)[1]; actor = (ADMIN_USERNAME, "Admin")
        conn = db(); conn.execute("DELETE FROM sessions WHERE token=?", (token,)); conn.commit(); conn.close()
        audit(actor[0], actor[1], "LOGOUT", "Administrator logged out")
        return {"ok": True}
    user, token = current_user(authorization)
    conn = db(); conn.execute("DELETE FROM sessions WHERE token=?", (token,)); conn.execute("UPDATE users SET last_logout=? WHERE id=?", (now_iso(), user["id"])); conn.commit(); conn.close()
    audit(user["username"], user["role"], "LOGOUT", "User logged out")
    return {"ok": True}


@app.put("/profile")
def update_profile(data: ProfileUpdate, authorization: str | None = Header(default=None)):
    user, _ = current_user(authorization)
    conn = db()
    conflicts = conn.execute("SELECT id FROM users WHERE (lower(email)=lower(?) OR lower(username)=lower(?) OR phone=?) AND id<>?", (data.email, data.username, data.phone, user["id"])).fetchone()
    if conflicts:
        conn.close(); raise HTTPException(409, "Email, username or phone number is already used.")
    conn.execute("UPDATE users SET name=?,username=?,email=?,phone=? WHERE id=?", (data.name, data.username, data.email, data.phone, user["id"]))
    conn.commit(); conn.close()
    audit(data.username, user["role"], "PROFILE_UPDATED", "Profile details updated")
    return {"ok": True}


@app.post("/reports")
def create_report(data: ReportIn, authorization: str | None = Header(default=None)):
    user, _ = current_user(authorization)
    score = min(100, round(data.people_affected / 15 + data.medical * 0.25 + max(0, 500 - data.water) / 50))
    severity = "CRITICAL" if score >= 80 else "HIGH" if score >= 55 else "MEDIUM"
    report_id = "INC-" + str(int(time.time() * 1000))[-8:]
    photo_path = None
    if data.photo_data and data.photo_data.startswith("data:image/"):
        try:
            header, encoded = data.photo_data.split(",", 1)
            ext = header.split("/")[1].split(";")[0]
            ext = "jpg" if ext == "jpeg" else ext
            filename = f"{report_id}.{ext}"
            (UPLOAD_DIR / filename).write_bytes(base64.b64decode(encoded))
            photo_path = f"uploads/{filename}"
        except Exception:
            raise HTTPException(400, "The submitted photo could not be processed.")
    reason = "Verified field report; priority calculated from affected population, water and medical need."
    report = (report_id, data.area, severity, reason, data.people_affected, data.food, data.water, data.medical, score, now_iso(), data.latitude, data.longitude, data.emergency_type, data.description, user["id"], photo_path)
    conn = db()
    conn.execute("INSERT INTO reports VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", report)
    conn.execute("INSERT INTO notifications(role,title,body,created_at) VALUES(?,?,?,?)", ("Coordinator", "New field report", f"{data.area} has a new {severity.lower()} emergency report.", now_iso()))
    conn.execute("INSERT INTO notifications(user_id,title,body,created_at) VALUES(?,?,?,?)", (user["id"], "Report submitted", f"Your report for {data.area} was accepted with verified GPS coordinates.", now_iso()))
    conn.commit(); conn.close()
    audit(user["username"], user["role"], "REPORT_SUBMITTED", f"{report_id} at {data.area}")
    return {"id": report_id, "area": data.area, "severity": severity, "score": score, "time": now_iso(), "lat": data.latitude, "lng": data.longitude, "population": data.people_affected, "food": data.food, "water": data.water, "medical": data.medical, "reason": reason, "emergency_type": data.emergency_type, "photo_path": photo_path}


@app.get("/reports")
def list_reports(authorization: str | None = Header(default=None)):
    user, _ = current_user(authorization)
    conn = db()
    if user["role"] == "Field Worker":
        rows = conn.execute("SELECT * FROM reports WHERE submitted_by=? ORDER BY time DESC", (user["id"],)).fetchall()
    else:
        rows = conn.execute("SELECT * FROM reports ORDER BY time DESC").fetchall()
    conn.close()
    return [dict(r) for r in rows]


@app.get("/resources")
def list_resources(authorization: str | None = Header(default=None)):
    if authorization and authorization.startswith("Admin "):
        user, _ = require_admin(authorization)
    else:
        user, _ = current_user(authorization)
    conn = db(); rows = conn.execute("SELECT * FROM resources ORDER BY created_at DESC").fetchall(); conn.close()
    return [dict(r) for r in rows]


@app.post("/resources")
def add_resource(data: ResourceIn, authorization: str | None = Header(default=None)):
    if authorization and authorization.startswith("Admin "):
        user, _ = require_admin(authorization)
    else:
        user, _ = current_user(authorization)
    if user["role"] not in ("Coordinator", "Admin"):
        raise HTTPException(403, "Only coordinators or administrators can manually enter resources.")
    conn = db(); conn.execute("INSERT INTO resources(category,item_name,quantity,unit,location,created_by,created_at) VALUES(?,?,?,?,?,?,?)", (data.category, data.item_name, data.quantity, data.unit, data.location, user["id"], now_iso())); conn.commit(); conn.close()
    audit(user["username"], user["role"], "RESOURCE_ADDED", f"{data.item_name} ({data.category})")
    return {"ok": True}


@app.get("/notifications")
def notifications(authorization: str | None = Header(default=None)):
    user, _ = current_user(authorization)
    conn = db(); rows = conn.execute("SELECT * FROM notifications WHERE (user_id=? OR role=? OR (user_id IS NULL AND role IS NULL)) ORDER BY created_at DESC LIMIT 100", (user["id"], user["role"])).fetchall(); conn.close()
    return [dict(r) for r in rows]


@app.post("/notifications/{notification_id}/read")
def notification_read(notification_id: int, authorization: str | None = Header(default=None)):
    user, _ = current_user(authorization)
    conn = db(); conn.execute("UPDATE notifications SET read=1 WHERE id=? AND (user_id=? OR role=?)", (notification_id, user["id"], user["role"])); conn.commit(); conn.close(); return {"ok": True}


@app.get("/messages")
def messages(authorization: str | None = Header(default=None)):
    user, _ = current_user(authorization)
    conn = db();
    if user["role"] == "Coordinator":
        rows = conn.execute("SELECT * FROM messages WHERE recipient_id=? OR recipient_role='Coordinator' OR (sender_id=? AND sender_role='Coordinator') ORDER BY created_at DESC", (user["id"], user["id"])).fetchall()
    else:
        rows = conn.execute("SELECT * FROM messages WHERE recipient_id=? OR (sender_id=? AND sender_role='Field Worker') ORDER BY created_at DESC", (user["id"], user["id"])).fetchall()
    conn.close(); return [dict(r) for r in rows]


@app.post("/messages")
def send_message(data: MessageIn, authorization: str | None = Header(default=None)):
    admin = authorization and authorization.startswith("Admin ")
    if admin:
        actor, _ = require_admin(authorization)
    else:
        actor, _ = current_user(authorization)
    if actor["role"] != "Admin" and data.recipient_id is None:
        raise HTTPException(400, "A recipient is required.")
    conn = db()
    recipient_role = data.recipient_role
    if data.recipient_id:
        target = conn.execute("SELECT role FROM users WHERE id=? AND active=1", (data.recipient_id,)).fetchone()
        if not target:
            conn.close(); raise HTTPException(404, "Recipient not found.")
        recipient_role = target["role"]
    conn.execute("INSERT INTO messages(sender_id,sender_role,recipient_id,recipient_role,body,created_at) VALUES(?,?,?,?,?,?)", (actor["id"], actor["role"], data.recipient_id, recipient_role, data.body, now_iso()))
    if data.recipient_id:
        conn.execute("INSERT INTO notifications(user_id,title,body,created_at) VALUES(?,?,?,?)", (data.recipient_id, "New message from Admin" if actor["role"] == "Admin" else "New message", data.body, now_iso()))
    elif recipient_role:
        conn.execute("INSERT INTO notifications(role,title,body,created_at) VALUES(?,?,?,?)", (recipient_role, "New admin message", data.body, now_iso()))
    conn.commit(); conn.close()
    audit(actor["username"], actor["role"], "MESSAGE_SENT", data.body[:100])
    return {"ok": True}


@app.get("/admin/users")
def admin_users(authorization: str | None = Header(default=None)):
    admin, _ = require_admin(authorization)
    conn = db(); rows = conn.execute("SELECT id,name,username,email,phone,role,active,created_at,last_login,last_logout FROM users ORDER BY created_at DESC").fetchall(); conn.close()
    result = [{**dict(r), "password": None} for r in rows]
    result.append({"id":-1,"name":ADMIN_USERNAME,"username":ADMIN_USERNAME,"email":"","phone":"Hidden","role":"Admin","active":1,"created_at":"","last_login":None,"last_logout":None,"password":None,"read_only":True})
    return result


class UserUpdate(BaseModel):
    role: str
    active: bool


@app.put("/admin/users/{user_id}")
def admin_update_user(user_id: int, data: UserUpdate, authorization: str | None = Header(default=None)):
    admin, _ = require_admin(authorization)
    if data.role not in ("Field Worker", "Coordinator"):
        raise HTTPException(400, "Invalid role.")
    conn = db(); row = conn.execute("SELECT username FROM users WHERE id=?", (user_id,)).fetchone()
    if not row:
        conn.close(); raise HTTPException(404, "User not found.")
    conn.execute("UPDATE users SET role=?,active=? WHERE id=?", (data.role, int(data.active), user_id)); conn.commit(); conn.close()
    audit(admin["username"], "Admin", "USER_UPDATED", f"{row['username']} -> {data.role}, active={data.active}")
    return {"ok": True}


@app.delete("/admin/users/{user_id}")
def admin_remove_user(user_id: int, authorization: str | None = Header(default=None)):
    admin, _ = require_admin(authorization)
    conn = db(); row = conn.execute("SELECT username FROM users WHERE id=?", (user_id,)).fetchone()
    if not row:
        conn.close(); raise HTTPException(404, "User not found.")
    conn.execute("DELETE FROM users WHERE id=?", (user_id,)); conn.execute("DELETE FROM sessions WHERE user_id=?", (user_id,)); conn.commit(); conn.close()
    audit(admin["username"], "Admin", "USER_REMOVED", row["username"])
    return {"ok": True}


@app.get("/admin/audit-logs")
def admin_audit(authorization: str | None = Header(default=None)):
    require_admin(authorization)
    conn = db()
    rows = conn.execute("SELECT actor_username,actor_role,action,created_at FROM audit_logs ORDER BY created_at DESC LIMIT 250").fetchall()
    conn.close()
    result = []
    for row in rows:
        timestamp = row["created_at"] or ""
        date_part, time_part = (timestamp.split(" ", 1) + [""])[:2] if " " in timestamp else (timestamp[:10], timestamp[11:19])
        result.append({"actor_username": row["actor_username"], "actor_role": row["actor_role"], "action": row["action"], "date": date_part, "time": time_part})
    return result


@app.get("/admin/summary")
def admin_summary(authorization: str | None = Header(default=None)):
    require_admin(authorization)
    conn = db()
    total = conn.execute("SELECT count(*) c FROM users WHERE active=1").fetchone()["c"]
    fw = conn.execute("SELECT count(*) c FROM users WHERE role='Field Worker' AND active=1").fetchone()["c"]
    co = conn.execute("SELECT count(*) c FROM users WHERE role='Coordinator' AND active=1").fetchone()["c"]
    reports = conn.execute("SELECT count(*) c FROM reports").fetchone()["c"]
    logged = conn.execute("SELECT count(*) c FROM users WHERE last_login IS NOT NULL AND (last_logout IS NULL OR last_login > last_logout)").fetchone()["c"]
    conn.close(); return {"total_users": total, "field_workers": fw, "coordinators": co, "reports": reports, "currently_logged_in": logged, "status": "OK"}


@app.get("/admin/coordinator-data")
def admin_coordinator_data(authorization: str | None = Header(default=None)):
    require_admin(authorization)
    conn = db(); reports = [dict(r) for r in conn.execute("SELECT * FROM reports ORDER BY time DESC").fetchall()]; resources = [dict(r) for r in conn.execute("SELECT * FROM resources ORDER BY created_at DESC").fetchall()]; conn.close()
    return {"reports": reports, "resources": resources}
