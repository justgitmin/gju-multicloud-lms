export type AttendanceWindow={dayStart:Date;start:Date;end:Date};
export type AttendanceEvent={kind:string;eventAt:Date};
export function attendanceWindow(day:unknown):AttendanceWindow|null;
export function attendanceStatus<T extends AttendanceEvent>(events:T[],window:AttendanceWindow):{logins:T[];recognized:T[];manual:T[];status:'출석'|'시간 외 로그인'|'미확인'};

export type CompletionEvidence={total:number;completed:number;lastCompletedAt:Date|null};
export function flexibleAttendanceDay(courseId:unknown,day:unknown):boolean;
export function attendanceRecognition<T extends AttendanceEvent>(events:T[],window:AttendanceWindow,flexible:boolean,completion?:CompletionEvidence):ReturnType<typeof attendanceStatus<T>>&{activity:T[];basis:'시간 내 로그인'|'당일 로그인'|'당일 학습 접속'|'전체 영상 이수'|null;accepted:boolean;recognition:'출석'|'출석 인정'|'시간 외 로그인'|'미확인'};
