from __future__ import annotations

import asyncio
import hashlib
import json
import os
import re
import secrets
from contextlib import contextmanager
from datetime import date, datetime
from pathlib import Path
from typing import Any

import pymysql
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel


ROOT_DIR = Path(__file__).resolve().parents[1]
ENV_FILES = [
    ROOT_DIR / ".env",
    ROOT_DIR / "python" / ".env",
    ROOT_DIR / "backend" / "backend" / ".env",
]
PROJECT_ENV_FILE = ROOT_DIR / ".env"
DB_ENV_KEYS = ["DB_HOST", "DB_PORT", "DB_USER", "DB_PASSWORD", "DB_NAME", "USER_UI_URL", "ADMIN_UI_URL"]


def load_env_files() -> None:
    for env_file in ENV_FILES:
        if not env_file.exists():
            continue

        for raw_line in env_file.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue

            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


load_env_files()

# Some Windows security tools expose SSLKEYLOGFILE as a protected device path.
# Python's ssl module honors that variable when PyMySQL creates an SSL context,
# which can crash otherwise healthy API requests with PermissionError.
os.environ.pop("SSLKEYLOGFILE", None)

PORT = int(os.environ.get("PORT", "5000"))
DB_HOST = os.environ.get("DB_HOST", "localhost")
DB_PORT = int(os.environ.get("DB_PORT", "3306"))
DB_USER = os.environ.get("DB_USER", "root")
DB_PASSWORD = os.environ.get("DB_PASSWORD", "")
DB_NAME = os.environ.get("DB_NAME", "linen")
USER_UI_URL = os.environ.get("USER_UI_URL", "http://localhost:5174")
ADMIN_UI_URL = os.environ.get("ADMIN_UI_URL", "http://localhost:5175")

ALLOWED_STATUSES = {"Accepted", "Rejected", "Issued", "Received"}
ALLOWED_PRIORITIES = {"Low", "Normal", "High", "Urgent"}
OPERATIONAL_STATE_KEYS = {"items", "batches", "cycleTimingRules", "staff", "logs"}
PASSWORD_POLICY_MESSAGE = (
    "Password must be at least 8 characters and include a letter, number, "
    "and special character, e.g. Charan@14"
)
PASSWORD_POLICY_PATTERN = re.compile(
    r"^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,}$"
)


def ensure_project_env_file() -> None:
    if PROJECT_ENV_FILE.exists():
        return

    values = {
        "DB_HOST": DB_HOST,
        "DB_PORT": str(DB_PORT),
        "DB_USER": DB_USER,
        "DB_PASSWORD": DB_PASSWORD,
        "DB_NAME": DB_NAME,
        "USER_UI_URL": USER_UI_URL,
        "ADMIN_UI_URL": ADMIN_UI_URL,
    }
    PROJECT_ENV_FILE.write_text(
        "\n".join(f"{key}={values[key]}" for key in DB_ENV_KEYS) + "\n",
        encoding="utf-8",
    )


ensure_project_env_file()


app = FastAPI(title="Linen Management API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"message": exc.detail},
        headers=exc.headers,
    )


class RegisterInput(BaseModel):
    fullName: str = ""
    email: str = ""
    phone: str = ""
    userId: str = ""
    password: str = ""


class LoginInput(BaseModel):
    userId: str = ""
    password: str = ""
    role: str = ""


class ResetPasswordInput(BaseModel):
    userId: str = ""
    email: str = ""
    phone: str = ""
    password: str = ""


class LinenCreateInput(BaseModel):
    user: str = ""
    roomNo: str = ""
    item: str = ""
    quantity: int = 0
    priority: str = "Normal"
    location: str = ""
    desiredDate: str = ""
    notes: str = ""


class StatusInput(BaseModel):
    status: str = ""


class ComplaintCreateInput(BaseModel):
    user: str = ""
    userId: str = ""
    roomNo: str = ""
    item: str = ""
    quantity: int = 0
    location: str = ""
    description: str = ""


class ComplaintResponseInput(BaseModel):
    responseMessage: str = ""


class FeedbackCreateInput(BaseModel):
    user: str = ""
    userId: str = ""
    rating: int = 0
    comments: str = ""


def clean_text(value: Any) -> str:
    return value.strip() if isinstance(value, str) else ""


def json_ready(value: Any) -> Any:
    if isinstance(value, datetime):
      return value.isoformat()
    if isinstance(value, date):
      return value.strftime("%Y-%m-%d")
    if isinstance(value, dict):
      return {key: json_ready(item) for key, item in value.items()}
    if isinstance(value, list):
      return [json_ready(item) for item in value]
    return value


def role_from_user_id(user_id: str) -> str:
    if user_id.startswith("ADMIN"):
        return "admin"
    if user_id.startswith("USER"):
        return "user"
    return ""


def normalize_login_id(value: str) -> str:
    value = clean_text(value)
    if "@" in value:
        return value.lower()
    return value.upper()


def redirect_url(role: str) -> str:
    return ADMIN_UI_URL if role == "admin" else USER_UI_URL


def get_salt_bytes(salt: str) -> bytes:
    try:
        return bytes.fromhex(salt)
    except ValueError:
        return salt.encode("utf-8")


def hash_password(password: str, salt: str | None = None) -> dict[str, str]:
    salt = salt or secrets.token_hex(16)
    password_hash = hashlib.scrypt(
        password.encode("utf-8"),
        salt=get_salt_bytes(salt),
        n=16384,
        r=8,
        p=1,
        dklen=64,
    ).hex()
    return {"hash": password_hash, "salt": salt}


def verify_password(password: str, salt: str, expected_hash: str) -> bool:
    if not password or not salt or not expected_hash:
        return False

    return secrets.compare_digest(hash_password(password, salt)["hash"], expected_hash)


def verify_user_password(password: str, user: dict[str, Any]) -> bool:
    password_hash = user.get("passwordHash") or ""
    password_salt = user.get("passwordSalt") or ""
    legacy_password = user.get("legacyPassword") or ""

    if verify_password(password, password_salt, password_hash):
        return True
    if verify_password(password, password_salt, legacy_password):
        return True

    return bool(legacy_password) and secrets.compare_digest(password, legacy_password)


def public_user(user: dict[str, Any]) -> dict[str, Any]:
    return {
        "fullName": user["fullName"],
        "email": user.get("email") or "",
        "phone": user.get("phone") or "",
        "userId": user["userId"],
        "role": user["role"],
    }


@contextmanager
def database(include_db: bool = True):
    connection = pymysql.connect(
        host=DB_HOST,
        port=DB_PORT,
        user=DB_USER,
        password=DB_PASSWORD,
        database=DB_NAME if include_db else None,
        autocommit=False,
        cursorclass=pymysql.cursors.DictCursor,
        charset="utf8mb4",
    )
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def fetch_all(sql: str, params: list[Any] | tuple[Any, ...] = ()) -> list[dict[str, Any]]:
    with database() as connection:
        with connection.cursor() as cursor:
            cursor.execute(sql, params)
            return json_ready(cursor.fetchall())


def fetch_one(sql: str, params: list[Any] | tuple[Any, ...] = ()) -> dict[str, Any] | None:
    rows = fetch_all(sql, params)
    return rows[0] if rows else None


def ensure_table_columns(
    cursor: pymysql.cursors.DictCursor,
    table_name: str,
    columns: dict[str, str],
) -> None:
    cursor.execute(
        """
        SELECT COLUMN_NAME AS columnName
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s
        """,
        [DB_NAME, table_name],
    )
    existing_columns = {row["columnName"] for row in cursor.fetchall()}

    for column_name, column_definition in columns.items():
        if column_name in existing_columns:
            continue

        cursor.execute(
            f"ALTER TABLE `{table_name}` ADD COLUMN `{column_name}` {column_definition}"
        )


def ensure_schema() -> None:
    with database(include_db=False) as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                f"CREATE DATABASE IF NOT EXISTS `{DB_NAME}` "
                "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
            )

    with database() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS users (
                  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
                  full_name VARCHAR(120) NOT NULL,
                  email VARCHAR(100) NULL,
                  phone VARCHAR(15) NULL,
                  user_id VARCHAR(60) NOT NULL,
                  role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
                  password VARCHAR(255) NULL,
                  password_hash VARCHAR(128) NOT NULL,
                  password_salt VARCHAR(64) NOT NULL,
                  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  PRIMARY KEY (id),
                  UNIQUE KEY unique_user_id (user_id)
                )
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS linen (
                  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
                  user_name VARCHAR(100) NOT NULL,
                  room_no VARCHAR(30) NOT NULL DEFAULT '',
                  item VARCHAR(255) NOT NULL,
                  quantity INT UNSIGNED NOT NULL,
                  priority ENUM('Low', 'Normal', 'High', 'Urgent') NOT NULL DEFAULT 'Normal',
                  location VARCHAR(100) NULL,
                  desired_date DATE NULL,
                  notes TEXT NULL,
                  status ENUM('Pending', 'Approved', 'Accepted', 'Rejected', 'Completed', 'Issued', 'Received')
                    NOT NULL DEFAULT 'Pending',
                  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  PRIMARY KEY (id)
                )
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS complaints (
                  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
                  user_name VARCHAR(100) NOT NULL,
                  user_id VARCHAR(60) NULL,
                  room_no VARCHAR(30) NOT NULL,
                  item VARCHAR(100) NOT NULL,
                  quantity INT UNSIGNED NOT NULL,
                  location VARCHAR(100) NULL,
                  description TEXT NOT NULL,
                  response_message TEXT NULL,
                  responded_at TIMESTAMP NULL,
                  status ENUM('Open', 'In Review', 'Resolved') NOT NULL DEFAULT 'Open',
                  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  PRIMARY KEY (id)
                )
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS feedback (
                  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
                  user_name VARCHAR(100) NOT NULL,
                  user_id VARCHAR(60) NULL,
                  rating TINYINT UNSIGNED NOT NULL,
                  comments TEXT NULL,
                  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  PRIMARY KEY (id)
                )
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS operational_state (
                  state_key VARCHAR(60) NOT NULL,
                  state_json LONGTEXT NOT NULL,
                  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                  PRIMARY KEY (state_key)
                )
                """
            )

            ensure_table_columns(
                cursor,
                "users",
                {
                    "email": "VARCHAR(100) NULL",
                    "phone": "VARCHAR(15) NULL",
                    "role": "ENUM('user', 'admin') NOT NULL DEFAULT 'user'",
                    "password": "VARCHAR(255) NULL",
                    "password_hash": "VARCHAR(128) NULL",
                    "password_salt": "VARCHAR(64) NULL",
                },
            )
            ensure_table_columns(
                cursor,
                "linen",
                {
                    "priority": "ENUM('Low', 'Normal', 'High', 'Urgent') NOT NULL DEFAULT 'Normal'",
                    "location": "VARCHAR(100) NULL",
                    "desired_date": "DATE NULL",
                    "notes": "TEXT NULL",
                },
            )
            ensure_table_columns(
                cursor,
                "complaints",
                {
                    "user_id": "VARCHAR(60) NULL",
                    "location": "VARCHAR(100) NULL",
                    "response_message": "TEXT NULL",
                    "responded_at": "TIMESTAMP NULL",
                },
            )
            ensure_table_columns(
                cursor,
                "feedback",
                {
                    "user_id": "VARCHAR(60) NULL",
                    "comments": "TEXT NULL",
                },
            )


@app.on_event("startup")
def startup() -> None:
    ensure_schema()


def linen_rows(user: str = "") -> list[dict[str, Any]]:
    where = "WHERE user_name = %s" if user else ""
    params: list[Any] = [user] if user else []
    return fetch_all(
        f"""
        SELECT id, user_name AS user, room_no AS roomNo, item, quantity, status,
               priority, location, desired_date AS desiredDate, notes, created_at AS createdAt
        FROM linen
        {where}
        ORDER BY created_at DESC, id DESC
        """,
        params,
    )


def complaint_rows() -> list[dict[str, Any]]:
    return fetch_all(
        """
        SELECT id, user_name AS user, user_id AS userId, room_no AS roomNo,
               item, quantity, location, description, status,
               response_message AS responseMessage, responded_at AS respondedAt,
               created_at AS createdAt
        FROM complaints
        ORDER BY created_at DESC, id DESC
        """
    )


def feedback_rows() -> list[dict[str, Any]]:
    return fetch_all(
        """
        SELECT id, user_name AS user, user_id AS userId, rating, comments,
               created_at AS createdAt
        FROM feedback
        ORDER BY created_at DESC, id DESC
        """
    )


@app.get("/api/health")
def health() -> dict[str, Any]:
    with database() as connection:
        with connection.cursor() as cursor:
            cursor.execute("SELECT DATABASE() AS databaseName, CURRENT_USER() AS databaseUser")
            database_info = cursor.fetchone() or {}
    return {
        "success": True,
        "database": "connected",
        "backend": "fastapi",
        "databaseName": database_info.get("databaseName") or DB_NAME,
        "databaseUser": database_info.get("databaseUser") or DB_USER,
        "checkedAt": datetime.utcnow().isoformat() + "Z",
    }


@app.post("/api/auth/register", status_code=201)
def register(input_data: RegisterInput) -> dict[str, Any]:
    full_name = clean_text(input_data.fullName)
    email = clean_text(input_data.email).lower()
    phone = clean_text(input_data.phone)
    user_id = clean_text(input_data.userId).upper()
    password = input_data.password if isinstance(input_data.password, str) else ""
    role = role_from_user_id(user_id)

    if not all([full_name, email, phone, user_id, password]):
        raise HTTPException(400, "Full name, email, phone number, login ID, and password are required")
    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email):
        raise HTTPException(400, "Please enter a valid email address")
    if not re.match(r"^\d{10}$", phone):
        raise HTTPException(400, "Phone number must contain exactly 10 digits")
    if not role:
        raise HTTPException(400, "Login ID must start with USER or ADMIN")
    if not PASSWORD_POLICY_PATTERN.match(password):
        raise HTTPException(400, PASSWORD_POLICY_MESSAGE)

    password_record = hash_password(password)
    try:
        with database() as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    INSERT INTO users (full_name, email, phone, user_id, role, password_hash, password_salt)
                    VALUES (%s, %s, %s, %s, %s, %s, %s)
                    """,
                    [full_name, email, phone, user_id, role, password_record["hash"], password_record["salt"]],
                )
    except pymysql.err.IntegrityError:
        raise HTTPException(409, "This login ID, email, or phone number is already registered") from None

    user = {"fullName": full_name, "email": email, "phone": phone, "userId": user_id, "role": role}
    return {"success": True, "message": "Registration successful. You can now sign in.", "user": user}


@app.post("/api/auth/login")
def login(input_data: LoginInput) -> dict[str, Any]:
    login_id = normalize_login_id(input_data.userId)
    password = input_data.password if isinstance(input_data.password, str) else ""
    requested_role = clean_text(input_data.role).lower()

    if not login_id or not password:
        raise HTTPException(400, "Login ID and password are required")

    user = fetch_one(
        """
        SELECT full_name AS fullName, email, phone, user_id AS userId, role,
               password AS legacyPassword,
               password_hash AS passwordHash, password_salt AS passwordSalt
        FROM users
        WHERE user_id = %s OR LOWER(COALESCE(email, '')) = %s OR phone = %s
        """,
        [login_id, login_id.lower(), login_id],
    )

    if not user or not verify_user_password(password, user):
        raise HTTPException(401, "Invalid login ID or password")
    if requested_role and requested_role != user["role"]:
        raise HTTPException(403, f"This ID is registered for {user['role']} login")

    return {
        "success": True,
        "message": "Login successful",
        "redirectUrl": redirect_url(user["role"]),
        "user": public_user(user),
    }


@app.post("/api/auth/reset-password")
def reset_password(input_data: ResetPasswordInput) -> dict[str, Any]:
    user_id = clean_text(input_data.userId).upper()
    email = clean_text(input_data.email).lower()
    phone = clean_text(input_data.phone)
    password = input_data.password if isinstance(input_data.password, str) else ""

    if not all([user_id, email, phone, password]):
        raise HTTPException(400, "Login ID, registered email, phone number, and a new password are required")
    if not role_from_user_id(user_id):
        raise HTTPException(400, "Login ID must start with USER or ADMIN")
    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email) or not re.match(r"^\d{10}$", phone):
        raise HTTPException(400, "Enter the registered email address and 10 digit phone number")
    if not PASSWORD_POLICY_PATTERN.match(password):
        raise HTTPException(400, PASSWORD_POLICY_MESSAGE)

    password_record = hash_password(password)
    with database() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                "UPDATE users SET password_hash = %s, password_salt = %s WHERE user_id = %s AND email = %s AND phone = %s",
                [password_record["hash"], password_record["salt"], user_id, email, phone],
            )
            if cursor.rowcount == 0:
                raise HTTPException(401, "We could not verify those account details")

    return {"success": True, "message": "Password reset successfully. You can now sign in."}


@app.get("/api/linen")
def get_linen(user: str = Query(default="")) -> list[dict[str, Any]]:
    return linen_rows(clean_text(user))


@app.post("/api/linen", status_code=201)
def create_linen(input_data: LinenCreateInput) -> dict[str, Any]:
    user = clean_text(input_data.user)
    room_no = clean_text(input_data.roomNo)
    item = clean_text(input_data.item)
    quantity = int(input_data.quantity or 0)
    priority = input_data.priority if input_data.priority in ALLOWED_PRIORITIES else "Normal"
    location = clean_text(input_data.location)
    desired_date = clean_text(input_data.desiredDate)
    notes = clean_text(input_data.notes)

    if desired_date and not re.match(r"^\d{4}-\d{2}-\d{2}$", desired_date):
        desired_date = ""
    if not user or not room_no or not item or quantity <= 0:
        raise HTTPException(400, "User, room number, item, and a positive integer quantity are required")

    with database() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO linen
                  (user_name, room_no, item, quantity, priority, location, desired_date, notes)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                """,
                [user, room_no, item, quantity, priority, location or None, desired_date or None, notes or None],
            )
            request_id = cursor.lastrowid

    request = fetch_one(
        """
        SELECT id, user_name AS user, room_no AS roomNo, item, quantity, status,
               priority, location, desired_date AS desiredDate, notes, created_at AS createdAt
        FROM linen WHERE id = %s
        """,
        [request_id],
    )
    return {"success": True, "message": "Request sent to admin", "request": request}


@app.patch("/api/linen/{request_id}/status")
def update_linen_status(request_id: int, input_data: StatusInput) -> dict[str, Any]:
    status = clean_text(input_data.status)
    status_by_input = {allowed.lower(): allowed for allowed in ALLOWED_STATUSES}
    normalized_status = status_by_input.get(status.lower())

    if request_id <= 0 or not normalized_status:
        raise HTTPException(400, "Invalid request id or status")

    with database() as connection:
        with connection.cursor() as cursor:
            cursor.execute("UPDATE linen SET status = %s WHERE id = %s", [normalized_status, request_id])
            if cursor.rowcount == 0:
                raise HTTPException(404, "Request not found")

    request = fetch_one(
        """
        SELECT id, user_name AS user, room_no AS roomNo, item, quantity, status,
               priority, location, desired_date AS desiredDate, notes, created_at AS createdAt
        FROM linen WHERE id = %s
        """,
        [request_id],
    )
    return {"success": True, "request": request}


@app.get("/api/complaints")
def get_complaints() -> list[dict[str, Any]]:
    return complaint_rows()


@app.post("/api/complaints", status_code=201)
def create_complaint(input_data: ComplaintCreateInput) -> dict[str, Any]:
    user = clean_text(input_data.user)
    user_id = clean_text(input_data.userId)
    room_no = clean_text(input_data.roomNo)
    item = clean_text(input_data.item)
    quantity = int(input_data.quantity or 0)
    location = clean_text(input_data.location)
    description = clean_text(input_data.description)

    if not user or not room_no or not item or quantity <= 0 or not description:
        raise HTTPException(400, "User, room number, item, quantity, and complaint details are required")

    with database() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO complaints
                  (user_name, user_id, room_no, item, quantity, location, description)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                [user, user_id or None, room_no, item, quantity, location or None, description],
            )
            complaint_id = cursor.lastrowid

    complaint = fetch_one(
        """
        SELECT id, user_name AS user, user_id AS userId, room_no AS roomNo,
               item, quantity, location, description, status,
               response_message AS responseMessage, responded_at AS respondedAt,
               created_at AS createdAt
        FROM complaints WHERE id = %s
        """,
        [complaint_id],
    )
    return {"success": True, "message": "Complaint submitted to admin", "complaint": complaint}


@app.patch("/api/complaints/{complaint_id}/response")
def update_complaint_response(complaint_id: int, input_data: ComplaintResponseInput) -> dict[str, Any]:
    response_message = clean_text(input_data.responseMessage)
    if complaint_id <= 0 or not response_message:
        raise HTTPException(400, "Valid complaint id and response message are required")

    with database() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                "UPDATE complaints SET response_message = %s, responded_at = NOW(), status = 'In Review' WHERE id = %s",
                [response_message, complaint_id],
            )
            if cursor.rowcount == 0:
                raise HTTPException(404, "Complaint not found")

    complaint = fetch_one(
        """
        SELECT id, user_name AS user, user_id AS userId, room_no AS roomNo,
               item, quantity, location, description, status,
               response_message AS responseMessage, responded_at AS respondedAt,
               created_at AS createdAt
        FROM complaints WHERE id = %s
        """,
        [complaint_id],
    )
    return {"success": True, "complaint": complaint}


@app.get("/api/feedback")
def get_feedback() -> list[dict[str, Any]]:
    return feedback_rows()


@app.post("/api/feedback", status_code=201)
def create_feedback(input_data: FeedbackCreateInput) -> dict[str, Any]:
    user = clean_text(input_data.user)
    user_id = clean_text(input_data.userId)
    rating = int(input_data.rating or 0)
    comments = clean_text(input_data.comments)

    if not user or rating < 1 or rating > 5:
        raise HTTPException(400, "User and a rating between 1 and 5 are required")

    with database() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                "INSERT INTO feedback (user_name, user_id, rating, comments) VALUES (%s, %s, %s, %s)",
                [user, user_id or None, rating, comments or None],
            )
            feedback_id = cursor.lastrowid

    feedback = fetch_one(
        """
        SELECT id, user_name AS user, user_id AS userId, rating, comments,
               created_at AS createdAt
        FROM feedback WHERE id = %s
        """,
        [feedback_id],
    )
    return {"success": True, "message": "Feedback submitted to admin", "feedback": feedback}


@app.get("/api/operations")
def get_operations() -> dict[str, Any]:
    rows = fetch_all("SELECT state_key AS stateKey, state_json AS stateJson FROM operational_state")
    state: dict[str, Any] = {}
    for row in rows:
        if row["stateKey"] not in OPERATIONAL_STATE_KEYS:
            continue
        try:
            state[row["stateKey"]] = json.loads(row["stateJson"])
        except json.JSONDecodeError:
            state[row["stateKey"]] = None
    return {"success": True, "state": state}


@app.put("/api/operations/{key}")
def update_operation(key: str, body: dict[str, Any]) -> dict[str, Any]:
    if key not in OPERATIONAL_STATE_KEYS:
        raise HTTPException(400, "Unknown operational state key")

    value = body.get("value") if "value" in body else body
    with database() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO operational_state (state_key, state_json)
                VALUES (%s, %s)
                ON DUPLICATE KEY UPDATE state_json = VALUES(state_json)
                """,
                [key, json.dumps(value)],
            )
    return {"success": True, "key": key, "value": value}


async def event_stream(event_name: str, get_payload) -> Any:
    while True:
        payload = get_payload()
        yield f"event: {event_name}\ndata: {json.dumps(json_ready(payload))}\n\n"
        await asyncio.sleep(5)


@app.get("/api/linen/events")
def linen_events() -> StreamingResponse:
    return StreamingResponse(event_stream("requests", linen_rows), media_type="text/event-stream")


@app.get("/api/complaints/events")
def complaints_events() -> StreamingResponse:
    return StreamingResponse(event_stream("complaints", complaint_rows), media_type="text/event-stream")


@app.get("/api/feedback/events")
def feedback_events() -> StreamingResponse:
    return StreamingResponse(event_stream("feedback", feedback_rows), media_type="text/event-stream")


@app.get("/api/operations/events")
def operations_events() -> StreamingResponse:
    return StreamingResponse(event_stream("operational-state", lambda: get_operations()["state"]), media_type="text/event-stream")
