export function grade(answers,key){
 if(!Array.isArray(key)||key.length===0||!Array.isArray(answers)||answers.length!==key.length||answers.some(a=>!Number.isInteger(a)||a<0||a>3))throw new Error('INVALID_ANSWERS');
 return Math.round(answers.filter((a,i)=>a===key[i]).length/key.length*100);
}
export function completion({approved,lessons,completedLessons,labs,approvedLabs,quizzes,passedQuizzes}){
 return approved&&lessons>0&&labs>0&&quizzes>0&&completedLessons===lessons&&approvedLabs===labs&&passedQuizzes===quizzes;
}
export function safeUrl(value){if(!value)return null;try{const u=new URL(value);if(!['https:','http:'].includes(u.protocol)||u.username||u.password||value.length>2000)throw 0;return u.href;}catch{throw new Error('INVALID_URL');}}
export function csvCell(value){let text=String(value??'');if(/^[\s]*[=+@-]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';}

export function canTakeQuiz({lessons,completedLessons}){
 return lessons>0&&completedLessons===lessons;
}

export function quizEvaluation(quiz,attempts,decisions=[],eligible=false){
 const current=attempts.filter(a=>a.quizId===quiz.id&&a.version===quiz.version);
 const best=current.length?Math.max(...current.map(a=>a.score)):null;
 const history=decisions.filter(d=>d.quizId===quiz.id&&d.version===quiz.version).sort((a,b)=>b.id-a.id);
 const latest=history[0]??null;
 const rawPassed=best!==null&&best>=70;
 const exception=!rawPassed&&best!==null&&eligible&&latest?.action==='APPROVE';
 return {attemptCount:current.length,best,rawPassed,exception,passed:rawPassed||exception,latest,history,canApprove:eligible&&best!==null&&!rawPassed&&latest?.action!=='APPROVE',canRevoke:latest?.action==='APPROVE'};
}
