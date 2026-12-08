-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "PromptStatus" AS ENUM ('DRAFT', 'APPROVED', 'SCHEDULED', 'USED', 'RETIRED');

-- CreateEnum
CREATE TYPE "Validity" AS ENUM ('VALID', 'INVALID', 'UNCERTAIN');

-- CreateEnum
CREATE TYPE "ValiditySource" AS ENUM ('CLOSED_LIST', 'ENTITY', 'OPEN');

-- CreateEnum
CREATE TYPE "AnswerSource" AS ENUM ('SEED', 'WIKIDATA', 'LLM', 'ADMIN');

-- CreateEnum
CREATE TYPE "RunMode" AS ENUM ('DAILY', 'ARCHIVE', 'UNLIMITED', 'PACK', 'PARTY');

-- CreateTable
CREATE TABLE "Prompt" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "textAr" TEXT NOT NULL,
    "textFr" TEXT,
    "textEn" TEXT,
    "category" TEXT NOT NULL,
    "tags" TEXT[],
    "countryTags" TEXT[],
    "difficulty" INTEGER NOT NULL DEFAULT 2,
    "letterRule" TEXT,
    "validitySource" "ValiditySource",
    "entityQuery" JSONB,
    "status" "PromptStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Prompt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailySet" (
    "id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "dayNumber" INTEGER NOT NULL,

    CONSTRAINT "DailySet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailySetPrompt" (
    "dailySetId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "promptId" TEXT NOT NULL,

    CONSTRAINT "DailySetPrompt_pkey" PRIMARY KEY ("dailySetId","position")
);

-- CreateTable
CREATE TABLE "CanonicalAnswer" (
    "id" TEXT NOT NULL,
    "promptId" TEXT NOT NULL,
    "display" TEXT NOT NULL,
    "matchKey" TEXT NOT NULL,
    "validity" "Validity" NOT NULL DEFAULT 'VALID',
    "source" "AnswerSource" NOT NULL,
    "checkedAt" TIMESTAMP(3),
    "priorShare" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CanonicalAnswer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnswerAlias" (
    "id" TEXT NOT NULL,
    "promptId" TEXT,
    "aliasKey" TEXT NOT NULL,
    "canonicalId" TEXT NOT NULL,

    CONSTRAINT "AnswerAlias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RejectedAnswer" (
    "promptId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "verdict" "Validity" NOT NULL,
    "source" "AnswerSource" NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "firstSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "checkedAt" TIMESTAMP(3),

    CONSTRAINT "RejectedAnswer_pkey" PRIMARY KEY ("promptId","key")
);

-- CreateTable
CREATE TABLE "AnswerCount" (
    "dailySetId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "canonicalId" TEXT NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "AnswerCount_pkey" PRIMARY KEY ("dailySetId","position","canonicalId")
);

-- CreateTable
CREATE TABLE "Player" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "country" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Player_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Run" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "mode" "RunMode" NOT NULL,
    "dailySetId" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "score" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Run_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RunAnswer" (
    "runId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "rawInput" TEXT NOT NULL,
    "canonicalId" TEXT,
    "tier" TEXT,
    "points" INTEGER NOT NULL DEFAULT 0,
    "shownAt" TIMESTAMP(3) NOT NULL,
    "submittedAt" TIMESTAMP(3),

    CONSTRAINT "RunAnswer_pkey" PRIMARY KEY ("runId","position")
);

-- CreateTable
CREATE TABLE "Suggestion" (
    "id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "playerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'new',

    CONSTRAINT "Suggestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Feedback" (
    "id" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "dailySetId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Prompt_slug_key" ON "Prompt"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "DailySet_date_key" ON "DailySet"("date");

-- CreateIndex
CREATE UNIQUE INDEX "DailySet_dayNumber_key" ON "DailySet"("dayNumber");

-- CreateIndex
CREATE UNIQUE INDEX "CanonicalAnswer_promptId_matchKey_key" ON "CanonicalAnswer"("promptId", "matchKey");

-- CreateIndex
CREATE UNIQUE INDEX "AnswerAlias_promptId_aliasKey_key" ON "AnswerAlias"("promptId", "aliasKey");

-- CreateIndex
CREATE UNIQUE INDEX "Run_playerId_dailySetId_mode_key" ON "Run"("playerId", "dailySetId", "mode");

-- AddForeignKey
ALTER TABLE "DailySetPrompt" ADD CONSTRAINT "DailySetPrompt_dailySetId_fkey" FOREIGN KEY ("dailySetId") REFERENCES "DailySet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailySetPrompt" ADD CONSTRAINT "DailySetPrompt_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "Prompt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CanonicalAnswer" ADD CONSTRAINT "CanonicalAnswer_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "Prompt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnswerAlias" ADD CONSTRAINT "AnswerAlias_canonicalId_fkey" FOREIGN KEY ("canonicalId") REFERENCES "CanonicalAnswer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Run" ADD CONSTRAINT "Run_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RunAnswer" ADD CONSTRAINT "RunAnswer_runId_fkey" FOREIGN KEY ("runId") REFERENCES "Run"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
