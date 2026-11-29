interface LogoProps {
  size?: number;
  showWordmark?: boolean;
  variant?: 'full' | 'icon';
  className?: string;
}

export function Logo({ size = 40, showWordmark = true, variant = 'full', className = '' }: LogoProps) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <LogoMark size={size} />
      {showWordmark && variant === 'full' && <LogoWordmark />}
    </div>
  );
}

export function LogoMark({ size = 40, iconOnly = false }: { size?: number; iconOnly?: boolean }) {
  // Official IntelliHVAC logo (transparent background, light-text version for the dark UI).
  // iconOnly drops the wordmark, for places where the name is already written next to the logo.
  return (
    <img
      src={iconOnly ? '/intellihvac-icon-dark.png' : '/intellihvac-logo-dark.png'}
      alt="IntelliHVAC"
      style={{ height: Math.round(size * (iconOnly ? 1.15 : 1.6)), width: 'auto' }}
      className="flex-shrink-0 select-none"
      draggable={false}
    />
  );
}

export function LogoWordmark({ size = 'md', tone = 'dark' }: { size?: 'sm' | 'md' | 'lg'; tone?: 'dark' | 'light' }) {
  const sizes = {
    sm: { main: 'text-sm', sub: 'text-[9px]' },
    md: { main: 'text-base', sub: 'text-[10px]' },
    lg: { main: 'text-2xl', sub: 'text-xs' },
  };
  const s = sizes[size];
  return (
    <div className="leading-none">
      {/* The product name is part of the official logo image, so only the tagline is shown here */}
      <p className={`font-medium text-slate-500 ${s.sub}`}>Smart HVAC Analytics Platform</p>
    </div>
  );
}
