import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {gradePractice} from '../lib/ces-practice.mjs';
const bank=JSON.parse(fs.readFileSync(new URL('../lib/ces-bank.json',import.meta.url),'utf8'));
test('60 unique CES practice questions, single and multiple answer keys, verified structure',()=>{
 assert.equal(bank.length,60);assert.equal(new Set(bank.map(q=>q.id)).size,60);assert.equal(new Set(bank.map(q=>q.question)).size,60);
 for(const q of bank){assert.equal(q.options.length,4);assert.equal(new Set(q.options).size,4);assert.ok(q.correct.length===1||q.correct.length===2);assert.ok(q.explanation&&q.source.startsWith('https://'));assert.equal(gradePractice(q,q.correct),true);assert.equal(gradePractice(q,[]),null);const wrong=q.options.map((_,i)=>i).filter(i=>!q.correct.includes(i)).slice(0,q.correct.length);assert.equal(gradePractice(q,wrong),false);}
 assert.ok(bank.some(q=>q.correct.length===2));
});
