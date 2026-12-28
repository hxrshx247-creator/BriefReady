import type { ReactNode } from "react";

const icon = (paths: ReactNode) => () => (
  <svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
    {paths}
  </svg>
);

export const Arrow = icon(<path d="M2.5 8h11M9 3.500 13.500 8 9 12.500" />);
export const Tick = icon(<path d="m3 8.500 3.250 3.250L13 5" />);
export const Question = icon(
  <>
    <path d="M5.250 5.500a2.750 2.750 0 1 1 4.100 2.400C8.400 8.450 8 8.900 8 9.900" />
    <path d="M8 12.900v.01" />
  </>,
);
export const Copy = icon(
  <>
    <rect x="5.500" y="5.500" width="8" height="8" rx="1.500" />
    <path d="M10.500 2.500H4A1.500 1.500 0 0 0 2.500 4v6.500" />
  </>,
);
export const Pencil = icon(<path d="M10.750 2.750 13.250 5.250 5.500 13H3v-2.500z" />);
export const Sun = icon(
  <>
    <circle cx="8" cy="8" r="2.750" />
    <path d="M8 1.500v1M8 13.500v1M1.500 8h1M13.500 8h1M3.400 3.400l.7.7M11.900 11.900l.7.7M12.600 3.400l-.7.7M4.100 11.900l-.7.7" />
  </>,
);
export const Moon = icon(<path d="M13 9.750A5.500 5.500 0 0 1 6.250 3 5.500 5.500 0 1 0 13 9.750z" />);
