from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User

router = APIRouter(prefix="/auth", tags=["Auth"])


class RegisterRequest(BaseModel):
    name: str
    age: int | None = None
    gender: str | None = None
    mobile: str | None = None
    email: EmailStr
    password: str
    role: Literal["patient", "admin"] = "patient"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    role: Literal["patient", "admin"] = "patient"


@router.post("/register")
def register_patient(payload: RegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.lower()
    existing_user = db.query(User).filter(User.email == email).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")

    if payload.role == "patient":
        if payload.age is None or payload.age <= 0:
            raise HTTPException(status_code=422, detail="age must be a positive number")
        if not payload.gender or not payload.gender.strip():
            raise HTTPException(status_code=422, detail="gender is required for patient")
        if not payload.mobile or not payload.mobile.strip():
            raise HTTPException(status_code=422, detail="mobile is required for patient")

    new_user = User(
        name=payload.name.strip(),
        age=payload.age if payload.age is not None else 0,
        gender=payload.gender.strip() if payload.gender else "N/A",
        mobile=payload.mobile.strip() if payload.mobile else "N/A",
        email=email,
        password=payload.password,
        role=payload.role,
    )
    db.add(new_user)
    db.commit()
    return {"message": "Registration successful", "email": email, "role": payload.role}


@router.post("/login")
def login_patient(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or user.password != payload.password or user.role != payload.role:
        raise HTTPException(status_code=401, detail="Invalid email or password")

    return {
        "message": "Login successful",
        "user": {
            "name": user.name,
            "email": user.email,
            "role": user.role,
        },
    }
