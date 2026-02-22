from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import ContactMessage

router = APIRouter(prefix="/contact", tags=["Contact"])


class ContactRequest(BaseModel):
    name: str
    email: EmailStr
    phone: str | None = None
    subject: str
    message: str


@router.post("")
def submit_contact(payload: ContactRequest, db: Session = Depends(get_db)):
    name = payload.name.strip()
    subject = payload.subject.strip()
    message = payload.message.strip()
    phone = payload.phone.strip() if payload.phone else None

    if len(name) < 2:
        raise HTTPException(status_code=422, detail="name must be at least 2 characters")
    if len(subject) < 3:
        raise HTTPException(status_code=422, detail="subject must be at least 3 characters")
    if len(message) < 10:
        raise HTTPException(status_code=422, detail="message must be at least 10 characters")

    contact_message = ContactMessage(
        name=name,
        email=payload.email.lower(),
        phone=phone,
        subject=subject,
        message=message,
        status="new",
    )
    db.add(contact_message)
    db.commit()
    db.refresh(contact_message)

    return {
        "message": "Thanks for contacting us. We will get back to you soon.",
        "ticket_id": contact_message.id,
    }
