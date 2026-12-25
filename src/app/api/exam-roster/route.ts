import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/firebase/admin';

export const runtime = 'nodejs';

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

export async function GET(request: NextRequest) {
  const rawQuery = request.nextUrl.searchParams.get('q') ?? '';
  const query = normalizeName(rawQuery);

  if (query.length < 2) {
    return NextResponse.json({ students: [] }, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  }
  if (query.length > 64) {
    return NextResponse.json({ error: 'Search query is too long.' }, { status: 400 });
  }

  try {
    // Search only primary student records in grade one; the other grades are
    // never considered by this public exam-roster lookup.
    const snapshot = await getDb()
      .collection('students')
      .where('grade', '==', 'grade1')
      .get();

    // Whitelist the fields the school approved for the student roster page.
    const students = snapshot.docs.map((doc) => {
      const data = doc.data();
      const name = String(data.name ?? '');
      const nameSearch = String(data.nameSearch ?? normalizeName(name));
      return {
        id: doc.id,
        name,
        seatNumber: String(data.seatNumber ?? ''),
        committee: String(data.committee ?? ''),
        secondLanguage: String(data.secondLanguage ?? ''),
        religion: String(data.religion ?? ''),
        nameSearch,
      };
    })
      .filter((student) => student.nameSearch.startsWith(query))
      .sort((a, b) => a.nameSearch.localeCompare(b.nameSearch, 'ar'))
      .slice(0, 8)
      .map((student) => ({
        id: student.id,
        name: student.name,
        seatNumber: student.seatNumber,
        committee: student.committee,
        secondLanguage: student.secondLanguage,
        religion: student.religion,
      }));

    return NextResponse.json({ students }, {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('Exam roster lookup failed:', error);
    return NextResponse.json({ error: 'Lookup unavailable.' }, { status: 503 });
  }
}
