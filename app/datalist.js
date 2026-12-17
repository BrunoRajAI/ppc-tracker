// One list component for every data table. Wide screens get a table; when the card is too narrow for the
// columns, each row becomes a stacked card with labelled values, so pages only ever scroll vertically.
// cols: [{ label, cell: (row) => node, l?: true (left-aligned), title? }]
export default function DataList({ cols, rows, rowKey, rowClass, empty, cards = false, compact = false }) {
  return (
    <div className={`dl${cards ? ' cards' : ''}${compact ? ' compact' : ''}`}>
      <table>
        <thead><tr>{cols.map((c) => <th key={c.label} className={c.l ? 'l' : ''} title={c.title}>{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)} className={rowClass?.(r) || ''}>
              {cols.map((c) => <td key={c.label} data-label={c.label} className={c.l ? 'l' : ''}>{c.cell(r)}</td>)}
            </tr>
          ))}
          {!rows.length && <tr className="none"><td colSpan={cols.length} className="muted">{empty}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
