import { useRef, useEffect, useCallback, useState } from 'react';

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' }
];

export function useWebRTC(socket, roomId, userId) {
  const [isMuted, setIsMuted] = useState(false);
  const [isInCall, setIsInCall] = useState(false);
  const [peers, setPeers] = useState({}); // remote streams
  const localStreamRef = useRef(null);
  const peerConnectionsRef = useRef({});
  const remoteAudioRefs = useRef({});

  const endCall = useCallback(() => {
    setIsInCall(false);
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop());
      localStreamRef.current = null;
    }
    Object.values(peerConnectionsRef.current).forEach(pc => pc.close());
    peerConnectionsRef.current = {};
    setPeers({});
  }, []);

  const createPeerConnection = useCallback((peerId) => {
    if (peerConnectionsRef.current[peerId]) {
      return peerConnectionsRef.current[peerId];
    }
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    peerConnectionsRef.current[peerId] = pc;

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => {
        pc.addTrack(track, localStreamRef.current);
      });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('voice-signal', {
          roomId,
          targetUserId: peerId,
          signal: { type: 'ice-candidate', candidate: event.candidate }
        });
      }
    };

    pc.ontrack = (event) => {
      setPeers(prev => ({
        ...prev,
        [peerId]: { stream: event.streams[0], connection: pc }
      }));
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') {
        pc.close();
        delete peerConnectionsRef.current[peerId];
        setPeers(prev => {
          const newPeers = { ...prev };
          delete newPeers[peerId];
          return newPeers;
        });
      }
    };

    return pc;
  }, [socket, roomId]);

  const callPeer = useCallback(async (peerId) => {
    if (!localStreamRef.current) return;
    const pc = createPeerConnection(peerId);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit('voice-signal', {
      roomId,
      targetUserId: peerId,
      signal: { type: 'offer', sdp: pc.localDescription }
    });
  }, [socket, roomId, createPeerConnection]);

  const startCall = useCallback(async (members) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      localStreamRef.current = stream;
      setIsInCall(true);
      
      socket.emit('join-voice', { roomId });

      // Call all existing members
      members.forEach(member => {
        if (member.userId !== userId) {
          callPeer(member.userId);
        }
      });
    } catch (err) {
      console.error('Failed to get local stream', err);
    }
  }, [socket, roomId, userId, callPeer]);

  const toggleMute = useCallback(() => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsMuted(!audioTrack.enabled);
      }
    }
  }, []);

  useEffect(() => {
    if (!socket) return;

    const handleVoiceSignal = async ({ signal, fromUserId }) => {
      if (!isInCall) return;

      const pc = createPeerConnection(fromUserId);

      if (signal.type === 'offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('voice-signal', {
          roomId,
          targetUserId: fromUserId,
          signal: { type: 'answer', sdp: pc.localDescription }
        });
      } else if (signal.type === 'answer') {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
      } else if (signal.type === 'ice-candidate') {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
        } catch (e) {
          console.error('Error adding received ice candidate', e);
        }
      }
    };

    socket.on('voice-signal', handleVoiceSignal);
    
    // When a new user joins voice, call them
    const handleVoiceJoin = ({ userId: newUserId }) => {
      if (isInCall && newUserId !== userId) {
        callPeer(newUserId);
      }
    };
    socket.on('voice-join', handleVoiceJoin);

    return () => {
      socket.off('voice-signal', handleVoiceSignal);
      socket.off('voice-join', handleVoiceJoin);
    };
  }, [socket, roomId, userId, isInCall, createPeerConnection]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      endCall();
    };
  }, [endCall]);

  return { isInCall, isMuted, peers, startCall, endCall, toggleMute, callPeer, remoteAudioRefs };
}
