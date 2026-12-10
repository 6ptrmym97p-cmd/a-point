/** Het logo: de à met het kaaspuntje als accent (public/favicon.svg, gemaakt door scripts/logo.py) en de naam. */
export function Wordmark({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const lg = size === 'lg';
  return (
    <span className={`flex items-center ${lg ? 'gap-3' : 'gap-2.5'}`}>
      <img src="favicon.svg" alt="" className={lg ? 'h-10 w-10' : 'h-8 w-8'} />
      <span className={`font-serif leading-none tracking-[-0.035em] text-crust ${lg ? 'text-[27px]' : 'text-[23px]'}`}>à point</span>
    </span>
  );
}
