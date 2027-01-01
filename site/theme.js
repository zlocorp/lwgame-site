try {
  const saved = localStorage.getItem('lwgame-theme');
  if (saved === 'light' || saved === 'dark') document.documentElement.style.colorScheme = saved;
} catch {}

window.addEventListener('DOMContentLoaded', () => {
  const theme = document.querySelector('.theme select');
  theme.value = document.documentElement.style.colorScheme;
  theme.onchange = () => {
    document.documentElement.style.colorScheme = theme.value;
    try { localStorage.setItem('lwgame-theme', theme.value); } catch {}
  };
});
