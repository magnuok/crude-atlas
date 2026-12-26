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
  /** a tile that leads somewhere is a button, and says where to */
  onClick?: () => void;
}

/** One headline number, the same on every page: the number, then its unit and what it is. They stand in `.tiles`. */
export default function Tile({ text, label, note, big, color, onClick }: Props) {
  const gap = text.indexOf(' ');
  const [value, unit] = gap < 0 || text.endsWith(' %') ? [text, ''] : [text.slice(0, gap), text.slice(gap + 1)];
  const name = big ? 'tile big' : 'tile';
  // a button holds no blocks
  const Line = onClick ? 'span' : 'div';
  const lines = (
    <>
      <Line className="tile-v" style={color ? { color } : undefined}>{value}</Line>
      <Line className="tile-l">{unit && `${unit} `}{label}</Line>
      {note && <Line className="tile-l">{note}</Line>}
    </>
  );
  return onClick ? <button type="button" className={name} onClick={onClick}>{lines}</button> : <div className={name}>{lines}</div>;
}
