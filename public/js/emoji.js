// Emoji shortcodes: type :fire: to get 🔥. Order matters for the picker grid and autocomplete.

const EMOJI = {
  // faces
  smile: '😄', grin: '😁', joy: '😂', rofl: '🤣', wink: '😉', blush: '😊', heart_eyes: '😍',
  star_struck: '🤩', kiss: '😘', yum: '😋', stuck_out_tongue: '😛', zany: '🤪', nerd: '🤓',
  sunglasses: '😎', thinking: '🤔', raised_eyebrow: '🤨', neutral: '😐', expressionless: '😑',
  smirk: '😏', unamused: '😒', rolling_eyes: '🙄', grimacing: '😬', relieved: '😌',
  pensive: '😔', sleepy: '😪', sleeping: '😴', mask: '😷', hot: '🥵', cold: '🥶', dizzy_face: '😵',
  exploding_head: '🤯', cowboy: '🤠', party: '🥳', confused: '😕', worried: '😟', open_mouth: '😮',
  astonished: '😲', flushed: '😳', pleading: '🥺', cry: '😢', sob: '😭', scream: '😱',
  angry: '😠', rage: '😡', skull: '💀', clown: '🤡', ghost: '👻', alien: '👽', robot: '🤖',
  space_invader: '👾', poop: '💩', see_no_evil: '🙈', facepalm: '🤦', shrug: '🤷',
  // hands
  wave: '👋', thumbsup: '👍', '+1': '👍', thumbsdown: '👎', '-1': '👎', ok_hand: '👌',
  v: '✌️', crossed_fingers: '🤞', metal: '🤘', point_up: '☝️', clap: '👏', raised_hands: '🙌',
  pray: '🙏', handshake: '🤝', muscle: '💪', eyes: '👀', brain: '🧠',
  // hearts & symbols
  heart: '❤️', orange_heart: '🧡', yellow_heart: '💛', green_heart: '💚', blue_heart: '💙',
  purple_heart: '💜', black_heart: '🖤', broken_heart: '💔', sparkles: '✨', star: '⭐',
  fire: '🔥', boom: '💥', zap: '⚡', '100': '💯', check: '✅', x: '❌', warning: '⚠️',
  question: '❓', exclamation: '❗', bulb: '💡', tada: '🎉', confetti: '🎊', trophy: '🏆',
  // dev
  computer: '💻', keyboard: '⌨️', bug: '🐛', rocket: '🚀', gear: '⚙️', wrench: '🔧',
  hammer: '🔨', lock: '🔒', unlock: '🔓', key: '🔑', shield: '🛡️', package: '📦', memo: '📝',
  chart: '📈', floppy: '💾', satellite: '📡', link: '🔗', hourglass: '⏳', terminal: '🖥️',
  // food & misc
  coffee: '☕', tea: '🍵', beer: '🍺', pizza: '🍕', burger: '🍔', taco: '🌮', cookie: '🍪',
  cake: '🍰', popcorn: '🍿', sun: '☀️', moon: '🌙', rainbow: '🌈', snowflake: '❄️',
  earth: '🌍', cat: '🐱', dog: '🐶', unicorn: '🦄', snake: '🐍', crab: '🦀', penguin: '🐧',
  music: '🎵', headphones: '🎧', video_game: '🎮', dart: '🎯', dice: '🎲', money: '💰', gift: '🎁'
};

// Unique emojis for the picker grid (skips aliases like :+1:)
const EMOJI_GRID = [...new Set(Object.values(EMOJI))];

// Up to `limit` shortcodes starting with (then containing) the query
function searchEmoji(query, limit = 6) {
  const q = query.toLowerCase();
  const names = Object.keys(EMOJI);
  const starts = names.filter(n => n.startsWith(q));
  const contains = names.filter(n => !n.startsWith(q) && n.includes(q));
  return [...starts, ...contains].slice(0, limit).map(name => ({ name, emoji: EMOJI[name] }));
}

// Replace :shortcodes: with emoji, but not inside `code` or ```code blocks```
function replaceShortcodes(text) {
  return text
    .split(/(```[\s\S]*?```|`[^`\n]*`)/)
    .map((part, i) =>
      i % 2 === 1 ? part : part.replace(/:([a-z0-9_+-]+):/gi, (match, name) => EMOJI[name.toLowerCase()] || match)
    )
    .join('');
}
