// Development only: helpers for looking at the menus and the display while the page is not visible.
const G = window.G; window.show = (f, n = 20) => { document.getElementById('ui').style.display = ''; f?.(); G.step(n); G.hud.update(0.2, true); document.querySelectorAll('.fade,.boot').forEach((e) => e.classList.remove('on')); return document.querySelector('.sheet .card')?.scrollHeight; };
