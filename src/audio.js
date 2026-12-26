let context;

// Each cue is a short pitch sweep with a soft attack and exponential release.
const cues = {
  count: [510, 400, .09],
  start: [550, 1150, .21],
  hit: [1050, 1650, .085],
  miss: [170, 53, .14],
  end: [720, 260, .5],
};

export function playCue(name) {
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') context.resume().catch(() => {});
    const [from, to, duration] = cues[name];
    const now = context.currentTime;
    const tone = context.createOscillator();
    tone.type = name === 'miss' ? 'triangle' : 'sine';
    tone.frequency.setValueAtTime(from, now);
    tone.frequency.exponentialRampToValueAtTime(to, now + duration);
    const volume = context.createGain();
    volume.gain.setValueAtTime(0, now);
    volume.gain.linearRampToValueAtTime(.14, now + .006);
    volume.gain.exponentialRampToValueAtTime(.0001, now + duration);
    tone.connect(volume).connect(context.destination);
    tone.start(now);
    tone.stop(now + duration);
  } catch {
    // Audio may be disabled by the browser. Keep the run playable.
  }
}