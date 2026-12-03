import { useState } from 'react';
import { ArrowUp, ArrowDown, Plus, Trash2, ShieldCheck } from 'lucide-react';

export default function CreatePollModal({ onClose, onCreatePoll }) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [allowMultiple, setAllowMultiple] = useState(true);
  const [closesAt, setClosesAt] = useState('');
  const [mutationId] = useState(() => crypto.randomUUID());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  function addOption() {
    if (options.length >= 12) return;
    setOptions((prev) => [...prev, '']);
  }

  function removeOption(idx) {
    if (options.length <= 2) return;
    setOptions((prev) => prev.filter((_, i) => i !== idx));
  }

  function moveOption(idx, dir) {
    const target = idx + dir;
    if (target < 0 || target >= options.length) return;
    setOptions((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  }

  function updateOption(idx, val) {
    setOptions((prev) => prev.map((o, i) => (i === idx ? val : o)));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmedQ = question.trim();
    if (!trimmedQ || trimmedQ.length > 255) {
      setError('Question must be 1 to 255 characters.');
      return;
    }

    const trimmedOpts = options.map((o) => o.trim());
    if (trimmedOpts.some((o) => !o || o.length > 100)) {
      setError('All choices must be 1 to 100 non-blank characters.');
      return;
    }

    if (closesAt) {
      const ms = Date.parse(closesAt);
      if (Number.isNaN(ms) || ms <= Date.now()) {
        setError('End date and time must be in the future.');
        return;
      }
    }

    setError('');
    setSubmitting(true);
    try {
      await onCreatePoll({
        question: trimmedQ,
        options: trimmedOpts,
        allowMultiple,
        closesAt: closesAt ? Date.parse(closesAt) : null,
        clientMutationId: mutationId,
      });
      onClose();
    } catch (err) {
      setError(err?.message || 'Could not create poll. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} data-testid="create-poll-modal">
        <div className="modal-header">
          <h2>Create Poll</h2>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="poll-question">Question (max 255 chars)</label>
            <input
              id="poll-question"
              type="text"
              maxLength={255}
              placeholder="Ask a question…"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              data-testid="poll-question-input"
            />
          </div>

          <div className="field">
            <label>Choices ({options.length}/12)</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {options.map((opt, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <input
                    type="text"
                    maxLength={100}
                    placeholder={`Choice ${idx + 1}`}
                    value={opt}
                    onChange={(e) => updateOption(idx, e.target.value)}
                    data-testid={`poll-choice-input-${idx}`}
                    style={{ flex: 1, padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)' }}
                  />
                  <button
                    type="button"
                    className="btn btn-icon"
                    disabled={idx === 0}
                    onClick={() => moveOption(idx, -1)}
                    aria-label={`Move choice ${idx + 1} up`}
                    data-testid={`move-choice-up-${idx}`}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-icon"
                    disabled={idx === options.length - 1}
                    onClick={() => moveOption(idx, 1)}
                    aria-label={`Move choice ${idx + 1} down`}
                    data-testid={`move-choice-down-${idx}`}
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-icon"
                    disabled={options.length <= 2}
                    onClick={() => removeOption(idx)}
                    aria-label={`Remove choice ${idx + 1}`}
                    data-testid={`remove-choice-${idx}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>

            {options.length < 12 && (
              <button
                type="button"
                className="btn"
                onClick={addOption}
                style={{ marginTop: '6px', alignSelf: 'flex-start' }}
                data-testid="add-choice-btn"
              >
                <Plus size={14} /> Add choice
              </button>
            )}
          </div>

          <div className="field">
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={allowMultiple}
                onChange={(e) => setAllowMultiple(e.target.checked)}
                data-testid="allow-multiple-toggle"
              />
              Allow multiple answers
            </label>
          </div>

          <div className="field">
            <label htmlFor="poll-closes-at">Optional end date & time</label>
            <input
              id="poll-closes-at"
              type="datetime-local"
              value={closesAt}
              onChange={(e) => setClosesAt(e.target.value)}
              data-testid="poll-closes-at-input"
            />
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.82rem',
              color: 'var(--primary)',
              background: 'var(--primary-soft)',
              padding: '8px 10px',
              borderRadius: '8px',
              marginBottom: '12px',
            }}
          >
            <ShieldCheck size={16} />
            <span>Voter identities are hidden</span>
          </div>

          {error && (
            <div style={{ color: 'var(--danger)', fontSize: '0.84rem', marginBottom: '10px' }} role="alert">
              {error}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
              data-testid="submit-poll-btn"
            >
              {submitting ? 'Publishing…' : 'Publish Poll'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
