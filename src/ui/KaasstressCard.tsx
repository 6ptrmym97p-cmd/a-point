import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { t } from '../i18n';
import { grapje } from '../lib/grapje';
import { CheeseArt } from './CheeseArt';

/** Naar Kaasstress: kies wat je wilt, de app streept kazen weg tot er een paar overblijven. */
export function KaasstressCard({ className = '' }: { className?: string }) {
  const navigate = useNavigate();
  // De helft van de keren een grapje als kop; de uitleg eronder blijft altijd staan.
  const [title] = useState(() => (Math.random() < 0.5 ? grapje('kaasstress') : undefined) ?? t('Kaasstress?'));
  return (
    <button
      type="button"
      onClick={() => navigate('/zin')}
      className={`flex w-full items-center gap-2 overflow-hidden rounded-card bg-curd pl-5 text-left text-crust transition hover:brightness-[0.98] active:scale-[0.99] lg:pl-7 ${className}`}
    >
      <span className="min-w-0 flex-1 py-4 lg:py-5">
        <span className="block font-serif text-[24px] leading-tight lg:text-[30px]">{title}</span>
        <span className="mt-0.5 flex items-center gap-1 text-[15px] font-medium">
          {t('Vind je kaas in een paar tikken')} <ChevronRight size={16} />
        </span>
      </span>
      <CheeseArt style="halfhard" className="-mr-3 w-32 shrink-0 translate-y-3 lg:w-40" />
    </button>
  );
}
