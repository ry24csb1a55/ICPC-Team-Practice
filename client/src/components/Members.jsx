import React from 'react';
import './Members.css';

export default function Members({ members = [], currentUserId }) {
  const safeMembers = Array.isArray(members) ? members : [];

  return (
    <div className="members-container">
      <div className="members-header">
        <h3>Members ({safeMembers.length}/3)</h3>
      </div>
      <ul className="members-list">
        {safeMembers.map((member, idx) => {
          const mUserId = member.userId || member._id || member.id;
          const isMe = mUserId === currentUserId;
          return (
            <li key={mUserId || idx} className="member-item">
              <span className="member-status"></span>
              <span className="member-name">
                {member.username} {isMe && '(you)'}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
