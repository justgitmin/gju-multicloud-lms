import test from 'node:test';import assert from 'node:assert/strict';import {attendanceWindow,attendanceStatus} from '../lib/attendance.mjs';
test('KST 17:00 inclusive, midnight exclusive, no manual or learning auto-credit',()=>{
 const w=attendanceWindow('2026-11-11');
 assert.equal(w.start.toISOString(),'2026-11-11T08:00:00.000Z');
 assert.equal(w.end.toISOString(),'2026-11-11T15:00:00.000Z');
 const e=(kind,t)=>({kind,eventAt:new Date(t)});
 const events=[e('LOGIN','2026-11-11T07:59:59.999Z'),e('LOGIN','2026-11-11T08:00:00Z'),e('LOGIN','2026-11-11T14:59:59.999Z'),e('LOGIN','2026-11-11T15:00:00Z'),e('MANUAL_ATTENDANCE','2026-11-11T08:30:00Z'),e('LEARNING_ACTIVITY','2026-11-11T09:00:00Z')];
 const r=attendanceStatus(events,w);assert.equal(r.status,'출석');assert.equal(r.recognized.length,2);assert.equal(r.logins.length,3);assert.equal(r.manual.length,1);
 assert.equal(attendanceStatus([events[0]],w).status,'시간 외 로그인');
 assert.equal(attendanceStatus(events.slice(4),w).status,'미확인');
 assert.equal(attendanceStatus([],w).status,'미확인');
 assert.equal(attendanceWindow('2026-02-30'),null);assert.equal(attendanceWindow('bad'),null);
});
