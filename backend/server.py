"""
Restaurant Inventory & Branch Management — FastAPI backend.

Multi-tenant: each Restaurant is a tenant. All data is scoped by restaurant_id
that comes from the JWT. Roles: owner, manager, staff.
"""
from __future__ import annotations

import logging
import os
import random
import re
import string
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, List, Literal, Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import bcrypt
import certifi
import jwt
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Query, status
from fastapi.responses import JSONResponse
from fastapi.routing import APIRouter
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field
from pymongo.errors import PyMongoError
from starlette.requests import Request
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

# ---------------------------------------------------------------- setup ----
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGORITHM = os.environ.get("JWT_ALGORITHM", "HS256")
JWT_EXPIRE_HOURS = int(os.environ.get("JWT_EXPIRE_HOURS", "168"))
EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY")


def redact_mongo_url(url: str) -> str:
    return re.sub(r"//([^:@]+):([^@]+)@", "//***:***@", url)


mongo_client_options: dict[str, Any] = {"serverSelectionTimeoutMS": 10000}
mongo_url_lower = MONGO_URL.lower()
if MONGO_URL.startswith("mongodb+srv://") or "tls=true" in mongo_url_lower or "ssl=true" in mongo_url_lower:
    mongo_client_options.update({"tls": True, "tlsCAFile": certifi.where()})

client = AsyncIOMotorClient(MONGO_URL, **mongo_client_options)
db = client[DB_NAME]

app = FastAPI(title="Restaurant Inventory API")
api = APIRouter(prefix="/api")
security = HTTPBearer(auto_error=True)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger("inventory")


@app.exception_handler(PyMongoError)
async def database_exception_handler(request: Request, exc: PyMongoError):
    logger.exception("Database error while handling %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"detail": "Database unavailable. Please try again."},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error while handling %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Internal server error"},
    )

Role = Literal["owner", "manager", "staff"]
MovementType = Literal[
    "opening", "received", "transferred_in", "transferred_out",
    "used", "damaged", "wasted", "closing", "adjustment",
]
StaffSubmissionType = Literal["stock_request", "stock_count", "sold_used", "waste_report"]
Weekday = Literal["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]

# --------------------------------------------------------------- helpers ----
def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def iso(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()


def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_token(user_id: str, restaurant_id: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "rid": restaurant_id,
        "role": role,
        "iat": int(now_utc().timestamp()),
        "exp": int((now_utc() + timedelta(hours=JWT_EXPIRE_HOURS)).timestamp()),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def gen_branch_code() -> str:
    return "BR-" + "".join(random.choices(string.ascii_uppercase + string.digits, k=6))


def strip_id(doc: dict | None) -> dict | None:
    if doc is None:
        return None
    doc.pop("_id", None)
    return doc


WEEKDAYS: list[Weekday] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]


def default_operating_schedule() -> dict[str, dict[str, Any]]:
    return {day: {"open": True, "opens_at": "08:00", "closes_at": "22:00"} for day in WEEKDAYS}


def normalize_operating_schedule(schedule: Optional[dict]) -> dict[str, dict[str, Any]]:
    base = default_operating_schedule()
    if not isinstance(schedule, dict):
        return base
    for day in WEEKDAYS:
        src = schedule.get(day) or {}
        if isinstance(src, dict):
            base[day] = {
                "open": bool(src.get("open", base[day]["open"])),
                "opens_at": src.get("opens_at") or base[day]["opens_at"],
                "closes_at": src.get("closes_at") or base[day]["closes_at"],
            }
    return base


def normalize_special_days(days: Optional[list]) -> list[dict[str, Any]]:
    if not isinstance(days, list):
        return []
    normalized = []
    for day in days:
        if not isinstance(day, dict) or not day.get("date"):
            continue
        normalized.append({
            "id": day.get("id") or str(uuid.uuid4()),
            "date": day["date"],
            "label": day.get("label"),
            "open": bool(day.get("open", False)),
            "opens_at": day.get("opens_at"),
            "closes_at": day.get("closes_at"),
        })
    return normalized


def normalize_branch_schedule(branch: dict) -> dict:
    branch["timezone"] = branch.get("timezone") or "UTC"
    branch["operating_schedule"] = normalize_operating_schedule(branch.get("operating_schedule"))
    branch["special_operating_days"] = normalize_special_days(branch.get("special_operating_days"))
    return branch


def _parse_minutes(value: str | None) -> Optional[int]:
    try:
        hh, mm = (value or "").split(":")
        hour = int(hh)
        minute = int(mm)
        if hour < 0 or hour > 23 or minute < 0 or minute > 59:
            return None
        return hour * 60 + minute
    except Exception:
        return None


def _time_label(value: str | None) -> Optional[str]:
    mins = _parse_minutes(value)
    if mins is None:
        return None
    hour = mins // 60
    minute = mins % 60
    suffix = "AM" if hour < 12 else "PM"
    hour12 = hour % 12 or 12
    return f"{hour12}:{minute:02d} {suffix}"


def branch_operating_status(branch: dict) -> dict[str, Any]:
    branch = normalize_branch_schedule(dict(branch))
    try:
        tz = ZoneInfo(branch["timezone"])
    except ZoneInfoNotFoundError:
        tz = timezone.utc
    local_now = datetime.now(tz)
    today = local_now.date().isoformat()
    special = next((d for d in branch["special_operating_days"] if d.get("date") == today), None)
    day_key = local_now.strftime("%A").lower()
    day = special if special else branch["operating_schedule"].get(day_key, {"open": False})
    opens_at = day.get("opens_at")
    closes_at = day.get("closes_at")
    open_minutes = _parse_minutes(opens_at)
    close_minutes = _parse_minutes(closes_at)
    now_minutes = local_now.hour * 60 + local_now.minute

    base = {
        "status": "closed",
        "label": "Closed",
        "open_now": False,
        "opens_at": opens_at,
        "closes_at": closes_at,
        "today": today,
        "timezone": branch["timezone"],
        "is_special_day": special is not None,
        "special_label": special.get("label") if special else None,
    }
    if not day.get("open") or open_minutes is None or close_minutes is None:
        return base

    overnight = close_minutes <= open_minutes
    if overnight:
        is_open = now_minutes >= open_minutes or now_minutes < close_minutes
        minutes_to_open = open_minutes - now_minutes if now_minutes < open_minutes else (24 * 60 - now_minutes) + open_minutes
        minutes_to_close = close_minutes - now_minutes if now_minutes < close_minutes else (24 * 60 - now_minutes) + close_minutes
    else:
        is_open = open_minutes <= now_minutes < close_minutes
        minutes_to_open = open_minutes - now_minutes
        minutes_to_close = close_minutes - now_minutes

    if is_open:
        status = "closing_soon" if 0 <= minutes_to_close <= 30 else "open_now"
        label = f"Closing soon at {_time_label(closes_at)}" if status == "closing_soon" else f"Open now until {_time_label(closes_at)}"
        return {**base, "status": status, "label": label, "open_now": True}

    if 0 <= minutes_to_open <= 30:
        return {**base, "status": "opens_soon", "label": f"Opens soon at {_time_label(opens_at)}"}
    return {**base, "label": f"Closed - opens at {_time_label(opens_at)}"}


def branch_schedule_fields(
    timezone_value: Optional[str],
    schedule: Optional[dict],
    special_days: Optional[list],
) -> dict[str, Any]:
    return {
        "timezone": timezone_value or "UTC",
        "operating_schedule": normalize_operating_schedule(schedule),
        "special_operating_days": normalize_special_days(special_days),
    }


# ---------------------------------------------------------------- models ----
class RegisterInput(BaseModel):
    restaurant_name: str = Field(min_length=2, max_length=120)
    currency: str = Field(default="USD", max_length=8)
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)


class LoginInput(BaseModel):
    email: EmailStr
    password: str


class InviteUserInput(BaseModel):
    full_name: str
    email: EmailStr
    password: str = Field(min_length=6)
    role: Role
    branch_id: Optional[str] = None


class OperatingDayInput(BaseModel):
    open: bool = True
    opens_at: str = Field(default="08:00", pattern=r"^\d{2}:\d{2}$")
    closes_at: str = Field(default="22:00", pattern=r"^\d{2}:\d{2}$")


class SpecialOperatingDayInput(BaseModel):
    id: Optional[str] = None
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    label: Optional[str] = None
    open: bool = False
    opens_at: Optional[str] = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    closes_at: Optional[str] = Field(default=None, pattern=r"^\d{2}:\d{2}$")


class BranchInput(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    address: Optional[str] = None
    phone: Optional[str] = None
    cover_image_url: Optional[str] = None
    timezone: Optional[str] = None
    operating_schedule: Optional[dict[Weekday, OperatingDayInput]] = None
    special_operating_days: Optional[List[SpecialOperatingDayInput]] = None


class BranchUpdate(BaseModel):
    name: Optional[str] = None
    address: Optional[str] = None
    phone: Optional[str] = None
    cover_image_url: Optional[str] = None
    timezone: Optional[str] = None
    operating_schedule: Optional[dict[Weekday, OperatingDayInput]] = None
    special_operating_days: Optional[List[SpecialOperatingDayInput]] = None


class CategoryInput(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    color: Optional[str] = None


class ItemInput(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    category_id: Optional[str] = None
    branch_id: str
    unit: str = Field(default="pieces")  # pieces, kg, g, l, ml, carton, bag, bottle, pack, custom
    cost_price: float = 0.0
    selling_price: float = 0.0
    supplier: Optional[str] = None
    reorder_level: float = 0.0
    opening_stock: float = 0.0
    image_url: Optional[str] = None
    notes: Optional[str] = None


class ItemUpdate(BaseModel):
    name: Optional[str] = None
    category_id: Optional[str] = None
    unit: Optional[str] = None
    cost_price: Optional[float] = None
    selling_price: Optional[float] = None
    supplier: Optional[str] = None
    reorder_level: Optional[float] = None
    image_url: Optional[str] = None
    notes: Optional[str] = None
    archived: Optional[bool] = None


class MovementInput(BaseModel):
    item_id: str
    type: MovementType
    quantity: float = Field(ge=0)
    note: Optional[str] = None
    counterpart_branch_id: Optional[str] = None  # for transfers


class StaffSubmissionInput(BaseModel):
    item_id: str
    type: StaffSubmissionType
    quantity: float = Field(gt=0)
    reason: Optional[str] = Field(default=None, max_length=160)
    note: Optional[str] = Field(default=None, max_length=500)


class StaffSubmissionReviewInput(BaseModel):
    action: Literal["approve", "reject"]
    note: Optional[str] = Field(default=None, max_length=500)


class InsightsInput(BaseModel):
    branch_id: Optional[str] = None


# ------------------------------------------------------------- auth deps ----
class CurrentUser(BaseModel):
    id: str
    restaurant_id: str
    email: str
    full_name: str
    role: Role
    branch_id: Optional[str] = None


async def get_current_user(
    creds: HTTPAuthorizationCredentials = Depends(security),
) -> CurrentUser:
    token = creds.credentials
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    user_doc = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
    if not user_doc or user_doc.get("restaurant_id") != payload["rid"]:
        raise HTTPException(status_code=401, detail="User no longer exists")
    return CurrentUser(**user_doc)


def require_role(*allowed: Role):
    async def _dep(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if user.role not in allowed:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return user
    return _dep


async def _log_audit(user: CurrentUser, action: str, target_type: str,
                     target_id: str, branch_id: Optional[str], meta: dict | None = None):
    entry = {
        "id": str(uuid.uuid4()),
        "restaurant_id": user.restaurant_id,
        "user_id": user.id,
        "user_name": user.full_name,
        "action": action,
        "target_type": target_type,
        "target_id": target_id,
        "branch_id": branch_id,
        "meta": meta or {},
        "created_at": iso(now_utc()),
    }
    await db.audit_logs.insert_one(entry)


# --------------------------------------------------------------- stock ----
STOCK_INCREASE = {"opening", "received", "transferred_in", "adjustment"}
STOCK_DECREASE = {"used", "damaged", "wasted", "transferred_out", "closing"}
# 'closing' does not decrease inventory — treated as informational count.
# Recompute current stock = opening + sum(received+transferred_in+adjustment)
#                          - sum(used+damaged+wasted+transferred_out)

async def compute_item_current_stock(item: dict) -> float:
    stock = float(item.get("opening_stock") or 0)
    movements = await db.movements.find(
        {"restaurant_id": item["restaurant_id"], "item_id": item["id"]},
        {"_id": 0, "type": 1, "quantity": 1, "created_at": 1},
    ).sort("created_at", 1).to_list(5000)
    for movement in movements:
        quantity = float(movement.get("quantity") or 0)
        if movement["type"] in ("received", "transferred_in"):
            stock += quantity
        elif movement["type"] in ("used", "damaged", "wasted", "transferred_out"):
            stock -= quantity
        elif movement["type"] in ("adjustment", "closing"):
            stock = quantity
    return round(max(stock, 0), 4)


# ============================================================ AUTH ROUTES
@api.get("/")
async def root():
    return {"service": "restaurantos", "status": "ok"}


@api.post("/auth/register")
async def register(inp: RegisterInput):
    existing = await db.users.find_one({"email": inp.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    restaurant_id = str(uuid.uuid4())
    user_id = str(uuid.uuid4())
    branch_id = str(uuid.uuid4())

    now = iso(now_utc())
    restaurant = {
        "id": restaurant_id,
        "name": inp.restaurant_name,
        "currency": inp.currency,
        "owner_id": user_id,
        "created_at": now,
    }
    branch = {
        "id": branch_id,
        "restaurant_id": restaurant_id,
        "name": "Main Branch",
        "code": gen_branch_code(),
        "address": None,
        "phone": None,
        "cover_image_url": None,
        **branch_schedule_fields(None, None, None),
        "created_at": now,
    }
    user = {
        "id": user_id,
        "restaurant_id": restaurant_id,
        "email": inp.email.lower(),
        "full_name": inp.full_name,
        "role": "owner",
        "branch_id": None,
        "password_hash": hash_password(inp.password),
        "created_at": now,
    }
    await db.restaurants.insert_one(dict(restaurant))
    await db.branches.insert_one(dict(branch))
    await db.users.insert_one(dict(user))

    token = create_token(user_id, restaurant_id, "owner")
    return {
        "token": token,
        "user": {k: user[k] for k in ("id", "email", "full_name", "role", "branch_id", "restaurant_id")},
        "restaurant": restaurant,
    }


@api.post("/auth/login")
async def login(inp: LoginInput):
    user = await db.users.find_one({"email": inp.email.lower()})
    if not user or not verify_password(inp.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_token(user["id"], user["restaurant_id"], user["role"])
    restaurant = await db.restaurants.find_one({"id": user["restaurant_id"]}, {"_id": 0})
    return {
        "token": token,
        "user": {k: user[k] for k in ("id", "email", "full_name", "role", "branch_id", "restaurant_id")},
        "restaurant": restaurant,
    }


@api.get("/auth/me")
async def me(user: CurrentUser = Depends(get_current_user)):
    restaurant = await db.restaurants.find_one({"id": user.restaurant_id}, {"_id": 0})
    return {"user": user.model_dump(), "restaurant": restaurant}


# ========================================================== BRANCHES
@api.get("/branches")
async def list_branches(user: CurrentUser = Depends(get_current_user)):
    q = {"restaurant_id": user.restaurant_id}
    if user.role == "manager" and user.branch_id:
        q["id"] = user.branch_id
    branches = await db.branches.find(q, {"_id": 0}).sort("created_at", 1).to_list(500)
    # Attach summary stats: item count, manager, staff count, inventory value, low stock, last activity
    branch_users = await db.users.find(
        {"restaurant_id": user.restaurant_id}, {"_id": 0, "password_hash": 0}
    ).to_list(1000)
    for b in branches:
        normalize_branch_schedule(b)
        b["operating_status"] = branch_operating_status(b)
        items = await db.items.find(
            {"restaurant_id": user.restaurant_id, "branch_id": b["id"], "archived": {"$ne": True}},
            {"_id": 0},
        ).to_list(2000)
        total_value = 0.0
        low = 0
        for it in items:
            cur = await compute_item_current_stock(it)
            total_value += cur * float(it.get("cost_price") or 0)
            if cur <= float(it.get("reorder_level") or 0):
                low += 1
        b["item_count"] = len(items)
        b["total_value"] = round(total_value, 2)
        b["low_stock_count"] = low

        managers = [u for u in branch_users if u.get("branch_id") == b["id"] and u.get("role") == "manager"]
        staff = [u for u in branch_users if u.get("branch_id") == b["id"] and u.get("role") == "staff"]
        b["manager_name"] = managers[0]["full_name"] if managers else None
        b["staff_count"] = len(staff)

        last_mv = await db.movements.find_one(
            {"restaurant_id": user.restaurant_id, "branch_id": b["id"]},
            {"_id": 0, "created_at": 1},
            sort=[("created_at", -1)],
        )
        b["last_activity_at"] = last_mv["created_at"] if last_mv else None
    return branches


@api.post("/branches")
async def create_branch(inp: BranchInput, user: CurrentUser = Depends(require_role("owner"))):
    branch = {
        "id": str(uuid.uuid4()),
        "restaurant_id": user.restaurant_id,
        "name": inp.name,
        "code": gen_branch_code(),
        "address": inp.address,
        "phone": inp.phone,
        "cover_image_url": inp.cover_image_url,
        **branch_schedule_fields(
            inp.timezone,
            {k: v.model_dump() for k, v in (inp.operating_schedule or {}).items()},
            [d.model_dump() for d in (inp.special_operating_days or [])],
        ),
        "created_at": iso(now_utc()),
    }
    await db.branches.insert_one(dict(branch))
    await _log_audit(user, "branch.create", "branch", branch["id"], branch["id"], {"name": branch["name"]})
    return branch


@api.get("/branches/{branch_id}")
async def get_branch(branch_id: str, user: CurrentUser = Depends(get_current_user)):
    b = await db.branches.find_one({"id": branch_id, "restaurant_id": user.restaurant_id}, {"_id": 0})
    if not b:
        raise HTTPException(status_code=404, detail="Branch not found")
    normalize_branch_schedule(b)
    b["operating_status"] = branch_operating_status(b)
    return b


@api.patch("/branches/{branch_id}")
async def update_branch(branch_id: str, inp: BranchUpdate,
                        user: CurrentUser = Depends(require_role("owner"))):
    raw = inp.model_dump()
    updates = {k: v for k, v in raw.items() if v is not None}
    if "operating_schedule" in updates:
        updates["operating_schedule"] = normalize_operating_schedule(updates["operating_schedule"])
    if "special_operating_days" in updates:
        updates["special_operating_days"] = normalize_special_days(updates["special_operating_days"])
    if "timezone" in updates and not updates["timezone"]:
        updates["timezone"] = "UTC"
    if not updates:
        raise HTTPException(status_code=400, detail="No fields to update")
    result = await db.branches.update_one(
        {"id": branch_id, "restaurant_id": user.restaurant_id}, {"$set": updates}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Branch not found")
    await _log_audit(user, "branch.update", "branch", branch_id, branch_id, updates)
    return {"ok": True}


@api.delete("/branches/{branch_id}")
async def delete_branch(branch_id: str, user: CurrentUser = Depends(require_role("owner"))):
    # prevent deleting last branch
    total = await db.branches.count_documents({"restaurant_id": user.restaurant_id})
    if total <= 1:
        raise HTTPException(status_code=400, detail="You must have at least one branch")
    r = await db.branches.delete_one({"id": branch_id, "restaurant_id": user.restaurant_id})
    if r.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Branch not found")
    await _log_audit(user, "branch.delete", "branch", branch_id, branch_id, {})
    return {"ok": True}


# =========================================================== USERS / TEAM
@api.get("/users")
async def list_users(user: CurrentUser = Depends(require_role("owner", "manager"))):
    q = {"restaurant_id": user.restaurant_id}
    if user.role == "manager":
        q["branch_id"] = user.branch_id
    docs = await db.users.find(q, {"_id": 0, "password_hash": 0}).to_list(500)
    return docs


@api.post("/users")
async def invite_user(inp: InviteUserInput,
                      user: CurrentUser = Depends(require_role("owner", "manager"))):
    # managers can only invite staff to their own branch
    if user.role == "manager":
        if inp.role != "staff":
            raise HTTPException(status_code=403, detail="Managers can only invite staff")
        inp.branch_id = user.branch_id

    if await db.users.find_one({"email": inp.email.lower()}):
        raise HTTPException(status_code=400, detail="Email already registered")

    if inp.role in ("manager", "staff") and not inp.branch_id:
        raise HTTPException(status_code=400, detail="branch_id required for managers and staff")

    new_user = {
        "id": str(uuid.uuid4()),
        "restaurant_id": user.restaurant_id,
        "email": inp.email.lower(),
        "full_name": inp.full_name,
        "role": inp.role,
        "branch_id": inp.branch_id,
        "password_hash": hash_password(inp.password),
        "created_at": iso(now_utc()),
    }
    await db.users.insert_one(dict(new_user))
    await _log_audit(user, "user.invite", "user", new_user["id"], inp.branch_id,
                     {"role": inp.role, "email": inp.email})
    new_user.pop("password_hash")
    return new_user


@api.delete("/users/{uid}")
async def delete_user(uid: str, user: CurrentUser = Depends(require_role("owner"))):
    if uid == user.id:
        raise HTTPException(status_code=400, detail="Cannot delete yourself")
    r = await db.users.delete_one({"id": uid, "restaurant_id": user.restaurant_id})
    if r.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    await _log_audit(user, "user.delete", "user", uid, None, {})
    return {"ok": True}


# =========================================================== CATEGORIES
@api.get("/categories")
async def list_categories(user: CurrentUser = Depends(get_current_user)):
    docs = await db.categories.find(
        {"restaurant_id": user.restaurant_id}, {"_id": 0}
    ).sort("name", 1).to_list(500)
    return docs


@api.post("/categories")
async def create_category(inp: CategoryInput,
                          user: CurrentUser = Depends(require_role("owner", "manager"))):
    cat = {
        "id": str(uuid.uuid4()),
        "restaurant_id": user.restaurant_id,
        "name": inp.name,
        "color": inp.color or "#E07A5F",
        "created_at": iso(now_utc()),
    }
    await db.categories.insert_one(dict(cat))
    return cat


@api.delete("/categories/{cid}")
async def delete_category(cid: str,
                          user: CurrentUser = Depends(require_role("owner", "manager"))):
    await db.categories.delete_one({"id": cid, "restaurant_id": user.restaurant_id})
    await db.items.update_many(
        {"restaurant_id": user.restaurant_id, "category_id": cid},
        {"$set": {"category_id": None}},
    )
    return {"ok": True}


# =========================================================== ITEMS
def _scope_branch(user: CurrentUser, requested_branch: Optional[str]) -> Optional[str]:
    """Managers/staff can only see their own branch."""
    if user.role in ("manager", "staff"):
        return user.branch_id
    return requested_branch


def _normalize_item_name(name: str) -> str:
    return " ".join(name.strip().split()).casefold()


def _item_name_regex(name: str) -> str:
    parts = [re.escape(part) for part in name.strip().split()]
    return r"^\s*" + r"\s+".join(parts) + r"\s*$"


async def _enrich_item(item: dict) -> dict:
    item["current_stock"] = await compute_item_current_stock(item)
    item["low_stock"] = item["current_stock"] <= float(item.get("reorder_level") or 0)
    item["stock_value"] = round(item["current_stock"] * float(item.get("cost_price") or 0), 2)
    return item


async def _staff_safe_item(item: dict) -> dict:
    branch = await db.branches.find_one(
        {"id": item["branch_id"], "restaurant_id": item["restaurant_id"]},
        {"_id": 0, "name": 1},
    )
    return {
        "id": item["id"],
        "name": item["name"],
        "branch_id": item["branch_id"],
        "branch_name": branch["name"] if branch else None,
        "unit": item["unit"],
        "current_stock": item["current_stock"],
        "low_stock": item["low_stock"],
        "reorder_level": item.get("reorder_level", 0),
    }


@api.get("/items")
async def list_items(
    branch_id: Optional[str] = None,
    category_id: Optional[str] = None,
    q: Optional[str] = None,
    include_archived: bool = False,
    user: CurrentUser = Depends(get_current_user),
):
    query: dict[str, Any] = {"restaurant_id": user.restaurant_id}
    scoped = _scope_branch(user, branch_id)
    if scoped:
        query["branch_id"] = scoped
    if category_id:
        query["category_id"] = category_id
    if not include_archived:
        query["archived"] = {"$ne": True}
    if q:
        query["name"] = {"$regex": q, "$options": "i"}

    docs = await db.items.find(query, {"_id": 0}).sort("name", 1).to_list(2000)
    for d in docs:
        await _enrich_item(d)
    if user.role == "staff":
        return [await _staff_safe_item(d) for d in docs]
    return docs


@api.post("/items")
async def create_item(inp: ItemInput,
                      user: CurrentUser = Depends(require_role("owner", "manager"))):
    branch_id = _scope_branch(user, inp.branch_id) or inp.branch_id
    # verify branch belongs to restaurant
    branch = await db.branches.find_one({"id": branch_id, "restaurant_id": user.restaurant_id})
    if not branch:
        raise HTTPException(status_code=404, detail="Branch not found")

    name = " ".join(inp.name.strip().split())
    name_key = _normalize_item_name(inp.name)
    existing_items = await db.items.find({
        "restaurant_id": user.restaurant_id,
        "branch_id": branch_id,
        "archived": {"$ne": True},
        "$or": [
            {"name_key": name_key},
            {"name": {"$regex": _item_name_regex(name), "$options": "i"}},
        ],
    }, {"_id": 0}).sort("created_at", 1).to_list(100)

    if existing_items:
        existing = existing_items[0]
        duplicate_ids = [item["id"] for item in existing_items[1:]]
        opening_stock = sum(float(item.get("opening_stock") or 0) for item in existing_items)
        opening_stock += float(inp.opening_stock)
        updates = {
            "name": existing.get("name") or name,
            "name_key": name_key,
            "category_id": inp.category_id,
            "unit": inp.unit,
            "cost_price": float(inp.cost_price),
            "selling_price": float(inp.selling_price),
            "supplier": inp.supplier,
            "reorder_level": float(inp.reorder_level),
            "opening_stock": opening_stock,
            "image_url": inp.image_url if inp.image_url is not None else existing.get("image_url"),
            "notes": inp.notes if inp.notes is not None else existing.get("notes"),
            "archived": False,
            "updated_at": iso(now_utc()),
        }
        if duplicate_ids:
            await db.movements.update_many(
                {
                    "restaurant_id": user.restaurant_id,
                    "item_id": {"$in": duplicate_ids},
                },
                {"$set": {"item_id": existing["id"]}},
            )
            await db.items.update_many(
                {
                    "restaurant_id": user.restaurant_id,
                    "id": {"$in": duplicate_ids},
                },
                {"$set": {"archived": True, "merged_into_item_id": existing["id"], "updated_at": updates["updated_at"]}},
            )
        await db.items.update_one(
            {"id": existing["id"], "restaurant_id": user.restaurant_id},
            {"$set": updates},
        )
        item = await db.items.find_one(
            {"id": existing["id"], "restaurant_id": user.restaurant_id},
            {"_id": 0},
        )
        await _log_audit(user, "item.stock_add", "item", existing["id"], branch_id, {
            "name": item["name"],
            "added_stock": float(inp.opening_stock),
            "opening_stock": item["opening_stock"],
            "merged_item_ids": duplicate_ids,
        })
        return await _enrich_item(item)

    item = {
        "id": str(uuid.uuid4()),
        "restaurant_id": user.restaurant_id,
        "branch_id": branch_id,
        "name": name,
        "name_key": name_key,
        "category_id": inp.category_id,
        "unit": inp.unit,
        "cost_price": float(inp.cost_price),
        "selling_price": float(inp.selling_price),
        "supplier": inp.supplier,
        "reorder_level": float(inp.reorder_level),
        "opening_stock": float(inp.opening_stock),
        "image_url": inp.image_url,
        "notes": inp.notes,
        "archived": False,
        "created_at": iso(now_utc()),
        "updated_at": iso(now_utc()),
    }
    await db.items.insert_one(dict(item))
    await _log_audit(user, "item.create", "item", item["id"], branch_id,
                     {"name": item["name"], "opening_stock": item["opening_stock"]})
    return await _enrich_item(item)


@api.get("/items/{item_id}")
async def get_item(item_id: str, user: CurrentUser = Depends(get_current_user)):
    item = await db.items.find_one(
        {"id": item_id, "restaurant_id": user.restaurant_id}, {"_id": 0}
    )
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    if user.role in ("manager", "staff") and item["branch_id"] != user.branch_id:
        raise HTTPException(status_code=403, detail="Not your branch")
    item = await _enrich_item(item)
    if user.role == "staff":
        return await _staff_safe_item(item)
    return item


@api.patch("/items/{item_id}")
async def update_item(item_id: str, inp: ItemUpdate,
                      user: CurrentUser = Depends(require_role("owner", "manager"))):
    updates = inp.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=400, detail="No fields to update")
    q = {"id": item_id, "restaurant_id": user.restaurant_id}
    if user.role == "manager":
        q["branch_id"] = user.branch_id
    current = await db.items.find_one(q, {"_id": 0})
    if not current:
        raise HTTPException(status_code=404, detail="Item not found")

    if "name" in updates:
        if updates["name"] is None:
            raise HTTPException(status_code=400, detail="Name required")
        name = " ".join(str(updates["name"]).strip().split())
        if not name:
            raise HTTPException(status_code=400, detail="Name required")
        name_key = _normalize_item_name(name)
        duplicate = await db.items.find_one({
            "restaurant_id": user.restaurant_id,
            "branch_id": current["branch_id"],
            "id": {"$ne": item_id},
            "archived": {"$ne": True},
            "$or": [
                {"name_key": name_key},
                {"name": {"$regex": _item_name_regex(name), "$options": "i"}},
            ],
        }, {"_id": 0, "id": 1})
        if duplicate:
            raise HTTPException(status_code=400, detail="An item with this name already exists in this branch")
        updates["name"] = name
        updates["name_key"] = name_key

    updates["updated_at"] = iso(now_utc())
    await db.items.update_one(q, {"$set": updates})
    item = await db.items.find_one(q, {"_id": 0})
    await _log_audit(user, "item.update", "item", item_id, item["branch_id"], updates)
    return await _enrich_item(item)


# =========================================================== MOVEMENTS
@api.post("/movements")
async def create_movement(inp: MovementInput,
                          user: CurrentUser = Depends(require_role("owner", "manager"))):
    item = await db.items.find_one(
        {"id": inp.item_id, "restaurant_id": user.restaurant_id}, {"_id": 0}
    )
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    if user.role in ("manager", "staff") and item["branch_id"] != user.branch_id:
        raise HTTPException(status_code=403, detail="Not your branch")

    quantity = float(inp.quantity)
    is_physical_count = inp.type in ("adjustment", "closing")
    if not is_physical_count and quantity <= 0:
        raise HTTPException(status_code=400, detail="Quantity must be greater than 0")

    item = await _enrich_item(item)
    if inp.type in ("used", "damaged", "wasted", "transferred_out") and quantity > float(item["current_stock"]):
        raise HTTPException(status_code=400, detail="Stock cannot become negative")

    mv = {
        "id": str(uuid.uuid4()),
        "restaurant_id": user.restaurant_id,
        "branch_id": item["branch_id"],
        "item_id": item["id"],
        "item_name": item["name"],
        "type": inp.type,
        "quantity": quantity,
        "note": inp.note,
        "counterpart_branch_id": inp.counterpart_branch_id,
        "user_id": user.id,
        "user_name": user.full_name,
        "created_at": iso(now_utc()),
    }
    await db.movements.insert_one(dict(mv))
    await _log_audit(user, f"movement.{inp.type}", "item", item["id"], item["branch_id"],
                     {"quantity": inp.quantity, "item_name": item["name"]})

    # For transfers, create mirror movement in counterpart branch if item name matches
    if inp.type == "transferred_out" and inp.counterpart_branch_id:
        other = await db.items.find_one({
            "restaurant_id": user.restaurant_id,
            "branch_id": inp.counterpart_branch_id,
            "name": item["name"],
        }, {"_id": 0})
        if other:
            mirror = {
                "id": str(uuid.uuid4()),
                "restaurant_id": user.restaurant_id,
                "branch_id": inp.counterpart_branch_id,
                "item_id": other["id"],
                "item_name": other["name"],
                "type": "transferred_in",
                "quantity": quantity,
                "note": f"From {item['branch_id']}",
                "counterpart_branch_id": item["branch_id"],
                "user_id": user.id,
                "user_name": user.full_name,
                "created_at": iso(now_utc()),
            }
            await db.movements.insert_one(dict(mirror))

    return mv


# =========================================================== STAFF SUBMISSIONS
@api.post("/staff-submissions")
async def create_staff_submission(
    inp: StaffSubmissionInput,
    user: CurrentUser = Depends(require_role("staff")),
):
    item = await db.items.find_one(
        {"id": inp.item_id, "restaurant_id": user.restaurant_id}, {"_id": 0}
    )
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    if item["branch_id"] != user.branch_id:
        raise HTTPException(status_code=403, detail="Not your branch")

    item = await _enrich_item(item)
    submission = {
        "id": str(uuid.uuid4()),
        "restaurant_id": user.restaurant_id,
        "branch_id": item["branch_id"],
        "item_id": item["id"],
        "item_name": item["name"],
        "unit": item["unit"],
        "type": inp.type,
        "quantity": float(inp.quantity),
        "system_quantity": float(item["current_stock"]),
        "reason": inp.reason,
        "note": inp.note,
        "status": "pending",
        "submitted_by": user.id,
        "submitted_by_name": user.full_name,
        "created_at": iso(now_utc()),
        "updated_at": iso(now_utc()),
    }
    await db.staff_submissions.insert_one(dict(submission))
    await _log_audit(user, f"staff_submission.{inp.type}", "item", item["id"], item["branch_id"], {
        "quantity": inp.quantity,
        "item_name": item["name"],
        "status": "pending",
    })
    return submission


@api.get("/staff-submissions/mine")
async def my_staff_submissions(user: CurrentUser = Depends(require_role("staff"))):
    q = {"restaurant_id": user.restaurant_id, "submitted_by": user.id}
    return await db.staff_submissions.find(q, {"_id": 0}).sort("created_at", -1).to_list(100)


@api.get("/staff-submissions")
async def list_staff_submissions(
    status_filter: Optional[str] = Query(default="pending", alias="status"),
    user: CurrentUser = Depends(require_role("owner", "manager")),
):
    q: dict[str, Any] = {"restaurant_id": user.restaurant_id}
    if status_filter and status_filter != "all":
        q["status"] = status_filter
    if user.role == "manager":
        q["branch_id"] = user.branch_id
    return await db.staff_submissions.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)


@api.patch("/staff-submissions/{submission_id}/review")
async def review_staff_submission(
    submission_id: str,
    inp: StaffSubmissionReviewInput,
    user: CurrentUser = Depends(require_role("owner", "manager")),
):
    q: dict[str, Any] = {"id": submission_id, "restaurant_id": user.restaurant_id}
    if user.role == "manager":
        q["branch_id"] = user.branch_id

    submission = await db.staff_submissions.find_one(q, {"_id": 0})
    if not submission:
        raise HTTPException(status_code=404, detail="Submission not found")
    if submission.get("status") != "pending":
        raise HTTPException(status_code=400, detail="Submission already reviewed")

    now = iso(now_utc())
    movement = None
    movement_type = None
    movement_quantity = 0.0

    if inp.action == "approve":
        item = await db.items.find_one(
            {"id": submission["item_id"], "restaurant_id": user.restaurant_id},
            {"_id": 0},
        )
        if not item:
            raise HTTPException(status_code=404, detail="Item not found")
        if item["branch_id"] != submission["branch_id"]:
            raise HTTPException(status_code=400, detail="Submission item branch changed")

        item = await _enrich_item(item)
        if submission["type"] == "stock_request":
            movement_type = "received"
            movement_quantity = float(submission["quantity"])
        elif submission["type"] == "stock_count":
            movement_type = "adjustment"
            movement_quantity = float(submission["quantity"])
        elif submission["type"] == "sold_used":
            movement_type = "used"
            movement_quantity = float(submission["quantity"])
        elif submission["type"] == "waste_report":
            movement_type = "wasted"
            movement_quantity = float(submission["quantity"])

        if movement_type in ("used", "wasted") and movement_quantity > float(item["current_stock"]):
            raise HTTPException(status_code=400, detail="Stock cannot become negative")

        should_record_movement = movement_type == "adjustment" or movement_quantity != 0
        if movement_type and should_record_movement:
            movement = {
                "id": str(uuid.uuid4()),
                "restaurant_id": user.restaurant_id,
                "branch_id": submission["branch_id"],
                "item_id": submission["item_id"],
                "item_name": submission["item_name"],
                "type": movement_type,
                "quantity": movement_quantity,
                "note": inp.note or f"Approved staff {submission['type'].replace('_', ' ')}",
                "counterpart_branch_id": None,
                "user_id": user.id,
                "user_name": user.full_name,
                "source_submission_id": submission["id"],
                "created_at": now,
            }
            await db.movements.insert_one(dict(movement))

    updates = {
        "status": "approved" if inp.action == "approve" else "rejected",
        "review_action": inp.action,
        "review_note": inp.note,
        "reviewed_by": user.id,
        "reviewed_by_name": user.full_name,
        "reviewed_at": now,
        "updated_at": now,
        "movement_id": movement["id"] if movement else None,
        "movement_type": movement_type,
        "movement_quantity": movement_quantity if movement_type else None,
    }
    result = await db.staff_submissions.update_one(
        {"id": submission["id"], "restaurant_id": user.restaurant_id, "status": "pending"},
        {"$set": updates},
    )
    if result.modified_count == 0:
        if movement:
            await db.movements.delete_one({"id": movement["id"], "restaurant_id": user.restaurant_id})
        raise HTTPException(status_code=400, detail="Submission already reviewed")
    reviewed = await db.staff_submissions.find_one({"id": submission["id"], "restaurant_id": user.restaurant_id}, {"_id": 0})
    await _log_audit(
        user,
        f"staff_submission.{inp.action}",
        "staff_submission",
        submission["id"],
        submission["branch_id"],
        {
            "item_id": submission["item_id"],
            "item_name": submission["item_name"],
            "submission_type": submission["type"],
            "quantity": submission["quantity"],
            "movement_id": movement["id"] if movement else None,
            "movement_type": movement_type,
            "movement_quantity": movement_quantity if movement_type else None,
        },
    )
    return reviewed


@api.get("/movements")
async def list_movements(
    item_id: Optional[str] = None,
    branch_id: Optional[str] = None,
    limit: int = 100,
    user: CurrentUser = Depends(get_current_user),
):
    q: dict[str, Any] = {"restaurant_id": user.restaurant_id}
    scoped = _scope_branch(user, branch_id)
    if scoped:
        q["branch_id"] = scoped
    if item_id:
        q["item_id"] = item_id
    docs = await db.movements.find(q, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return docs


# =========================================================== DASHBOARD
@api.get("/dashboard/summary")
async def dashboard_summary(
    branch_id: Optional[str] = None,
    user: CurrentUser = Depends(get_current_user),
):
    scoped_branch = _scope_branch(user, branch_id)

    item_q: dict[str, Any] = {"restaurant_id": user.restaurant_id, "archived": {"$ne": True}}
    if scoped_branch:
        item_q["branch_id"] = scoped_branch
    items = await db.items.find(item_q, {"_id": 0}).to_list(5000)
    for it in items:
        await _enrich_item(it)

    total_value = round(sum(i["stock_value"] for i in items), 2)
    total_items = len(items)
    low_stock_items = [i for i in items if i["low_stock"]]

    today_start = now_utc().replace(hour=0, minute=0, second=0, microsecond=0)
    mv_q: dict[str, Any] = {
        "restaurant_id": user.restaurant_id,
        "created_at": {"$gte": iso(today_start)},
    }
    if scoped_branch:
        mv_q["branch_id"] = scoped_branch
    today_movements = await db.movements.count_documents(mv_q)

    recent_q: dict[str, Any] = {"restaurant_id": user.restaurant_id}
    if scoped_branch:
        recent_q["branch_id"] = scoped_branch
    recent_activity = await db.audit_logs.find(recent_q, {"_id": 0}).sort("created_at", -1).to_list(10)

    # Branch summary (owners see all)
    branch_q = {"restaurant_id": user.restaurant_id}
    if user.role in ("manager", "staff") and user.branch_id:
        branch_q["id"] = user.branch_id
    branches = await db.branches.find(branch_q, {"_id": 0}).to_list(500)

    # Pre-fetch users for manager/staff counts
    all_users = await db.users.find(
        {"restaurant_id": user.restaurant_id}, {"_id": 0, "password_hash": 0}
    ).to_list(2000)

    branch_summary = []
    for b in branches:
        b_items = [i for i in items if i["branch_id"] == b["id"]] if not scoped_branch or b["id"] == scoped_branch else []
        if scoped_branch and b["id"] != scoped_branch:
            continue
        if not scoped_branch:
            b_items = [i for i in items if i["branch_id"] == b["id"]]
        b_value = round(sum(i["stock_value"] for i in b_items), 2)
        b_low = sum(1 for i in b_items if i["low_stock"])

        managers = [u for u in all_users if u.get("branch_id") == b["id"] and u.get("role") == "manager"]
        staff = [u for u in all_users if u.get("branch_id") == b["id"] and u.get("role") == "staff"]

        last_mv = await db.movements.find_one(
            {"restaurant_id": user.restaurant_id, "branch_id": b["id"]},
            {"_id": 0, "created_at": 1},
            sort=[("created_at", -1)],
        )

        branch_summary.append({
            "id": b["id"],
            "name": b["name"],
            "code": b["code"],
            "cover_image_url": b.get("cover_image_url"),
            "total_value": b_value,
            "item_count": len(b_items),
            "low_stock_count": b_low,
            "manager_name": managers[0]["full_name"] if managers else None,
            "staff_count": len(staff),
            "last_activity_at": last_mv["created_at"] if last_mv else None,
        })

    # ---------- Executive dashboard extras (RestaurantOS) ----------
    since_7d = iso(now_utc() - timedelta(days=7))
    mv_match: dict[str, Any] = {
        "restaurant_id": user.restaurant_id,
        "created_at": {"$gte": since_7d},
    }
    if scoped_branch:
        mv_match["branch_id"] = scoped_branch

    # Wastage (damaged + wasted) over 7d
    wastage_pipeline = [
        {"$match": {**mv_match, "type": {"$in": ["damaged", "wasted"]}}},
        {"$group": {
            "_id": {"item_id": "$item_id", "item_name": "$item_name", "type": "$type"},
            "total": {"$sum": "$quantity"},
        }},
        {"$sort": {"total": -1}},
        {"$limit": 20},
    ]
    wastage_rows = [r async for r in db.movements.aggregate(wastage_pipeline)]
    wastage_total = round(sum(r["total"] for r in wastage_rows), 3)
    item_cost_map = {i["id"]: float(i.get("cost_price") or 0) for i in items}
    wastage_cost = round(
        sum(r["total"] * item_cost_map.get(r["_id"]["item_id"], 0) for r in wastage_rows), 2
    )
    top_waste = [
        {
            "item_id": r["_id"]["item_id"],
            "item_name": r["_id"]["item_name"],
            "type": r["_id"]["type"],
            "quantity": round(r["total"], 3),
        }
        for r in wastage_rows[:5]
    ]

    # Fast / slow movers over 7d (usage-based)
    movers_pipeline = [
        {"$match": {**mv_match, "type": {"$in": ["used", "wasted", "damaged"]}}},
        {"$group": {
            "_id": {"item_id": "$item_id", "item_name": "$item_name"},
            "total": {"$sum": "$quantity"},
        }},
        {"$sort": {"total": -1}},
    ]
    mover_rows = [r async for r in db.movements.aggregate(movers_pipeline)]
    fast_moving = [
        {"item_id": r["_id"]["item_id"], "name": r["_id"]["item_name"], "total": round(r["total"], 3)}
        for r in mover_rows[:5]
    ]
    slow_moving = [
        {"item_id": r["_id"]["item_id"], "name": r["_id"]["item_name"], "total": round(r["total"], 3)}
        for r in mover_rows[-5:][::-1] if len(mover_rows) > 5
    ]

    # 7-day trend (in vs out)
    trend_pipeline = [
        {"$match": mv_match},
        {"$group": {
            "_id": {"date": {"$substr": ["$created_at", 0, 10]}, "type": "$type"},
            "total": {"$sum": "$quantity"},
        }},
        {"$sort": {"_id.date": 1}},
    ]
    trend_map: dict[str, dict] = {}
    async for r in db.movements.aggregate(trend_pipeline):
        d = r["_id"]["date"]
        t = r["_id"]["type"]
        trend_map.setdefault(d, {"date": d, "in": 0.0, "out": 0.0})
        if t in ("received", "transferred_in", "adjustment"):
            trend_map[d]["in"] += r["total"]
        elif t in ("used", "damaged", "wasted", "transferred_out"):
            trend_map[d]["out"] += r["total"]
    trend_7d = sorted(trend_map.values(), key=lambda x: x["date"])

    # Branch performance (7d movement counts per branch)
    perf_pipeline = [
        {"$match": {"restaurant_id": user.restaurant_id, "created_at": {"$gte": since_7d}}},
        {"$group": {"_id": "$branch_id", "count": {"$sum": 1}}},
    ]
    branch_activity = {r["_id"]: r["count"] async for r in db.movements.aggregate(perf_pipeline)}
    branch_performance = [
        {
            "branch_id": b["id"], "name": b["name"],
            "value": next((s["total_value"] for s in branch_summary if s["id"] == b["id"]), 0),
            "movements_7d": branch_activity.get(b["id"], 0),
            "low_stock": next((s["low_stock_count"] for s in branch_summary if s["id"] == b["id"]), 0),
        }
        for b in branches
    ]
    branch_performance.sort(key=lambda x: x["value"], reverse=True)

    wastage_summary = {
        "total_quantity": wastage_total,
        "total_cost": wastage_cost,
        "top_items": top_waste,
    }

    # Weekly value delta: net (received - used/damaged/wasted/transferred_out) * cost_price over last 7 days.
    delta_pipeline = [
        {"$match": mv_match},
        {"$group": {
            "_id": {"item_id": "$item_id", "type": "$type"},
            "total": {"$sum": "$quantity"},
        }},
    ]
    net_value = 0.0
    async for r in db.movements.aggregate(delta_pipeline):
        cost = item_cost_map.get(r["_id"]["item_id"], 0)
        qty = float(r["total"])
        t = r["_id"]["type"]
        if t in ("received", "transferred_in", "adjustment"):
            net_value += qty * cost
        elif t in ("used", "damaged", "wasted", "transferred_out"):
            net_value -= qty * cost
    # base value = value 7 days ago = current - net_delta
    base_value = total_value - net_value
    weekly_change_pct: float | None = None
    if base_value > 0:
        weekly_change_pct = round((net_value / base_value) * 100, 1)

    return {
        "total_inventory_value": total_value,
        "total_items": total_items,
        "low_stock_count": len(low_stock_items),
        "today_movements_count": today_movements,
        "low_stock_items": [
            {
                "id": i["id"], "name": i["name"], "unit": i["unit"],
                "current_stock": i["current_stock"],
                "reorder_level": i["reorder_level"],
                "branch_id": i["branch_id"],
                "image_url": i.get("image_url"),
            } for i in low_stock_items[:20]
        ],
        "recent_activity": recent_activity,
        "branch_summary": branch_summary,
        "wastage_summary": wastage_summary,
        "fast_moving": fast_moving,
        "slow_moving": slow_moving,
        "trend_7d": trend_7d,
        "branch_performance": branch_performance,
        "weekly_change_pct": weekly_change_pct,
        "last_updated": iso(now_utc()),
    }


# =========================================================== REPORTS
@api.get("/reports/movers")
async def report_movers(
    days: int = 30,
    branch_id: Optional[str] = None,
    user: CurrentUser = Depends(get_current_user),
):
    scoped = _scope_branch(user, branch_id)
    since = iso(now_utc() - timedelta(days=days))
    match: dict[str, Any] = {
        "restaurant_id": user.restaurant_id,
        "created_at": {"$gte": since},
        "type": {"$in": ["used", "wasted", "damaged"]},
    }
    if scoped:
        match["branch_id"] = scoped
    pipeline = [
        {"$match": match},
        {"$group": {
            "_id": {"item_id": "$item_id", "item_name": "$item_name"},
            "total": {"$sum": "$quantity"},
            "count": {"$sum": 1},
        }},
        {"$sort": {"total": -1}},
        {"$limit": 20},
    ]
    rows = [
        {"item_id": r["_id"]["item_id"], "item_name": r["_id"]["item_name"],
         "total_used": round(r["total"], 4), "movement_count": r["count"]}
        async for r in db.movements.aggregate(pipeline)
    ]
    fastest = rows[:5]
    slowest = list(reversed(rows[-5:])) if len(rows) > 5 else []
    return {"days": days, "fastest_moving": fastest, "slow_moving": slowest, "all": rows}


@api.get("/reports/stockout-forecast")
async def report_stockout(
    branch_id: Optional[str] = None,
    days_window: int = 30,
    user: CurrentUser = Depends(get_current_user),
):
    scoped = _scope_branch(user, branch_id)
    q: dict[str, Any] = {"restaurant_id": user.restaurant_id, "archived": {"$ne": True}}
    if scoped:
        q["branch_id"] = scoped
    items = await db.items.find(q, {"_id": 0}).to_list(2000)
    since = iso(now_utc() - timedelta(days=days_window))
    results = []
    for it in items:
        pipeline = [
            {"$match": {
                "restaurant_id": user.restaurant_id,
                "item_id": it["id"],
                "created_at": {"$gte": since},
                "type": {"$in": ["used", "wasted", "damaged"]},
            }},
            {"$group": {"_id": None, "total": {"$sum": "$quantity"}}},
        ]
        used = 0.0
        async for r in db.movements.aggregate(pipeline):
            used = float(r["total"])
        current = await compute_item_current_stock(it)
        daily_use = used / days_window if days_window > 0 else 0
        days_left = round(current / daily_use, 1) if daily_use > 0 else None
        results.append({
            "item_id": it["id"], "name": it["name"], "unit": it["unit"],
            "current_stock": current, "avg_daily_use": round(daily_use, 3),
            "days_until_stockout": days_left, "reorder_level": it.get("reorder_level", 0),
        })
    results.sort(key=lambda r: (r["days_until_stockout"] is None, r["days_until_stockout"] or 999))
    return results


@api.get("/reports/trend")
async def report_trend(
    days: int = 30,
    branch_id: Optional[str] = None,
    user: CurrentUser = Depends(get_current_user),
):
    scoped = _scope_branch(user, branch_id)
    since = iso(now_utc() - timedelta(days=days))
    match: dict[str, Any] = {
        "restaurant_id": user.restaurant_id,
        "created_at": {"$gte": since},
    }
    if scoped:
        match["branch_id"] = scoped
    pipeline = [
        {"$match": match},
        {"$group": {
            "_id": {"date": {"$substr": ["$created_at", 0, 10]}, "type": "$type"},
            "total": {"$sum": "$quantity"},
        }},
        {"$sort": {"_id.date": 1}},
    ]
    by_date: dict[str, dict] = {}
    async for r in db.movements.aggregate(pipeline):
        d = r["_id"]["date"]
        t = r["_id"]["type"]
        by_date.setdefault(d, {"date": d, "in": 0, "out": 0})
        if t in ("received", "transferred_in", "adjustment"):
            by_date[d]["in"] += r["total"]
        elif t in ("used", "damaged", "wasted", "transferred_out"):
            by_date[d]["out"] += r["total"]
    return sorted(by_date.values(), key=lambda x: x["date"])


@api.get("/reports/branch-comparison")
async def report_branch_comparison(user: CurrentUser = Depends(require_role("owner"))):
    branches = await db.branches.find({"restaurant_id": user.restaurant_id}, {"_id": 0}).to_list(500)
    result = []
    for b in branches:
        items = await db.items.find(
            {"restaurant_id": user.restaurant_id, "branch_id": b["id"], "archived": {"$ne": True}},
            {"_id": 0}
        ).to_list(2000)
        total_value = 0.0
        low = 0
        for it in items:
            cur = await compute_item_current_stock(it)
            total_value += cur * float(it.get("cost_price") or 0)
            if cur <= float(it.get("reorder_level") or 0):
                low += 1
        result.append({
            "branch_id": b["id"], "name": b["name"], "code": b["code"],
            "total_value": round(total_value, 2),
            "item_count": len(items), "low_stock_count": low,
        })
    return result


# =========================================================== AUDIT LOGS
@api.get("/audit-logs")
async def audit_logs(
    limit: int = 100,
    branch_id: Optional[str] = None,
    user: CurrentUser = Depends(get_current_user),
):
    q: dict[str, Any] = {"restaurant_id": user.restaurant_id}
    scoped = _scope_branch(user, branch_id)
    if scoped:
        q["branch_id"] = scoped
    return await db.audit_logs.find(q, {"_id": 0}).sort("created_at", -1).to_list(limit)


# =========================================================== NOTIFICATIONS
@api.get("/notifications")
async def notifications(user: CurrentUser = Depends(get_current_user)):
    q: dict[str, Any] = {"restaurant_id": user.restaurant_id, "archived": {"$ne": True}}
    if user.role in ("manager", "staff") and user.branch_id:
        q["branch_id"] = user.branch_id
    items = await db.items.find(q, {"_id": 0}).to_list(5000)
    alerts = []
    for it in items:
        cur = await compute_item_current_stock(it)
        if cur <= float(it.get("reorder_level") or 0):
            alerts.append({
                "id": it["id"],
                "type": "low_stock",
                "title": f"{it['name']} is running low",
                "message": f"Only {cur} {it['unit']} left (reorder at {it['reorder_level']})",
                "branch_id": it["branch_id"],
                "created_at": iso(now_utc()),
            })
    return alerts


# =========================================================== AI INSIGHTS
@api.post("/ai/insights")
async def ai_insights(inp: InsightsInput, user: CurrentUser = Depends(get_current_user)):
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=503, detail="AI key not configured")

    scoped = _scope_branch(user, inp.branch_id)
    q: dict[str, Any] = {"restaurant_id": user.restaurant_id, "archived": {"$ne": True}}
    if scoped:
        q["branch_id"] = scoped
    items = await db.items.find(q, {"_id": 0}).to_list(2000)

    # build compact summary
    since = iso(now_utc() - timedelta(days=14))
    summary_lines = []
    for it in items[:40]:
        cur = await compute_item_current_stock(it)
        # 14-day usage
        pipeline = [
            {"$match": {
                "restaurant_id": user.restaurant_id, "item_id": it["id"],
                "type": {"$in": ["used", "wasted", "damaged"]},
                "created_at": {"$gte": since},
            }},
            {"$group": {"_id": None, "total": {"$sum": "$quantity"}}},
        ]
        used = 0.0
        async for r in db.movements.aggregate(pipeline):
            used = float(r["total"])
        daily = used / 14 if used else 0
        days_left = round(cur / daily, 1) if daily > 0 else None
        summary_lines.append(
            f"- {it['name']}: {cur} {it['unit']} on hand, reorder at {it.get('reorder_level',0)}, "
            f"avg daily use {round(daily,2)}, days-until-stockout: {days_left}"
        )
    inventory_text = "\n".join(summary_lines) if summary_lines else "No inventory yet."

    system_msg = (
        "You are RestaurantOS AI, the operations analyst embedded inside RestaurantOS — "
        "a modern restaurant operating system. Given the inventory snapshot below, write "
        "3-5 SHORT, punchy, natural-language insights (max 22 words each) that a busy "
        "restaurant manager can scan in 5 seconds. Prioritise stockouts, spikes, "
        "wastage anomalies and reorder urgency. Speak in confident, plain English. "
        "No preamble. Output as a clean bulleted list (use '• '). "
        "Example tone: 'Chicken stock will run out in 2 days.', "
        "'Rice consumption increased by 18% this week.', "
        "'Consider reordering cooking oil tomorrow.'"
    )
    user_msg = f"Inventory snapshot (last 14 days):\n{inventory_text}"

    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage  # type: ignore

        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"insights-{user.restaurant_id}",
            system_message=system_msg,
        ).with_model("anthropic", "claude-sonnet-4-6")
        response = await chat.send_message(UserMessage(text=user_msg))
        text = str(response)
    except Exception as e:
        logger.exception("AI insights failed")
        raise HTTPException(status_code=502, detail=f"AI service error: {e}") from e

    return {
        "generated_at": iso(now_utc()),
        "text": text,
        "item_count": len(items),
    }


# =========================================================== SETUP
app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    logger.info("Mongo config loaded: DB_NAME=%s MONGO_URL=%s", DB_NAME, redact_mongo_url(MONGO_URL))
    try:
        await client.admin.command("ping")
        logger.info("Mongo connected successfully")
        await db.users.create_index("email", unique=True)
        await db.branches.create_index([("restaurant_id", 1), ("code", 1)], unique=True)
        await db.items.create_index([("restaurant_id", 1), ("branch_id", 1), ("name", 1)])
        await db.items.create_index([("restaurant_id", 1), ("branch_id", 1), ("name_key", 1)])
        await db.movements.create_index([("restaurant_id", 1), ("item_id", 1), ("created_at", -1)])
        await db.audit_logs.create_index([("restaurant_id", 1), ("created_at", -1)])
        await db.staff_submissions.create_index([("restaurant_id", 1), ("branch_id", 1), ("status", 1), ("created_at", -1)])
    except PyMongoError as exc:
        logger.exception("Mongo connection error: %s", exc)
    logger.info("RestaurantOS API ready.")


@app.on_event("shutdown")
async def shutdown():
    client.close()
