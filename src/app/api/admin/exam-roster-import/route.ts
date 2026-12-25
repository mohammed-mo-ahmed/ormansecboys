import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { getDb } from '@/lib/firebase/admin';
import { isAdminFromRequest, isTrustedOrigin } from '@/lib/auth/session';

export const runtime = 'nodejs';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 2000;

type ExamRosterRow = {
  name: string;
  seatNumber: string;
  committee: string;
  religion: string;
  secondLanguage: string;
  nameSearch: string;
};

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

function parseWorkbook(buffer: Buffer): ExamRosterRow[] {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets['جميع الطلاب'];
  if (!sheet) throw new Error('الملف لا يحتوي على ورقة «جميع الطلاب».');

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null });
  if (rows.length === 0 || rows.length > MAX_ROWS) {
    throw new Error(`عدد الصفوف غير صالح (الحد الأقصى ${MAX_ROWS}).`);
  }

  const students = rows.map((row, index): ExamRosterRow => {
    const name = String(row['اسم الطالب'] ?? '').replace(/\s+/g, ' ').trim();
    const seatNumber = String(row['رقم الجلوس'] ?? '').trim();
    const committee = String(row['اللجنة'] ?? '').trim();
    const religion = String(row['الديانة'] ?? '').trim();
    const secondLanguage = String(row['اللغة الثانية'] ?? '').trim();

    if (!name || !seatNumber || !committee || !religion || !secondLanguage) {
      throw new Error(`توجد بيانات مطلوبة ناقصة في صف الكشف ${index + 2}.`);
    }
    if (!/^\d{1,8}$/.test(seatNumber) || !/^\d{1,4}$/.test(committee)) {
      throw new Error(`رقم جلوس أو لجنة غير صالح في صف الكشف ${index + 2}.`);
    }
    if (name.length > 160 || religion.length > 80 || secondLanguage.length > 80) {
      throw new Error(`توجد قيمة أطول من المسموح بها في صف الكشف ${index + 2}.`);
    }

    return {
      name,
      seatNumber,
      committee,
      religion,
      secondLanguage,
      nameSearch: normalizeName(name),
    };
  });

  if (new Set(students.map((student) => student.seatNumber)).size !== students.length) {
    throw new Error('يوجد تكرار في أرقام الجلوس؛ لم يتم تعديل البيانات.');
  }
  return students;
}

async function replaceRoster(students: ExamRosterRow[]): Promise<void> {
  const db = getDb();
  const collection = db.collection('examRoster');
  const current = await collection.get();
  const incomingIds = new Set(students.map((student) => student.seatNumber));
  const stale = current.docs.filter((doc) => !incomingIds.has(doc.id));

  for (let start = 0; start < students.length; start += 400) {
    const batch = db.batch();
    for (const student of students.slice(start, start + 400)) {
      batch.set(collection.doc(student.seatNumber), student);
    }
    await batch.commit();
  }
  for (let start = 0; start < stale.length; start += 400) {
    const batch = db.batch();
    for (const doc of stale.slice(start, start + 400)) batch.delete(doc.ref);
    await batch.commit();
  }
}

export async function POST(request: NextRequest) {
  if (!isTrustedOrigin(request)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  if (!isAdminFromRequest(request)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > MAX_FILE_BYTES + 64 * 1024) {
    return NextResponse.json({ error: 'حجم الملف أكبر من المسموح (5 ميجابايت).' }, { status: 413 });
  }

  let students: ExamRosterRow[];
  try {
    const form = await request.formData();
    const file = form.get('file');
    const mode = form.get('mode');
    if (!(file instanceof File) || !file.name.toLowerCase().endsWith('.xlsx')) {
      return NextResponse.json({ error: 'اختر ملف Excel بصيغة .xlsx.' }, { status: 400 });
    }
    if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: 'حجم الملف يجب أن يكون أقل من 5 ميجابايت.' }, { status: 413 });
    }

    students = parseWorkbook(Buffer.from(await file.arrayBuffer()));
    if (mode === 'preview') {
      return NextResponse.json({ count: students.length }, {
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      });
    }
    if (mode !== 'commit') {
      return NextResponse.json({ error: 'نوع العملية غير صالح.' }, { status: 400 });
    }
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'الملف غير صالح.' }, { status: 400 });
  }

  try {
    await replaceRoster(students);
    return NextResponse.json({ count: students.length, imported: true }, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (error) {
    console.error('Admin exam roster import failed:', error);
    return NextResponse.json({ error: 'تعذر استيراد الكشف إلى قاعدة البيانات. تحقق من اتصال Firebase ثم حاول لاحقًا.' }, { status: 503 });
  }
}
