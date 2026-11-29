BEGIN;
CREATE TYPE "QuizDecisionAction" AS ENUM ('APPROVE', 'REVOKE');
CREATE TABLE "QuizDecision" (
 "id" SERIAL PRIMARY KEY,
 "enrollmentId" TEXT NOT NULL,
 "quizId" TEXT NOT NULL,
 "version" INTEGER NOT NULL,
 "action" "QuizDecisionAction" NOT NULL,
 "reason" TEXT NOT NULL,
 "actorId" TEXT NOT NULL,
 "actorName" TEXT NOT NULL,
 "scoreAtDecision" INTEGER NOT NULL,
 "attemptsAtDecision" INTEGER NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "QuizDecision_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "QuizDecision_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "Quiz"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "QuizDecision_enrollmentId_quizId_version_id_idx" ON "QuizDecision"("enrollmentId","quizId","version","id");
COMMIT;
