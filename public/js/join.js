// Join page: a fake boot sequence, then a terminal login that asks for a name and a room.

const screen = document.getElementById('screen');
const params = new URLSearchParams(location.search);

const MAX_NAME = 20;
const MAX_ROOM = 24;

const BANNER = `
 ██████╗██╗  ██╗ █████╗ ████████╗ ██████╗ ███████╗
██╔════╝██║  ██║██╔══██╗╚══██╔══╝██╔═══██╗██╔════╝
██║     ███████║███████║   ██║   ██║   ██║███████╗
██║     ██╔══██║██╔══██║   ██║   ██║   ██║╚════██║
╚██████╗██║  ██║██║  ██║   ██║   ╚██████╔╝███████║
 ╚═════╝╚═╝  ╚═╝╚═╝  ╚═╝   ╚═╝    ╚═════╝ ╚══════╝`.slice(1);

const BOOT_STEPS = [
  'Loading kernel modules: express, socket.io',
  'Mounting /rooms',
  'Starting realtime message daemon',
  'Calibrating sarcasm detector',
  'Establishing encrypted link ... jk, it is plaintext',
  'Reached target: Chat'
];

let skipAnimation = prefersReducedMotion;
let rooms = [];
let roomListEl = null;
let roomInput = null;
let activeInput = null;
let pendingRoom = params.get('room') || '';

// ---------- Output helpers ----------

function scrollDown() {
  screen.scrollTop = screen.scrollHeight;
}

// print('text') or print([node, 'text', ...], 'extra-class')
function print(parts = '', className = '') {
  const line = el('div', `boot-line ${className}`.trim());
  line.append(...(Array.isArray(parts) ? parts : [parts]));
  screen.appendChild(line);
  scrollDown();
  return line;
}

async function pause(ms) {
  if (!skipAnimation) await sleep(ms);
}

async function typeInto(node, text, speed = 28) {
  for (let i = 0; i < text.length; i++) {
    if (skipAnimation) {
      node.textContent += text.slice(i);
      return;
    }
    node.textContent += text[i];
    await sleep(speed);
  }
}

// Print "$ command" as if typed
async function command(cmd) {
  const line = print([el('span', 'accent', '$ ')]);
  const text = el('span');
  line.appendChild(text);
  await typeInto(text, cmd);
  await pause(150);
}

// ---------- Rooms ----------

async function fetchRooms() {
  try {
    const res = await fetch('/api/rooms');
    if (!res.ok) throw new Error(res.statusText);
    rooms = await res.json();
    return true;
  } catch (e) {
    return false;
  }
}

function renderRooms() {
  if (!roomListEl) return;
  roomListEl.innerHTML = '';
  for (const room of rooms) {
    const btn = el('button', 'room-item');
    btn.type = 'button';
    btn.dataset.room = room.name;
    btn.append(`${room.name}/`, el('span', room.online ? 'ok' : 'dim', ` [${room.online}]`));
    btn.title = `${room.online} online`;
    btn.addEventListener('click', () => pickRoom(room.name));
    roomListEl.appendChild(btn);
  }
  highlightRoom();
}

function pickRoom(name) {
  if (roomInput && !roomInput.readOnly) {
    roomInput.value = name;
    roomInput.focus();
    highlightRoom();
  } else if (activeInput) {
    pendingRoom = name;
    highlightRoom(name);
    activeInput.focus();
  }
}

function highlightRoom(name = roomInput ? roomInput.value : pendingRoom) {
  const current = name.trim().toLowerCase();
  if (!roomListEl) return;
  roomListEl.querySelectorAll('.room-item').forEach(btn => {
    btn.classList.toggle('selected', btn.dataset.room.toLowerCase() === current);
  });
}

// Tab completion for room names
function completeRoom(value) {
  const prefix = value.trim().toLowerCase();
  const matches = rooms.map(r => r.name).filter(n => n.toLowerCase().startsWith(prefix));
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) {
    print(matches.join('  '), 'dim');
    // Longest common prefix
    let common = matches[0];
    for (const m of matches) {
      while (!m.toLowerCase().startsWith(common.toLowerCase())) common = common.slice(0, -1);
    }
    return common.length > prefix.length ? common : null;
  }
  return null;
}

// ---------- Prompts ----------

function ask(label, { value = '', validate, complete, onInput } = {}) {
  return new Promise(resolve => {
    const line = el('div', 'prompt-line');
    const input = el('input', 'prompt-input');
    const lab = el('label', null, label);
    input.id = `prompt-${label.replace(/\W/g, '')}`;
    lab.htmlFor = input.id;
    input.value = value;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('autocapitalize', 'off');
    line.append(lab, input);
    screen.appendChild(line);

    activeInput = input;
    input.focus();
    scrollDown();

    if (onInput) input.addEventListener('input', onInput);

    input.addEventListener('keydown', e => {
      if (e.key === 'Tab' && complete) {
        e.preventDefault();
        const completed = complete(input.value);
        if (completed) input.value = completed;
        if (onInput) onInput();
        screen.appendChild(line); // keep the prompt below any printed candidates
        input.focus();
        scrollDown();
        return;
      }
      if (e.key !== 'Enter') return;
      e.preventDefault();

      const v = input.value.trim().replace(/\s+/g, ' ');
      const error = validate ? validate(v) : null;
      if (error) {
        print([el('span', 'fail', 'error: '), error]);
        screen.appendChild(line);
        input.focus();
        scrollDown();
        return;
      }
      input.value = v;
      input.readOnly = true;
      activeInput = null;
      resolve(v);
    });
  });
}

function validateName(v) {
  if (!v) return 'login name cannot be empty';
  if (v.length > MAX_NAME) return `login name too long (max ${MAX_NAME} chars)`;
  return null;
}

function validateRoom(v) {
  if (!v) return 'room cannot be empty — pick one from the list or invent one';
  if (v.length > MAX_ROOM) return `room name too long (max ${MAX_ROOM} chars)`;
  return null;
}

// ---------- Main sequence ----------

async function boot() {
  print([el('span', 'dim', 'ChatOS v2.6.0 (tty1) — press any key to skip')]);
  await pause(300);

  for (const step of BOOT_STEPS) {
    print([el('span', 'tag ok', '[ OK ]'), step]);
    await pause(120 + Math.random() * 160);
  }

  const banner = el('pre', 'banner', BANNER);
  banner.setAttribute('aria-label', 'ChatOS');
  screen.appendChild(banner);
  print(el('span', 'dim', '  real-time chat for people who live in the terminal'));
  print('');
  await pause(300);

  await command('ls /rooms');
  if (await fetchRooms()) {
    roomListEl = el('div', 'room-list');
    screen.appendChild(roomListEl);
    renderRooms();
  } else {
    print([el('span', 'warn', 'warn: '), 'could not list /rooms — you can still type a room name']);
  }

  if (params.get('error')) {
    print([el('span', 'tag fail', '[FAIL]'), params.get('error')]);
  }

  // Boot is over: stop treating key presses as "skip"
  skipAnimation = true;
  login();
}

async function login() {
  let savedName = params.get('username');
  if (!savedName) {
    try {
      savedName = localStorage.getItem('username') || '';
    } catch (e) {
      savedName = '';
    }
  }

  print('');
  print(
    [
      el('span', null, 'type and press '),
      el('kbd', null, 'Enter'),
      el('span', null, ' · '),
      el('kbd', null, 'Tab'),
      el('span', null, ' completes room names · click a room to pick it')
    ],
    'hint'
  );

  const username = await ask('login:', { value: savedName, validate: validateName });

  const roomPromise = ask('room:', {
    value: pendingRoom,
    validate: validateRoom,
    complete: completeRoom,
    onInput: () => highlightRoom()
  });
  roomInput = activeInput;
  highlightRoom();
  const room = await roomPromise;

  try {
    localStorage.setItem('username', username);
  } catch (e) {
    // Not saved; the login still works
  }

  await connect(username, room);
}

async function connect(username, room) {
  const line = print([el('span', 'dim', `connecting to /rooms/${room} as ${username} `)]);
  const spinner = el('span', 'accent');
  line.appendChild(spinner);

  if (!prefersReducedMotion) {
    const frames = ['|', '/', '-', '\\'];
    for (let i = 0; i < 10; i++) {
      spinner.textContent = frames[i % frames.length];
      await sleep(70);
    }
  }
  spinner.textContent = 'OK';

  const query = new URLSearchParams({ username, room });
  location.href = `chat.html?${query}`;
}

// ---------- Global input ----------

// Any key or click during the boot skips the animation
window.addEventListener('keydown', () => {
  skipAnimation = true;
});

screen.addEventListener('click', () => {
  skipAnimation = true;
  // Clicking anywhere on the terminal focuses the prompt, unless selecting text
  if (activeInput && !window.getSelection().toString()) activeInput.focus();
});

// Keep online counts fresh
setInterval(async () => {
  if (roomListEl && (await fetchRooms())) renderRooms();
}, 10000);

boot();
