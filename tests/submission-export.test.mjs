import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {planExport, safeName} from '../lib/submission-export.mjs';
import {zipChunks} from '../lib/zip-stream.mjs';

test('course archive opens with independent ZIP reader and separates missing and revision rows', async () => {
  const updatedAt = new Date('2026-01-01T16:03:00Z');
  const file = {name:'..\\../한글.pdf'};
  const {reports, files} = planExport({
    title:'실습', labs:[{id:'a',title:'A'}, {id:'b',title:'B'}],
    enrollments:[
      {user:{name:'동명',studentNumber:'001'},submissions:[
        {id:'1',labId:'a',status:'PENDING',updatedAt,file,content:'=1+1'},
        {id:'2',labId:'b',status:'APPROVED',updatedAt,url:'https://example.invalid/자료'}
      ]},
      {user:{name:'동명',studentNumber:'002'},submissions:[
        {id:'3',labId:'a',status:'REVISION',updatedAt,file,feedback:'다시, "제출"'},
        {id:'4',labId:'outside',status:'APPROVED',updatedAt,file}
      ]}
    ]
  });
  assert.equal(files.length, 2);
  assert.notEqual(files[0].path, files[1].path);
  assert.equal(safeName('CON.txt'), '_CON.txt');
  assert.equal(safeName('..'), '자료');
  const chunks = [];
  for await (const chunk of zipChunks([...reports, ...files.map(f => ({
    path:f.path, data:new Uint8Array([0,255,Number(f.id)])
  }))])) chunks.push(chunk);
  const result = spawnSync('python3', ['-c', String.raw`
import csv, io, sys, zipfile
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as z:
    assert z.testzip() is None
    assert len(set(z.namelist())) == 4
    paths = [p for p in z.namelist() if p.endswith('한글.pdf')]
    assert len(paths) == 2 and all(p.count('/') == 2 and '\\' not in p and '..' not in p.split('/') for p in paths)
    assert [z.read(p) for p in paths] == [bytes([0,255,1]), bytes([0,255,3])]
    def rows(name):
        return list(csv.DictReader(io.StringIO(z.read(name).decode('utf-8-sig'))))
    full = rows('02_산출물_제출현황.csv')
    assert len(full) == 4 and full[0]['최종 변경(KST)'] == '2026-01-02 01:03:00'
    assert full[0]['제출 내용'] == "'=1+1" and full[0]['검토 상태'] == '검토 대기'
    assert full[1]['제출 링크'] == 'https://example.invalid/자료'
    assert [r['ZIP 내 경로'] for r in full if r['ZIP 내 경로']] == paths
    assert rows('03_미제출_및_보완현황.csv') == full[2:]
    assert full[2]['피드백'] == '다시, "제출"' and full[3]['제출 여부'] == '미제출'
`], {input:Buffer.concat(chunks)});
  assert.equal(result.status, 0, result.stderr?.toString());
});

test('stopping the ZIP stream does not read subsequent files', async () => {
  let reads = 0;
  async function* entries() {
    for (let n = 0; n < 3; n++) {
      reads++;
      yield {path:String(n), data:Buffer.from('test')};
    }
  }
  const chunks = zipChunks(entries());
  await chunks.next();
  await chunks.return();
  assert.equal(reads, 1);
});
