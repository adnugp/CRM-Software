// Unit tests for the invite email (functions/src/mail-logic.ts).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { inviteMail } from '../../functions/src/mail-logic.ts';

const invite = {
  id: 'tok123', email: 'sara@example.test', name: 'Sara Ali', role: 'manager',
  workspaceName: 'Grow Plus', expiresAt: new Date('2026-12-23T08:00:00Z'),
};

describe('inviteMail', () => {
  it('names the company, the role and the expiry, and links to the join page', () => {
    const mail = inviteMail(invite, 'https://crm.example');
    assert.equal(mail.subject, "You're invited to Grow Plus on ProjectDesk");
    assert.match(mail.text, /Hello Sara Ali,/);
    assert.match(mail.text, /as a manager/);
    assert.match(mail.text, /Wed 23 Dec 2026/);
    assert.match(mail.text, /https:\/\/crm\.example\/join\/tok123/);
    assert.match(mail.html, /href="https:\/\/crm\.example\/join\/tok123"/);
  });

  it('calls clients clients and keeps markup out of names', () => {
    const mail = inviteMail({ ...invite, role: 'client', name: '<b>Ann</b>' }, 'https://crm.example');
    assert.match(mail.text, /as a client/);
    assert.ok(!mail.html.includes('<b>Ann</b>'));
    assert.match(mail.html, /Hello b Ann b,/);
  });

  it('copes with a missing name or expiry', () => {
    const mail = inviteMail({ ...invite, name: '', expiresAt: undefined }, 'https://crm.example');
    assert.match(mail.text, /Hello,/);
    assert.ok(!/works until/.test(mail.text));
  });
});

describe('safeName', () => {
  it('keeps ordinary names and drops anything a link could be made of', async () => {
    const { safeName } = await import('../../functions/src/mail-logic.ts');
    assert.equal(safeName('Sara Ali'), 'Sara Ali');
    assert.equal(safeName("Grow Plus (O'Neil & Sons)"), "Grow Plus (O'Neil & Sons)");
    assert.equal(safeName('محمد علي'), 'محمد علي');
    for (const bad of ['https://evil.test', 'www.evil.test/login', 'evil . com', 'evil\uFF0Ecom', 'evil[.]com', 'mail@evil.com', 'evil\u3002com']) {
      assert.ok(!/[.:/@\uFF0E\u3002\[\]]/.test(safeName(bad)), bad + ' -> ' + safeName(bad));
    }
    assert.equal(safeName('x'.repeat(200)).length, 60);
    assert.equal(safeName(undefined), '');
  });
});
