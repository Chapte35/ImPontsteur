import type { SabotageId } from '@pont/shared';
import type { ReactNode } from 'react';

const INK = '#26343d';
const PAPER = '#fffaf0';
const RED = '#d8402a';
const YELLOW = '#f5c400';
const STEEL = '#aab6c0';

const HEXAGON = 'M24 9 37 16.5v15L24 39 11 31.5v-15z';

/** Un dessin par coup bas : on doit reconnaître l'effet sans lire. */
const DRAWINGS: Record<SabotageId, ReactNode> = {
  shoddy: (
    <>
      <path d={HEXAGON} fill={STEEL} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M26 10 20 20l7 5-6 13" fill="none" stroke={RED} strokeWidth="3.5" strokeLinejoin="round" />
    </>
  ),
  rust: (
    <>
      <path d={HEXAGON} fill="#b9652f" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <circle cx="19" cy="20" r="3.5" fill="#7c3f1c" />
      <circle cx="29" cy="25" r="4.5" fill="#7c3f1c" />
      <circle cx="21" cy="31" r="2.5" fill="#7c3f1c" />
    </>
  ),
  bomb: (
    <>
      <circle cx="22" cy="28" r="13" fill={INK} />
      <path d="M30 17c3-6 7-6 9-3" fill="none" stroke="#a5723c" strokeWidth="3.5" strokeLinecap="round" />
      <path d="m40 7 1.5 4.5L46 13l-4.5 1.500L40 19l-1.5-4.500L34 13l4.5-1.500z" fill={YELLOW} stroke={RED} strokeWidth="1.5" />
      <circle cx="17" cy="23" r="3" fill={PAPER} opacity="0.7" />
    </>
  ),
  loosen: (
    <>
      <path d="M24 5 34 11v11l-10 6-10-6V11z" fill="#ff8a2a" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M20 30h8M20 35h8M20 40h8" stroke={INK} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  badBatch: (
    <>
      <path d="M5 18h26v11H5z" fill="#c98f4e" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M36 18h7v11h-7" fill="none" stroke={RED} strokeWidth="3" strokeDasharray="4 3" />
      <path d="M31 38h12m0 0-4-3m4 3-4 3M43 38H31m0 0 4-3m-4 3 4 3" stroke={RED} strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </>
  ),
  soap: (
    <>
      <ellipse cx="24" cy="35" rx="19" ry="7" fill="#9fdcf5" stroke={INK} strokeWidth="3" />
      <circle cx="17" cy="24" r="6" fill={PAPER} stroke={INK} strokeWidth="2.5" />
      <circle cx="29" cy="19" r="8" fill={PAPER} stroke={INK} strokeWidth="2.5" />
      <circle cx="19" cy="10" r="3.5" fill={PAPER} stroke={INK} strokeWidth="2.5" />
    </>
  ),
  clock: (
    <>
      <circle cx="24" cy="24" r="17" fill={PAPER} stroke={INK} strokeWidth="3.5" />
      <path d="M24 24V7a17 17 0 0 1 14.7 8.500z" fill={RED} />
      <path d="M24 13v11l8 5" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  grandson: (
    <>
      <path d="M10 43c0-10 6-14 14-14s14 4 14 14z" fill="#ff7ab8" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <circle cx="24" cy="21" r="9" fill="#f1c9a5" stroke={INK} strokeWidth="3" />
      <path d="M13 18c0-8 5-12 11-12s11 4 11 12z" fill={YELLOW} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M35 18h7" stroke={INK} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  activists: (
    <>
      <path d="M24 26v18" stroke="#8a5a34" strokeWidth="4" strokeLinecap="round" />
      <path d="M6 7h36v20H6z" fill="#6bab5a" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <text x="24" y="22" textAnchor="middle" fontSize="13" fontWeight="800" fill={PAPER}>
        NON
      </text>
    </>
  ),
  cancelled: (
    <>
      <path d="M8 9h32v30H8z" fill="#4aa8ff" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M14 31V18h9v13M23 24h11v7" fill="none" stroke={PAPER} strokeWidth="2.5" />
      <path d="m9 10 30 28M39 10 9 38" stroke={RED} strokeWidth="4.5" strokeLinecap="round" />
    </>
  ),
};

export function SabotageIcon({ id }: { id: SabotageId }) {
  return (
    <svg className="sabotage-icon" viewBox="0 0 48 48" aria-hidden="true">
      {DRAWINGS[id]}
    </svg>
  );
}
