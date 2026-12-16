// Prints what to change on the LinkedIn profile, by comparing
// resume/resume.toml now (including uncommitted edits) with the version in
// a commit you pick: the one LinkedIn was last brought up to date with.
// LinkedIn has no API for editing a profile, so the changes are made by hand;
// this prints every field of each added or changed entry, ready to paste,
// and can copy any of them to the clipboard.
//
//   pnpm linkedin
//
// Each resume entry can carry a `linkedin` table to adjust how it appears on
// LinkedIn:
//
//   linkedin = { section = "experience", ignore = ["location"], title = "..." }
//
// - section  "experience", "volunteering" or "education", if it belongs in a
//            different LinkedIn section than its resume section.
// - skip     true to leave the entry off LinkedIn.
// - ignore   fields kept by hand on LinkedIn, such as ["location"]; they're
//            left out of the comparison and the output.
// - Any field below (title, company, location, ...) replaces the value
//   derived from the resume.
//
// A point written as { text = "...", linkedin = false } is left off LinkedIn.
//
// These options always come from the current resume.toml, also when reading
// the old version: they describe LinkedIn, not the resume, so a commit made
// before an option was added still compares cleanly.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cancel, intro, isCancel, outro, select } from '@clack/prompts';
import { parse } from 'smol-toml';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const RESUME = 'resume/resume.toml';

/** Site that relative links in resume points are resolved against. */
const SITE = 'https://knpw.rs';

/** LinkedIn's limits on description length, in characters. */
const DESCRIPTION_LIMIT = {
  experience: 2000,
  volunteering: 2000,
  education: 1000,
};

// The parts of resume.toml this script reads (see src/resume.ts for the rest).
type Section = 'experience' | 'volunteering' | 'education';
type Point = string | { text: string; linkedin?: boolean };
type LinkedInOptions = {
  section?: Section;
  skip?: boolean;
  ignore?: string[];
  [field: string]: unknown;
};
type Entry = {
  company?: string;
  title?: string;
  location?: string;
  school?: string;
  degree?: string;
  gpa?: string;
  from: string;
  to?: string;
  points: Point[];
  linkedin?: LinkedInOptions;
};
type Resume = { experience: Entry[]; volunteer: Entry[]; education: Entry[] };

/** A resume entry with the resume section it's in. */
type Source = { group: keyof Resume; entry: Entry };

/** An entry as it should look on LinkedIn: field labels to values. */
type Profile = { section: Section; label: string; fields: Map<string, string> };

/** Field names as LinkedIn's forms label them, in the forms' order. */
const LABELS: Record<string, string> = {
  title: 'Title',
  company: 'Company or organization',
  school: 'School',
  degree: 'Degree',
  location: 'Location',
  locationType: 'Location type',
  employmentType: 'Employment type',
  cause: 'Cause',
  start: 'Start date',
  end: 'End date',
  grade: 'Grade',
  activities: 'Activities and societies',
  description: 'Description',
};

const SECTION_TITLES: Record<Section, string> = {
  experience: 'Experience',
  volunteering: 'Volunteering',
  education: 'Education',
};

/** Reads every resume entry LinkedIn can show, with its resume section. */
function sources(resume: Resume): Source[] {
  return (['experience', 'volunteer', 'education'] as const).flatMap((group) =>
    (resume[group] ?? []).map((entry) => ({ group, entry })),
  );
}

/** Renders points as a description: one "- " line per point. */
function description(points: Point[]): string {
  return points
    .filter((p) => typeof p === 'string' || p.linkedin !== false)
    .map((p) => (typeof p === 'string' ? p : p.text))
    .map((text) =>
      // Markdown links become "text (url)", since LinkedIn shows plain text.
      text.replace(
        /\[([^\]]+)\]\(([^)]+)\)/g,
        (_, label: string, url: string) =>
          `${label} (${url.startsWith('/') ? SITE + url : url})`,
      ),
    )
    .map((text) => `- ${text}`)
    .join('\n');
}

/**
 * Turns a resume entry into its LinkedIn fields, using `options` (the
 * current resume's `linkedin` table for the entry). Returns undefined when
 * the entry is skipped.
 */
function profile(
  { group, entry }: Source,
  options: LinkedInOptions = {},
): Profile | undefined {
  const defaultSection = group === 'volunteer' ? 'volunteering' : group;
  const { section = defaultSection, skip, ignore = [], ...overrides } = options;
  if (skip) return undefined;

  const values: Record<string, unknown> = {};
  if (group === 'education') {
    values.school = entry.school;
    values.degree = entry.degree;
    // "3.7 GPA" becomes "3.7"; the form's label already says "Grade".
    values.grade = (entry.gpa ?? '').replace(/\s*GPA$/i, '');
  } else {
    values.title = entry.title;
    values.company = entry.company;
    // Only experience entries have a location on LinkedIn. "Remote" has no
    // location, "Remote (Waltham, MA)" is remote from Waltham, and anything
    // else is on-site.
    if (section === 'experience') {
      const remote = /^Remote(?: \((.+)\))?$/.exec(entry.location ?? '');
      values.location = remote ? (remote[1] ?? '') : entry.location;
      values.locationType = remote ? 'Remote' : entry.location ? 'On-site' : '';
    }
  }
  values.start = entry.from;
  // A current role has no end date on LinkedIn, only a checkbox.
  values.end =
    entry.to ??
    (section === 'education'
      ? ''
      : 'None: check "I am currently working in this role"');
  values.description = description(entry.points);
  Object.assign(values, overrides);
  for (const name of ignore) delete values[name];

  const fields = new Map<string, string>();
  for (const name of Object.keys(LABELS)) {
    if (name in values) fields.set(name, String(values[name] ?? ''));
  }
  const label =
    section === 'education'
      ? (fields.get('school') ?? '')
      : `${fields.get('title')} at ${fields.get('company')}`;
  const length = fields.get('description')?.length ?? 0;
  if (length > DESCRIPTION_LIMIT[section]) {
    console.warn(
      `Warning: ${label}'s description is ${length} characters; LinkedIn allows ${DESCRIPTION_LIMIT[section]}.`,
    );
  }
  return { section, label, fields };
}

/** The organization an entry belongs to: its company or school. */
const org = ({ entry }: Source) =>
  (entry.company ?? entry.school ?? '').toLowerCase();

/**
 * Pairs old entries with new ones. An entry is the same one when its
 * organization and start date match, in any resume section (so an entry
 * moved between sections is an update, not a removal and an addition).
 * Failing that, within one resume section: when its organization matches (a
 * corrected start date), or its start date matches (a renamed company).
 * Organization goes first, so a corrected start date isn't paired with a new
 * entry that took the old date. Unpaired old entries were removed, and
 * unpaired new ones added.
 */
function pair(
  old: Source[],
  now: Source[],
): [Source | undefined, Source | undefined][] {
  const pairs: [Source | undefined, Source | undefined][] = [];
  const left = new Set(old);
  const sameGroup = (a: Source, b: Source) => a.group === b.group;
  const tests = [
    (a: Source, b: Source) =>
      org(a) === org(b) && a.entry.from === b.entry.from,
    (a: Source, b: Source) => sameGroup(a, b) && org(a) === org(b),
    (a: Source, b: Source) => sameGroup(a, b) && a.entry.from === b.entry.from,
  ];
  const unpaired = new Set(now);
  for (const test of tests) {
    for (const b of unpaired) {
      const a = [...left].find((a) => test(a, b));
      if (!a) continue;
      pairs.push([a, b]);
      left.delete(a);
      unpaired.delete(b);
    }
  }
  for (const b of unpaired) pairs.push([undefined, b]);
  for (const a of left) pairs.push([a, undefined]);
  return pairs;
}

/** Runs git in the repo and returns its output. */
const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8' });

/** One change to make on LinkedIn, with the fields to paste. */
type Change = {
  action: 'Add' | 'Update' | 'Remove';
  profile: Profile;
  /** Names of fields that changed (all of them for an addition). */
  changed: Set<string>;
  /** For updates, the old values of changed fields. */
  before?: Map<string, string>;
};

/** Compares the resume at `commit` with the current file. */
function compare(commit: string): Change[] {
  const now = sources(
    parse(readFileSync(join(root, RESUME), 'utf8')) as unknown as Resume,
  );
  const old = sources(
    parse(git('show', `${commit}:${RESUME}`)) as unknown as Resume,
  );
  const changes: Change[] = [];
  for (const [a, b] of pair(old, now)) {
    // Options come from the current entry (see the top of this file).
    const options = (b ?? a)?.entry.linkedin;
    const before = a && profile(a, options);
    const after = b && profile(b, options);
    if (after && !before) {
      changes.push({
        action: 'Add',
        profile: after,
        changed: new Set(after.fields.keys()),
      });
    } else if (before && !after) {
      changes.push({ action: 'Remove', profile: before, changed: new Set() });
    } else if (before && after) {
      const changed = new Set(
        [...after.fields.keys()].filter(
          (name) => after.fields.get(name) !== before.fields.get(name),
        ),
      );
      if (before.section !== after.section) changed.add('section');
      if (changed.size > 0) {
        changes.push({
          action: 'Update',
          profile: after,
          changed,
          before: before.fields,
        });
      }
    }
  }
  return changes;
}

/** Indents every line of a (possibly multi-line) value. */
const indent = (text: string, by: string) =>
  text
    .split('\n')
    .map((line) => by + line)
    .join('\n');

/** Prints a change: every field for additions and updates, changes marked. */
function print({ action, profile, changed, before }: Change) {
  const where =
    action === 'Update' && changed.has('section')
      ? `moved to ${SECTION_TITLES[profile.section]}`
      : SECTION_TITLES[profile.section];
  console.log(`\n${action.toUpperCase()}  ${profile.label}  (${where})`);
  if (action === 'Remove') return;
  for (const [name, value] of profile.fields) {
    const mark = action === 'Update' && changed.has(name) ? '* ' : '  ';
    console.log(`${mark}${LABELS[name]}:`);
    console.log(indent(value || '(empty)', '      '));
    if (mark === '* ' && before) {
      console.log(indent(`was: ${before.get(name) || '(empty)'}`, '      '));
    }
  }
}

intro('LinkedIn changes');

// Commits that changed the resume, newest first. Older history kept the
// resume as JSON; only TOML is read.
const commits = git('log', '--format=%H%x09%h%x09%as%x09%s', '--', RESUME)
  .trim()
  .split('\n')
  .filter(Boolean)
  .map((line) => {
    const [hash, short, date, subject] = line.split('\t');
    return { value: hash, label: `${date} ${short} ${subject}` };
  });
if (commits.length === 0) {
  cancel(`No commits have changed ${RESUME} yet.`);
  process.exit(1);
}
const dirty = git('status', '--porcelain', '--', RESUME).trim() !== '';
if (dirty) {
  console.log(`(${RESUME} has uncommitted changes; they're included.)`);
}

const commit = await select({
  message:
    'Which resume version is on LinkedIn now? (Shows everything changed after it)',
  // Without uncommitted edits, the latest commit is the current resume, so
  // picking it finds no changes: say so, and start on the one before it.
  options: commits.map((option, i) =>
    i === 0 && !dirty
      ? { ...option, label: `${option.label} (current, nothing to update)` }
      : option,
  ),
  initialValue: (dirty ? commits[0] : (commits[1] ?? commits[0])).value,
});
if (isCancel(commit)) {
  cancel('Cancelled.');
  process.exit(0);
}

const changes = compare(commit);
if (changes.length === 0) {
  outro('LinkedIn needs no changes since that commit.');
  process.exit(0);
}
console.log('\nFields marked * changed.');
changes.forEach(print);
console.log();

// Copying a field to the clipboard beats selecting multi-line text in a
// terminal. Offered only where pbcopy exists (macOS).
const hasPbcopy = process.platform === 'darwin';
const copyable = changes.flatMap(({ action, profile, changed }) =>
  action === 'Remove'
    ? []
    : [...profile.fields]
        .filter(([name, value]) => changed.has(name) && value)
        .map(([name, value]) => ({
          value,
          label: `${profile.label}: ${LABELS[name]}`,
        })),
);
while (hasPbcopy && copyable.length > 0) {
  const text = await select({
    message: 'Copy a field to the clipboard?',
    options: [...copyable, { value: '', label: 'Done' }],
  });
  if (isCancel(text) || text === '') break;
  execFileSync('pbcopy', { input: text });
}
outro('Done.');
