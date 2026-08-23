from __future__ import annotations

import asyncio
import hashlib
import json
import os
import re
import secrets
import smtplib
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from email.message import EmailMessage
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
SMTP_HOST = os.environ.get("SMTP_HOST", "")
SMTP_PORT = int(os.environ.get("SMTP_PORT", "587"))
SMTP_USER = os.environ.get("SMTP_USER", "")
SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "")
SMTP_FROM = os.environ.get("SMTP_FROM", SMTP_USER or "linen-system@localhost")

ALLOWED_STATUSES = {"Accepted", "Rejected", "Issued", "Completed"}
ALLOWED_PRIORITIES = {"Low", "Normal", "High", "Urgent"}
OPERATIONAL_STATE_KEYS = {"items", "batches", "cycleTimingRules", "staff", "logs", "dirtyCollections", "cleaningRecords", "storeSubmissions", "requestInventoryAssignments", "dirtyCollectionInventoryAssignments"}
DEFAULT_LINEN_TYPES = [
    ("bedding", "Bedding", "Bed sheets, pillow covers, draw sheets, and ICU sheets"),
    ("towels", "Towels", "Bath towels, OR towels, and utility towels"),
    ("patient_wear", "Patient Wear", "Patient gowns, robes, and ward clothing"),
    ("staff_wear", "Staff Wear", "Scrubs, coats, aprons, and staff uniforms"),
    ("surgical_linen", "Surgical Linen", "Sterile theatre and procedure linen"),
    ("blankets", "Blankets", "Thermal blankets and ward blankets"),
    ("housekeeping", "Housekeeping Linen", "Cleaning cloths and housekeeping linen"),
]
DEFAULT_LINEN_MASTER = [
    {
        "linen_code": "LIN-BED-001",
        "item_name": "Ward Bed Sheets (Single)",
        "item_type": "bedding",
        "size_label": "Single",
        "available": 360,
        "in_use": 36,
        "dirty": 54,
        "in_laundry": 0,
        "damaged": 0,
        "par_level": 450,
        "department_default": "General Ward",
    },
    {
        "linen_code": "LIN-BED-002",
        "item_name": "ICU Heavy-Duty Sheets",
        "item_type": "bedding",
        "size_label": "ICU",
        "available": 132,
        "in_use": 18,
        "dirty": 30,
        "in_laundry": 0,
        "damaged": 0,
        "par_level": 180,
        "department_default": "ICU",
    },
    {
        "linen_code": "LIN-BLK-001",
        "item_name": "Thermal Blankets",
        "item_type": "blankets",
        "size_label": "Standard",
        "available": 76,
        "in_use": 20,
        "dirty": 24,
        "in_laundry": 0,
        "damaged": 0,
        "par_level": 120,
        "department_default": "ICU",
    },
    {
        "linen_code": "LIN-PAT-001",
        "item_name": "Patient Gowns (Standard Unisex)",
        "item_type": "patient_wear",
        "size_label": "Standard",
        "available": 286,
        "in_use": 58,
        "dirty": 56,
        "in_laundry": 0,
        "damaged": 0,
        "par_level": 400,
        "department_default": "General Ward",
    },
    {
        "linen_code": "LIN-STA-001",
        "item_name": "Surgical Scrubs (Teal - M)",
        "item_type": "staff_wear",
        "size_label": "M",
        "available": 152,
        "in_use": 28,
        "dirty": 40,
        "in_laundry": 0,
        "damaged": 0,
        "par_level": 220,
        "department_default": "Surgery",
    },
    {
        "linen_code": "LIN-STA-002",
        "item_name": "Surgical Scrubs (Teal - L)",
        "item_type": "staff_wear",
        "size_label": "L",
        "available": 138,
        "in_use": 24,
        "dirty": 38,
        "in_laundry": 0,
        "damaged": 0,
        "par_level": 200,
        "department_default": "Surgery",
    },
    {
        "linen_code": "LIN-SUR-001",
        "item_name": "Sterile OR Towels (Heavy)",
        "item_type": "surgical_linen",
        "size_label": "Heavy",
        "available": 196,
        "in_use": 26,
        "dirty": 28,
        "in_laundry": 0,
        "damaged": 0,
        "par_level": 250,
        "department_default": "Surgery",
    },
    {
        "linen_code": "LIN-BED-003",
        "item_name": "Standard Pillowcases",
        "item_type": "bedding",
        "size_label": "Standard",
        "available": 438,
        "in_use": 52,
        "dirty": 60,
        "in_laundry": 0,
        "damaged": 0,
        "par_level": 550,
        "department_default": "General Ward",
    },
]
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
    role: str = ""


class LoginInput(BaseModel):
    userId: str = ""
    password: str = ""
    role: str = ""


class ResetPasswordInput(BaseModel):
    userId: str = ""
    email: str = ""
    phone: str = ""
    otp: str = ""
    password: str = ""
    role: str = ""


class ResetOtpInput(BaseModel):
    userId: str = ""
    email: str = ""
    phone: str = ""
    otp: str = ""
    role: str = ""


class LinenCreateInput(BaseModel):
    user: str = ""
    userId: str = ""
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


class DirtyCollectionInput(BaseModel):
    itemType: str = ""
    department: str = ""
    collectedBy: str = ""
    supportStaffId: str = ""
    userId: str = ""
    source: str = ""
    quantity: int = 0
    damagedQuantity: int = 0
    collectedAt: str = ""


class DirtyCollectionCreateInput(BaseModel):
    records: list[DirtyCollectionInput] = []


class MasterAccountInput(BaseModel):
    fullName: str = ""
    email: str = ""
    phone: str = ""
    userId: str = ""
    password: str = ""


class MasterLinenInput(BaseModel):
    linenCode: str = ""
    name: str = ""
    type: str = "bedding"
    size: str = ""
    available: int = 0
    inUse: int = 0
    dirty: int = 0
    inLaundry: int = 0
    damaged: int = 0
    parLevel: int = 0
    departmentDefault: str = ""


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
    if user_id.startswith("SUPPORT"):
        return "support"
    if user_id.startswith("USER"):
        return "user"
    return ""


def normalize_account_role(role: str) -> str:
    normalized = clean_text(role).lower().replace("_", " ").replace("-", " ")
    role_aliases = {
        "admin": "admin",
        "administrator": "admin",
        "user": "user",
        "patient": "user",
        "staff": "support",
        "support": "support",
        "support staff": "support",
    }
    return role_aliases.get(normalized, "")


def normalize_login_id(value: str) -> str:
    value = clean_text(value)
    if "@" in value:
        return value.lower()
    return value.upper()


def parse_client_datetime(value: str) -> datetime:
    cleaned = clean_text(value)
    if cleaned:
        try:
            return datetime.fromisoformat(cleaned.replace("Z", "+00:00")).replace(tzinfo=None)
        except ValueError:
            pass
    return datetime.utcnow()


def redirect_url(role: str) -> str:
    return ADMIN_UI_URL if role in {"admin", "support"} else USER_UI_URL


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


def reset_identity(input_data: ResetOtpInput | ResetPasswordInput) -> dict[str, str]:
    user_id = clean_text(input_data.userId).upper()
    email = clean_text(input_data.email).lower()
    phone = clean_text(input_data.phone)
    role = normalize_account_role(input_data.role) or role_from_user_id(user_id)

    if not all([user_id, email, phone]):
        raise HTTPException(400, "Login ID, registered email, and phone number are required")
    if not role:
        raise HTTPException(400, "Select Admin, User, or Staff account type")
    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email) or not re.match(r"^\d{10}$", phone):
        raise HTTPException(400, "Enter the registered email address and 10 digit phone number")

    if role == "support":
        account = fetch_one(
            """
            SELECT full_name AS fullName, email, phone, user_id AS userId, 'support' AS role
            FROM support_staff
            WHERE user_id = %s AND LOWER(COALESCE(email, '')) = %s AND phone = %s
            """,
            [user_id, email, phone],
        )
    else:
        account = fetch_one(
            """
            SELECT full_name AS fullName, email, phone, user_id AS userId, role
            FROM users
            WHERE user_id = %s AND LOWER(COALESCE(email, '')) = %s AND phone = %s AND role = %s
            """,
            [user_id, email, phone, role],
        )

    if not account:
        raise HTTPException(401, "We could not verify those account details")

    return {
        "fullName": account["fullName"],
        "email": account.get("email") or email,
        "phone": account.get("phone") or phone,
        "userId": account["userId"],
        "role": account["role"],
    }


def create_reset_otp(account: dict[str, str]) -> str:
    otp = f"{secrets.randbelow(1_000_000):06d}"
    otp_record = hash_password(otp)
    expires_at = datetime.utcnow() + timedelta(minutes=10)

    with database() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                UPDATE password_reset_otps
                SET used_at = UTC_TIMESTAMP()
                WHERE user_id = %s AND role = %s AND used_at IS NULL
                """,
                [account["userId"], account["role"]],
            )
            cursor.execute(
                """
                INSERT INTO password_reset_otps
                  (user_id, role, email, phone, otp_hash, otp_salt, expires_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                [
                    account["userId"],
                    account["role"],
                    account["email"],
                    account["phone"],
                    otp_record["hash"],
                    otp_record["salt"],
                    expires_at,
                ],
            )

    deliver_reset_otp(account, otp)
    return otp


def deliver_reset_otp(account: dict[str, str], otp: str) -> bool:
    if SMTP_HOST and account.get("email"):
        message = EmailMessage()
        message["Subject"] = "Linen Management Password Reset OTP"
        message["From"] = SMTP_FROM
        message["To"] = account["email"]
        message.set_content(
            "Your Linen Management password reset OTP is "
            f"{otp}. It is valid for 10 minutes. Do not share this OTP."
        )
        try:
            with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=10) as smtp:
                smtp.starttls()
                if SMTP_USER:
                    smtp.login(SMTP_USER, SMTP_PASSWORD)
                smtp.send_message(message)
            return True
        except Exception as error:
            print(f"Could not send reset OTP email: {error}")

    print(
        f"Password reset OTP for {account['role']} {account['userId']} "
        f"sent to {account['email']} / {account['phone']}: {otp}"
    )
    return False


def verify_reset_otp(account: dict[str, str], otp: str, consume: bool = False) -> None:
    otp = clean_text(otp)
    if not re.match(r"^\d{6}$", otp):
        raise HTTPException(400, "Enter the 6 digit OTP")

    with database() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT id, otp_hash AS otpHash, otp_salt AS otpSalt
                FROM password_reset_otps
                WHERE user_id = %s
                  AND role = %s
                  AND email = %s
                  AND phone = %s
                  AND used_at IS NULL
                  AND expires_at > UTC_TIMESTAMP()
                ORDER BY created_at DESC, id DESC
                LIMIT 1
                """,
                [account["userId"], account["role"], account["email"], account["phone"]],
            )
            otp_record = cursor.fetchone()
            if not otp_record or not verify_password(otp, otp_record["otpSalt"], otp_record["otpHash"]):
                raise HTTPException(401, "Invalid or expired OTP")
            if consume:
                cursor.execute(
                    "UPDATE password_reset_otps SET used_at = UTC_TIMESTAMP() WHERE id = %s",
                    [otp_record["id"]],
                )


def public_user(user: dict[str, Any]) -> dict[str, Any]:
    return {
        "fullName": user["fullName"],
        "email": user.get("email") or "",
        "phone": user.get("phone") or "",
        "userId": user["userId"],
        "role": user["role"],
    }


def require_admin_request(request: Request) -> None:
    if clean_text(request.headers.get("x-user-role")).lower() != "admin":
        raise HTTPException(403, "Only admin can manage master data")


def validate_master_account(input_data: MasterAccountInput, expected_role: str) -> dict[str, str]:
    full_name = clean_text(input_data.fullName)
    email = clean_text(input_data.email).lower()
    phone = clean_text(input_data.phone)
    user_id = clean_text(input_data.userId).upper()
    password = input_data.password if isinstance(input_data.password, str) else ""
    role = role_from_user_id(user_id)

    if not all([full_name, email, phone, user_id, password]):
        raise HTTPException(400, "Full name, email, phone number, login ID, and password are required")
    if role != expected_role:
        prefix = "USER" if expected_role == "user" else "SUPPORT"
        raise HTTPException(400, f"Login ID must start with {prefix}")
    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email):
        raise HTTPException(400, "Please enter a valid email address")
    if not re.match(r"^\d{10}$", phone):
        raise HTTPException(400, "Phone number must contain exactly 10 digits")
    if not PASSWORD_POLICY_PATTERN.match(password):
        raise HTTPException(400, PASSWORD_POLICY_MESSAGE)

    duplicate = fetch_one(
        """
        SELECT user_id AS userId FROM users
        WHERE user_id = %s OR LOWER(COALESCE(email, '')) = %s OR phone = %s
        UNION ALL
        SELECT user_id AS userId FROM support_staff
        WHERE user_id = %s OR LOWER(COALESCE(email, '')) = %s OR phone = %s
        LIMIT 1
        """,
        [user_id, email, phone, user_id, email, phone],
    )
    if duplicate:
        raise HTTPException(409, "This login ID, email, or phone number is already registered")

    return {
        "fullName": full_name,
        "email": email,
        "phone": phone,
        "userId": user_id,
        "password": password,
        "role": expected_role,
    }


def validate_public_registration(input_data: RegisterInput) -> dict[str, str]:
    full_name = clean_text(input_data.fullName)
    email = clean_text(input_data.email).lower()
    phone = clean_text(input_data.phone)
    user_id = clean_text(input_data.userId).upper()
    password = input_data.password if isinstance(input_data.password, str) else ""
    role = normalize_account_role(input_data.role)

    if not all([full_name, email, phone, user_id, password]):
        raise HTTPException(400, "Full name, email, phone number, login ID, and password are required")
    if role not in {"user", "admin"}:
        raise HTTPException(400, "Select Admin or User account type")
    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email):
        raise HTTPException(400, "Please enter a valid email address")
    if not re.match(r"^\d{10}$", phone):
        raise HTTPException(400, "Phone number must contain exactly 10 digits")
    if not PASSWORD_POLICY_PATTERN.match(password):
        raise HTTPException(400, PASSWORD_POLICY_MESSAGE)

    duplicate = fetch_one(
        """
        SELECT user_id AS userId FROM users
        WHERE user_id = %s OR LOWER(COALESCE(email, '')) = %s OR phone = %s
        UNION ALL
        SELECT user_id AS userId FROM support_staff
        WHERE user_id = %s OR LOWER(COALESCE(email, '')) = %s OR phone = %s
        LIMIT 1
        """,
        [user_id, email, phone, user_id, email, phone],
    )
    if duplicate:
        raise HTTPException(409, "This login ID, email, or phone number is already registered")

    return {
        "fullName": full_name,
        "email": email,
        "phone": phone,
        "userId": user_id,
        "password": password,
        "role": role,
    }


def create_public_account(input_data: RegisterInput) -> dict[str, Any]:
    account = validate_public_registration(input_data)
    password_record = hash_password(account["password"])

    try:
        with database() as connection:
            with connection.cursor() as cursor:
                if account["role"] == "support":
                    cursor.execute(
                        """
                        INSERT INTO support_staff
                          (full_name, email, phone, user_id, password_hash, password_salt)
                        VALUES (%s, %s, %s, %s, %s, %s)
                        """,
                        [
                            account["fullName"],
                            account["email"],
                            account["phone"],
                            account["userId"],
                            password_record["hash"],
                            password_record["salt"],
                        ],
                    )
                else:
                    cursor.execute(
                        """
                        INSERT INTO users (full_name, email, phone, user_id, role, password_hash, password_salt)
                        VALUES (%s, %s, %s, %s, %s, %s, %s)
                        """,
                        [
                            account["fullName"],
                            account["email"],
                            account["phone"],
                            account["userId"],
                            account["role"],
                            password_record["hash"],
                            password_record["salt"],
                        ],
                    )
    except pymysql.err.IntegrityError:
        raise HTTPException(409, "This login ID, email, or phone number is already registered") from None

    return {
        "fullName": account["fullName"],
        "email": account["email"],
        "phone": account["phone"],
        "userId": account["userId"],
        "role": account["role"],
    }


def create_master_account(input_data: MasterAccountInput, expected_role: str) -> dict[str, Any]:
    account = validate_master_account(input_data, expected_role)
    password_record = hash_password(account["password"])

    try:
        with database() as connection:
            with connection.cursor() as cursor:
                if expected_role == "support":
                    cursor.execute(
                        """
                        INSERT INTO support_staff
                          (full_name, email, phone, user_id, password_hash, password_salt)
                        VALUES (%s, %s, %s, %s, %s, %s)
                        """,
                        [
                            account["fullName"],
                            account["email"],
                            account["phone"],
                            account["userId"],
                            password_record["hash"],
                            password_record["salt"],
                        ],
                    )
                else:
                    cursor.execute(
                        """
                        INSERT INTO users (full_name, email, phone, user_id, role, password_hash, password_salt)
                        VALUES (%s, %s, %s, %s, 'user', %s, %s)
                        """,
                        [
                            account["fullName"],
                            account["email"],
                            account["phone"],
                            account["userId"],
                            password_record["hash"],
                            password_record["salt"],
                        ],
                    )
    except pymysql.err.IntegrityError:
        raise HTTPException(409, "This login ID, email, or phone number is already registered") from None

    return {
        "fullName": account["fullName"],
        "email": account["email"],
        "phone": account["phone"],
        "userId": account["userId"],
        "role": expected_role,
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


def seed_linen_dataset(cursor: pymysql.cursors.DictCursor) -> None:
    for type_key, type_name, description in DEFAULT_LINEN_TYPES:
        cursor.execute(
            """
            INSERT IGNORE INTO linen_types (type_key, type_name, description)
            VALUES (%s, %s, %s)
            """,
            [type_key, type_name, description],
        )

    for linen in DEFAULT_LINEN_MASTER:
        total = (
            int(linen["available"])
            + int(linen["in_use"])
            + int(linen["dirty"])
            + int(linen["in_laundry"])
            + int(linen["damaged"])
        )
        cursor.execute(
            """
            INSERT IGNORE INTO linen_master
              (linen_code, item_name, item_type, size_label, available, in_use, dirty,
               in_laundry, damaged, total, par_level, department_default)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            [
                linen["linen_code"],
                linen["item_name"],
                linen["item_type"],
                linen["size_label"],
                linen["available"],
                linen["in_use"],
                linen["dirty"],
                linen["in_laundry"],
                linen["damaged"],
                total,
                linen["par_level"],
                linen["department_default"],
            ],
        )

    cursor.execute(
        """
        INSERT IGNORE INTO department_linen_usage
          (department, linen_master_id, par_level, usual_daily_usage, notes)
        SELECT department_default, id, par_level, GREATEST(1, ROUND(total * 0.08)),
               CONCAT('Default usage plan for ', item_name)
        FROM linen_master
        WHERE department_default IS NOT NULL AND department_default <> ''
        """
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
                  role ENUM('user', 'admin', 'support') NOT NULL DEFAULT 'user',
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
                CREATE TABLE IF NOT EXISTS support_staff (
                  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
                  full_name VARCHAR(120) NOT NULL,
                  email VARCHAR(100) NULL,
                  phone VARCHAR(15) NULL,
                  user_id VARCHAR(60) NOT NULL,
                  password_hash VARCHAR(128) NOT NULL,
                  password_salt VARCHAR(64) NOT NULL,
                  issued_password VARCHAR(255) NULL,
                  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  PRIMARY KEY (id),
                  UNIQUE KEY unique_support_user_id (user_id),
                  UNIQUE KEY unique_support_email (email),
                  UNIQUE KEY unique_support_phone (phone)
                )
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS password_reset_otps (
                  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                  user_id VARCHAR(60) NOT NULL,
                  role ENUM('user', 'admin', 'support') NOT NULL,
                  email VARCHAR(100) NOT NULL,
                  phone VARCHAR(15) NOT NULL,
                  otp_hash VARCHAR(128) NOT NULL,
                  otp_salt VARCHAR(64) NOT NULL,
                  expires_at DATETIME NOT NULL,
                  used_at DATETIME NULL,
                  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  PRIMARY KEY (id),
                  KEY password_reset_user_idx (user_id, role),
                  KEY password_reset_expiry_idx (expires_at)
                )
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS linen (
                  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
                  user_name VARCHAR(100) NOT NULL,
                  user_id VARCHAR(60) NULL,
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
                CREATE TABLE IF NOT EXISTS dirty_collections (
                  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
                  item_type VARCHAR(255) NOT NULL,
                  department VARCHAR(100) NOT NULL,
                  collected_by VARCHAR(120) NOT NULL,
                  support_staff_id VARCHAR(60) NULL,
                  user_id VARCHAR(60) NULL,
                  source VARCHAR(30) NOT NULL DEFAULT 'manual',
                  quantity INT UNSIGNED NOT NULL,
                  damaged_quantity INT UNSIGNED NOT NULL DEFAULT 0,
                  collected_at DATETIME NOT NULL,
                  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  PRIMARY KEY (id),
                  KEY dirty_collections_staff_idx (support_staff_id),
                  KEY dirty_collections_user_idx (user_id),
                  KEY dirty_collections_item_idx (item_type)
                )
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS linen_types (
                  type_key VARCHAR(60) NOT NULL,
                  type_name VARCHAR(100) NOT NULL,
                  description TEXT NULL,
                  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                  PRIMARY KEY (type_key),
                  UNIQUE KEY unique_linen_type_name (type_name)
                )
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS linen_master (
                  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
                  linen_code VARCHAR(60) NULL,
                  item_name VARCHAR(160) NOT NULL,
                  item_type VARCHAR(60) NOT NULL DEFAULT 'bedding',
                  size_label VARCHAR(60) NULL,
                  available INT UNSIGNED NOT NULL DEFAULT 0,
                  in_use INT UNSIGNED NOT NULL DEFAULT 0,
                  dirty INT UNSIGNED NOT NULL DEFAULT 0,
                  in_laundry INT UNSIGNED NOT NULL DEFAULT 0,
                  damaged INT UNSIGNED NOT NULL DEFAULT 0,
                  total INT UNSIGNED NOT NULL DEFAULT 0,
                  par_level INT UNSIGNED NOT NULL DEFAULT 0,
                  department_default VARCHAR(100) NULL,
                  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                  PRIMARY KEY (id),
                  UNIQUE KEY unique_linen_master_code (linen_code),
                  UNIQUE KEY unique_linen_master_item_name (item_name)
                )
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS department_linen_usage (
                  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
                  department VARCHAR(100) NOT NULL,
                  linen_master_id INT UNSIGNED NOT NULL,
                  par_level INT UNSIGNED NOT NULL DEFAULT 0,
                  usual_daily_usage INT UNSIGNED NOT NULL DEFAULT 0,
                  notes TEXT NULL,
                  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                  PRIMARY KEY (id),
                  UNIQUE KEY unique_department_linen (department, linen_master_id),
                  KEY department_linen_usage_linen_idx (linen_master_id)
                )
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS linen_movements (
                  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                  linen_master_id INT UNSIGNED NULL,
                  item_name VARCHAR(160) NOT NULL,
                  movement_type ENUM('received', 'issued', 'dirty_collected', 'laundry_in', 'laundry_out', 'store_submitted', 'damaged', 'lost', 'adjustment')
                    NOT NULL,
                  department VARCHAR(100) NULL,
                  quantity INT UNSIGNED NOT NULL,
                  actor VARCHAR(120) NULL,
                  reference_type VARCHAR(60) NULL,
                  reference_id VARCHAR(80) NULL,
                  movement_at DATETIME NOT NULL,
                  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  PRIMARY KEY (id),
                  KEY linen_movements_linen_idx (linen_master_id),
                  KEY linen_movements_type_idx (movement_type),
                  KEY linen_movements_date_idx (movement_at)
                )
                """
            )
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS linen_loss_damage (
                  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                  linen_master_id INT UNSIGNED NULL,
                  item_name VARCHAR(160) NOT NULL,
                  department VARCHAR(100) NULL,
                  quantity INT UNSIGNED NOT NULL,
                  reason ENUM('damaged', 'lost', 'discarded') NOT NULL DEFAULT 'damaged',
                  reported_by VARCHAR(120) NULL,
                  notes TEXT NULL,
                  reported_at DATETIME NOT NULL,
                  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  PRIMARY KEY (id),
                  KEY linen_loss_damage_linen_idx (linen_master_id),
                  KEY linen_loss_damage_reason_idx (reason)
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
                    "role": "ENUM('user', 'admin', 'support') NOT NULL DEFAULT 'user'",
                    "password": "VARCHAR(255) NULL",
                    "password_hash": "VARCHAR(128) NULL",
                    "password_salt": "VARCHAR(64) NULL",
                },
            )
            cursor.execute(
                "ALTER TABLE `users` MODIFY COLUMN `role` ENUM('user', 'admin', 'support') NOT NULL DEFAULT 'user'"
            )
            ensure_table_columns(
                cursor,
                "support_staff",
                {
                    "full_name": "VARCHAR(120) NOT NULL",
                    "email": "VARCHAR(100) NULL",
                    "phone": "VARCHAR(15) NULL",
                    "user_id": "VARCHAR(60) NOT NULL",
                    "password_hash": "VARCHAR(128) NULL",
                    "password_salt": "VARCHAR(64) NULL",
                    "issued_password": "VARCHAR(255) NULL",
                    "created_at": "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP",
                },
            )
            ensure_table_columns(
                cursor,
                "linen",
                {
                    "priority": "ENUM('Low', 'Normal', 'High', 'Urgent') NOT NULL DEFAULT 'Normal'",
                    "user_id": "VARCHAR(60) NULL",
                    "location": "VARCHAR(100) NULL",
                    "desired_date": "DATE NULL",
                    "notes": "TEXT NULL",
                },
            )
            ensure_table_columns(
                cursor,
                "dirty_collections",
                {
                    "item_type": "VARCHAR(255) NOT NULL",
                    "department": "VARCHAR(100) NOT NULL",
                    "collected_by": "VARCHAR(120) NOT NULL",
                    "support_staff_id": "VARCHAR(60) NULL",
                    "user_id": "VARCHAR(60) NULL",
                    "source": "VARCHAR(30) NOT NULL DEFAULT 'manual'",
                    "quantity": "INT UNSIGNED NOT NULL DEFAULT 0",
                    "damaged_quantity": "INT UNSIGNED NOT NULL DEFAULT 0",
                    "collected_at": "DATETIME NULL",
                    "created_at": "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP",
                },
            )
            ensure_table_columns(
                cursor,
                "linen_types",
                {
                    "type_key": "VARCHAR(60) NOT NULL",
                    "type_name": "VARCHAR(100) NOT NULL",
                    "description": "TEXT NULL",
                    "created_at": "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP",
                    "updated_at": "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP",
                },
            )
            ensure_table_columns(
                cursor,
                "linen_master",
                {
                    "linen_code": "VARCHAR(60) NULL",
                    "item_name": "VARCHAR(160) NOT NULL",
                    "item_type": "VARCHAR(60) NOT NULL DEFAULT 'bedding'",
                    "size_label": "VARCHAR(60) NULL",
                    "available": "INT UNSIGNED NOT NULL DEFAULT 0",
                    "in_use": "INT UNSIGNED NOT NULL DEFAULT 0",
                    "dirty": "INT UNSIGNED NOT NULL DEFAULT 0",
                    "in_laundry": "INT UNSIGNED NOT NULL DEFAULT 0",
                    "damaged": "INT UNSIGNED NOT NULL DEFAULT 0",
                    "total": "INT UNSIGNED NOT NULL DEFAULT 0",
                    "par_level": "INT UNSIGNED NOT NULL DEFAULT 0",
                    "department_default": "VARCHAR(100) NULL",
                    "created_at": "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP",
                    "updated_at": "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP",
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
            cursor.execute(
                """
                UPDATE support_staff
                SET issued_password = NULL
                WHERE issued_password IS NOT NULL AND issued_password <> ''
                """
            )
            seed_linen_dataset(cursor)


@app.on_event("startup")
def startup() -> None:
    ensure_schema()


def linen_rows(user: str = "", user_id: str = "") -> list[dict[str, Any]]:
    where_parts: list[str] = []
    params: list[Any] = []

    if user_id:
        where_parts.append("user_id = %s")
        params.append(user_id)
    if user:
        where_parts.append("user_name = %s")
        params.append(user)

    where = f"WHERE {' OR '.join(where_parts)}" if where_parts else ""
    return fetch_all(
        f"""
        SELECT id, user_name AS user, user_id AS userId, room_no AS roomNo, item, quantity, status,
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


def dirty_collection_rows() -> list[dict[str, Any]]:
    return fetch_all(
        """
        SELECT CAST(id AS CHAR) AS id, item_type AS itemType, department,
               collected_by AS collectedBy, support_staff_id AS supportStaffId,
               user_id AS userId, source,
               quantity, damaged_quantity AS damagedQuantity,
               collected_at AS collectedAt, created_at AS createdAt
        FROM dirty_collections
        ORDER BY collected_at DESC, id DESC
        """
    )


def linen_master_rows() -> list[dict[str, Any]]:
    return fetch_all(
        """
        SELECT id, linen_code AS linenCode, item_name AS name, item_type AS type,
               size_label AS size, available, in_use AS inUse, dirty,
               in_laundry AS inLaundry, damaged, total, par_level AS parLevel,
               department_default AS departmentDefault, created_at AS createdAt,
               updated_at AS updatedAt
        FROM linen_master
        ORDER BY item_type ASC, item_name ASC
        """
    )


def linen_type_summary_rows() -> list[dict[str, Any]]:
    return fetch_all(
        """
        SELECT
          COALESCE(t.type_key, m.item_type) AS typeKey,
          COALESCE(t.type_name, m.item_type) AS typeName,
          COUNT(m.id) AS itemCount,
          COALESCE(SUM(m.total), 0) AS total,
          COALESCE(SUM(m.available), 0) AS available,
          COALESCE(SUM(m.in_use), 0) AS inUse,
          COALESCE(SUM(m.dirty), 0) AS dirty,
          COALESCE(SUM(m.in_laundry), 0) AS inLaundry,
          COALESCE(SUM(m.damaged), 0) AS damaged
        FROM linen_master m
        LEFT JOIN linen_types t ON t.type_key = m.item_type
        GROUP BY COALESCE(t.type_key, m.item_type), COALESCE(t.type_name, m.item_type)
        ORDER BY typeName ASC
        """
    )


def department_linen_usage_rows() -> list[dict[str, Any]]:
    return fetch_all(
        """
        SELECT u.id, u.department, u.linen_master_id AS linenMasterId,
               m.item_name AS itemName, m.item_type AS itemType,
               u.par_level AS parLevel, u.usual_daily_usage AS usualDailyUsage,
               u.notes, u.updated_at AS updatedAt
        FROM department_linen_usage u
        JOIN linen_master m ON m.id = u.linen_master_id
        ORDER BY u.department ASC, m.item_name ASC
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
    user = create_public_account(input_data)
    account_label = "Admin" if user["role"] == "admin" else "Patient"
    return {"success": True, "message": f"{account_label} account registered. You can now sign in.", "user": user}


@app.get("/api/support-login-credentials")
def get_support_login_credentials(request: Request) -> dict[str, Any]:
    require_admin_request(request)
    credentials = fetch_all(
        """
        SELECT full_name AS fullName, user_id AS userId, created_at AS createdAt
        FROM support_staff
        ORDER BY created_at DESC, user_id DESC
        """
    )
    return {"success": True, "credentials": credentials}


@app.get("/api/masters")
def get_masters(request: Request) -> dict[str, Any]:
    require_admin_request(request)
    users = fetch_all(
        """
        SELECT user_id AS id, full_name AS fullName, email, phone, user_id AS userId, role, created_at AS createdAt
        FROM users
        WHERE role = 'user'
        ORDER BY created_at DESC, user_id DESC
        """
    )
    support_staff = fetch_all(
        """
        SELECT user_id AS id, full_name AS fullName, email, phone, user_id AS userId, 'support' AS role, created_at AS createdAt
        FROM support_staff
        ORDER BY created_at DESC, user_id DESC
        """
    )
    linen = linen_master_rows()
    return {"success": True, "users": users, "supportStaff": support_staff, "linen": linen}


@app.get("/api/linen-datasets")
def get_linen_datasets() -> dict[str, Any]:
    master_rows = linen_master_rows()
    totals = {
        "itemTypes": len({row["type"] for row in master_rows}),
        "items": len(master_rows),
        "total": sum(int(row.get("total") or 0) for row in master_rows),
        "available": sum(int(row.get("available") or 0) for row in master_rows),
        "inUse": sum(int(row.get("inUse") or 0) for row in master_rows),
        "dirty": sum(int(row.get("dirty") or 0) for row in master_rows),
        "inLaundry": sum(int(row.get("inLaundry") or 0) for row in master_rows),
        "damaged": sum(int(row.get("damaged") or 0) for row in master_rows),
    }
    return {
        "success": True,
        "totals": totals,
        "linenMaster": master_rows,
        "typeSummary": linen_type_summary_rows(),
        "departmentUsage": department_linen_usage_rows(),
    }


@app.post("/api/masters/users", status_code=201)
def create_master_user(input_data: MasterAccountInput, request: Request) -> dict[str, Any]:
    require_admin_request(request)
    user = create_master_account(input_data, "user")
    return {"success": True, "message": "User login credentials created.", "user": user}


@app.post("/api/masters/support-staff", status_code=201)
def create_master_support_staff(input_data: MasterAccountInput, request: Request) -> dict[str, Any]:
    require_admin_request(request)
    staff = create_master_account(input_data, "support")
    return {"success": True, "message": "Support staff login credentials created.", "staff": staff}


@app.post("/api/masters/linen", status_code=201)
def create_master_linen(input_data: MasterLinenInput, request: Request) -> dict[str, Any]:
    require_admin_request(request)
    linen_code = clean_text(input_data.linenCode).upper()
    name = clean_text(input_data.name)
    item_type = clean_text(input_data.type) or "bedding"
    size_label = clean_text(input_data.size)
    available = max(int(input_data.available or 0), 0)
    in_use = max(int(input_data.inUse or 0), 0)
    dirty = max(int(input_data.dirty or 0), 0)
    in_laundry = max(int(input_data.inLaundry or 0), 0)
    damaged = max(int(input_data.damaged or 0), 0)
    par_level = max(int(input_data.parLevel or 0), 0)
    department_default = clean_text(input_data.departmentDefault)
    total = available + in_use + dirty + in_laundry + damaged

    if not name:
        raise HTTPException(400, "Linen name is required")

    try:
        with database() as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    INSERT INTO linen_master
                      (linen_code, item_name, item_type, size_label, available, in_use, dirty,
                       in_laundry, damaged, total, par_level, department_default)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    [
                        linen_code or None,
                        name,
                        item_type,
                        size_label or None,
                        available,
                        in_use,
                        dirty,
                        in_laundry,
                        damaged,
                        total,
                        par_level,
                        department_default or None,
                    ],
                )
                item_id = cursor.lastrowid
    except pymysql.err.IntegrityError:
        raise HTTPException(409, "This linen item already exists") from None

    linen = {
        "id": item_id,
        "linenCode": linen_code,
        "name": name,
        "type": item_type,
        "size": size_label,
        "available": available,
        "inUse": in_use,
        "dirty": dirty,
        "inLaundry": in_laundry,
        "damaged": damaged,
        "total": total,
        "parLevel": par_level,
        "departmentDefault": department_default,
        "createdAt": datetime.utcnow().isoformat(),
    }
    return {"success": True, "message": "Linen master item created.", "linen": linen}


@app.post("/api/auth/login")
def login(input_data: LoginInput) -> dict[str, Any]:
    login_id = normalize_login_id(input_data.userId)
    password = input_data.password if isinstance(input_data.password, str) else ""
    requested_role = normalize_account_role(input_data.role)

    if not login_id or not password:
        raise HTTPException(400, "Login ID and password are required")
    if clean_text(input_data.role) and not requested_role:
        raise HTTPException(400, "Select Admin, User, or Staff login type")

    login_role = requested_role or role_from_user_id(login_id)
    if login_role == "support":
        user = fetch_one(
            """
            SELECT full_name AS fullName, email, phone, user_id AS userId, 'support' AS role,
                   NULL AS legacyPassword,
                   password_hash AS passwordHash, password_salt AS passwordSalt
            FROM support_staff
            WHERE user_id = %s OR LOWER(COALESCE(email, '')) = %s OR phone = %s
            """,
            [login_id, login_id.lower(), login_id],
        )
    else:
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


@app.post("/api/auth/request-reset-otp")
def request_reset_otp(input_data: ResetOtpInput) -> dict[str, Any]:
    account = reset_identity(input_data)
    otp = create_reset_otp(account)
    delivery_target = f"{account['email']} or mobile ending {account['phone'][-4:]}"
    message = f"OTP sent to your registered email/mobile ({delivery_target}). It is valid for 10 minutes."
    response: dict[str, Any] = {"success": True, "message": message}
    if os.environ.get("RETURN_RESET_OTP", "true").lower() in {"1", "true", "yes"}:
        response["debugOtp"] = otp
    return response


@app.post("/api/auth/verify-reset-otp")
def verify_password_reset_otp(input_data: ResetOtpInput) -> dict[str, Any]:
    account = reset_identity(input_data)
    verify_reset_otp(account, input_data.otp)
    return {"success": True, "message": "OTP verified. You can set a new password now."}


@app.post("/api/auth/reset-password")
def reset_password(input_data: ResetPasswordInput) -> dict[str, Any]:
    account = reset_identity(input_data)
    password = input_data.password if isinstance(input_data.password, str) else ""

    if not password:
        raise HTTPException(400, "New password is required")
    if not PASSWORD_POLICY_PATTERN.match(password):
        raise HTTPException(400, PASSWORD_POLICY_MESSAGE)

    verify_reset_otp(account, input_data.otp, consume=True)
    password_record = hash_password(password)
    with database() as connection:
        with connection.cursor() as cursor:
            if account["role"] == "support":
                cursor.execute(
                    """
                    UPDATE support_staff
                    SET password_hash = %s, password_salt = %s, issued_password = NULL
                    WHERE user_id = %s AND email = %s AND phone = %s
                    """,
                    [
                        password_record["hash"],
                        password_record["salt"],
                        account["userId"],
                        account["email"],
                        account["phone"],
                    ],
                )
            else:
                cursor.execute(
                    """
                    UPDATE users
                    SET password_hash = %s, password_salt = %s
                    WHERE user_id = %s AND email = %s AND phone = %s AND role = %s
                    """,
                    [
                        password_record["hash"],
                        password_record["salt"],
                        account["userId"],
                        account["email"],
                        account["phone"],
                        account["role"],
                    ],
                )
            if cursor.rowcount == 0:
                raise HTTPException(401, "We could not verify those account details")

    return {"success": True, "message": "Password reset successfully. You can now sign in."}


@app.get("/api/linen")
def get_linen(user: str = Query(default=""), userId: str = Query(default="")) -> list[dict[str, Any]]:
    return linen_rows(clean_text(user), clean_text(userId).upper())


@app.post("/api/linen", status_code=201)
def create_linen(input_data: LinenCreateInput) -> dict[str, Any]:
    user = clean_text(input_data.user)
    user_id = clean_text(input_data.userId).upper()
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
                  (user_name, user_id, room_no, item, quantity, priority, location, desired_date, notes)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                [user, user_id or None, room_no, item, quantity, priority, location or None, desired_date or None, notes or None],
            )
            request_id = cursor.lastrowid

    request = fetch_one(
        """
        SELECT id, user_name AS user, user_id AS userId, room_no AS roomNo, item, quantity, status,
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
        SELECT id, user_name AS user, user_id AS userId, room_no AS roomNo, item, quantity, status,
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


@app.get("/api/dirty-collections")
def get_dirty_collections() -> list[dict[str, Any]]:
    return dirty_collection_rows()


@app.post("/api/dirty-collections", status_code=201)
def create_dirty_collections(input_data: DirtyCollectionCreateInput) -> dict[str, Any]:
    records = input_data.records or []
    if not records:
        raise HTTPException(400, "At least one dirty collection record is required")

    inserted_ids: list[int] = []
    with database() as connection:
        with connection.cursor() as cursor:
            for record in records:
                item_type = clean_text(record.itemType)
                department = clean_text(record.department)
                collected_by = clean_text(record.collectedBy)
                support_staff_id = clean_text(record.supportStaffId).upper()
                user_id = clean_text(record.userId).upper()
                source = clean_text(record.source).lower()
                if source not in {"user", "support", "admin", "manual"}:
                    source = "manual"
                quantity = max(int(record.quantity or 0), 0)
                damaged_quantity = max(int(record.damagedQuantity or 0), 0)
                if damaged_quantity > quantity:
                    quantity = damaged_quantity
                collected_at = parse_client_datetime(record.collectedAt)

                if not item_type or not department or not collected_by or quantity <= 0:
                    raise HTTPException(
                        400,
                        "Item, department, collected member name, and positive quantity are required",
                    )

                cursor.execute(
                    """
                    INSERT INTO dirty_collections
                      (item_type, department, collected_by, support_staff_id, user_id, source, quantity, damaged_quantity, collected_at)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    [
                        item_type,
                        department,
                        collected_by,
                        support_staff_id or None,
                        user_id or None,
                        source,
                        quantity,
                        damaged_quantity,
                        collected_at,
                    ],
                )
                inserted_ids.append(cursor.lastrowid)

    placeholders = ", ".join(["%s"] * len(inserted_ids))
    created_records = fetch_all(
        f"""
        SELECT CAST(id AS CHAR) AS id, item_type AS itemType, department,
               collected_by AS collectedBy, support_staff_id AS supportStaffId,
               user_id AS userId, source,
               quantity, damaged_quantity AS damagedQuantity,
               collected_at AS collectedAt, created_at AS createdAt
        FROM dirty_collections
        WHERE id IN ({placeholders})
        ORDER BY id DESC
        """,
        inserted_ids,
    )
    merged_records = [*created_records, *dirty_collection_rows()]
    seen_record_ids: set[str] = set()
    deduped_records: list[dict[str, Any]] = []
    for record in merged_records:
        record_id = str(record.get("id") or "")
        if record_id in seen_record_ids:
            continue

        seen_record_ids.add(record_id)
        deduped_records.append(record)

    with database() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO operational_state (state_key, state_json)
                VALUES (%s, %s)
                ON DUPLICATE KEY UPDATE state_json = VALUES(state_json)
                """,
                ["dirtyCollections", json.dumps(deduped_records)],
            )
    return {
        "success": True,
        "message": "Dirty collection saved",
        "records": created_records,
    }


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
    table_dirty_collections = dirty_collection_rows()
    if table_dirty_collections:
        state["dirtyCollections"] = table_dirty_collections
    table_linen_master = linen_master_rows()
    if table_linen_master and not state.get("items"):
        state["items"] = [
            {
                "id": f"master-{row['id']}",
                "name": row["name"],
                "type": row["type"],
                "total": row["total"],
                "available": row["available"],
                "inUse": row["inUse"],
                "dirty": row["dirty"],
                "parLevel": row["parLevel"],
                "category": row["type"],
                "clean": row["available"],
            }
            for row in table_linen_master
        ]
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
