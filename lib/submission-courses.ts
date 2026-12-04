export const submissionCourses: ReadonlySet<string> = new Set(["gju-cloud-native-2026","gju-digital-twin-2026","gju-mlops-2026"]);
export const fileExtensions = ['pdf','zip','ipynb','docx','xlsx','hwp','hwpx','png','jpg','jpeg'];
export const maxSubmissionBytes = 10 * 1024 * 1024;

export const cloudNativeArtifactId = 'gju-cloud-native-2026-artifact';
export const digitalTwinArtifactId = 'gju-digital-twin-2026-artifact';
export function isPdfOnlyArtifact(courseId:string,labId:string){return (courseId==='gju-cloud-native-2026'&&labId===cloudNativeArtifactId)||(courseId==='gju-digital-twin-2026'&&labId===digitalTwinArtifactId);}
export function pdfArtifactFilename(courseId:string){return courseId==='gju-digital-twin-2026'?'디지털트윈_인프라실습_학번_이름.pdf':'클라우드네이티브_인프라실습_학번_이름.pdf';}
export function hasPdfHeader(data:Uint8Array){return data.length>=5&&data[0]===37&&data[1]===80&&data[2]===68&&data[3]===70&&data[4]===45;}
