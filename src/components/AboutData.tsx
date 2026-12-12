import { useEffect, useMemo, useState } from 'react';
import DataAdmin from './DataAdmin';
import Modal from './Modal';
import { fetchStatus, freshness, relativeDays, type DataStatus } from '../lib/dataAdmin';
import { creditsOf, fmtCutoff } from '../lib/sourceCredits';
import type { DataSource, SourceGroup } from '../types';
import type { ExtraSource } from '../lib/extras';

const GROUP_ORDER: SourceGroup[] = ['national', 'gem', 'layers', 'world'];
const GROUP_NOTES: Partial<Record<SourceGroup, string>> = {
  national: 'Official figures from the countries’ regulators, production reported month by month.',
  gem: 'Everywhere else: Global Energy Monitor’s tracker – one annual production estimate per field.',
};

interface Props {
  onClose: () => void;
  /** supplementary datasets merged into the map layers – each can be switched off */
  extras?: ExtraSource[];
  /** source id → false when switched off */
  sources?: Record<string, boolean>;
  onSources?: (sources: Record<string, boolean>) => void;
  /** local dev server only: sources rebuilt from the refresh panel */
  onDataRefreshed: (sources: string[]) => void;
}

/** "About the data": where every layer of the map comes from, how fresh it is and under which licence. */
export default function AboutData({ onClose, onDataRefreshed, extras = [], sources = {}, onSources }: Props) {
  const [status, setStatus] = useState<DataStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetchStatus().then(setStatus).catch((e) => setError(String(e)));
  }, []);

  const grouped = useMemo(() => {
    const by = new Map<SourceGroup, DataSource[]>();
    for (const s of status?.sources ?? []) by.set(s.group, [...(by.get(s.group) ?? []), s]);
    return GROUP_ORDER.filter((g) => by.has(g)).map((g) => ({ group: g, sources: by.get(g)! }));
  }, [status]);
  const entries = status?.manifest?.sources ?? {};
  const now = Date.now();

  return (
    <Modal title="About the data" onClose={onClose}>
      <p className="small">
        Crude Atlas combines open data from national regulators, Global Energy Monitor and others. Each source is
        refreshed about once a month; figures are as published by the source.
      </p>
      {!status ? (
        <p className="muted small">{error ?? 'Loading…'}</p>
      ) : (
        grouped.map(({ group, sources }) => (
          <section key={group} className="about-group">
            <h3>{status.groupLabels[group]}</h3>
            {GROUP_NOTES[group] && <p className="small muted">{GROUP_NOTES[group]}</p>}
            <ul className="about-list">
              {sources.map((s) => {
                const e = entries[s.id];
                const { days } = freshness(e, now);
                const credits = creditsOf(s, e);
                return (
                  <li key={s.id}>
                    <div className="about-name">{s.label}</div>
                    <div className="small muted">
                      Updated {relativeDays(days)}
                      {e?.productionCutoff ? ` · production to ${fmtCutoff(e.productionCutoff)}` : ''}
                    </div>
                    {credits.length > 0 && (
                      <div className="small about-credit">
                        {credits.map((c, i) => (
                          <span key={c.name}>
                            {i > 0 && ' · '}
                            {c.url ? <a href={c.url} target="_blank" rel="noopener">{c.name}</a> : c.name}
                            {c.licence ? <span className="muted"> ({c.licence})</span> : null}
                          </span>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
      {extras.length > 0 && onSources && (
        <section className="about-group">
          <h3>Supplementary sources on the map</h3>
          <p className="small muted">Datasets merged into the map's layers. Switch one off to see the map without it.</p>
          {extras.map((e) => (
            <label key={e.id} className="switch-row" title={[e.attribution, e.licence].filter(Boolean).join(' · ')}>
              <input type="checkbox" checked={sources[e.id] !== false} onChange={() => onSources({ ...sources, [e.id]: sources[e.id] === false })} />
              <span className="switch" />
              <span>{e.label}</span>
            </label>
          ))}
        </section>
      )}
      {status?.available && (
        <details className="about-dev">
          <summary>Refresh data (local development)</summary>
          <DataAdmin onRefreshed={onDataRefreshed} />
        </details>
      )}
    </Modal>
  );
}
