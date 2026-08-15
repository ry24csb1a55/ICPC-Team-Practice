const express = require('express');
const router = express.Router();
const roomController = require('../controllers/roomController');
const auth = require('../middleware/auth');

router.use(auth); // All routes protected

router.post('/', roomController.createRoom);
router.post('/:roomId/join', roomController.joinRoom);
router.post('/:roomId/leave', roomController.leaveRoom);
router.get('/:roomId', roomController.getRoom);
router.get('/', roomController.getMyRooms);

module.exports = router;
