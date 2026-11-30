// Login timestamps are actual server events; no video or assessment state is consulted.
export function attendanceWindow(day){
 if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))return null;
 const utcMidnight=new Date(day+'T00:00:00Z');
 if(!Number.isFinite(utcMidnight.getTime())||utcMidnight.toISOString().slice(0,10)!==day)return null;
 const dayStart=new Date(day+'T00:00:00+09:00');
 const start=new Date(day+'T17:00:00+09:00');
 const end=new Date(dayStart.getTime()+86400000);
 return {dayStart,start,end};
}
export function attendanceStatus(events,window){
 const logins=events.filter(e=>e.kind==='LOGIN'&&e.eventAt>=window.dayStart&&e.eventAt<window.end).sort((a,b)=>a.eventAt.getTime()-b.eventAt.getTime());
 const recognized=logins.filter(e=>e.eventAt>=window.start);
 const manual=events.filter(e=>e.kind==='MANUAL_ATTENDANCE'&&e.eventAt>=window.dayStart&&e.eventAt<window.end).sort((a,b)=>a.eventAt.getTime()-b.eventAt.getTime());
 return {logins,recognized,manual,status:recognized.length?'출석':logins.length?'시간 외 로그인':'미확인'};
}

// Operator-requested alternative recognition for these two historical asynchronous sessions only.
// Evidence is read, never backdated or rewritten. An alternative recognition is not a login.
export function flexibleAttendanceDay(courseId,day){
 return courseId==='gju-multicloud-2026'&&['2026-11-11','2026-11-13'].includes(day);
}
export function attendanceRecognition(events,window,flexible,completion){
 const actual=attendanceStatus(events,window);
 const activity=events.filter(e=>e.kind==='LEARNING_ACTIVITY'&&e.eventAt>=window.dayStart&&e.eventAt<window.end).sort((a,b)=>a.eventAt.getTime()-b.eventAt.getTime());
 const basis=actual.recognized.length?'시간 내 로그인':flexible&&actual.logins.length?'당일 로그인':flexible&&activity.length?'당일 학습 접속':flexible&&completion?.total===16&&completion.completed===16?'전체 영상 이수':null;
 return {...actual,activity,basis,accepted:basis!==null,recognition:basis?(basis==='시간 내 로그인'?'출석':'출석 인정'):actual.status};
}
