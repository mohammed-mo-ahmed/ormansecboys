'use client';

import { useState } from 'react';
import { AlertCircle, CheckCircle2, Database, FileSpreadsheet, LoaderCircle, ShieldCheck, Upload } from 'lucide-react';

type Props = { locale: string };
type Result = { count?: number; error?: string; imported?: boolean };

const text = {
  ar: {
    title: 'استيراد كشف لجان الامتحانات',
    intro: 'ارفع ملف الكشف لإضافة الطلاب إلى ملفات الطلاب الأساسية كطلاب في الصف الأول الثانوي.',
    chooseFile: 'اختر ملف الكشف (.xlsx)',
    preview: 'فحص الملف',
    checking: 'جارٍ فحص الملف…',
    count: 'سجلًا صالحًا للاستيراد',
    commit: 'تأكيد الاستيراد إلى Firebase',
    importing: 'جارٍ الاستيراد…',
    success: 'تم استيراد السجلات بنجاح.',
    migrateSaved: 'نقل الكشف المحفوظ إلى ملفات الطلاب الأساسية',
    migrating: 'جارٍ نقل الكشف المحفوظ…',
    migrationInfo: 'لو كنت رفعت الكشف قبل كده، انقله مباشرةً من Firebase بدل إعادة رفع الملف.',
    migrationConfirm: 'سيتم نقل الكشف المحفوظ إلى ملفات الصف الأول ومطابقة السجلات برقم الجلوس، دون حذف سجلات الطلاب الأخرى. هل تريد المتابعة؟',
    error: 'تعذر فحص الملف. تأكد من اختيار كشف صحيح.',
    warningTitle: 'قبل التأكيد',
    warning: 'سيُضاف الطلاب إلى ملفات الطلاب الأساسية أو تُحدّث سجلاتهم المطابقة برقم الجلوس، ولن تُحذف سجلات باقي الطلاب. الحقول غير الموجودة في الكشف ستظل فارغة، وتُنقل الأسماء وأرقام الجلوس واللجان والديانة واللغة الثانية فقط؛ ولا تُنقل الملاحظات أو التوقيعات.',
    privacy: 'هذه الأداة متاحة لمسؤولي المدرسة المسجلين فقط. ارفع الكشف الرسمي على اتصال آمن، ولا تشارك رابط لوحة الإدارة.',
    needFile: 'اختر ملف Excel أولًا.',
  },
  en: {
    title: 'Import exam committee roster',
    intro: 'Upload the roster to add these students to the primary student records as first-grade students.',
    chooseFile: 'Choose roster file (.xlsx)',
    preview: 'Validate file',
    checking: 'Validating file…',
    count: 'valid records ready to import',
    commit: 'Confirm import to Firebase',
    importing: 'Importing…',
    success: 'Roster records were imported successfully.',
    migrateSaved: 'Move saved roster to primary student records',
    migrating: 'Moving saved roster…',
    migrationInfo: 'If you uploaded the roster earlier, move it directly from Firebase instead of uploading the workbook again.',
    migrationConfirm: 'The saved roster will be moved into first-grade records and matched by seat number. Other student records will not be deleted. Continue?',
    error: 'Could not validate the file. Check that it is a valid roster.',
    warningTitle: 'Before confirming',
    warning: 'Students will be added to the primary student records or updated by matching seat number. Other student records will not be deleted. Fields missing from the roster remain blank; only names, seat numbers, committees, religion, and second language are imported. Notes and signatures are excluded.',
    privacy: 'This tool is available only to signed-in school administrators. Upload the official roster over a secure connection and do not share the admin link.',
    needFile: 'Choose an Excel file first.',
  },
} as const;

export default function ExamRosterImport({ locale }: Props) {
  const isAr = locale === 'ar';
  const t = text[isAr ? 'ar' : 'en'];
  const [file, setFile] = useState<File | null>(null);
  const [validatedCount, setValidatedCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  async function send(mode: 'preview' | 'commit' | 'migrate-existing') {
    const migratingExisting = mode === 'migrate-existing';
    if (!migratingExisting && !file) {
      setMessage({ kind: 'error', text: t.needFile });
      return;
    }
    if (mode === 'commit' && !window.confirm(`${t.warningTitle}\n\n${t.warning}`)) return;
    if (migratingExisting && !window.confirm(t.migrationConfirm)) return;

    setBusy(true);
    setMessage(null);
    try {
      const body = new FormData();
      if (!migratingExisting && file) body.set('file', file);
      body.set('mode', mode);
      const response = await fetch('/api/admin/exam-roster-import', {
        method: 'POST',
        body,
        cache: 'no-store',
      });
      const result = (await response.json()) as Result;
      if (!response.ok) throw new Error(result.error || t.error);
      if (mode === 'preview') {
        setValidatedCount(result.count ?? 0);
      } else {
        setValidatedCount(null);
        if (mode === 'commit') {
          setFile(null);
          const input = document.getElementById('exam-roster-file') as HTMLInputElement | null;
          if (input) input.value = '';
        }
        setMessage({ kind: 'success', text: `${result.count ?? 0} — ${t.success}` });
      }
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : t.error });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-3xl" dir={isAr ? 'rtl' : 'ltr'}>
      <header className="mb-6">
        <h1 className="text-2xl font-extrabold text-slate-900">{t.title}</h1>
        <p className="mt-2 text-sm leading-7 text-slate-600">{t.intro}</p>
      </header>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <label htmlFor="exam-roster-file" className="mb-2 block text-sm font-bold text-slate-800">{t.chooseFile}</label>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            id="exam-roster-file"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setValidatedCount(null);
              setMessage(null);
            }}
            className="block w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-3 text-sm text-slate-700 file:me-3 file:rounded-lg file:border-0 file:bg-blue-100 file:px-3 file:py-2 file:font-semibold file:text-blue-800"
          />
          <button
            type="button"
            onClick={() => void send('preview')}
            disabled={busy || !file}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0652ba] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#05439a] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
            {busy ? t.checking : t.preview}
          </button>
        </div>

        {validatedCount !== null && (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4" aria-live="polite">
            <p className="flex items-center gap-2 font-bold text-emerald-900"><CheckCircle2 className="h-5 w-5" />{validatedCount} {t.count}</p>
            <button
              type="button"
              onClick={() => void send('commit')}
              disabled={busy}
              className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:opacity-50"
            >
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {busy ? t.importing : t.commit}
            </button>
          </div>
        )}

        <div className="mt-5 border-t border-slate-100 pt-5">
          <p className="mb-3 text-sm leading-6 text-slate-600">{t.migrationInfo}</p>
          <button
            type="button"
            onClick={() => void send('migrate-existing')}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-5 py-3 text-sm font-bold text-blue-900 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
            {busy ? t.migrating : t.migrateSaved}
          </button>
        </div>

        {message && (
          <p role="status" className={`mt-5 flex items-start gap-2 rounded-xl p-4 text-sm leading-6 ${message.kind === 'success' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
            {message.kind === 'success' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
            {message.text}
          </p>
        )}

        <div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-950">
          <p className="font-bold">{t.warningTitle}</p>
          <p className="mt-1">{t.warning}</p>
        </div>

        <p className="mt-5 flex items-start gap-2 text-xs leading-6 text-slate-500">
          <ShieldCheck className="mt-1 h-4 w-4 shrink-0 text-emerald-700" />
          {t.privacy}
        </p>
      </div>
    </section>
  );
}
