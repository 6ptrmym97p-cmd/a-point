import type { ReactNode } from 'react';

/** Een korte, groene melding bovenaan een scherm, bijvoorbeeld net na opslaan of uitloggen. */
export function Banner({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <p role="status" className="mb-4 flex items-center gap-2 rounded-xl bg-herb/12 px-4 py-3 text-[15px] font-medium text-herb [&_svg]:shrink-0">
      {icon}
      {children}
    </p>
  );
}
