'use client';

import { useEffect, useRef, useState } from 'react';
import { GraduationCap, Hash, LoaderCircle, MapPin, Search, ShieldCheck, X } from 'lucide-react';

type Student = {
  id: string;
  name: string;
  seatNumber: string;
  committee: string;
  secondLanguage: string;
  religion: string;
};

type Props = {
  locale: 'ar' | 'en';
};

const copy = {
  ar: {
    title: 'اعرف لجنتك',
    subtitle: 'ابحث باسمك لمعرفة رقم الجلوس ورقم اللجنة.',
    searchLabel: 'اسم الطالب',
    placeholder: 'اكتب اسمك هنا…',
    hint: 'اكتب حرفين على الأقل لبدء البحث.',
    noResults: 'لا توجد أسماء مطابقة. جرّب كتابة الاسم بطريقة أخرى.',
    resultCount: 'اختر اسمك من النتائج:',
    seat: 'رقم الجلوس',
    committee: 'رقم اللجنة',
    language: 'اللغة الثانية',
    religion: 'الديانة',
    selected: 'بيانات الطالب',
    clear: 'بحث جديد',
    privacy: 'تُعرض بيانات الكشف المعتمدة من المدرسة: الاسم ورقم الجلوس واللجنة والديانة واللغة الثانية.',
    error: 'تعذر البحث الآن. حاول مرة أخرى بعد قليل.',
  },
  en: {
    title: 'Find your exam committee',
    subtitle: 'Search your name to find your seat number and committee.',
    searchLabel: 'Student name',
    placeholder: 'Type your name…',
    hint: 'Enter at least two characters to search.',
    noResults: 'No matching names found. Try a different spelling.',
    resultCount: 'Choose your name:',
    seat: 'Seat number',
    committee: 'Committee',
    language: 'Second language',
    religion: 'Religion',
    selected: 'Student details',
    clear: 'Start a new search',
    privacy: 'The school-approved roster details shown are name, seat number, committee, religion, and second language.',
    error: 'Search is unavailable right now. Please try again shortly.',
  },
} as const;

export default function ExamRosterLookup({ locale }: Props) {
  const t = copy[locale];
  const [query, setQuery] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [selected, setSelected] = useState<Student | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    const term = query.trim();
    if (selected || term.length < 2) return;

    const currentRequest = ++requestId.current;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/exam-roster?q=${encodeURIComponent(term)}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('Search failed');
        const data = (await response.json()) as { students?: Student[] };
        if (requestId.current === currentRequest) setStudents(data.students ?? []);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        if (requestId.current === currentRequest) setError(true);
      } finally {
        if (requestId.current === currentRequest) setLoading(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, selected]);

  function resetSearch() {
    setSelected(null);
    setQuery('');
    setStudents([]);
    setError(false);
  }

  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-12 sm:py-16" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_24px_80px_-36px_rgba(15,23,42,0.28)]">
        <div className="bg-gradient-to-br from-[#073b74] via-[#07529a] to-[#0b6ab3] px-6 py-9 text-white sm:px-10 sm:py-12">
          <div className="mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20">
            <GraduationCap aria-hidden="true" className="h-7 w-7" />
          </div>
          <p className="mb-2 text-sm font-semibold tracking-wide text-blue-100">{locale === 'ar' ? 'الأورمان الثانوية العسكرية بنين' : 'Al-Orman Secondary Military School for Boys'}</p>
          <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">{t.title}</h1>
          <p className="mt-3 max-w-xl text-sm leading-7 text-blue-100 sm:text-base">{t.subtitle}</p>
        </div>

        <div className="p-5 sm:p-9">
          <label htmlFor="student-name" className="mb-2 block text-sm font-bold text-slate-800">{t.searchLabel}</label>
          <div className="relative">
            <Search aria-hidden="true" className={`pointer-events-none absolute top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 ${locale === 'ar' ? 'right-4' : 'left-4'}`} />
            <input
              id="student-name"
              type="search"
              value={query}
              onChange={(event) => {
                const value = event.target.value;
                setQuery(value);
                setSelected(null);
                setStudents([]);
                setError(false);
                setLoading(value.trim().length >= 2);
              }}
              placeholder={t.placeholder}
              autoComplete="off"
              aria-controls="student-results"
              aria-describedby="search-hint"
              className={`h-14 w-full rounded-2xl border border-slate-300 bg-slate-50 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-100 ${locale === 'ar' ? 'pr-12 pl-12' : 'pl-12 pr-12'}`}
            />
            {loading && <LoaderCircle aria-label={locale === 'ar' ? 'جارٍ البحث' : 'Searching'} className={`absolute top-1/2 h-5 w-5 -translate-y-1/2 animate-spin text-blue-700 ${locale === 'ar' ? 'left-4' : 'right-4'}`} />}
            {!loading && query && <button type="button" onClick={resetSearch} aria-label={t.clear} className={`absolute top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 ${locale === 'ar' ? 'left-3' : 'right-3'}`}><X className="h-4 w-4" /></button>}
          </div>
          <p id="search-hint" className="mt-2 text-xs text-slate-500">{t.hint}</p>

          {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{t.error}</p>}

          {!selected && students.length > 0 && (
            <div id="student-results" className="mt-6">
              <p className="mb-3 text-sm font-bold text-slate-700">{t.resultCount}</p>
              <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-2xl border border-slate-200">
                {students.map((student) => (
                  <li key={student.id}>
                    <button type="button" onClick={() => setSelected(student)} className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-start transition hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600">
                      <span className="font-semibold text-slate-800">{student.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!selected && !loading && !error && query.trim().length >= 2 && students.length === 0 && (
            <p className="mt-5 rounded-xl bg-slate-50 px-4 py-4 text-sm text-slate-600">{t.noResults}</p>
          )}

          {selected && (
            <div className="mt-6 rounded-2xl border border-blue-100 bg-blue-50/70 p-5 sm:p-6" aria-live="polite">
              <div className="mb-5 flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm"><GraduationCap aria-hidden="true" className="h-5 w-5" /></span>
                <div>
                  <p className="text-xs font-semibold text-blue-700">{t.selected}</p>
                  <h2 className="text-lg font-extrabold text-slate-900">{selected.name}</h2>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex items-center gap-3 rounded-xl bg-white p-4">
                  <Hash aria-hidden="true" className="h-5 w-5 shrink-0 text-blue-700" />
                  <div><p className="text-xs text-slate-500">{t.seat}</p><p className="mt-1 text-lg font-extrabold text-slate-900" dir="ltr">{selected.seatNumber}</p></div>
                </div>
                <div className="flex items-center gap-3 rounded-xl bg-white p-4">
                  <MapPin aria-hidden="true" className="h-5 w-5 shrink-0 text-blue-700" />
                  <div><p className="text-xs text-slate-500">{t.committee}</p><p className="mt-1 text-lg font-extrabold text-slate-900" dir="ltr">{selected.committee}</p></div>
                </div>
                <div className="flex items-center gap-3 rounded-xl bg-white p-4 sm:col-span-2">
                  <GraduationCap aria-hidden="true" className="h-5 w-5 shrink-0 text-blue-700" />
                  <div><p className="text-xs text-slate-500">{t.language}</p><p className="mt-1 text-lg font-extrabold text-slate-900">{selected.secondLanguage}</p></div>
                </div>
                <div className="flex items-center gap-3 rounded-xl bg-white p-4 sm:col-span-2">
                  <ShieldCheck aria-hidden="true" className="h-5 w-5 shrink-0 text-blue-700" />
                  <div><p className="text-xs text-slate-500">{t.religion}</p><p className="mt-1 text-lg font-extrabold text-slate-900">{selected.religion}</p></div>
                </div>
              </div>
              <button type="button" onClick={resetSearch} className="mt-5 rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-bold text-blue-800 transition hover:bg-blue-100">{t.clear}</button>
            </div>
          )}

          <div className="mt-7 flex items-start gap-2 border-t border-slate-100 pt-5 text-xs leading-6 text-slate-500">
            <ShieldCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <p>{t.privacy}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
