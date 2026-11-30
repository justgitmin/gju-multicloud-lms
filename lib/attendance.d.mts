export type AttendanceWindow={dayStart:Date;start:Date;end:Date};
export type AttendanceEvent={kind:string;eventAt:Date};
export function attendanceWindow(day:unknown):AttendanceWindow|null;
export function attendanceStatus<T extends AttendanceEvent>(events:T[],window:AttendanceWindow):{logins:T[];recognized:T[];manual:T[];status:'출석'|'시간 외 로그인'|'미확인'};
