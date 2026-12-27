const base = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };

export const MicIcon = () => (
  <svg {...base}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg>
);
export const SpeakerIcon = () => (
  <svg {...base}><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4ZM15.5 9a4 4 0 0 1 0 6M18 6.5a7.6 7.6 0 0 1 0 11" /></svg>
);
export const NextIcon = () => (
  <svg {...base}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);
export const StopIcon = () => (
  <svg {...base}><path d="M7 7l10 10M17 7L7 17" /></svg>
);
export const DoneIcon = () => (
  <svg {...base} fill="currentColor"><rect x="7" y="7" width="10" height="10" rx="1.5" /></svg>
);
export const CheckIcon = () => (
  <svg {...base} strokeWidth={2.5}><path className="check-stroke" d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" /></svg>
);
