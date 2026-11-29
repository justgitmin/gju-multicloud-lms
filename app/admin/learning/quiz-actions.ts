'use server';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {requireAdmin} from '../../../lib/auth';
import {db} from '../../../lib/db';
import {quizEvaluation} from '../../../lib/assessment.mjs';
export async function reviewQuiz(form:FormData){
 const admin=await requireAdmin();
 const get=(key:string)=>String(form.get(key)??'');
 const enrollmentId=get('enrollmentId'),quizId=get('quizId'),decision=get('decision'),reason=get('reason').trim(),expected=get('expected'),version=Number(get('version'));
 const enrollment=await db.enrollment.findUnique({where:{id:enrollmentId},select:{courseId:true}});
 const base=enrollment?'/admin/learning?course='+encodeURIComponent(enrollment.courseId):'/admin/learning';
 const target=(status:string)=>base+(base.includes('?')?'&':'?')+'quizStatus='+status+(enrollment?'&expanded='+encodeURIComponent(enrollmentId)+'#evaluation-'+encodeURIComponent(enrollmentId):'');
 if(!enrollment||(decision!=='APPROVE'&&decision!=='REVOKE')||reason.length<10||reason.length>2000||!/^\d+$/.test(expected)||!Number.isSafeInteger(version)||version<1)redirect(target('invalid'));
 let success=false;
 try{
 await db.$transaction(async tx=>{
  const e=await tx.enrollment.findUnique({where:{id:enrollmentId},include:{user:{select:{role:true}},course:{include:{lessons:true,labs:true,quizzes:{select:{id:true,version:true}}}},progress:true,submissions:true,attempts:{select:{quizId:true,version:true,score:true}},quizDecisions:true}});
  const quiz=e?.course.quizzes.find(q=>q.id===quizId&&q.version===version);
  if(!e||e.status!=='APPROVED'||e.user.role!=='STUDENT'||!quiz)throw Error('INVALID_SCOPE');
  const eligible=e.course.lessons.length>0&&e.course.labs.length>0&&e.course.lessons.every(l=>e.progress.some(p=>p.lessonId===l.id&&p.version===l.version&&p.completedAt))&&e.course.labs.every(l=>e.submissions.some(s=>s.labId===l.id&&s.status==='APPROVED'));
  const result=quizEvaluation(quiz,e.attempts,e.quizDecisions,eligible);
  if(String(result.latest?.id??0)!==expected||!(decision==='APPROVE'?result.canApprove:result.canRevoke)||result.best===null)throw Error('INELIGIBLE_OR_STALE');
  await tx.quizDecision.create({data:{enrollmentId,quizId,version,action:decision,reason,actorId:admin.id,actorName:admin.name,scoreAtDecision:result.best,attemptsAtDecision:result.attemptCount}});
 },{isolationLevel:'Serializable'});
 success=true;
 }catch{ /* stale, ineligible or concurrent review: reload without changing scores */ }
 if(success){revalidatePath('/admin/learning');revalidatePath('/classroom');revalidatePath('/mypage');revalidatePath('/course/'+enrollment.courseId);}
 redirect(target(success?'saved':'failed'));
}
