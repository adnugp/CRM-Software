// Unit tests for finding stored files a record no longer holds (functions/src/storage-cleanup.ts).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { removedFiles, storagePaths, notHeldElsewhere } from '../../functions/src/storage-cleanup.ts';

const url = (path) => `https://firebasestorage.googleapis.com/v0/b/crm.appspot.com/o/${encodeURIComponent(path)}?alt=media&token=t`;
const emu = (path) => `http://127.0.0.1:9199/v0/b/demo/o/${encodeURIComponent(path)}?alt=media`;
const doc1 = 'workspaces/ws1/documents/1700_spec.pdf';
const doc2 = 'workspaces/ws1/documents/1701_plan (v2).pdf';
const task = 'workspaces/ws1/task-attachments/a_b.png';

describe('storagePaths', () => {
  it('finds file paths in the file fields, live and local links alike', () => {
    const record = {
      documents: [{ name: 'spec', data: url(doc1) }, { name: 'plan', data: emu(doc2) }],
      documentFile: { data: url(doc1) },
      tasks: [{ fileAttachment: { data: url(task) } }],
      note: 'see https://example.com',
      old: { data: 'data:application/pdf;base64,AAAA' },
    };
    assert.deepEqual([...storagePaths(record, 'ws1')].sort(), [doc1, doc2, task].sort());
  });

  it("only this company's documents and task attachments", () => {
    const record = { a: url('workspaces/ws2/documents/x.pdf'), b: url('workspaces/ws1/branding/logo.png'), c: url('avatars/me.png'), d: url('workspaces/ws1/documents/../../ws2/documents/x.pdf') };
    assert.equal(storagePaths(record, 'ws1').size, 0);
  });
});

describe('removedFiles', () => {
  it('lists files held before but not after', () => {
    const before = { documents: [{ data: url(doc1) }, { data: url(doc2) }], documentFile: { data: url(doc1) } };
    const after = { documents: [{ data: url(doc2) }], documentFile: { data: url(doc2) } };
    assert.deepEqual(removedFiles(before, after, 'ws1'), [doc1]);
  });

  it('a deleted record frees all its files; an unchanged one frees none', () => {
    const rec = { documents: [{ data: url(doc1) }], tasks: [{ fileAttachment: { data: url(task) } }] };
    assert.deepEqual(removedFiles(rec, null, 'ws1').sort(), [doc1, task].sort());
    assert.deepEqual(removedFiles(rec, rec, 'ws1'), []);
    assert.deepEqual(removedFiles(null, rec, 'ws1'), []);
  });
});

describe('only the real file fields count', () => {
  it('ignores file links pasted into other fields', () => {
    const record = { notes: url(doc1), description: url(doc2), documents: [{ name: 'x', data: url(task) }] };
    assert.deepEqual([...storagePaths(record, 'ws1')], [task]);
  });

  it('reads the single document of a file record', () => {
    assert.deepEqual([...storagePaths({ document: { name: 'a', data: url(doc1) } }, 'ws1')], [doc1]);
  });
});

describe('notHeldElsewhere', () => {
  it('keeps a file another record still holds', () => {
    const others = [{ documents: [{ data: url(doc1) }] }, { tasks: [{ fileAttachment: { data: url(task) } }] }];
    assert.deepEqual(notHeldElsewhere([doc1, doc2, task], others, 'ws1'), [doc2]);
    assert.deepEqual(notHeldElsewhere([doc2], [], 'ws1'), [doc2]);
  });
});
