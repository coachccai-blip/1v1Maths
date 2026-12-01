// Parcours API complet contre un Netlify Blobs émulé en local.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BlobsServer } from '@netlify/blobs/server';

let server, dir, api;
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'blobs-'));
  server = new BlobsServer({ directory: dir, port: 0, token: 't' });
  const { port } = await server.start();
  const edge = `http://localhost:${port}`;
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ edgeURL: edge, uncachedEdgeURL: edge, token: 't', siteID: 's' })).toString('base64');
  api = (await import('../netlify/functions/api.mjs')).default;
});
after(async () => { await server.stop(); rmSync(dir, { recursive: true, force: true }); });

async function call(method, path, body, token) {
  const res = await api(new Request('http://x/api' + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }));
  return { ...(await res.json()), http: res.status };
}

test('comptes, amis, invitations, synchro des stats', async () => {
  const a = await call('POST', '/signup', { pseudo: 'Alice', password: 'motdepasse', avatar: '🐼' });
  assert.equal(a.http, 200);
  const b = await call('POST', '/signup', { pseudo: 'Bob_42', password: 'motdepasse', email: 'bob@ex.fr' });
  assert.equal(b.http, 200);
  assert.equal((await call('POST', '/signup', { pseudo: 'alice', password: 'motdepasse' })).error, 'pseudo_taken');
  assert.equal((await call('POST', '/signup', { pseudo: 'x', password: 'motdepasse' })).error, 'pseudo_invalid');
  assert.equal((await call('POST', '/signup', { pseudo: 'Carole', password: '123' })).error, 'password_short');
  assert.equal((await call('GET', '/me', null, 'f'.repeat(64))).http, 401);

  // Connexion par e-mail
  const lb = await call('POST', '/login', { login: 'BOB@ex.fr', password: 'motdepasse' });
  assert.equal(lb.user.pseudo, 'Bob_42');

  // Demande d'ami par pseudo, acceptation
  assert.equal((await call('POST', '/friends/request', { target: 'bob_42' }, a.token)).http, 200);
  let pb = await call('GET', '/poll', null, b.token);
  assert.equal(pb.requests.length, 1);
  assert.equal(pb.requests[0].from.pseudo, 'Alice');
  await call('POST', '/friends/respond', { from: a.user.id, accept: true }, b.token);
  const pa = await call('GET', '/poll', null, a.token);
  assert.equal(pa.friends.length, 1);
  assert.equal(pa.friends[0].pseudo, 'Bob_42');
  assert.equal(pa.friends[0].online, true);

  // Synchro de la progression → profil public (Elo, défi du jour)
  const today = new Date().toISOString().slice(0, 10);
  await call('PUT', '/data', { data: { xp: 450, elo: 1032, eloWeek: { week: pa.friends[0].week, delta: 32 }, dailyChallenge: { [today]: { correct: 18, ms: 41000 } }, updatedAt: 5 } }, a.token);
  pb = await call('GET', '/poll', null, b.token);
  assert.equal(pb.friends[0].elo, 1032);
  assert.equal(pb.friends[0].daily.correct, 18);
  const me = await call('GET', '/me', null, a.token);
  assert.equal(me.data.xp, 450);

  // Invitation à un duel puis refus
  assert.equal((await call('POST', '/invite', { to: b.user.id, room: 'ABC234', settings: { ops: ['mul'], level: 2, type: 'race', n: 10 } }, a.token)).http, 200);
  pb = await call('GET', '/poll', null, b.token);
  assert.equal(pb.invites[0].room, 'ABC234');
  await call('POST', '/invite/respond', { from: a.user.id, accept: false }, b.token);
  const pa2 = await call('GET', '/poll', null, a.token);
  assert.equal(pa2.responses[0].accepted, false);
  assert.equal((await call('GET', '/poll', null, b.token)).invites.length, 0);

  // Mineur sans accord parental : pas de social ; jamais trouvable par pseudo
  const kid = await call('POST', '/signup', { pseudo: 'Petit', password: 'motdepasse', minor: true, consent: true });
  assert.equal((await call('POST', '/friends/request', { target: 'Petit' }, a.token)).error, 'not_found');
  assert.equal((await call('POST', '/friends/request', { target: kid.user.code }, a.token)).http, 200);
  const kid2 = await call('POST', '/signup', { pseudo: 'Petit2', password: 'motdepasse', minor: true, consent: false });
  assert.equal((await call('GET', '/poll', null, kid2.token)).social, false);

  // Blocage
  await call('POST', '/friends/remove', { id: b.user.id, block: true }, a.token);
  assert.equal((await call('GET', '/poll', null, a.token)).friends.length, 0);

  // Changement de mot de passe, déconnexion, suppression
  assert.equal((await call('PUT', '/profile', { oldPassword: 'mauvais', password: 'nouveau1' }, b.token)).error, 'bad_credentials');
  assert.equal((await call('PUT', '/profile', { oldPassword: 'motdepasse', password: 'nouveau1', avatar: '🦄' }, b.token)).user.avatar, '🦄');
  assert.equal((await call('POST', '/login', { login: 'bob_42', password: 'nouveau1' })).http, 200);
  await call('POST', '/logout', null, b.token);
  assert.equal((await call('GET', '/me', null, b.token)).http, 401);
  assert.equal((await call('DELETE', '/account', { password: 'motdepasse' }, a.token)).ok, true);
  assert.equal((await call('POST', '/login', { login: 'alice', password: 'motdepasse' })).http, 401);
  assert.equal((await call('POST', '/signup', { pseudo: 'Alice', password: 'motdepasse' })).http, 200);
});
