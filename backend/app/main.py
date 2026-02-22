from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from app.db import Base, SessionLocal, engine
from app.models import Doctor
from app.routes.admin import router as admin_router
from app.routes.auth import router as auth_router
from app.routes.contact import router as contact_router
from app.routes.doctors import router as doctors_router
from app.routes.queue import router as queue_router
from app.routes.settings import router as settings_router

app = FastAPI(title="Smart Queue Backend")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router, prefix="/api")
app.include_router(contact_router, prefix="/api")
app.include_router(doctors_router, prefix="/api")
app.include_router(queue_router, prefix="/api")
app.include_router(settings_router, prefix="/api")
app.include_router(admin_router, prefix="/api")


@app.on_event("startup")
def init_database():
    Base.metadata.create_all(bind=engine)

    db: Session = SessionLocal()
    try:
        inspector = inspect(engine)
        if "users" in inspector.get_table_names():
            user_columns = {column["name"] for column in inspector.get_columns("users")}
            if "role" not in user_columns:
                db.execute(text("ALTER TABLE users ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'patient'"))
                db.commit()

        existing_count = db.query(Doctor).count()
        if existing_count == 0:
            db.add_all([Doctor(name="Dr. Kumar"), Doctor(name="Dr. Meena")])
            db.commit()
    finally:
        db.close()


@app.get("/")
def home():
    return {"message": "Smart Queue Backend is Running"}
