import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');
const SOURCE_MD = path.resolve(
  APP_ROOT,
  '..',
  'Testing_of_Hypotheses_JAM_MS_2027_Problem_Set.md',
);
const OUT_PROBLEMS = path.join(APP_ROOT, 'src', 'data', 'problems.json');
const OUT_UNITS_COPY = path.join(
  APP_ROOT,
  'src',
  'data',
  'units',
  'testing-of-hypotheses-2027.json',
);

const md = fs.readFileSync(SOURCE_MD, 'utf8');

// Math-aware Markdown table row splitter (ignores '|' inside $...$ spans and escaped '\|')
function splitMdTableRow(line) {
  const cells = [];
  let buf = '';
  let inMath = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '\\' && i + 1 < line.length && (line[i + 1] === '|' || line[i + 1] === '$')) {
      buf += ch + line[i + 1];
      i += 1;
      continue;
    }
    if (ch === '$') {
      inMath = !inMath;
      buf += ch;
    } else if (ch === '|' && !inMath) {
      cells.push(buf.trim());
      buf = '';
    } else {
      buf += ch;
    }
  }
  cells.push(buf.trim());
  if (cells.length >= 2 && cells[0] === '' && cells[cells.length - 1] === '') {
    return cells.slice(1, -1);
  }
  return cells;
}

// Split a paragraph of prose into clean sentence-like steps without breaking inside $...$
function splitSolutionSteps(text) {
  const normalized = text.replace(/\s+/g, ' ').trim();
  const steps = [];
  let buf = '';
  let inMath = false;
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (ch === '\\' && i + 1 < normalized.length && normalized[i + 1] === '$') {
      buf += ch + normalized[i + 1];
      i += 1;
      continue;
    }
    if (ch === '$') {
      inMath = !inMath;
      buf += ch;
      continue;
    }
    if (
      !inMath &&
      (ch === '.' || ch === '!' || ch === '?') &&
      i + 1 < normalized.length &&
      normalized[i + 1] === ' ' &&
      i + 2 < normalized.length &&
      /[A-Z$(]/.test(normalized[i + 2]) &&
      !/(?:e\.g|i\.e|vs|cf|approx|Eq|Fig|p|pp|No)$/i.test(buf.trim())
    ) {
      buf += ch;
      const trimmed = buf.trim();
      if (trimmed) steps.push(trimmed);
      buf = '';
      i += 1; // skip following space
      continue;
    }
    buf += ch;
  }
  if (buf.trim()) steps.push(buf.trim());
  return steps.length > 0 ? steps : [normalized];
}

// 1. Parse Step 2 module headers first so we can map every patternId -> moduleId
const step2 = md.split('## Step 2 —')[1].split('## Step 3 —')[0];
const modules = [];
const patternToModule = new Map();
const modHeaderRe =
  /^###\s+Module\s+([A-E])\s+—\s+(.+?)\s+\(`(Q\d+)`–`(Q\d+)`,\s*`(P\d{2})`–`(P\d{2})`\)/gm;
let mm;
while ((mm = modHeaderRe.exec(step2)) !== null) {
  const modId = mm[1];
  const pStart = Number(mm[5].slice(1));
  const pEnd = Number(mm[6].slice(1));
  modules.push({
    id: modId,
    title: mm[2].trim(),
    patternRange: `${mm[5]}–${mm[6]}`,
    questionRange: `${mm[3]}–${mm[4]}`,
  });
  for (let pNum = pStart; pNum <= pEnd; pNum += 1) {
    patternToModule.set(`P${String(pNum).padStart(2, '0')}`, modId);
  }
}
if (modules.length !== 5) {
  throw new Error(`Expected 5 modules (A–E), got ${modules.length}`);
}

// 2. Parse Section 1.2 Master Pattern Taxonomy
const taxSection = md.split('### 1.2 Master Pattern Taxonomy')[1].split('### 1.3 ')[0];
const patterns = [];
for (const line of taxSection.split('\n')) {
  if (!line.startsWith('| **P')) continue;
  const cols = splitMdTableRow(line);
  if (cols.length !== 7) {
    throw new Error(`Expected 7 columns in taxonomy row, got ${cols.length}: ${line}`);
  }
  const [rawId, rawTitle, rawPyq, rawNotes, coreShortcut, spotItFast, traps] = cols;
  const idMatch = rawId.match(/(P\d{2})/);
  if (!idMatch) throw new Error(`Could not parse pattern ID from: ${rawId}`);
  const id = idMatch[1];
  const isFlagged = /\[FLAGGED\]/i.test(rawTitle);
  const cleanTitle = rawTitle
    .replace(/\*\*\[FLAGGED\]\*\*/gi, '')
    .replace(/\[FLAGGED\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  const modId = patternToModule.get(id);
  if (!modId) throw new Error(`No module mapped for pattern ${id}`);

  patterns.push({
    id,
    module: modId,
    title: cleanTitle,
    gapFlag: isFlagged ? 'UNDER-REP' : null,
    shortNotesRefs: rawNotes.replace(/`/g, '').trim(),
    pyqRefs: rawPyq.replace(/`/g, '').trim(),
    traps: traps.trim(),
    spotItFast: `${spotItFast.trim()} Shortcut: ${coreShortcut.trim()}`,
  });
}
if (patterns.length !== 18) {
  throw new Error(`Expected 18 patterns, got ${patterns.length}`);
}
const patternMap = new Map(patterns.map((p) => [p.id, p]));

// 3. Parse Step 2 Questions
const qHeaderRe =
  /^####\s+Q(\d+)\n`\[Pattern ID:\s*(P\d{2})\]`\s+`\[Format:\s*(MCQ|MSQ|NAT)\]`\s+`\[Difficulty:\s*(Core|Exam-Standard|Trap-Heavy)\]`\s+`\[Target Time:\s*([0-9.]+)\s*min\]`\s+`\[PYQ-Style\]`(?:\s+`\[(Hybrid\/Twist)\]`)?$/gm;
const qStarts = [];
let qm;
while ((qm = qHeaderRe.exec(step2)) !== null) {
  qStarts.push({
    index: qm.index,
    endHeader: qm.index + qm[0].length,
    number: Number(qm[1]),
    patternId: qm[2],
    format: qm[3],
    difficulty: qm[4],
    targetTimeMin: Number(qm[5]),
    isHybridTwist: Boolean(qm[6]),
  });
}
if (qStarts.length !== 48) {
  throw new Error(`Expected 48 questions in Step 2, got ${qStarts.length}`);
}

const rawQuestions = new Map();
for (let i = 0; i < qStarts.length; i += 1) {
  const cur = qStarts[i];
  const nextIndex = i + 1 < qStarts.length ? qStarts[i + 1].index : step2.length;
  let body = step2.slice(cur.endHeader, nextIndex);
  // Remove trailing module headers or standalone horizontal rules
  body = body.replace(/\n---\s*\n###\s+Module[\s\S]*$/m, '');
  body = body.replace(/\n---\s*$/m, '').trim();

  let statement = body;
  let options = [];

  if (cur.format === 'MCQ' || cur.format === 'MSQ') {
    const optStart = body.search(/^- \(A\)\s+/m);
    if (optStart === -1) {
      throw new Error(`Could not find options for Q${cur.number}`);
    }
    statement = body.slice(0, optStart).trim();
    const optBlock = body.slice(optStart).trim();
    const parsedOpts = [];
    for (const line of optBlock.split('\n')) {
      const om = line.match(/^- \(([A-D])\)\s+(.+)$/);
      if (om) {
        parsedOpts.push({ id: om[1], text: om[2].trim() });
      } else if (parsedOpts.length > 0 && line.trim()) {
        parsedOpts[parsedOpts.length - 1].text += ' ' + line.trim();
      }
    }
    if (parsedOpts.length !== 4 || parsedOpts.map((o) => o.id).join('') !== 'ABCD') {
      throw new Error(`Invalid options parsed for Q${cur.number}: ${JSON.stringify(parsedOpts)}`);
    }
    options = parsedOpts;
  }

  rawQuestions.set(cur.number, { ...cur, statement, options });
}

// 4. Parse Step 3.1 Compact Answer Key (paired 4-column chunks per row)
const keySection = md
  .split('### 3.1 Compact Answer Key')[1]
  .split('### 3.2 Fast Exam-Hall Micro-Solutions')[0];
const tableKeyMap = new Map();
const tableEntryRe = /\|\s*\*\*Q(\d+)\*\*\s*\|\s*(P\d{2})\s*\|\s*(MCQ|MSQ|NAT)\s*\|\s*\*\*([^*]+)\*\*\s*([^|]*)/g;
let tk;
while ((tk = tableEntryRe.exec(keySection)) !== null) {
  const num = Number(tk[1]);
  const patternId = tk[2];
  const format = tk[3];
  const key = tk[4].trim();
  const extra = tk[5].trim();
  const accMatch = extra.match(/accept\s+`([+-]?\d+(?:\.\d+)?)\s+to\s+([+-]?\d+(?:\.\d+)?)`/i);
  tableKeyMap.set(num, {
    patternId,
    format,
    key,
    min: accMatch ? Number(accMatch[1]) : null,
    max: accMatch ? Number(accMatch[2]) : null,
    isExact: !accMatch,
    extra,
  });
}
if (tableKeyMap.size !== 48) {
  throw new Error(`Expected 48 entries in Step 3.1 compact key, got ${tableKeyMap.size}`);
}

// 5. Parse Step 3.2 Fast Exam-Hall Micro-Solutions
const solSection = md.split('### 3.2 Fast Exam-Hall Micro-Solutions')[1];
const solHeaderRe =
  /^- \*\*Q(\d+)\*\*\s+`(P\d{2})`\s+`(MCQ|MSQ|NAT)`\s+→\s+\*\*([^*]+)\*\*(?:\s+\(accept\s+`[^`]+`\))?:\s+(.+)$/gm;
const sStarts = [];
let sm;
while ((sm = solHeaderRe.exec(solSection)) !== null) {
  sStarts.push({
    index: sm.index,
    endHeader: sm.index + sm[0].length,
    number: Number(sm[1]),
    patternId: sm[2],
    format: sm[3],
    key: sm[4].trim(),
    firstLineText: sm[5].trim(),
  });
}
if (sStarts.length !== 48) {
  throw new Error(`Expected 48 micro-solutions in Step 3.2, got ${sStarts.length}`);
}

const unitId = 'testing-of-hypotheses-2027';
const problems = [];

for (let i = 0; i < sStarts.length; i += 1) {
  const cur = sStarts[i];
  const nextIndex = i + 1 < sStarts.length ? sStarts[i + 1].index : solSection.length;
  const tail = solSection
    .slice(cur.endHeader, nextIndex)
    .split(/\n####\s+/)[0]
    .trim();

  const cmMatch = tail.match(/\*Common Mistake to Avoid:\*\s*([\s\S]+)$/);
  if (!cmMatch) {
    throw new Error(`Missing Common Mistake to Avoid in Q${cur.number}`);
  }
  const commonMistake = cmMatch[1].replace(/\s+/g, ' ').trim();
  const extraSol = tail.slice(0, cmMatch.index).trim();
  const fullSolText = extraSol ? `${cur.firstLineText} ${extraSol}` : cur.firstLineText;
  const solutionSteps = splitSolutionSteps(fullSolText);

  const rq = rawQuestions.get(cur.number);
  const tkEntry = tableKeyMap.get(cur.number);
  if (!rq || !tkEntry) throw new Error(`Missing question/key entry for Q${cur.number}`);
  if (
    rq.patternId !== cur.patternId ||
    rq.format !== cur.format ||
    tkEntry.patternId !== cur.patternId ||
    tkEntry.format !== cur.format
  ) {
    throw new Error(`Metadata mismatch at Q${cur.number}`);
  }
  if (tkEntry.key !== cur.key) {
    throw new Error(`Key mismatch at Q${cur.number}: table="${tkEntry.key}" sol="${cur.key}"`);
  }

  const pat = patternMap.get(cur.patternId);
  if (!pat) throw new Error(`Unknown pattern ${cur.patternId} at Q${cur.number}`);

  let answer;
  if (cur.format === 'MCQ') {
    answer = { kind: 'MCQ', correct: cur.key };
  } else if (cur.format === 'MSQ') {
    answer = {
      kind: 'MSQ',
      correct: cur.key
        .split(',')
        .map((s) => s.trim())
        .sort(),
    };
  } else {
    const val = Number(cur.key);
    if (!Number.isFinite(val)) {
      throw new Error(`Invalid NAT key at Q${cur.number}: ${cur.key}`);
    }
    const min = tkEntry.min !== null ? tkEntry.min : val;
    const max = tkEntry.max !== null ? tkEntry.max : val;
    const tol =
      tkEntry.min !== null
        ? Number(Math.max(Math.abs(max - val), Math.abs(val - min)).toFixed(6))
        : 0;
    answer = {
      kind: 'NAT',
      value: val,
      tol,
      min,
      max,
      display: cur.key,
      isExact: tkEntry.isExact,
    };
  }

  const marks = rq.difficulty === 'Core' ? 1 : 2;
  problems.push({
    id: `${unitId}:Q${cur.number}`,
    unitId,
    number: cur.number,
    label: `Q${cur.number}`,
    module: pat.module,
    patternId: cur.patternId,
    format: cur.format,
    difficulty: rq.difficulty,
    marks,
    targetTimeMin: rq.targetTimeMin,
    isHybridTwist: rq.isHybridTwist,
    syllabusTag: 'JAM MS 2027 · Sec. 10',
    statement: rq.statement,
    options: rq.options,
    answer,
    solutionSteps,
    commonMistake,
    spotItFast: pat.spotItFast,
    trapNote: pat.traps,
  });
}

problems.sort((a, b) => a.number - b.number);

const dataset = {
  schemaVersion: '1.0.0',
  unitId,
  title: 'Testing of Hypotheses',
  shortTitle: 'Testing of Hypotheses',
  exam: 'IIT JAM MS 2027',
  syllabusSections: 'Section 10',
  description:
    '48 high-yield, strictly JAM MS 2027-aligned PYQ-style problems covering 100% of patterns P01–P18 (Section 10, personal v2 short notes, 2005–2025 PYQs, and practice logs).',
  sourceFile: 'Testing_of_Hypotheses_JAM_MS_2027_Problem_Set.md',
  modules,
  patterns,
  problems,
};

fs.mkdirSync(path.dirname(OUT_PROBLEMS), { recursive: true });
fs.mkdirSync(path.dirname(OUT_UNITS_COPY), { recursive: true });
const json = JSON.stringify(dataset, null, 2) + '\n';
fs.writeFileSync(OUT_PROBLEMS, json, 'utf8');
fs.writeFileSync(OUT_UNITS_COPY, json, 'utf8');

console.log(
  `Extracted ${problems.length} problems across ${patterns.length} patterns & ${modules.length} modules -> ${path.relative(APP_ROOT, OUT_PROBLEMS)}`,
);
