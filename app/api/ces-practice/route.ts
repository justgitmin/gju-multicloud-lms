import {currentUser,allowAttempt} from '../../../lib/auth';
import {db} from '../../../lib/db';
import bank from '../../../lib/ces-bank.json';
import {CES_COURSE,CES_VERSION,gradePractice} from '../../../lib/ces-practice.mjs';
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(request:Request){
 const user=await currentUser();
 if(!user||user.role!=='STUDENT')return json({error:'수강생 로그인이 필요합니다.'},403);
 const origin=request.headers.get('origin');
 const allowed=process.env.APP_ORIGIN||new URL(request.url).origin;
 if(origin!==allowed)return json({error:'요청 출처를 확인하세요.'},403);
 const enrollment=await db.enrollment.findFirst({where:{userId:user.id,courseId:CES_COURSE,status:'APPROVED',course:{published:true}},select:{id:true}});
 if(!enrollment)return json({error:'디지털트윈 수강 승인이 필요합니다.'},403);
 let data;try{data=await request.json();}catch{return json({error:'잘못된 요청입니다.'},400);}
 if(!data||typeof data.attemptId!=='string'||!/^[a-f0-9-]{36}$/.test(data.attemptId)||typeof data.questionId!=='string')return json({error:'잘못된 응시 정보입니다.'},400);
 const q=bank.find(q=>q.id===data.questionId);if(!q)return json({error:'문제를 찾을 수 없습니다.'},404);
 const correct=gradePractice(q,data.selected);if(correct===null)return json({error:'정답 개수에 맞춰 선택해 주세요.'},400);
 if(!await allowAttempt('ces-practice',enrollment.id,240))return json({error:'요청이 많습니다. 잠시 후 다시 시도하세요.'},429);
 const key={enrollmentId:enrollment.id,version:CES_VERSION,attemptId:data.attemptId,questionId:q.id};
 await db.cesPracticeAnswer.createMany({data:[{...key,selected:data.selected,correct}],skipDuplicates:true});
 const saved=await db.cesPracticeAnswer.findUniqueOrThrow({where:{enrollmentId_version_attemptId_questionId:key}});
 return json({selected:saved.selected,correct:saved.correct,answer:q.correct,explanation:q.explanation,source:q.source});
}
