// Marca do Rol: a cruz ao centro, sob um arco ogival, assentada sobre as linhas do rol.
import { useId } from 'react';

export function Marca({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="212 150 600 750" className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="var(--marca-1)" />
          <stop offset="0.45" stopColor="var(--marca-2)" />
          <stop offset="1" stopColor="var(--marca-3)" />
        </linearGradient>
      </defs>
      <path d="M292 812 V488 A330 330 0 0 1 512 176 A330 330 0 0 1 732 488 V812" fill="none" stroke="var(--marca-2)" strokeOpacity="0.45" strokeWidth="22" strokeLinecap="round" />
      <path d="M232 812 H792" stroke="var(--marca-2)" strokeOpacity="0.8" strokeWidth="26" strokeLinecap="round" />
      <path d="M312 872 H712" stroke="var(--marca-2)" strokeOpacity="0.45" strokeWidth="20" strokeLinecap="round" />
      <path d="M480 290 a32 32 0 0 1 64 0 V408 H640 a32 32 0 0 1 0 64 H544 V812 H480 V472 H384 a32 32 0 0 1 0 -64 H480 Z" fill={`url(#${id})`} />
    </svg>
  );
}
