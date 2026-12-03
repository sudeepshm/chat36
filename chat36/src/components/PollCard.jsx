import { useEffect, useState } from 'react';
import { Check, BarChart2, Edit3, Trash2, EyeOff, Lock } from 'lucide-react';
import { formatDateTime, formatTimestamp, isPollClosed, isWithinEditWindow } from '../lib/timeUtils';

export default function PollCard({
  message,
  isMine,
  selectedOptionIds,
  onVote,
  onEditQuestion,
  onDeleteForMe,
  onDeleteForEveryone,
  highlighted,
}) {
  const { id: pollId, groupId, createdAt, poll } = message;
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [votingOptionId, setVotingOptionId] = useState(null);
  const [voteError, setVoteError] = useState('');
  const [showVotesModal, setShowVotesModal] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftQuestion, setDraftQuestion] = useState(poll?.question || '');
  const [editError, setEditError] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  useEffect(() => {
    setDraftQuestion(poll?.question || '');
  }, [poll?.question]);

  useEffect(() => {
    if (!poll?.closesAt) return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [poll?.closesAt]);

  if (!poll) return null;

  if (message.deletedForAll) {
    return (
      <div
        id={`msg-${pollId}`}
        className={`message-row ${isMine ? 'you' : 'anon'}`}
        data-testid={`poll-deleted-${pollId}`}
      >
        <div className="message-bubble">
          <div className="message-meta">
            <span className="sender-label">{isMine ? 'You' : 'Anonymous'}</span>
            <span>{formatTimestamp(createdAt)}</span>
          </div>
          <p className="message-text" style={{ fontStyle: 'italic', color: 'var(--text-muted)' }}>
            This poll was deleted by its creator.
          </p>
        </div>
      </div>
    );
  }

  const closed = isPollClosed(poll, nowMs);
  const canEdit = isMine && isWithinEditWindow(createdAt, nowMs);
  const totalVoters = poll.totalVoters || 0;
  const totalSelections = poll.totalSelections || 0;

  async function handleOptionClick(optionId) {
    if (closed || votingOptionId) return;
    setVoteError('');
    setVotingOptionId(optionId);
    try {
      await onVote(groupId, pollId, optionId);
    } catch (err) {
      setVoteError(err?.message || 'Could not record vote. Please retry.');
    } finally {
      setVotingOptionId(null);
    }
  }

  async function handleSaveQuestion(e) {
    e.preventDefault();
    const trimmed = draftQuestion.trim();
    if (!trimmed || trimmed.length > 255) {
      setEditError('Question must be 1 to 255 characters.');
      return;
    }
    setEditError('');
    setBusyAction(true);
    try {
      await onEditQuestion(groupId, pollId, trimmed);
      setEditing(false);
    } catch (err) {
      setEditError(err?.message || 'Could not update question.');
    } finally {
      setBusyAction(false);
    }
  }

  return (
    <div
      id={`msg-${pollId}`}
      className={`message-row ${isMine ? 'you' : 'anon'}`}
      data-testid={`poll-card-${pollId}`}
      style={highlighted ? { outline: '3px solid var(--primary)', borderRadius: '14px' } : undefined}
    >
      <div className="message-bubble poll-card">
        <div className="message-meta">
          <span className="sender-label">{isMine ? 'You' : 'Anonymous'}</span>
          <span>{formatTimestamp(createdAt)}</span>
        </div>

        {editing ? (
          <form onSubmit={handleSaveQuestion} style={{ marginBottom: '10px' }}>
            <input
              type="text"
              value={draftQuestion}
              maxLength={255}
              onChange={(e) => setDraftQuestion(e.target.value)}
              data-testid="edit-poll-question-input"
              style={{ width: '100%', padding: '7px 9px', borderRadius: '8px', border: '1px solid var(--border)' }}
            />
            {editError && <div style={{ color: 'var(--danger)', fontSize: '0.78rem', marginTop: '4px' }}>{editError}</div>}
            <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
              <button type="submit" className="btn btn-primary" disabled={busyAction} data-testid="save-poll-edit-btn">
                Save
              </button>
              <button type="button" className="btn" onClick={() => setEditing(false)}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="poll-question" data-testid="poll-question-text">
            {poll.question}
            {poll.editedAt && (
              <span style={{ fontSize: '0.72rem', fontWeight: 400, color: 'var(--text-muted)', marginLeft: '6px' }}>
                (edited)
              </span>
            )}
          </div>
        )}

        <div className="poll-sub">
          <span>{poll.allowMultiple ? 'Select one or more' : 'Single choice'}</span>
          <span>• Voter identities are hidden</span>
          {closed ? (
            <span className="badge closed" data-testid="poll-closed-badge">
              <Lock size={11} style={{ marginRight: '3px', verticalAlign: '-1px' }} />
              Closed
            </span>
          ) : poll.closesAt ? (
            <span>Closes {formatDateTime(poll.closesAt)}</span>
          ) : null}
        </div>

        <div className="poll-options">
          {(poll.options || []).map((opt) => {
            const count = poll.counts?.[opt.id] || 0;
            const pct = totalVoters > 0 ? Math.round((count / totalVoters) * 100) : 0;
            const isSelected = selectedOptionIds.includes(opt.id);

            return (
              <button
                key={opt.id}
                type="button"
                disabled={closed || Boolean(votingOptionId)}
                className={`poll-option-btn ${isSelected ? 'selected' : ''}`}
                data-testid={`poll-option-${opt.id}`}
                aria-pressed={isSelected}
                onClick={() => handleOptionClick(opt.id)}
              >
                <div className="poll-bar" style={{ width: `${pct}%` }} />
                <span className="poll-option-content">
                  {isSelected && <Check size={15} color="var(--primary)" />}
                  <span>{opt.text}</span>
                </span>
                <span className="poll-option-count" data-testid={`poll-count-${opt.id}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {voteError && (
          <div style={{ color: 'var(--danger)', fontSize: '0.78rem', marginTop: '6px' }} role="alert">
            {voteError}
          </div>
        )}

        <div className="poll-footer">
          <button
            type="button"
            className="btn"
            style={{ padding: '4px 9px', fontSize: '0.78rem' }}
            onClick={() => setShowVotesModal(true)}
            data-testid="view-votes-btn"
          >
            <BarChart2 size={14} />
            View votes ({totalVoters} {totalVoters === 1 ? 'voter' : 'voters'})
          </button>

          <div style={{ display: 'flex', gap: '4px' }}>
            {canEdit && !editing && (
              <button
                type="button"
                className="btn"
                style={{ padding: '4px 8px', fontSize: '0.76rem' }}
                onClick={() => setEditing(true)}
                data-testid="edit-poll-btn"
                title="Edit question (15 min window)"
              >
                <Edit3 size={13} />
                Edit
              </button>
            )}
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 8px', fontSize: '0.76rem' }}
              onClick={() => onDeleteForMe(pollId)}
              data-testid="delete-for-me-btn"
              title="Delete for me"
            >
              <EyeOff size={13} />
              Hide
            </button>
            {isMine && (
              <button
                type="button"
                className="btn btn-danger"
                style={{ padding: '4px 8px', fontSize: '0.76rem' }}
                onClick={() => onDeleteForEveryone(groupId, pollId)}
                data-testid="delete-for-everyone-btn"
                title="Delete for everyone"
              >
                <Trash2 size={13} />
                Delete all
              </button>
            )}
          </div>
        </div>
      </div>

      {showVotesModal && (
        <div className="modal-backdrop" onClick={() => setShowVotesModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} data-testid="view-votes-modal">
            <div className="modal-header">
              <h2>Poll Results</h2>
              <button type="button" className="btn" onClick={() => setShowVotesModal(false)}>
                Close
              </button>
            </div>
            <p style={{ fontWeight: 600, marginTop: 0 }}>{poll.question}</p>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              Total voters: <strong data-testid="modal-total-voters">{totalVoters}</strong> • Total selections:{' '}
              <strong data-testid="modal-total-selections">{totalSelections}</strong> • Voter identities are hidden
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px' }}>
              {(poll.options || []).map((opt) => {
                const count = poll.counts?.[opt.id] || 0;
                const pct = totalVoters > 0 ? Math.round((count / totalVoters) * 100) : 0;
                const isSelected = selectedOptionIds.includes(opt.id);
                return (
                  <div key={opt.id} style={{ border: '1px solid var(--border)', borderRadius: '10px', padding: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ fontWeight: isSelected ? 700 : 500 }}>
                        {opt.text} {isSelected ? '(Your vote)' : ''}
                      </span>
                      <span>
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div style={{ height: '7px', background: 'var(--surface-alt)', borderRadius: '999px', overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: 'var(--primary)' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
