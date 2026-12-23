import { LOGO_HEIGHT, LOGO_PATH, LOGO_WIDTH } from '@/data/logo';

export const Logo = ({ className }: { className?: string }) => (
  <svg className={className} viewBox={`0 0 ${LOGO_WIDTH} ${LOGO_HEIGHT}`} role="img" aria-label="Synthmic">
    <path d={LOGO_PATH} fill="currentColor" fillRule="evenodd" />
  </svg>
);
