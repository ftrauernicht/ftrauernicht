// Offline test of the report rendering. Importing report.mjs must not reach the
// network: the guard at the bottom of that file only surveys when it is the
// entry point. If this test ever starts taking seconds, that guard broke.
import assert from 'node:assert/strict';
import { schreibe } from './report.mjs';

let fehler = 0;
const pruefe = (name, fn) => {
  try { fn(); console.log(`  ok      ${name}`); }
  catch (e) { console.log(`  FEHLER  ${name}: ${e.message.split('\n')[0]}`); fehler++; }
};

pruefe('leerer Bericht sagt ausdruecklich, dass nichts zu tun ist', () => {
  const t = schreibe({ repos: 15, funde: [] });
  assert.match(t, /Nichts zu tun/);
  assert.ok(!t.includes('| Repository |'), 'keine Tabelle ohne Funde');
  assert.match(t, /15 oeffentliche Repositorys geprueft/);
});

pruefe('Funde erscheinen als Tabellenzeilen', () => {
  const t = schreibe({ repos: 2, funde: [
    { repo: 'a', art: 'Meldung', text: 'high in `x` — behoben in 2.0.0 — GHSA-1' },
    { repo: 'b', art: 'CI', text: '`CI` auf main ist failure (2026-12-13)' },
  ]});
  assert.match(t, /\| `a` \| Meldung \| high in `x`/);
  assert.match(t, /\| `b` \| CI \|/);
  assert.ok(!t.includes('Abfrage gescheitert'), 'Erklaerzeile nur wenn zutreffend');
});

pruefe('die Erklaerzeile kommt nur bei gescheiterten Abfragen', () => {
  const ohne = schreibe({ repos: 1, funde: [{ repo: 'a', art: 'CI', text: 'x' }] });
  const mit  = schreibe({ repos: 1, funde: [{ repo: '—/—', art: 'Abfrage gescheitert', text: 'y' }] });
  assert.ok(!ohne.includes('ist selbst ein Befund'));
  assert.match(mit, /ist selbst ein Befund/);
});

pruefe('der Fuss nennt Quelle und Selbstschliessen', () => {
  const t = schreibe({ repos: 1, funde: [] });
  assert.match(t, /tools\/repo-report\/report\.mjs/);
  assert.match(t, /schliesst sich selbst/);
});

pruefe('kein Emoji im Bericht', () => {
  const t = schreibe({ repos: 1, funde: [{ repo: 'a', art: 'CI', text: 'x' }] });
  const em = [...t].filter((c) => c.codePointAt(0) > 0x2190 && !'—→–'.includes(c));
  assert.deepEqual(em, [], `gefunden: ${em.join('')}`);
});

console.log();
if (fehler) { console.error(`${fehler} Faelle fehlgeschlagen.`); process.exit(1); }
console.log('Alle Faelle bestanden.');
