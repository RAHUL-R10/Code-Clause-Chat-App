// Ids start with a per-boot prefix so ids from before a server restart never collide with new ones
const bootId = Date.now().toString(36);
let nextId = 1;

// type: 'user' for chat messages, 'system' for notices.
// event (system only): 'join', 'leave' or 'info'.
// time is a timestamp so each browser can show it in its own timezone.
function formatMessage(username, text, type = 'user', event = null) {
  return {
    id: `${bootId}-${nextId++}`,
    type,
    event,
    username,
    text,
    time: Date.now()
  };
}

module.exports = formatMessage;
