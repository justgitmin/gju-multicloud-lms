BEGIN;
CREATE TABLE "CesPracticeAnswer" (
 "id" SERIAL PRIMARY KEY,
 "enrollmentId" TEXT NOT NULL REFERENCES "Enrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "version" INTEGER NOT NULL,
 "attemptId" TEXT NOT NULL,
 "questionId" TEXT NOT NULL,
 "selected" JSONB NOT NULL,
 "correct" BOOLEAN NOT NULL,
 "answeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "CesPracticeAnswer_enrollmentId_version_attemptId_questionId_key" ON "CesPracticeAnswer"("enrollmentId","version","attemptId","questionId");
CREATE INDEX "CesPracticeAnswer_enrollmentId_answeredAt_idx" ON "CesPracticeAnswer"("enrollmentId","answeredAt");
COMMIT;
