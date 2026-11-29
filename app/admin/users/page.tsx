import Link from 'next/link';
import type {Prisma} from '@prisma/client';
import {PortalHeader,PortalFooter} from '../../components/PortalChrome';
import {requireAdmin} from '../../../lib/auth';
import {db} from '../../../lib/db';
import {assignCourses,revokeCourse,rejectPendingCourse} from './assignment';
import ResetPassword from './ResetPassword';
export const dynamic='force-dynamic';

const filters:Record<string,Prisma.UserWhereInput>={
 all:{},
 waiting:{enrollments:{none:{status:'APPROVED'}},OR:[{enrollments:{none:{}}},{enrollments:{some:{status:'PENDING'}}}]},
 approved:{enrollments:{some:{status:'APPROVED'}}},
 unassigned:{enrollments:{some:{status:'REJECTED'},none:{status:{in:['APPROVED','PENDING']}}}}
};
const labels:Record<string,string>={all:'전체 학생',waiting:'승인 대기',approved:'수강 승인',unassigned:'과목 미배정'};
const PAGE_SIZE=25;
export default async function Users({searchParams}:{searchParams:Promise<{q?:string;assignment?:string;state?:string;page?:string}>}){
 await requireAdmin();
 const params=await searchParams;
 const search=(typeof params.q==='string'?params.q:'').trim().slice(0,100);
 const state=typeof params.state==='string'&&Object.hasOwn(filters,params.state)?params.state:'all';
 const requestedPage=Number(params.page);
 const where:Prisma.UserWhereInput={role:'STUDENT',...(search?{OR:[{name:{contains:search,mode:'insensitive'}},{email:{contains:search,mode:'insensitive'}},{studentNumber:{contains:search,mode:'insensitive'}}]}:{})};
 const [counts,courses]=await Promise.all([
  Promise.all(Object.keys(filters).map(async key=>[key,await db.user.count({where:{AND:[where,filters[key]]}})] as const)),
  db.course.findMany({select:{id:true,title:true,published:true},orderBy:{title:'asc'}})
 ]);
 const totals=Object.fromEntries(counts);
 const pages=Math.max(1,Math.ceil(totals[state]/PAGE_SIZE));
 const page=Number.isSafeInteger(requestedPage)&&requestedPage>0?Math.min(requestedPage,pages):1;
 const users=await db.user.findMany({
  where:{AND:[where,filters[state]]},
  select:{id:true,name:true,email:true,studentNumber:true,createdAt:true,mustChangePassword:true,temporaryPasswordExpiresAt:true,enrollments:{select:{courseId:true,status:true}}},
  orderBy:[{createdAt:'desc'},{id:'desc'}],skip:(page-1)*PAGE_SIZE,take:PAGE_SIZE
 });
 const href=(nextState:string,nextPage=1)=>'/admin/users?'+new URLSearchParams({state:nextState,q:search,page:String(nextPage)});
 const assignment=params.assignment;
 const courseById=new Map(courses.map(c=>[c.id,c]));
 return <><PortalHeader active="users"/><main id="portal-content" className="portal-main">
 <section className="classhero"><div className="eyebrow">STUDENT MANAGEMENT</div><h1>수강생 관리</h1><p>회원가입을 완료한 모든 학생을 확인합니다. 별도 수강신청 없이 과목을 선택하고 승인하면 바로 수강 권한이 부여됩니다.</p></section>
 <section className="cards" aria-label="학생 상태별 조회">
 {Object.keys(filters).map(key=><Link key={key} href={href(key)} className="card" aria-current={state===key?'page':undefined} style={{textDecoration:'none',border:state===key?'2px solid #166534':undefined}}><div>{labels[key]}</div><h2>{totals[key]}명</h2></Link>)}
 </section>
 <form method="get" className="assessmentform"><input type="hidden" name="state" value={state}/><label>이름·이메일·학번 검색<input type="search" name="q" defaultValue={search} maxLength={100}/></label><button className="smallbutton">검색</button></form>
 {assignment==='saved'&&<p role="status">회원 수강 승인 및 과정 배정이 저장되었습니다.</p>}
 {assignment==='revoked'&&<p role="status">선택한 과정의 수강 승인을 철회했습니다. 학습 기록은 보존됩니다.</p>}
 {assignment==='rejected'&&<p role="status">선택한 대기 과정의 신청을 반려했습니다.</p>}
 {assignment==='invalid'&&<p role="alert">학생과 선택한 과정의 현재 상태를 확인하세요. 승인할 과정은 1개 이상 선택해야 합니다.</p>}
 {assignment==='error'&&<p role="alert">변경을 저장하지 못했습니다. 새로고침 후 다시 시도하세요.</p>}
 <p>검색 조건 기준 {totals[state]}명 · {page}/{pages} 페이지 · 최근 가입 순</p>
 {!courses.some(c=>c.published)&&<p role="alert">공개된 교육과정이 없습니다. 과정을 공개한 후 배정하세요.</p>}
 <div className="tablewrap"><table><thead><tr><th>학생 / 가입일</th><th>이메일</th><th>가입·수강 상태</th><th>과목 및 처리</th></tr></thead><tbody>
 {users.map(u=>{
  const approved=u.enrollments.filter(e=>e.status==='APPROVED');
  const pending=u.enrollments.filter(e=>e.status==='PENDING');
  const rejected=u.enrollments.filter(e=>e.status==='REJECTED');
  const publishedApproved=approved.filter(e=>courseById.get(e.courseId)?.published);
  const status=approved.length?(publishedApproved.length?'수강 가능':'수강 승인 · 비공개 과정'):pending.length||!rejected.length?'가입 완료 · 승인 대기':'과목 미배정 · 반려/철회 이력';
  const available=courses.filter(c=>c.published&&!approved.some(e=>e.courseId===c.id));
  return <tr key={u.id}><td><b>{u.name}</b><br/>{u.studentNumber??'학번 미등록'}<br/><small>{u.createdAt.toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})}</small></td><td>{u.email}</td><td><b>{status}</b><br/><small>{u.mustChangePassword?(u.temporaryPasswordExpiresAt&&u.temporaryPasswordExpiresAt>new Date()?'임시 비밀번호 · 변경 필요':'임시 비밀번호 만료 · 재발급 필요'):'본인 비밀번호 사용'}</small></td><td>
  {approved.length>0?<div>{approved.map(e=><span className="status" style={{display:'inline-block',margin:3}} key={e.courseId}>{courseById.get(e.courseId)?.title??e.courseId}{courseById.get(e.courseId)?.published?'':' · 비공개'}</span>)}</div>:<p>현재 승인된 과목 없음</p>}
  {pending.length>0&&<p>기존 승인 대기: {pending.map(e=>courseById.get(e.courseId)?.title??e.courseId).join(', ')}</p>}
  <details open={approved.length===0||undefined}><summary>{approved.length?'과목 추가·변경':'과목 선택 및 승인'}</summary>
  <form action={assignCourses} className="assessmentform">
  <input type="hidden" name="userId" value={u.id}/><input type="hidden" name="q" value={search}/><input type="hidden" name="state" value={state}/><input type="hidden" name="page" value={page}/>
  {courses.filter(c=>c.published).map(course=>{const current=u.enrollments.find(e=>e.courseId===course.id)?.status;return <label key={course.id} className="check"><input type="checkbox" name="courseId" value={course.id} disabled={current==='APPROVED'} defaultChecked={current==='APPROVED'}/>{course.title}{current==='APPROVED'?' · 승인됨':current==='PENDING'?' · 승인 대기':current==='REJECTED'?' · 이전 반려/철회':''}</label>;})}
  <button className="smallbutton" disabled={!available.length}>{approved.length?'선택 과목 추가 승인':'회원 승인 및 과목 배정'}</button>
  </form>
  {approved.length>0&&<form action={revokeCourse} className="assessmentform"><input type="hidden" name="userId" value={u.id}/><input type="hidden" name="q" value={search}/><input type="hidden" name="state" value={state}/><input type="hidden" name="page" value={page}/><label>철회할 승인 과정<select name="courseId" defaultValue="" required><option value="" disabled>과정 선택</option>{approved.map(e=><option key={e.courseId} value={e.courseId}>{courseById.get(e.courseId)?.title??e.courseId}</option>)}</select></label><button className="smallbutton">선택 과정 승인 철회</button></form>}
  {pending.length>0&&<form action={rejectPendingCourse} className="assessmentform"><input type="hidden" name="userId" value={u.id}/><input type="hidden" name="q" value={search}/><input type="hidden" name="state" value={state}/><input type="hidden" name="page" value={page}/><label>반려할 기존 대기 과정<select name="courseId" defaultValue="" required><option value="" disabled>과정 선택</option>{pending.map(e=><option key={e.courseId} value={e.courseId}>{courseById.get(e.courseId)?.title??e.courseId}</option>)}</select></label><button className="smallbutton">선택 과정 반려</button></form>}
  </details><ResetPassword id={u.id} name={u.name} email={u.email}/></td></tr>;
 })}
 </tbody></table>{!users.length&&<p>해당 상태의 학생이 없습니다.</p>}</div>
 <nav aria-label="페이지 이동" style={{display:'flex',gap:12,alignItems:'center',marginTop:16}}>{page>1&&<Link className="smallbutton" href={href(state,page-1)}>이전</Link>}<span>{page} / {pages}</span>{page<pages&&<Link className="smallbutton" href={href(state,page+1)}>다음</Link>}</nav>
 <p>수강 승인은 과정별로 관리됩니다. 과정 철회 시 기존 진도·제출물은 삭제하지 않습니다.</p>
 </main><PortalFooter/></>;
}
