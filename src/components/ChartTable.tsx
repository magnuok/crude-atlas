/** A chart's figures as a table for screen readers; the chart beside it is hidden from them (`aria-hidden`). */
export default function ChartTable({ caption, rows }: { caption: string; rows: [string, string][] }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <tbody>
        {rows.map(([when, value]) => <tr key={when}><th scope="row">{when}</th><td>{value}</td></tr>)}
      </tbody>
    </table>
  );
}
