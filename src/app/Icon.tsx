const PATHS = {
  back: "M14.5 5.5 8 12l6.5 6.5",
  forward: "M9.5 5.5 16 12l-6.5 6.5",
  undo: "M8.5 5 4.5 9l4 4M5 9h8.5a5 5 0 0 1 0 10H9",
  help: "M8.6 9.2a3.5 3.5 0 1 1 5.2 3.1c-1.1.6-1.8 1.3-1.8 2.5M12 18.4h.01",
  sound:
    "M4 9.5h3.5L12 6v12l-4.5-3.5H4zM15.5 9.2a4 4 0 0 1 0 5.6M18 6.6a7.6 7.6 0 0 1 0 10.8",
  silence: "M4 9.5h3.5L12 6v12l-4.5-3.5H4zM16 9.7l4.6 4.6M20.6 9.7 16 14.3",
  share: "M12 14.5V4M8 7.6 12 3.8l4 3.8M6.5 11H5v9h14v-9h-1.5",
  close: "M6.5 6.5l11 11M17.5 6.5l-11 11",
};

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
