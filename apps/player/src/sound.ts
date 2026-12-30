// A short chime for each sale. Made by the code, so it needs no file and no licence.
// The sound library arrives with B2-2.
const NOTES = [659.25, 830.61, 987.77]; // E5, G#5, B5
const BIG_NOTES = [...NOTES, 1318.51, 1661.22]; // Then E6, G#6: several sales together.
const context = new AudioContext();

export function playChime(big = false) {
  if (context.state !== "running") {
    // A web browser stays silent until someone clicks the page. The Google TV app does not.
    void context.resume();
    return;
  }
  (big ? BIG_NOTES : NOTES).forEach((frequency, i) => {
    const start = context.currentTime + i * 0.12;
    const note = new OscillatorNode(context, { type: "triangle", frequency });
    const volume = new GainNode(context, { gain: 0 });
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(0.25, start + 0.01);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 1.2);
    note.connect(volume).connect(context.destination);
    note.start(start);
    note.stop(start + 1.2);
  });
}
