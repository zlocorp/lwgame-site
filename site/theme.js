try {
  const saved = localStorage.getItem('lwgame-theme');
  if (saved === 'light' || saved === 'dark') document.documentElement.style.colorScheme = saved;
} catch {}

const systemTheme = matchMedia('(prefers-color-scheme: dark)');
function updateThemeColor() {
  const scheme = document.documentElement.style.colorScheme;
  const dark = scheme ? scheme === 'dark' : systemTheme.matches;
  document.querySelector('meta[name="theme-color"]').content = dark ? '#0c1220' : '#ffffff';
}
updateThemeColor();
systemTheme.addEventListener('change', updateThemeColor);

window.addEventListener('DOMContentLoaded', () => {
  const theme = document.querySelector('.theme select');
  theme.value = document.documentElement.style.colorScheme;
  theme.onchange = () => {
    document.documentElement.style.colorScheme = theme.value;
    updateThemeColor();
    try { localStorage.setItem('lwgame-theme', theme.value); } catch {}
  };
});
