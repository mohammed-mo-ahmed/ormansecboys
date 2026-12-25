// Import only the school-approved public exam fields from the workbook.
// Usage: npx tsx scripts/seed-exam-roster.ts --file "/path/to/roster.xlsx"
import 'dotenv/config';
import * as XLSX from 'xlsx';
import { getDb } from '../src/lib/firebase/admin';

const fileIndex = process.argv.indexOf('--file');
const filePath = fileIndex >= 0 ? process.argv[fileIndex + 1] : undefined;
const dryRun = process.argv.includes('--dry-run');
if (typeof filePath !== 'string' || !filePath) {
  throw new Error('Pass the workbook path with --file "path/to/roster.xlsx".');
}

function normalizeName(value: string): string {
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

async function main() {
  const workbook = XLSX.readFile(filePath as string);
  const sheet = workbook.Sheets['جميع الطلاب'];
  if (!sheet) throw new Error('Workbook is missing the "جميع الطلاب" sheet.');

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null });
  const students = rows.map((row, index) => {
    const name = String(row['اسم الطالب'] ?? '').replace(/\s+/g, ' ').trim();
    const seatNumber = String(row['رقم الجلوس'] ?? '').trim();
    const committee = String(row['اللجنة'] ?? '').trim();
    const secondLanguage = String(row['اللغة الثانية'] ?? '').trim();
    const religion = String(row['الديانة'] ?? '').trim();
    if (!name || !seatNumber || !committee || !secondLanguage || !religion) {
      throw new Error(`Missing required public field at worksheet data row ${index + 2}.`);
    }
    if (!/^\d+$/.test(seatNumber) || !/^\d+$/.test(committee)) {
      throw new Error(`Seat number or committee is not numeric at worksheet data row ${index + 2}.`);
    }
    // Signature / notes are intentionally excluded; only approved roster fields are stored.
    return { name, seatNumber, committee, secondLanguage, religion, nameSearch: normalizeName(name) };
  });

  const seatNumbers = new Set(students.map((student) => student.seatNumber));
  if (seatNumbers.size !== students.length) {
    throw new Error('Duplicate seat numbers found; no data was written.');
  }
  if (students.length === 0) throw new Error('No student rows found; no data was written.');

  if (dryRun) {
    console.log(`Validated ${students.length} roster records. No Firebase access or writes were performed.`);
    console.log('Fields: name, seatNumber, committee, religion, secondLanguage, nameSearch.');
    return;
  }

  const collection = getDb().collection('examRoster');
  const current = await collection.get();
  const incomingIds = new Set(students.map((student) => student.seatNumber));
  const db = getDb();

  // Remove stale roster entries, then replace every document with an explicit field whitelist.
  const batchSize = 400;

  // Firestore batches are capped at 500 operations; stale deletes are chunked separately.
  const stale = current.docs.filter((doc) => !incomingIds.has(doc.id));
  for (let start = 0; start < stale.length; start += batchSize) {
    const batch = db.batch();
    for (const doc of stale.slice(start, start + batchSize)) batch.delete(doc.ref);
    await batch.commit();
  }
  for (let start = 0; start < students.length; start += batchSize) {
    const batch = db.batch();
    for (const student of students.slice(start, start + batchSize)) {
      batch.set(collection.doc(student.seatNumber), student);
    }
    await batch.commit();
  }

  console.log(`Imported ${students.length} public exam-roster records to ${collection.path}.`);
  console.log('Stored fields: name, seatNumber, committee, religion, secondLanguage, nameSearch.');
}

main().catch((error) => {
  console.error('Exam roster import failed:', error);
  process.exit(1);
});
