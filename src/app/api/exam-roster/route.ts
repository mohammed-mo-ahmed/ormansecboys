import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/firebase/admin';
import { normalizeExamRosterName } from '@/lib/exam-roster/normalize-name';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const rawQuery = request.nextUrl.searchParams.get('q') ?? '';
  const query = normalizeExamRosterName(rawQuery);

  if (query.length < 2) {
    return NextResponse.json({ students: [] }, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  }
  if (query.length > 64) {
    return NextResponse.json({ error: 'Search query is too long.' }, { status: 400 });
  }

  try {
    const snapshot = await getDb()
      .collection('students')
      .where('nameSearch', '>=', query)
      .where('nameSearch', '<=', `${query}\uf8ff`)
      .orderBy('nameSearch')
      .get();

    // Return only the fields approved for the public student roster page.
    const students = snapshot.docs
      .filter((doc) => doc.data().grade === 'grade1')
      .map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          name: String(data.name ?? ''),
          seatNumber: String(data.seatNumber ?? ''),
          committee: String(data.committee ?? ''),
          secondLanguage: String(data.secondLanguage ?? ''),
          religion: String(data.religion ?? ''),
        };
      });

    return NextResponse.json({ students }, {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('Exam roster lookup failed:', error);
    return NextResponse.json({ error: 'Lookup unavailable.' }, {
      status: 503,
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  }
}
