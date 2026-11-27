/**
 * Makes the spreadsheet fallback for the DOTY draw: doty-draw-2026.xlsx in the
 * repo root. Same eight sheets as the in-app spreadsheet export, because both
 * build their rows with src/lib/drawExport.ts.
 *
 *   npm run draw:spreadsheet
 *   node scripts/make-draw-spreadsheet.mjs --no-live           skip the entry list lookup
 *   node scripts/make-draw-spreadsheet.mjs --from backup.json  build from an app JSON export
 *   node scripts/make-draw-spreadsheet.mjs --out some/file.xlsx
 *
 * The app does not need to be running. Needs Node 22.18 or newer, because the
 * script imports the app's TypeScript files directly.
 *
 * Entry names: the script tries one read-only request to Supabase with the anon
 * key from .env. Row level security does not let the anon key read entries, so
 * in practice the checklist sheets come out with blank rows to fill in by hand.
 * Nothing is ever written to the database.
 */
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 18)) {
  console.error(`This script needs Node 22.18 or newer. You have ${process.versions.node}.`);
  process.exit(1);
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const draw = await import('../src/lib/draw.ts');
const { workbookSheets } = await import('../src/lib/drawExport.ts');
const { importDrawJson } = await import('../src/lib/drawStore.ts');
const { JUDGES_2026 } = await import('../src/data/judges.ts');
const XLSX = createRequire(import.meta.url)('xlsx');

function readEnv() {
  const env = { ...process.env };
  const file = resolve(root, '.env');
  if (existsSync(file)) {
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (match && env[match[1]] === undefined) env[match[1]] = match[2].replace(/^["']|["']$/g, '');
    }
  }
  return env;
}

/** One read-only GET. Returns { roster, note }. Never throws. */
async function fetchRoster() {
  const env = readEnv();
  const url = env.VITE_SUPABASE_URL;
  const key = env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return { roster: null, note: 'No Supabase settings were found in .env, so entry names were not looked up.' };
  }
  const query =
    'dog_entries?select=id,pedigree_name,breed,dogs_nz_registration,' +
    'submissions(exhibitor_first_name,exhibitor_surname),event_entries(show_events(title))';
  try {
    const response = await fetch(`${url}/rest/v1/${query}`, {
      method: 'GET',
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      return { roster: null, note: `The entry list could not be read with the public key (HTTP ${response.status}).` };
    }
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.length === 0) {
      return {
        roster: null,
        note: 'The public key is not allowed to read entries (row level security), so no names were filled in.',
      };
    }
    const entries = rows.map((row) => ({
      exhibitorName: `${row.submissions?.exhibitor_first_name ?? ''} ${row.submissions?.exhibitor_surname ?? ''}`.trim(),
      dogs: [
        {
          id: row.id,
          pedigreeName: row.pedigree_name,
          breed: row.breed,
          dogsNzRegistration: row.dogs_nz_registration,
          events: (row.event_entries ?? []).map((e) => ({ title: e.show_events?.title ?? '' })),
        },
      ],
    }));
    return {
      roster: { fetchedAt: new Date().toISOString(), dogs: draw.rosterFromEntries(entries) },
      note: `Entry names were read from ${new URL(url).host}.`,
    };
  } catch (error) {
    return { roster: null, note: `The entry list could not be reached at ${new URL(url).host} (${error.message}).` };
  }
}

let state = draw.emptyDrawState();
const notes = [];
const from = option('--from');

if (from) {
  state = importDrawJson(readFileSync(resolve(process.cwd(), from), 'utf8'));
  notes.push(`Built from the app export ${from}, saved ${state.updatedAt}.`);
} else if (args.includes('--no-live')) {
  notes.push('Entry names were not looked up (--no-live).');
} else {
  const { roster, note } = await fetchRoster();
  state.roster = roster;
  notes.push(note);
}

if (!state.roster) {
  notes.push(
    'The checklist sheets have one blank row per expected dog (48 / 11 / 63). Write the names in from the catalogue, or export the spreadsheet from the app at /admin/draw, which fills them in.',
  );
} else {
  for (const category of draw.CATEGORIES) {
    const listed = state.roster.dogs[category.code].length;
    if (listed !== category.expected) {
      notes.push(`MISMATCH: ${category.title} has ${listed} dogs in the entry list. The committee expected ${category.expected}.`);
    }
  }
}

const workbook = XLSX.utils.book_new();
const sheets = workbookSheets(state, { judges: JUDGES_2026.map((judge) => judge.name), notes });
for (const sheet of sheets) {
  const worksheet = XLSX.utils.aoa_to_sheet(sheet.rows);
  worksheet['!cols'] = sheet.widths.map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(workbook, worksheet, sheet.name);
}

const out = resolve(process.cwd(), option('--out') ?? resolve(root, from ? 'doty-draw-2026-from-export.xlsx' : 'doty-draw-2026.xlsx'));
XLSX.writeFile(workbook, out);

console.log(`Wrote ${out}`);
for (const sheet of sheets) console.log(`  ${sheet.name.padEnd(20)} ${sheet.rows.length} rows`);
for (const note of notes) console.log(`Note: ${note}`);
