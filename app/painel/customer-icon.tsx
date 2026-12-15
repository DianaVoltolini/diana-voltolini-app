import type { SVGProps } from "react";

const paths = {
  layout: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  user: "M20 21v-2a8 8 0 0 0-16 0v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  bag: "M4 8h16l1 13H3z M8 10V7a4 4 0 0 1 8 0v3",
  book: "M4 19V4h13a2 2 0 0 1 2 2v15H6a2 2 0 0 1 0-4h13M8 8h7M8 12h7",
  calendar: "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2",
  document: "M6 3h9l4 4v14H6zM14 3v5h5M9 12h7m-7 4h7",
  star: "m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z",
  external: "M13 4h7v7M20 4l-9 9M10 5H5v14h14v-5",
  exit: "M11 4H4v16h7m3-12 4 4-4 4m-5-4h12",
  menu: "M4 6h16M4 12h16M4 18h16",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  shield: "m12 3 8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6zM9 12l2 2 4-4",
  lock: "M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4M12 15v2",
  sheet: "M5 3h14v18H5z M5 8h14M5 13h14M12 8v13",
  checklist: "M5 5h14v16H5z M9 3h6v4H9z M8 11l2 2 3-3M8 17l2 2 3-3M15 12h2M15 18h2",
  presentation: "M3 4h18v13H3zM12 17v4M8 21l4-4 4 4M7 13l4-4 3 3 3-4",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6",
  close: "M6 6l12 12M18 6 6 18",
  diagnostic: "M5 4h14v16H5z M8 9h8M8 13h4M8 17h8",
};

export type CustomerIconName = keyof typeof paths;

export default function CustomerIcon({name,...props}: SVGProps<SVGSVGElement> & {name: CustomerIconName}) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}><path d={paths[name]}/></svg>;
}
