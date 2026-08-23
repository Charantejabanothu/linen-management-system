from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import signal
import sqlite3
import sys
import threading
import time
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse


PORT = int(os.environ.get("PORT", "5000"))
ROOT_DIR = Path(__file__).resolve().parents[1]
STATE_FILE = Path(
    os.environ.get(
        "PYTHON_BACKEND_STATE_FILE",
        str(ROOT_DIR / "runtime-logs" / "python-backend-state.json"),
    )
)
DB_FILE = Path(
    os.environ.get(
        "PYTHON_BACKEND_DB_FILE",
        str(ROOT_DIR / "runtime-logs" / "python-backend.sqlite3"),
    )
)
USER_UI_URL = os.environ.get("USER_UI_URL", "http://localhost:5174")
ADMIN_UI_URL = os.environ.get("ADMIN_UI_URL", "http://localhost:5175")

ALLOWED_STATUSES = {"Accepted", "Rejected", "Issued", "Received", "Completed"}
ALLOWED_PRIORITIES = {"Low", "Normal", "High", "Urgent"}
OPERATIONAL_STATE_KEYS = {"items", "batches", "cycleTimingRules", "staff", "logs", "dirtyCollections", "cleaningRecords", "storeSubmissions", "requestInventoryAssignments", "dirtyCollectionInventoryAssignments"}
PASSWORD_POLICY_MESSAGE = (
    "Password must be at least 8 characters and include a letter, number, "
    "and special character, e.g. Charan@14"
)
PASSWORD_POLICY_PATTERN = re.compile(
    r"^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,}$"
)

state_lock = threading.RLock()
client_lock = threading.RLock()
sse_clients: dict[str, set[BaseHTTPRequestHandler]] = {
    "requests": set(),
    "complaints": set(),
    "feedback": set(),
    "operational-state": set(),
}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def default_state() -> dict[str, Any]:
    return {
        "users": [],
        "linen": [],
        "complaints": [],
        "feedback": [],
        "operations": {},
        "counters": {
            "users": 0,
            "linen": 0,
            "complaints": 0,
            "feedback": 0,
        },
    }


def load_state() -> dict[str, Any]:
    STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
    if not STATE_FILE.exists():
        state = default_state()
        save_state(state)
        return state

    try:
        loaded = json.loads(STATE_FILE.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        loaded = default_state()

    state = default_state()
    state.update({key: loaded.get(key, state[key]) for key in state})
    return state


def save_state(state: dict[str, Any]) -> None:
    STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
    STATE_FILE.write_text(json.dumps(state, indent=2), encoding="utf-8")


STATE = load_state()


def open_database() -> sqlite3.Connection:
    DB_FILE.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DB_FILE, timeout=10)
    connection.row_factory = sqlite3.Row
    return connection


def row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    return {key: row[key] for key in row.keys()}


def initialize_database() -> None:
    with open_database() as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              fullName TEXT NOT NULL,
              email TEXT,
              phone TEXT,
              userId TEXT NOT NULL UNIQUE,
              role TEXT NOT NULL,
              department TEXT,
              legacyPassword TEXT,
              passwordHash TEXT,
              passwordSalt TEXT,
              passwordSaltEncoding TEXT DEFAULT 'hex',
              createdAt TEXT
            );

            CREATE TABLE IF NOT EXISTS support_staff (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              fullName TEXT NOT NULL,
              email TEXT UNIQUE,
              phone TEXT UNIQUE,
              userId TEXT NOT NULL UNIQUE,
              passwordHash TEXT,
              passwordSalt TEXT,
              passwordSaltEncoding TEXT DEFAULT 'hex',
              createdAt TEXT
            );

            CREATE TABLE IF NOT EXISTS linen (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              "user" TEXT NOT NULL,
              userId TEXT,
              roomNo TEXT NOT NULL,
              item TEXT NOT NULL,
              quantity INTEGER NOT NULL,
              status TEXT NOT NULL,
              priority TEXT NOT NULL,
              location TEXT,
              desiredDate TEXT,
              notes TEXT,
              createdAt TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS dirty_collections (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              itemType TEXT NOT NULL,
              department TEXT NOT NULL,
              collectedBy TEXT NOT NULL,
              supportStaffId TEXT,
              userId TEXT,
              source TEXT NOT NULL DEFAULT 'manual',
              quantity INTEGER NOT NULL,
              collectedAt TEXT NOT NULL,
              createdAt TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS linen_types (
              typeKey TEXT PRIMARY KEY,
              typeName TEXT NOT NULL UNIQUE,
              description TEXT,
              createdAt TEXT,
              updatedAt TEXT
            );

            CREATE TABLE IF NOT EXISTS linen_master (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              linenCode TEXT UNIQUE,
              itemName TEXT NOT NULL UNIQUE,
              itemType TEXT NOT NULL DEFAULT 'bedding',
              sizeLabel TEXT,
              available INTEGER NOT NULL DEFAULT 0,
              inUse INTEGER NOT NULL DEFAULT 0,
              dirty INTEGER NOT NULL DEFAULT 0,
              inLaundry INTEGER NOT NULL DEFAULT 0,
              damaged INTEGER NOT NULL DEFAULT 0,
              total INTEGER NOT NULL DEFAULT 0,
              parLevel INTEGER NOT NULL DEFAULT 0,
              departmentDefault TEXT,
              createdAt TEXT,
              updatedAt TEXT
            );

            CREATE TABLE IF NOT EXISTS department_linen_usage (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              department TEXT NOT NULL,
              linenMasterId INTEGER NOT NULL,
              parLevel INTEGER NOT NULL DEFAULT 0,
              usualDailyUsage INTEGER NOT NULL DEFAULT 0,
              notes TEXT,
              createdAt TEXT,
              updatedAt TEXT,
              UNIQUE(department, linenMasterId)
            );

            CREATE TABLE IF NOT EXISTS linen_movements (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              linenMasterId INTEGER,
              itemName TEXT NOT NULL,
              movementType TEXT NOT NULL,
              department TEXT,
              quantity INTEGER NOT NULL,
              actor TEXT,
              referenceType TEXT,
              referenceId TEXT,
              movementAt TEXT NOT NULL,
              createdAt TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS linen_loss_damage (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              linenMasterId INTEGER,
              itemName TEXT NOT NULL,
              department TEXT,
              quantity INTEGER NOT NULL,
              reason TEXT NOT NULL,
              reportedBy TEXT,
              notes TEXT,
              reportedAt TEXT NOT NULL,
              createdAt TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS complaints (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              "user" TEXT NOT NULL,
              userId TEXT,
              roomNo TEXT NOT NULL,
              item TEXT NOT NULL,
              quantity INTEGER NOT NULL,
              location TEXT,
              description TEXT NOT NULL,
              status TEXT NOT NULL,
              responseMessage TEXT,
              respondedAt TEXT,
              createdAt TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS feedback (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              "user" TEXT NOT NULL,
              userId TEXT,
              rating INTEGER NOT NULL,
              comments TEXT,
              createdAt TEXT NOT NULL
            );
            """
        )

        dirty_collection_columns = {
            row["name"]
            for row in connection.execute("PRAGMA table_info(dirty_collections)").fetchall()
        }
        if "userId" not in dirty_collection_columns:
            connection.execute("ALTER TABLE dirty_collections ADD COLUMN userId TEXT")
        if "source" not in dirty_collection_columns:
            connection.execute("ALTER TABLE dirty_collections ADD COLUMN source TEXT NOT NULL DEFAULT 'manual'")

        linen_columns = {
            row["name"]
            for row in connection.execute("PRAGMA table_info(linen)").fetchall()
        }
        if "userId" not in linen_columns:
            connection.execute("ALTER TABLE linen ADD COLUMN userId TEXT")

        seed_database_table(connection, "users", STATE.get("users", []), [
            "id", "fullName", "email", "phone", "userId", "role", "department",
            "legacyPassword", "passwordHash", "passwordSalt", "passwordSaltEncoding", "createdAt",
        ])
        seed_database_table(connection, "linen", STATE.get("linen", []), [
            "id", "user", "userId", "roomNo", "item", "quantity", "status", "priority",
            "location", "desiredDate", "notes", "createdAt",
        ])
        seed_database_table(connection, "complaints", STATE.get("complaints", []), [
            "id", "user", "userId", "roomNo", "item", "quantity", "location",
            "description", "status", "responseMessage", "respondedAt", "createdAt",
        ])
        seed_database_table(connection, "feedback", STATE.get("feedback", []), [
            "id", "user", "userId", "rating", "comments", "createdAt",
        ])


def seed_database_table(
    connection: sqlite3.Connection,
    table: str,
    rows: list[dict[str, Any]],
    columns: list[str],
) -> None:
    if not rows:
        return

    placeholders = ", ".join("?" for _ in columns)
    column_sql = ", ".join(f'"{column}"' for column in columns)
    sql = f'INSERT OR REPLACE INTO "{table}" ({column_sql}) VALUES ({placeholders})'
    values = [[row.get(column) for column in columns] for row in rows]
    connection.executemany(sql, values)


initialize_database()


def next_id(state: dict[str, Any], key: str) -> int:
    state["counters"][key] = int(state["counters"].get(key, 0)) + 1
    return state["counters"][key]


def clean_text(value: Any) -> str:
    return value.strip() if isinstance(value, str) else ""


def role_from_user_id(user_id: str) -> str:
    if user_id.startswith("ADMIN"):
        return "admin"
    if user_id.startswith("SUPPORT"):
        return "support"
    if user_id.startswith("USER"):
        return "user"
    return ""


def normalize_account_role(role: Any) -> str:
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


def redirect_url(role: str) -> str:
    return ADMIN_UI_URL if role in {"admin", "support"} else USER_UI_URL


def get_salt_bytes(salt: str, salt_encoding: str = "hex") -> bytes:
    if salt_encoding == "utf8":
        return salt.encode("utf-8")
    try:
        return bytes.fromhex(salt)
    except ValueError:
        return salt.encode("utf-8")


def hash_password(password: str, salt: str | None = None, salt_encoding: str = "hex") -> dict[str, str]:
    salt = salt or secrets.token_hex(16)
    password_hash = hashlib.scrypt(
        password.encode("utf-8"),
        salt=get_salt_bytes(salt, salt_encoding),
        n=16384,
        r=8,
        p=1,
        dklen=64,
    ).hex()
    return {"salt": salt, "hash": password_hash}


def verify_password(
    password: str,
    salt: str,
    expected_hash: str,
    salt_encoding: str = "hex",
) -> bool:
    actual_hash = hash_password(password, salt, salt_encoding)["hash"]
    return secrets.compare_digest(actual_hash, expected_hash)


def public_user(user: dict[str, Any]) -> dict[str, Any]:
    return {
        "fullName": user["fullName"],
        "email": user.get("email", ""),
        "phone": user.get("phone", ""),
        "userId": user["userId"],
        "role": user["role"],
    }


def linen_rows(user: str = "", user_id: str = "") -> list[dict[str, Any]]:
    with open_database() as connection:
        if user_id and user:
            rows = connection.execute(
                'SELECT * FROM linen WHERE userId = ? OR "user" = ? ORDER BY createdAt DESC, id DESC',
                [user_id, user],
            ).fetchall()
        elif user_id:
            rows = connection.execute(
                "SELECT * FROM linen WHERE userId = ? ORDER BY createdAt DESC, id DESC",
                [user_id],
            ).fetchall()
        elif user:
            rows = connection.execute(
                'SELECT * FROM linen WHERE "user" = ? ORDER BY createdAt DESC, id DESC',
                [user],
            ).fetchall()
        else:
            rows = connection.execute(
                "SELECT * FROM linen ORDER BY createdAt DESC, id DESC",
            ).fetchall()
    return [row_to_dict(row) for row in rows]


def complaint_rows() -> list[dict[str, Any]]:
    with open_database() as connection:
        rows = connection.execute(
            "SELECT * FROM complaints ORDER BY createdAt DESC, id DESC",
        ).fetchall()
    return [row_to_dict(row) for row in rows]


def feedback_rows() -> list[dict[str, Any]]:
    with open_database() as connection:
        rows = connection.execute(
            "SELECT * FROM feedback ORDER BY createdAt DESC, id DESC",
        ).fetchall()
    return [row_to_dict(row) for row in rows]


def dirty_collection_rows() -> list[dict[str, Any]]:
    with open_database() as connection:
        rows = connection.execute(
            "SELECT * FROM dirty_collections ORDER BY collectedAt DESC, id DESC",
        ).fetchall()
    return [{**row_to_dict(row), "id": str(row["id"])} for row in rows]


def sync_database_lists_to_state() -> None:
    STATE["linen"] = linen_rows()
    STATE["complaints"] = complaint_rows()
    STATE["feedback"] = feedback_rows()
    STATE["counters"]["linen"] = max([0, *[int(row.get("id", 0)) for row in STATE["linen"]]])
    STATE["counters"]["complaints"] = max([0, *[int(row.get("id", 0)) for row in STATE["complaints"]]])
    STATE["counters"]["feedback"] = max([0, *[int(row.get("id", 0)) for row in STATE["feedback"]]])


def send_sse(handler: BaseHTTPRequestHandler, event_name: str, payload: Any) -> None:
    body = f"event: {event_name}\ndata: {json.dumps(payload)}\n\n".encode("utf-8")
    handler.connection.settimeout(1)
    handler.wfile.write(body)
    handler.wfile.flush()


def broadcast(event_name: str, payload: Any) -> None:
    with client_lock:
        clients = list(sse_clients.get(event_name, set()))

    stale_clients: list[BaseHTTPRequestHandler] = []
    for client in clients:
        try:
            send_sse(client, event_name, payload)
        except (BrokenPipeError, ConnectionError, OSError):
            stale_clients.append(client)

    if stale_clients:
        with client_lock:
            for client in stale_clients:
                sse_clients[event_name].discard(client)


def broadcast_async(event_name: str, payload: Any) -> None:
    thread = threading.Thread(
        target=broadcast,
        args=(event_name, payload),
        daemon=True,
    )
    thread.start()


class LinenApiHandler(BaseHTTPRequestHandler):
    server_version = "PythonLinenBackend/1.0"

    def log_message(self, format: str, *args: Any) -> None:
        print(f"{self.address_string()} - {format % args}")

    def end_headers(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)

        try:
            if path == "/api/health":
                self.json_response(
                    {
                        "success": True,
                        "database": "sqlite",
                        "databaseFile": str(DB_FILE),
                        "backupStateFile": str(STATE_FILE),
                        "checkedAt": now_iso(),
                    }
                )
            elif path == "/api/operations":
                with state_lock:
                    operations = dict(STATE["operations"])
                    table_dirty_collections = dirty_collection_rows()
                    if table_dirty_collections:
                        operations["dirtyCollections"] = table_dirty_collections
                self.json_response({"success": True, "state": operations})
            elif path == "/api/operations/events":
                self.handle_sse("operational-state", None)
            elif path == "/api/linen/events":
                with state_lock:
                    rows = linen_rows()
                self.handle_sse("requests", rows)
            elif path == "/api/complaints/events":
                with state_lock:
                    rows = complaint_rows()
                self.handle_sse("complaints", rows)
            elif path == "/api/feedback/events":
                with state_lock:
                    rows = feedback_rows()
                self.handle_sse("feedback", rows)
            elif path == "/api/linen":
                user = clean_text(query.get("user", [""])[0])
                user_id = clean_text(query.get("userId", [""])[0]).upper()
                with state_lock:
                    rows = linen_rows(user, user_id)
                self.json_response(rows)
            elif path == "/api/complaints":
                with state_lock:
                    rows = complaint_rows()
                self.json_response(rows)
            elif path == "/api/feedback":
                with state_lock:
                    rows = feedback_rows()
                self.json_response(rows)
            elif path == "/api/dirty-collections":
                with state_lock:
                    rows = dirty_collection_rows()
                self.json_response(rows)
            else:
                self.not_found()
        except Exception as error:
            self.error_response(str(error))

    def do_POST(self) -> None:
        path = urlparse(self.path).path
        body = self.read_json()

        try:
            if path == "/api/auth/register":
                self.register(body)
            elif path == "/api/auth/login":
                self.login(body)
            elif path == "/api/auth/reset-password":
                self.reset_password(body)
            elif path == "/api/linen":
                self.create_linen_request(body)
            elif path == "/api/complaints":
                self.create_complaint(body)
            elif path == "/api/feedback":
                self.create_feedback(body)
            elif path == "/api/dirty-collections":
                self.create_dirty_collections(body)
            else:
                self.not_found()
        except Exception as error:
            self.error_response(str(error))

    def do_PUT(self) -> None:
        path = urlparse(self.path).path
        body = self.read_json()

        if path.startswith("/api/operations/"):
            key = path.rsplit("/", 1)[-1]
            self.update_operation(key, body)
            return

        self.not_found()

    def do_PATCH(self) -> None:
        path = urlparse(self.path).path
        body = self.read_json()
        parts = path.strip("/").split("/")

        if len(parts) == 4 and parts[:2] == ["api", "linen"] and parts[3] == "status":
            self.update_linen_status(parts[2], body)
            return

        if (
            len(parts) == 5
            and parts[:2] == ["api", "complaints"]
            and parts[3] == "response"
        ):
            self.update_complaint_response(parts[2], body)
            return

        self.not_found()

    def read_json(self) -> dict[str, Any]:
        content_length = int(self.headers.get("Content-Length", "0") or "0")
        if content_length <= 0:
            return {}

        raw = self.rfile.read(content_length).decode("utf-8")
        if not raw:
            return {}
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, dict) else {}

    def json_response(self, payload: Any, status: int = HTTPStatus.OK) -> None:
        data = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def error_response(self, message: str, status: int = HTTPStatus.INTERNAL_SERVER_ERROR) -> None:
        self.json_response({"message": message}, status)

    def not_found(self) -> None:
        self.error_response("Route not found", HTTPStatus.NOT_FOUND)

    def handle_sse(self, event_name: str, initial_payload: Any) -> None:
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Connection", "keep-alive")
        self.end_headers()

        with client_lock:
            sse_clients[event_name].add(self)

        try:
            if initial_payload is not None:
                send_sse(self, event_name, initial_payload)

            while True:
                self.wfile.write(b": keep-alive\n\n")
                self.wfile.flush()
                time.sleep(20)
        except (BrokenPipeError, ConnectionError, OSError):
            pass
        finally:
            with client_lock:
                sse_clients[event_name].discard(self)

    def register(self, body: dict[str, Any]) -> None:
        full_name = clean_text(body.get("fullName"))
        email = clean_text(body.get("email")).lower()
        phone = clean_text(body.get("phone"))
        user_id = clean_text(body.get("userId")).upper()
        password = body.get("password") if isinstance(body.get("password"), str) else ""
        role = normalize_account_role(body.get("role"))

        if not all([full_name, email, phone, user_id, password]):
            self.error_response(
                "Full name, email, phone number, login ID, and password are required",
                HTTPStatus.BAD_REQUEST,
            )
            return

        if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email):
            self.error_response("Please enter a valid email address", HTTPStatus.BAD_REQUEST)
            return

        if not re.match(r"^\d{10}$", phone):
            self.error_response("Phone number must contain exactly 10 digits", HTTPStatus.BAD_REQUEST)
            return

        if role not in {"user", "admin"}:
            self.error_response("Select Admin or User account type", HTTPStatus.BAD_REQUEST)
            return

        if not PASSWORD_POLICY_PATTERN.match(password):
            self.error_response(PASSWORD_POLICY_MESSAGE, HTTPStatus.BAD_REQUEST)
            return

        with state_lock:
            duplicate = any(
                user["userId"] == user_id or user.get("email") == email or user.get("phone") == phone
                for user in STATE["users"]
            )
            with open_database() as connection:
                support_duplicate = connection.execute(
                    """
                    SELECT id FROM support_staff
                    WHERE userId = ? OR LOWER(COALESCE(email, '')) = ? OR phone = ?
                    """,
                    [user_id, email, phone],
                ).fetchone()
            if duplicate:
                self.error_response(
                    "This login ID, email, or phone number is already registered",
                    HTTPStatus.CONFLICT,
                )
                return
            if support_duplicate:
                self.error_response(
                    "This login ID, email, or phone number is already registered",
                    HTTPStatus.CONFLICT,
                )
                return

            password_record = hash_password(password)
            user = {
                "id": next_id(STATE, "users"),
                "fullName": full_name,
                "email": email,
                "phone": phone,
                "userId": user_id,
                "role": role,
                "passwordHash": password_record["hash"],
                "passwordSalt": password_record["salt"],
                "passwordSaltEncoding": "hex",
                "createdAt": now_iso(),
            }
            STATE["users"].append(user)
            save_state(STATE)

        self.json_response(
            {
                "success": True,
                "message": "Registration successful. You can now sign in.",
                "user": public_user(user),
            },
            HTTPStatus.CREATED,
        )

    def login(self, body: dict[str, Any]) -> None:
        user_id = clean_text(body.get("userId")).upper()
        password = body.get("password") if isinstance(body.get("password"), str) else ""
        requested_role = normalize_account_role(body.get("role"))
        role = requested_role or role_from_user_id(user_id)

        if not user_id or not password:
            self.error_response("Login ID and password are required", HTTPStatus.BAD_REQUEST)
            return

        if not role:
            self.error_response("Select Admin, User, or Staff login type", HTTPStatus.BAD_REQUEST)
            return

        if requested_role and requested_role != role:
            self.error_response(f"This ID is registered for {role} login", HTTPStatus.FORBIDDEN)
            return

        if requested_role == "support" or role == "support":
            with open_database() as connection:
                row = connection.execute(
                    "SELECT * FROM support_staff WHERE userId = ?",
                    [user_id],
                ).fetchone()
                user = {**row_to_dict(row), "role": "support"} if row else None
        else:
            with state_lock:
                user = next((candidate for candidate in STATE["users"] if candidate["userId"] == user_id), None)

        if user and requested_role and requested_role != user.get("role"):
            self.error_response(f"This ID is registered for {user['role']} login", HTTPStatus.FORBIDDEN)
            return

        password_matches = False
        if user and user.get("passwordSalt") and user.get("passwordHash"):
            password_matches = verify_password(
                password,
                user["passwordSalt"],
                user["passwordHash"],
                user.get("passwordSaltEncoding", "hex"),
            )

        if user and not password_matches and user.get("legacyPassword") == password:
            password_matches = True
            password_record = hash_password(password)
            with state_lock:
                user["passwordHash"] = password_record["hash"]
                user["passwordSalt"] = password_record["salt"]
                user["passwordSaltEncoding"] = "hex"
                user["legacyPassword"] = None
                save_state(STATE)

        if not user or not password_matches:
            self.error_response("Invalid login ID or password", HTTPStatus.UNAUTHORIZED)
            return

        self.json_response(
            {
                "success": True,
                "message": "Login successful",
                "redirectUrl": redirect_url(user["role"]),
                "user": {
                    "fullName": user["fullName"],
                    "userId": user["userId"],
                    "role": user["role"],
                },
            }
        )

    def reset_password(self, body: dict[str, Any]) -> None:
        user_id = clean_text(body.get("userId")).upper()
        email = clean_text(body.get("email")).lower()
        phone = clean_text(body.get("phone"))
        password = body.get("password") if isinstance(body.get("password"), str) else ""
        requested_role = normalize_account_role(body.get("role"))

        if not all([user_id, email, phone, password]):
            self.error_response(
                "Login ID, registered email, phone number, and a new password are required",
                HTTPStatus.BAD_REQUEST,
            )
            return

        role = requested_role or role_from_user_id(user_id)
        if not role:
            self.error_response("Select Admin, User, or Staff account type", HTTPStatus.BAD_REQUEST)
            return

        if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email) or not re.match(r"^\d{10}$", phone):
            self.error_response(
                "Enter the registered email address and 10 digit phone number",
                HTTPStatus.BAD_REQUEST,
            )
            return

        if not PASSWORD_POLICY_PATTERN.match(password):
            self.error_response(PASSWORD_POLICY_MESSAGE, HTTPStatus.BAD_REQUEST)
            return

        password_record = hash_password(password)
        if role == "support":
            with open_database() as connection:
                cursor = connection.execute(
                    """
                    UPDATE support_staff
                    SET passwordHash = ?, passwordSalt = ?, passwordSaltEncoding = ?
                    WHERE userId = ? AND email = ? AND phone = ?
                    """,
                    [password_record["hash"], password_record["salt"], "hex", user_id, email, phone],
                )
                connection.commit()
                if cursor.rowcount == 0:
                    self.error_response("We could not verify those account details", HTTPStatus.UNAUTHORIZED)
                    return
        else:
            with state_lock:
                user = next(
                    (
                        candidate
                        for candidate in STATE["users"]
                        if candidate["userId"] == user_id
                        and candidate.get("email") == email
                        and candidate.get("phone") == phone
                        and candidate.get("role") == role
                    ),
                    None,
                )
                if not user:
                    self.error_response("We could not verify those account details", HTTPStatus.UNAUTHORIZED)
                    return

                user["passwordHash"] = password_record["hash"]
                user["passwordSalt"] = password_record["salt"]
                user["passwordSaltEncoding"] = "hex"
                user["legacyPassword"] = None
                save_state(STATE)

        self.json_response(
            {"success": True, "message": "Password reset successfully. You can now sign in."}
        )

    def create_linen_request(self, body: dict[str, Any]) -> None:
        user = clean_text(body.get("user"))
        user_id = clean_text(body.get("userId")).upper()
        room_no = clean_text(body.get("roomNo"))
        item = clean_text(body.get("item"))
        quantity = int(body.get("quantity") or 0)
        priority = body.get("priority") if body.get("priority") in ALLOWED_PRIORITIES else "Normal"
        location = clean_text(body.get("location"))
        desired_date = clean_text(body.get("desiredDate"))
        notes = clean_text(body.get("notes"))

        if desired_date and not re.match(r"^\d{4}-\d{2}-\d{2}$", desired_date):
            desired_date = ""

        if not user or not room_no or not item or quantity <= 0:
            self.error_response(
                "User, room number, item, and a positive integer quantity are required",
                HTTPStatus.BAD_REQUEST,
            )
            return

        created_at = now_iso()
        with state_lock, open_database() as connection:
            cursor = connection.execute(
                """INSERT INTO linen
                   ("user", userId, roomNo, item, quantity, status, priority, location, desiredDate, notes, createdAt)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                [
                    user,
                    user_id or None,
                    room_no,
                    item,
                    quantity,
                    "Pending",
                    priority,
                    location or None,
                    desired_date or None,
                    notes or None,
                    created_at,
                ],
            )
            request = row_to_dict(
                connection.execute(
                    "SELECT * FROM linen WHERE id = ?",
                    [cursor.lastrowid],
                ).fetchone()
            )
            connection.commit()
            sync_database_lists_to_state()
            save_state(STATE)
            rows = linen_rows()

        broadcast_async("requests", rows)
        self.json_response(
            {"success": True, "message": "Request sent to admin", "request": request},
            HTTPStatus.CREATED,
        )

    def create_complaint(self, body: dict[str, Any]) -> None:
        user = clean_text(body.get("user"))
        user_id = clean_text(body.get("userId"))
        room_no = clean_text(body.get("roomNo"))
        item = clean_text(body.get("item"))
        quantity = int(body.get("quantity") or 0)
        location = clean_text(body.get("location"))
        description = clean_text(body.get("description"))

        if not user or not room_no or not item or quantity <= 0 or not description:
            self.error_response(
                "User, room number, item, quantity, and complaint details are required",
                HTTPStatus.BAD_REQUEST,
            )
            return

        created_at = now_iso()
        with state_lock, open_database() as connection:
            cursor = connection.execute(
                """INSERT INTO complaints
                   ("user", userId, roomNo, item, quantity, location, description, status, responseMessage, respondedAt, createdAt)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                [
                    user,
                    user_id or None,
                    room_no,
                    item,
                    quantity,
                    location or None,
                    description,
                    "Open",
                    None,
                    None,
                    created_at,
                ],
            )
            complaint = row_to_dict(
                connection.execute(
                    "SELECT * FROM complaints WHERE id = ?",
                    [cursor.lastrowid],
                ).fetchone()
            )
            connection.commit()
            sync_database_lists_to_state()
            save_state(STATE)
            rows = complaint_rows()

        broadcast_async("complaints", rows)
        self.json_response(
            {"success": True, "message": "Complaint submitted to admin", "complaint": complaint},
            HTTPStatus.CREATED,
        )

    def create_feedback(self, body: dict[str, Any]) -> None:
        user = clean_text(body.get("user"))
        user_id = clean_text(body.get("userId"))
        rating = int(body.get("rating") or 0)
        comments = clean_text(body.get("comments"))

        if not user or rating < 1 or rating > 5:
            self.error_response("User and a rating between 1 and 5 are required", HTTPStatus.BAD_REQUEST)
            return

        created_at = now_iso()
        with state_lock, open_database() as connection:
            cursor = connection.execute(
                """INSERT INTO feedback
                   ("user", userId, rating, comments, createdAt)
                   VALUES (?, ?, ?, ?, ?)""",
                [user, user_id or None, rating, comments or None, created_at],
            )
            feedback = row_to_dict(
                connection.execute(
                    "SELECT * FROM feedback WHERE id = ?",
                    [cursor.lastrowid],
                ).fetchone()
            )
            connection.commit()
            sync_database_lists_to_state()
            save_state(STATE)
            rows = feedback_rows()

        broadcast_async("feedback", rows)
        self.json_response(
            {"success": True, "message": "Feedback submitted to admin", "feedback": feedback},
            HTTPStatus.CREATED,
        )

    def create_dirty_collections(self, body: dict[str, Any]) -> None:
        records = body.get("records") if isinstance(body.get("records"), list) else []
        if not records:
            self.error_response("At least one dirty collection record is required", HTTPStatus.BAD_REQUEST)
            return

        created_at = now_iso()
        inserted_ids: list[int] = []
        with state_lock, open_database() as connection:
            for record in records:
                item_type = clean_text(record.get("itemType")) if isinstance(record, dict) else ""
                department = clean_text(record.get("department")) if isinstance(record, dict) else ""
                collected_by = clean_text(record.get("collectedBy")) if isinstance(record, dict) else ""
                support_staff_id = clean_text(record.get("supportStaffId")).upper() if isinstance(record, dict) else ""
                user_id = clean_text(record.get("userId")).upper() if isinstance(record, dict) else ""
                source = clean_text(record.get("source")).lower() if isinstance(record, dict) else ""
                if source not in {"user", "support", "admin", "manual"}:
                    source = "manual"
                collected_at = clean_text(record.get("collectedAt")) if isinstance(record, dict) else ""
                quantity = int(record.get("quantity") or 0) if isinstance(record, dict) else 0

                if not item_type or not department or not collected_by or quantity <= 0:
                    self.error_response(
                        "Item, department, collected member name, and positive quantity are required",
                        HTTPStatus.BAD_REQUEST,
                    )
                    return

                cursor = connection.execute(
                    """
                    INSERT INTO dirty_collections
                      (itemType, department, collectedBy, supportStaffId, userId, source, quantity, collectedAt, createdAt)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    [
                        item_type,
                        department,
                        collected_by,
                        support_staff_id or None,
                        user_id or None,
                        source,
                        quantity,
                        collected_at or created_at,
                        created_at,
                    ],
                )
                inserted_ids.append(int(cursor.lastrowid))

            connection.commit()
            rows = dirty_collection_rows()
            created_records = [record for record in rows if int(record["id"]) in inserted_ids]

            operations = STATE.setdefault("operations", {})
            existing_records = operations.get("dirtyCollections") if isinstance(operations.get("dirtyCollections"), list) else []
            operations["dirtyCollections"] = [*created_records, *existing_records]
            save_state(STATE)

        broadcast_async("operational-state", {"key": "dirtyCollections", "value": STATE["operations"]["dirtyCollections"]})
        self.json_response(
            {"success": True, "message": "Dirty collection saved", "records": created_records},
            HTTPStatus.CREATED,
        )

    def update_operation(self, key: str, body: dict[str, Any]) -> None:
        if key not in OPERATIONAL_STATE_KEYS:
            self.error_response("Unknown operational state key", HTTPStatus.BAD_REQUEST)
            return

        value = body.get("value") if "value" in body else body
        with state_lock:
            STATE["operations"][key] = value
            save_state(STATE)

        broadcast_async("operational-state", {"key": key, "value": value})
        self.json_response({"success": True, "key": key, "value": value})

    def update_linen_status(self, request_id: str, body: dict[str, Any]) -> None:
        try:
            id_value = int(request_id)
        except ValueError:
            id_value = 0

        status = body.get("status")
        if id_value <= 0 or status not in ALLOWED_STATUSES:
            self.error_response("Invalid request id or status", HTTPStatus.BAD_REQUEST)
            return

        with state_lock, open_database() as connection:
            connection.execute(
                "UPDATE linen SET status = ? WHERE id = ?",
                [status, id_value],
            )
            request_row = connection.execute(
                "SELECT * FROM linen WHERE id = ?",
                [id_value],
            ).fetchone()
            request = row_to_dict(request_row) if request_row else None
            if not request:
                self.error_response("Request not found", HTTPStatus.NOT_FOUND)
                return
            connection.commit()
            sync_database_lists_to_state()
            save_state(STATE)
            rows = linen_rows()

        broadcast_async("requests", rows)
        self.json_response({"success": True, "request": request})

    def update_complaint_response(self, complaint_id: str, body: dict[str, Any]) -> None:
        try:
            id_value = int(complaint_id)
        except ValueError:
            id_value = 0

        response_message = clean_text(body.get("responseMessage"))
        if id_value <= 0 or not response_message:
            self.error_response(
                "Valid complaint id and response message are required",
                HTTPStatus.BAD_REQUEST,
            )
            return

        responded_at = now_iso()
        with state_lock, open_database() as connection:
            connection.execute(
                "UPDATE complaints SET responseMessage = ?, respondedAt = ?, status = 'In Review' WHERE id = ?",
                [response_message, responded_at, id_value],
            )
            complaint_row = connection.execute(
                "SELECT * FROM complaints WHERE id = ?",
                [id_value],
            ).fetchone()
            complaint = row_to_dict(complaint_row) if complaint_row else None
            if not complaint:
                self.error_response("Complaint not found", HTTPStatus.NOT_FOUND)
                return
            connection.commit()
            sync_database_lists_to_state()
            save_state(STATE)
            rows = complaint_rows()

        broadcast_async("complaints", rows)
        self.json_response({"success": True, "complaint": complaint})


def main() -> int:
    server = ThreadingHTTPServer(("localhost", PORT), LinenApiHandler)

    def shutdown(_signum: int, _frame: Any) -> None:
        server.shutdown()

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    print(f"Python backend running on http://localhost:{PORT}")
    print(f"State file: {STATE_FILE}")

    try:
        server.serve_forever()
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
