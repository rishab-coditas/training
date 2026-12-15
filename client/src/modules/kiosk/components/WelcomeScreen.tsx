import { Button } from '@/components/ui/Button';
import { t } from '../kiosk.messages';

export interface WelcomeScreenProps {
  onInterview: () => void;
  onOther: () => void;
  companyName?: string;
}

export function WelcomeScreen({ onInterview, onOther, companyName = 'Visitor Registry' }: WelcomeScreenProps) {
  return (
    <section className="flex w-full max-w-2xl flex-col items-center gap-10 text-center" aria-labelledby="kiosk-welcome">
      <div>
        <p className="text-3xl font-bold tracking-tight">{companyName}</p>
        <h1 id="kiosk-welcome" className="mt-2 text-4xl font-semibold">
          {t('welcome.title')}
        </h1>
        <p className="mt-2 text-slate-700">{t('welcome.subtitle')}</p>
      </div>
      <div className="flex w-full flex-col gap-6">
        <Button size="xl" className="min-h-24 w-full text-3xl" onClick={onInterview}>
          {t('welcome.interview')}
        </Button>
        <Button size="xl" variant="secondary" className="min-h-24 w-full border-2 text-3xl" onClick={onOther}>
          {t('welcome.other')}
        </Button>
      </div>
    </section>
  );
}
