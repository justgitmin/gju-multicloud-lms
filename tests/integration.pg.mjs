import fs from 'node:fs/promises';import {spawn} from 'node:child_process';import {createRequire} from 'node:module';import {randomBytes} from 'node:crypto';
const root=process.cwd();if(process.env.LMS_INTEGRATION_TEST!=='true'||!process.env.DATABASE_URL)throw new Error('Use only a dedicated empty test database with LMS_INTEGRATION_TEST=true');
const require=createRequire(root+'/package.json');const {PrismaClient}=require('@prisma/client');
const env={...process.env,APP_ORIGIN:'http://127.0.0.1:3300',DATABASE_URL:process.env.DATABASE_URL,ENABLE_REGISTRATION:'true',NEXT_TELEMETRY_DISABLED:'1'};
await fs.mkdir(root+'/test-results/media',{recursive:true});await fs.writeFile(root+'/test-results/media/transport-fixture.mp4',Buffer.alloc(1024,1));env.MEDIA_ROOT=root+'/test-results/media';env.MEDIA_BACKEND='local';
let app;const prisma=new PrismaClient({datasources:{db:{url:env.DATABASE_URL}}});
async function run(args,extra={}){return new Promise((resolve,reject)=>{const c=spawn(process.execPath,args,{cwd:root,env:{...env,...extra},stdio:['ignore','pipe','pipe']});let text='';c.stdout.on('data',d=>text+=d);c.stderr.on('data',d=>text+=d);c.on('exit',code=>code===0?resolve(text):reject(new Error(text.slice(-1500))));});}
const report=[];function check(condition,label){if(!condition)throw new Error(label);report.push(label);console.log('PASS '+label);}
try{
 check(await prisma.user.count()===0&&(await prisma.course.findMany()).every(c=>['gju-cloud-native-2026','gju-digital-twin-2026'].includes(c.id)),'Dedicated test database is empty except migrated assignment courses');
 const artifact=await prisma.lab.findUniqueOrThrow({where:{id:'gju-cloud-native-2026-artifact'},include:{course:true}});check(artifact.course.title==='클라우드네이티브아키텍처(고급)'&&artifact.instructions.includes('PDF 1개'),'Migration publishes cloud-native assignment notice');
 await prisma.$disconnect();
 const adminPassword=randomBytes(18).toString('hex');const studentPassword=randomBytes(18).toString('hex');
 await run(['scripts/setup.mjs'],{ADMIN_EMAIL:'admin@example.invalid',ADMIN_PASSWORD:adminPassword});
 await run(['scripts/seed-assessments.mjs']);
 // Simulate existing production ordering; preserve registered media through reorder.
 const before=await prisma.lesson.findMany();
 for(const l of before)await prisma.lesson.update({where:{id:l.id},data:{position:l.position+100}});
 for(const l of before)await prisma.lesson.update({where:{id:l.id},data:{position:l.id.startsWith('aws-')?Number(l.id.slice(-2)):8+Number(l.id.slice(-2))}});
 await prisma.lesson.update({where:{id:'aws-01'},data:{videoKey:'preserved.mp4'}});
 await run(['scripts/order-course.mjs']);
 await run(['scripts/order-course.mjs']);
 const ordered=await prisma.lesson.findMany({orderBy:{position:'asc'}});
 check(ordered[0].id==='nhn-01'&&ordered[8].id==='aws-01','Existing course reordered NHN first and remains idempotent');
 check(ordered[8].videoKey==='preserved.mp4'&&ordered.every(l=>before.find(b=>b.id===l.id).version===l.version),'Media and lesson versions retained by reorder');

 app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p','3300','-H','127.0.0.1'],{cwd:root,env,stdio:['ignore','ignore','pipe']});app.stderr.on('data',()=>{});
 const base='http://127.0.0.1:3300';let ready=false;
 for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,200));}check(ready,'HTTP app starts');
 async function action(path,values,cookie=''){const page=await fetch(base+path,{headers:cookie?{cookie}:{},redirect:'manual'});const html=await page.text();const forms=html.match(/<form[\s\S]*?<\/form>/g)??[];const selected=forms.find(f=>Object.keys(values).every(k=>f.includes('name="'+k+'"'))&&['courseId','enrollmentId','labId','quizId'].every(k=>!(k in values)||f.includes('value="'+values[k]+'"')));const match=(selected??'').match(/name="(\$ACTION_ID_[^"]+)"/);if(!match)throw new Error('Missing action '+path);const form=new FormData();form.set(match[1],'');for(const [k,v]of Object.entries(values))form.set(k,v);return fetch(base+path,{method:'POST',headers:{origin:base,...(cookie?{cookie}:{})},body:form,redirect:'manual'});}
 let response=await fetch(base+'/');let home=await response.text();check(home.includes('로그인 →')&&!home.includes('로그아웃'),'Guest home shows login');
 response=await fetch(base+'/classroom',{redirect:'manual'});check(response.status===307,'Anonymous classroom access redirects');
 response=await action('/register',{name:'테스트 학생',studentNumber:'TEST-001',email:'student@example.invalid',password:studentPassword,consent:'on'});const studentCookie=response.headers.get('set-cookie')?.split(';')[0];check(!!studentCookie&&response.status===303,'Registration creates authenticated session');
 response=await fetch(base+'/',{headers:{cookie:studentCookie}});home=await response.text();check(home.includes('로그아웃')&&home.includes('테스트 학생')&&!home.includes('로그인 →'),'Authenticated home shows name and logout');
 check(/private|no-store/.test(response.headers.get('cache-control')??''),'Personalized home is not publicly cached');
 response=await fetch(base+'/login',{headers:{cookie:studentCookie},redirect:'manual'});check(response.status===307&&response.headers.get('location')==='/classroom','Authenticated student skips login form');
 response=await fetch(base+'/');check(!(await response.text()).includes('테스트 학생'),'Guest home does not leak another user identity');
 response=await fetch(base+'/admin',{headers:{cookie:studentCookie},redirect:'manual'});check(response.status===307,'Student cannot access admin page');
 check(await prisma.enrollment.count()===0,'Registration does not assign a course');
 response=await fetch(base+'/classroom',{headers:{cookie:studentCookie}});let classroom=await response.text();check(classroom.includes('아직 배정된 과정이 없습니다.')&&!classroom.includes('name="courseId"'),'Unassigned student has no self-enrollment form');
 response=await fetch(base+'/learn/nhn-01',{headers:{cookie:studentCookie},redirect:'manual'});check(response.status===307,'Unassigned student cannot access lesson');
 response=await action('/login',{email:'admin@example.invalid',password:adminPassword});const adminCookie=response.headers.get('set-cookie')?.split(';')[0];check(!!adminCookie,'Admin login succeeds');
 response=await fetch(base+'/login',{headers:{cookie:adminCookie},redirect:'manual'});check(response.status===307&&response.headers.get('location')==='/admin','Authenticated admin skips login form');
 const student=await prisma.user.findUniqueOrThrow({where:{email:'student@example.invalid'}});
 response=await fetch(base+'/admin',{headers:{cookie:adminCookie},redirect:'manual'});check(response.status===307&&response.headers.get('location')==='/admin/users','Legacy admin route redirects to unified students');
 response=await fetch(base+'/admin/users?state=waiting',{headers:{cookie:adminCookie}});let roster=await response.text();check(response.ok&&roster.includes('테스트 학생')&&roster.includes('가입 완료 · 승인 대기')&&roster.includes('회원 승인 및 과목 배정'),'Unassigned registered student appears in unified approval queue');
 await prisma.course.upsert({where:{id:'gju-digital-twin-2026'},create:{id:'gju-digital-twin-2026',title:'디지털트윈 테스트',published:true},update:{published:true}});
 response=await action('/register',{name:'디지털트윈 신규 학생',studentNumber:'TEST-DT',email:'digital-student@example.invalid',password:studentPassword,consent:'on'});const digitalCookie=response.headers.get('set-cookie')?.split(';')[0];check(!!digitalCookie,'Digital twin student registers without course request');
 const digital=await prisma.user.findUniqueOrThrow({where:{email:'digital-student@example.invalid'}});
 response=await fetch(base+'/admin/users?state=waiting',{headers:{cookie:adminCookie}});check((await response.text()).includes('디지털트윈 신규 학생'),'Digital twin student visible before enrollment');
 response=await action('/admin/users',{userId:digital.id,courseId:'gju-digital-twin-2026',q:''},adminCookie);
 const digitalEnrollments=await prisma.enrollment.findMany({where:{userId:digital.id}});
 check(response.status===303&&digitalEnrollments.length===1&&digitalEnrollments[0].courseId==='gju-digital-twin-2026'&&digitalEnrollments[0].status==='APPROVED','One action grants only digital twin course');
 response=await fetch(base+'/admin/users?state=waiting',{headers:{cookie:adminCookie}});check(!(await response.text()).includes('디지털트윈 신규 학생'),'Approved digital twin student leaves waiting queue');
 response=await fetch(base+'/course/gju-multicloud-2026',{headers:{cookie:digitalCookie},redirect:'manual'});check(response.status===307,'Digital twin student cannot access unassigned multicloud course');
 response=await fetch(base+'/classroom',{headers:{cookie:digitalCookie}});const digitalClassroom=await response.text();check(response.ok&&digitalClassroom.includes('/course/gju-digital-twin-2026')&&!digitalClassroom.includes('/course/gju-multicloud-2026'),'Digital twin classroom shows only assigned course');

 response=await action('/admin/users',{userId:student.id,courseId:'gju-multicloud-2026',q:''},adminCookie);const application=await prisma.enrollment.findFirstOrThrow({where:{userId:student.id,courseId:'gju-multicloud-2026'}});check(response.status===303&&application.status==='APPROVED','Admin assigns an approved course');
 response=await fetch(base+'/course/gju-multicloud-2026',{headers:{cookie:studentCookie}});let html=await response.text();check(response.ok&&html.includes('실습 제출')&&html.includes('/guide/nhn'),'Approved student sees NHN guide, labs and quizzes');
 response=await fetch(base+'/guide/nhn',{headers:{cookie:studentCookie}});check(response.ok&&(await response.text()).includes('MobaXterm'),'NHN SSH guide renders');
 response=await fetch(base+'/guide/aws',{headers:{cookie:studentCookie}});check(response.ok&&(await response.text()).includes('Session Manager'),'AWS browser guide renders');
 await prisma.lesson.update({where:{id:'nhn-01'},data:{videoKey:'transport-fixture.mp4',durationSeconds:10}});
 response=await fetch(base+'/api/lessons/nhn-01/video');check(response.status===403,'Anonymous video access denied');
 response=await fetch(base+'/api/lessons/nhn-01/video',{headers:{cookie:studentCookie,range:'bytes=0-9'}});check(response.status===206&&(await response.arrayBuffer()).byteLength===10,'Approved video transport supports byte ranges');
 response=await fetch(base+'/api/lessons/nhn-02/video',{headers:{cookie:studentCookie}});check(response.status===403,'Later lesson remains locked');
 await prisma.lesson.update({where:{id:'nhn-02'},data:{videoKey:'transport-fixture.mp4',durationSeconds:10}});
 const beforePreview={progress:await prisma.progress.count(),playback:await prisma.playback.count()};
 response=await fetch(base+'/learn/nhn-02',{headers:{cookie:adminCookie},redirect:'manual'});check(response.ok&&(await response.text()).includes('관리자 미리보기'),'Admin previews locked lesson without enrollment');
 response=await fetch(base+'/course/gju-multicloud-2026?track=nhn',{headers:{cookie:adminCookie}});let trackPage=await response.text();check(response.ok&&trackPage.includes('aria-label="NHN Cloud 강의 목록"')&&!trackPage.includes('aria-label="AWS 강의 목록"'),'Admin NHN track renders separately');
 response=await fetch(base+'/course/gju-multicloud-2026?track=aws',{headers:{cookie:adminCookie}});trackPage=await response.text();check(response.ok&&trackPage.includes('aria-label="AWS 강의 목록"')&&!trackPage.includes('aria-label="NHN Cloud 강의 목록"'),'Admin AWS track renders separately');
 response=await fetch(base+'/learn/nhn-02',{headers:{cookie:adminCookie}});trackPage=await response.text();check(response.ok&&trackPage.replace(/<!--[^>]*-->/g,'').includes('NHN Cloud 강의 목록'),'Admin video sidebar identifies active cloud');

 response=await fetch(base+'/api/lessons/nhn-02/video?preview=1',{headers:{cookie:adminCookie,range:'bytes=0-9'}});check(response.status===206&&(await response.arrayBuffer()).byteLength===10,'Admin preview streams registered video');
 response=await fetch(base+'/api/lessons/nhn-02/video?preview=1',{headers:{cookie:studentCookie}});check(response.status===403,'Student cannot bypass gate with preview flag');
 response=await fetch(base+'/api/lessons/nhn-02/video?preview=1');check(response.status===403,'Anonymous preview denied');
 response=await fetch(base+'/api/lessons/nhn-02/playback',{method:'POST',headers:{cookie:adminCookie,origin:base,'Content-Type':'application/json'},body:JSON.stringify({action:'start'})});check(response.status===403,'Unenrolled admin cannot create playback via preview');
 check(await prisma.progress.count()===beforePreview.progress&&await prisma.playback.count()===beforePreview.playback,'Preview creates no progress or playback records');
 async function playback(payload){return fetch(base+'/api/lessons/nhn-01/playback',{method:'POST',headers:{cookie:studentCookie,origin:base,'Content-Type':'application/json'},body:JSON.stringify(payload)});}
 response=await playback({action:'start'});const first=await response.json();check(response.ok&&first.resume===0,'Playback session starts with server state');
 response=await playback({action:'heartbeat',sessionId:first.sessionId,position:9.5});check(response.status===409,'Unseen forward jump is rejected by server');
 await prisma.playback.update({where:{id:first.sessionId},data:{lastAt:new Date(Date.now()-5000)}});
 response=await playback({action:'heartbeat',sessionId:first.sessionId,position:5});let progress=await response.json();check(response.ok&&progress.frontier===5&&!progress.completed,'Real elapsed playback advances progress');
 response=await playback({action:'start'});const second=await response.json();check(second.resume===5,'New session resumes saved position');
 response=await playback({action:'heartbeat',sessionId:first.sessionId,position:5});check(response.status===409,'Replaced playback session cannot save');
 await prisma.playback.update({where:{id:second.sessionId},data:{lastAt:new Date(Date.now()-5000)}});
 response=await playback({action:'heartbeat',sessionId:second.sessionId,position:9.5});progress=await response.json();check(response.ok&&progress.completed,'95 percent validated watch completes video');
 response=await fetch(base+'/learn/nhn-02',{headers:{cookie:studentCookie},redirect:'manual'});check(response.status===200,'Completion unlocks next lesson page');

 response=await action('/course/gju-multicloud-2026',{labId:'nhn-lab',content:'네트워크와 웹 서비스, 데이터베이스 연결 및 정리 결과를 기록한 테스트 제출입니다.',url:'https://example.com/work'},studentCookie);check(await prisma.submission.count()===1,'Student lab submission saved');
 // NHN eligibility must not wait for AWS lessons.
 const allLessons=await prisma.lesson.findMany({where:{courseId:'gju-multicloud-2026'}});
 const approved=await prisma.enrollment.findFirstOrThrow({where:{user:{email:'student@example.invalid'},courseId:'gju-multicloud-2026'}});
 for(const lesson of allLessons.filter(l=>l.id.startsWith('nhn-')))await prisma.progress.upsert({where:{enrollmentId_lessonId_version:{enrollmentId:approved.id,lessonId:lesson.id,version:lesson.version}},create:{enrollmentId:approved.id,lessonId:lesson.id,version:lesson.version,completedAt:new Date()},update:{completedAt:new Date()}});
 response=await action('/course/gju-multicloud-2026',{quizId:'nhn-quiz','answer-0':'0','answer-1':'1','answer-2':'0','answer-3':'1','answer-4':'0'},studentCookie);const attempt=await prisma.quizAttempt.findFirst();check(attempt?.score===100,'NHN quiz graded before AWS lessons are complete');
 response=await fetch(base+'/course/gju-multicloud-2026',{headers:{cookie:studentCookie}});html=await response.text();check(!html.includes('name="quizId" value="aws-quiz"'),'AWS quiz remains locked');
 response=await fetch(base+'/api/admin/results',{headers:{cookie:studentCookie}});check(response.status===403,'Student cannot export report');
 response=await fetch(base+'/api/admin/results',{headers:{cookie:adminCookie}});check(response.ok&&(await response.text()).includes('테스트 학생'),'Admin CSV report contains enrollment');
 const digitalLab=await prisma.lab.create({data:{id:'dt-filter-test',courseId:'gju-digital-twin-2026',title:'DT ONLY SUBMISSION',instructions:'test',position:1}});
 await prisma.submission.create({data:{enrollmentId:digitalEnrollments[0].id,labId:digitalLab.id,content:'DT_ONLY_REVIEW_CONTENT'}});
 response=await fetch(base+'/admin/learning?course=gju-multicloud-2026',{headers:{cookie:adminCookie}});let filtered=await response.text();check(response.ok&&filtered.includes('테스트 학생')&&!filtered.includes('디지털트윈 신규 학생')&&!filtered.includes('DT_ONLY_REVIEW_CONTENT'),'Multicloud filter excludes digital twin student and review');
 response=await fetch(base+'/admin/learning?course=gju-digital-twin-2026',{headers:{cookie:adminCookie}});filtered=await response.text();check(response.ok&&filtered.includes('디지털트윈 신규 학생')&&filtered.includes('DT_ONLY_REVIEW_CONTENT')&&!filtered.includes('테스트 학생'),'Digital twin filter includes only selected student and review');
 response=await fetch(base+'/api/admin/results?course=gju-digital-twin-2026',{headers:{cookie:adminCookie}});filtered=await response.text();check(response.ok&&filtered.includes('디지털트윈 신규 학생')&&!filtered.includes('테스트 학생'),'Course CSV contains only approved selected enrollment');
 await prisma.enrollment.update({where:{id:digitalEnrollments[0].id},data:{status:'REJECTED'}});
 response=await fetch(base+'/admin/learning?course=gju-digital-twin-2026',{headers:{cookie:adminCookie}});filtered=await response.text();check(response.ok&&!filtered.includes('DT_ONLY_REVIEW_CONTENT')&&!filtered.includes('디지털트윈 신규 학생')&&await prisma.submission.count({where:{labId:digitalLab.id}})===1,'Revoked enrollment hidden while submission retained');
 response=await fetch(base+'/api/admin/results?course=gju-digital-twin-2026',{headers:{cookie:adminCookie}});check(response.ok&&!(await response.text()).includes('디지털트윈 신규 학생'),'Revoked enrollment excluded from CSV');
 response=await fetch(base+'/api/admin/submissions?course=gju-digital-twin-2026',{headers:{cookie:adminCookie}});
 check(response.ok&&!Buffer.from(await response.arrayBuffer()).includes('DT_ONLY_REVIEW_CONTENT'),'Revoked students excluded from ZIP');
 await prisma.enrollment.update({where:{id:digitalEnrollments[0].id},data:{status:'APPROVED'}});
 response=await fetch(base+'/api/admin/results?course=not-a-course',{headers:{cookie:adminCookie}});check(response.status===404,'Invalid course filter fails closed');
 const cloudPath='/course/gju-cloud-native-2026';
 const cloudLab='gju-cloud-native-2026-artifact';
 check((await fetch(base+cloudPath,{headers:{cookie:studentCookie},redirect:'manual'})).status===307,'Cloud native course requires approval');
 await prisma.enrollment.create({data:{userId:digital.id,courseId:'gju-cloud-native-2026',status:'APPROVED'}});
 let cloudPage=await (await fetch(base+cloudPath,{headers:{cookie:digitalCookie}})).text();
 check(cloudPage.includes('클라우드네이티브아키텍처(고급)')&&cloudPage.includes('3~5페이지')&&cloudPage.includes('accept=".pdf,application/pdf"')&&cloudPage.includes('추가 설명 (선택)'),'Cloud native student sees notice and PDF-only form');
 response=await action(cloudPath,{labId:cloudLab,content:'',attachment:new File(['not PDF'],'fake.pdf',{type:'application/pdf'})},digitalCookie);
 check(response.headers.get('location')?.includes('error='),'Fake PDF rejected');
 response=await action(cloudPath,{labId:cloudLab,content:'',attachment:new File(['zip'],'report.zip',{type:'application/zip'})},digitalCookie);
 check(response.headers.get('location')?.includes('error='),'ZIP rejected for cloud native');
 response=await action(cloudPath,{labId:cloudLab,content:'',attachment:new File(['%PDF-1.4\\n%%EOF'],'클라우드네이티브_인프라실습_TEST_학생.pdf',{type:'application/pdf'})},digitalCookie);
 const cloudSubmission=await prisma.submission.findFirst({where:{labId:cloudLab,enrollment:{userId:digital.id}},include:{file:true}});
 check(response.status===303&&cloudSubmission?.file?.name.endsWith('.pdf')&&cloudSubmission.status==='PENDING','PDF upload succeeds without redundant text');
 response=await fetch(base+'/api/submission-files/'+cloudSubmission.id,{headers:{cookie:adminCookie}});check(response.ok,'Admin can download submitted PDF');
 response=await fetch(base+'/api/submission-files/'+cloudSubmission.id,{headers:{cookie:studentCookie}});check(response.status===404,'Other student cannot download submitted PDF');
 const twinPath='/course/gju-digital-twin-2026',twinLab='gju-digital-twin-2026-artifact';
 const twinPage=await (await fetch(base+twinPath,{headers:{cookie:digitalCookie}})).text();
 check(twinPage.includes('디지털트윈_인프라실습_학번_이름.pdf')&&twinPage.includes('accept=".pdf,application/pdf"'),'Digital twin shows its own PDF-only assignment');
 response=await action(twinPath,{labId:twinLab,content:'',attachment:new File(['zip'],'report.zip',{type:'application/zip'})},digitalCookie);
 check(response.headers.get('location')?.includes('error='),'Digital twin rejects ZIP');
 response=await action(twinPath,{labId:twinLab,content:'',attachment:new File(['%PDF-1.4\n%%EOF'],'디지털트윈_인프라실습_TEST_학생.pdf',{type:'application/pdf'})},digitalCookie);
 const twinSubmission=await prisma.submission.findFirst({where:{labId:twinLab,enrollment:{userId:digital.id}},include:{file:true}});
 check(response.status===303&&twinSubmission?.file?.name.endsWith('.pdf'),'Digital twin PDF upload succeeds');
 response=await fetch(base+'/api/submission-files/'+twinSubmission.id,{headers:{cookie:adminCookie}});check(response.ok,'Admin can download digital twin PDF');
 const exportPath=base+'/api/admin/submissions';
 const archive=(query,cookie=adminCookie)=>fetch(exportPath+query,{headers:{cookie}});
 const selectedCourse='?course=gju-cloud-native-2026';
 check((await archive(selectedCourse,studentCookie)).status===403,'Students cannot download course archives');
 check((await archive('')).status===400&&(await archive(selectedCourse+'&course=other')).status===400,'A single explicit course is required');
 check((await archive('?course=not-a-course')).status===404,'Unknown ZIP course rejected');
 response=await archive(selectedCourse);
 check(response.ok&&response.headers.get('content-type')==='application/zip'&&response.headers.get('cache-control').includes('no-store'),'Private ZIP returned to administrator');
 const zipData=Buffer.from(await response.arrayBuffer());
 check(zipData.readUInt32LE(zipData.length-22)===0x06054b50&&zipData.includes(cloudSubmission.file.name)&&zipData.includes(cloudSubmission.file.data)&&!zipData.includes(twinSubmission.file.name)&&!zipData.includes('DT_ONLY_REVIEW_CONTENT'),'ZIP contains only selected course files for a multi-course student');
 const cesPath=twinPath+'/ces';
 check((await fetch(base+cesPath,{headers:{cookie:studentCookie},redirect:'manual'})).status===307,'Unassigned student cannot view CES practice');
 const cesPage=await (await fetch(base+cesPath,{headers:{cookie:digitalCookie}})).text();check(cesPage.includes('60문항')&&cesPage.includes('자유 학습'),'Digital twin practice page available');
 const cesAttempt='12345678-1234-1234-1234-123456789012';
 const answer=(cookie,selected,origin=base)=>fetch(base+'/api/ces-practice',{method:'POST',headers:{cookie,origin,'Content-Type':'application/json'},body:JSON.stringify({attemptId:cesAttempt,questionId:'ces-01',selected})});
 check((await answer(studentCookie,[0])).status===403,'Unassigned student cannot submit CES');
 check((await answer(digitalCookie,[0],'https://other.invalid')).status===403,'Cross-origin CES denied');
 check((await answer(digitalCookie,[])).status===400,'Invalid CES answer count denied');
 response=await answer(digitalCookie,[0]);let graded=await response.json();check(response.ok&&graded.correct&&graded.explanation,'CES correct answer saved and explained');
 response=await answer(digitalCookie,[1]);graded=await response.json();check(response.ok&&graded.correct&&await prisma.cesPracticeAnswer.count()===1,'Repeated same question preserves first real answer');
 response=await fetch(base+cesPath,{headers:{cookie:adminCookie}});check(response.ok&&(await response.text()).includes('학생별 실제 문제풀이 기록'),'CES admin sees practice records');



 // Actual authentication events are recorded independently of video or quiz activity.
 const loginRows=await prisma.$queryRaw`SELECT kind FROM "LmsAccessEvidence" WHERE "userId"=${student.id} AND kind='LOGIN'`;
 check(loginRows.length>0,'Session insertion records actual login evidence');
 await prisma.$executeRaw`INSERT INTO "LmsAccessEvidence" ("userId",kind,"eventAt","evidenceKey") VALUES (${student.id},'LOGIN','2026-11-11T17:00:00+09:00'::timestamptz,'attendance-test-login'),(${digital.id},'LOGIN','2026-11-11T17:05:00+09:00'::timestamptz,'attendance-test-digital')`;
 response=await fetch(base+'/admin/attendance?course=gju-multicloud-2026&date=2026-11-11',{headers:{cookie:adminCookie}});let attendancePage=await response.text();
 check(response.ok&&attendancePage.includes('테스트 학생')&&!attendancePage.includes('디지털트윈 신규 학생')&&attendancePage.includes('>출석</strong>')&&attendancePage.includes('17:00:00'),'Attendance filters by course and counts 17:00 actual login');
 response=await fetch(base+'/admin/attendance?course=gju-multicloud-2026&date=2026-11-11',{headers:{cookie:studentCookie},redirect:'manual'});check(response.status===307,'Student cannot access attendance administration');

 const aws=await prisma.quiz.findUniqueOrThrow({where:{id:'aws-quiz'}});
 const awsAttempt=await prisma.quizAttempt.create({data:{enrollmentId:approved.id,quizId:aws.id,version:aws.version,score:60,answers:[0,1,0,0,0]}});
 const approvalPath='/admin/learning?course=gju-multicloud-2026';
 response=await fetch(base+approvalPath,{headers:{cookie:adminCookie}});check(!(await response.text()).includes('name="decision" value="APPROVE"'),'Incomplete student has no exception approval form');
 for(const lesson of allLessons)await prisma.progress.upsert({where:{enrollmentId_lessonId_version:{enrollmentId:approved.id,lessonId:lesson.id,version:lesson.version}},create:{enrollmentId:approved.id,lessonId:lesson.id,version:lesson.version,completedAt:new Date()},update:{completedAt:new Date()}});
 for(const lab of await prisma.lab.findMany({where:{courseId:'gju-multicloud-2026'}}))await prisma.submission.upsert({where:{enrollmentId_labId:{enrollmentId:approved.id,labId:lab.id}},create:{enrollmentId:approved.id,labId:lab.id,content:'fixture',status:'APPROVED'},update:{status:'APPROVED'}});
 const decision={enrollmentId:approved.id,quizId:aws.id,version:String(aws.version),expected:'0',decision:'APPROVE',reason:'학교 기준에 따른 학습 및 실습 종합 평가 승인'};
 response=await action(approvalPath,decision,adminCookie);check(response.status===303&&await prisma.quizDecision.count()===1,'Admin creates audited exception decision');
 response=await fetch(base+'/admin/attendance?course=gju-multicloud-2026&date=2026-11-13',{headers:{cookie:adminCookie}});attendancePage=await response.text();check(response.ok&&attendancePage.includes('>출석 인정</strong>')&&attendancePage.includes('전체 영상 이수'),'Completed videos provide distinct alternative attendance recognition without login');
 const nov13=await prisma.$queryRaw`SELECT id FROM "LmsAccessEvidence" WHERE "userId"=${student.id} AND kind='LOGIN' AND "eventAt">='2026-11-13T00:00:00+09:00'::timestamptz AND "eventAt"<'2026-11-14T00:00:00+09:00'::timestamptz`;check(nov13.length===0,'Alternative recognition does not insert historical logins');
 const event=await prisma.quizDecision.findFirstOrThrow();check(event.scoreAtDecision===60&&(await prisma.quizAttempt.findUniqueOrThrow({where:{id:awsAttempt.id}})).score===60,'Original score preserved');
 response=await fetch(base+'/api/admin/results?course=gju-multicloud-2026',{headers:{cookie:adminCookie}});check((await response.text()).includes('60점, 관리자 예외 통과'),'CSV distinguishes exception from score');
 response=await fetch(base+'/course/gju-multicloud-2026',{headers:{cookie:studentCookie}});check((await response.text()).includes('온라인 학습 수료 기준 충족'),'Student course reflects effective pass');
 response=await action(approvalPath,{...decision,decision:'REVOKE',expected:String(event.id),reason:'관리자 예외 승인 취소 검증을 위한 사유'},adminCookie);check(response.status===303&&await prisma.quizDecision.count()===2,'Revocation retains prior approval event');
 response=await fetch(base+'/course/gju-multicloud-2026',{headers:{cookie:studentCookie}});check((await response.text()).includes('온라인 학습 진행 중'),'Revocation restores incomplete status');

 response=await fetch(base+'/api/lessons/nhn-01/playback',{method:'POST',headers:{cookie:studentCookie,origin:'https://other.invalid','Content-Type':'application/json'},body:JSON.stringify({action:'start'})});check(response.status===403,'Cross-origin playback mutation rejected');
 response=await action('/',{},studentCookie);check(response.status===303,'Home logout submits session action');
 response=await fetch(base+'/',{headers:{cookie:studentCookie}});home=await response.text();check(home.includes('로그인 →')&&!home.includes('로그아웃'),'Revoked session returns home to guest state');
 response=await fetch(base+'/classroom',{headers:{cookie:studentCookie},redirect:'manual'});check(response.status===307,'Logged-out session cannot reopen classroom');
 const outcome={engine:'PostgreSQL',checks:report};await fs.mkdir(root+'/test-results',{recursive:true});await fs.writeFile(root+'/test-results/integration.json',JSON.stringify(outcome,null,2));
 console.log('INTEGRATION_OK '+report.length);
}catch(error){console.error('INTEGRATION_FAILED',error.message);process.exitCode=1;}finally{app?.kill();await prisma.$disconnect();}
