// Kitchen timers started from durations in recipe steps (see linkTimers in lib/recipe.ts).
// Timers live in a tray that's kept across page navigations (transition:persist), and count
// from an end time rather than ticks, so they stay accurate if the phone throttles the page.

const timers = []; // { id, label, seconds, end, done, alerts }
let tick = null;
let audio = null;
let bound = false;

function formatRemaining(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

function formatLength(seconds) {
  if (seconds < 60) return `${seconds} sec`;
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h ? (m ? `${h} hr ${m} min` : `${h} hr`) : `${m} min`;
}

// Phones only allow sound after a tap, so the audio context is created when a timer is started
function unlockAudio() {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
  } catch (e) {}
}

function beep() {
  if (audio) {
    for (let i = 0; i < 3; i++) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      const start = audio.currentTime + i * 0.35;
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.3, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
      osc.connect(gain).connect(audio.destination);
      osc.start(start);
      osc.stop(start + 0.25);
    }
  }
  navigator.vibrate?.([300, 150, 300, 150, 300]);
}

function render() {
  const tray = document.getElementById("timer-tray");
  if (!tray) return;
  const now = Date.now();
  tray.innerHTML = timers
    .map((t) => {
      const doneClasses = "border-primary bg-primary text-white";
      const runningClasses = "border-border bg-surface dark:border-border-dark dark:bg-surface-dark";
      return `
        <div class="flex items-center gap-3 border px-3 py-2 shadow-lg ${t.done ? doneClasses : runningClasses}">
          <div class="min-w-0">
            <div class="text-xs ${t.done ? "" : "text-gray-500 dark:text-gray-400"}">${t.label} · ${formatLength(t.seconds)}</div>
            <div class="font-semibold tabular-nums ${t.done ? "" : "text-primary"}">${t.done ? "Done!" : formatRemaining(t.end - now)}</div>
          </div>
          <button type="button" data-timer-dismiss="${t.id}" class="ml-auto p-1 ${t.done ? "hover:bg-white/20" : "hover:bg-gray-100 dark:hover:bg-gray-800"}" aria-label="${t.done ? "Dismiss" : "Cancel"} timer">
            <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>`;
    })
    .join("");
}

function update() {
  const now = Date.now();
  for (const t of timers) {
    // Beep when it finishes, then every 10 seconds (up to 6 times) until dismissed
    const due = t.done ? now >= t.end + t.alerts * 10000 : now >= t.end;
    if (due && t.alerts < 6) {
      t.done = true;
      t.alerts++;
      beep();
    }
  }
  render();
  if (!timers.length) {
    clearInterval(tick);
    tick = null;
  }
}

function start(seconds, label) {
  unlockAudio();
  timers.push({ id: String(Date.now() + Math.random()), label, seconds, end: Date.now() + seconds * 1000, done: false, alerts: 0 });
  tick ??= setInterval(update, 1000);
  render();
}

export function initTimers() {
  render();
  if (bound) return;
  bound = true;

  document.addEventListener("click", (e) => {
    const button = e.target.closest(".step-timer");
    if (button) {
      start(Number(button.dataset.seconds), button.dataset.label || "Timer");
      return;
    }
    const dismiss = e.target.closest("[data-timer-dismiss]");
    if (dismiss) {
      const i = timers.findIndex((t) => t.id === dismiss.dataset.timerDismiss);
      if (i !== -1) timers.splice(i, 1);
      update();
    }
  });
}
