// Recent messages per room, kept in memory (cleared when the server restarts).

const MAX_PER_ROOM = 50;
const rooms = new Map(); // room -> [message]

function addMessage(room, message) {
  if (!rooms.has(room)) rooms.set(room, []);
  const list = rooms.get(room);
  list.push(message);
  if (list.length > MAX_PER_ROOM) list.shift();
}

function getHistory(room) {
  return rooms.get(room) || [];
}

function findMessage(room, id) {
  return getHistory(room).find(message => message.id === id);
}

function clearHistory(room) {
  rooms.delete(room);
}

// Add the user's reaction, or remove it if they already reacted with that emoji.
// reactions look like { '👍': ['rahul', 'priya'] }
function toggleReaction(message, emoji, username) {
  const reactions = message.reactions;
  const names = reactions[emoji] || [];
  const index = names.indexOf(username);

  if (index === -1) {
    names.push(username);
  } else {
    names.splice(index, 1);
  }

  if (names.length) {
    reactions[emoji] = names;
  } else {
    delete reactions[emoji];
  }
  return reactions;
}

module.exports = {
  addMessage,
  getHistory,
  findMessage,
  clearHistory,
  toggleReaction
};
