export const THEME_INIT_SCRIPT = `
(function () {
  try {
    var stored = localStorage.getItem('ledgertray-theme');
    if (stored === 'dark' || stored === 'light') {
      document.documentElement.setAttribute('data-theme', stored);
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  } catch (e) {}
})();
`;
