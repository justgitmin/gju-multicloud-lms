BEGIN;
SET LOCAL lock_timeout='3s';
CREATE TABLE IF NOT EXISTS "LmsAccessEvidence" (
 id bigserial PRIMARY KEY,
 "userId" text NOT NULL REFERENCES "User"(id),
 kind text NOT NULL CHECK(kind IN ('LOGIN','LEARNING_ACTIVITY','MANUAL_ATTENDANCE')),
 "eventAt" timestamptz NOT NULL,
 "recordedAt" timestamptz NOT NULL DEFAULT clock_timestamp(),
 "evidenceKey" text NOT NULL UNIQUE,
 "registeredBy" text,
 note text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS lms_access_evidence_user_time ON "LmsAccessEvidence"("userId","eventAt");
CREATE OR REPLACE FUNCTION lms_record_login() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM "User" WHERE id=NEW."userId" AND role='STUDENT') THEN
  INSERT INTO "LmsAccessEvidence"("userId",kind,"eventAt","evidenceKey",note)
  VALUES(NEW."userId",'LOGIN',clock_timestamp(),'login:'||NEW.id,'인증 세션 생성 시 서버에서 기록한 실제 로그인 시각') ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lms_login_evidence ON "Session";
CREATE TRIGGER lms_login_evidence AFTER INSERT ON "Session" FOR EACH ROW EXECUTE FUNCTION lms_record_login();
COMMIT;
