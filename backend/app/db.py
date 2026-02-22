import os

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import declarative_base, sessionmaker

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "mysql+pymysql://root:ROOT@127.0.0.1:3306/smart_queue",
)


def ensure_database_exists():
    url = make_url(DATABASE_URL)
    if not url.database:
        return

    if not url.drivername.startswith("mysql"):
        return

    server_url = url.set(database=None)
    server_engine = create_engine(server_url, future=True, pool_pre_ping=True)
    database_name = url.database.replace("`", "``")
    with server_engine.connect() as connection:
        connection.execute(text(f"CREATE DATABASE IF NOT EXISTS `{database_name}`"))
        connection.commit()
    server_engine.dispose()


ensure_database_exists()

engine = create_engine(DATABASE_URL, future=True, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
