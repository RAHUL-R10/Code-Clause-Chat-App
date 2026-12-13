// Shared by both pages. Loaded in <head> so the saved theme applies before the page paints.

(function applySavedTheme() {
  let theme = null;
  try {
    theme = localStorage.getItem('theme');
  } catch (e) {
    // localStorage can be blocked; fall back to the system setting
  }
  if (theme !== 'dark' && theme !== 'light') {
    theme = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  document.documentElement.dataset.theme = theme;
})();

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem('theme', theme);
  } catch (e) {
    // Not saved, but the change still applies to this page
  }
}

function toggleTheme() {
  setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.theme-toggle').forEach(btn => btn.addEventListener('click', toggleTheme));
});

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Same name always gets the same colour class (n0..n7)
function nickClass(name) {
  let hash = 0;
  for (const ch of name.toLowerCase()) {
    hash = (hash * 31 + ch.codePointAt(0)) | 0;
  }
  return `n${Math.abs(hash) % 8}`;
}

// Small helper: el('span', 'dim', 'text') -> <span class="dim">text</span>
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
