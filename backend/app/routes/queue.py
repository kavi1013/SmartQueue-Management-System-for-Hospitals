import asyncio
import json
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, EmailStr
from sqlalchemy import String, cast, func, or_
from sqlalchemy.orm import Session
from starlette.responses import StreamingResponse

from app.db import SessionLocal, get_db
from app.models import AppSetting, Doctor, QueueEntry, User
import app.state as state

router = APIRouter(prefix="/queue", tags=["Queue"])
WAIT_MINUTES_KEY = "minutes_per_patient"
DEFAULT_WAIT_MINUTES = 5


class BookTokenRequest(BaseModel):
    email: EmailStr
    doctor_name: str


def serialize_queue_entry(entry: QueueEntry, patient_name: str | None = None):
    return {
        "token": entry.token,
        "email": entry.email,
        "patient_name": patient_name or entry.email.split("@")[0],
        "doctor_name": entry.doctor_name,
        "status": entry.status,
        "created_at": entry.created_at.isoformat() if entry.created_at else None,
        "called_at": entry.called_at.isoformat() if entry.called_at else None,
    }


def get_patient_name_map(db: Session, emails: list[str]):
    normalized = list({email.lower() for email in emails if email})
    if not normalized:
        return {}
    rows = db.query(User.email, User.name).filter(User.email.in_(normalized)).all()
    return {email.lower(): name for email, name in rows}


def serialize_entries_with_names(db: Session, entries: list[QueueEntry]):
    name_map = get_patient_name_map(db, [entry.email for entry in entries])
    return [
        serialize_queue_entry(entry, patient_name=name_map.get(entry.email.lower()))
        for entry in entries
    ]


def get_minutes_per_patient(db: Session):
    value = db.query(AppSetting.value).filter(AppSetting.key == WAIT_MINUTES_KEY).scalar()
    if value is None:
        return DEFAULT_WAIT_MINUTES
    try:
        minutes = int(value)
    except ValueError:
        return DEFAULT_WAIT_MINUTES
    return max(1, minutes)


def get_queue_summary(db: Session):
    minutes_per_patient = get_minutes_per_patient(db)
    current_token = db.query(func.max(QueueEntry.token)).filter(QueueEntry.status == "called").scalar() or 0
    patients_waiting = db.query(func.count(QueueEntry.id)).filter(QueueEntry.status == "waiting").scalar() or 0
    tokens_served = db.query(func.count(QueueEntry.id)).filter(QueueEntry.status == "called").scalar() or 0
    total_patients_today = db.query(func.count(QueueEntry.id)).scalar() or 0
    return {
        "current_token": int(current_token),
        "patients_waiting": int(patients_waiting),
        "estimated_wait_minutes": int(patients_waiting) * minutes_per_patient,
        "minutes_per_patient": minutes_per_patient,
        "tokens_served": int(tokens_served),
        "total_patients_today": int(total_patients_today),
    }


@router.post("/book")
async def book_token(payload: BookTokenRequest, db: Session = Depends(get_db)):
    doctor = db.query(Doctor).filter(Doctor.name == payload.doctor_name).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")

    last_token = db.query(func.max(QueueEntry.token)).scalar() or 0
    token = int(last_token) + 1
    entry = QueueEntry(
        token=token,
        email=payload.email.lower(),
        doctor_name=payload.doctor_name,
        status="waiting",
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)

    minutes_per_patient = get_minutes_per_patient(db)
    current_token = db.query(func.max(QueueEntry.token)).filter(QueueEntry.status == "called").scalar() or 0
    waiting_count = max(0, token - int(current_token) - 1)
    summary = get_queue_summary(db)
    patient_name = db.query(User.name).filter(User.email == entry.email.lower()).scalar()
    await state.publish_queue_update(
        {
            "type": "token_booked",
            "summary": summary,
            "patient": serialize_queue_entry(entry, patient_name=patient_name),
        },
        event="token_booked",
    )
    return {
        "message": "Token booked",
        "token": token,
        "doctor_name": payload.doctor_name,
        "estimated_wait_minutes": waiting_count * minutes_per_patient,
    }


@router.get("/status/{token}")
def queue_status(token: int, db: Session = Depends(get_db)):
    entry = db.query(QueueEntry).filter(QueueEntry.token == token).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Token not found")

    current_token = db.query(func.max(QueueEntry.token)).filter(QueueEntry.status == "called").scalar() or 0
    waiting_before = (
        db.query(func.count(QueueEntry.id))
        .filter(QueueEntry.status == "waiting", QueueEntry.token < token)
        .scalar()
        or 0
    )
    minutes_per_patient = get_minutes_per_patient(db)
    estimated_wait = 0 if entry.status == "called" else max(0, int(waiting_before) * minutes_per_patient)
    return {
        "current_token": int(current_token),
        "your_token": token,
        "estimated_wait_minutes": estimated_wait,
        "minutes_per_patient": minutes_per_patient,
        "status": entry.status,
        "doctor_name": entry.doctor_name,
    }


@router.get("/latest")
def latest_token_status(email: EmailStr, db: Session = Depends(get_db)):
    normalized_email = email.lower()
    entry = (
        db.query(QueueEntry)
        .filter(QueueEntry.email == normalized_email)
        .order_by(QueueEntry.token.desc())
        .first()
    )
    if not entry:
        raise HTTPException(status_code=404, detail="No token found for this email")

    current_token = db.query(func.max(QueueEntry.token)).filter(QueueEntry.status == "called").scalar() or 0
    waiting_before = (
        db.query(func.count(QueueEntry.id))
        .filter(QueueEntry.status == "waiting", QueueEntry.token < entry.token)
        .scalar()
        or 0
    )
    minutes_per_patient = get_minutes_per_patient(db)
    estimated_wait = 0 if entry.status == "called" else max(0, int(waiting_before) * minutes_per_patient)
    return {
        "current_token": int(current_token),
        "your_token": entry.token,
        "estimated_wait_minutes": estimated_wait,
        "minutes_per_patient": minutes_per_patient,
        "status": entry.status,
        "doctor_name": entry.doctor_name,
    }


@router.post("/next")
async def call_next_token(db: Session = Depends(get_db)):
    next_patient = (
        db.query(QueueEntry)
        .filter(QueueEntry.status == "waiting")
        .order_by(QueueEntry.token.asc())
        .first()
    )
    if not next_patient:
        summary = get_queue_summary(db)
        return {"message": "No patients in queue", "current_token": summary["current_token"]}

    next_patient.status = "called"
    next_patient.called_at = datetime.utcnow()
    db.commit()
    db.refresh(next_patient)

    summary = get_queue_summary(db)
    patient_name = db.query(User.name).filter(User.email == next_patient.email.lower()).scalar()
    await state.publish_queue_update(
        {
            "type": "token_called",
            "summary": summary,
            "patient": serialize_queue_entry(next_patient, patient_name=patient_name),
        },
        event="token_called",
    )
    return {
        "message": "Next patient called",
        "current_token": summary["current_token"],
        "patient": serialize_queue_entry(next_patient),
    }


@router.get("/summary")
def queue_summary(db: Session = Depends(get_db)):
    return get_queue_summary(db)


@router.get("/waiting")
def waiting_patients(db: Session = Depends(get_db)):
    waiting = (
        db.query(QueueEntry)
        .filter(QueueEntry.status == "waiting")
        .order_by(QueueEntry.token.asc())
        .all()
    )
    return {"patients": serialize_entries_with_names(db, waiting)}


@router.get("/patients")
def all_patients(
    page: int = Query(default=1, ge=1),
    size: int = Query(default=6, ge=1, le=50),
    search: str = Query(default=""),
    status: str = Query(default=""),
    doctor_name: str = Query(default=""),
    db: Session = Depends(get_db),
):
    query = db.query(QueueEntry)

    status_filter = status.strip().lower()
    if status_filter in {"waiting", "called"}:
        query = query.filter(QueueEntry.status == status_filter)

    doctor_filter = doctor_name.strip()
    if doctor_filter:
        query = query.filter(QueueEntry.doctor_name == doctor_filter)

    text = search.strip().lower()
    if text:
        query = query.filter(
            or_(
                QueueEntry.email.ilike(f"%{text}%"),
                QueueEntry.doctor_name.ilike(f"%{text}%"),
                cast(QueueEntry.token, String).ilike(f"%{text}%"),
            )
        )

    total = query.count()
    total_pages = max(1, (total + size - 1) // size)
    safe_page = min(page, total_pages)
    offset = (safe_page - 1) * size
    entries = (
        query
        .order_by(QueueEntry.token.desc())
        .offset(offset)
        .limit(size)
        .all()
    )

    return {
        "page": safe_page,
        "size": size,
        "total": total,
        "total_pages": total_pages,
        "patients": serialize_entries_with_names(db, entries),
    }


@router.post("/call/{token}")
async def call_specific_token(token: int, db: Session = Depends(get_db)):
    patient = db.query(QueueEntry).filter(QueueEntry.token == token).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Token not found")
    if patient.status == "called":
        raise HTTPException(status_code=400, detail="Token already called")

    patient.status = "called"
    patient.called_at = datetime.utcnow()
    db.commit()
    db.refresh(patient)

    summary = get_queue_summary(db)
    patient_name = db.query(User.name).filter(User.email == patient.email.lower()).scalar()
    await state.publish_queue_update(
        {
            "type": "token_called",
            "summary": summary,
            "patient": serialize_queue_entry(patient, patient_name=patient_name),
        },
        event="token_called",
    )
    return {"message": "Patient called", "current_token": summary["current_token"], "patient": serialize_queue_entry(patient)}


@router.get("/events")
async def queue_events():
    async def stream():
        subscriber = state.subscribe_queue()
        db = None
        try:
            db = SessionLocal()
            initial_payload = {
                "type": "connected",
                "summary": get_queue_summary(db),
            }
            yield f"event: connected\ndata: {json.dumps(initial_payload)}\n\n"

            while True:
                try:
                    message = await asyncio.wait_for(subscriber.get(), timeout=20)
                    yield message
                except asyncio.TimeoutError:
                    yield ": keep-alive\n\n"
        finally:
            if db is not None:
                db.close()
            state.unsubscribe_queue(subscriber)

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
