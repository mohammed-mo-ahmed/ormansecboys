import * as XLSX from 'xlsx';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeExamRosterName } from '../src/lib/exam-roster/normalize-name';

const workbookPath = path.join(process.cwd(), 'temporary-private-backup', 'exam-roster.xlsx');
const outputPath = path.join(process.cwd(), 'src', 'lib', 'exam-roster', 'fallback-data.json');

const workbook = XLSX.readFile(workbookPath);
const sheetName = workbook.SheetNames.find((name) =>
  name.includes('الجلوس') || name.includes('جميع'),
);
if (!sheetName) throw new Error('Workbook sheet not found.');

const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
  header: 1,
  defval: null,
});

let seatColumn = -1;
let nameColumn = -1;
let religionColumn = -1;
let committeeColumn = -1;
let languageColumn = -1;

for (const row of rows) {
  if (!Array.isArray(row)) continue;
  row.forEach((value, column) => {
    const header = String(value ?? '').trim();
    if (header === 'م') seatColumn = column;
    if (header.includes('اسم الطالب')) nameColumn = column;
    if (header.includes('الديانة')) religionColumn = column;
    if (header.includes('اللجنة') || header.includes('لجنة')) committeeColumn = column;
    if (header.includes('اللغة') || header.includes('الاجنبية') || header.includes('الأجنبية')) {
      languageColumn = column;
    }
  });
  if (seatColumn !== -1 && nameColumn !== -1 && religionColumn !== -1
    && committeeColumn !== -1 && languageColumn !== -1) break;
}

if (seatColumn === -1 || nameColumn === -1 || religionColumn === -1
  || committeeColumn === -1 || languageColumn === -1) {
  throw new Error('Workbook columns could not be identified.');
}

const students = rows.flatMap((row) => {
  if (!Array.isArray(row)) return [];
  const seatNumber = String(row[seatColumn] ?? '').trim();
  const name = String(row[nameColumn] ?? '').replace(/\s+/g, ' ').trim();
  const committee = String(row[committeeColumn] ?? '').trim();
  const secondLanguage = String(row[languageColumn] ?? '').replace(/\s+/g, ' ').trim();
  const religion = String(row[religionColumn] ?? '').replace(/\s+/g, ' ').trim();
  if (!/^\d+$/.test(seatNumber) || !name || !committee || !secondLanguage || !religion) return [];
  return [{
    id: seatNumber,
    name,
    seatNumber,
    committee,
    secondLanguage,
    religion,
    nameSearch: normalizeExamRosterName(name),
  }];
});

fs.writeFileSync(outputPath, `${JSON.stringify(students, null, 2)}\n`);
console.log(`Generated ${students.length} fallback roster records.`);
