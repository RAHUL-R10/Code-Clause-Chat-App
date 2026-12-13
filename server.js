const path = require('path');
const http = require('http');
const express = require('express');
const socketio = require('socket.io');
const formatMessage = require('./utils/messages');
const {
  userJoin,
  getCurrentUser,
  userLeave,
  getRoomUsers,
  isUsernameTaken,
  getRoomCounts
} = require('./utils/users');
const { addMessage, getHistory, findMessage, clearHistory, toggleReaction } = require('./utils/history');

const app = express();
const server = http.createServer(app);
const io = socketio(server);

const BOT_NAME = 'system';
const PRESET_ROOMS = ['general', 'tech', 'gaming', 'music', 'random'];
const MAX_NAME_LENGTH = 20;
const MAX_ROOM_LENGTH = 24;
const MAX_MESSAGE_LENGTH = 1000;
const REACTIONS = ['👍', '❤️', '😂', '🔥', '🎉', '😮', '👀', '🚀'];

// Trim a value from the client and check it is a non-empty string within the limit
function clean(value, maxLength) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (!trimmed || trimmed.length > maxLength) return null;
  return trimmed;
}

// Set static folder
app.use(express.static(path.join(__dirname, 'public')));

// Rooms for the join page: preset rooms first, then any other active rooms, with online counts
app.get('/api/rooms', (req, res) => {
  const counts = getRoomCounts();
  const custom = Object.keys(counts).filter(room => !PRESET_ROOMS.includes(room));
  const rooms = [...PRESET_ROOMS, ...custom].map(name => ({
    name,
    online: counts[name] || 0,
    preset: PRESET_ROOMS.includes(name)
  }));
  res.json(rooms);
});

function sendRoomUsers(room) {
  io.to(room).emit('roomUsers', {
    room,
    users: getRoomUsers(room).map(user => ({ id: user.id, username: user.username }))
  });
}

// Run when client connects
io.on('connection', socket => {
  socket.on('joinRoom', ({ username, room } = {}) => {
    // A socket joins one room only
    if (getCurrentUser(socket.id)) return;

    username = clean(username, MAX_NAME_LENGTH);
    room = clean(room, MAX_ROOM_LENGTH);

    if (!username || !room) {
      socket.emit('joinError', 'Please enter a valid username and room.');
      return;
    }
    if (isUsernameTaken(username, room)) {
      socket.emit('joinError', `The name "${username}" is already taken in ${room}.`);
      return;
    }

    const user = userJoin(socket.id, username, room);
    socket.join(user.room);

    // Tell the client who it is
    socket.emit('joined', { id: socket.id, username: user.username, room: user.room, reactions: REACTIONS });

    // Recent messages, so people who join late can catch up
    socket.emit('history', getHistory(user.room));

    // Welcome current user
    socket.emit('message', formatMessage(BOT_NAME, `connected to #${user.room} as ${user.username}. type /help for commands.`, 'system', 'info'));

    // Broadcast when a user connects
    socket.broadcast
      .to(user.room)
      .emit('message', formatMessage(BOT_NAME, `${user.username} has joined #${user.room}`, 'system', 'join'));

    // Send users and room info
    sendRoomUsers(user.room);
  });

  // Listen for chatMessage
  socket.on('chatMessage', msg => {
    const user = getCurrentUser(socket.id);
    if (!user) {
      socket.emit('joinError', 'Your session expired. Please join again.');
      return;
    }

    const text = typeof msg === 'string' ? msg.trim() : '';
    if (!text || text.length > MAX_MESSAGE_LENGTH) return;

    const message = formatMessage(user.username, text);
    message.userId = socket.id;
    message.reactions = {};
    addMessage(user.room, message);
    io.to(user.room).emit('message', message);
  });

  // Typing indicator: tell everyone else in the room
  socket.on('typing', isTyping => {
    const user = getCurrentUser(socket.id);
    if (!user) return;
    socket.to(user.room).emit('typing', { username: user.username, typing: Boolean(isTyping) });
  });

  // Toggle a reaction on a recent message
  socket.on('react', ({ messageId, emoji } = {}) => {
    const user = getCurrentUser(socket.id);
    if (!user || !REACTIONS.includes(emoji)) return;

    const message = findMessage(user.room, messageId);
    if (!message) return;

    const reactions = toggleReaction(message, emoji, user.username);
    io.to(user.room).emit('reaction', { messageId, reactions });
  });

  // Runs when client disconnects
  socket.on('disconnect', () => {
    const user = userLeave(socket.id);

    if (user) {
      socket.to(user.room).emit('typing', { username: user.username, typing: false });
      io.to(user.room).emit('message', formatMessage(BOT_NAME, `${user.username} has left #${user.room}`, 'system', 'leave'));
      sendRoomUsers(user.room);

      // Custom rooms forget their history once everyone has left
      if (!PRESET_ROOMS.includes(user.room) && getRoomUsers(user.room).length === 0) {
        clearHistory(user.room);
      }
    }
  });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
