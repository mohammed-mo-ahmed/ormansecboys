import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { siteConfig } from '@/config/site';
import ExamRosterLookup from '@/features/exam-roster/components/ExamRosterLookup';

type Props = {
  params: Promise<{ locale: 'ar' | 'en' }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'examRoster.meta' });
  return {
    title: t('title'),
    description: t('description'),
    robots: { index: false, follow: false },
    openGraph: {
      title: t('title'),
      description: t('description'),
      url: `${siteConfig.url}/${locale}/exam-roster`,
      images: [{ url: siteConfig.ogImage }],
    },
    alternates: {
      canonical: `/${locale}/exam-roster`,
      languages: { ar: '/ar/exam-roster', en: '/en/exam-roster' },
    },
  };
}

export default async function ExamRosterPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ExamRosterLookup locale={locale} />;
}
