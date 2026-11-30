import Link from 'next/link';
import {PortalHeader,PortalFooter} from '../../components/PortalChrome';
import {requireAdmin} from '../../../lib/auth';
import {db} from '../../../lib/db';
import {attendanceWindow,attendanceStatus} from '../../../lib/attendance.mjs';
export const dynamic='force-dynamic';
type EventRow={userId:string;name:string;studentNumber:string|null;kind:string|null;eventAt:Date|null;recordedAt:Date|null;registeredBy:string|null;note:string|null};
type Event={kind:string;eventAt:Date;recordedAt:Date|null;registeredBy:string|null;note:string|null};
const kstDay=(date:Date)=>new Date(date.getTime()+9*3600000).toISOString().slice(0,10);
const fmt=(date:Date)=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(date);
const full=(date:Date)=>kstDay(date)+' '+fmt(date)+' KST';
export default async function Attendance({searchParams}:{searchParams:Promise<{course?:string;date?:string}>}){
 await requireAdmin();
 const params=await searchParams;
 const courses=await db.course.findMany({select:{id:true,title:true},orderBy:{title:'asc'}});
 const selected=params.course===undefined?(courses.find(c=>c.id==='gju-multicloud-2026')??courses[0]):courses.find(c=>c.id===params.course);
 const today=kstDay(new Date());
 const day=params.date===undefined?(selected?.id==='gju-multicloud-2026'?'2026-11-11':today):params.date;
 const window=attendanceWindow(day);
 const href=(course:string,date:string)=>'/admin/attendance?'+new URLSearchParams({course,date}).toString();
 const rows=selected&&window?await db.$queryRaw<EventRow[]>`
  SELECT u.id AS "userId",u.name,u."studentNumber",a.kind,a."eventAt",a."recordedAt",a."registeredBy",a.note
  FROM "Enrollment" e JOIN "User" u ON u.id=e."userId"
  LEFT JOIN "LmsAccessEvidence" a ON a."userId"=u.id
   AND a.kind IN ('LOGIN','MANUAL_ATTENDANCE')
   AND a."eventAt">=${window.dayStart}::timestamptz AND a."eventAt"<${window.end}::timestamptz
  WHERE e."courseId"=${selected.id} AND e.status='APPROVED' AND u.role='STUDENT'
   AND u."studentNumber" IS DISTINCT FROM 'PILOT-001'
  ORDER BY u.name,u."studentNumber",u.id,a."eventAt",a.id
 `:[];
 const grouped=new Map<string,{name:string;studentNumber:string|null;events:Event[]}>();
 for(const row of rows){
  let s=grouped.get(row.userId);
  if(!s){s={name:row.name,studentNumber:row.studentNumber,events:[]};grouped.set(row.userId,s);}
  if(row.kind&&row.eventAt)s.events.push({kind:row.kind,eventAt:row.eventAt,recordedAt:row.recordedAt,registeredBy:row.registeredBy,note:row.note});
 }
 const students=window?[...grouped.entries()].map(([id,s])=>({id,...s,...attendanceStatus(s.events,window)})):[];
 students.sort((a,b)=>a.name.localeCompare(b.name,'ko-KR')||(a.studentNumber??'').localeCompare(b.studentNumber??'','ko-KR'));
 const present=students.filter(s=>s.status==='출석').length;
 const outside=students.filter(s=>s.status==='시간 외 로그인').length;
 const manual=students.filter(s=>s.manual.length>0).length;
 return <><PortalHeader active="attendance"/><main id="portal-content" className="portal-main">
 <section className="classhero"><div className="eyebrow">ATTENDANCE MANAGEMENT</div><h1>온라인 출석 관리</h1><p>과목과 날짜를 선택하여 학생별 실제 로그인 이력을 확인합니다. 영상·실습·평가 결과는 출석 판정에 반영하지 않습니다.</p></section>
 <section className="cards" aria-label="과목 선택" style={{marginBottom:20}}>{courses.map(c=><Link key={c.id} href={href(c.id,window?day:today)} className="card" aria-current={selected?.id===c.id?'page':undefined} style={{textDecoration:'none',border:selected?.id===c.id?'2px solid #166534':undefined}}><strong>{c.title}</strong></Link>)}</section>
 {!selected&&<p role="alert">과목을 선택하세요.</p>}
 {selected&&<><form action="/admin/attendance" method="get" className="card" style={{display:'flex',gap:12,alignItems:'end',flexWrap:'wrap',marginBottom:16}}><input type="hidden" name="course" value={selected.id}/><label>조회 날짜 (KST)<input name="date" type="date" required defaultValue={window?day:today}/></label><button type="submit" className="smallbutton">조회</button><Link className="smallbutton" href={href(selected.id,today)}>오늘</Link>{selected.id==='gju-multicloud-2026'&&<><Link className="smallbutton" href={href(selected.id,'2026-11-11')}>11/11 NHN 온라인</Link><Link className="smallbutton" href={href(selected.id,'2026-11-13')}>11/13 AWS 온라인</Link></>}</form>
 {!window?<p role="alert">올바른 날짜를 입력하세요.</p>:<>
 <section className="summary"><b>{selected.title}</b><span>{day} 17:00 ~ 24:00 (KST)</span><span>수강생 {students.length}명</span><span>실제 출석 {present}명</span><span>시간 외 로그인 {outside}명</span><span>미확인 {students.length-present-outside}명</span><span>수동 기록 {manual}명 (별도)</span></section>
 <div className="card" style={{margin:'16px 0'}}><b>출석 인정 기준</b><p>조회일 17:00 이상, 다음 날 00:00 미만 실제 로그인 1회 이상을 출석으로 표시합니다. 17시 이전 로그인과 기록 미확인은 결석 확정이 아닙니다.</p><p>현재 승인된 학생 명단 기준이며 PILOT-001은 제외합니다. 로그인은 LMS 전체 계정 단위의 인증 기록으로, 복수 과목 승인 학생의 특정 과목 접속까지 입증하지는 않습니다. 기존 Ops 수동 기록은 실제 로그인 및 자동 출석 인원에 합산하지 않습니다. 기록 기능 적용 이전, 삭제된 과거 세션 또는 로그인 상태 유지 중의 활동은 실제 로그인으로 소급하지 않습니다.</p></div>
 {!students.length&&<p>승인된 수강생이 없습니다.</p>}
 <div className="tablewrap"><table><thead><tr><th>번호</th><th>성명</th><th>학번</th><th>인정 시간 내 최초 로그인</th><th>인정 시간 내 마지막 로그인</th><th>로그인 횟수</th><th>출석 판정</th><th>상세 기록</th></tr></thead><tbody>{students.map((s,i)=><tr key={s.id}><td>{i+1}</td><td><strong>{s.name}</strong></td><td>{s.studentNumber??'-'}</td><td>{s.recognized[0]?fmt(s.recognized[0].eventAt):'-'}</td><td>{s.recognized.length?fmt(s.recognized[s.recognized.length-1].eventAt):'-'}</td><td>{s.recognized.length}회</td><td><strong style={{color:s.status==='출석'?'#166534':'#92400e'}}>{s.status}</strong></td><td>{s.logins.length||s.manual.length?<details><summary>상세 ({s.logins.length+s.manual.length}건)</summary>{s.logins.map((e,n)=><p key={'login'+n}>{fmt(e.eventAt)} · 실제 로그인 · {e.eventAt>=window.start?'인정 시간 내':'시간 외'}</p>)}{s.manual.map((e,n)=><p key={'manual'+n}>{fmt(e.eventAt)} · 수동 출석 기록 (별도)<br/>등록자: {e.registeredBy??'-'} · 저장: {e.recordedAt?full(e.recordedAt):'-'}<br/>{e.note}</p>)}</details>:'기록 없음'}</td></tr>)}</tbody></table></div>
 </>}</>}
 </main><PortalFooter/></>;
}
