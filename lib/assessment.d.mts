export function grade(answers:unknown,key:unknown):number;
export function completion(input:{approved:boolean,lessons:number,completedLessons:number,labs:number,approvedLabs:number,quizzes:number,passedQuizzes:number}):boolean;
export function safeUrl(value:string):string|null;
export function csvCell(value:unknown):string;
export function canTakeQuiz(input:{lessons:number,completedLessons:number}):boolean;

export type QuizDecisionLike={id:number;quizId:string;version:number;action:'APPROVE'|'REVOKE'};
export function quizEvaluation<T extends QuizDecisionLike>(quiz:{id:string;version:number},attempts:{quizId:string;version:number;score:number}[],decisions?:T[],eligible?:boolean):{attemptCount:number;best:number|null;rawPassed:boolean;exception:boolean;passed:boolean;latest:T|null;history:T[];canApprove:boolean;canRevoke:boolean};
