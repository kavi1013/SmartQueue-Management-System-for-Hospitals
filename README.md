# Smart Queue Management

Full-stack hospital queue app with:
- FastAPI backend
- MySQL persistence
- React frontend
- Real-time queue updates via SSE
- Role-based auth (patient/admin)

## 1) MySQL Setup

Create database:

```sql
CREATE DATABASE smart_queue;
```

Set backend database URL:

```powershell
$env:DATABASE_URL="mysql+pymysql://root:root@127.0.0.1:3306/smart_queue"
```

Default in code is already `root:root`, so this env var is optional unless you want a different user/password.

## 2) Backend Setup

```powershell
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Backend runs at `http://127.0.0.1:8000`.

## 3) Frontend Setup

```powershell
cd frontend
npm install
npm start
```

Frontend runs at `http://localhost:3000`.

Optional frontend API override:

```powershell
$env:REACT_APP_API_BASE="http://127.0.0.1:8000/api"
```

## 4) What Is Persisted in MySQL

- Users (`users`)
- Doctors (`doctors`)
- Queue entries and token states (`queue_entries`)

Tables are auto-created on backend startup.
Database `smart_queue` is auto-created by backend if it does not exist.

## 5) Real-Time Behavior

- Patient `Queue Status` updates live as admin calls next token.
- Admin dashboard updates queue metrics live without page refresh.

## 6) How To Create Admin Account

- Open Register page.
- Choose role `Admin`.
- Submit name, email, and password.
- Then login from common Login page by selecting role `Admin`.
