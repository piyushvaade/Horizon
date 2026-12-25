# Horizon — MySQL Database Setup & Tally Import Guide (Phase 3)

## 1. Prerequisites
- MySQL 8.x running locally (e.g. `localhost:3306`)
- An empty schema/database named `horizon`:
  ```sql
  CREATE DATABASE IF NOT EXISTS horizon
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;
  ```
- `backend/.env` configured with a valid MySQL SQLAlchemy URL (see `backend/.env.example`):
  ```env
  DATABASE_URL=mysql+pymysql://<user>:<password>@localhost:3306/horizon?charset=utf8mb4
  ```

## 2. Apply Alembic Migrations
From `Horizon/backend/`:
```powershell
.\.venv\Scripts\alembic.exe upgrade head
```

## 3. Import Tally XML Dataset
The importer is transactional (rolls back on any error) and idempotent by `(business_id, file_sha256)`. Re-running on an already imported file skips re-insertion and runs a full parsed-vs-stored verification report. Attempting to import a different file over an existing business dataset raises `DatasetConflictError` instead of silently overwriting.

```powershell
cd C:\Users\omwag\.gemini\antigravity\scratch\Horizon\backend
.\.venv\Scripts\python.exe scripts\import_tally_xml.py ..\data\shree_ganesh_polymers_tally.xml
```

## 4. Verify Health & Tests
```powershell
.\.venv\Scripts\python.exe -m pytest -v
```
