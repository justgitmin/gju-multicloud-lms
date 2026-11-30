import test from 'node:test';import assert from 'node:assert/strict';import {attendanceWindow,attendanceStatus,attendanceRecognition,flexibleAttendanceDay} from '../lib/attendance.mjs';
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

test('flexible recognition preserves actual evidence and applies only to the two designated sessions',()=>{
 const w=attendanceWindow('2026-11-11'),early={kind:'LOGIN',eventAt:new Date('2026-11-11T01:00:00Z')},activity={kind:'LEARNING_ACTIVITY',eventAt:new Date('2026-11-11T03:00:00Z')};
 const complete={total:16,completed:16,lastCompletedAt:new Date('2026-11-16T00:00:00Z')};
 assert.equal(flexibleAttendanceDay('gju-multicloud-2026','2026-11-11'),true);
 assert.equal(flexibleAttendanceDay('gju-multicloud-2026','2026-11-13'),true);
 assert.equal(flexibleAttendanceDay('gju-multicloud-2026','2026-11-12'),false);
 assert.equal(flexibleAttendanceDay('gju-digital-twin-2026','2026-11-11'),false);
 const r=attendanceRecognition([early],w,true,complete);
 assert.equal(r.basis,'당일 로그인');assert.equal(r.recognition,'출석 인정');assert.equal(r.recognized.length,0);assert.equal(r.logins[0].eventAt.toISOString(),'2026-11-11T01:00:00.000Z');
 assert.equal(attendanceRecognition([activity],w,true,complete).basis,'당일 학습 접속');
 const replacement=attendanceRecognition([],w,true,complete);assert.equal(replacement.basis,'전체 영상 이수');assert.equal(replacement.logins.length,0);
 assert.equal(attendanceRecognition([],w,false,complete).accepted,false);
 assert.equal(attendanceRecognition([],w,true,{...complete,completed:15}).accepted,false);
 assert.equal(attendanceRecognition([{kind:'MANUAL_ATTENDANCE',eventAt:early.eventAt}],w,true).accepted,false);
});
