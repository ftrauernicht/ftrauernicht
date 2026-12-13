// Surveys every public repository of the account and reports only what needs a
// person. Writes a markdown report to the path given as the first argument and
// prints `findings=true|false` plus `count=<n>` for the workflow to read.
//
// Two rules are baked in, both learned the hard way on 2026-12-12.
//
// A failed query is a finding, never a silent zero. A survey script that day
// swallowed `gh api` errors, so a repository with open advisories would have
// been reported as clean. Every call goes through frage(); a failure becomes a
// row in the report.
//
// And a 404 is sometimes an answer. `code-scanning/alerts` replies "no analysis
// found" where CodeQL was never set up, `branches/<x>/protection` replies
// "Branch not protected". The first version of this file reported fourteen of
// fifteen rows as broken queries -- the kind of noise that gets a report
// ignored inside two weeks, which is the whole failure mode this report exists
// to avoid.
import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { promisify } from 'node:util';

const ausfuehren = promisify(execFile);
const HEUTE = new Date();
const PR_ALTER_TAGE = 3;

// Every repository is expected to carry these. Anything else is drift, not an
// opinion: on 2026-12-12 fourteen of fifteen had them and the fifteenth was an
// oversight -- which is exactly how such a gap stays invisible.
const ERWARTET = {
  secret_scanning: 'enabled',
  secret_scanning_push_protection: 'enabled',
};

// Deliberate exceptions, same shape as scripts/audit.mjs in
// frank-trauernicht-de: each one carries a reason and a date, and disappears
// as soon as it is no longer reported. Without this list the report repeats a
// state somebody chose on purpose, every week, until nobody reads it any more.
// Key is `<repo>|<art>|<substring of the text>`.
const AUSNAHMEN = {
  // Empty, and that is the normal case.
};

const fehlerhaft = [];
const ERWARTETE_404 = [/no analysis found/i, /branch not protected/i];

async function frage(pfad) {
  try {
    const { stdout } = await ausfuehren('gh', ['api', pfad], { maxBuffer: 64 * 1024 * 1024 });
    if (!stdout.trim()) return null;
    return JSON.parse(stdout);
  } catch (e) {
    const grund = (e.stderr || e.message || '').split('\n')[0].slice(0, 160);
    if (ERWARTETE_404.some((m) => m.test(grund))) return 'nicht eingerichtet';
    fehlerhaft.push({ pfad, grund });
    return undefined; // undefined = unbekannt, null = leer. Nie verwechseln.
  }
}

const tageSeit = (iso) => Math.floor((HEUTE - new Date(iso)) / 86400000);

const funde = [];
const benutzteAusnahmen = new Set();

function add(repo, art, text) {
  const kurz = repo.replace(/^[^/]+\//, '');
  for (const [schluessel, a] of Object.entries(AUSNAHMEN)) {
    const [aRepo, aArt, aText] = schluessel.split('|');
    if (aRepo === kurz && aArt === art && text.includes(aText)) {
      benutzteAusnahmen.add(schluessel);
      console.error(`Ausnahme ${schluessel} (seit ${a.seit}): ${a.grund}`);
      return;
    }
  }
  funde.push({ repo: kurz, art, text });
}

export async function erhebe() {
  const repos = (await frage('user/repos?per_page=100&affiliation=owner&sort=pushed') ?? [])
    .filter((r) => !r.private && !r.archived && !r.disabled)
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const r of repos) {
    const voll = r.full_name;

    const meldungen = await frage(`repos/${voll}/dependabot/alerts?state=open&per_page=100`);
    for (const a of Array.isArray(meldungen) ? meldungen : []) {
      const fassung = a.security_vulnerability?.first_patched_version?.identifier;
      const wie = fassung ? `behoben in ${fassung}` : '**keine behobene Fassung**';
      add(voll, 'Meldung', `${a.security_advisory.severity} in \`${a.dependency.package.name}\` — ${wie} — ${a.security_advisory.ghsa_id}`);
    }

    const codescan = await frage(`repos/${voll}/code-scanning/alerts?state=open&per_page=100`);
    if (Array.isArray(codescan) && codescan.length) add(voll, 'Code-Scanning', `${codescan.length} offen`);
    // 'nicht eingerichtet' wird bewusst nicht gemeldet: CodeQL gehoert nicht in
    // jedes Repository, und eine Kurssammlung ohne Analyse ist kein Mangel.

    const prs = await frage(`repos/${voll}/pulls?state=open&per_page=100`);
    for (const p of Array.isArray(prs) ? prs : []) {
      const alter = tageSeit(p.created_at);
      if (alter >= PR_ALTER_TAGE) add(voll, 'Pull Request', `#${p.number} seit ${alter} Tagen: ${p.title}`);
    }

    const laeufe = await frage(`repos/${voll}/actions/runs?per_page=50`);
    const alle = laeufe?.workflow_runs ?? [];

    const warten = alle.filter((l) => l.conclusion === 'action_required' && (l.head_branch ?? '').startsWith('dependabot/'));
    for (const z of [...new Set(warten.map((l) => l.head_branch))]) {
      const n = warten.filter((l) => l.head_branch === z).length;
      add(voll, 'Freigabe', `${n} Lauf/Laeufe auf \`${z}\` warten auf Freigabe — die Automatik kommt daran nicht vorbei`);
    }

    // Je Workflow nur der neueste Lauf auf dem Standardzweig: ein alter roter
    // Lauf, dem ein gruener folgte, ist kein Befund.
    const aufZweig = alle.filter((l) => l.head_branch === r.default_branch && ['push', 'schedule', 'workflow_dispatch'].includes(l.event));
    const neueste = new Map();
    for (const l of aufZweig) if (!neueste.has(l.name)) neueste.set(l.name, l);
    for (const [name, l] of neueste) {
      if (['failure', 'timed_out', 'startup_failure'].includes(l.conclusion)) {
        add(voll, 'CI', `\`${name}\` auf ${r.default_branch} ist ${l.conclusion} (${l.created_at.slice(0, 10)})`);
      }
    }

    const stand = await frage(`repos/${voll}`);
    const sa = stand?.security_and_analysis ?? {};
    for (const [schluessel, soll] of Object.entries(ERWARTET)) {
      const ist = sa[schluessel]?.status;
      if (ist && ist !== soll) add(voll, 'Einstellung', `${schluessel} ist \`${ist}\`, erwartet \`${soll}\``);
    }

    const schutz = await frage(`repos/${voll}/branches/${r.default_branch}/protection`);
    if (schutz === 'nicht eingerichtet') add(voll, 'Einstellung', `\`${r.default_branch}\` ist nicht geschuetzt`);
  }

  for (const f of fehlerhaft) add('—/—', 'Abfrage gescheitert', `\`${f.pfad}\`: ${f.grund}`);

  for (const schluessel of Object.keys(AUSNAHMEN)) {
    if (!benutzteAusnahmen.has(schluessel)) {
      console.error(`Ausnahme ${schluessel} greift nicht mehr. Aus report.mjs entfernen.`);
    }
  }
  return { repos: repos.length, funde };
}

export function schreibe({ repos, funde }) {
  const z = [];
  z.push(`Stand ${HEUTE.toISOString().slice(0, 16).replace('T', ' ')} UTC, ${repos} oeffentliche Repositorys geprueft.`);
  z.push('');
  if (!funde.length) {
    z.push('Nichts zu tun. Keine offenen Meldungen, keine liegenden Pull Requests, kein roter Hauptzweig, keine Abweichung in den Einstellungen.');
  } else {
    z.push('| Repository | Art | Was |', '|---|---|---|');
    for (const f of funde) z.push(`| \`${f.repo}\` | ${f.art} | ${f.text} |`);
    if (funde.some((f) => f.art === 'Abfrage gescheitert')) {
      z.push('');
      z.push('**Eine Zeile `Abfrage gescheitert` ist selbst ein Befund**: dort ist der Zustand unbekannt, nicht in Ordnung.');
    }
  }
  z.push('');
  z.push('<sub>Erzeugt von `tools/repo-report/report.mjs`, woechentlich. Dieses Issue schreibt sich bei jedem Lauf fort und schliesst sich selbst, sobald nichts mehr zu tun ist.</sub>');
  return z.join('\n') + '\n';
}

// Als Modul eingebunden (Testreihe) passiert nichts von selbst.
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const ergebnis = await erhebe();
  writeFileSync(process.argv[2] ?? 'report.md', schreibe(ergebnis), 'utf8');
  console.log(`findings=${ergebnis.funde.length ? 'true' : 'false'}`);
  console.log(`count=${ergebnis.funde.length}`);
}
