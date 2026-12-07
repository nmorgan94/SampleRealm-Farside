// The eclipse: the dry signal a dark disc in front, the reverb a corona of light behind it, reaching as far as each
// frequency rings. Lows are at the bottom of the ring and highs at the top
import type { Mesh } from '@samplerealm/modules/editor/ShaderCanvas.tsx';

export const PICTURE_WIDTH = 364;
export const PICTURE_HEIGHT = 460;
export const DISC_CENTRE = { x: PICTURE_WIDTH / 2, y: 226 };
export const DISC_RADIUS = 54;
// Its sides fade into the panels either side over this, as the spectrum's ends do
export const SIDE_FADE = 30;
// How far the sides reach against the top and bottom, from no width to full
export const WIDTH_SPREAD = { narrow: 0.55, wide: 1.9 };

// Each of the wet and dry spectra and the decays, in this many bands from the lows to the highs
export const PICTURE_BANDS = 48;

// One triangle over the canvas, in WebGL 2: its uniform arrays are then read at any index
export const PICTURE_MESH: Mesh = {
  vertex: `#version 300 es
void main() {
  gl_Position = vec4(float((gl_VertexID & 1) * 4 - 1), float((gl_VertexID & 2) * 2 - 1), 0.0, 1.0);
}`,
  vertexCount: 3,
};

export const PICTURE_FRAGMENT = `#version 300 es
precision highp float;
#define TAU 6.2831853
#define PI 3.14159265

// In points, as every length here is, whatever the canvas's resolution
const vec2 SIZE = vec2(${PICTURE_WIDTH}.0, ${PICTURE_HEIGHT}.0);
const vec2 CENTRE = vec2(${DISC_CENTRE.x}.0, ${DISC_CENTRE.y}.0);
const float RADIUS = ${DISC_RADIUS}.0;
const float LAST_BAND = ${PICTURE_BANDS - 1}.0;
// Its sides fade into the panels either side over this, and its top into the header
const float SIDE_FADE = ${SIDE_FADE}.0;
const float TOP_FADE = 24.0;

const vec3 RED = vec3(0.82, 0.06, 0.12);
const vec3 PINK = vec3(1.0, 0.16, 0.34);
const vec3 HOT = vec3(1.0, 0.72, 0.74);
const vec3 PALE = vec3(0.8, 0.77, 0.79);

uniform vec2 resolution;
uniform float time;

// Each band's level, from 0 to 1 up the spectrum's scale
uniform float wet[${PICTURE_BANDS}];
uniform float dry[${PICTURE_BANDS}];
// How far each band's rays reach
uniform float reach[${PICTURE_BANDS}];
// The dry's loudest band
uniform float shine;
// The mix's dry gain
uniform float dryGain;
// How much of the driven signal is harmonics
uniform float harmonics;
// How far the duck and the mix dim the reverb's light
uniform float wetDim;
// The light that comes back as a duck lets go, and where on the rim
uniform float bead;
uniform float beadAngle;
uniform float echoLeft;
uniform float echoRight;
uniform float width;
// The pre-delay's, between the disc and the rays
uniform float gap;
// 0 Classic, 1 Plate, 2 Hall
uniform float reverbType;

out vec4 colour;

bool isPlate() { return reverbType > 0.5 && reverbType < 1.5; }
bool isHall() { return reverbType > 1.5; }

// From 0 to 1, the same for the same point
float hash(vec2 point) {
  point = fract(point * vec2(123.34, 456.21));
  point += dot(point, point + 45.32);
  return fract(point.x * point.y);
}

// From 0 to 1, changing smoothly from each whole point to the next
float noise(vec2 point) {
  vec2 cell = floor(point);
  vec2 within = fract(point);
  within = within * within * (3.0 - 2.0 * within);
  return mix(mix(hash(cell), hash(cell + vec2(1, 0)), within.x), mix(hash(cell + vec2(0, 1)), hash(cell + 1.0), within.x), within.y);
}

// Noise at five sizes, each half the size and the strength of the last
float layeredNoise(vec2 point) {
  float sum = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += amplitude * noise(point);
    point = point * 2.03 + 17.1;
    amplitude *= 0.5;
  }
  return sum;
}

// Light to the screen's colour: the brightest rolled off, then the display's gamma
vec3 tone(vec3 light) { return pow(1.0 - exp(-light * 1.7), vec3(0.4545)); }

// Where a pixel is, round the disc
struct Place {
  // From the picture's top left
  vec2 point;
  vec2 fromCentre;
  float centreDistance;
  // Out from the disc's rim: negative inside it
  float pastRim;
  // Out from where the rays start, beyond the pre-delay's gap: never negative
  float pastGap;
  // Round from the bottom, in radians: negative on the left
  float angle;
  // The same in turns, which the rays' noise is read along: the hall's curve with the distance
  float turn;
  // From 0 at the bottom, the lows, to 1 at the top, the highs
  float upRing;
  // The two bands this angle lies between, and how far from the first to the second
  int band;
  float within;
  // From 0 inside the disc to 1 outside it, across its edge
  float outside;
};

Place placeOf(vec2 fragCoord) {
  Place at;
  at.point = vec2(fragCoord.x, resolution.y - fragCoord.y) / resolution * SIZE;
  at.fromCentre = at.point - CENTRE;
  at.centreDistance = length(at.fromCentre);
  at.pastRim = at.centreDistance - RADIUS;
  at.pastGap = max(0.0, at.centreDistance - RADIUS - gap);
  at.angle = atan(at.fromCentre.x, at.fromCentre.y);
  at.turn = at.angle / TAU;
  if (isHall()) at.turn += at.pastGap * 0.0012 * sign(at.angle);
  at.upRing = abs(at.angle) / PI;
  float bandPlace = clamp(at.upRing, 0.0, 1.0) * LAST_BAND;
  at.band = min(int(bandPlace), ${PICTURE_BANDS - 2});
  at.within = bandPlace - float(at.band);
  at.outside = smoothstep(-0.8, 0.8, at.pastRim);
  return at;
}

// One of the band uniforms, at a place between two bands
#define BETWEEN_BANDS(bands, at) mix(bands[at.band], bands[at.band + 1], at.within)

// How far the rays reach here: as far as this band rings, and further at the sides for the width
float reachAt(Place at) {
  float towardsSide = abs(sin(at.angle));
  float spread = mix(1.0, mix(${WIDTH_SPREAD.narrow}, ${WIDTH_SPREAD.wide}, width), towardsSide * towardsSide);
  // Never nothing, which a full duck would make it: the disc's own pixels would divide 0 by 0
  return max(BETWEEN_BANDS(reach, at) * spread, 0.001);
}

// How much of the rays' light is left this far out. They start softly at the gap's edge
float raysLeftAt(Place at) {
  return exp(-at.pastGap / reachAt(at)) * smoothstep(0.0, 4.0, at.pastGap);
}

vec3 sky(Place at) {
  return vec3(0.0012, 0.0007, 0.0009) + vec3(0.004, 0.0007, 0.0012) * noise(at.point * 0.008);
}

// A few, fainter where the corona is bright
vec3 stars(Place at, float wetLevel) {
  return vec3(0.5, 0.42, 0.45) * step(0.9975, hash(floor(at.point / 2.0))) * 0.07 * (1.0 - wetLevel);
}

// The reverb: rays streaming out as far as each band rings, and a glow close round the disc. The rays' character is the
// reverb type's: Classic's plain, Plate's a fine shimmer, Hall's curving
vec3 corona(Place at, float wetLevel, float raysLeft) {
  // The noise only where it adds light
  if (wetLevel <= 0.0) return vec3(0.0);
  bool plate = isPlate();
  float fineness = plate ? 84.0 : 30.0;
  float streaks = noise(vec2(at.turn * fineness, at.pastGap * (plate ? 0.045 : 0.004) - time * 0.07)) * 0.65
                + noise(vec2(at.turn * fineness * 2.3 + 5.0, at.pastGap * 0.01 + time * 0.04)) * 0.35;
  float rays = 0.2 + 1.7 * pow(streaks, 2.2);
  float glow = exp(-at.pastGap / 7.0) * 0.8 * smoothstep(0.0, 2.0, at.pastGap);
  vec3 tint = mix(RED, mix(RED, PINK, 0.6), at.upRing);
  return tint * wetLevel * (rays * raysLeft * 0.9 + glow);
}

// What the drive adds: fine bright filaments among the highs, as strong as the harmonics it measured
vec3 driveFilaments(Place at, float raysLeft) {
  if (harmonics <= 0.0 || at.upRing <= 0.3) return vec3(0.0);
  float filaments = pow(noise(vec2(at.turn * 190.0, at.pastGap * 0.02 - time * 0.3)), 7.0)
                  + pow(noise(vec2(at.turn * 420.0 + 9.0, at.pastGap * 0.05 + time * 0.2)), 9.0) * 0.6;
  return mix(PINK, HOT, 0.6) * harmonics * filaments * smoothstep(0.3, 0.95, at.upRing) * raysLeft * 4.0;
}

// An echo's streak of light, straight out from its side of the disc
vec3 echoStreak(Place at, float echo) {
  float beyondDisc = max(0.0, abs(at.fromCentre.x) - RADIUS);
  return mix(RED, HOT, 0.35) * exp(-abs(at.fromCentre.y) / (4.0 + beyondDisc * 0.05)) * exp(-beyondDisc / 180.0) * echo * 3.0;
}

// And the rim it lights on that side
vec3 echoRim(Place at, float echo) {
  return HOT * exp(-pow(at.pastRim / 2.5, 2.0)) * echo * 2.0 * smoothstep(0.3, 1.0, abs(at.fromCentre.x) / max(at.centreDistance, 1.0));
}

// The dry signal on the disc's rim: a thin bright line, and each band a flare as tall as the spectrum shows it
vec3 dryRim(Place at, float dryLevel) {
  float flareHeight = 1.5 + 18.0 * dryLevel;
  float flare = 0.0;
  if (dryLevel > 0.0 && at.pastRim > -0.8 && at.pastRim < flareHeight) {
    float fibres = noise(vec2(at.turn * 130.0, at.pastRim * 0.08 - time * 0.2)) * 0.7
                 + noise(vec2(at.turn * 330.0 + 3.0, at.pastRim * 0.2 + time * 0.35)) * 0.3;
    flare = at.outside * smoothstep(flareHeight, 0.0, at.pastRim) * pow(fibres, 6.0) * dryLevel * 3.0;
  }
  float line = exp(-at.pastRim * at.pastRim / 0.45) * (0.12 + 0.4 * dryLevel);
  return PALE * dryGain * (line + flare);
}

// The moon's dark face: faint seas and craters, lit by the dry, its edge lit a little by the corona behind
vec3 moonFace(Place at, float wetLevel) {
  vec2 onDisc = at.fromCentre / RADIUS;
  // As a sphere faces the viewer: 1 at its middle, 0 at its edge
  float facing = sqrt(max(0.0, 1.0 - dot(onDisc, onDisc)));
  // Flattened, so its features crowd towards the edge
  vec2 surface = onDisc / (1.0 + facing * 0.6);

  float craters = 0.0;
  for (int i = 0; i < 8; i++) {
    float seed = float(i);
    vec2 crater = vec2(hash(vec2(seed, 1.0)), hash(vec2(seed, 7.0))) * 1.3 - 0.65;
    // In the crater's own radii
    float fromCrater = length(surface - crater) / (0.05 + 0.11 * hash(vec2(seed, 3.0)));
    // A darker floor and a brighter rim
    craters += smoothstep(1.05, 0.9, fromCrater) * -0.3 + exp(-pow((fromCrater - 1.0) * 6.0, 2.0)) * 0.35;
  }

  float brightness = clamp((layeredNoise(surface * 2.2 + 7.0) - 0.25) * 1.4 + 0.3 + craters, 0.0, 1.0);
  return vec3(0.0019, 0.0015, 0.0017) * brightness * (0.35 + 0.65 * facing) * (0.35 + 1.1 * shine) * dryGain
       + mix(RED, PINK, 0.4) * pow(1.0 - facing, 3.0) * 0.02 * wetLevel * (1.0 - wetDim);
}

// The diamond ring: a bright bead on the rim, its halo, and a streak along the rim either side of it
vec3 diamondRing(Place at) {
  vec2 outwards = vec2(sin(beadAngle), cos(beadAngle));
  vec2 fromBead = at.point - (CENTRE + RADIUS * outwards);
  float beadDistance = length(fromBead);
  float alongRim = dot(fromBead, vec2(cos(beadAngle), -sin(beadAngle)));
  float outFromRim = dot(fromBead, outwards);
  float core = exp(-beadDistance * beadDistance / 2.2) * 2.2;
  float halo = exp(-beadDistance / 8.0) * 0.3;
  float streak = exp(-abs(outFromRim) * 1.1 - abs(alongRim) / 26.0) * 0.3;
  return HOT * bead * (core + (halo + streak) * at.outside);
}

void main() {
  Place at = placeOf(gl_FragCoord.xy);
  float wetLevel = pow(BETWEEN_BANDS(wet, at), 2.2);
  float dryLevel = BETWEEN_BANDS(dry, at);
  float raysLeft = raysLeftAt(at);

  // The reverb's light, which the duck and the mix dim
  vec3 wetLight = corona(at, wetLevel, raysLeft);
  wetLight += driveFilaments(at, raysLeft);
  float echo = at.fromCentre.x < 0.0 ? echoLeft : echoRight;
  if (echo > 0.0) {
    wetLight += echoStreak(at, echo);
    wetLight += echoRim(at, echo);
  }

  // And the light they leave alone
  vec3 light = sky(at);
  light += stars(at, wetLevel);

  // The disc hides what's behind it
  float hidden = smoothstep(RADIUS + 0.7, RADIUS - 0.7, at.centreDistance);
  light = mix(light, vec3(0.0), hidden);
  wetLight *= 1.0 - hidden;

  light += dryRim(at, dryLevel);
  if (at.centreDistance < RADIUS) light += moonFace(at, wetLevel);
  if (bead > 0.0) light += diamondRing(at);

  // The duck and the mix dim the reverb's light on screen, after it's toned: -6 dB looks half as bright
  vec3 undimmed = tone(light);
  vec3 shown = undimmed + (tone(light + wetLight) - undimmed) * (1.0 - wetDim);
  // Half a level of noise, against banding in the faint light
  float dither = (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  float sideFade = clamp(min(at.point.x, SIZE.x - at.point.x) / SIDE_FADE, 0.0, 1.0);
  float topFade = clamp(at.point.y / TOP_FADE, 0.0, 1.0);
  colour = vec4(shown + dither, 1.0) * sideFade * topFade;
}`;
