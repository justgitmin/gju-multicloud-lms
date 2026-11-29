import Link from 'next/link';
import styles from '../classroom/journey.module.css';

type Lesson={id:string;title:string;position:number;videoKey:string|null};
const tracks=[{id:'nhn',title:'NHN Cloud'},{id:'aws',title:'AWS'},{id:'other',title:'추가 학습'}] as const;
export function previewTracks(lessons:Lesson[]){
 return tracks.map(t=>({...t,lessons:lessons.filter(l=>t.id==='other'?!/^(nhn|aws)-/.test(l.id):l.id.startsWith(t.id+'-'))})).filter(t=>t.lessons.length>0);
}
export default function AdminVideoPreview({courseId,lessons,track}:{courseId:string;lessons:Lesson[];track?:string}){
 const groups=previewTracks(lessons);
 const selected=groups.find(g=>g.id===track);
 const href='/course/'+encodeURIComponent(courseId);
 return <section className={styles.dashboard} aria-label="학습 영상 · 관리자 미리보기">
 <div className={styles.sectionTitle}><h2>학습 영상 · 관리자 미리보기</h2><span>자유 재생 · 진도 기록 없음</span></div>
 <p>클라우드별 영상 목록을 선택하여 차시별 교육 화면을 확인하세요.</p>
 {groups.length>1&&<nav aria-label="클라우드 선택" style={{display:'flex',gap:8,flexWrap:'wrap',margin:'12px 0'}}>{[{id:'',title:'전체 강의'},...groups].map(g=><Link key={g.id||'all'} className="smallbutton" aria-current={(selected?.id??'')===g.id?'page':undefined} style={(selected?.id??'')===g.id?{background:'#166534',color:'#fff'}:undefined} href={href+(g.id?'?track='+g.id:'')}>{g.title}</Link>)}</nav>}
 {(!selected?groups:[selected]).map(g=><section key={g.id} className={styles.track} aria-label={g.title+' 강의 목록'}>
 <div className={styles.trackTitle}><b>{g.title} 온라인 강의</b><span>총 {g.lessons.length}강</span></div>
 <ol className={styles.nodes}>{g.lessons.map((l,i)=><li key={l.id} className={styles.current}>{l.videoKey?<Link href={'/learn/'+encodeURIComponent(l.id)} className={styles.node}><span aria-hidden="true">{String(i+1).padStart(2,'0')}</span><b>{l.title}</b><small>영상 미리보기 →</small></Link>:<div className={styles.node}><span>{String(i+1).padStart(2,'0')}</span><b>{l.title}</b><small>영상 준비 중</small></div>}</li>)}</ol>
 </section>)}
 {!groups.length&&<p>등록된 학습 영상이 없습니다.</p>}
 </section>;
}
