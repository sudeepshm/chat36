import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { formatDateTime, isPollClosed } from '../lib/timeUtils';

export default function PollsSearchModal({
  groups,
  hiddenPollIds,
  onSearchPolls,
  onSelectPoll,
  onClose,
}) {
  const [queryText, setQueryText] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    onSearchPolls(queryText)
      .then((list) => {
        if (active) setResults(list.filter((p) => !hiddenPollIds.has(p.id)));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [queryText, onSearchPolls, hiddenPollIds]);

  const groupNames = Object.fromEntries(groups.map((g) => [g.id, g.name]));

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} data-testid="polls-search-modal">
        <div className="modal-header">
          <h2>Polls</h2>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="field" style={{ position: 'relative' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', border: '1px solid var(--border)', borderRadius: '9px', padding: '6px 10px' }}>
            <Search size={16} color="var(--text-muted)" />
            <input
              type="text"
              placeholder="Search polls by question…"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              data-testid="polls-search-input"
              style={{ border: 'none', outline: 'none', flex: 1, fontSize: '0.92rem' }}
            />
          </div>
        </div>

        {loading ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>Searching polls…</p>
        ) : results.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>No matching polls found.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {results.map((item) => {
              const closed = isPollClosed(item.poll);
              return (
                <button
                  key={item.id}
                  type="button"
                  className="group-item"
                  style={{ border: '1px solid var(--border)', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}
                  onClick={() => onSelectPoll(item)}
                  data-testid={`poll-search-result-${item.id}`}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: '8px' }}>
                    <span style={{ fontWeight: 600 }}>{item.poll?.question}</span>
                    {closed && <span className="badge closed">Closed</span>}
                  </div>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    in #{groupNames[item.groupId] || item.groupId} • {item.poll?.totalVoters || 0} voters
                    {item.createdAt ? ` • ${formatDateTime(item.createdAt)}` : ''}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
