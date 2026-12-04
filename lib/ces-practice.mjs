export const CES_COURSE='gju-digital-twin-2026';
export const CES_VERSION=1;
export function gradePractice(question,selected){
 if(!Array.isArray(selected)||selected.length!==question.correct.length||new Set(selected).size!==selected.length||selected.some(i=>!Number.isInteger(i)||i<0||i>=question.options.length))return null;
 return selected.every(i=>question.correct.includes(i));
}
