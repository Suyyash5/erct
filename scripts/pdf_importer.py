"""
PDF Question Extraction and Verification Engine for ERCT Preparation Portal.
Uses PyMuPDF (pymupdf) with pdfplumber fallback (and optional OCR via pytesseract
if installed and a page yields no extractable text).

Extracts:
- Subject sections
- Case descriptions (Case 01..N) with difficulty & titles
- Question numbers, types (MCQ -> MCSA, MSQ -> MCMA), statements, options A-D
- Answer keys (tabular, inline, or worked solutions at end of document)
- Explanations / short hints
- Source PDF filename and page numbers
- Flags uncertain extractions (`needsReview = True`) rather than silently guessing.

Usage:
  python scripts/pdf_importer.py <path_to_pdf> [--out output.json]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Any

import pymupdf
import pdfplumber

SUBJECT_ALIASES = {
    "deep learning": "deep-learning",
    "probability, entropy and simulation": "probability-entropy-monte-carlo",
    "probability, entropy and monte carlo": "probability-entropy-monte-carlo",
    "probability, entropy and monte carlo simulation": "probability-entropy-monte-carlo",
    "cryptography and network security": "cryptography-network-security",
    "formal languages and automata": "formal-languages-automata",
    "formal languages and automata theory": "formal-languages-automata",
    "object-oriented analysis and design": "object-oriented-analysis-design",
    "research methodology": "research-methodology",
    "research methodology in computer science": "research-methodology",
    "quantitative aptitude": "quantitative-aptitude",
    "logical reasoning": "logical-reasoning",
    "verbal ability": "verbal-ability",
    "scenario-based case studies": "scenario-based-case-studies",
}


def resolve_subject_slug(raw_subject: str | None) -> str:
    if not raw_subject:
        return "other"
    cleaned = re.sub(r"\|\s*\d+\s*$", "", raw_subject).strip().lower()
    for alias, slug in SUBJECT_ALIASES.items():
        if alias in cleaned:
            return slug
    return re.sub(r"[^a-z0-9]+", "-", cleaned).strip("-") or "other"


def extract_pages_text(pdf_path: Path) -> list[dict[str, Any]]:
    pages: list[dict[str, Any]] = []
    doc = pymupdf.open(str(pdf_path))
    for i, page in enumerate(doc):
        text = page.get_text("text") or ""
        method = "pymupdf"
        if len(text.strip()) < 20:
            try:
                with pdfplumber.open(str(pdf_path)) as plumber_pdf:
                    ptext = plumber_pdf.pages[i].extract_text() or ""
                    if len(ptext.strip()) > len(text.strip()):
                        text = ptext
                        method = "pdfplumber"
            except Exception:
                pass
        if len(text.strip()) < 20:
            # Optional OCR fallback when image-only PDFs are uploaded
            try:
                import pytesseract  # type: ignore
                from PIL import Image  # type: ignore
                import io

                pix = page.get_pixmap(dpi=200)
                img = Image.open(io.BytesIO(pix.tobytes("png")))
                ocr_text = pytesseract.image_to_string(img)
                if ocr_text.strip():
                    text = ocr_text
                    method = "ocr"
            except Exception:
                method = "empty"
        pages.append({"page": i + 1, "text": text, "method": method})
    doc.close()
    return pages


def parse_answer_keys(pages: list[dict[str, Any]]) -> dict[int, dict[str, Any]]:
    """
    Parses answer keys from:
    1) Worked solutions format: `1. MCQ answer: A\nA: ...\nSolution: ...`
    2) Tabular hints format: `1 A Diverging train...`
    3) Options-only grid format: `1. B 2. ABC 3. B ...`
    """
    answers: dict[int, dict[str, Any]] = {}
    in_answer_section = False

    for p in pages:
        text = p["text"]
        if re.search(r"(ANSWER KEY|Answer Key|WORKED SOLUTIONS)", text):
            in_answer_section = True
        if not in_answer_section:
            continue

        # Pattern 1: Worked Solutions
        worked_blocks = re.finditer(
            r"(?:^|\n)(\d+)\.\s*(MCQ|MSQ)\s+answer:\s*([A-D]+)\s*\n.*?(?:\nSolution:\s*(.+?))(?=\n\d+\.\s*(?:MCQ|MSQ)\s+answer:|\nCASE\s+\d+|\Z)",
            text,
            flags=re.DOTALL,
        )
        matched_worked = False
        for m in worked_blocks:
            matched_worked = True
            qnum = int(m.group(1))
            ans_str = m.group(3).strip()
            sol = re.sub(r"\s+", " ", (m.group(4) or "")).strip()
            answers[qnum] = {
                "answers": list(ans_str),
                "explanation": sol or None,
                "hint": None,
            }
        if matched_worked:
            continue

        # Pattern 3: Options-only grid (`1. B  2. ABC`)
        grid_matches = list(re.finditer(r"(\d+)\.\s+([A-D]{1,4})(?=\s|$)", text))
        if len(grid_matches) >= 5 and "Solution:" not in text:
            for m in grid_matches:
                qnum = int(m.group(1))
                answers[qnum] = {
                    "answers": list(m.group(2).strip()),
                    "explanation": None,
                    "hint": None,
                }
            continue

        # Pattern 2: Number + Letters + Short Hint line-by-line
        lines = text.splitlines()
        i = 0
        while i < len(lines):
            line = lines[i].strip()
            m = re.match(r"^(\d+)\s+([A-D]{1,4})\s+(.+)$", line)
            if m:
                qnum = int(m.group(1))
                answers[qnum] = {
                    "answers": list(m.group(2).strip()),
                    "explanation": None,
                    "hint": m.group(3).strip(),
                }
            else:
                m2 = re.match(r"^(\d+)\s+([A-D]{1,4})$", line)
                if m2 and i + 2 < len(lines) and re.match(r"^[A-D]$", lines[i + 1].strip()):
                    qnum = int(m2.group(1))
                    ans_letters = list(m2.group(2).strip() + lines[i + 1].strip())
                    answers[qnum] = {
                        "answers": ans_letters,
                        "explanation": None,
                        "hint": lines[i + 2].strip(),
                    }
                    i += 2
            i += 1

    return answers


def parse_pdf(pdf_path: Path) -> dict[str, Any]:
    pages = extract_pages_text(pdf_path)
    answer_map = parse_answer_keys(pages)
    filename = pdf_path.name

    current_subject = "other"
    current_case: dict[str, Any] | None = None
    cases: list[dict[str, Any]] = []
    questions: list[dict[str, Any]] = []

    q_pattern = re.compile(
        r"(?:^|\n)(\d+)\.\s*\[(MCQ|MSQ)\]\s*(.+?)\nA\.\s*(.+?)\nB\.\s*(.+?)\nC\.\s*(.+?)\nD\.\s*(.+?)(?=\n\d+\.\s*\[(?:MCQ|MSQ)\]|\nCASE\s+\d+|\nANSWER KEY|\nAnswer Key|\nWORKED SOLUTIONS|\Z)",
        flags=re.DOTALL,
    )

    for p in pages:
        text = p["text"]
        page_num = p["page"]
        if re.search(r"^(?:ANSWER KEY|Answer Key|WORKED SOLUTIONS)", text, flags=re.MULTILINE):
            break

        # Detect subject headers
        for line in text.splitlines():
            clean_line = line.strip()
            for alias in SUBJECT_ALIASES:
                if clean_line.lower().startswith(alias):
                    current_subject = resolve_subject_slug(clean_line)
                    break

        # Detect Case header
        case_match = re.search(
            r"CASE\s+(\d+)\s*\|\s*([^|\n]+?)\s*\|\s*(MODERATE|DIFFICULT)\s*\n+([^\n]+)\n+(.+?)(?=\n1\.\s*\[|\n\d+\.\s*\[)",
            text,
            flags=re.DOTALL,
        )
        if case_match:
            cnum = int(case_match.group(1))
            csubj = resolve_subject_slug(case_match.group(2).strip())
            cdiff = case_match.group(3).strip()
            ctitle = case_match.group(4).strip()
            cdesc = re.sub(r"\s+", " ", case_match.group(5)).strip()
            current_subject = csubj
            current_case = {
                "caseNumber": cnum,
                "subjectSlug": csubj,
                "difficulty": cdiff,
                "title": ctitle,
                "description": cdesc,
                "sourcePdf": filename,
                "sourcePage": page_num,
            }
            cases.append(current_case)

        for m in q_pattern.finditer(text):
            qnum = int(m.group(1))
            raw_type = m.group(2)
            qtype = "MCMA" if raw_type == "MSQ" else "MCSA"
            stmt = re.sub(r"\s+", " ", m.group(3)).strip()
            opts = [
                {"label": "A", "text": re.sub(r"\s+", " ", m.group(4)).strip()},
                {"label": "B", "text": re.sub(r"\s+", " ", m.group(5)).strip()},
                {"label": "C", "text": re.sub(r"\s+", " ", m.group(6)).strip()},
                {"label": "D", "text": re.sub(r"\s+", " ", m.group(7)).strip()},
            ]
            ans_entry = answer_map.get(qnum)
            needs_review = False
            review_notes = []
            if not ans_entry or not ans_entry.get("answers"):
                needs_review = True
                review_notes.append("Missing answer key match")
                answers = []
            else:
                answers = ans_entry["answers"]
                if qtype == "MCSA" and len(answers) != 1:
                    needs_review = True
                    review_notes.append(f"MCSA question has {len(answers)} answers")

            norm = re.sub(r"\s+", " ", stmt.lower()).strip()
            content_hash = hashlib.sha256(f"{norm}::{len(opts)}".encode("utf-8")).hexdigest()

            questions.append({
                "originalNumber": qnum,
                "subjectSlug": current_subject,
                "caseNumber": current_case["caseNumber"] if current_case else None,
                "questionType": qtype,
                "statement": stmt,
                "options": opts,
                "answers": answers,
                "hint": ans_entry.get("hint") if ans_entry else None,
                "explanation": ans_entry.get("explanation") if ans_entry else None,
                "difficulty": current_case["difficulty"] if current_case else None,
                "sourcePdf": filename,
                "sourcePage": page_num,
                "needsReview": needs_review,
                "reviewNotes": "; ".join(review_notes) if review_notes else None,
                "contentHash": content_hash,
            })

    flagged = sum(1 for q in questions if q["needsReview"])
    return {
        "filename": filename,
        "pageCount": len(pages),
        "cases": cases,
        "questions": questions,
        "totalExtracted": len(questions),
        "flaggedCount": flagged,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract ERCT questions from PDF")
    parser.add_argument("pdf_path", type=Path)
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args()

    if not args.pdf_path.exists():
        print(json.dumps({"error": f"File not found: {args.pdf_path}"}))
        sys.exit(1)

    result = parse_pdf(args.pdf_path)
    payload = json.dumps(result, indent=2, ensure_ascii=False)
    if args.out:
        args.out.write_text(payload, encoding="utf-8")
    else:
        print(payload)


if __name__ == "__main__":
    main()
