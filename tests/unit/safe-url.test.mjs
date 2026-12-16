import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { safeFileUrl } from '../../src/lib/safe-url.ts';

describe('safeFileUrl', () => {
  it('keeps web links and stored file data', () => {
    const url = 'https://firebasestorage.googleapis.com/v0/b/x/o/a.pdf?alt=media';
    assert.equal(safeFileUrl(url), url);
    assert.equal(safeFileUrl('http://127.0.0.1:9199/v0/b/x/o/a.pdf'), 'http://127.0.0.1:9199/v0/b/x/o/a.pdf');
    assert.equal(safeFileUrl('data:application/pdf;base64,AAAA'), 'data:application/pdf;base64,AAAA');
    assert.equal(safeFileUrl('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
  });

  it('drops script links, html data and junk', () => {
    for (const bad of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,<script>x</script>', 'vbscript:x', 'not a url', '', undefined, null]) {
      assert.equal(safeFileUrl(bad), null, String(bad));
    }
  });
});
