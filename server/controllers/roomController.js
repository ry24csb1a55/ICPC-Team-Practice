const Room = require('../models/Room');
const { generateRoomId } = require('../utils/helpers');

const createRoom = async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ message: 'Room name is required' });

    let roomId;
    let isUnique = false;
    while (!isUnique) {
      roomId = generateRoomId();
      const existing = await Room.findOne({ roomId });
      if (!existing) isUnique = true;
    }

    const newRoom = new Room({
      roomId,
      name,
      host: req.user.id,
      participants: [req.user.id]
    });

    await newRoom.save();
    res.json({ room: newRoom });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

const joinRoom = async (req, res) => {
  try {
    const { roomId } = req.params;
    const room = await Room.findOne({ roomId });

    if (!room) return res.status(404).json({ message: 'Room not found' });
    if (!room.isActive) return res.status(400).json({ message: 'Room is inactive' });
    if (room.participants.length >= 3 && !room.participants.includes(req.user.id)) {
      return res.status(400).json({ message: 'Room is full (max 3 participants)' });
    }

    if (!room.participants.includes(req.user.id)) {
      room.participants.push(req.user.id);
      await room.save();
    }

    res.json({ room });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

const leaveRoom = async (req, res) => {
  try {
    const { roomId } = req.params;
    const room = await Room.findOne({ roomId });

    if (!room) return res.status(404).json({ message: 'Room not found' });

    room.participants = room.participants.filter(p => p.toString() !== req.user.id);

    if (room.participants.length === 0) {
      room.isActive = false;
    } else if (room.host.toString() === req.user.id) {
      room.host = room.participants[0];
    }

    await room.save();
    res.json({ message: 'Left room successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

const getRoom = async (req, res) => {
  try {
    const { roomId } = req.params;
    const room = await Room.findOne({ roomId })
      .populate('host', 'username email')
      .populate('participants', 'username email');

    if (!room) return res.status(404).json({ message: 'Room not found' });
    res.json({ room });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

const getMyRooms = async (req, res) => {
  try {
    const rooms = await Room.find({ host: req.user.id, isActive: true })
      .populate('host', 'username email')
      .populate('participants', 'username email');
    res.json({ rooms });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

module.exports = {
  createRoom,
  joinRoom,
  leaveRoom,
  getRoom,
  getMyRooms
};
