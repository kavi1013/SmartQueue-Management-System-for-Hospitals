from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import AppSetting

router = APIRouter(prefix="/settings", tags=["Settings"])

WAIT_MINUTES_KEY = "minutes_per_patient"
DEFAULT_WAIT_MINUTES = 5


class QueueSettingsRequest(BaseModel):
    minutes_per_patient: int = Field(ge=1, le=60)


class WebsiteSettingsRequest(BaseModel):
    site_name: str = Field(min_length=2, max_length=60)
    support_email: EmailStr
    support_phone: str = Field(min_length=7, max_length=30)
    office_hours: str = Field(min_length=3, max_length=120)
    office_address: str = Field(min_length=5, max_length=255)
    homepage_headline: str = Field(min_length=5, max_length=120)
    homepage_subtitle: str = Field(min_length=5, max_length=180)
    enable_contact_form: bool = True


WEBSITE_SETTING_DEFAULTS: dict[str, str] = {
    "site_name": "SmartQueue",
    "support_email": "support@smartqueue.com",
    "support_phone": "+1 (800) 555-0142",
    "office_hours": "Monday to Saturday, 8:00 AM to 8:00 PM",
    "office_address": "SmartQueue Help Center, 120 Health Ave, San Jose, CA",
    "homepage_headline": "Smarter Hospital Queue Management",
    "homepage_subtitle": "Skip long lines and track your token in real time.",
    "enable_contact_form": "true",
}


def get_setting_value(db: Session, key: str, default: str):
    value = db.query(AppSetting.value).filter(AppSetting.key == key).scalar()
    return value if value is not None else default


def set_setting_value(db: Session, key: str, value: str):
    row = db.query(AppSetting).filter(AppSetting.key == key).first()
    if not row:
        row = AppSetting(key=key, value=value)
        db.add(row)
    else:
        row.value = value
    return row


def get_settings_map(db: Session, defaults: dict[str, str]):
    keys = list(defaults.keys())
    rows = db.query(AppSetting.key, AppSetting.value).filter(AppSetting.key.in_(keys)).all()
    value_map = {key: value for key, value in rows}
    return {key: value_map.get(key, defaults[key]) for key in keys}


@router.get("/queue")
def get_queue_settings(db: Session = Depends(get_db)):
    value = get_setting_value(db, WAIT_MINUTES_KEY, str(DEFAULT_WAIT_MINUTES))
    try:
        minutes = int(value)
    except ValueError as exc:
        raise HTTPException(status_code=500, detail="Invalid queue setting value") from exc

    return {
        "minutes_per_patient": minutes,
    }


@router.put("/queue")
def update_queue_settings(payload: QueueSettingsRequest, db: Session = Depends(get_db)):
    set_setting_value(db, WAIT_MINUTES_KEY, str(payload.minutes_per_patient))
    db.commit()
    return {
        "message": "Queue settings updated successfully",
        "minutes_per_patient": payload.minutes_per_patient,
    }


@router.get("/website")
def get_website_settings(db: Session = Depends(get_db)):
    settings = get_settings_map(db, WEBSITE_SETTING_DEFAULTS)
    return {
        "site_name": settings["site_name"],
        "support_email": settings["support_email"],
        "support_phone": settings["support_phone"],
        "office_hours": settings["office_hours"],
        "office_address": settings["office_address"],
        "homepage_headline": settings["homepage_headline"],
        "homepage_subtitle": settings["homepage_subtitle"],
        "enable_contact_form": settings["enable_contact_form"].lower() == "true",
    }


@router.put("/website")
def update_website_settings(payload: WebsiteSettingsRequest, db: Session = Depends(get_db)):
    values = {
        "site_name": payload.site_name.strip(),
        "support_email": payload.support_email.lower(),
        "support_phone": payload.support_phone.strip(),
        "office_hours": payload.office_hours.strip(),
        "office_address": payload.office_address.strip(),
        "homepage_headline": payload.homepage_headline.strip(),
        "homepage_subtitle": payload.homepage_subtitle.strip(),
        "enable_contact_form": "true" if payload.enable_contact_form else "false",
    }
    for key, value in values.items():
        set_setting_value(db, key, value)

    db.commit()
    return {"message": "Website settings updated successfully"}


@router.get("/public")
def get_public_settings(db: Session = Depends(get_db)):
    website = get_settings_map(db, WEBSITE_SETTING_DEFAULTS)
    minutes_value = get_setting_value(db, WAIT_MINUTES_KEY, str(DEFAULT_WAIT_MINUTES))
    try:
        minutes_per_patient = max(1, int(minutes_value))
    except ValueError:
        minutes_per_patient = DEFAULT_WAIT_MINUTES

    return {
        "site_name": website["site_name"],
        "support_email": website["support_email"],
        "support_phone": website["support_phone"],
        "office_hours": website["office_hours"],
        "office_address": website["office_address"],
        "homepage_headline": website["homepage_headline"],
        "homepage_subtitle": website["homepage_subtitle"],
        "enable_contact_form": website["enable_contact_form"].lower() == "true",
        "minutes_per_patient": minutes_per_patient,
    }
