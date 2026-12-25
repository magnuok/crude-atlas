import type { ReactNode } from 'react';

interface Props {
  /** the figure with its unit: "4.5 Mboe/d", "12 %", "1981" */
  text: string;
  /** what it is, after the unit */
  label: ReactNode;
  /** a line under it */
  note?: ReactNode;
  /** the first, main figure */
  big?: boolean;
  /** oil or gas, in the map's colours */
  color?: string;
}

/** One headline number, the same on every page: the number, then its unit and what it is. They stand in `.tiles`. */
export default function Tile({ text, label, note, big, color }: Props) {
  const gap = text.indexOf(' ');
  const [value, unit] = gap < 0 || text.endsWith(' %') ? [text, ''] : [text.slice(0, gap), text.slice(gap + 1)];
  return (
    <div className={big ? 'tile big' : 'tile'}>
      <div className="tile-v" style={color ? { color } : undefined}>{value}</div>
      <div className="tile-l">{unit && `${unit} `}{label}</div>
      {note && <div className="tile-l">{note}</div>}
    </div>
  );
}
