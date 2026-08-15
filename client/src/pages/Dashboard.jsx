import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import './Dashboard.css';

export default function Dashboard() {
  const { user } = useAuth();
  const [roomName, setRoomName] = useState('');
  const [joinRoomId, setJoinRoomId] = useState('');
  const [myRooms, setMyRooms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    fetchMyRooms();
  }, []);

  const fetchMyRooms = async () => {
    try {
      const data = await api.rooms.myRooms();
      setMyRooms(data.rooms || []);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    if (!roomName.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.rooms.create({ name: roomName });
      navigate(`/room/${data.room.roomId}`);
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  const handleJoinRoom = async (e) => {
    e.preventDefault();
    if (!joinRoomId.trim()) return;
    setLoading(true);
    setError(null);
    try {
      await api.rooms.join(joinRoomId);
      navigate(`/room/${joinRoomId}`);
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <h1>Welcome, {user.username}</h1>
      </div>

      {error && <div className="form-error dashboard-error">{error}</div>}

      <div className="dashboard-grid">
        <div className="card flex-col gap-md">
          <h2>Create Room</h2>
          <form onSubmit={handleCreateRoom} className="flex-col gap-sm">
            <input 
              type="text" 
              className="input" 
              placeholder="Room Name" 
              value={roomName}
              onChange={e => setRoomName(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={loading}>
              Create Room
            </button>
          </form>
        </div>

        <div className="card flex-col gap-md">
          <h2>Join Room</h2>
          <form onSubmit={handleJoinRoom} className="flex-col gap-sm">
            <input 
              type="text" 
              className="input" 
              placeholder="Room ID" 
              value={joinRoomId}
              onChange={e => setJoinRoomId(e.target.value)}
            />
            <button type="submit" className="btn btn-secondary" disabled={loading}>
              Join Room
            </button>
          </form>
        </div>
      </div>

      <div className="card dashboard-rooms">
        <h2>My Rooms</h2>
        {myRooms.length === 0 ? (
          <p className="text-muted">You haven't joined or created any rooms yet.</p>
        ) : (
          <ul className="room-list">
            {myRooms.map(room => (
              <li key={room._id} className="room-item">
                <div className="room-info">
                  <strong>{room.name}</strong>
                  <span className="text-muted">ID: {room.roomId}</span>
                  <span className="badge">{room.participants?.length || 0} participants</span>
                </div>
                <button 
                  className="btn btn-primary btn-sm"
                  onClick={() => navigate(`/room/${room.roomId}`)}
                >
                  Enter
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
