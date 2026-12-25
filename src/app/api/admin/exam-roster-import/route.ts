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

function normalizeSecondLanguage(value: string): 'german' | 'french' | 'italian' | 'spanish' | null {
  const language = value.toLowerCase();
  if (language.includes('فرن') || language.includes('french')) return 'french';
  if (language.includes('ألمان') || language.includes('المان') || language.includes('german')) return 'german';
  if (language.includes('إيط') || language.includes('ايط') || language.includes('italian')) return 'italian';
  if (language.includes('إسب') || language.includes('اسب') || language.includes('spanish')) return 'spanish';
  return null;
}

async function importIntoStudents(roster: ExamRosterRow[]): Promise<void> {
  const db = getDb();
  const collection = db.collection('students');
  const existing = await collection.where('grade', '==', 'grade1').get();
  const bySeatNumber = new Map<string, (typeof existing.docs)[number]>();
  for (const doc of existing.docs) {
    const seatNumber = String(doc.data().seatNumber ?? '').trim();
    if (seatNumber && !bySeatNumber.has(seatNumber)) bySeatNumber.set(seatNumber, doc);
  }

  const now = Date.now();
  for (let start = 0; start < roster.length; start += 400) {
    const batch = db.batch();
    for (const student of roster.slice(start, start + 400)) {
      const previous = bySeatNumber.get(student.seatNumber);
      const old = previous?.data() ?? {};
      const reference = previous?.ref ?? collection.doc();
      batch.set(reference, {
        nationalId: String(old.nationalId ?? ''),
        code: old.code ?? null,
        name: student.name,
        grade: 'grade1',
        classroom: old.classroom ?? null,
        seatNumber: student.seatNumber,
        committee: student.committee,
        religion: student.religion,
        branch: old.branch ?? null,
        studentType: old.studentType ?? null,
        secondLang: normalizeSecondLanguage(student.secondLanguage) ?? old.secondLang ?? null,
        secondLanguage: student.secondLanguage,
        phone: old.phone ?? null,
        parentPhone: old.parentPhone ?? null,
        path: old.path ?? null,
        specialtySubject: old.specialtySubject ?? null,
        pathConfirmedAt: old.pathConfirmedAt ?? null,
        pathChosenAt: old.pathChosenAt ?? null,
        total: old.total ?? null,
        nameSearch: student.nameSearch,
        createdAt: old.createdAt ?? now,
        updatedAt: now,
      });
    }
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

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'تعذر قراءة بيانات الطلب.' }, { status: 400 });
  }

  const mode = form.get('mode');
  if (mode === 'migrate-existing') {
    try {
      const snapshot = await getDb().collection('examRoster').get();
      if (snapshot.empty) {
        return NextResponse.json({ error: 'لا يوجد كشف محفوظ لنقله.' }, { status: 404 });
      }

      const students = snapshot.docs.map((doc): ExamRosterRow => {
        const data = doc.data();
        const name = String(data.name ?? '').replace(/\s+/g, ' ').trim();
        const seatNumber = String(data.seatNumber ?? '').trim();
        const committee = String(data.committee ?? '').trim();
        const religion = String(data.religion ?? '').trim();
        const secondLanguage = String(data.secondLanguage ?? '').trim();
        if (!name || !/^\d{1,8}$/.test(seatNumber) || !/^\d{1,4}$/.test(committee)
          || !religion || !secondLanguage) {
          throw new Error('يوجد سجل محفوظ غير مكتمل؛ لم يتم نقل الكشف.');
        }
        return { name, seatNumber, committee, religion, secondLanguage, nameSearch: normalizeName(name) };
      });
      if (new Set(students.map((student) => student.seatNumber)).size !== students.length) {
        return NextResponse.json({ error: 'يوجد تكرار في أرقام الجلوس بالكشف المحفوظ.' }, { status: 400 });
      }

      await importIntoStudents(students);
      return NextResponse.json({ count: students.length, imported: true }, {
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      });
    } catch (error) {
      if (error instanceof Error && error.message.includes('غير مكتمل')) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      console.error('Saved exam roster migration failed:', error);
      return NextResponse.json({ error: 'تعذر نقل الكشف المحفوظ إلى ملفات الطلاب الأساسية.' }, { status: 503 });
    }
  }

  let students: ExamRosterRow[];
  try {
    const file = form.get('file');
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
    await importIntoStudents(students);
    return NextResponse.json({ count: students.length, imported: true }, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (error) {
    console.error('Admin exam roster import failed:', error);
    return NextResponse.json({ error: 'تعذر استيراد الكشف إلى قاعدة البيانات. تحقق من اتصال Firebase ثم حاول لاحقًا.' }, { status: 503 });
  }
}
