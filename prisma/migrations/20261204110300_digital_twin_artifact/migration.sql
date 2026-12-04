BEGIN;
INSERT INTO "Course" ("id","title","published") VALUES ('gju-digital-twin-2026','디지털트윈',true)
ON CONFLICT ("id") DO UPDATE SET "published"=true;
INSERT INTO "Lab" ("id","courseId","title","instructions","position") VALUES
('gju-digital-twin-2026-artifact','gju-digital-twin-2026','NHN Cloud 디지털트윈 실습 환경 구축','[공지] 디지털트윈 실습 산출물 제출 안내

안녕하세요.

디지털트윈 교육에서 진행한 NHN Cloud 실습 환경 구축 결과물을 LMS에 제출해 주시기 바랍니다.

1. 제출 내용
교육시간에 직접 구성하거나 확인한 클라우드 인프라 화면을 캡처하고 각 화면 아래에 수행 내용을 1~2줄로 설명해 주세요.
① 서버(Instance): 생성한 서버 목록 및 실행 상태, 접속 확인 화면
② 네트워크(VPC·Subnet): 구성하거나 확인한 네트워크 화면
③ 보안 설정: 보안 그룹 또는 접근 허용 규칙 화면
④ 기타 실습 결과: Storage, Database 등 추가로 진행한 항목과 디지털트윈 연계 내용(실제로 진행한 경우)
실습시간에 실제 진행한 내용만 제출하며 진행하지 않은 항목을 새로 구축할 필요는 없습니다.

2. 제출 방법
• 파일 형식: PDF 1개
• 권장 분량: 3~5페이지 내외
• 파일명: 디지털트윈_인프라실습_학번_이름.pdf
• 제출 위치: 광주대학교 LMS → 디지털트윈 → NHN Cloud 디지털트윈 실습 환경 구축 → 과제 제출

3. 유의사항
• 실습 당시 저장한 화면 캡처를 활용해 주세요.
• 비밀번호, API 키 등 보안정보는 가린 후 제출해 주세요.
• 캡처하지 못한 항목은 수행 내용을 설명하고 캡처 증빙과 구분해 주세요.
• 여러 파일로 나누지 말고 PDF 1개로 통합해 업로드해 주세요.

별도의 새로운 프로젝트를 제작할 필요는 없습니다.

감사합니다.',1)
ON CONFLICT ("id") DO UPDATE SET "title"=EXCLUDED."title","instructions"=EXCLUDED."instructions"
WHERE "Lab"."courseId"=EXCLUDED."courseId";
COMMIT;
