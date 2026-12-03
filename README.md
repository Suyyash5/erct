# ERCT Preparation & Practice Portal

Full-stack preparation and competency assessment platform for the **Employability Readiness and Competency Test (ERCT)** featuring **936 verified questions**, **58 industry case studies**, and **3 ready-made 72-question / 100-mark mock papers** across 7 PDF banks.

## Features

- **Authentication-first Access**: Visits redirect to `/login`; all practice sessions, responses, bookmarks, and notes persist per user account in SQLite via Prisma.
- **Subject-wise Practice (`/subjects`)**: Practice All, MCSA, MCMA, Incorrect, Unattempted, or Random sets across all 10 subjects.
- **Industry Case Studies (`/cases`)**: 58 multi-subject case scenarios with pinned case descriptions and integrated MCSA/MCMA questions.
- **Ready-Made Mock Papers (`/mock-papers`)**: Curated 7-case, 72-question, 100-mark simulations (`UNISAGE ERCT 2026 Practice Mock`, `ERCT High-Difficulty Practice Mock`, and `Proposed ERCT Sem 5 Practice Paper`) with timed/untimed modes and exact MCMA partial-marking rules.
- **Analytics, Bookmarks & Saved Sessions (`/analytics`, `/bookmarks`)**: Resume paused sessions or review completed assessments and personal notes across sign-outs.

## Setup

```bash
npm install
cp .env.example .env
npx prisma generate
npx prisma db push
npx prisma db seed
npm run dev
```

To run tests and production build:

```bash
python scripts/verify_question_bank.py
npm test
npm run lint
npm run build
npm run start
```
