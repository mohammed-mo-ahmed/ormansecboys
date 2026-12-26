import fallbackData from './fallback-data.json';
import { normalizeExamRosterName } from './normalize-name';

export { normalizeExamRosterName } from './normalize-name';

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

export function searchExamRosterFallback(query: string): ExamRosterStudent[] {
  const normalizedQuery = normalizeExamRosterName(query);
  return (fallbackData as WorkbookStudent[])
    .filter((student) => student.nameSearch.startsWith(normalizedQuery))
    .map(({ id, name, seatNumber, committee, secondLanguage, religion }) => ({
      id,
      name,
      seatNumber,
      committee,
      secondLanguage,
      religion,
    }));
}
