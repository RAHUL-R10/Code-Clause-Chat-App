const users = [];

// Join user to chat
function userJoin(id, username, room) {
  const user = { id, username, room };

  users.push(user);

  return user;
}

// Get current user
function getCurrentUser(id) {
  return users.find(user => user.id === id);
}

// User leaves chat
function userLeave(id) {
  const index = users.findIndex(user => user.id === id);

  if (index !== -1) {
    return users.splice(index, 1)[0];
  }
}

// Get room users
function getRoomUsers(room) {
  return users.filter(user => user.room === room);
}

// Is this username already taken in the room? (case-insensitive)
function isUsernameTaken(username, room) {
  const name = username.toLowerCase();
  return users.some(user => user.room === room && user.username.toLowerCase() === name);
}

// Number of users in every room that has someone in it
function getRoomCounts() {
  const counts = {};
  for (const user of users) {
    counts[user.room] = (counts[user.room] || 0) + 1;
  }
  return counts;
}

module.exports = {
  userJoin,
  getCurrentUser,
  userLeave,
  getRoomUsers,
  isUsernameTaken,
  getRoomCounts
};
