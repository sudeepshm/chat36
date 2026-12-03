import { useEffect, useRef } from 'react';
import { formatTimestamp } from '../lib/timeUtils';
import PollCard from './PollCard';

export default function MessageList({
  messages,
  ownedMessageIds,
  ballotsByPollId,
  hiddenPollIds,
  highlightedMessageId,
  onOpenImage,
  onVote,
  onEditPollQuestion,
  onDeletePollForMe,
  onDeletePollForEveryone,
}) {
  const bottomRef = useRef(null);

  useEffect(() => {
    if (highlightedMessageId) {
      const el = document.getElementById(`msg-${highlightedMessageId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, highlightedMessageId]);

  const visibleMessages = messages.filter(
    (m) => !(m.type === 'poll' && hiddenPollIds.has(m.id))
  );

  return (
    <div className="timeline" data-testid="chat-timeline">
      {visibleMessages.length === 0 && (
        <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: '36px', fontSize: '0.92rem' }}>
          No messages yet. Say hello anonymously!
        </div>
      )}

      {visibleMessages.map((msg) => {
        const isMine = ownedMessageIds.has(msg.id);

        if (msg.type === 'poll') {
          return (
            <PollCard
              key={msg.id}
              message={msg}
              isMine={isMine}
              selectedOptionIds={ballotsByPollId[msg.id] || []}
              onVote={onVote}
              onEditQuestion={onEditPollQuestion}
              onDeleteForMe={onDeletePollForMe}
              onDeleteForEveryone={onDeletePollForEveryone}
              highlighted={highlightedMessageId === msg.id}
            />
          );
        }

        return (
          <div
            key={msg.id}
            id={`msg-${msg.id}`}
            className={`message-row ${isMine ? 'you' : 'anon'}`}
            data-testid={`message-row-${msg.id}`}
          >
            <div className="message-bubble">
              <div className="message-meta">
                <span className="sender-label" data-testid="sender-label">
                  {isMine ? 'You' : 'Anonymous'}
                </span>
                <span>{formatTimestamp(msg.createdAt)}</span>
              </div>

              {msg.type === 'image' ? (
                <>
                  <img
                    src={msg.imageUrl}
                    alt={msg.caption || 'Shared image'}
                    className="message-image"
                    onClick={() => onOpenImage(msg)}
                    data-testid={`chat-image-${msg.id}`}
                  />
                  {msg.caption && <p className="image-caption">{msg.caption}</p>}
                </>
              ) : (
                <p className="message-text">{msg.text}</p>
              )}
            </div>
          </div>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}
