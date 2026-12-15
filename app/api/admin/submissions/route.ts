import {currentUser} from '../../../../lib/auth';
import {db} from '../../../../lib/db';
import {planExport, safeName} from '../../../../lib/submission-export.mjs';
import {zipChunks} from '../../../../lib/zip-stream.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const user = await currentUser();
  if (user?.role !== 'ADMIN') return new Response(null, {status:403});
  const ids = new URL(request.url).searchParams.getAll('course');
  if (ids.length !== 1 || !ids[0].trim()) {
    return new Response('과목을 하나 선택하세요.', {status:400});
  }
  const courseId = ids[0];
  const students = {courseId, status:'APPROVED' as const, user:{role:'STUDENT' as const}};
  const course = await db.course.findUnique({
    where:{id:courseId},
    select:{
      title:true,
      labs:{select:{id:true, title:true}, orderBy:[{position:'asc'}, {id:'asc'}]},
      enrollments:{
        where:students,
        orderBy:[{user:{name:'asc'}}, {id:'asc'}],
        select:{
          user:{select:{name:true, studentNumber:true}},
          submissions:{
            where:{lab:{courseId}},
            select:{
              id:true, labId:true, status:true, updatedAt:true, url:true, content:true,
              feedback:true, file:{select:{name:true}}
            }
          }
        }
      }
    }
  });
  if (!course) return new Response('과목을 찾을 수 없습니다.', {status:404});
  const {reports, files} = planExport(course);

  // Fetch blobs on demand. Don't hold a transaction open while the client downloads.
  async function* entries() {
    yield* reports;
    for (const file of files) {
      request.signal.throwIfAborted();
      const attachment = await db.submissionFile.findFirstOrThrow({
        where:{
          submissionId:file.id, name:file.name,
          submission:{updatedAt:file.updatedAt, enrollment:students, lab:{courseId}}
        },
        select:{data:true}
      });
      yield {path:file.path, data:attachment.data};
    }
  }
  const chunks = zipChunks(entries());
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await chunks.next();
      if (next.done) controller.close();
      else controller.enqueue(next.value);
    },
    async cancel() { await chunks.return(undefined); }
  });
  const filename = encodeURIComponent(safeName(course.title) + '_산출물.zip')
    .replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16));
  return new Response(body, {headers:{
    'Content-Type':'application/zip',
    'Content-Disposition':`attachment; filename="submissions.zip"; filename*=UTF-8''${filename}`,
    'Cache-Control':'private, no-store',
    'X-Content-Type-Options':'nosniff'
  }});
}
