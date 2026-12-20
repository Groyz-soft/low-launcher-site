'use strict';
const one = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];

// Keep all navigation and full image links usable without JavaScript.
const bar = one('.topbar');
const toggle = one('.menu');
const narrow = matchMedia('(max-width:760px)');
function menu(open) {
  bar.classList.toggle('open', open);
  toggle.setAttribute('aria-expanded', String(open));
}
function syncMenu() {
  toggle.hidden = !narrow.matches;
  menu(false);
}
bar.classList.add('ready');
syncMenu();
narrow.addEventListener('change', syncMenu);
toggle.addEventListener('click', () => {
  const opening = !bar.classList.contains('open');
  menu(opening);
  if (opening) one('#nav a').focus({preventScroll:true});
});
document.addEventListener('click', e => { if (!toggle.contains(e.target)) menu(false); });
document.addEventListener('focusin', e => { if (!bar.contains(e.target)) menu(false); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && bar.classList.contains('open')) {
    menu(false);
    toggle.focus();
  }
});

const modes = all('.mode');
const screens = all('.screen');
const zoom = one('#zoom');
function selectMode(current) {
  for (const mode of modes) {
    const active = mode === current;
    mode.classList.toggle('active', active);
    mode.setAttribute('aria-pressed', String(active));
    mode.nextElementSibling.hidden = !active;
  }
  for (const screen of screens) {
    screen.hidden = screen.dataset.screen !== current.dataset.panel;
  }
}
for (const [i,mode] of modes.entries()) {
  mode.addEventListener('click', () => selectMode(mode));
  mode.addEventListener('keydown', e => {
    const move = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1}[e.key];
    if (!move) return;
    e.preventDefault();
    const target = modes[(i + move + modes.length) % modes.length];
    target.focus();
    selectMode(target);
  });
}
selectMode(modes[0]);
one('.modes').classList.add('interactive');
for (const screen of screens) {
  const img = screen.querySelector('img');
  screen.setAttribute('aria-label', 'Увеличить — ' + img.alt);
  screen.addEventListener('click', e => {
    if (!zoom.showModal || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const target = zoom.querySelector('img');
    target.src = img.src;
    target.alt = img.alt;
    zoom.showModal();
    zoom.querySelector('.zoompan').scrollTo(0,0);
  });
}
zoom.addEventListener('click', e => {if (e.target === zoom) zoom.close();});

const copy = one('#copyMail');
const result = one('#copied');
let timer;
copy.hidden = false;
copy.addEventListener('click', async () => {
  clearTimeout(timer);
  const email = one('.address a');
  try {
    await navigator.clipboard.writeText(email.textContent);
    result.textContent = 'Скопировано';
  } catch {
    const range = document.createRange();
    range.selectNodeContents(email);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    result.textContent = 'Скопируй выделенный адрес';
  }
  timer = setTimeout(() => { result.textContent = ''; }, 2500);
});

// GitHub release notes are untrusted text. Render only headings and list items.
function notes(body) {
  if (typeof body !== 'string') return;
  const fragment = document.createDocumentFragment();
  const clean = text => text.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/\*\*|`/g,'').trim();
  let title = '', list, count = 0;
  for (const line of body.split(/\r?\n/)) {
    const heading = /^#{2,3}\s+(.+)/.exec(line.trim());
    if (heading) {
      if (/^(загрузка|установка|install|download)\s*$/i.test(heading[1])) break;
      title = clean(heading[1]);
      list = null;
      continue;
    }
    const match = /^[-*]\s+(.+)/.exec(line.trim());
    if (!match) continue;
    if (!list) {
      const group = document.createElement('div');
      fragment.append(group);
      if (title) {
        const h = document.createElement('h3');
        h.textContent = title;
        group.append(h);
      }
      list = document.createElement('ul');
      group.append(list);
    }
    const li = document.createElement('li');
    li.textContent = clean(match[1]);
    list.append(li);
    if (++count === 18) break;
  }
  if (!count) {
    const link = document.createElement('a');
    link.href = 'https://github.com/Groyz-soft/low-launcher/releases/latest';
    link.textContent = 'Открыть описание выпуска на GitHub ↗';
    fragment.append(link);
  }
  one('#wnBody').replaceChildren(fragment);
}

const repo = 'Groyz-soft/low-launcher';
const fallback = one('#wnVer').textContent;
const key = 'low_release_' + fallback;
function applyRelease(rel) {
  if (!rel || rel.draft || rel.prerelease || !/^v2\.\d+\.\d+$/.test(rel.tag_name)) return false;
  const v = rel.tag_name.slice(1);
  if (v.localeCompare(fallback.slice(1),'en',{numeric:true}) < 0) return false;
  const name = 'LOW-Launcher-' + v + '-x64-setup.exe';
  const url = 'https://github.com/' + repo + '/releases/download/' + rel.tag_name + '/' + name;
  const file = (rel.assets || []).find(a => a.name === name && a.browser_download_url === url);
  if (!file) return false;
  const mb = file.size > 0 ? Math.round(file.size / 1048576) : 0;
  const size = mb ? mb.toLocaleString('ru-RU') + ' МБ' : '';
  const date = new Date(rel.published_at);
  const formatted = Number.isFinite(date.getTime()) ? date.toLocaleDateString('ru-RU') : '';
  all('[data-installer]').forEach(a => { a.href = url; });
  all('[data-version]').forEach(el => { el.textContent = rel.tag_name; });
  one('[data-size]').hidden = !size;
  one('[data-size]').textContent = size;
  one('#dlVersion').textContent = [formatted,'Windows 10/11 x64',size].filter(Boolean).join(' · ');
  notes(rel.body || '');
  return true;
}
async function loadRelease() {
  try {
    const cache = JSON.parse(sessionStorage.getItem(key));
    if (cache && Date.now() - cache.time < 600000 && applyRelease(cache.data)) return;
  } catch {}
  try {
    const response = await fetch('https://api.github.com/repos/' + repo + '/releases/latest', {credentials:'omit'});
    if (!response.ok) return;
    const rel = await response.json();
    if (applyRelease(rel)) {
      const {tag_name,body,published_at,assets} = rel;
      sessionStorage.setItem(key,JSON.stringify({time:Date.now(),data:{tag_name,body,published_at,assets}}));
    }
  } catch {} // Keep the tested installer link in the page for offline/limited clients.
}
loadRelease();
