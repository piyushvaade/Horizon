# Horizon: SME Financial Analysis & Lending Platform

Horizon is a two-sided SME financial analysis and lending platform built for **Shree Ganesh Polymers** (owner: **Mr. Kulkarni**, lender: **Ms. Iyer**), evaluating a proposed **INR 45,00,000** term loan for a new moulding machine from Tally XML accounting records (`2025-12-01` to `2026-11-29`).

## Features
- **Owner Workspace (Mr. Kulkarni):** Business overview, monthly sales & June–July decline diagnostics, customer receivables & collection priority, operating expenses, bank/cash flow reconciliation, existing debt tracking, proposed loan affordability calculator, granular data-sharing controls (`10` categories + preview), lender request approval/rejection, and plain-language AI assistant.
- **Lender Workspace (Ms. Iyer):** Default-deny credit overview, revenue stability, server-anonymized customer concentration, receivables ageing, evidence-based credit assessment (`yes_with_conditions` / `insufficient_information`), information request workflow, and role-scoped AI credit assistant.

## Technology Stack
- **Backend:** Python 3.11, FastAPI, SQLAlchemy 2.x, PyMySQL, MySQL 8.x, Alembic, Pydantic v2, `lxml` (hardened XML parser), `networkx`, LangChain, LangGraph, `langchain-google-genai` (Gemini).
- **Frontend:** React 19, Vite 8, TypeScript (strict), Tailwind CSS, React Router, Recharts, Lucide React, Native Fetch API.

## Repository Structure
- `backend/`: FastAPI app, SQLAlchemy ORM models, Alembic migrations, `lxml` Tally XML parser & idempotent importer, deterministic financial services, NetworkX knowledge graph, LangChain tools, LangGraph assistant, and `pytest` suite.
- `frontend/`: React + TypeScript SPA, centralized API services (`src/services/*`), and regression tests.
- `data/`: Supplied `shree_ganesh_polymers_tally.xml` dataset.
- `docs/`: `API_CONTRACT.md`, `BACKEND_PLAN.md`, `DATABASE_SETUP.md`, `INTEGRATION_REPORT.md`, `TEST_REPORT.md`, and validation reports.

## Setup & Startup Commands

### 1. MySQL Database
```sql
CREATE DATABASE IF NOT EXISTS horizon CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```
Copy `backend/.env.example` to `backend/.env` and fill in your local `DATABASE_URL`, `GEMINI_API_KEY`, and `SESSION_SECRET_KEY`.

### 2. Python Environment, Migrations & XML Import
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
.\.venv\Scripts\pip.exe install langchain-core langgraph langchain-google-genai networkx python-multipart
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\python.exe scripts\import_tally_xml.py ..\data\shree_ganesh_polymers_tally.xml
```

### 3. Start Backend & Frontend
- **Backend (Swagger/OpenAPI at `http://127.0.0.1:8000/docs`):**
  ```powershell
  cd backend
  .\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
  ```
- **Frontend (`http://localhost:5173`):**
  Set `VITE_USE_MOCK_API=false` in `frontend/.env` to connect to FastAPI (or `true` for standalone mock mode), then run:
  ```powershell
  cd frontend
  npm install
  npm run dev
  ```

### 4. Demo Access & Tests
- **Demo Access (Real Backend Mode):** Sign in at `/login` with `kulkarni@shreeganeshpolymers.in` (owner) or `iyer@horizonlending.in` (lender) and any non-empty password. In mock mode (`VITE_USE_MOCK_API=true`), use `owner@horizon.example` / `HorizonOwnerDemo!` or `lender@horizon.example` / `HorizonLenderDemo!`.
- **Backend Tests:** `.\.venv\Scripts\python.exe -m pytest -v` (`59 passed`).
- **Frontend Checks:** `npm run type-check`, `npm run lint`, `npm run build`, and `$env:VITE_USE_MOCK_API='true'; npm test` (`10 passed`).

## Known Limitations
- Source Tally XML contains a `OPENING_BALANCE_IMBALANCE` (`-1658600.00` net delta) and `16` vouchers with `±0.01` rounding deltas, preserved transparently.
- Tally XML lacks verified bank statements, Sahyadri Co-op Bank's formal repayment schedule, machine vendor quotation, and depreciation/tax schedules.
