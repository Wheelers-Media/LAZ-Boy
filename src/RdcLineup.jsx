import React, { useMemo, useState } from 'react';

/** Searchable RMS lines from public/rdc-lineup-a26.json (US stocking program). Reference only; no availability claim. */
export function RdcLineup({ lineup }) {
  const [query, setQuery] = useState('');
  const groups = lineup?.groups || [];
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!q) return [];
    return groups.filter((group) => group.name.toLowerCase().includes(q)
      || group.lines.some((line) => line.rms.toLowerCase().includes(q) || (line.pattern || '').toLowerCase().includes(q))).slice(0, 20);
  }, [groups, query]);
  if (!groups.length) return null;
  return (
    <details className="support-card card fold-card support-topics rdc-lineup">
      <summary><div className="module-head"><div><h2>Real RMS lines</h2><p>How stocked vignettes are actually written. US program, not Canadian stock.</p></div></div></summary>
      <p className="fine-print">{lineup._meta?.note}</p>
      <label className="form-field"><span>Search a style, pattern or code</span><input type="search" value={query} placeholder="e.g. Wilmette, 724, Novan" onChange={(event) => setQuery(event.target.value)} /></label>
      {query.trim() && !shown.length && <p className="fine-print">No lines match.</p>}
      {shown.map((group, index) => (
        <div className="support-topic" key={`${group.sheet}-${group.name}-${index}`}>
          <strong>{group.name}</strong> <small>{group.section}{group.vignette ? ` · ${group.vignette}` : ''}</small>
          <ul className="rms-lines">{group.lines.map((line) => <li key={line.rms}><code>{line.rms}</code>{line.pattern ? ` · ${line.pattern}` : ''}</li>)}</ul>
        </div>
      ))}
      <small>Source: {lineup._meta?.source}</small>
    </details>
  );
}
