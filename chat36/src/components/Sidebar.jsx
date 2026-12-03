import { Plus, Hash, X } from 'lucide-react';
import { DEFAULT_GROUP_ID } from '../lib/firebase';

export default function Sidebar({
  groups,
  activeGroupId,
  joinedGroupIds,
  onSelectGroup,
  onOpenNewGroup,
  mobileOpen,
  onCloseMobile,
}) {
  return (
    <>
      {mobileOpen && <div className="sidebar-overlay" onClick={onCloseMobile} />}
      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`} aria-label="Public groups">
        <div className="sidebar-header">
          <div className="brand">
            <Hash size={20} />
            <span>Chat36</span>
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onOpenNewGroup}
              data-testid="new-group-btn"
            >
              <Plus size={15} />
              New
            </button>
            {mobileOpen && (
              <button
                type="button"
                className="btn btn-icon mobile-menu-btn"
                onClick={onCloseMobile}
                aria-label="Close groups menu"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        <div className="group-list" data-testid="group-list">
          {groups.map((g) => {
            const isDefault = g.id === DEFAULT_GROUP_ID;
            const isActive = g.id === activeGroupId;
            const isJoined = joinedGroupIds.includes(g.id);

            return (
              <button
                key={g.id}
                type="button"
                className={`group-item ${isActive ? 'active' : ''}`}
                data-testid={`group-item-${g.id}`}
                onClick={() => {
                  onSelectGroup(g.id);
                  onCloseMobile();
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  # {g.name}
                </span>
                {isDefault ? (
                  <span className="badge">Default</span>
                ) : isJoined ? (
                  <span className="badge" style={{ background: '#e5e7eb', color: '#374151' }}>
                    Joined
                  </span>
                ) : (
                  <span className="badge">Join</span>
                )}
              </button>
            );
          })}
        </div>
      </aside>
    </>
  );
}
