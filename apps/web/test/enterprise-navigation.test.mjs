import test from 'node:test';
import assert from 'node:assert/strict';
import {groups,groupModules,moduleDescriptions} from '../src/lib/enterprise-navigation.mjs';
test('every module is assigned one group with a description',()=>{
 const keys=groups.flatMap(g=>g.items);
 assert.equal(keys.length,21);assert.equal(new Set(keys).size,keys.length);
 assert.deepEqual([...keys].sort(),Object.keys(moduleDescriptions).sort());
});
test('module directory only returns explicitly allowed sections; search never grants access',()=>{
 assert.deepEqual(groupModules([]),[]);
 assert.deepEqual(groupModules(['priority','reports','administration']).flatMap(g=>g.items),['priority','reports','administration']);
 assert.deepEqual(groupModules(['priority','reports'],'spreadsheet'),[]);
 assert.deepEqual(groupModules(['data','reports'],'spreadsheet').flatMap(g=>g.items),['data']);
});
