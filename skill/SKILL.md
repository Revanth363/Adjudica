---
name: adjudica-opd-claims
description: Adjudicate Indian OPD insurance claims from prescription and bill documents using Gemini Vision and a 5-layer rule engine. Returns APPROVED, REJECTED, PARTIAL, or MANUAL_REVIEW with itemized reasons.
---

# Adjudica — OPD Insurance Claim Adjudicator

Use this skill when a user wants to evaluate or adjudicate an Indian OPD (Out-Patient Department) medical insurance claim from document images/PDFs (prescription, bill, pharmacy bill, diagnostic report) and member/policy details.

## Prerequisites
- Node.js 18+
- `GEMINI_API_KEY` set in the environment (or in `server/.env`)
- Dependencies installed in `server/` (`npm install` inside `server/`)

## How to Run

Run the standalone CLI script from the repository root:

```bash
node skill/run.js --claim <claim.json> --files <prescription_image_or_pdf> <bill_image_or_pdf>
```

### Arguments
- `--claim <path>`: Path to a JSON file with member/claim metadata:
  ```json
  {
    "member_id": "EMP001",
    "member_name": "Rahul Sharma",
    "claim_amount": 1500,
    "member_join_date": "2024-01-01",
    "ytd_claimed": 0,
    "hospital": "Apollo Clinic",
    "cashless_request": false,
    "pre_auth_obtained": false
  }
  ```
- `--files <file1> [file2 ...]`: One or more local document paths (`.png`, `.jpg`, `.jpeg`, `.webp`, `.pdf`).

## Quick Test (with included mock documents)
You can test the skill immediately using the sample claim documents in `mock_documents/`:

```bash
node skill/run.js --claim mock_documents/all_cases.json --files mock_documents/prescriptions/TC001_prescription.png mock_documents/bills/TC001_bill.pdf
```

## Output
Prints a JSON object containing:
- `decision`: `"APPROVED"` | `"REJECTED"` | `"PARTIAL"` | `"MANUAL_REVIEW"`
- `approved_amount`: Final approved amount in INR
- `confidence_score`: Confidence score (0–1)
- `reasons` / `flags`: Detailed breakdown from the 5-layer rule engine (eligibility, document validation, coverage, limits, medical necessity, and fraud checks)
