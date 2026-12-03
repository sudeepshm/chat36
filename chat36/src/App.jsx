import { useState } from 'react';
import { Menu, Search, Bell, BellRing, X } from 'lucide-react';
import { useChat36 } from './hooks/useChat36';
import { DEFAULT_GROUP_NAME } from './lib/firebase';
import Sidebar from './components/Sidebar';
import MessageList from './components/MessageList';
import Composer from './components/Composer';
import CreatePollModal from './components/CreatePollModal';
import PollsSearchModal from './components/PollsSearchModal';

export default function App() {
  const {
    authReady,
    groups,
    activeGroupId,
    joinedGroupIds,
    messages,
    ownedMessageIds,
    ballotsByPollId,
    hiddenPollIds,
    notifications,
    pushPermission,
    error,
    joinAndSelectGroup,
    createGroup,
    sendTextMessage,
    sendImageMessage,
    createPoll,
    castVote,
    editPollQuestion,
    deletePollForEveryone,
    deletePollForMe,
    markNotificationRead,
    requestBrowserPushPermission,
    searchPolls,
  } = useChat36();

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [showNewGroupModal, setShowNewGroupModal] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [groupError, setGroupError] = useState('');
  const [showPollModal, setShowPollModal] = useState(false);
  const [showPollsSearch, setShowPollsSearch] = useState(false);
  const [lightboxImage, setLightboxImage] = useState(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState(null);

  const activeGroup = groups.find((g) => g.id === activeGroupId);
  const unreadNotifs = notifications.filter((n) => !n.read);

  async function handleCreateGroup(e) {
    e.preventDefault();
    setGroupError('');
    try {
      await createGroup(newGroupName, newGroupDesc);
      setNewGroupName('');
      setNewGroupDesc('');
      setShowNewGroupModal(false);
    } catch (err) {
      setGroupError(err?.message || 'Could not create group.');
    }
  }

  return (
    <div className="app-shell">
      <Sidebar
        groups={groups}
        activeGroupId={activeGroupId}
        joinedGroupIds={joinedGroupIds}
        onSelectGroup={(id) => {
          setHighlightedMessageId(null);
          joinAndSelectGroup(id);
        }}
        onOpenNewGroup={() => setShowNewGroupModal(true)}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <main className="main-pane">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="btn btn-icon mobile-menu-btn"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open groups"
            >
              <Menu size={18} />
            </button>
            <div>
              <h1 className="topbar-title" data-testid="active-group-title">
                # {activeGroup?.name || DEFAULT_GROUP_NAME}
              </h1>
              <div className="topbar-subtitle">Anonymous public room • No sign-up required</div>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn"
              onClick={() => setShowPollsSearch(true)}
              data-testid="polls-filter-btn"
            >
              <Search size={15} />
              Polls
            </button>

            {pushPermission !== 'unsupported' && (
              <button
                type="button"
                className="btn"
                onClick={requestBrowserPushPermission}
                title={
                  pushPermission === 'granted'
                    ? 'Browser push notifications enabled'
                    : 'Enable browser notifications for poll votes'
                }
                data-testid="push-toggle-btn"
              >
                {pushPermission === 'granted' ? <BellRing size={15} /> : <Bell size={15} />}
              </button>
            )}
          </div>
        </header>

        {unreadNotifs.length > 0 && (
          <div className="toast-banner" data-testid="in-app-notification">
            <span>
              First vote received on your poll: <strong>{unreadNotifs[0].question}</strong>
            </span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                className="btn"
                style={{ padding: '4px 8px', fontSize: '0.78rem' }}
                onClick={() => {
                  joinAndSelectGroup(unreadNotifs[0].groupId);
                  setHighlightedMessageId(unreadNotifs[0].pollId);
                  markNotificationRead(unreadNotifs[0].id);
                }}
              >
                View
              </button>
              <button
                type="button"
                className="btn"
                style={{ padding: '4px 8px', fontSize: '0.78rem' }}
                onClick={() => markNotificationRead(unreadNotifs[0].id)}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="composer-error" style={{ padding: '8px 14px', background: 'var(--danger-soft)' }}>
            {error}
          </div>
        )}

        <MessageList
          messages={messages}
          ownedMessageIds={ownedMessageIds}
          ballotsByPollId={ballotsByPollId}
          hiddenPollIds={hiddenPollIds}
          highlightedMessageId={highlightedMessageId}
          onOpenImage={(msg) => setLightboxImage(msg)}
          onVote={castVote}
          onEditPollQuestion={editPollQuestion}
          onDeletePollForMe={deletePollForMe}
          onDeletePollForEveryone={deletePollForEveryone}
        />

        <Composer
          onSendText={sendTextMessage}
          onSendImage={sendImageMessage}
          onOpenPollModal={() => setShowPollModal(true)}
          disabled={!authReady}
        />
      </main>

      {showNewGroupModal && (
        <div className="modal-backdrop" onClick={() => setShowNewGroupModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} data-testid="new-group-modal">
            <div className="modal-header">
              <h2>Create Public Group</h2>
              <button type="button" className="btn" onClick={() => setShowNewGroupModal(false)}>
                Close
              </button>
            </div>
            <form onSubmit={handleCreateGroup}>
              <div className="field">
                <label htmlFor="new-group-name">Group name</label>
                <input
                  id="new-group-name"
                  type="text"
                  maxLength={60}
                  placeholder="e.g. Study Session"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  data-testid="new-group-name-input"
                />
              </div>
              <div className="field">
                <label htmlFor="new-group-desc">Description (optional)</label>
                <input
                  id="new-group-desc"
                  type="text"
                  maxLength={140}
                  placeholder="Topic or section"
                  value={newGroupDesc}
                  onChange={(e) => setNewGroupDesc(e.target.value)}
                />
              </div>
              {groupError && <div style={{ color: 'var(--danger)', fontSize: '0.84rem', marginBottom: '10px' }}>{groupError}</div>}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="btn" onClick={() => setShowNewGroupModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" data-testid="create-group-submit-btn">
                  Create Group
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showPollModal && (
        <CreatePollModal
          onClose={() => setShowPollModal(false)}
          onCreatePoll={createPoll}
        />
      )}

      {showPollsSearch && (
        <PollsSearchModal
          groups={groups}
          hiddenPollIds={hiddenPollIds}
          onSearchPolls={searchPolls}
          onSelectPoll={(pollMsg) => {
            joinAndSelectGroup(pollMsg.groupId);
            setHighlightedMessageId(pollMsg.id);
            setShowPollsSearch(false);
          }}
          onClose={() => setShowPollsSearch(false)}
        />
      )}

      {lightboxImage && (
        <div className="modal-backdrop" onClick={() => setLightboxImage(null)} data-testid="image-lightbox">
          <div
            style={{ position: 'relative', maxWidth: '92vw', maxHeight: '90dvh' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="btn btn-icon"
              style={{ position: 'absolute', top: '8px', right: '8px', zIndex: 2 }}
              onClick={() => setLightboxImage(null)}
              aria-label="Close image"
            >
              <X size={18} />
            </button>
            <img
              src={lightboxImage.imageUrl}
              alt={lightboxImage.caption || 'Full view'}
              style={{ maxWidth: '92vw', maxHeight: '80dvh', borderRadius: '12px', display: 'block' }}
            />
            {lightboxImage.caption && (
              <p style={{ color: '#fff', textAlign: 'center', marginTop: '8px' }}>{lightboxImage.caption}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
