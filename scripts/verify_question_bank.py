"""
Verify the extracted JSON question bank for completeness, structural integrity,
answer key validity, and cross-document duplicate detection.
"""
import hashlib
import json
import re
from pathlib import Path
from collections import Counter

DATA_DIR = Path(__file__).resolve().parent.parent / "data"


def normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", text.lower())).strip()


def main() -> None:
    pdf1 = []
    for part in ["pdf1_part1.json", "pdf1_part2.json", "pdf1_part3.json", "pdf1_part4.json"]:
        pdf1.extend(json.loads((DATA_DIR / part).read_text(encoding="utf-8")))

    pdf2 = []
    for part in ["pdf2_part1.json", "pdf2_part2.json"]:
        pdf2.extend(json.loads((DATA_DIR / part).read_text(encoding="utf-8")))

    pdf3_cases = []
    for part in ["pdf3_cases_1_6.json", "pdf3_cases_7_12.json"]:
        pdf3_cases.extend(json.loads((DATA_DIR / part).read_text(encoding="utf-8")))

    pdf4_cases = []
    for part in ["pdf4_cases_1_8.json", "pdf4_cases_9_17.json", "pdf4_cases_18_25.json"]:
        pdf4_cases.extend(json.loads((DATA_DIR / part).read_text(encoding="utf-8")))

    pdf5_cases = []
    for part in ["pdf5_unisage_mock_1_4.json", "pdf5_unisage_mock_5_7.json"]:
        pdf5_cases.extend(json.loads((DATA_DIR / part).read_text(encoding="utf-8")))

    pdf6_cases = []
    for part in ["pdf6_highdiff_mock_1_4.json", "pdf6_highdiff_mock_5_7.json"]:
        pdf6_cases.extend(json.loads((DATA_DIR / part).read_text(encoding="utf-8")))

    pdf7_cases = []
    for part in ["pdf7_proposed_mock_1_4.json", "pdf7_proposed_mock_5_7.json"]:
        pdf7_cases.extend(json.loads((DATA_DIR / part).read_text(encoding="utf-8")))

    print(f"PDF 1 questions: {len(pdf1)} (expected 250)")
    print(f"PDF 2 questions: {len(pdf2)} (expected 100)")
    print(f"PDF 3 cases: {len(pdf3_cases)} (expected 12)")
    print(f"PDF 4 cases: {len(pdf4_cases)} (expected 25)")
    print(f"PDF 5 cases: {len(pdf5_cases)} (expected 7)")
    print(f"PDF 6 cases: {len(pdf6_cases)} (expected 7)")
    print(f"PDF 7 cases: {len(pdf7_cases)} (expected 7)")

    assert len(pdf1) == 250, f"PDF 1 count mismatch: {len(pdf1)}"
    assert [q["originalNumber"] for q in pdf1] == list(range(1, 251)), "PDF 1 numbering gap"
    assert len(pdf2) == 100, f"PDF 2 count mismatch: {len(pdf2)}"
    assert [q["originalNumber"] for q in pdf2] == list(range(1, 101)), "PDF 2 numbering gap"
    assert len(pdf3_cases) == 12, f"PDF 3 cases mismatch: {len(pdf3_cases)}"
    assert len(pdf4_cases) == 25, f"PDF 4 cases mismatch: {len(pdf4_cases)}"
    assert len(pdf5_cases) == 7, f"PDF 5 cases mismatch: {len(pdf5_cases)}"
    assert len(pdf6_cases) == 7, f"PDF 6 cases mismatch: {len(pdf6_cases)}"
    assert len(pdf7_cases) == 7, f"PDF 7 cases mismatch: {len(pdf7_cases)}"

    all_questions = []
    for q in pdf1 + pdf2:
        all_questions.append({**q, "caseNumber": None})

    for c in pdf3_cases + pdf4_cases:
        assert len(c["questions"]) == 10, f"Case {c['caseNumber']} does not have 10 questions"
        for q in c["questions"]:
            all_questions.append({
                **q,
                "subjectSlug": c["subjectSlug"],
                "sourcePdf": c["sourcePdf"],
                "difficulty": c["difficulty"],
                "caseNumber": c["caseNumber"],
            })

    def collect_72q_paper(cases_list, expected_counts, label):
        total_marks = 0
        q_counts = []
        for c in cases_list:
            q_counts.append(len(c["questions"]))
            for q in c["questions"]:
                total_marks += q.get("maxMarks", 1)
                all_questions.append({
                    **q,
                    "subjectSlug": q.get("subjectSlug") or c["subjectSlug"],
                    "sourcePdf": c["sourcePdf"],
                    "difficulty": c["difficulty"],
                    "caseNumber": c["caseNumber"],
                })
        assert q_counts == expected_counts, f"{label} case question counts mismatch: {q_counts}"
        assert total_marks == 100, f"{label} marks mismatch: {total_marks}"

    collect_72q_paper(pdf5_cases, [12, 12, 8, 8, 12, 12, 8], "PDF 5")
    collect_72q_paper(pdf6_cases, [12, 8, 12, 12, 8, 12, 8], "PDF 6")
    collect_72q_paper(pdf7_cases, [12, 12, 8, 8, 12, 12, 8], "PDF 7")

    print(f"Total questions across all 7 PDFs: {len(all_questions)} (expected 936)")
    assert len(all_questions) == 936, f"Total questions mismatch: {len(all_questions)}"

    errors = []
    by_type = Counter()
    by_subject = Counter()
    seen_hashes = {}
    exact_dups = []

    for idx, q in enumerate(all_questions):
        qtype = q["questionType"]
        by_type[qtype] += 1
        by_subject[q["subjectSlug"]] += 1

        labels = [o["label"] for o in q["options"]]
        if labels not in (["A", "B", "C", "D"], ["True", "False"]):
            errors.append(f"Question {q['sourcePdf']} #{q['originalNumber']} invalid labels: {labels}")

        ans = q["answers"]
        if qtype == "MCSA" and len(ans) != 1:
            errors.append(f"MCSA {q['sourcePdf']} #{q['originalNumber']} has answers={ans}")
        if qtype == "MCMA" and len(ans) < 1:
            errors.append(f"MCMA {q['sourcePdf']} #{q['originalNumber']} has answers={ans}")
        for a in ans:
            if a not in labels:
                errors.append(f"Answer {a} not in labels for {q['sourcePdf']} #{q['originalNumber']}")

        norm_stmt = normalize_text(q["statement"])
        norm_opts = "|".join(normalize_text(o["text"]) for o in q["options"])
        h = hashlib.sha256(f"{norm_stmt}::{norm_opts}".encode("utf-8")).hexdigest()
        if h in seen_hashes:
            exact_dups.append((seen_hashes[h], (q["sourcePdf"], q["originalNumber"], q["statement"])))
        else:
            seen_hashes[h] = (q["sourcePdf"], q["originalNumber"], q["statement"])

    if errors:
        for e in errors:
            print("ERROR:", e)
        raise SystemExit(1)

    print("Question types:", dict(by_type))
    print("By subject:", dict(by_subject))
    print(f"Exact duplicates (statement + options): {len(exact_dups)}")
    for a, b in exact_dups:
        print("  DUP:", a[:2], "<->", b[:2], a[2][:60])

    # Check near-duplicates by normalized statement only
    stmt_map = {}
    near_dups = []
    for q in all_questions:
        ns = normalize_text(q["statement"])
        if ns in stmt_map:
            near_dups.append((stmt_map[ns], (q["sourcePdf"], q["originalNumber"], q["statement"])))
        else:
            stmt_map[ns] = (q["sourcePdf"], q["originalNumber"], q["statement"])
    print(f"Same-statement pairs: {len(near_dups)}")
    for a, b in near_dups:
        print("  SAME STMT:", a[:2], "<->", b[:2], a[2][:70])

    print("ALL VERIFICATION CHECKS PASSED!")


if __name__ == "__main__":
    main()
