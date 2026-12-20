/**
 * Idempotent database seed. Safe to run repeatedly (`npm run prisma:seed`).
 *
 * Intentionally does NOT import src/config/env.ts so seeding only needs
 * DATABASE_URL + SEED_* (no JWT secrets etc.).
 *
 * Reads from backend/.env:
 *   SEED_ADMIN_PASSWORD          (required, min 12 chars; 16+ in production)
 *   SEED_PLATFORM_OWNER_EMAIL    (default owner@uscma.local)
 *   SEED_ADMIN_EMAIL             (default admin@uscma.local)
 */
import { config as loadEnv } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { prisma } from "../src/lib/prisma.js";
import { hashPassword } from "../src/utils/password.utils.js";

loadEnv({
  path: resolve(dirname(fileURLToPath(import.meta.url)), "../.env"),
});

const ROLE_NAMES = ["STUDENT", "ADMIN", "PLATFORM_OWNER"] as const;
type SeedRole = (typeof ROLE_NAMES)[number];

const ROLE_DESCRIPTIONS: Record<SeedRole, string> = {
  STUDENT: "Learner preparing for the US CMA exam",
  ADMIN: "Content and student administrator",
  PLATFORM_OWNER: "Full platform ownership and configuration",
};

async function seedRoles() {
  const roles = new Map<SeedRole, string>();
  for (const name of ROLE_NAMES) {
    const role = await prisma.role.upsert({
      where: { name },
      update: { description: ROLE_DESCRIPTIONS[name] },
      create: { name, description: ROLE_DESCRIPTIONS[name] },
    });
    roles.set(name, role.id);
  }
  return roles;
}

async function seedPrivilegedUser(params: {
  email: string;
  fullName: string;
  roleId: string;
  roleName: SeedRole;
  passwordHash: string;
}) {
  const existing = await prisma.user.findUnique({
    where: { email: params.email },
    select: {
      id: true,
      email: true,
      userRoles: { select: { role: { select: { name: true } } } },
    },
  });

  if (existing) {
    // Never elevate a public self-registered account to ADMIN / PLATFORM_OWNER.
    const hasPrivilegedRole = existing.userRoles.some((entry) =>
      ["ADMIN", "PLATFORM_OWNER"].includes(entry.role.name)
    );
    if (!hasPrivilegedRole) {
      throw new Error(
        `[seed] Refusing to grant ${params.roleName} to existing non-privileged account ${params.email}. Choose a different SEED_*_EMAIL.`
      );
    }

    // Keep seed emails in sync with SEED_ADMIN_PASSWORD on every re-seed.
    await prisma.user.update({
      where: { id: existing.id },
      data: {
        fullName: params.fullName,
        passwordHash: params.passwordHash,
        status: "ACTIVE",
      },
    });
    await prisma.refreshToken.updateMany({
      where: { userId: existing.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await prisma.userRole.upsert({
      where: {
        userId_roleId: { userId: existing.id, roleId: params.roleId },
      },
      update: {},
      create: { userId: existing.id, roleId: params.roleId },
    });
    return existing;
  }

  const user = await prisma.user.create({
    data: {
      email: params.email,
      fullName: params.fullName,
      passwordHash: params.passwordHash,
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      userRoles: { create: { roleId: params.roleId } },
    },
    select: { id: true, email: true },
  });
  return user;
}

async function seedCurriculum() {
  const part1 = await prisma.cmaPart.upsert({
    where: { slug: "cma-part-1" },
    update: { title: "Part 1: Financial Planning, Performance, and Analytics" },
    create: {
      slug: "cma-part-1",
      title: "Part 1: Financial Planning, Performance, and Analytics",
      isActive: true,
    },
  });

  await prisma.cmaPart.upsert({
    where: { slug: "cma-part-2" },
    update: { title: "Part 2: Strategic Financial Management" },
    create: {
      slug: "cma-part-2",
      title: "Part 2: Strategic Financial Management",
      isActive: true,
    },
  });

  const subject = await prisma.subject.upsert({
    where: { cmaPartId_slug: { cmaPartId: part1.id, slug: "cost-management" } },
    update: {},
    create: {
      cmaPartId: part1.id,
      slug: "cost-management",
      title: "Cost Management",
      sortOrder: 1,
    },
  });

  const topic = await prisma.topic.upsert({
    where: {
      subjectId_slug: {
        subjectId: subject.id,
        slug: "cost-volume-profit-analysis",
      },
    },
    update: {},
    create: {
      subjectId: subject.id,
      slug: "cost-volume-profit-analysis",
      title: "Cost-Volume-Profit Analysis",
      sortOrder: 1,
    },
  });

  const subtopic = await prisma.subtopic.upsert({
    where: { topicId_slug: { topicId: topic.id, slug: "break-even-analysis" } },
    update: {},
    create: {
      topicId: topic.id,
      slug: "break-even-analysis",
      title: "Break-Even Analysis",
      sortOrder: 1,
    },
  });

  return { part1, subject, topic, subtopic };
}

async function seedContent(params: { authorId: string; topicId: string }) {
  const { authorId, topicId } = params;

  const noteTitle = "Break-Even Analysis Fundamentals";
  const existingNote = await prisma.note.findFirst({
    where: { topicId, title: noteTitle },
  });
  if (!existingNote) {
    await prisma.note.create({
      data: {
        topicId,
        authorId,
        title: noteTitle,
        status: "PUBLISHED",
        version: 1,
        content: {
          format: "blocks",
          blocks: [
            { type: "heading", level: 2, text: "What is break-even?" },
            {
              type: "paragraph",
              text: "The break-even point is the sales volume at which total revenue equals total costs, so operating income is zero.",
            },
            { type: "heading", level: 3, text: "Key relationships" },
            {
              type: "list",
              items: [
                "Contribution margin per unit = selling price per unit - variable cost per unit",
                "Contribution margin ratio = contribution margin per unit / selling price per unit",
                "Break-even units = total fixed costs / contribution margin per unit",
                "Break-even sales = total fixed costs / contribution margin ratio",
              ],
            },
          ],
        },
      },
    });
  }

  const formulaName = "Break-Even Point in Units";
  const existingFormula = await prisma.formula.findFirst({
    where: { topicId, name: formulaName },
  });
  if (!existingFormula) {
    await prisma.formula.create({
      data: {
        topicId,
        name: formulaName,
        expression:
          "Break-even units = Fixed costs / (Selling price per unit - Variable cost per unit)",
        explanation:
          "Divide total fixed costs by the unit contribution margin to find the units that must be sold to cover all costs.",
        status: "PUBLISHED",
      },
    });
  }

  const flashcards = [
    {
      front: "What is the contribution margin?",
      back: "Sales revenue minus variable costs. It is the amount available to cover fixed costs and generate profit.",
    },
    {
      front: "What is the margin of safety?",
      back: "The excess of expected (budgeted) sales over break-even sales, in units or dollars.",
    },
    {
      front: "How do you calculate the contribution margin ratio?",
      back: "Contribution margin per unit divided by selling price per unit (or total contribution margin divided by total sales).",
    },
  ];
  for (const card of flashcards) {
    const exists = await prisma.flashcard.findFirst({
      where: { topicId, front: card.front },
    });
    if (!exists) {
      await prisma.flashcard.create({
        data: { topicId, ...card, status: "PUBLISHED" },
      });
    }
  }
}

interface SeedQuestion {
  text: string;
  explanation: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  options: { text: string; correct: boolean }[];
}

const QUESTIONS: SeedQuestion[] = [
  {
    text: "A company sells a product for $50 per unit. Variable costs are $30 per unit and total fixed costs are $60,000. How many units must be sold to break even?",
    explanation:
      "Contribution margin per unit = $50 - $30 = $20. Break-even units = $60,000 / $20 = 3,000 units.",
    difficulty: "EASY",
    options: [
      { text: "1,200 units", correct: false },
      { text: "2,000 units", correct: false },
      { text: "3,000 units", correct: true },
      { text: "6,000 units", correct: false },
    ],
  },
  {
    text: "A product has a selling price of $50 per unit and a variable cost of $30 per unit. What is its contribution margin ratio?",
    explanation:
      "Contribution margin ratio = ($50 - $30) / $50 = $20 / $50 = 40%.",
    difficulty: "EASY",
    options: [
      { text: "20%", correct: false },
      { text: "40%", correct: true },
      { text: "60%", correct: false },
      { text: "66.7%", correct: false },
    ],
  },
  {
    text: "Budgeted sales are 4,000 units and the break-even point is 3,000 units. What is the margin of safety in units?",
    explanation:
      "Margin of safety = budgeted sales - break-even sales = 4,000 - 3,000 = 1,000 units (25% of budgeted sales).",
    difficulty: "MEDIUM",
    options: [
      { text: "500 units", correct: false },
      { text: "1,000 units", correct: true },
      { text: "3,000 units", correct: false },
      { text: "7,000 units", correct: false },
    ],
  },
];

async function seedQuestions(params: {
  creatorId: string;
  topicId: string;
  subtopicId: string;
}) {
  const questionIds: string[] = [];

  for (const item of QUESTIONS) {
    const existing = await prisma.question.findFirst({
      where: { topicId: params.topicId, questionText: item.text },
      select: { id: true },
    });
    if (existing) {
      questionIds.push(existing.id);
      continue;
    }

    const created = await prisma.question.create({
      data: {
        topicId: params.topicId,
        subtopicId: params.subtopicId,
        questionType: "MCQ",
        questionText: item.text,
        explanation: item.explanation,
        difficulty: item.difficulty,
        status: "PUBLISHED",
        createdById: params.creatorId,
        approvedById: params.creatorId,
        options: {
          create: item.options.map((option, index) => ({
            optionText: option.text,
            isCorrect: option.correct,
            displayOrder: index + 1,
          })),
        },
      },
      select: { id: true },
    });
    questionIds.push(created.id);
  }

  return questionIds;
}

async function seedTest(params: { cmaPartId: string; questionIds: string[] }) {
  const title = "CMA Part 1 - Break-Even Analysis Quick Check";
  const existing = await prisma.test.findFirst({
    where: { cmaPartId: params.cmaPartId, title },
    select: { id: true },
  });
  if (existing) return existing.id;

  const test = await prisma.test.create({
    data: {
      cmaPartId: params.cmaPartId,
      title,
      description:
        "A short sample test covering break-even and contribution margin concepts.",
      durationMinutes: 10,
      // `passingScore` uses the same unit as the attempt `score` (marks).
      totalMarks: params.questionIds.length,
      passingScore: Math.max(1, Math.round(params.questionIds.length * 0.6)),
      status: "PUBLISHED",
      questions: {
        create: params.questionIds.map((questionId, index) => ({
          questionId,
          displayOrder: index + 1,
          marks: 1,
        })),
      },
    },
    select: { id: true },
  });
  return test.id;
}

function requireSeedPassword(): string {
  const password = process.env.SEED_ADMIN_PASSWORD?.trim();
  const minLength = process.env.NODE_ENV === "production" ? 16 : 8;
  if (!password || password.length < minLength) {
    throw new Error(
      `[seed] Set SEED_ADMIN_PASSWORD in backend/.env (min ${minLength} characters).`
    );
  }
  return password;
}

function seedEmail(envKey: string, fallback: string): string {
  const value = process.env[envKey]?.trim() || fallback;
  return value.toLowerCase();
}

async function main() {
  const adminPassword = requireSeedPassword();
  const ownerEmail = seedEmail(
    "SEED_PLATFORM_OWNER_EMAIL",
    "owner@uscma.local"
  );
  const adminEmail = seedEmail("SEED_ADMIN_EMAIL", "admin@uscma.local");

  const roles = await seedRoles();
  console.log(`[seed] roles: ${[...roles.keys()].join(", ")}`);

  const passwordHash = await hashPassword(adminPassword);
  const owner = await seedPrivilegedUser({
    email: ownerEmail,
    fullName: "Platform Owner",
    roleId: roles.get("PLATFORM_OWNER")!,
    roleName: "PLATFORM_OWNER",
    passwordHash,
  });
  const admin = await seedPrivilegedUser({
    email: adminEmail,
    fullName: "Platform Admin",
    roleId: roles.get("ADMIN")!,
    roleName: "ADMIN",
    passwordHash,
  });
  console.log(
    `[seed] users: ${owner.email} (PLATFORM_OWNER), ${admin.email} (ADMIN)`
  );

  const { part1, topic, subtopic } = await seedCurriculum();
  console.log(
    "[seed] curriculum: CMA Part 1 & 2, plus one subject/topic/subtopic in Part 1"
  );

  await seedContent({ authorId: admin.id, topicId: topic.id });
  const questionIds = await seedQuestions({
    creatorId: admin.id,
    topicId: topic.id,
    subtopicId: subtopic.id,
  });
  const testId = await seedTest({ cmaPartId: part1.id, questionIds });
  console.log(
    `[seed] content: note, formula, flashcards, ${questionIds.length} questions, test ${testId}`
  );
}

main()
  .catch((error) => {
    console.error("[seed] failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
