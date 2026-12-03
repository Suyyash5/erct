import crypto from "crypto";
import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function computeContentHash(statement: string, options: Array<{ label: string; text: string }>): string {
  const normStmt = normalizeText(statement);
  const normOpts = options.map((o) => normalizeText(o.text)).join("|");
  return crypto.createHash("sha256").update(`${normStmt}::${normOpts}`).digest("hex");
}

const SUBJECTS = [
  {
    slug: "probability-entropy-monte-carlo",
    name: "Probability, Entropy and Monte Carlo Simulation",
    description: "Bayes theorem, distributions, Shannon entropy, KL divergence, and Monte Carlo estimation.",
    orderIndex: 1,
    colorHex: "#4f46e5",
  },
  {
    slug: "cryptography-network-security",
    name: "Cryptography and Network Security",
    description: "AES-GCM, TLS, X.509, HMAC, digital signatures, RSA, Diffie-Hellman, and incident response.",
    orderIndex: 2,
    colorHex: "#be123c",
  },
  {
    slug: "object-oriented-analysis-design",
    name: "Object-Oriented Analysis and Design",
    description: "UML diagrams, SOLID principles, design patterns, domain-driven design, and distributed sagas.",
    orderIndex: 3,
    colorHex: "#b45309",
  },
  {
    slug: "research-methodology",
    name: "Research Methodology in Computer Science",
    description: "Experimental controls, reproducibility, statistical validity, IP/patents, and research ethics.",
    orderIndex: 4,
    colorHex: "#1d4ed8",
  },
  {
    slug: "formal-languages-automata",
    name: "Formal Languages and Automata Theory",
    description: "DFAs, NFAs, regular expressions, CFGs, PDAs, Turing machines, undecidability, and NP-completeness.",
    orderIndex: 5,
    colorHex: "#047857",
  },
  {
    slug: "deep-learning",
    name: "Deep Learning",
    description: "CNNs, RNNs/LSTMs, Transformers, detection, segmentation, VAEs, GANs, and evaluation metrics.",
    orderIndex: 6,
    colorHex: "#0f766e",
  },
  {
    slug: "quantitative-aptitude",
    name: "Quantitative Aptitude",
    description: "Percentages, profit & loss, interest, permutations, probability, time/speed, and algebra.",
    orderIndex: 7,
    colorHex: "#0369a1",
  },
  {
    slug: "logical-reasoning",
    name: "Logical Reasoning",
    description: "Number/letter series, syllogisms, blood relations, directions, clocks, calendars, and puzzles.",
    orderIndex: 8,
    colorHex: "#6d28d9",
  },
  {
    slug: "verbal-ability",
    name: "Verbal Ability",
    description: "Grammar, sentence correction, synonyms/antonyms, formal usage, and logical comprehension.",
    orderIndex: 9,
    colorHex: "#c2410c",
  },
  {
    slug: "scenario-based-case-studies",
    name: "Scenario-Based Case Studies",
    description: "Applied Deep Learning and Automata scenario questions from the 100-question objective practice set.",
    orderIndex: 10,
    colorHex: "#334155",
  },
];

interface RawQuestion {
  originalNumber: number;
  subjectSlug: string;
  questionType: "MCSA" | "MCMA";
  maxMarks?: number;
  statement: string;
  options: Array<{ label: string; text: string }>;
  answers: string[];
  hint?: string | null;
  explanation?: string | null;
  sourcePdf: string;
  sourcePage: number;
  caseOrder?: number;
}

interface RawCase {
  caseNumber: number;
  subjectSlug: string;
  difficulty: "MODERATE" | "DIFFICULT" | null;
  title: string;
  description: string;
  sourcePdf: string;
  sourcePage: number;
  questions: RawQuestion[];
}

async function main() {
  console.log("Seeding ERCT database...");

  // 1. Seed Users
  const student = await prisma.user.upsert({
    where: { email: "student@erct.edu" },
    update: {},
    create: {
      email: "student@erct.edu",
      name: "Aarav Sharma (Student)",
      passwordHash: hashPassword("student123"),
      role: "STUDENT",
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: "admin@erct.edu" },
    update: {},
    create: {
      email: "admin@erct.edu",
      name: "ERCT Administrator",
      passwordHash: hashPassword("admin123"),
      role: "ADMIN",
    },
  });

  await prisma.user.upsert({
    where: { email: "suyy12@erct.com" },
    update: {},
    create: {
      email: "suyy12@erct.com",
      name: "Suyyash Bansal",
      passwordHash: hashPassword("789654"),
      role: "STUDENT",
    },
  });

  await prisma.user.upsert({
    where: { email: "rachit08@erct.com" },
    update: {},
    create: {
      email: "rachit08@erct.com",
      name: "Rachit Arora",
      passwordHash: hashPassword("rachit321"),
      role: "STUDENT",
    },
  });

  // 2. Seed Subjects
  const subjectMap = new Map<string, string>();
  for (const subj of SUBJECTS) {
    const record = await prisma.subject.upsert({
      where: { slug: subj.slug },
      update: {
        name: subj.name,
        description: subj.description,
        orderIndex: subj.orderIndex,
        colorHex: subj.colorHex,
      },
      create: subj,
    });
    subjectMap.set(subj.slug, record.id);
  }

  const dataDir = path.resolve(process.cwd(), "data");
  const loadJson = <T>(file: string): T =>
    JSON.parse(fs.readFileSync(path.join(dataDir, file), "utf-8")) as T;

  const pdf1Questions = [
    ...loadJson<RawQuestion[]>("pdf1_part1.json"),
    ...loadJson<RawQuestion[]>("pdf1_part2.json"),
    ...loadJson<RawQuestion[]>("pdf1_part3.json"),
    ...loadJson<RawQuestion[]>("pdf1_part4.json"),
  ];

  const pdf2Questions = [
    ...loadJson<RawQuestion[]>("pdf2_part1.json"),
    ...loadJson<RawQuestion[]>("pdf2_part2.json"),
  ];

  const pdf3Cases = [
    ...loadJson<RawCase[]>("pdf3_cases_1_6.json"),
    ...loadJson<RawCase[]>("pdf3_cases_7_12.json"),
  ];

  const pdf4Cases = [
    ...loadJson<RawCase[]>("pdf4_cases_1_8.json"),
    ...loadJson<RawCase[]>("pdf4_cases_9_17.json"),
    ...loadJson<RawCase[]>("pdf4_cases_18_25.json"),
  ];

  const pdf5Cases = [
    ...loadJson<RawCase[]>("pdf5_unisage_mock_1_4.json"),
    ...loadJson<RawCase[]>("pdf5_unisage_mock_5_7.json"),
  ];

  const pdf6Cases = [
    ...loadJson<RawCase[]>("pdf6_highdiff_mock_1_4.json"),
    ...loadJson<RawCase[]>("pdf6_highdiff_mock_5_7.json"),
  ];

  const pdf7Cases = [
    ...loadJson<RawCase[]>("pdf7_proposed_mock_1_4.json"),
    ...loadJson<RawCase[]>("pdf7_proposed_mock_5_7.json"),
  ];

  let insertedCount = 0;
  let duplicatesMerged = 0;

  async function upsertQuestion(q: RawQuestion, caseId: string | null = null, difficulty: string | null = null) {
    const subjectId = subjectMap.get(q.subjectSlug);
    if (!subjectId) throw new Error(`Unknown subject slug: ${q.subjectSlug}`);
    const contentHash = computeContentHash(q.statement, q.options);
    const refEntry = {
      pdf: q.sourcePdf,
      page: q.sourcePage,
      originalNumber: q.originalNumber,
    };

    const existing = await prisma.question.findUnique({ where: { contentHash } });
    if (existing) {
      const refs = JSON.parse(existing.sourceRefsJson || "[]") as Array<{
        pdf: string;
        page: number;
        originalNumber: number;
      }>;
      const alreadyListed = refs.some(
        (r) => r.pdf === refEntry.pdf && r.originalNumber === refEntry.originalNumber
      );
      if (!alreadyListed) {
        refs.push(refEntry);
        await prisma.question.update({
          where: { id: existing.id },
          data: { sourceRefsJson: JSON.stringify(refs) },
        });
      }
      duplicatesMerged++;
      return existing;
    }

    const created = await prisma.question.create({
      data: {
        subjectId,
        caseId,
        caseOrder: q.caseOrder ?? null,
        originalNumber: q.originalNumber,
        questionType: q.questionType,
        statement: q.statement,
        explanation: q.explanation ?? null,
        hint: q.hint ?? null,
        sourcePdf: q.sourcePdf,
        sourcePage: q.sourcePage,
        sourceRefsJson: JSON.stringify([refEntry]),
        difficulty,
        maxMarks: q.maxMarks ?? 1,
        isActive: true,
        needsReview: false,
        contentHash,
        options: {
          create: q.options.map((opt, idx) => ({
            label: opt.label,
            text: opt.text,
            orderIndex: idx,
          })),
        },
        answerKeys: {
          create: q.answers.map((label) => ({
            optionLabel: label,
          })),
        },
      },
    });
    insertedCount++;
    return created;
  }

  // 3. Insert standalone questions from PDF 1 & PDF 2
  for (const q of pdf1Questions) {
    await upsertQuestion(q, null, null);
  }
  for (const q of pdf2Questions) {
    await upsertQuestion(q, null, "MODERATE_TO_HARD");
  }

  // 4. Insert Case Studies from PDFs 3–7 (58 cases, 586 case questions)
  const seededCases: Array<{ id: string; caseNumber: number; difficulty: string | null }> = [];
  for (const c of [...pdf3Cases, ...pdf4Cases, ...pdf5Cases, ...pdf6Cases, ...pdf7Cases]) {
    const subjectId = subjectMap.get(c.subjectSlug);
    if (!subjectId) throw new Error(`Unknown subject slug: ${c.subjectSlug}`);
    const caseRecord = await prisma.caseStudy.upsert({
      where: { caseNumber: c.caseNumber },
      update: {
        title: c.title,
        description: c.description,
        difficulty: c.difficulty,
        subjectId,
        sourcePdf: c.sourcePdf,
        sourcePage: c.sourcePage,
      },
      create: {
        caseNumber: c.caseNumber,
        title: c.title,
        description: c.description,
        difficulty: c.difficulty,
        subjectId,
        sourcePdf: c.sourcePdf,
        sourcePage: c.sourcePage,
      },
    });
    seededCases.push({ id: caseRecord.id, caseNumber: c.caseNumber, difficulty: c.difficulty });

    for (const q of c.questions) {
      await upsertQuestion(
        {
          ...q,
          subjectSlug: q.subjectSlug || c.subjectSlug,
          sourcePdf: c.sourcePdf,
        },
        caseRecord.id,
        c.difficulty
      );
    }
  }

  // 5. Record import batches for all 5 official PDFs
  const batchEntries = [
    {
      filename: "Semester_5_Industry_Employability_250_Question_Sheet.pdf",
      totalExtracted: 250,
      flaggedCount: 0,
      duplicatesSkipped: 0,
      status: "VERIFIED",
      importedById: admin.id,
      summaryJson: JSON.stringify({ pages: 48, mcq: 200, msq: 50 }),
    },
    {
      filename: "DL_Automata_100_MCQ_MSQ_Case_Practice.pdf",
      totalExtracted: 100,
      flaggedCount: 0,
      duplicatesSkipped: 0,
      status: "VERIFIED",
      importedById: admin.id,
      summaryJson: JSON.stringify({ pages: 16, dl: 50, automata: 30, scenario: 20 }),
    },
    {
      filename: "Last_Practice_Sheet_Semester_V.pdf",
      totalExtracted: 120,
      flaggedCount: 0,
      duplicatesSkipped: 0,
      status: "VERIFIED",
      importedById: admin.id,
      summaryJson: JSON.stringify({ pages: 36, cases: 12, questionsPerCase: 10 }),
    },
    {
      filename: "ERCT_Year3_25_Fresh_Industry_Challenges.pdf",
      totalExtracted: 250,
      flaggedCount: 0,
      duplicatesSkipped: 0,
      status: "VERIFIED",
      importedById: admin.id,
      summaryJson: JSON.stringify({ pages: 59, cases: 25, mcq: 125, msq: 125 }),
    },
    {
      filename: "UNISAGE_ERCT_2026_Practice_Mock.pdf",
      totalExtracted: 72,
      flaggedCount: 0,
      duplicatesSkipped: 0,
      status: "VERIFIED",
      importedById: admin.id,
      summaryJson: JSON.stringify({ pages: 39, cases: 7, sections: 18, mcsa_1m: 44, mcma_2m: 28, totalMarks: 100 }),
    },
    {
      filename: "ERCT_Practice_Mock_Sem5_AIML_HighDifficulty.pdf",
      totalExtracted: 72,
      flaggedCount: 0,
      duplicatesSkipped: 0,
      status: "VERIFIED",
      importedById: admin.id,
      summaryJson: JSON.stringify({ pages: 35, cases: 7, sections: 18, mcsa_1m: 44, mcma_2m: 28, totalMarks: 100 }),
    },
    {
      filename: "Proposed_ERCT_Sem5_AIML_Practice_Paper.pdf",
      totalExtracted: 72,
      flaggedCount: 0,
      duplicatesSkipped: 0,
      status: "VERIFIED",
      importedById: admin.id,
      summaryJson: JSON.stringify({ pages: 24, cases: 7, sections: 18, mcsa_1m: 43, mcma_2m: 29, totalMarks: 100 }),
    },
  ];
  for (const entry of batchEntries) {
    const exists = await prisma.pdfImportBatch.findFirst({ where: { filename: entry.filename } });
    if (!exists) {
      await prisma.pdfImportBatch.create({ data: entry });
    }
  }

  // 6. Remove deprecated Official ERCT Full-Length Simulation Paper (Set A) template if present
  const deprecatedPapers = await prisma.examPaper.findMany({
    where: { title: "Official ERCT Full-Length Simulation Paper (Set A)" },
    select: { id: true },
  });
  if (deprecatedPapers.length > 0) {
    const deprecatedIds = deprecatedPapers.map((p) => p.id);
    await prisma.practiceSession.updateMany({
      where: { paperId: { in: deprecatedIds } },
      data: { paperId: null },
    });
    await prisma.examPaper.deleteMany({
      where: { id: { in: deprecatedIds } },
    });
  }

  // 7. Seed UNISAGE ERCT 2026 Practice Mock Paper (7 Cases, 72 Questions, 100 Marks)
  const existingUnisage = await prisma.examPaper.findFirst({
    where: { title: "UNISAGE ERCT 2026 Practice Mock (7 Cases, 72Q, 100 Marks)" },
  });

  if (!existingUnisage) {
    const unisageCaseNumbers = [38, 39, 40, 41, 42, 43, 44];
    const unisageCases = unisageCaseNumbers
      .map((num) => seededCases.find((c) => c.caseNumber === num))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));

    const unisageQuestions = await prisma.question.findMany({
      where: { caseId: { in: unisageCases.map((c) => c.id) }, isActive: true },
      orderBy: [{ caseOrder: "asc" }],
    });

    const orderedUnisage = unisageCases.flatMap((c) =>
      unisageQuestions
        .filter((q) => q.caseId === c.id)
        .sort((a, b) => (a.caseOrder ?? 0) - (b.caseOrder ?? 0))
    );

    await prisma.examPaper.create({
      data: {
        title: "UNISAGE ERCT 2026 Practice Mock (7 Cases, 72Q, 100 Marks)",
        description:
          "Complete UNISAGE ERCT 2026 Practice Mock across 7 cases and 18 sections (44 × 1-mark MCSA + 28 × 2-mark MCMA = 100 marks).",
        totalCases: 7,
        questionsPerCase: 10,
        totalQuestions: orderedUnisage.length,
        totalMarks: 100,
        isOfficialTemplate: true,
        createdById: admin.id,
        configJson: JSON.stringify({ caseNumbers: unisageCaseNumbers, sourcePdf: "UNISAGE_ERCT_2026_Practice_Mock.pdf" }),
        cases: {
          create: unisageCases.map((c, idx) => ({
            caseId: c.id,
            orderIndex: idx,
          })),
        },
        questions: {
          create: orderedUnisage.map((q, idx) => ({
            questionId: q.id,
            orderIndex: idx,
            marks: q.maxMarks ?? 1,
          })),
        },
      },
    });
  }

  // 8. Seed High-Difficulty & Proposed Sem 5 Ready-Made Mock Papers
  const additionalMockSpecs = [
    {
      title: "ERCT High-Difficulty Practice Mock (Sem 5 AI & ML, 72Q, 100 Marks)",
      description:
        "Original High-Difficulty Multi-Subject Case Scenarios across 7 cases and 18 sections (44 × 1-mark + 28 × 2-mark = 100 marks).",
      caseNumbers: [45, 46, 47, 48, 49, 50, 51],
      sourcePdf: "ERCT_Practice_Mock_Sem5_AIML_HighDifficulty.pdf",
    },
    {
      title: "Proposed ERCT Sem 5 Practice Paper (AI & ML, 72Q, 100 Marks)",
      description:
        "Proposed ERCT Semester 5 Practice Paper across 7 cases and 18 sections (72 questions, 100 marks with worked answer key).",
      caseNumbers: [52, 53, 54, 55, 56, 57, 58],
      sourcePdf: "Proposed_ERCT_Sem5_AIML_Practice_Paper.pdf",
    },
  ];

  for (const spec of additionalMockSpecs) {
    const exists = await prisma.examPaper.findFirst({ where: { title: spec.title } });
    if (exists) continue;

    const specCases = spec.caseNumbers
      .map((num) => seededCases.find((c) => c.caseNumber === num))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));

    const specQuestions = await prisma.question.findMany({
      where: { caseId: { in: specCases.map((c) => c.id) }, isActive: true },
      orderBy: [{ caseOrder: "asc" }],
    });

    const orderedSpecQuestions = specCases.flatMap((c) =>
      specQuestions
        .filter((q) => q.caseId === c.id)
        .sort((a, b) => (a.caseOrder ?? 0) - (b.caseOrder ?? 0))
    );

    await prisma.examPaper.create({
      data: {
        title: spec.title,
        description: spec.description,
        totalCases: 7,
        questionsPerCase: 10,
        totalQuestions: orderedSpecQuestions.length,
        totalMarks: 100,
        isOfficialTemplate: true,
        createdById: admin.id,
        configJson: JSON.stringify({ caseNumbers: spec.caseNumbers, sourcePdf: spec.sourcePdf }),
        cases: {
          create: specCases.map((c, idx) => ({
            caseId: c.id,
            orderIndex: idx,
          })),
        },
        questions: {
          create: orderedSpecQuestions.map((q, idx) => ({
            questionId: q.id,
            orderIndex: idx,
            marks: q.maxMarks ?? 1,
          })),
        },
      },
    });
  }

  const totalQ = await prisma.question.count();
  const totalCases = await prisma.caseStudy.count();
  console.log(`Seed complete! Inserted=${insertedCount}, DuplicatesMerged=${duplicatesMerged}`);
  console.log(`Database totals -> Subjects: ${SUBJECTS.length}, Cases: ${totalCases}, Questions: ${totalQ}`);
  console.log(`Demo accounts -> Student: ${student.email} / student123 | Admin: ${admin.email} / admin123`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
