import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/firebase/admin';
import {
  normalizeExamRosterName,
  searchExamRosterFallback,
} from '@/lib/exam-roster/workbook-fallback';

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
    // The exam roster importer adds nameSearch only to its grade-one records.
    // Use the single-field index so each lookup reads at most eight matches
    // instead of scanning every grade-one student for each keystroke.
    const snapshot = await getDb()
      .collection('students')
      .where('nameSearch', '>=', query)
      .where('nameSearch', '<=', `${query}\uf8ff`)
      .orderBy('nameSearch')
      .limit(8)
      .get();

    // Whitelist the fields the school approved for the student roster page.
    const students = snapshot.docs.filter((doc) => doc.data().grade === 'grade1').map((doc) => {
      const data = doc.data();
      const name = String(data.name ?? '');
      return {
        id: doc.id,
        name,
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
    try {
      const students = searchExamRosterFallback(query);
      return NextResponse.json({ students }, {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
          'X-Content-Type-Options': 'nosniff',
          'X-Roster-Source': 'workbook-fallback',
        },
      });
    } catch (fallbackError) {
      console.error('Exam roster fallback failed:', fallbackError);
    }
    return NextResponse.json({ error: 'Lookup unavailable.' }, { status: 503 });
  }
}
