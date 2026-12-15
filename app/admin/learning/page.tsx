import Link from 'next/link';
import {reviewQuiz} from './quiz-actions';
import {PortalHeader,PortalFooter} from '../../components/PortalChrome';
import ReviewForm from './ReviewForm';import {requireAdmin} from '../../../lib/auth';import {db} from '../../../lib/db';import {results} from '../../../lib/results';
export const dynamic='force-dynamic';
export default async function Learning({searchParams}:{searchParams:Promise<{error?:string;reviewed?:string;course?:string;quizStatus?:string;expanded?:string}>}){await requireAdmin();const {error,reviewed,course,quizStatus,expanded}=await searchParams;
const courses=await db.course.findMany({select:{id:true,title:true,published:true},orderBy:{title:'asc'}});
const selected=typeof course==='string'?courses.find(c=>c.id===course):undefined;
const invalid=course!==undefined&&!selected;
const scope={status:'APPROVED' as const,user:{role:'STUDENT' as const},...(selected?{courseId:selected.id}:{}),...(invalid?{id:{in:[] as string[]}}:{})};
const enrollments=await db.enrollment.findMany({where:scope,include:{user:{select:{name:true,studentNumber:true}},course:{select:{title:true}}},orderBy:[{courseId:'asc'},{user:{name:'asc'}},{id:'asc'}]});const summaries=await Promise.all(enrollments.map(e=>results(e.id)));const submissions=await db.submission.findMany({where:{enrollment:scope},include:{lab:true,file:{select:{name:true}},enrollment:{include:{user:{select:{id:true,name:true,studentNumber:true}},course:{select:{title:true}}}}},orderBy:[{updatedAt:'desc'},{id:'desc'}]});
const groups=new Map<string,typeof submissions>();
for(const submission of submissions){
 const id=submission.enrollment.user.id;
 const group=groups.get(id);
 if(group)group.push(submission);else groups.set(id,[submission]);
}
const collator=new Intl.Collator('ko-KR',{numeric:true});
const students=[...groups.entries()].sort(([aId,[a]],[bId,[b]])=>collator.compare(a.enrollment.user.name,b.enrollment.user.name)||collator.compare(a.enrollment.user.studentNumber??'',b.enrollment.user.studentNumber??'')||aId.localeCompare(bId));
return <><PortalHeader active="learning"/><main id="portal-content" className="portal-main"><section className="classhero"><h1>학습·실습 관리</h1><p>현재 버전의 영상·실습·평가 결과로 온라인 기준 충족 여부를 계산합니다.</p></section><section aria-label="과목 선택" className="cards" style={{marginBottom:20}}>{[{id:'',title:'전체 과목'},...courses].map(c=><Link key={c.id||'all'} href={c.id?'/admin/learning?course='+encodeURIComponent(c.id):'/admin/learning'} className="card" aria-current={!invalid&&(selected?.id??'')===c.id?'page':undefined} style={{textDecoration:'none',border:!invalid&&(selected?.id??'')===c.id?'2px solid #166534':undefined}}><strong>{c.title}</strong></Link>)}</section>{invalid&&<p role="alert">존재하지 않는 과목입니다. 위에서 과목을 다시 선택하세요.</p>}<section className="summary"><b>{selected?.title??(invalid?'잘못된 과목':'전체 과목')}</b><span>수강생 {new Set(enrollments.map(e=>e.userId)).size}명</span><span>수강 승인 {enrollments.length}건</span><span>온라인 기준 충족 {summaries.filter(r=>r.complete).length}건</span>{!invalid&&<a className="smallbutton" href={'/api/admin/results'+(selected?'?course='+encodeURIComponent(selected.id):'')}>학습 결과 CSV 다운로드</a>}
{selected && enrollments.length > 0 && (
  <a className="smallbutton" href={'/api/admin/submissions?course='+encodeURIComponent(selected.id)} download>
    산출물 ZIP 다운로드
  </a>
)}
</section>
{!invalid && !selected && <p>과목을 선택하면 학생별 산출물을 ZIP으로 내려받을 수 있습니다.</p>}
{selected && enrollments.length > 0 && <p>ZIP에 첨부파일 {submissions.filter(s=>s.file && s.lab.courseId===selected.id).length}개와 제출·미제출·보완 현황표가 포함됩니다. 외부 링크는 현황표에 주소만 기록됩니다.</p>}
<p>현재 승인된 학생 계정만 표시합니다. 운영·테스트용 학생 계정은 학교 명단과 대조하여 보고서에서 제외하세요.</p>{!enrollments.length&&<p>승인된 수강생이 없습니다.</p>}{quizStatus&&<p role="status" className={quizStatus==='saved'?undefined:'error'}>{quizStatus==='saved'?'평가 결정이 저장되었습니다. 실제 응시 점수는 변경되지 않았습니다.':'평가 승인 조건, 사유(10~2,000자) 또는 최신 상태를 확인한 뒤 다시 시도하세요.'}</p>}<div className="tablewrap"><table><thead><tr><th>학생</th><th>과정</th><th>영상</th><th>실습</th><th>평가</th><th>온라인 기준</th></tr></thead><tbody>{enrollments.map((e,i)=>{const r=summaries[i];return <tr key={e.id}><td>{e.user.name}<br/>{e.user.studentNumber}</td><td>{e.course.title}</td><td>{r.completedLessons}/{r.lessons}</td><td>{r.approvedLabs}/{r.labs}</td><td><details id={'evaluation-'+e.id} open={expanded===e.id||undefined}><summary style={{cursor:'pointer'}}>{r.passedQuizzes}/{r.quizzes} · 상세{r.exceptionQuizzes>0&&(' (예외 '+r.exceptionQuizzes+')')}</summary>{!r.evaluations.length&&<p>등록된 평가 없음</p>}{r.evaluations.map(q=><section className="card" key={q.id} style={{minWidth:240,marginTop:8}}><b>{q.title}</b><p>응시 {q.attemptCount}회 · 최고 {q.best===null?'미응시':q.best+'점'} · {q.rawPassed?'점수 통과':q.exception?'관리자 예외 통과':q.best===null?'미응시':'미통과'}</p>{q.latest&&<p>최근 결정: {q.latest.action==='APPROVE'?'승인':'취소'} · {q.latest.actorName} · {q.latest.createdAt.toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})} KST<br/>{q.latest.reason}</p>}{q.history.length>0&&<details><summary>현재 버전 승인·취소 이력 ({q.history.length}건)</summary>{q.history.map(h=><p key={h.id}>{h.action==='APPROVE'?'승인':'취소'} · {h.actorName} · {h.createdAt.toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})} KST · 당시 최고 {h.scoreAtDecision}점 / {h.attemptsAtDecision}회<br/>{h.reason}</p>)}</details>}{(q.canApprove||q.canRevoke)?<form action={reviewQuiz} className="assessmentform"><input type="hidden" name="enrollmentId" value={e.id}/><input type="hidden" name="quizId" value={q.id}/><input type="hidden" name="version" value={q.version}/><input type="hidden" name="expected" value={q.latest?.id??0}/><input type="hidden" name="decision" value={q.canRevoke?'REVOKE':'APPROVE'}/><label>{q.canRevoke?'승인 취소 사유':'학교 기준에 따른 예외 승인 사유'}<textarea name="reason" required minLength={10} maxLength={2000} rows={2}/></label><button type="submit" className="smallbutton">{q.canRevoke?'예외 승인 취소':'관리자 예외 승인'}</button></form>:!q.rawPassed&&<p>예외 승인 조건: 전체 영상 이수, 전체 필수 실습 통과, 현재 버전 평가 응시.</p>}</section>)}</details></td><td>{r.complete?'충족':'미충족'}</td></tr>;})}</tbody></table></div><h2>실습 검토 · 학생 {students.length}명</h2><p>선택한 과목의 승인된 학생이 제출한 실습만 표시합니다. 학생 이름을 펼치면 제출 내용과 검토 버튼을 볼 수 있습니다. 철회된 과목의 제출 기록은 삭제하지 않습니다.</p>{error&&<p className="error">보완 요청 피드백 또는 제출물 변경 여부를 확인하세요. 새로고침 후 다시 검토해 주세요.</p>}{students.length===0&&<p>아직 제출된 실습이 없습니다.</p>}{students.map(([id,items])=>{
 const {name,studentNumber}=items[0].enrollment.user;
 const approved=items.filter(s=>s.status==='APPROVED').length;
 const pending=items.filter(s=>s.status==='PENDING').length;
 const revision=items.filter(s=>s.status==='REVISION').length;
 const allPassed=approved===items.length;
 return <details key={id} className="card quiz" open={items.some(s=>s.id===reviewed)||undefined}>
 <summary style={{cursor:'pointer',padding:'8px 0'}}><strong>{name}</strong> {studentNumber&&<span>({studentNumber})</span>}{' '}
 <strong style={{color:allPassed?'#166534':'#92400e'}}>{allPassed?'전체 통과':approved>0?'일부 통과':revision>0?'미통과':'검토 대기'}</strong>
 {' · '}통과 {approved}/{items.length}{pending>0&&` · 검토 대기 ${pending}건`}{revision>0&&` · 보완 요청 ${revision}건`}
 </summary>
 {items.map(s=><article id={`submission-${s.id}`} key={s.id} className="card quiz" style={{scrollMarginTop:100}}><h3>{s.enrollment.course.title} · {s.lab.title}</h3>{reviewed===s.id&&<p role="status" style={{background:"#e8f5ed",padding:12,color:"#14532d"}}>검토 결과가 저장되었습니다. 현재 상태: {{PENDING:"검토 대기",APPROVED:"통과",REVISION:"보완 요청"}[s.status]}</p>}<p>상태: {{PENDING:'검토 대기',APPROVED:'통과',REVISION:'보완 요청'}[s.status]} · 최종 변경 {s.updatedAt.toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})} KST</p><p className="preline">{s.content}</p>{s.file&&<p><a href={`/api/submission-files/${s.id}`}>첨부 내려받기 · {s.file.name}</a></p>}{s.url&&<a href={s.url} target="_blank" rel="noopener noreferrer">제출 증빙 확인 ↗</a>}<ReviewForm submissionId={s.id} updatedAt={s.updatedAt.toISOString()} status={s.status} feedback={s.feedback??''}/></article>)}</details>})}</main><PortalFooter/></>}
