'use server';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {requireAdmin} from '../../../lib/auth';
import {db} from '../../../lib/db';

function queryFor(form:FormData){
 const state=String(form.get('state')??'all');
 return new URLSearchParams({q:String(form.get('q')??'').slice(0,100),state:['all','waiting','approved','unassigned'].includes(state)?state:'all',page:String(form.get('page')??'1').slice(0,12)});
}
function finish(query:URLSearchParams,status:string):never{
 revalidatePath('/admin/users');
 revalidatePath('/admin');
 revalidatePath('/admin/learning');
 revalidatePath('/classroom');
 revalidatePath('/mypage');
 revalidatePath('/course/[id]','page');
 query.set('assignment',status);
 redirect('/admin/users?'+query);
}
export async function assignCourses(form:FormData){
 const admin=await requireAdmin();
 const userId=String(form.get('userId')??'');
 const courseIds=[...new Set(form.getAll('courseId').filter((v):v is string=>typeof v==='string'&&v.length>0&&v.length<=128))];
 const query=queryFor(form);
 if(!userId||!courseIds.length||courseIds.length>100||form.getAll('courseId').some(v=>typeof v!=='string'||!v||v.length>128))finish(query,'invalid');
 let saved=false;
 try{
  saved=await db.$transaction(async tx=>{
   const [student,courses]=await Promise.all([
    tx.user.findFirst({where:{id:userId,role:'STUDENT'},select:{id:true}}),
    tx.course.findMany({where:{id:{in:courseIds},published:true},select:{id:true}})
   ]);
   if(!student||courses.length!==courseIds.length)return false;
   for(const {id:courseId} of courses){
    await tx.enrollment.upsert({where:{userId_courseId:{userId,courseId}},create:{userId,courseId,status:'APPROVED'},update:{status:'APPROVED'}});
    await tx.accountAudit.create({data:{actorId:admin.id,targetUserId:userId,event:'COURSE_APPROVED:'+courseId}});
   }
   return true;
  });
 }catch{finish(query,'error');}
 finish(query,saved?'saved':'invalid');
}

async function changeCourse(form:FormData,from:'APPROVED'|'PENDING'){
 const admin=await requireAdmin();
 const userId=String(form.get('userId')??'');
 const courseId=String(form.get('courseId')??'');
 const query=queryFor(form);
 let changed=false;
 try{
  changed=await db.$transaction(async tx=>{
   const result=await tx.enrollment.updateMany({where:{userId,courseId,status:from,user:{role:'STUDENT'}},data:{status:'REJECTED'}});
   if(result.count!==1)return false;
   await tx.accountAudit.create({data:{actorId:admin.id,targetUserId:userId,event:(from==='APPROVED'?'COURSE_REVOKED:':'COURSE_REJECTED:')+courseId}});
   return true;
  });
 }catch{finish(query,'error');}
 finish(query,changed?(from==='APPROVED'?'revoked':'rejected'):'invalid');
}
export async function revokeCourse(form:FormData){await changeCourse(form,'APPROVED');}
export async function rejectPendingCourse(form:FormData){await changeCourse(form,'PENDING');}
