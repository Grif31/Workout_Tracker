import * as THREE from 'three';

/**
 * The faces' surface: a hammered grain in the metal and the wear a badge
 * carries (smudges, fine scratches), so it reads as a struck object rather
 * than a printed one. Worked out in the shader as each pixel is drawn: no
 * texture to build first, and nothing repeats across the face. Each badge
 * turns and shifts the pattern its own way.
 */

// Tuning
// Hammer marks across the face, as on a struck medal
const GRAIN_CELLS = 64;
// How deep the grain reads, on the metal and (much less) on the enamel
const GRAIN_BUMP = 1.4;
const ENAMEL_GRAIN = 0.12;
// How much the grain, smudges and scratches roughen the metal's shine
const GRAIN_ROUGH = 0.18;
// Smudges kept faint: stronger, they read as dirt on the light metals
const SMUDGE_ROUGH = 0.1;
// Where the smudge noise starts and is full. Faded in over a wide band: a
// sharp edge between smudged and polished drew a thin bright line wherever it
// crossed a reflected light, long wavy streaks across the face
const SMUDGE_FROM = 0.35;
const SMUDGE_TO = 0.95;
const SCRATCH_ROUGH = 0.5;
// Scratches: one may start in each of SCRATCH_CELLS squared cells across the
// face, this often, this wide (in cells: about 0.15 badge units)
const SCRATCH_CELLS = 6;
const SCRATCH_CHANCE = 0.6;
const SCRATCH_WIDTH = 0.011;

const f = (n: number) => n.toFixed(4);

/** Where a badge's pattern sits: its own shift and turn, the same every time */
export function wearPlacement(seed: string): [number, number, number] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const next = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  return [next() * 97, next() * 97, next() * Math.PI * 2];
}

const PARS = `
uniform vec3 wearPlace;
uniform float faceMetal;
uniform float grainAmount;
float sHash( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.x + p3.y ) * p3.z );
}
vec2 sHash2( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.xx + p3.yz ) * p3.zy );
}
float sNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 t = fract( p );
  vec2 u = t * t * ( 3.0 - 2.0 * t );
  return mix( mix( sHash( i ), sHash( i + vec2( 1.0, 0.0 ) ), u.x ),
              mix( sHash( i + vec2( 0.0, 1.0 ) ), sHash( i + vec2( 1.0, 1.0 ) ), u.x ), u.y );
}
// Hammered: shallow dimples, ridged where they meet, a finer pebbling over them
float sGrain( vec2 p ) {
  vec2 i = floor( p );
  vec2 t = fract( p );
  float d = 8.0;
  for ( int y = -1; y <= 1; y++ ) {
    for ( int x = -1; x <= 1; x++ ) {
      vec2 o = vec2( float( x ), float( y ) );
      vec2 r = o + sHash2( i + o ) - t;
      d = min( d, dot( r, r ) );
    }
  }
  float dimple = min( 1.0, sqrt( d ) );
  return 0.62 * dimple * dimple + 0.25 * sNoise( p * 3.0 ) + 0.13 * sNoise( p * 6.0 );
}
// Fine scratches, most running roughly one way, as from wiping or a pocket
float sScratches( vec2 p, float aa ) {
  vec2 i = floor( p );
  float s = 0.0;
  for ( int y = -1; y <= 1; y++ ) {
    for ( int x = -1; x <= 1; x++ ) {
      vec2 c = i + vec2( float( x ), float( y ) );
      if ( sHash( c + 17.0 ) < ${f(SCRATCH_CHANCE)} ) {
        float a = ( sHash( c + 5.3 ) < 0.7 ? 0.5 : sHash( c + 9.1 ) * 3.1416 ) + ( sHash( c + 2.2 ) - 0.5 ) * 0.5;
        vec2 dir = vec2( cos( a ), sin( a ) );
        float halfLen = 0.15 + sHash( c + 7.7 ) * 0.85;
        vec2 d = p - ( c + sHash2( c + 3.1 ) );
        float along = clamp( dot( d, dir ), -halfLen, halfLen );
        float dist = length( d - dir * along );
        float fade = sin( 3.1416 * ( along + halfLen ) / ( 2.0 * halfLen ) );
        float strength = 0.35 + 0.65 * sHash( c + 11.3 );
        s = max( s, strength * fade * ( 1.0 - smoothstep( ${f(SCRATCH_WIDTH)}, ${f(SCRATCH_WIDTH)} + aa, dist ) ) );
      }
    }
  }
  return s;
}
vec3 sPerturb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDir ) {
  vec3 vSigmaX = normalize( dFdx( surf_pos ) );
  vec3 vSigmaY = normalize( dFdy( surf_pos ) );
  vec3 R1 = cross( vSigmaY, surf_norm );
  vec3 R2 = cross( surf_norm, vSigmaX );
  float fDet = dot( vSigmaX, R1 ) * faceDir;
  vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
  return normalize( abs( fDet ) * surf_norm - vGrad );
}
`;

const SURFACE = `
{
  // 1 on the metal, 0 on the enamel: the relief map's metalness, unscaled
  float metalMask = clamp( metalnessFactor / faceMetal, 0.0, 1.0 );
  float c = cos( wearPlace.z );
  float s = sin( wearPlace.z );
  vec2 sUv = mat2( c, -s, s, c ) * ( vMapUv - 0.5 ) + wearPlace.xy;
  vec2 gp = sUv * ${f(GRAIN_CELLS)};
  float h = sGrain( gp );
  float amount = ${f(GRAIN_BUMP)} * grainAmount * mix( ${f(ENAMEL_GRAIN)}, 1.0, metalMask );
  vec2 dH = amount * vec2( sGrain( gp + dFdx( gp ) ) - h, sGrain( gp + dFdy( gp ) ) - h );
  normal = sPerturb( - vViewPosition, normal, dH, faceDirection );
  vec2 sp = sUv * ${f(SCRATCH_CELLS)};
  float scratch = sScratches( sp, length( fwidth( sp ) ) );
  float n = 0.7 * sNoise( sUv * 5.0 ) + 0.3 * sNoise( sUv * 11.0 );
  float smudge = smoothstep( ${f(SMUDGE_FROM)}, ${f(SMUDGE_TO)}, n );
  float grainRough = sNoise( gp * 0.5 ) - 0.5;
  roughnessFactor = clamp( roughnessFactor
    + metalMask * ( grainRough * ${f(GRAIN_ROUGH)} + scratch * ${f(SCRATCH_ROUGH)} )
    + smudge * ${f(SMUDGE_ROUGH)}, 0.04, 1.0 );
}
`;

/**
 * Give a face material the grain and wear. `faceMetal` is the material's
 * metalness (the relief map's blue scales it), `seed` places the pattern,
 * `grain` scales how deep the hammering reads (1 full).
 */
export function addSurface(material: THREE.MeshStandardMaterial, faceMetal: number, seed: string, grain = 1): void {
  const place = new THREE.Vector3(...wearPlacement(seed));
  material.onBeforeCompile = shader => {
    shader.uniforms.wearPlace = { value: place };
    shader.uniforms.faceMetal = { value: faceMetal };
    shader.uniforms.grainAmount = { value: grain };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${SURFACE}`);
  };
  // Every face shares one program: the per-badge values are uniforms
  material.customProgramCacheKey = () => 'badge-surface';
}
