const chatForm = document.getElementById('chat-form');
const msgInput = document.getElementById('msg');
const output = document.getElementById('chat-messages');
const userList = document.getElementById('users');
const newOutputBtn = document.getElementById('new-output-btn');
const windowEl = document.getElementById('window');
const typingLine = document.getElementById('typing-line');
const emojiSuggest = document.getElementById('emoji-suggest');
const emojiPicker = document.getElementById('emoji-picker');
const emojiBtn = document.getElementById('emoji-btn');
const reactionPicker = document.getElementById('reaction-picker');

const MAX_LENGTH = 1000;
const HISTORY_SIZE = 50;
const TYPING_IDLE_MS = 2500; // stop "typing" after this long without a key press
const TYPING_STALE_MS = 6000; // forget someone else's "typing" if we hear nothing

// Get username and room from URL
const params = new URLSearchParams(location.search);
const username = (params.get('username') || '').trim();
const room = (params.get('room') || '').trim();

if (!username || !room) {
  location.replace('index.html');
}

let myId = null;
let myName = username;
let myRoom = room;
let roomUsers = [];
let reactionChoices = [];
let historyShown = false;
const sessionStart = Date.now();

// Messages already on screen, so a reconnect does not print them twice
const renderedIds = new Set();
const lineById = new Map();

// Up/Down arrow history of what you typed
const inputHistory = [];
let historyIndex = 0;
let draft = '';

// Settings saved between visits
const settings = loadSettings();

const socket = io();

// ---------- Socket events ----------

// Join (and re-join after a reconnect, since the server forgets us when we disconnect)
socket.on('connect', () => {
  setLink(true);
  socket.emit('joinRoom', { username, room });
});

socket.on('disconnect', () => {
  setLink(false);
  typingUsers.forEach(timer => clearTimeout(timer));
  typingUsers.clear();
  renderTyping();
  printLocal('link lost — trying to reconnect…', 'warn');
});

socket.on('joined', user => {
  myId = user.id;
  myName = user.username;
  myRoom = user.room;
  reactionChoices = user.reactions || [];
  updateTitle();
  document.getElementById('title').textContent = `${myName}@chatos: ~/rooms/${myRoom}`;
  document.getElementById('ps1-user').textContent = myName;
  document.getElementById('ps1-path').textContent = `~/${myRoom}`;
  document.getElementById('status-room').textContent = `[#${myRoom}]`;
  document.getElementById('pane-room').textContent = `# ${myRoom}`;
});

socket.on('joinError', message => {
  const back = new URLSearchParams({ error: message, username, room });
  location.replace(`index.html?${back}`);
});

socket.on('history', messages => {
  const missed = messages.filter(m => !renderedIds.has(m.id));
  missed.forEach(m => outputMessage(m, { fromHistory: true }));

  if (!historyShown && missed.length) {
    output.appendChild(el('div', 'divider', `end of history · ${missed.length} earlier message${missed.length === 1 ? '' : 's'}`));
  }
  historyShown = true;
  afterOutput(true);
});

socket.on('roomUsers', ({ users }) => {
  roomUsers = users;
  outputUsers(users);
});

socket.on('message', message => {
  const stick = isNearBottom() || message.userId === myId;
  outputMessage(message);
  afterOutput(stick);
});

socket.on('reaction', ({ messageId, reactions }) => {
  const line = lineById.get(messageId);
  if (line && line.isConnected) renderReactions(line, reactions);
});

// ---------- Rendering ----------

function timestamp(time = Date.now()) {
  const d = new Date(time);
  const pad = n => String(n).padStart(2, '0');
  return `[${pad(d.getHours())}:${pad(d.getMinutes())}]`;
}

// Build one log line: [hh:mm] nick body. `content` is a string or an array of nodes.
function logLine(time, nick, nickClassName, content, extraClass = '') {
  const line = el('div', `line ${extraClass}`.trim());
  const ts = el('time', 'ts', timestamp(time));
  ts.dateTime = new Date(time).toISOString();
  ts.title = new Date(time).toLocaleString();

  const body = el('div', 'body');
  const text = el('div', 'text');
  text.append(...(typeof content === 'string' ? [content] : content));
  body.appendChild(text);

  line.append(ts, el('span', `nick ${nickClassName}`.trim(), nick), body);
  output.appendChild(line);
  return line;
}

function mentionsMe(text) {
  return text.toLowerCase().includes(`@${myName.toLowerCase()}`);
}

function outputMessage(message, { fromHistory = false } = {}) {
  if (message.id) {
    if (renderedIds.has(message.id)) return;
    renderedIds.add(message.id);
  }

  if (message.type === 'system') {
    const arrow = { join: '-->', leave: '<--' }[message.event] || '-!-';
    logLine(message.time, arrow, '', message.text, `sys ${message.event || ''}`);
    return;
  }

  // Someone who sent a message is no longer typing
  clearTyping(message.username);

  // After a reconnect our socket id changes, so history is matched by name
  const own = message.userId === myId || (fromHistory && message.username === myName);
  const mention = !own && mentionsMe(message.text);
  const classes = ['msg'];
  if (own) classes.push('own');
  if (mention) classes.push('mention');
  if (fromHistory) classes.push('old');

  let line;
  if (message.text.startsWith('/me ')) {
    // "/me waves" is shown as "* rahul waves"
    classes.push('action');
    const content = [`${message.username} `, ...renderMarkdown(replaceShortcodes(message.text.slice(4)))];
    line = logLine(message.time, '*', nickClass(message.username), content, classes.join(' '));
  } else {
    line = logLine(message.time, `<${message.username}>`, nickClass(message.username), renderMarkdown(replaceShortcodes(message.text)), classes.join(' '));
  }

  addReactionControls(line, message);

  if (!fromHistory && !own) notifyIncoming(message, mention);
}

// Lines only you can see (command output, warnings)
function printLocal(text, tone = '') {
  const stick = isNearBottom();
  const line = logLine(Date.now(), '::', '', text, 'local');
  if (tone) line.querySelector('.text').classList.add(tone);
  afterOutput(stick);
  return line;
}

function printBlock(text) {
  const stick = isNearBottom();
  output.appendChild(el('pre', 'output-block', text));
  afterOutput(stick);
}

function outputUsers(users) {
  const sorted = [...users].sort((a, b) => (b.id === myId) - (a.id === myId));

  userList.innerHTML = '';
  for (const user of sorted) {
    const li = el('li');
    li.append(el('span', 'status', '●'), el('span', `name ${nickClass(user.username)}`, user.username));
    if (user.id === myId) li.append(el('span', 'dim', '(you)'));
    userList.appendChild(li);
  }

  const count = users.length;
  document.getElementById('status-users').textContent = `${count} user${count === 1 ? '' : 's'}`;
}

// ---------- Reactions ----------

function addReactionControls(line, message) {
  line.dataset.id = message.id;
  lineById.set(message.id, line);

  const reactBtn = el('button', 'react-btn', '+');
  reactBtn.type = 'button';
  reactBtn.title = 'React';
  reactBtn.setAttribute('aria-label', `React to ${message.username}'s message`);
  reactBtn.addEventListener('click', e => {
    e.stopPropagation();
    openReactionPicker(message.id, reactBtn);
  });

  const row = el('div', 'reactions');
  line.querySelector('.body').appendChild(row);
  line.appendChild(reactBtn);
  renderReactions(line, message.reactions);
}

function renderReactions(line, reactions = {}) {
  const row = line.querySelector('.reactions');
  row.innerHTML = '';

  for (const [emoji, names] of Object.entries(reactions)) {
    const btn = el('button', 'reaction');
    btn.type = 'button';
    btn.append(emoji, el('span', 'count', String(names.length)));
    if (names.includes(myName)) btn.classList.add('mine');
    btn.title = names.join(', ');
    btn.setAttribute('aria-label', `${emoji} from ${names.join(', ')}. Click to toggle yours.`);
    btn.addEventListener('click', e => {
      e.stopPropagation();
      react(line.dataset.id, emoji);
    });
    row.appendChild(btn);
  }
  row.hidden = row.children.length === 0;
}

function react(messageId, emoji) {
  if (!socket.connected) return printLocal('not connected — reaction not sent', 'fail');
  socket.emit('react', { messageId, emoji });
}

function openReactionPicker(messageId, anchor) {
  closePopups();
  reactionPicker.innerHTML = '';
  for (const emoji of reactionChoices) {
    const btn = el('button', 'emoji-cell', emoji);
    btn.type = 'button';
    btn.setAttribute('aria-label', `React with ${emoji}`);
    btn.addEventListener('click', e => {
      e.stopPropagation();
      react(messageId, emoji);
      closePopups();
    });
    reactionPicker.appendChild(btn);
  }

  reactionPicker.hidden = false;
  const rect = anchor.getBoundingClientRect();
  const width = reactionPicker.offsetWidth;
  const height = reactionPicker.offsetHeight;
  const top = rect.top - height - 6 > 0 ? rect.top - height - 6 : rect.bottom + 6;
  reactionPicker.style.top = `${top}px`;
  reactionPicker.style.left = `${Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8))}px`;
  reactionPicker.querySelector('button')?.focus();
}

// ---------- Typing indicator ----------

const typingUsers = new Map(); // name -> timer that forgets them
let isTyping = false;
let typingTimer = null;

function startTyping() {
  if (!socket.connected) return;
  if (!isTyping) {
    isTyping = true;
    socket.emit('typing', true);
  }
  clearTimeout(typingTimer);
  typingTimer = setTimeout(stopTyping, TYPING_IDLE_MS);
}

function stopTyping() {
  clearTimeout(typingTimer);
  if (isTyping) {
    isTyping = false;
    socket.emit('typing', false);
  }
}

socket.on('typing', ({ username: name, typing }) => {
  clearTimeout(typingUsers.get(name));
  if (typing) {
    typingUsers.set(name, setTimeout(() => clearTyping(name), TYPING_STALE_MS));
  } else {
    typingUsers.delete(name);
  }
  renderTyping();
});

function clearTyping(name) {
  if (!typingUsers.has(name)) return;
  clearTimeout(typingUsers.get(name));
  typingUsers.delete(name);
  renderTyping();
}

function renderTyping() {
  const names = [...typingUsers.keys()];
  typingLine.innerHTML = '';
  if (!names.length) return;

  let who;
  if (names.length === 1) who = `${names[0]} is`;
  else if (names.length === 2) who = `${names[0]} and ${names[1]} are`;
  else if (names.length === 3) who = `${names[0]}, ${names[1]} and ${names[2]} are`;
  else who = `${names.length} people are`;

  typingLine.append(el('span', 'accent', '> '), `${who} typing`, el('span', 'typing-dots'));
}

// ---------- Notifications ----------

let unread = 0;

function loadSettings() {
  const defaults = { sound: true, notify: false };
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem('chatos-settings') || '{}') };
  } catch (e) {
    return defaults;
  }
}

function saveSettings() {
  try {
    localStorage.setItem('chatos-settings', JSON.stringify(settings));
  } catch (e) {
    // Not saved; still applies for this visit
  }
}

function pageActive() {
  return !document.hidden && document.hasFocus();
}

function updateTitle() {
  document.title = `${unread ? `(${unread}) ` : ''}#${myRoom} · ChatOS`;
}

function notifyIncoming(message, mention) {
  if (!pageActive()) {
    unread++;
    updateTitle();
  }
  if (!mention) return;

  if (settings.sound) beep();
  if (settings.notify && !pageActive() && 'Notification' in window && Notification.permission === 'granted') {
    const text = message.text.startsWith('/me ') ? `* ${message.username} ${message.text.slice(4)}` : message.text;
    new Notification(`${message.username} mentioned you in #${myRoom}`, {
      body: text.slice(0, 140),
      tag: 'chatos-mention'
    });
  }
}

function clearUnread() {
  if (pageActive() && unread) {
    unread = 0;
    updateTitle();
  }
}
window.addEventListener('focus', clearUnread);
document.addEventListener('visibilitychange', clearUnread);

// Retro two-tone blip made with Web Audio (no sound file needed)
let audioCtx = null;
function beep() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    [880, 1320].forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const start = audioCtx.currentTime + i * 0.09;
      osc.type = 'square';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.04, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.08);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + 0.09);
    });
  } catch (e) {
    // Audio not available; ignore
  }
}

// ---------- Scrolling ----------

function isNearBottom() {
  return output.scrollHeight - output.scrollTop - output.clientHeight < 80;
}

function afterOutput(stick) {
  if (stick) {
    output.scrollTop = output.scrollHeight;
    newOutputBtn.classList.remove('show');
  } else {
    newOutputBtn.classList.add('show');
  }
}

output.addEventListener('scroll', () => {
  if (isNearBottom()) newOutputBtn.classList.remove('show');
  if (!reactionPicker.hidden) closePopups();
});

newOutputBtn.addEventListener('click', () => afterOutput(true));

// ---------- Commands ----------

const HELP = `available commands:
  /help                 show this help
  /me <action>          describe an action        e.g. /me grabs coffee
  /shrug [text]         append ¯\\_(ツ)_/¯
  /who                  list users in this room
  /whoami               show your session info
  /date                 print the date and time
  /clear                clear the screen (only for you)
  /theme [dark|light]   switch theme
  /sound [on|off]       beep when someone @mentions you
  /notify [on|off]      desktop notification for @mentions
  /hack                 hack the mainframe
  /matrix               enter the matrix
  /exit                 leave the room

formatting:
  **bold**  *italic*  ~~strike~~  \`code\`  \`\`\`code block\`\`\`  :fire: → 🔥

tips: ↑/↓ recall history · Shift+Enter new line · hover a message and click + to react
      start with // to send a literal /`;

function onOff(args, current) {
  const choice = args.toLowerCase();
  if (!choice) return !current;
  if (choice === 'on') return true;
  if (choice === 'off') return false;
  return null;
}

const commands = {
  help: () => printBlock(HELP),
  me: args => {
    if (!args) return printLocal('usage: /me <action>', 'warn');
    send(`/me ${args}`);
  },
  shrug: args => send(`${args ? `${args} ` : ''}¯\\_(ツ)_/¯`),
  who: () => {
    const names = roomUsers.map(u => (u.id === myId ? `${u.username} (you)` : u.username));
    printBlock(`${names.length} user(s) in #${myRoom}:\n  ${names.join('\n  ')}`);
  },
  whoami: () => printLocal(`${myName} on #${myRoom} · session ${formatDuration(Date.now() - sessionStart)} · socket ${myId || 'offline'}`),
  date: () => printLocal(new Date().toString()),
  clear: () => {
    output.innerHTML = '';
    lineById.clear();
  },
  theme: args => {
    const choice = args.toLowerCase();
    if (choice && choice !== 'dark' && choice !== 'light') return printLocal('usage: /theme [dark|light]', 'warn');
    if (choice) setTheme(choice);
    else toggleTheme();
    printLocal(`theme set to ${document.documentElement.dataset.theme}`);
  },
  sound: args => {
    const value = onOff(args, settings.sound);
    if (value === null) return printLocal('usage: /sound [on|off]', 'warn');
    settings.sound = value;
    saveSettings();
    if (value) beep();
    printLocal(`mention sound ${value ? 'on' : 'off'}`);
  },
  notify: async args => {
    const value = onOff(args, settings.notify);
    if (value === null) return printLocal('usage: /notify [on|off]', 'warn');
    if (value) {
      if (!('Notification' in window)) return printLocal('this browser does not support notifications', 'fail');
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        return printLocal('notifications are blocked — allow them in your browser site settings', 'fail');
      }
    }
    settings.notify = value;
    saveSettings();
    printLocal(`desktop notifications for @mentions ${value ? 'on' : 'off'}`);
  },
  hack: () => fakeHack(),
  matrix: () => matrixRain(),
  exit: () => {
    location.href = 'index.html';
  }
};
commands.quit = commands.exit;
commands.logout = commands.exit;
commands.cls = commands.clear;

function runCommand(input) {
  const [, name, args = ''] = input.match(/^\/(\S+)\s*([\s\S]*)$/) || [];
  const command = commands[(name || '').toLowerCase()];
  if (!command) {
    printLocal(`chatsh: command not found: /${name || ''} — try /help`, 'fail');
    return;
  }
  command(args.trim());
}

function formatDuration(ms) {
  const s = Math.floor(ms / 1000);
  const pad = n => String(n).padStart(2, '0');
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

async function fakeHack() {
  const steps = [
    ['scanning ports on 127.0.0.1 …', 'dim'],
    ['found open port 3000 (socket.io)', 'ok'],
    ['injecting ☕ into the mainframe …', 'dim'],
    ['bypassing firewall', 'progress'],
    ['ACCESS GRANTED', 'ok'],
    ['…just kidding. this is a chat app. be nice :)', 'warn']
  ];
  for (const [text, tone] of steps) {
    if (tone === 'progress') {
      const line = printLocal('');
      const textEl = line.querySelector('.text');
      for (let i = 0; i <= 20; i++) {
        textEl.textContent = `${text} [${'█'.repeat(i)}${'░'.repeat(20 - i)}] ${i * 5}%`;
        await sleep(prefersReducedMotion ? 0 : 60);
      }
    } else {
      printLocal(text, tone);
      await sleep(prefersReducedMotion ? 0 : 350);
    }
  }
}

function matrixRain() {
  if (prefersReducedMotion) {
    printLocal('the matrix is disabled while reduced motion is on', 'warn');
    return;
  }
  if (document.getElementById('matrix')) return;

  const canvas = el('canvas');
  canvas.id = 'matrix';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const size = 16;
  const chars = 'アイウエオカキクケコサシスセソタチツテト0123456789ABCDEF<>/{}';
  const drops = Array(Math.ceil(canvas.width / size)).fill(0).map(() => Math.random() * -50);
  const color = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
  const fade = document.documentElement.dataset.theme === 'dark' ? 'rgba(3, 7, 3, 0.12)' : 'rgba(247, 241, 225, 0.15)';

  printLocal('wake up, neo…', 'ok');
  const start = performance.now();

  function frame(now) {
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = color;
    ctx.font = `${size}px monospace`;
    drops.forEach((y, i) => {
      ctx.fillText(chars[Math.floor(Math.random() * chars.length)], i * size, y * size);
      drops[i] = y * size > canvas.height && Math.random() > 0.97 ? 0 : y + 1;
    });
    if (now - start < 5000) {
      requestAnimationFrame(frame);
    } else {
      canvas.remove();
    }
  }
  requestAnimationFrame(frame);
}

// ---------- Emoji: :shortcode autocomplete + picker ----------

let suggestState = null; // { items, index, start }

function updateSuggest() {
  const caret = msgInput.selectionStart;
  if (caret !== msgInput.selectionEnd) return closeSuggest();

  const before = msgInput.value.slice(0, caret);
  const match = before.match(/(?:^|[\s(])(:([a-z0-9_+-]{2,}))$/i);
  if (!match) return closeSuggest();

  const items = searchEmoji(match[2]);
  if (!items.length) return closeSuggest();

  suggestState = { items, index: 0, start: caret - match[1].length };
  renderSuggest();
}

function renderSuggest() {
  emojiSuggest.innerHTML = '';
  suggestState.items.forEach((item, i) => {
    const li = el('li');
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', String(i === suggestState.index));
    li.append(el('span', 'emoji', item.emoji), el('span', null, `:${item.name}:`));
    li.addEventListener('mousedown', e => {
      e.preventDefault(); // keep focus in the textarea
      acceptSuggest(i);
    });
    emojiSuggest.appendChild(li);
  });
  emojiSuggest.hidden = false;
}

function acceptSuggest(i = suggestState.index) {
  const { items, start } = suggestState;
  msgInput.setRangeText(items[i].emoji, start, msgInput.selectionStart, 'end');
  closeSuggest();
  updateComposer();
}

function closeSuggest() {
  suggestState = null;
  emojiSuggest.hidden = true;
}

function insertAtCaret(text) {
  msgInput.focus();
  msgInput.setRangeText(text, msgInput.selectionStart, msgInput.selectionEnd, 'end');
  updateComposer();
}

function buildEmojiPicker() {
  const nameOf = new Map();
  for (const [name, emoji] of Object.entries(EMOJI)) {
    if (!nameOf.has(emoji)) nameOf.set(emoji, name);
  }
  for (const emoji of EMOJI_GRID) {
    const btn = el('button', 'emoji-cell', emoji);
    btn.type = 'button';
    btn.title = `:${nameOf.get(emoji)}:`;
    btn.setAttribute('aria-label', nameOf.get(emoji).replace(/_/g, ' '));
    btn.addEventListener('click', () => insertAtCaret(emoji));
    emojiPicker.appendChild(btn);
  }
}
buildEmojiPicker();

emojiBtn.addEventListener('click', e => {
  e.stopPropagation();
  const open = emojiPicker.hidden;
  closePopups();
  emojiPicker.hidden = !open;
  emojiBtn.setAttribute('aria-expanded', String(open));
});

function closePopups() {
  closeSuggest();
  emojiPicker.hidden = true;
  emojiBtn.setAttribute('aria-expanded', 'false');
  reactionPicker.hidden = true;
}

document.addEventListener('click', e => {
  if (!emojiPicker.contains(e.target) && !reactionPicker.contains(e.target)) {
    emojiPicker.hidden = true;
    emojiBtn.setAttribute('aria-expanded', 'false');
    reactionPicker.hidden = true;
  }
});

// ---------- Input ----------

function send(text) {
  if (!socket.connected) {
    printLocal('not connected — message not sent', 'fail');
    return;
  }
  socket.emit('chatMessage', replaceShortcodes(text));
}

chatForm.addEventListener('submit', e => {
  e.preventDefault();

  const value = msgInput.value.trim();
  if (!value) return;

  inputHistory.push(value);
  if (inputHistory.length > HISTORY_SIZE) inputHistory.shift();
  historyIndex = inputHistory.length;
  draft = '';

  stopTyping();
  closePopups();

  if (value.startsWith('//')) {
    send(value.slice(1));
  } else if (value.startsWith('/')) {
    runCommand(value);
  } else {
    send(value);
  }

  msgInput.value = '';
  updateComposer();
  msgInput.focus();
});

msgInput.addEventListener('keydown', e => {
  // Emoji autocomplete takes the arrow, Tab, Enter and Escape keys while open
  if (suggestState) {
    const count = suggestState.items.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      suggestState.index = (suggestState.index + (e.key === 'ArrowDown' ? 1 : count - 1)) % count;
      renderSuggest();
      return;
    }
    if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
      e.preventDefault();
      acceptSuggest();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      closeSuggest();
      return;
    }
  }

  // Enter sends, Shift+Enter adds a new line
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    chatForm.requestSubmit();
    return;
  }

  // Up/Down walk through history while the input is a single line
  if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !msgInput.value.includes('\n')) {
    if (!inputHistory.length) return;
    e.preventDefault();
    if (historyIndex === inputHistory.length) draft = msgInput.value;

    historyIndex += e.key === 'ArrowUp' ? -1 : 1;
    historyIndex = Math.max(0, Math.min(inputHistory.length, historyIndex));
    msgInput.value = historyIndex === inputHistory.length ? draft : inputHistory[historyIndex];
    updateComposer();
    msgInput.setSelectionRange(msgInput.value.length, msgInput.value.length);
  }
});

msgInput.addEventListener('input', () => {
  updateComposer();
  updateSuggest();

  // Commands are private, so they do not count as typing
  const value = msgInput.value.trim();
  if (value && !value.startsWith('/')) startTyping();
  else stopTyping();
});

msgInput.addEventListener('blur', () => setTimeout(closeSuggest, 100));

function updateComposer() {
  // Grow the textarea with its content
  msgInput.style.height = 'auto';
  msgInput.style.height = `${msgInput.scrollHeight}px`;

  const left = MAX_LENGTH - msgInput.value.length;
  document.getElementById('status-chars').textContent = left <= 100 ? `${left} chars left` : '';
}

// Clicking empty space in the log focuses the prompt (unless selecting text or clicking a control)
output.addEventListener('click', e => {
  if (e.target.closest('button, a')) return;
  if (!window.getSelection().toString()) msgInput.focus();
});

// ---------- Status bar ----------

function setLink(ok) {
  const link = document.getElementById('status-link');
  link.textContent = ok ? 'link: OK' : 'link: LOST';
  link.classList.toggle('link-lost', !ok);
}

function tickClock() {
  document.getElementById('status-clock').textContent = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit'
  });
}
tickClock();
setInterval(tickClock, 10000);

// ---------- Mobile who pane ----------

document.getElementById('who-toggle').addEventListener('click', () => windowEl.classList.add('who-open'));
document.getElementById('pane-close').addEventListener('click', () => windowEl.classList.remove('who-open'));
document.getElementById('pane-backdrop').addEventListener('click', () => windowEl.classList.remove('who-open'));
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    windowEl.classList.remove('who-open');
    closePopups();
  }
});

msgInput.focus();
