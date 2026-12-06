#!/usr/bin/env node

const fs = require("fs");
const path = require("path");

// Load server/.env if present and GEMINI_API_KEY is not already set
const serverEnvPath = path.resolve(__dirname, "../server/.env");
if (!process.env.GEMINI_API_KEY && fs.existsSync(serverEnvPath)) {
  require(path.resolve(__dirname, "../server/node_modules/dotenv")).config({ path: serverEnvPath });
}

const { GoogleGenerativeAI } = require(path.resolve(__dirname, "../server/node_modules/@google/generative-ai"));
const { adjudicateClaim } = require(path.resolve(__dirname, "../server/adjudication"));

const MIME_TYPES = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
};

const EXTRACTION_PROMPT = `
You are a medical document parser for an Indian OPD insurance claims system.

You will be given one or more medical documents (prescription, bill, pharmacy bill, or diagnostic report).
Your job is to extract structured data from all documents combined and return a single JSON object.

RULES:
- Return ONLY valid JSON. No markdown, no explanation, no backticks.
- If a field is not found in the document, use null.
- Dates must be in YYYY-MM-DD format. Convert from DD/MM/YYYY if needed.
- Amounts must be numbers (not strings). Strip ₹ and commas.
- Doctor registration must be extracted exactly as written.
- If multiple documents are provided, merge information (prescription + bill together).
- For bill_items, list every line item separately.
- document_types should list all document types you detected.

Return this exact structure:
{
  "patient_name": "string or null",
  "patient_age": 0,
  "treatment_date": "YYYY-MM-DD or null",
  "doctor_name": "string or null",
  "doctor_registration_number": "string or null",
  "doctor_registration_visible": true,
  "clinic_name": "string or null",
  "hospital_name": "string or null",
  "diagnosis": "string or null",
  "service_type": "consultation | pharmacy | diagnostics | procedure or null",
  "medicines": ["list of medicine names with dosage"],
  "tests": ["list of diagnostic tests"],
  "procedures": ["list of procedures done"],
  "bill_items": [
    { "name": "string", "amount": 0 }
  ],
  "raw_claim_amount": 0,
  "total_amount": 0,
  "is_prescription_present": true,
  "is_bill_present": true,
  "document_types": ["prescription", "bill", "pharmacy_bill", "diagnostic_report"],
  "language": "english or regional language detected",
  "quality_issues": ["list of issues like: blurry, handwritten, partial, stamp_overlapping"],
  "extraction_confidence": 0.0
}
`;

function parseArgs(argv) {
  const args = { claim: null, files: [] };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--claim" && argv[i + 1]) {
      args.claim = argv[++i];
    } else if (argv[i] === "--files") {
      while (i + 1 < argv.length && !argv[i + 1].startsWith("--")) {
        args.files.push(argv[++i]);
      }
    }
  }
  return args;
}

async function main() {
  const { claim, files } = parseArgs(process.argv);

  if (!claim || files.length === 0) {
    console.error("Usage: node skill/run.js --claim <claim.json> --files <file1> [file2 ...]");
    process.exit(1);
  }

  if (!process.env.GEMINI_API_KEY) {
    console.error("Error: GEMINI_API_KEY is not set.");
    process.exit(1);
  }

  const claimData = JSON.parse(fs.readFileSync(path.resolve(claim), "utf8"));

  const imageParts = files.map((filePath) => {
    const absPath = path.resolve(filePath);
    const ext = path.extname(absPath).toLowerCase();
    const mimeType = MIME_TYPES[ext];
    if (!mimeType) {
      throw new Error(`Unsupported file type: ${ext}`);
    }
    return {
      inlineData: {
        data: fs.readFileSync(absPath).toString("base64"),
        mimeType,
      },
    };
  });

  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

  const result = await model.generateContent([EXTRACTION_PROMPT, ...imageParts]);
  const rawText = result.response.text().trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  const extracted = JSON.parse(rawText);

  const decision = await adjudicateClaim(claimData, extracted);
  console.log(JSON.stringify(decision, null, 2));
}

main().catch((err) => {
  console.error("Adjudica skill error:", err.message);
  process.exit(1);
});
