import fallbackData from './fallback-data.json';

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

export function searchExamRosterFallback(query: string, limit = 8): ExamRosterStudent[] {
  const normalizedQuery = normalizeExamRosterName(query);
  return (fallbackData as WorkbookStudent[])
    .filter((student) => student.nameSearch.includes(normalizedQuery))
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
