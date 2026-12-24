# Horizon — Frontend Project Rules & Engineering Charter

> **Mandatory Workflow Note:** Read this file at the beginning of every subsequent phase before planning or modifying any code.

---

## 1. Project Context

- **Platform:** Horizon — an AI-powered SME financial analysis and lending platform (two-person engineering challenge)
- **Business:** Shree Ganesh Polymers
- **Business Owner:** Mr. Kulkarni
- **Lender:** Ms. Iyer
- **Proposed Loan:** INR 45,00,000 for a new moulding machine
- **Data Source:** Tally XML accounting records
- **Accounting Period:** December 2025 to November 2026

---

## 2. Team Responsibilities

- **Frontend (This Workspace Scope — `frontend/`):**
  - Frontend architecture, UI/UX, charts, navigation, and API integration.
- **Backend (Teammate Scope — Do Not Touch):**
  - Python, FastAPI, MySQL, financial calculations, Tally XML parsing, LangChain, LangGraph, and Gemini.

---

## 3. Technology Stack

- **Framework:** React
- **Build Tool:** Vite
- **Language:** TypeScript (strict mode)
- **Styling:** Tailwind CSS
- **Routing:** React Router
- **Charts:** Recharts
- **Icons:** Lucide React
- **Networking:** Native Fetch API

---

## 4. Permanent Engineering Rules

1. **Inspect first:** Inspect the existing repository before modifying anything.
2. **Frontend-only scope:** Work exclusively inside the `frontend/` directory.
3. **Protect backend:** Never modify, overwrite, or generate backend implementation files.
4. **No unsolicited git actions:** Never commit or push changes unless explicitly instructed.
5. **Phase discipline:** Implement only the currently requested phase.
6. **Reuse over duplication:** Reuse existing components. Do not duplicate logic.
7. **No fake accounting truths:** Do not hardcode financial results as real accounting data.
8. **Label synthetic data:** Clearly label synthetic mock data as demo data.
9. **Backend authority:** All authoritative financial calculations come from the backend.
10. **Strict separation of concerns:** Never access MySQL, Tally XML, or Gemini directly from React.
11. **Centralized API layer:** Use a centralized, typed API service.
12. **Contract stability:** Preserve API endpoint names and response contracts.
13. **Real access control (never CSS-hidden):** Never receive restricted lender information and hide it using CSS.
14. **Session & cache isolation:** Separate owner and lender sessions and cached data.
15. **Complete UI states:** Handle loading, empty, error, restricted, and unavailable states.
16. **Production UI quality:** Use accessible, responsive, production-quality UI.
17. **Domain formatting:** Use Indian currency formatting (e.g., INR / `₹`, lakhs/crores grouping) and clearly label reporting dates.
18. **Lean dependencies & UI:** Avoid unnecessary dependencies and decorative UI elements.
19. **Regression safety:** Do not remove completed functionality when adding a new feature.
20. **Verification gate:** Run lint, TypeScript checks, build, and available tests after each phase.

---

## 5. Fluid Responsive Architecture Rules

1. Remove unnecessary `max-w-5xl`, `max-w-6xl`, `max-w-7xl`, fixed desktop wrappers, and restrictive width utilities from primary page containers.
2. Preserve reasonable reading-width limits (`max-w-[...ch]` / `max-w-[440px]`) for individual paragraphs, headings, and login forms.
3. Use `width: 100%` rather than `100vw` where scrollbars would otherwise introduce horizontal overflow.
4. Main dashboard content must fill the available width after accounting for the sidebar (`.portal-shell` + `.portal-main`).
5. Every flexible child containing charts, tables, or cards must support shrinking without overflow (`min-width: 0`).
6. Use responsive multi-column grids tailored to each module across mobile, tablet, laptop, desktop, and ultrawide viewports.
7. Do not force the same column count for all pages.
8. Use Recharts `ResponsiveContainer` inside parents with measurable heights (`.chart-container`).
9. Do not unnecessarily restrict charts to small widths on desktop and ultrawide monitors.
10. Use natural document scrolling.
11. Do not use fixed heights that clip page content.
12. Do not use CSS `zoom` or `transform: scale()` to simulate responsiveness.
13. Do not hide layout issues with global `overflow-x: hidden`.
14. Preserve intentional whitespace so the interface uses available space efficiently without overcrowding.
15. Ensure all text and interactive controls remain readable when browser zoom is increased.
16. Apply fluid CSS spacing and container tokens (`--page-gutter`, `--section-spacing`, `--content-gap`, `--sidebar-width`) consistently across public and portal pages.
