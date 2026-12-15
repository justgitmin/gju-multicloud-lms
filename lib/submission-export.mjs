import {csvCell} from './assessment.mjs';

export function safeName(name) {
  const clean = String(name ?? '').normalize('NFC')
    .replace(/[\x00-\x1f\x7f<>:"/\\|?*\u202a-\u202e\u2066-\u2069]/g, '_')
    .replace(/^[. ]+|[. ]+$/g, '')
    .replace(/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?=\.|$)/i, '_$1');
  const chars = Array.from(clean);
  return chars.length > 48 ? chars.slice(0,35).join('') + '_' + chars.slice(-12).join('') : clean || '자료';
}

const status = {PENDING:'검토 대기', APPROVED:'통과', REVISION:'보완 요청'};
const number = i => String(i + 1).padStart(3, '0');
const csv = rows => Buffer.from('\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n');

export function planExport(course) {
  const header = ['과목','이름','학번','과제','제출 여부','검토 상태','최종 변경(KST)',
    '첨부 원본명','ZIP 내 경로','제출 링크','제출 내용','피드백'];
  const all = [header], followUp = [header], files = [];
  for (const [i, enrollment] of course.enrollments.entries()) {
    const {name, studentNumber} = enrollment.user;
    const folder = '01_학생별산출물/' + number(i) + '_' + safeName(name) + '/';
    const byLab = new Map(enrollment.submissions.map(s => [s.labId, s]));
    for (const [j, lab] of course.labs.entries()) {
      const s = byLab.get(lab.id);
      const path = s?.file ? folder + number(j) + '_' + safeName(s.file.name) : '';
      if (path) files.push({path, id:s.id, updatedAt:s.updatedAt, name:s.file.name});
      // Reviewing a submission also changes updatedAt. It is not a receipt time.
      const changed = s ? new Date(s.updatedAt.getTime() + 9*3600000)
        .toISOString().slice(0,19).replace('T',' ') : '';
      const row = [course.title, name, studentNumber, lab.title, s ? '제출' : '미제출',
        s ? status[s.status] : '', changed, s?.file?.name, path, s?.url, s?.content, s?.feedback];
      all.push(row);
      if (!s || s.status === 'REVISION') followUp.push(row);
    }
  }
  return {
    files,
    reports: [
      {path:'02_산출물_제출현황.csv', data:csv(all)},
      {path:'03_미제출_및_보완현황.csv', data:csv(followUp)}
    ]
  };
}
