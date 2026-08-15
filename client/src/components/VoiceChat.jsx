import React, { useEffect } from 'react';
import { useWebRTC } from '../hooks/useWebRTC';
import './VoiceChat.css';

export default function VoiceChat({ socket, roomId, userId, members = [] }) {
  const safeMembers = Array.isArray(members) ? members : [];
  const { isInCall, isMuted, peers, startCall, endCall, toggleMute, remoteAudioRefs } = useWebRTC(socket, roomId, userId);

  useEffect(() => {
    // Attach streams to audio elements
    Object.entries(peers).forEach(([peerId, peerData]) => {
      const audioEl = remoteAudioRefs.current[peerId];
      if (audioEl && peerData.stream && audioEl.srcObject !== peerData.stream) {
        audioEl.srcObject = peerData.stream;
      }
    });
  }, [peers, remoteAudioRefs]);

  return (
    <div className="voice-chat-container">
      <div className="voice-chat-header">
        <h3>Voice Chat</h3>
        <span className={`badge ${isInCall ? 'badge-success' : 'badge-warning'}`}>
          {isInCall ? 'In Call' : 'Not in Call'}
        </span>
      </div>

      <div className="voice-members">
        {isInCall && safeMembers.map((member, idx) => {
          const mUserId = member.userId || member._id || member.id;
          return (
            <div key={mUserId || idx} className="voice-member">
              <span>{member.username} {mUserId === userId ? '(you)' : ''}</span>
              {mUserId !== userId && peers[mUserId] && (
                <span className="text-success text-sm">Connected</span>
              )}
              {mUserId !== userId && (
                <audio 
                  ref={el => {
                    if (el && mUserId) remoteAudioRefs.current[mUserId] = el;
                  }} 
                  autoPlay 
                  style={{display: 'none'}} 
                />
              )}
            </div>
          );
        })}
      </div>

      <div className="voice-controls">
        {!isInCall ? (
          <button className="btn btn-primary btn-sm w-full" onClick={() => startCall(safeMembers)}>
            Join Call
          </button>
        ) : (
          <>
            <button className="btn btn-secondary btn-sm" onClick={toggleMute}>
              {isMuted ? 'Unmute' : 'Mute'}
            </button>
            <button className="btn btn-danger btn-sm" onClick={endCall}>
              Leave Call
            </button>
          </>
        )}
      </div>
    </div>
  );
}
