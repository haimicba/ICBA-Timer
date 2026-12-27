'use strict';

const $ = (id) => document.getElementById(id);
const root = $('timer');
const fields = [$('hours'), $('minutes'), $('seconds')];
const presets = [...document.querySelectorAll('[data-minutes]')];
const TICKS = 60;

const LABELS = {
  idle: ['התחל', 'אפשר ללחוץ על הספרות ולשנות'],
  running: ['השהה', 'הזמן רץ'],
  paused: ['המשך', 'מושהה'],
  done: ['עצור צלצול', 'הזמן נגמר'],
};

let state = 'idle';
let duration = 5 * 60 * 1000; // the time that was set, in ms
let remaining = duration;
let endsAt = 0; // wall-clock end, so throttled background tabs stay accurate
let interval = 0;
let alarm = 0;
let audio = null;

const ticks = Array.from({ length: TICKS }, (_, i) => {
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  line.setAttribute('y1', -95);
  line.setAttribute('y2', i % 5 ? -88 : -83);
  line.setAttribute('transform', `rotate(${i * 6})`);
  $('ticks').append(line);
  return line;
});

const parts = (ms) => {
  const total = Math.ceil(ms / 1000);
  return [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60]
    .map((n) => String(n).padStart(2, '0'));
};

function renderTime() {
  const values = parts(remaining);
  fields.forEach((field, i) => { field.value = values[i]; });
  renderDial();
  document.title = state === 'idle' ? 'טיימר'
    : state === 'done' ? 'הזמן נגמר!'
    : `${values.join(':')} – טיימר`;
}

function renderDial() {
  const lit = state === 'done' ? TICKS : duration ? Math.ceil((remaining / duration) * TICKS) : 0;
  ticks.forEach((tick, i) => tick.classList.toggle('on', i < lit));
}

function setState(next) {
  state = next;
  root.dataset.state = next;
  [$('toggle').textContent, $('status').textContent] = LABELS[next];
  $('toggle').disabled = next === 'idle' && duration === 0;
  fields.forEach((field) => { field.readOnly = next !== 'idle'; });
  presets.forEach((button) => { button.disabled = next === 'running' || next === 'paused'; });
  renderTime();
}

function setDuration(ms) {
  duration = remaining = ms;
}

function readFields() {
  const [h, m, s] = fields.map((field) => Number(field.value) || 0);
  return (h * 3600 + Math.min(m, 59) * 60 + Math.min(s, 59)) * 1000;
}

function start() {
  if (state === 'idle') setDuration(readFields());
  if (!remaining) return setState('idle');
  // Browsers only allow sound that was unlocked by a user gesture.
  audio ??= new AudioContext();
  audio.resume();
  endsAt = Date.now() + remaining;
  interval = setInterval(tick, 200);
  setState('running');
}

function tick() {
  remaining = Math.max(0, endsAt - Date.now());
  if (remaining) return renderTime();
  clearInterval(interval);
  setState('done');
  beep();
  alarm = setInterval(beep, 1500);
}

function pause() {
  tick();
  if (state !== 'running') return; // it ran out at this very moment
  clearInterval(interval);
  setState('paused');
}

function reset() {
  clearInterval(interval);
  clearInterval(alarm);
  remaining = duration;
  setState('idle');
}

function beep() {
  [0, 0.2, 0.4].forEach((delay) => {
    const at = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.25, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.15);
    osc.connect(gain).connect(audio.destination);
    osc.start(at);
    osc.stop(at + 0.15);
  });
}

function toggle() {
  ({ idle: start, running: pause, paused: start, done: reset })[state]();
}

$('toggle').addEventListener('click', toggle);
$('reset').addEventListener('click', reset);

presets.forEach((button) => button.addEventListener('click', () => {
  clearInterval(alarm);
  setDuration(button.dataset.minutes * 60 * 1000);
  setState('idle');
}));

fields.forEach((field) => {
  field.addEventListener('focus', () => { if (state === 'idle') field.select(); });
  field.addEventListener('input', () => {
    field.value = field.value.replace(/\D/g, '');
    setDuration(readFields());
    $('toggle').disabled = duration === 0;
    renderDial();
  });
  field.addEventListener('blur', () => { if (state === 'idle') renderTime(); });
  field.addEventListener('keydown', (event) => { if (event.key === 'Enter') toggle(); });
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') reset();
  // On a focused button, Space already clicks that button.
  if (event.code === 'Space' && !event.target.closest('button')) {
    event.preventDefault();
    if (!event.repeat) toggle();
  }
});

setState('idle');
