const icons = {
  search: <><circle cx="9" cy="9" r="5.5" /><path d="m13 13 4 4" /></>,
  calendar: <><rect x="3" y="4.5" width="14" height="12.5" rx="2" /><path d="M3 8.5h14M7 2.5v4M13 2.5v4" /></>,
  home: <path d="M3 9 10 3l7 6v7.5a.5.5 0 0 1-.5.5h-4v-5h-5v5h-4a.5.5 0 0 1-.5-.5Z" />,
  shield: <path d="m10 2.5 6 2.2v4.8c0 3.7-2.5 6.4-6 8-3.5-1.6-6-4.3-6-8V4.7Z" />,
  person: <><circle cx="10" cy="6.5" r="3.5" /><path d="M3.5 17c.6-3.3 3.2-5 6.5-5s5.9 1.7 6.5 5" /></>,
  panel: <><rect x="2.5" y="3.5" width="15" height="13" rx="2" /><path d="M7.5 3.5v13" /></>,
  menu: <path d="M3 6h14M3 10h14M3 14h14" />,
  help: <><circle cx="10" cy="10" r="7.5" /><path d="M7.8 7.8a2.2 2.2 0 1 1 3.2 2c-.7.4-1 .8-1 1.6M10 14.2v.1" /></>,
  back: <path d="M16 10H4M9 5l-5 5 5 5" />,
  check: <path d="m4.5 10.5 3.5 3.5 7.5-8" />,
  mic: <><rect x="7.5" y="2.5" width="5" height="9" rx="2.5" /><path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5M7 17.5h6" /></>,
  pot: <><path d="M4 8.5h12V14a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 4 14ZM2 10h2M16 10h2M3.5 8.5h13" /><path d="M8 5.5c0-1 1-1 1-2M11.5 5.5c0-1 1-1 1-2" /></>,
  close: <path d="m5 5 10 10M15 5 5 15" />,
};

export type IconName = keyof typeof icons;

/** Decorative. The text beside it, or the button's label, says what it means. */
export const Icon = ({ name, size = 20 }: { name: IconName; size?: number }) => (
  <svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
    {icons[name]}
  </svg>
);
