import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';

export type ExamRosterStudent = {
  id: string;
  name: string;
  seatNumber: string;
  committee: string;
  secondLanguage: string;
  religion: string;
};

type WorkbookStudent = ExamRosterStudent & {
  nameSearch: string;
};

const WORKBOOK_PATH = path.join(
  process.cwd(),
  'temporary-private-backup',
  'exam-roster.xlsx',
);

let cachedStudents: WorkbookStudent[] | null = null;

export function normalizeExamRosterName(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

function readWorkbookStudents(): WorkbookStudent[] {
  if (cachedStudents) return cachedStudents;

  if (!fs.existsSync(WORKBOOK_PATH)) {
    throw new Error(`Exam roster fallback workbook not found: ${WORKBOOK_PATH}`);
  }

  const workbook = XLSX.readFile(WORKBOOK_PATH);
  const sheetName = workbook.SheetNames.find((name) =>
    name.includes('الجلوس') || name.includes('جميع'),
  );
  if (!sheetName) throw new Error('Exam roster fallback workbook has no recognized sheet.');

  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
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
      if (header === 'م' || header.includes('رقم الجلوس') || header.includes('رقم')) {
        seatColumn = seatColumn === -1 ? column : seatColumn;
      }
      if (header.includes('اسم الطالب')) nameColumn = column;
      if (header.includes('الديانة')) religionColumn = column;
      if (header.includes('اللجنة') || header.includes('لجنة')) committeeColumn = column;
      if (header.includes('اللغة') || header.includes('الاجنبية') || header.includes('الأجنبية')) {
        languageColumn = column;
      }
    });

    if (nameColumn !== -1 && religionColumn !== -1 && committeeColumn !== -1 && languageColumn !== -1) {
      break;
    }
  }

  if (seatColumn === -1 || nameColumn === -1 || religionColumn === -1
    || committeeColumn === -1 || languageColumn === -1) {
    throw new Error('Exam roster fallback workbook columns could not be identified.');
  }

  const students: WorkbookStudent[] = [];
  for (const row of rows) {
    if (!Array.isArray(row)) continue;
    const seatNumber = String(row[seatColumn] ?? '').trim();
    const name = String(row[nameColumn] ?? '').replace(/\s+/g, ' ').trim();
    const committee = String(row[committeeColumn] ?? '').trim();
    const secondLanguage = String(row[languageColumn] ?? '').replace(/\s+/g, ' ').trim();
    const religion = String(row[religionColumn] ?? '').replace(/\s+/g, ' ').trim();

    if (!/^\d+$/.test(seatNumber) || !name || !committee || !secondLanguage || !religion) continue;

    students.push({
      id: seatNumber,
      name,
      seatNumber,
      committee,
      secondLanguage,
      religion,
      nameSearch: normalizeExamRosterName(name),
    });
  }

  if (students.length === 0) {
    throw new Error('Exam roster fallback workbook contains no student records.');
  }

  cachedStudents = students;
  return students;
}

export function searchExamRosterFallback(query: string, limit = 8): ExamRosterStudent[] {
  const normalizedQuery = normalizeExamRosterName(query);
  return readWorkbookStudents()
    .filter((student) => student.nameSearch.startsWith(normalizedQuery))
    .slice(0, limit)
    .map(({ id, name, seatNumber, committee, secondLanguage, religion }) => ({
      id,
      name,
      seatNumber,
      committee,
      secondLanguage,
      religion,
    }));
}
