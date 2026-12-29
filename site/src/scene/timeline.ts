// Times are seconds. Both ends of the film have the same camera and posture.
export const duration = 28;
export const chapters = [
  {
    start: 0,
    name: "The colony",
    caption: "Across the whole sample, longer bills tend to be shallower.",
    still: "/film/all-birds.webp",
    portrait: "/film/all-birds-portrait.webp",
    alt: "At dawn an Adélie, a Chinstrap and a Gentoo stand among the measured colony. Each bird stands at its own bill measurements.",
  },
  {
    start: 3.8,
    name: "Above the ice",
    caption: "Each bird has a place.",
    still: "/film/side-view.webp",
    portrait: "/film/side-view-portrait.webp",
    alt: "The camera climbs and turns. Bill length runs across the ice. Bill depth runs into the distance.",
  },
  {
    start: 8.8,
    name: "One falling path",
    caption: "Together, the path falls.",
    still: "/film/pooled-fit.webp",
    portrait: "/film/pooled-fit-portrait.webp",
    alt: "From above, a single track crosses the whole colony. From left to right it falls towards shallower bills.",
  },
  {
    start: 12.1,
    name: "Three rising paths",
    caption: "Within each species, it rises.",
    still: "/film/species-fits.webp",
    portrait: "/film/species-fits-portrait.webp",
    alt: "The same birds walk into three groups. The track opens into three pieces, and each turns uphill. Colour and the marks in the snow distinguish the species.",
  },
  {
    start: 22,
    name: "The same birds",
    caption: "The trend reverses within each species.",
    still: "/film/return.webp",
    portrait: "/film/return-portrait.webp",
    alt: "The groups return to their measured places. The camera comes back down among the birds.",
  },
] as const;
export const mix = (a: number, b: number, f: number) => a + (b - a) * f;
export function ease(a: number, b: number, t: number) {
  const f = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return f * f * (3 - 2 * f);
}
export function frameAt(seconds: number) {
  const t = Math.max(
    0,
    Math.min(duration, Number.isFinite(seconds) ? seconds : 0),
  );
  const chapter = chapters.reduce((n, c, i) => (t >= c.start ? i : n), 0);
  const rise = ease(3.8, 8.8, t) * (1 - ease(24, 27.8, t));
  const split = ease(12.1, 16.8, t) * (1 - ease(22, 24, t));
  const walking = 4 * split * (1 - split);
  const breath = Math.sin((t * Math.PI * 2) / duration);
  return {
    t,
    chapter,
    rise,
    split,
    walking,
    breath,
    caption: chapters[chapter].caption,
  };
}
const wide = {
  eye: [3.7268, -10.4537],
  yaw: 3.3176,
  lens: 0.3881,
  horizon: 0.53,
  ids: [258, 130, 217],
};
const tall = {
  eye: [3.7062, -15.6535],
  yaw: 3.198,
  lens: 0.355,
  horizon: 0.52,
  ids: [158, 258, 130],
};
export const shotAt = (aspect: number) => (aspect < 0.84 ? tall : wide);
export function cameraAt(frame: ReturnType<typeof frameAt>, aspect: number) {
  const shot = shotAt(aspect),
    portrait = shot === tall,
    r = frame.rise;
  const lens = shot.lens * Math.max(1, (portrait ? 0.462 : 1.6) / aspect);
  const targetX = shot.eye[0] + Math.sin(shot.yaw) * 9;
  const targetZ = shot.eye[1] - Math.cos(shot.yaw) * 9;
  const spanX = portrait ? mix(65, 39, frame.split) : mix(68, 88, frame.split);
  const spanZ = portrait ? mix(76, 112, frame.split) : mix(78, 54, frame.split);
  const distance = Math.max(spanX / aspect, spanZ) / (2 * lens);
  const yaw = mix(shot.yaw, 2 * Math.PI, ease(0.05, 0.94, r));
  const pitch = ease(0, 1, r) * Math.PI * 0.499;
  const radius = mix(9, distance, r),
    horizontal = radius * Math.cos(pitch);
  const x = mix(targetX, mix(5, 2, frame.split), r),
    z = mix(targetZ, -2, r);
  const y = mix(1, 0, r);
  return {
    eye: [
      x - horizontal * Math.sin(yaw),
      y + radius * Math.sin(pitch),
      z + horizontal * Math.cos(yaw),
    ],
    target: [x, y, z],
    lens,
    pitch,
    horizon: mix(shot.horizon, portrait ? 0.535 : 0.555, r),
    yaw,
  };
}
