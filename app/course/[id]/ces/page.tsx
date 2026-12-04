import Link from 'next/link';
import {redirect} from 'next/navigation';
import {requireUser} from '../../../../lib/auth';
import {db} from '../../../../lib/db';
import {PortalHeader,PortalFooter} from '../../../components/PortalChrome';
import {CES_COURSE,CES_VERSION} from '../../../../lib/ces-practice.mjs';
import bank from '../../../../lib/ces-bank.json';
import Practice from './Practice';
export const dynamic='force-dynamic';
export default async function Ces({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const user=await requireUser();
 if(id!==CES_COURSE)redirect('/classroom');
 const course=await db.course.findUnique({where:{id},select:{title:true,published:true}});
 if(!course||!course.published)redirect('/classroom');
 const admin=user.role==='ADMIN';
 const enrollment=admin?null:await db.enrollment.findFirst({where:{courseId:id,userId:user.id,status:'APPROVED'},select:{id:true}});
 if(!admin&&!enrollment)redirect('/classroom');
 const roster=admin?await db.enrollment.findMany({where:{courseId:id,status:'APPROVED',user:{role:'STUDENT'}},select:{user:{select:{name:true,studentNumber:true}},cesPracticeAnswers:{where:{version:CES_VERSION},select:{attemptId:true,questionId:true,correct:true,answeredAt:true},orderBy:{answeredAt:'asc'}}},orderBy:{user:{name:'asc'}}}):[];
 return <><PortalHeader active="classroom"/><main id="portal-content" className="portal-main">
 <section className="classhero"><div className="eyebrow">NHN CLOUD CERTIFICATION PRACTICE</div><h1>NHN Cloud Certified: Cloud Essentials</h1><p>디지털트윈 · 12월 4일 온라인 학습 · 자체 예상문제 60문항</p><p>실제 기출문제 또는 공식 인증시험이 아닙니다. 기존 Google Forms 평가와 별개의 반복 학습입니다.</p><Link className="smallbutton" href={'/course/'+id}>과정으로 돌아가기</Link></section>
 {admin?<><h2>학생별 실제 문제풀이 기록</h2><p>현재 문제 버전의 실제 응답만 집계합니다. 공식 평가 및 출석 판정과 별개입니다.</p><div className="tablewrap"><table><thead><tr><th>성명</th><th>학번</th><th>응시 시도</th><th>총 응답</th><th>서로 다른 문항</th><th>정답률</th><th>최초 응답 (KST)</th><th>마지막 응답 (KST)</th></tr></thead><tbody>{roster.map((r,i)=>{const a=r.cesPracticeAnswers;const fmt=(d:Date)=>d.toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});return <tr key={i}><td>{r.user.name}</td><td>{r.user.studentNumber??'-'}</td><td>{new Set(a.map(x=>x.attemptId)).size}</td><td>{a.length}</td><td>{new Set(a.map(x=>x.questionId)).size}/60</td><td>{a.length?Math.round(100*a.filter(x=>x.correct).length/a.length)+'%':'-'}</td><td>{a.length?fmt(a[0].answeredAt):'-'}</td><td>{a.length?fmt(a[a.length-1].answeredAt):'-'}</td></tr>})}</tbody></table></div><h2>문제 및 해설 미리보기</h2>{bank.map((q,i)=><details className="card" key={q.id}><summary>{i+1}. {q.question}</summary><ol>{q.options.map((o,j)=><li key={j}>{o}{q.correct.includes(j)?' (정답)':''}</li>)}</ol><p>{q.explanation}</p><a href={q.source} target="_blank" rel="noreferrer">관련 공식 문서</a></details>)}</>:<Practice questions={bank.map(q=>({id:q.id,topic:q.topic,question:q.question,options:q.options,count:q.correct.length}))}/>}
 </main><PortalFooter/></>;
}
