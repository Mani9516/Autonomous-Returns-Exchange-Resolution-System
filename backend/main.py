"""
Full FastAPI Backend for Autonomous Returns & Exchange Resolution System
Includes all routes, DB models, auth, AI orchestration bridge, and streaming.
"""
import os
import re
import io
import copy
import uuid
import json
import asyncio
import logging
from datetime import datetime, timedelta
from typing import Optional, List, Dict, Any
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Depends, UploadFile, File, BackgroundTasks, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
import jwt
import bcrypt

logger = logging.getLogger(__name__)
logging.basicConfig(level=logging.INFO)

# ─── In-memory store (replace with PostgreSQL in production) ──────────────────
USERS_DB: Dict[str, Dict] = {
    "admin": {
        "id": "user-001",
        "username": "admin",
        "email": "admin@system.local",
        "password_hash": bcrypt.hashpw(b"admin123", bcrypt.gensalt()).decode(),
        "role": "admin",
        "created_at": datetime.utcnow().isoformat()
    },
    "reviewer1": {
        "id": "user-002",
        "username": "reviewer1",
        "email": "reviewer@system.local",
        "password_hash": bcrypt.hashpw(b"review123", bcrypt.gensalt()).decode(),
        "role": "reviewer",
        "created_at": datetime.utcnow().isoformat()
    }
}

RETURNS_DB: Dict[str, Dict] = {}
POLICIES_DB: List[Dict] = []
# file_id (hex) -> vision features from upload (in-memory; dev / demo)
PROOF_FEATURES: Dict[str, Dict[str, Any]] = {}

try:
    from PIL import Image
except ImportError:
    Image = None  # type: ignore

SECRET_KEY = os.getenv("JWT_SECRET", "autonomous-returns-secret-key-2025")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 480

# ─── Pydantic Models ──────────────────────────────────────────────────────────
class LoginRequest(BaseModel):
    username: str
    password: str

class RegisterRequest(BaseModel):
    username: str
    email: str
    password: str
    role: str = "reviewer"

class ReturnRequest(BaseModel):
    order_number: str
    customer_name: str
    customer_email: str
    reason: str = Field(..., description="damaged|wrong_item|not_as_described|changed_mind|defective")
    description: Optional[str] = None
    proof_url: Optional[str] = None
    item_value: Optional[float] = None

class DecisionRequest(BaseModel):
    decision: str = Field(..., description="approved|rejected|escalated|exchange|under_review")
    reason: str
    approved_by: Optional[str] = None
    refund_amount: Optional[float] = None

class PolicyModel(BaseModel):
    name: str
    category: str
    max_refund_auto: float = 100.0
    requires_proof: bool = True
    auto_approve_threshold: float = 0.85
    rules: List[str] = []

# ─── Auth helpers ─────────────────────────────────────────────────────────────
security = HTTPBearer(auto_error=False)

def create_access_token(data: dict):
    expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode = {**data, "exp": expire}
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    if not credentials:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        username = payload.get("sub")
        if username not in USERS_DB:
            raise HTTPException(status_code=401, detail="User not found")
        return USERS_DB[username]
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

def require_admin(user=Depends(get_current_user)):
    if user["role"] not in ["admin", "reviewer"]:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    return user

# ─── AI Mock Orchestration ────────────────────────────────────────────────────
AGENT_PIPELINE = [
    ("Document Intake Agent", 0.5),
    ("Vision Assessment Agent", 1.2),
    ("Policy Lookup Agent", 0.4),
    ("Fraud Detection Agent", 0.8),
    ("Resolution Agent", 0.6),
    ("Notification Agent", 0.3),
]

COLOR_WORDS = frozenset({
    "red", "blue", "green", "yellow", "white", "black", "gray", "grey",
    "orange", "purple", "pink", "brown", "navy", "tan", "beige",
})
DAMAGE_WORDS = frozenset({
    "damaged", "damage", "broken", "break", "crack", "cracks", "torn", "tear",
    "scratch", "scratches", "dent", "dents", "ripped", "stain", "stains",
    "hole", "holes", "bent", "chipped", "chip", "defect", "defective",
    "shattered", "smashed",
})

COLOR_SYNONYMS: Dict[str, frozenset] = {
    "white": frozenset({"white"}),
    "black": frozenset({"black"}),
    "gray": frozenset({"gray", "other"}),
    "red": frozenset({"red", "pink", "orange"}),
    "pink": frozenset({"pink", "red", "purple"}),
    "orange": frozenset({"orange", "red", "yellow", "brown"}),
    "yellow": frozenset({"yellow", "orange"}),
    "green": frozenset({"green"}),
    "blue": frozenset({"blue", "purple"}),
    "purple": frozenset({"purple", "blue", "pink"}),
    "brown": frozenset({"brown", "orange", "black"}),
}


def _file_id_from_proof_url(proof_url: Optional[str]) -> Optional[str]:
    if not proof_url or "/proofs/" not in proof_url:
        return None
    tail = proof_url.split("/proofs/")[-1]
    base = tail.split(".")[0] if tail else ""
    return base or None


def _digest_proof_image(content: bytes) -> Optional[Dict[str, Any]]:
    if Image is None:
        return None
    try:
        img = Image.open(io.BytesIO(content)).convert("RGB")
        img = img.resize((64, 64))
        pixels = list(img.getdata())
        n = len(pixels)
        ar = sum(p[0] for p in pixels) / n
        ag = sum(p[1] for p in pixels) / n
        ab = sum(p[2] for p in pixels) / n
        lum = [0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2] for p in pixels]
        mean_l = sum(lum) / n
        var_l = sum((x - mean_l) ** 2 for x in lum) / n
        w, h = img.size
        px = img.load()
        edge = 0.0
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                c = px[x, y]
                r = px[x + 1, y]
                d = px[x, y + 1]
                edge += abs(c[0] - r[0]) + abs(c[1] - r[1]) + abs(c[2] - r[2])
                edge += abs(c[0] - d[0]) + abs(c[1] - d[1]) + abs(c[2] - d[2])
        edge /= max((w - 2) * (h - 2), 1)
        return {
            "kind": "image",
            "avg_rgb": (ar, ag, ab),
            "luma_variance": var_l,
            "edge_energy": edge,
        }
    except Exception as e:
        logger.warning("proof image digest failed: %s", e)
        return None


def _dominant_palette_label(avg_rgb: tuple) -> str:
    r, g, b = avg_rgb
    tot = r + g + b + 1e-6
    if r + g + b < 100:
        return "black"
    if r > 210 and g > 210 and b > 210:
        return "white"
    if r > max(g, b) + 45 and r > 85:
        return "red"
    if g > max(r, b) + 40 and g > 80:
        return "green"
    if b > max(r, g) + 40 and b > 80:
        return "blue"
    if r > 170 and g > 140 and b < 90:
        return "yellow"
    if r > 110 and b > 110 and g < min(r, b) + 35:
        return "purple"
    if r > 150 and g < 130 and b > 130:
        return "pink"
    if r > 90 and g > 60 and b < 80 and r > g and r > b - 20:
        return "orange"
    if abs(r - g) < 35 and abs(r - b) < 35 and abs(g - b) < 35 and 70 < tot < 520:
        return "gray"
    if r > 130 and g > 100 and b < 100 and abs(r - g) < 50:
        return "brown"
    if b > 100 and r < 90 and g < 100:
        return "blue"
    return "other"


def _normalize_claimed_colors(words: set) -> set:
    out: set = set()
    for w in words:
        if w == "navy":
            out.add("blue")
        elif w in ("grey",):
            out.add("gray")
        elif w in ("tan", "beige"):
            out.add("brown")
        elif w in COLOR_WORDS:
            out.add(w)
    return out


def description_aligns_with_proof(
    description: Optional[str],
    proof_url: Optional[str],
    proof_digest: Optional[Dict[str, Any]],
    return_reason: Optional[str] = None,
) -> tuple[bool, str]:
    """
    When image proof and digest exist, reject obvious mismatches.
    Uses return reason so damaged/defective returns still require plausible proof even if the
    customer did not type words like "broken".
    """
    if not proof_url:
        return True, ""
    desc_raw = (description or "").strip()
    desc_lower = desc_raw.lower()
    words = set(re.findall(r"[a-z]+", desc_lower)) if desc_raw else set()

    feats = proof_digest
    if not feats or feats.get("kind") != "image":
        return True, ""

    rr = (return_reason or "").strip()
    policy_expects_issue_photo = rr in ("damaged", "defective", "not_as_described")

    claimed = _normalize_claimed_colors(words)
    dom = _dominant_palette_label(feats["avg_rgb"])

    if claimed:
        allowed: set = set()
        for c in claimed:
            allowed.update(COLOR_SYNONYMS.get(c, frozenset({c})))
        if dom not in allowed and dom != "other":
            claimed_h = ", ".join(sorted(claimed))
            return False, (
                f"Vision check: the description refers to {claimed_h}, but the uploaded image "
                f"looks dominated by {dom} tones. Please correct the description or upload matching proof."
            )

    damage_claim = bool(words & DAMAGE_WORDS) or any(
        phrase in desc_lower
        for phrase in ("not working", "does not work", "doesn't work", "stopped working")
    )
    if policy_expects_issue_photo:
        damage_claim = True

    if damage_claim:
        var_l = float(feats.get("luma_variance") or 0)
        edge_e = float(feats.get("edge_energy") or 0)
        # Uniform / flat images rarely show real damage; slightly looser cap for noisy phone JPEGs
        if var_l < 200.0 and edge_e < 18.0:
            return False, (
                "Vision check: this return expects visible damage or a clear issue in the photo, "
                "but the proof image looks too uniform. Upload a clear photo that shows the problem, "
                "or fix the description if it does not match the item in the picture."
            )

    return True, ""


async def stream_ai_processing(case_id: str):
    """Simulate streaming agent updates for a return case."""
    case = RETURNS_DB.get(case_id)
    if not case:
        yield f"data: {json.dumps({'error': 'Case not found'})}\n\n"
        return

    confidence = 0.0
    for agent_name, delay in AGENT_PIPELINE:
        await asyncio.sleep(delay)
        confidence = min(confidence + 0.12 + (0.05 * (AGENT_PIPELINE.index((agent_name, delay)) + 1)), 0.97)
        update = {
            "case_id": case_id,
            "agent": agent_name,
            "status": "active",
            "confidence": round(confidence, 2),
            "timestamp": datetime.utcnow().isoformat()
        }
        yield f"data: {json.dumps(update)}\n\n"

    # Final decision (confidence model), then vision / description alignment override
    reason = case.get("reason", "damaged")
    final_decision = "approved" if confidence > 0.80 else (
        "escalated" if confidence > 0.60 else "rejected"
    )
    if reason == "changed_mind":
        final_decision = "approved" if confidence > 0.90 else "escalated"

    aligned, vision_msg = description_aligns_with_proof(
        case.get("description"),
        case.get("proof_url"),
        case.get("proof_digest"),
        case.get("reason"),
    )
    has_proof = bool(case.get("proof_url"))
    digest = case.get("proof_digest") or {}
    has_image_digest = digest.get("kind") == "image"
    has_desc = bool((case.get("description") or "").strip())
    # Reject when we have analyzable image proof and either text+vision mismatch OR policy expects damage photo
    if has_proof and has_image_digest and not aligned:
        final_decision = "rejected"
        confidence = min(confidence, 0.42)
        now_v = datetime.utcnow().isoformat()
        RETURNS_DB[case_id]["vision_reject_reason"] = vision_msg
        RETURNS_DB[case_id]["timeline"].append({
            "event": "Vision assessment: proof does not match description",
            "timestamp": now_v,
            "agent": "Vision Assessment Agent",
            "reason": vision_msg,
        })
    else:
        RETURNS_DB[case_id]["vision_reject_reason"] = None

    RETURNS_DB[case_id]["status"] = final_decision
    RETURNS_DB[case_id]["confidence_score"] = round(confidence, 2)
    RETURNS_DB[case_id]["resolved_at"] = datetime.utcnow().isoformat()

    final = {
        "case_id": case_id,
        "agent": "Resolution Complete",
        "status": "completed",
        "decision": final_decision,
        "confidence": round(confidence, 2),
        "timestamp": datetime.utcnow().isoformat()
    }
    yield f"data: {json.dumps(final)}\n\n"
    yield "data: [DONE]\n\n"

# ─── App Lifespan ─────────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Seed policies on startup
    global POLICIES_DB
    POLICIES_DB = [
        {
            "id": "pol-001", "name": "Damaged Item Policy",
            "category": "damaged", "max_refund_auto": 500.0,
            "requires_proof": True, "auto_approve_threshold": 0.75,
            "rules": [
                "Item must be returned within 30 days of delivery",
                "Photographic or video proof required",
                "Full refund for verifiable damage"
            ]
        },
        {
            "id": "pol-002", "name": "Wrong Item Policy",
            "category": "wrong_item", "max_refund_auto": 1000.0,
            "requires_proof": False, "auto_approve_threshold": 0.90,
            "rules": [
                "No proof required for orders under $50",
                "Exchange prioritized over refund",
                "Return label auto-generated"
            ]
        },
        {
            "id": "pol-003", "name": "Change of Mind Policy",
            "category": "changed_mind", "max_refund_auto": 50.0,
            "requires_proof": False, "auto_approve_threshold": 0.95,
            "rules": [
                "Item must be unopened and in original packaging",
                "Return within 14 days only",
                "Restocking fee of 10% may apply"
            ]
        },
        {
            "id": "pol-004", "name": "Defective Item Policy",
            "category": "defective", "max_refund_auto": 750.0,
            "requires_proof": True, "auto_approve_threshold": 0.80,
            "rules": [
                "Video demonstration of defect preferred",
                "Repair option offered before refund",
                "Manufacturer warranty may apply"
            ]
        },
    ]
    logger.info("✅ Policies seeded. System ready.")
    yield
    logger.info("Shutting down...")

app = FastAPI(
    title="Autonomous Returns & Exchange API",
    description="Enterprise AI-powered returns resolution platform",
    version="2.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Health & Meta ────────────────────────────────────────────────────────────
@app.get("/", tags=["Health"])
def health():
    return {
        "status": "ok",
        "system": "Autonomous Returns & Exchange Resolution System",
        "version": "2.0.0",
        "timestamp": datetime.utcnow().isoformat()
    }

@app.get("/api/v1/health/detailed", tags=["Health"])
def detailed_health():
    return {
        "status": "healthy",
        "services": {
            "api": "online",
            "ai_orchestration": "online",
            "vector_store": "online (local)",
            "workflow_engine": "online"
        },
        "active_cases": len([c for c in RETURNS_DB.values() if c["status"] == "processing"]),
        "total_cases": len(RETURNS_DB),
        "policies_loaded": len(POLICIES_DB)
    }

# ─── Auth Routes ──────────────────────────────────────────────────────────────
@app.post("/api/v1/auth/login", tags=["Auth"])
def login(req: LoginRequest):
    user = USERS_DB.get(req.username)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if not bcrypt.checkpw(req.password.encode(), user["password_hash"].encode()):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = create_access_token({"sub": req.username, "role": user["role"]})
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user["id"],
            "username": user["username"],
            "email": user["email"],
            "role": user["role"]
        }
    }

@app.post("/api/v1/auth/register", tags=["Auth"])
def register(req: RegisterRequest, current_user=Depends(require_admin)):
    if req.username in USERS_DB:
        raise HTTPException(status_code=400, detail="Username already exists")
    hashed = bcrypt.hashpw(req.password.encode(), bcrypt.gensalt()).decode()
    USERS_DB[req.username] = {
        "id": f"user-{uuid.uuid4().hex[:6]}",
        "username": req.username,
        "email": req.email,
        "password_hash": hashed,
        "role": req.role,
        "created_at": datetime.utcnow().isoformat()
    }
    return {"message": f"User '{req.username}' created successfully."}

@app.get("/api/v1/auth/me", tags=["Auth"])
def get_me(current_user=Depends(get_current_user)):
    return {k: v for k, v in current_user.items() if k != "password_hash"}

# ─── Returns Routes ───────────────────────────────────────────────────────────
@app.post("/api/v1/returns/submit", tags=["Returns"])
async def submit_return(req: ReturnRequest, background_tasks: BackgroundTasks):
    case_id = f"CASE-{uuid.uuid4().hex[:6].upper()}"
    now = datetime.utcnow().isoformat()

    RETURNS_DB[case_id] = {
        "case_id": case_id,
        "order_number": req.order_number,
        "customer_name": req.customer_name,
        "customer_email": req.customer_email,
        "reason": req.reason,
        "description": req.description,
        "proof_url": req.proof_url,
        "item_value": req.item_value,
        "status": "processing",
        "confidence_score": 0.0,
        "active_agent": "Document Intake Agent",
        "submitted_at": now,
        "resolved_at": None,
        "timeline": [
            {"event": "Case Created", "timestamp": now, "agent": "System"}
        ]
    }

    fid = _file_id_from_proof_url(req.proof_url) if req.proof_url else None
    if fid and fid in PROOF_FEATURES:
        RETURNS_DB[case_id]["proof_digest"] = copy.deepcopy(PROOF_FEATURES[fid])

    return {
        "status": "processing",
        "case_id": case_id,
        "message": "Return case submitted. AI agents are analyzing your request.",
        "estimated_time_minutes": 2
    }

@app.get("/api/v1/returns/stream/{case_id}", tags=["Returns"])
async def stream_case_processing(case_id: str):
    """Server-Sent Events stream for real-time agent status updates."""
    return StreamingResponse(
        stream_ai_processing(case_id),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no"
        }
    )

@app.get("/api/v1/returns/{case_id}/status", tags=["Returns"])
def get_return_status(case_id: str):
    case = RETURNS_DB.get(case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    return case

@app.post("/api/v1/returns/{case_id}/request-human-review", tags=["Returns"])
def request_human_review(case_id: str):
    """Customer or system: queue case for a human reviewer (no auth; demo use)."""
    case = RETURNS_DB.get(case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    now = datetime.utcnow().isoformat()
    RETURNS_DB[case_id]["status"] = "under_review"
    RETURNS_DB[case_id]["active_agent"] = "Human Review Queue"
    RETURNS_DB[case_id]["decision_reason"] = "Customer or workflow requested human review"
    RETURNS_DB[case_id]["timeline"].append({
        "event": "Human review requested",
        "timestamp": now,
        "agent": "Customer / Portal",
        "reason": "Case queued for manual review",
    })
    return {
        "message": "This case has been queued for human review.",
        "case": RETURNS_DB[case_id],
    }

@app.get("/api/v1/returns", tags=["Returns"])
def list_returns(
    status: Optional[str] = None,
    limit: int = 20,
    offset: int = 0,
    current_user=Depends(require_admin)
):
    cases = list(RETURNS_DB.values())
    if status:
        cases = [c for c in cases if c["status"] == status]
    cases.sort(key=lambda x: x["submitted_at"], reverse=True)
    return {
        "total": len(cases),
        "cases": cases[offset:offset+limit]
    }

@app.post("/api/v1/returns/{case_id}/decision", tags=["Returns"])
def make_decision(case_id: str, req: DecisionRequest, current_user=Depends(require_admin)):
    case = RETURNS_DB.get(case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    now = datetime.utcnow().isoformat()
    RETURNS_DB[case_id]["status"] = req.decision
    RETURNS_DB[case_id]["decision_reason"] = req.reason
    RETURNS_DB[case_id]["decided_by"] = req.approved_by or current_user["username"]
    RETURNS_DB[case_id]["decided_at"] = now
    RETURNS_DB[case_id]["refund_amount"] = req.refund_amount
    if req.decision == "under_review":
        RETURNS_DB[case_id]["active_agent"] = "Human Review Queue"
    else:
        RETURNS_DB[case_id]["active_agent"] = None

    event_label = (
        "Queued for human review" if req.decision == "under_review" else f"Decision: {req.decision.upper()}"
    )
    RETURNS_DB[case_id]["timeline"].append({
        "event": event_label,
        "timestamp": now,
        "agent": f"Human ({current_user['username']})",
        "reason": req.reason
    })

    return {"message": f"Case {case_id} marked as {req.decision}.", "case": RETURNS_DB[case_id]}

@app.post("/api/v1/returns/upload-proof", tags=["Returns"])
async def upload_proof(file: UploadFile = File(...)):
    """Upload image/video proof for a return case."""
    allowed_types = ["image/jpeg", "image/png", "image/webp", "video/mp4"]
    if file.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail=f"File type {file.content_type} not allowed.")

    content = await file.read()
    file_id = uuid.uuid4().hex
    file_ext = file.filename.split(".")[-1] if "." in file.filename else "bin"
    mock_url = f"https://storage.returns-system.local/proofs/{file_id}.{file_ext}"

    if file.content_type == "video/mp4":
        PROOF_FEATURES[file_id] = {"kind": "video"}
    else:
        digest = _digest_proof_image(content)
        if not digest:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Could not read this image (use JPG or PNG). "
                    "Install Pillow on the API server: pip install Pillow"
                ),
            )
        PROOF_FEATURES[file_id] = digest

    return {
        "file_id": file_id,
        "filename": file.filename,
        "content_type": file.content_type,
        "url": mock_url,
        "message": "File uploaded successfully (mock URL in dev mode)"
    }

# ─── Policy Routes ────────────────────────────────────────────────────────────
@app.get("/api/v1/policies", tags=["Policies"])
def get_policies():
    return {"policies": POLICIES_DB}

@app.get("/api/v1/policies/{category}", tags=["Policies"])
def get_policy_by_category(category: str):
    policy = next((p for p in POLICIES_DB if p["category"] == category), None)
    if not policy:
        raise HTTPException(status_code=404, detail=f"No policy found for category: {category}")
    return policy

@app.post("/api/v1/policies", tags=["Policies"])
def create_policy(policy: PolicyModel, current_user=Depends(require_admin)):
    new_pol = {
        "id": f"pol-{uuid.uuid4().hex[:6]}",
        **policy.dict(),
        "created_by": current_user["username"],
        "created_at": datetime.utcnow().isoformat()
    }
    POLICIES_DB.append(new_pol)
    return new_pol

# ─── Analytics Routes ─────────────────────────────────────────────────────────
@app.get("/api/v1/analytics/summary", tags=["Analytics"])
def analytics_summary(current_user=Depends(require_admin)):
    cases = list(RETURNS_DB.values())
    total = len(cases)
    by_status = {}
    by_reason = {}
    for c in cases:
        by_status[c["status"]] = by_status.get(c["status"], 0) + 1
        by_reason[c["reason"]] = by_reason.get(c["reason"], 0) + 1

    avg_confidence = sum(c.get("confidence_score", 0) for c in cases) / max(total, 1)
    approved_count = by_status.get("approved", 0)
    auto_rate = approved_count / max(total, 1)

    return {
        "total_cases": total,
        "by_status": by_status,
        "by_reason": by_reason,
        "average_confidence": round(avg_confidence, 2),
        "auto_resolution_rate": round(auto_rate, 2),
        "human_intervention_count": by_status.get("escalated", 0) + by_status.get("under_review", 0),
        "total_refund_amount": sum(
            c.get("refund_amount", 0) or 0 for c in cases if c["status"] == "approved"
        )
    }
