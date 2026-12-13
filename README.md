# ChatOS

A real-time chat app that looks and feels like a retro terminal. Log in at a shell prompt, chat in IRC-style rooms, and type slash commands, all in the browser.

Built with Node.js, Express and Socket.IO. No frontend framework and no build step.

![ChatOS chat room in dark mode](docs/chat-dark.png)

| Boot and login | Light mode |
|---|---|
| ![Boot sequence and login prompt](docs/login.png) | ![Chat room in light mode](docs/chat-light.png) |

## Features

**Chat**
- Rooms: five preset rooms (`general`, `tech`, `gaming`, `music`, `random`), or type any name to create your own
- Message history: people who join late see the last 50 messages in the room
- Typing indicator: `priya is typing...`
- Reactions: 👍 ❤️ 😂 🔥 🎉 😮 👀 🚀 on any recent message
- @mentions: highlighted in the chat, with an optional sound and desktop notification
- Unread count in the browser tab title while you're away

**Writing messages**
- Markdown: `**bold**`, `*italic*`, `~~strike~~`, `` `code` ``, fenced code blocks and clickable links
- Emoji shortcodes with autocomplete (`:fire:` becomes 🔥), plus an emoji picker
- ↑/↓ to recall what you typed before, Shift+Enter for a new line

**The terminal look**
- A boot sequence and an interactive `login:` / `room:` prompt with Tab completion for room names
- Dark mode: green phosphor CRT with scanlines and glow
- Light mode: amber ink on green-bar printer paper
- A tmux-style status bar showing the room, user count, connection state and a clock
- Works on phones: the user list becomes a slide-out panel
- Respects your operating system's reduced-motion setting

## Commands

Type these in the chat input:

| Command | What it does |
|---|---|
| `/help` | List all commands and formatting |
| `/me <action>` | Post an action, e.g. `/me grabs coffee` shows as `* rahul grabs coffee` |
| `/shrug [text]` | Append ¯\\\_(ツ)\_/¯ |
| `/who` | List users in the room |
| `/whoami` | Show your session info |
| `/date` | Print the date and time |
| `/clear` | Clear your screen (only for you) |
| `/theme [dark\|light]` | Switch theme |
| `/sound [on\|off]` | Beep when someone @mentions you |
| `/notify [on\|off]` | Desktop notifications for @mentions |
| `/hack` | Hack the mainframe (a harmless joke) |
| `/matrix` | Enter the matrix |
| `/exit` | Leave the room |

To send a message that starts with `/`, type `//` instead.

## Getting started

You need [Node.js](https://nodejs.org/) 18 or newer.

```bash
git clone https://github.com/RAHUL-R10/Code-Clause-Chat-App.git
cd Code-Clause-Chat-App
npm install
npm start
```

Open http://localhost:3000. To chat with yourself, open it in two browser tabs with different names.

For development, `npm run dev` restarts the server whenever you save a file (it uses nodemon).

The server listens on the `PORT` environment variable if it's set, otherwise on 3000, so it runs as-is on hosts like Render or Railway.

## Project structure

```
server.js              Express server and Socket.IO events
utils/
  users.js             Who is online, in which room
  messages.js          Message format (id, type, text, time)
  history.js           Last 50 messages per room, and reactions
public/
  index.html           Boot screen and login
  chat.html            Chat room
  css/style.css        Both themes, layout and animations
  js/common.js         Theme switching and shared helpers
  js/join.js           Boot sequence and login prompts
  js/main.js           Chat client: messages, commands, typing, reactions, notifications
  js/markdown.js       Safe Markdown renderer
  js/emoji.js          Emoji shortcodes
```

## Limitations

- Everything lives in server memory, so restarting the server clears users, history and reactions.
- There are no accounts. A name only has to be unique within its room while that person is online.

## License

This project is licensed under the [MIT License](LICENSE).
