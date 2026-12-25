import { setRequestLocale } from 'next-intl/server';
import { AdminPagesShell } from '@/features/admin/components/AdminPagesShell';
import ExamRosterImport from '@/features/admin/components/ExamRosterImport';

type Props = { params: Promise<{ locale: string }> };

export default async function ExamRosterImportPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <AdminPagesShell locale={locale}>
      <ExamRosterImport locale={locale} />
    </AdminPagesShell>
  );
}
