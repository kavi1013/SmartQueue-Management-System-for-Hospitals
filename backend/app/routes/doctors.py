from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Doctor

router = APIRouter(prefix="/doctors", tags=["Doctors"])


class AddDoctorRequest(BaseModel):
    name: str


@router.get("/")
def list_doctors(db: Session = Depends(get_db)):
    doctors = db.query(Doctor).order_by(Doctor.name.asc()).all()
    return {"doctors": [doctor.name for doctor in doctors]}


@router.post("/")
def add_doctor(payload: AddDoctorRequest, db: Session = Depends(get_db)):
    name = payload.name.strip()
    if not name:
        return {"message": "Doctor name is required"}
    doctor = db.query(Doctor).filter(Doctor.name == name).first()
    if not doctor:
        db.add(Doctor(name=name))
        db.commit()
    doctors = db.query(Doctor).order_by(Doctor.name.asc()).all()
    return {"message": "Doctor added", "doctors": [doc.name for doc in doctors]}
