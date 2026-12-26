import { DEFAULT_SETTINGS, loadSettings, saveSettings, getBest, getHistory, recordRun } from './storage.js';
import { createStats, recordShot, summarize } from './stats.js';
import { playCue } from './audio.js';
import { illustrate } from './art.js';
import { Range } from './range.js';

const $ = selector => document.querySelector(selector);
const modes = document.querySelectorAll('#modes button');
const modeNames = Object.fromEntries(Array.from(modes, button =>
  [button.dataset.mode, button.querySelector('strong').textContent]));
const sizes = { small: '小', medium: '中', large: '大' };
const number = value => value.toLocaleString('zh-CN');
const form = $('#settings form');
const canvas = $('#range');
let mode = 'static';
let settings = { ...DEFAULT_SETTINGS, ...loadSettings() };
let run;
let animation;
let pointer;

function sound(name) {
  if (settings.sound) playCue(name);
}

function showSettings() {
  form.elements.duration.value = settings.duration;
  form.elements.targetSize.value = settings.targetSize;
  form.elements.sound.checked = settings.sound;
  $('#duration b').textContent = settings.duration + ' 秒';
  $('#size b').textContent = sizes[settings.targetSize];
  $('#sound b').textContent = settings.sound ? '开' : '关';
  $('#sound use').setAttribute('href', settings.sound ? '#sound-on' : '#sound-off');
}

function changeSettings() {
  const wasMuted = !settings.sound;
  settings = saveSettings({
    duration: Number(form.elements.duration.value),
    targetSize: form.elements.targetSize.value,
    sound: form.elements.sound.checked,
  });
  showSettings();
  if (wasMuted) sound('count');
}

form.addEventListener('change', changeSettings);
for (const id of ['#open-settings', '#duration', '#size']) {
  $(id).onclick = () => {
    $('#settings').showModal();
    const group = id === '#size' ? 'targetSize' : 'duration';
    form.querySelector(`input[name="${group}"]:checked`).focus();
  };
}
$('#sound').onclick = () => {
  form.elements.sound.checked = !settings.sound;
  changeSettings();
};

$('#open-history').onclick = () => {
  const body = $('#records tbody');
  body.replaceChildren();
  for (const entry of getHistory().slice(0, 10)) {
    if (!entry || typeof entry.mode !== 'string' || !Object.hasOwn(modeNames, entry.mode) ||
        !Number.isFinite(entry.score) || !Number.isFinite(entry.accuracy) ||
        typeof entry.playedAt !== 'string' || !Number.isFinite(Date.parse(entry.playedAt))) continue;
    const date = new Date(entry.playedAt).toLocaleString('zh-CN', {
      month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
    });
    const row = body.insertRow();
    row.dataset.mode = entry.mode;
    for (const value of [modeNames[entry.mode], number(entry.score), entry.accuracy + '%', date]) {
      row.insertCell().textContent = value;
    }
  }
  $('#empty').hidden = body.rows.length > 0;
  $('#records').showModal();
};

for (const button of modes) {
  button.onclick = () => {
    mode = button.dataset.mode;
    for (const item of modes) item.setAttribute('aria-pressed', item === button);
  };
}

function menu() {
  run = null;
  $('#arena').hidden = true;
  $('#menu').hidden = false;
  for (const button of modes) {
    button.querySelector('.best b').textContent = number(getBest(button.dataset.mode));
  }
  showSettings();
  illustrate(modes);
}

function multiplier() {
  return Math.min(3, 1 + Math.floor(run.stats.combo / 5) * .5);
}

function updateStats() {
  $('#score').textContent = number(run.score);
  $('#combo').textContent = run.stats.combo;
  $('#multiplier').textContent = '×' + multiplier();
  $('#accuracy').textContent = summarize(run.stats).accuracy + '%';
}

function updateTime() {
  const remaining = run.duration - Math.max(run.elapsed, 0);
  $('#progress').style.transform = `scaleX(${remaining / run.duration})`;
  const seconds = Math.ceil(remaining / 1000);
  if (seconds === run.lastSecond) return;
  run.lastSecond = seconds;
  const pad = n => String(n).padStart(2, '0');
  $('#time').textContent = pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60);
  $('#time').classList.toggle('urgent', seconds <= 5);
}

function start() {
  $('#menu').hidden = true;
  $('#arena').hidden = false;
  $('#arena').dataset.mode = mode;
  $('#mode-name').textContent = modeNames[mode];
  run = {
    range: new Range(canvas, mode, settings.targetSize),
    stats: createStats(),
    score: 0,
    paused: false,
    elapsed: -3000,
    duration: settings.duration * 1000,
    previous: performance.now(),
  };
  $('#countdown').textContent = '3';
  sound('count');
  updateStats();
  updateTime();
  frame();
}

function finish() {
  cancelAnimationFrame(animation);
  const summary = summarize(run.stats);
  const { isNewBest, best } = recordRun({
    mode, score: run.score, ...summary, playedAt: new Date().toISOString(),
  });
  sound('end');
  $('#result-mode').textContent = modeNames[mode] + ' · ' + settings.duration + ' 秒 · 本局得分';
  $('#final-score').textContent = number(run.score);
  $('#best-result').textContent = isNewBest ? '刷新历史最佳！' : '未刷新纪录 · 历史最佳 ' + number(best);
  $('#hits').textContent = summary.hits + ' / ' + summary.shots;
  $('#final-accuracy').textContent = summary.accuracy + '%';
  $('#reaction').textContent = summary.avgReactionMs + ' ms';
  $('#max-combo').textContent = summary.maxCombo;
  run = null;
  $('#results').showModal();
}

// Frames, clicks and pause requests advance the same clock. Time spent paused
// never enters the countdown, target movement or reaction samples.
function advance() {
  const now = performance.now();
  const before = run.elapsed;
  run.elapsed = Math.min(run.duration, before + now - run.previous);
  run.previous = now;
  updateTime();
  if (run.elapsed >= run.duration) {
    finish();
    return false;
  }
  if (run.elapsed < 0) {
    const count = Math.ceil(-run.elapsed / 1000);
    if (Math.ceil(-before / 1000) !== count) {
      $('#countdown').textContent = count;
      sound('count');
    }
  } else {
    if (before < 0) {
      $('#countdown').textContent = '';
      run.range.spawn(0);
      sound('start');
    }
    run.range.move(run.elapsed - Math.max(before, 0));
  }
  return true;
}

function frame() {
  if (!advance()) return;
  if (devicePixelRatio !== run.range.dpr) run.range.resize();
  run.range.draw(run.elapsed, pointer);
  animation = requestAnimationFrame(frame);
}

function pause() {
  if (!run || run.paused || !advance()) return;
  cancelAnimationFrame(animation);
  run.paused = true;
  $('#paused').showModal();
}

function resume() {
  $('#paused').close();
  run.paused = false;
  run.previous = performance.now();
  frame();
}

function aim(event) {
  const rect = canvas.getBoundingClientRect();
  pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
}
canvas.addEventListener('pointermove', aim);
canvas.addEventListener('pointerenter', aim);
canvas.addEventListener('pointerleave', () => { pointer = null; });
canvas.addEventListener('contextmenu', event => event.preventDefault());
canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !event.isPrimary || !run || run.paused || !advance() || run.elapsed < 0) return;
  aim(event);
  const { range, elapsed, stats } = run;
  const hit = range.contains(pointer.x, pointer.y);
  recordShot(stats, hit, elapsed - range.target.born);
  let points = 0;
  if (hit) {
    points = 100 * multiplier();
    run.score += points;
    range.spawn(elapsed);
  }
  range.effects.push({ ...pointer, born: elapsed, points });
  sound(hit ? 'hit' : 'miss');
  updateStats();
  range.draw(elapsed, pointer);
});

$('#start').onclick = start;
$('#pause').onclick = pause;
$('#resume').onclick = resume;
$('#quit').onclick = () => {
  $('#paused').close();
  menu();
};
$('#again').onclick = () => {
  $('#results').close();
  start();
};
$('#home').onclick = () => {
  $('#results').close();
  menu();
};
$('#results').oncancel = event => {
  event.preventDefault();
  $('#home').click();
};
$('#paused').oncancel = event => {
  event.preventDefault();
  resume();
};
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !run) return;
  event.preventDefault();
  if (event.repeat) return;
  if (run.paused) resume();
  else pause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
window.addEventListener('resize', () => {
  if (!$('#menu').hidden) illustrate(modes);
  if (run) {
    run.range.resize();
    run.range.draw(run.elapsed, pointer);
  }
});

menu();
