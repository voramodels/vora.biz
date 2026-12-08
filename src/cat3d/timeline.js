// The boot (docs/hubcat/VORA-CAT-ARCADE-PLAN.md §5.1), in seconds from its start, and the shorter entrances.
export const BOOT = {
  world: [0, 0.5],        // the arcade fades up: grid, pillars, motes
  pad: [0, 0.4],          // the pad wakes: its rings draw clockwise (ease-out) and the core swells
  cone: [0.3, 0.7],       // a soft cone of light rises from the pad to head height
  print: [0.5, 1.6],      // the cat prints from the base up; ease-out, so the scan is at the ears by 1.3
  ears: 1.3,              // the scan reaches the ear tips: the ears flick
  eyes: 1.65,             // the lids lift over 0.2 s (ease-out), the right eye 40 ms after the left
  eyeOpen: 0.2,
  eyeLag: 0.04,
  coneOut: [1.85, 2.2],   // the cone fades to its rest glow
  mark: 1.85,             // the chest mark lights v, *, r, a, 50 ms apart
  markStagger: 0.05,
  markOn: 0.12,
  life: 2.2,              // life starts
};

export const RETURN_FADE = 0.4;    // a return visit: a fade, with the eyes opening
export const REDUCED_FADE = 0.3;   // reduced motion: a fade, the eyes already open
export const CONE_REST = 0.025;    // the cone's glow at rest: a faint lift off the pad
export const PRINT_TOP = 2.07;     // just above the ear tips
