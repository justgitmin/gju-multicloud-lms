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
