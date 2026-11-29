import {db} from './db';
import {completion,quizEvaluation} from './assessment.mjs';
export async function results(enrollmentId:string){
 const e=await db.enrollment.findUniqueOrThrow({where:{id:enrollmentId},include:{course:{include:{lessons:true,labs:true,quizzes:{select:{id:true,title:true,version:true},orderBy:{id:'asc'}}}},progress:true,submissions:true,attempts:{select:{quizId:true,version:true,score:true}},quizDecisions:true}});
 const completedLessons=e.course.lessons.filter(l=>e.progress.some(p=>p.lessonId===l.id&&p.version===l.version&&p.completedAt)).length;
 const approvedLabs=e.course.labs.filter(l=>e.submissions.some(s=>s.labId===l.id&&s.status==='APPROVED')).length;
 const eligible=e.status==='APPROVED'&&e.course.lessons.length>0&&e.course.labs.length>0&&completedLessons===e.course.lessons.length&&approvedLabs===e.course.labs.length;
 const evaluations=e.course.quizzes.map(q=>({...q,...quizEvaluation(q,e.attempts,e.quizDecisions,eligible)}));
 const counts={approved:e.status==='APPROVED',lessons:e.course.lessons.length,completedLessons,labs:e.course.labs.length,approvedLabs,quizzes:e.course.quizzes.length,passedQuizzes:evaluations.filter(q=>q.passed).length};
 return {...counts,evaluations,rawPassedQuizzes:evaluations.filter(q=>q.rawPassed).length,exceptionQuizzes:evaluations.filter(q=>q.exception).length,complete:completion(counts)};
}
