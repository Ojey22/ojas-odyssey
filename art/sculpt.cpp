// sculpt.cpp: a small SDF ray-marcher that renders the site's original 3D artwork
// (marble colossus, bronze helmet, columns, laurel, amphora, temple, trireme...).
// Build:  g++ -O3 -march=native -ffast-math -pthread sculpt.cpp -o sculpt
// Run:    ./sculpt <scene> <width> <height> <samples> <out.rgba> [texture.rgb size]
// Output: raw 8-bit RGBA (straight alpha). art/paint.py turns these into WebP files.
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <functional>
#include <string>
#include <thread>
#include <vector>
using std::max;
using std::min;

struct V { float x, y, z; };
static inline V v(float x, float y, float z) { return {x, y, z}; }
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline float len(V a) { return std::sqrt(dot(a, a)); }
static inline V norm(V a) { float l = len(a); return l > 1e-9f ? a * (1.f / l) : v(0, 1, 0); }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float sq(float x) { return x * x; }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline V mixv(V a, V b, float t) { return a + (b - a) * t; }
static inline float smooth(float a, float b, float x) { float t = clampf((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

// ---------- noise ----------
static inline float hash(int x, int y, int z) {
  unsigned h = (unsigned)x * 374761393u + (unsigned)y * 668265263u + (unsigned)z * 2147483647u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return (float)((h ^ (h >> 16)) & 0xffffff) / 16777215.f;
}
static float noise(V p) {
  int ix = (int)std::floor(p.x), iy = (int)std::floor(p.y), iz = (int)std::floor(p.z);
  float fx = p.x - ix, fy = p.y - iy, fz = p.z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  float a = mixf(hash(ix, iy, iz), hash(ix + 1, iy, iz), fx), b = mixf(hash(ix, iy + 1, iz), hash(ix + 1, iy + 1, iz), fx);
  float c = mixf(hash(ix, iy, iz + 1), hash(ix + 1, iy, iz + 1), fx), d = mixf(hash(ix, iy + 1, iz + 1), hash(ix + 1, iy + 1, iz + 1), fx);
  return mixf(mixf(a, b, fy), mixf(c, d, fy), fz);
}
static float fbm(V p, int oct = 4) {
  float s = 0, a = 0.5f;
  for (int i = 0; i < oct; i++) { s += a * noise(p); p = p * 2.03f + v(1.7f, 9.2f, 3.1f); a *= 0.5f; }
  return s;
}

// ---------- primitives ----------
static inline float sdSphere(V p, V c, float r) { return len(p - c) - r; }
static inline float sdEllipsoid(V p, V c, V r) {
  V q = p - c;
  float k0 = len(v(q.x / r.x, q.y / r.y, q.z / r.z));
  float k1 = len(v(q.x / (r.x * r.x), q.y / (r.y * r.y), q.z / (r.z * r.z)));
  return k1 > 1e-9f ? k0 * (k0 - 1.f) / k1 : -min(r.x, min(r.y, r.z));
}
static inline float sdCone(V p, V a, V b, float ra, float rb) {  // tapered capsule
  V ab = b - a, ap = p - a;
  float t = clampf(dot(ap, ab) / dot(ab, ab), 0, 1);
  return len(ap - ab * t) - mixf(ra, rb, t);
}
static inline float sdBox(V p, V c, V half, float r) {
  V q = p - c;
  V d = v(std::fabs(q.x) - half.x + r, std::fabs(q.y) - half.y + r, std::fabs(q.z) - half.z + r);
  return len(v(max(d.x, 0.f), max(d.y, 0.f), max(d.z, 0.f))) + min(max(d.x, max(d.y, d.z)), 0.f) - r;
}
static inline float smin(float a, float b, float k) { float h = clampf(0.5f + 0.5f * (b - a) / k, 0, 1); return mixf(b, a, h) - k * h * (1 - h); }
static inline float smax(float a, float b, float k) { return -smin(-a, -b, k); }
static float chain(V p, const std::vector<V>& pts, float r0, float r1) {
  float d = 1e9f; int n = (int)pts.size() - 1;
  for (int i = 0; i < n; i++) d = min(d, sdCone(p, pts[i], pts[i + 1], mixf(r0, r1, (float)i / n), mixf(r0, r1, (float)(i + 1) / n)));
  return d;
}
static std::vector<V> bezier(V a, V b, V c, V d, int n) {
  std::vector<V> o;
  for (int i = 0; i <= n; i++) { float t = (float)i / n, u = 1 - t; o.push_back(a * (u * u * u) + b * (3 * u * u * t) + c * (3 * u * t * t) + d * (t * t * t)); }
  return o;
}

enum Mat { MARBLE = 1, GOLD, BRONZE, HAIR_RED, CLAY, GLAZE, STONE, ROCK, LEAF, WOOD, SAIL, VERMIL, APPLE, IVORY };
struct H { float d; int m; };
static inline H uni(H a, H b) { return a.d < b.d ? a : b; }

// =====================================================================
// 1. Marble colossus (bearded head, kintsugi seam, broken crown)
// =====================================================================
struct Curl { V c, n, t, b; float r, spin; };
static std::vector<Curl> curls;
static const int GN = 40;
static const V G0 = v(-1.15f, -1.45f, -1.15f), G1 = v(1.15f, 1.35f, 1.25f);
static std::vector<int> grid[GN * GN * GN];

static void addCurl(V c, V n, float r, float spin) {
  Curl k; k.c = c; k.n = norm(n); k.r = r; k.spin = spin;
  V up = std::fabs(k.n.y) < 0.9f ? v(0, 1, 0) : v(1, 0, 0);
  k.t = norm(cross(up, k.n)); k.b = cross(k.n, k.t);
  curls.push_back(k);
}
static void ringPoints(V c, V r, int n, std::function<void(V, V, int)> fn) {
  for (int i = 0; i < n; i++) {
    float y = 1 - 2 * (i + 0.5f) / n, rad = std::sqrt(1 - y * y), th = i * 2.399963f;
    V u = v(rad * std::cos(th), y, rad * std::sin(th));
    fn(c + u * r, norm(v(u.x / r.x, u.y / r.y, u.z / r.z)), i);
  }
}
static void buildCurls() {
  // hair: over the cranium, leaving the face open
  ringPoints(v(0, 0.34f, -0.08f), v(0.70f, 0.80f, 0.82f), 330, [](V p, V n, int i) {
    bool face = p.z > 0.28f && p.y < 0.62f - 0.22f * std::fabs(p.x);
    if (face || p.y < -0.38f) return;
    addCurl(p, n, 0.098f + 0.03f * hash(i, 3, 1), hash(i, 7, 2) < 0.5f ? -1.f : 1.f);
  });
  // beard: chin and jaw
  ringPoints(v(0, -0.66f, 0.27f), v(0.49f, 0.50f, 0.43f), 190, [](V p, V n, int i) {
    if (p.z < 0.2f || p.y > -0.50f + 0.62f * smooth(0.16f, 0.46f, std::fabs(p.x))) return;
    addCurl(p, n, 0.082f + 0.028f * hash(i, 11, 5), p.x < 0 ? -1.f : 1.f);
  });
  for (int s = -1; s <= 1; s += 2)
    for (int i = 0; i < 6; i++)
      addCurl(v(s * (0.53f - 0.025f * i), -0.08f - 0.11f * i, 0.28f + 0.045f * i), v((float)s, -0.1f, 0.7f), 0.088f, (float)s);
  V cell = v((G1.x - G0.x) / GN, (G1.y - G0.y) / GN, (G1.z - G0.z) / GN);
  float reach = len(cell) * 0.5f + 0.12f;
  for (int z = 0; z < GN; z++) for (int y = 0; y < GN; y++) for (int x = 0; x < GN; x++) {
    V m = G0 + v((x + 0.5f) * cell.x, (y + 0.5f) * cell.y, (z + 0.5f) * cell.z);
    for (int i = 0; i < (int)curls.size(); i++)
      if (len(m - curls[i].c) < curls[i].r + reach) grid[x + GN * (y + GN * z)].push_back(i);
  }
}
static float curlField(V p) {
  if (p.x <= G0.x || p.y <= G0.y || p.z <= G0.z || p.x >= G1.x || p.y >= G1.y || p.z >= G1.z) return 0.3f;
  int x = (int)((p.x - G0.x) / (G1.x - G0.x) * GN), y = (int)((p.y - G0.y) / (G1.y - G0.y) * GN), z = (int)((p.z - G0.z) / (G1.z - G0.z) * GN);
  float d = 0.1f;
  for (int i : grid[x + GN * (y + GN * z)]) {
    const Curl& k = curls[i];
    V q = p - k.c;
    float u = dot(q, k.t), w = dot(q, k.b), h = dot(q, k.n);
    float base = len(v(u, w, h * 1.45f)) - k.r;
    if (base < 0.05f) {  // carve the spiral lock
      float rr = std::sqrt(u * u + w * w), a = std::atan2(w, u);
      base += 0.014f * std::sin(a * k.spin + rr * 105.f) * smooth(0.008f, 0.03f, rr);
    }
    d = smin(d, base, 0.022f);
  }
  return d;
}

static float seamDist(V p) {  // the gold kintsugi seam
  V n = norm(v(0.82f, 0.46f, -0.1f));
  return std::fabs(dot(p, n) - 0.22f + 0.17f * (fbm(p * 3.1f, 4) - 0.5f));
}

static H mapHead(V p) {
  float ax = std::fabs(p.x);
  V m = v(ax, p.y, p.z);  // mirrored coordinates
  float d = sdEllipsoid(p, v(0, 0.32f, -0.08f), v(0.67f, 0.77f, 0.79f));
  d = smin(d, sdEllipsoid(p, v(0, -0.06f, 0.22f), v(0.54f, 0.72f, 0.55f)), 0.16f);
  d = smin(d, sdEllipsoid(p, v(0, 0.42f, 0.38f), v(0.52f, 0.34f, 0.38f)), 0.12f);
  d = smin(d, sdEllipsoid(m, v(0.31f, -0.10f, 0.50f), v(0.20f, 0.17f, 0.19f)), 0.12f);
  d = smax(d, -sdEllipsoid(m, v(0.258f, 0.080f, 0.84f), v(0.205f, 0.140f, 0.19f)), 0.13f);
  d = smin(d, sdSphere(m, v(0.248f, 0.072f, 0.612f), 0.134f), 0.02f);
  d = smin(d, chain(m, {v(0.105f, 0.068f, 0.705f), v(0.17f, 0.128f, 0.74f), v(0.29f, 0.136f, 0.738f), v(0.405f, 0.07f, 0.65f)}, 0.027f, 0.022f), 0.028f);
  d = smin(d, chain(m, {v(0.105f, 0.062f, 0.705f), v(0.19f, 0.018f, 0.728f), v(0.30f, 0.016f, 0.718f), v(0.405f, 0.07f, 0.65f)}, 0.019f, 0.016f), 0.028f);
  d = smax(d, -sdSphere(m, v(0.252f, 0.068f, 0.745f), 0.022f), 0.01f);  // drilled iris
  d = smin(d, chain(m, {v(0.045f, 0.215f, 0.775f), v(0.19f, 0.262f, 0.785f), v(0.35f, 0.238f, 0.715f), v(0.47f, 0.135f, 0.56f)}, 0.048f, 0.038f), 0.12f);
  d = smin(d, sdCone(p, v(0, 0.25f, 0.725f), v(0, -0.19f, 0.915f), 0.062f, 0.070f), 0.065f);
  d = smin(d, sdSphere(m, v(0.083f, -0.215f, 0.815f), 0.055f), 0.045f);
  d = smax(d, -sdEllipsoid(m, v(0.048f, -0.272f, 0.865f), v(0.030f, 0.018f, 0.034f)), 0.012f);
  d = smin(d, chain(m, {v(0, -0.402f, 0.778f), v(0.065f, -0.392f, 0.772f), v(0.168f, -0.437f, 0.695f)}, 0.030f, 0.018f), 0.03f);
  d = smin(d, chain(m, {v(0, -0.492f, 0.762f), v(0.07f, -0.490f, 0.748f), v(0.135f, -0.460f, 0.695f)}, 0.046f, 0.022f), 0.028f);
  // neck and draped shoulders
  d = smin(d, sdCone(p, v(0, -0.42f, -0.10f), v(0, -1.42f, -0.16f), 0.40f, 0.48f), 0.14f);
  float sh = sdEllipsoid(p, v(0, -1.82f, -0.20f), v(1.28f, 0.60f, 0.62f));
  if (sh < 0.2f) {
    float fold = std::sin(p.x * 13.f + p.y * 10.f + 3.f * fbm(p * 2.f, 3)) + 0.5f * std::sin(p.x * 23.f - p.y * 8.f);
    sh += 0.024f * fold * smooth(-1.25f, -1.65f, p.y);
  }
  d = smin(d, sh * 0.9f, 0.22f);
  {  // himation: a folded mantle thrown over the left shoulder
    float band = sdEllipsoid(p, v(0.50f, -1.68f, -0.08f), v(0.92f, 0.66f, 0.74f));
    if (band < 0.25f) {
      float u = p.x * 0.80f + (p.y + 1.7f) * 0.62f;
      float fold = std::sin(u * 21.f + 2.6f * fbm(p * 1.8f, 3));
      band += 0.045f * fold + 0.012f * std::sin(u * 53.f);
      band = max(band, -(p.x * 0.66f - (p.y + 1.55f) * 0.75f + 0.14f));
      d = smin(d, band * 0.72f, 0.02f);
    } else d = min(d, band);
  }
  // moustache
  std::vector<V> mo = bezier(v(0.025f, -0.345f, 0.835f), v(0.20f, -0.33f, 0.84f), v(0.27f, -0.50f, 0.72f), v(0.34f, -0.76f, 0.62f), 8);
  float ms = chain(m, mo, 0.064f, 0.024f);
  if (ms < 0.06f) ms += 0.007f * std::sin((ax * 1.3f + p.y) * 95.f);
  d = smin(d, ms, 0.018f);
  // beard mass + curls
  d = smin(d, sdEllipsoid(p, v(0, -0.78f, 0.28f), v(0.38f, 0.36f, 0.34f)), 0.05f);
  d = smin(d, curlField(p), 0.02f);

  H h = {d, MARBLE};
  // fillet (diadem)
  {
    V q = p - v(0, 0.50f, -0.07f);
    float ct = std::cos(-0.17f), st = std::sin(-0.17f);
    float y = q.y * ct - q.z * st, z = q.y * st + q.z * ct;
    float e = len(v(q.x / 0.735f, 0, z / 0.845f));
    float ring = std::sqrt(sq((e - 1) * 0.76f) + sq(max(std::fabs(y) - 0.026f, 0.f))) - 0.017f;
    h = uni(h, {ring, GOLD});
  }
  // broken crown
  float br = dot(p, norm(v(0.50f, 0.80f, -0.34f))) - 0.84f + 0.24f * (fbm(p * 4.2f, 4) - 0.5f);
  if (br > h.d) { h.d = br; h.m = STONE; }
  h.d += 0.006f * smooth(0.012f, 0.0f, seamDist(p));
  if (h.m == MARBLE && seamDist(p) < 0.009f) h.m = GOLD;
  h.d = max(h.d, -(p.y + 1.98f));  // flat base
  h.d *= 0.85f;
  return h;
}

// =====================================================================
// 2. Corinthian helmet
// =====================================================================
static float ell2(float x, float y, float rx, float ry) {
  float k0 = std::sqrt(x * x / (rx * rx) + y * y / (ry * ry));
  float k1 = std::sqrt(x * x / (rx * rx * rx * rx) + y * y / (ry * ry * ry * ry));
  return k1 > 1e-6f ? k0 * (k0 - 1) / k1 : -min(rx, ry);
}
static float faceHole(V p) {  // 2D opening seen from the front
  float ax = std::fabs(p.x);
  float eyeY = p.y - 0.02f - 0.18f * (ax - 0.27f);
  float eye = ell2(ax - 0.285f, eyeY, 0.215f, 0.115f);
  float slitW = mixf(0.055f, 0.125f, smooth(-0.30f, -0.9f, p.y));
  float slit = max(ax - slitW, p.y + 0.30f);
  float side = max(std::fabs(ax - 0.12f) - 0.058f, max(p.y - 0.02f, -0.46f - p.y));
  float d = smin(eye, side, 0.07f);
  d = smin(d, slit, 0.09f);
  float guard = max(ax - mixf(0.075f, 0.052f, smooth(0.0f, -0.3f, p.y)), max(-0.33f - p.y, p.y - 0.22f));
  return smax(d, -guard, 0.03f);
}
static H mapHelmet(V p) {
  float ax = std::fabs(p.x);
  float outer;
  {
    float dome = sdEllipsoid(p, v(0, 0.22f, 0), v(0.76f, 0.90f, 0.90f));
    float taper = 1 - 0.14f * smooth(-0.1f, -0.85f, p.y);
    float e = len(v(p.x / (0.755f * taper), 0, p.z / 0.89f));
    float skirt = (e - 1) * 0.74f;
    skirt = max(skirt, p.y - 0.22f);
    outer = min(dome, max(skirt, -1.05f - p.y));
    float flare = smooth(-0.30f, -0.72f, p.y) * smooth(0.1f, -0.75f, p.z);
    outer -= 0.14f * flare;
  }
  float shell = std::fabs(outer + 0.032f) - 0.032f;
  // lower contour: long pointed cheek pieces, raised at the ears, flared neck guard
  float th = std::atan2(ax, p.z);  // 0 = front
  float low;
  if (th < 0.55f) low = mixf(-0.86f, -0.92f, th / 0.55f);
  else if (th < 1.55f) low = mixf(-0.92f, -0.36f, smooth(0.55f, 1.45f, th));
  else low = mixf(-0.36f, -0.66f, smooth(1.55f, 2.4f, th));
  shell = smax(shell, low - p.y, 0.015f);
  float hole = faceHole(p);
  if (p.z > 0.1f) shell = smax(shell, -hole, 0.012f);
  H h = {shell, BRONZE};
  if (p.z > 0.2f && hole < 0.036f && hole > -0.005f) h.m = GOLD;
  if (p.y < low + 0.04f) h.m = GOLD;
  // raised brows and nose ridge
  std::vector<V> brow = bezier(v(0.0f, 0.13f, 0.915f), v(0.15f, 0.30f, 0.93f), v(0.42f, 0.30f, 0.80f), v(0.58f, 0.04f, 0.60f), 10);
  h = uni(h, {chain(v(ax, p.y, p.z), brow, 0.028f, 0.014f), GOLD});
  h = uni(h, {sdCone(p, v(0, 0.20f, 0.90f), v(0, -0.30f, 0.915f), 0.036f, 0.026f), BRONZE});
  // crest ridge and horsehair
  {
    float y = p.y - 0.22f, z = p.z;
    float r = std::sqrt(y * y + z * z), a = std::atan2(y, z);  // 0 front, pi/2 top
    float aa = a < -1.7f ? a + 6.28318f : a;
    float span = max(0.50f - aa, aa - 3.45f);  // radians
    float ridge = max(std::sqrt(sq(r - 0.935f) + p.x * p.x) - 0.052f, span * 0.9f);
    h = uni(h, {ridge, GOLD});
    float height = mixf(1.26f, 1.40f, std::sin(clampf((aa - 0.45f) / 2.2f, 0, 1) * 3.14159f)) + 0.12f * smooth(2.6f, 3.4f, aa);
    float strand = std::sin(aa * 150.f + r * 9.f + 5.f * noise(v(aa * 14.f, r * 4.f, 0)));
    float thick = 0.095f * (1 - 0.55f * smooth(1.05f, height, r)) + 0.008f * strand;
    float crest = max(std::fabs(p.x) - thick, max(r - height - 0.028f * strand, 0.945f - r));
    crest = max(crest, max(0.55f - aa, aa - 3.50f) * r);
    int mat = HAIR_RED;
    if (r < 1.06f) mat = IVORY;
    h = uni(h, {crest * 0.8f, mat});
  }
  h.d *= 0.8f;
  return h;
}

// =====================================================================
// 3. Ionic column fragment and fallen drums
// =====================================================================
static float flutedShaft(V p, float R, float y0, float y1, int flutes) {
  float a = std::atan2(p.z, p.x);
  float r = std::sqrt(p.x * p.x + p.z * p.z);
  float f = std::fabs(std::cos(a * flutes * 0.5f));
  float d = r - R + 0.075f * R * std::pow(f, 0.6f);
  return max(d, max(y0 - p.y, p.y - y1)) * 0.8f;
}
static float volute(V p, float cx, float cy) {
  float x = p.x - cx, y = p.y - cy;
  float r = std::sqrt(x * x + y * y), a = std::atan2(y, x);
  float disc = max(r - 0.30f, std::fabs(p.z) - 0.55f);
  float phase = std::fmod(r * 11.f - (cx > 0 ? a : -a) / 6.28318f + 8.f, 1.f);
  float groove = smooth(0.16f, 0.0f, std::fabs(phase - 0.5f)) * 0.035f;
  if (std::fabs(p.z) > 0.45f && r < 0.27f && r > 0.04f) disc += groove;
  disc = min(disc, std::sqrt(x * x + y * y + sq(std::fabs(p.z) - 0.55f)) - 0.055f);
  return disc;
}
static H mapColumn(V p) {
  float cut = p.y + 1.55f - 0.55f * (fbm(p * 2.6f, 4) - 0.5f) - 0.28f * p.x;
  float d = flutedShaft(p, 0.52f, -9, 0.95f, 20);
  d = max(d, -cut);
  d = min(d, max(sdEllipsoid(p, v(0, 1.02f, 0), v(0.66f, 0.17f, 0.66f)), 0.9f - p.y));
  d = min(d, sdBox(p, v(0, 1.22f, 0), v(0.72f, 0.13f, 0.54f), 0.04f));
  d = min(d, volute(p, -0.72f, 1.06f));
  d = min(d, volute(p, 0.72f, 1.06f));
  d = min(d, sdBox(p, v(0, 1.43f, 0), v(0.84f, 0.075f, 0.66f), 0.02f));
  d += 0.012f * (fbm(p * 14.f, 3) - 0.5f);
  H h = {d * 0.9f, MARBLE};
  if (cut < 0.05f) h.m = STONE;
  return h;
}
static H mapDrum(V p) {
  float d = flutedShaft(p, 0.9f, -0.5f, 0.5f, 20);
  float chip = sdSphere(p, v(0.75f, 0.55f, 0.55f), 0.38f) - 0.18f * (fbm(p * 5.f, 4) - 0.5f);
  d = max(d, -chip);
  float chip2 = sdSphere(p, v(-0.9f, -0.45f, 0.3f), 0.3f) - 0.2f * (fbm(p * 6.f, 4) - 0.5f);
  d = max(d, -chip2);
  float rr = std::sqrt(p.x * p.x + p.z * p.z);
  if (p.y > 0.4f && rr < 0.2f) d = max(d, -max(rr - 0.14f, 0.38f - p.y));
  d += 0.016f * (fbm(p * 11.f, 4) - 0.5f);
  return {d * 0.85f, (chip < 0.05f || chip2 < 0.05f) ? STONE : MARBLE};
}

// =====================================================================
// 4. Gold laurel wreath
// =====================================================================
struct Leaf { V c, a, b, n; float l; };
static std::vector<Leaf> leaves;
static float sdLeaf(V p, const Leaf& L) {
  V q = p - L.c;
  float x = dot(q, L.a) / L.l, y = dot(q, L.b), z = dot(q, L.n);
  if (std::fabs(x) > 1.4f) return (std::fabs(x) - 1.2f) * L.l;
  float w = L.l * 0.34f * max(0.f, 1 - x * x) * (1 - 0.18f * x);
  float cup = z - 0.9f * y * y - 0.03f * x * x;
  float rib = 0.008f * smooth(0.02f, 0.0f, std::fabs(y)) ;
  float d2 = max(std::fabs(y) - w, (std::fabs(x) - 1) * L.l);
  return max(d2, std::fabs(cup - rib) - 0.012f) * 0.7f;
}
static void buildWreath() {
  for (int side = -1; side <= 1; side += 2) {
    for (int i = 0; i < 17; i++) {
      float t = i / 17.f;
      float th = -1.5708f + side * (0.10f + t * 2.62f);
      V c = v(std::cos(th), std::sin(th), 0);
      V tang = v(-std::sin(th), std::cos(th), 0) * (float)side;
      for (int k = -1; k <= 1; k += 2) {
        float spread = 0.55f * k;
        V radial = c;
        V dir = norm(tang + radial * spread + v(0, 0, 0.18f * hash(i, k, side)));
        Leaf L;
        L.l = 0.235f * (1 - 0.35f * t);
        L.a = dir;
        L.c = c * (1.0f + 0.035f * k) + dir * L.l + v(0, 0, 0.05f * (hash(i, k * 3, 2) - 0.5f));
        V n0 = norm(v(0.25f * (hash(i, 2, k) - 0.5f), 0.25f * (hash(k, i, 4) - 0.5f), 1));
        L.b = norm(cross(n0, L.a)); L.n = cross(L.a, L.b);
        leaves.push_back(L);
      }
    }
  }
}
static H mapWreath(V p) {
  float r = std::sqrt(p.x * p.x + p.y * p.y);
  float ang = std::atan2(p.x, p.y);  // 0 at top
  float stem = std::sqrt((r - 1) * (r - 1) + p.z * p.z) - 0.024f;
  stem = max(stem, 0.42f - std::fabs(ang));
  float d = stem;
  float bound = std::sqrt((r - 1) * (r - 1) + p.z * p.z) - 0.55f;
  if (bound < 0.1f) for (const Leaf& L : leaves) d = min(d, sdLeaf(p, L));
  else d = min(d, bound + 0.05f);
  for (int i = 0; i < 12; i++) {
    float th = -1.5708f + (i % 2 ? 1 : -1) * (0.25f + (i / 2) * 0.4f);
    d = min(d, sdSphere(p, v(std::cos(th) * 0.9f, std::sin(th) * 0.9f, 0.07f), 0.038f));
  }
  d = min(d, sdSphere(p, v(0, -1.0f, 0.03f), 0.075f));
  return {d, GOLD};
}

// =====================================================================
// 5. Black-figure amphora (texture projected from a supplied vase painting)
// =====================================================================
static std::vector<unsigned char> tex;
static int texSize = 0;
static float profileR(float y) {
  static const float K[][2] = {{-1.50f, 0.34f}, {-1.40f, 0.36f}, {-1.32f, 0.22f}, {-1.15f, 0.30f}, {-0.80f, 0.60f}, {-0.35f, 0.84f}, {0.15f, 0.93f},
                               {0.55f, 0.83f}, {0.80f, 0.60f}, {0.92f, 0.36f}, {1.15f, 0.29f}, {1.42f, 0.33f}, {1.50f, 0.47f}, {1.60f, 0.49f}};
  const int n = 14;
  if (y <= K[0][0]) return K[0][1];
  for (int i = 0; i < n - 1; i++)
    if (y <= K[i + 1][0]) {
      float t = (y - K[i][0]) / (K[i + 1][0] - K[i][0]);
      t = mixf(t, t * t * (3 - 2 * t), 0.4f);
      return mixf(K[i][1], K[i + 1][1], t);
    }
  return K[n - 1][1];
}
static H mapAmphora(V p) {
  float r = std::sqrt(p.x * p.x + p.z * p.z);
  float d = max(r - profileR(p.y), max(-1.50f - p.y, p.y - 1.60f)) * 0.65f;
  d = max(d, -max(r - 0.36f, 1.15f - p.y));
  V m = v(std::fabs(p.x), p.y, p.z);
  std::vector<V> h = bezier(v(0.30f, 1.28f, 0), v(0.82f, 1.55f, 0), v(0.98f, 0.95f, 0), v(0.72f, 0.56f, 0), 14);
  d = smin(d, chain(m, h, 0.072f, 0.082f), 0.05f);
  return {d, CLAY};
}
static bool isGlaze(V p) {
  float y = p.y;
  if (std::fabs(p.x) > 0.34f && y > 0.5f && profileR(y) + 0.03f < std::sqrt(p.x * p.x + p.z * p.z)) return true;  // handles
  if (y < -0.95f || y > 1.42f) return !(y > 1.50f && y < 1.53f);
  if (y > 1.05f) {  // palmette tongues on the neck
    float a0 = std::atan2(p.x, p.z), f = std::fmod(a0 * 7.f / 3.14159f + 20.f, 1.f);
    return std::fabs(f - 0.5f) * 2 < 0.75f - std::fabs(y - 1.22f) * 3.6f;
  }
  float a = std::atan2(p.x, p.z);
  if (y > -0.95f && y < -0.78f) {  // rays
    float f = std::fmod(a * 9.5f / 3.14159f + 20.f, 1.f);
    return std::fabs(f - 0.5f) * 2 < (-0.78f - y) / 0.17f;
  }
  auto band = [&](float c, float w) { return std::fabs(y - c) < w; };
  if (band(-0.74f, 0.018f) || band(-0.68f, 0.012f) || band(0.80f, 0.014f) || band(0.60f, 0.012f)) return true;
  if (y > 0.63f && y < 0.77f) {  // meander
    float u = std::fmod(a * 6.0f / 0.9f + 40.f, 1.f), w = (y - 0.63f) / 0.14f;
    int gx = (int)(u * 7), gy = (int)(w * 5);
    static const char* M[5] = {"1111111", "0000001", "1111101", "1000101", "1011101"};
    return M[4 - gy][gx] == '1';
  }
  // painted panel on front and back
  float aa = std::fabs(a) > 1.5708f ? 3.14159f - std::fabs(a) : a;
  float u = aa / 1.12f * 0.5f + 0.5f, w = 1 - (y + 0.62f) / 1.16f;
  if (texSize && u > 0.1f && u < 0.9f && w > 0.07f && w < 0.93f) {
    float su = u, sv = w;
    int x = (int)(su * (texSize - 1)), yy = (int)(sv * (texSize - 1));
    const unsigned char* t = &tex[(yy * texSize + x) * 3];
    float lum = (0.3f * t[0] + 0.6f * t[1] + 0.1f * t[2]) / 255.f;
    return lum < 0.28f;
  }
  if (std::fabs(aa) > 1.02f && y > -0.62f && y < 0.56f) return true;
  return false;
}

// =====================================================================
// 6. Temple on a sea rock
// =====================================================================
static H mapTemple(V p) {
  float rockBase = sdEllipsoid(p, v(0, -2.35f, 0), v(4.4f, 1.65f, 2.8f));
  H h = {1e9f, ROCK};
  if (rockBase < 0.8f) {
    float n = fbm(p * 1.15f, 5);
    float rock = rockBase + 1.35f * (n - 0.5f) + 0.30f * (fbm(p * 3.4f, 4) - 0.5f) + 0.10f * std::fabs(noise(v(p.x * 5.f, p.y * 1.2f, p.z * 5.f)) - 0.5f);
    rock = max(rock, p.y + 1.02f);
    rock = max(rock, -2.7f - p.y);
    h = {rock * 0.45f, ROCK};
  } else h = {rockBase - 0.3f, ROCK};
  float steps = min(sdBox(p, v(0, -0.99f, 0), v(2.45f, 0.08f, 1.35f), 0.01f),
                    min(sdBox(p, v(0, -0.86f, 0), v(2.30f, 0.07f, 1.20f), 0.01f), sdBox(p, v(0, -0.75f, 0), v(2.16f, 0.06f, 1.06f), 0.01f)));
  h = uni(h, {steps, IVORY});
  const float H0 = -0.70f, H1 = 0.72f;
  float cols = 1e9f;
  for (int i = 0; i < 6; i++) {
    float x = -1.9f + i * 0.76f;
    for (int zs = -1; zs <= 1; zs += 2) {
      V q = p - v(x, 0, zs * 0.82f);
      float top = H1;
      if (i == 5 && zs == 1) top = 0.25f;  // one broken column
      float bd = len(v(q.x, 0, q.z)) - 0.22f;
      if (bd > 0.1f) { cols = min(cols, bd); continue; }
      cols = min(cols, flutedShaft(q, 0.155f, H0, top, 14));
      cols = min(cols, sdBox(q, v(0, top + 0.03f, 0), v(0.2f, 0.045f, 0.2f), 0.008f));
    }
  }
  for (int zs = -1; zs <= 1; zs++) if (zs) {
    V q = p - v(-1.9f, 0, zs * 0.28f);
    cols = min(cols, flutedShaft(q, 0.155f, H0, H1, 14));
  }
  h = uni(h, {cols, IVORY});
  float ent = sdBox(p, v(-0.15f, 0.90f, 0), v(1.98f, 0.13f, 1.04f), 0.01f);
  if (p.x < 1.6f && std::fabs(p.y - 0.92f) < 0.07f) ent += 0.025f * smooth(0.5f, 0.9f, std::sin(p.x * 25.f));
  h = uni(h, {ent, IVORY});
  h = uni(h, {sdBox(p, v(-0.2f, 1.06f, 0), v(2.1f, 0.045f, 1.12f), 0.005f), IVORY});
  // pediment and roof
  float ped = max(max(std::fabs(p.x + 0.25f) * 0.27f + (p.y - 1.62f), 1.10f - p.y), std::fabs(p.z) - 1.05f);
  h = uni(h, {ped * 0.9f, CLAY});
  // cella
  h = uni(h, {sdBox(p, v(-0.25f, 0.0f, 0), v(1.15f, 0.72f, 0.45f), 0.01f), STONE});
  return h;
}

// =====================================================================
// 7. Trireme
// =====================================================================
static H mapShip(V p) {
  float x = p.x, y = p.y;
  float taper = max(0.05f, 1 - std::pow(std::fabs(x) / 2.55f, 2.4f));
  float sheer = 0.16f * std::pow(x / 2.3f, 4.f);
  float yy = y + 0.9f - sheer;
  float hw = 0.46f * taper;
  float hull = (len(v(0, yy / 0.46f, p.z / max(hw, 0.04f))) - 1) * min(0.46f, max(hw, 0.05f));
  hull = max(hull, max(yy - 0.02f, std::fabs(x) - 2.35f));
  H h = {hull * 0.7f, WOOD};
  if (yy > -0.12f && yy < -0.04f) h.m = VERMIL;
  if (yy >= -0.04f) h.m = GOLD;
  // curled stern, prow and ram
  std::vector<V> stern = bezier(v(-2.15f, -0.78f, 0), v(-2.9f, -0.35f, 0), v(-2.85f, 0.55f, 0), v(-2.15f, 0.25f, 0), 18);
  h = uni(h, {chain(p, stern, 0.14f, 0.03f), WOOD});
  std::vector<V> prow = bezier(v(2.1f, -0.8f, 0), v(2.5f, -0.5f, 0), v(2.55f, -0.1f, 0), v(2.25f, 0.12f, 0), 12);
  h = uni(h, {chain(p, prow, 0.13f, 0.05f), WOOD});
  h = uni(h, {sdCone(p, v(2.2f, -1.18f, 0), v(2.95f, -1.22f, 0), 0.12f, 0.015f), GOLD});
  V m = v(x, y, std::fabs(p.z));
  // the painted eye
  float eyeR = len(v(x - 1.82f, y + 0.90f, 0));
  if (m.z > 0.12f && eyeR < 0.13f && hull < 0.03f) h.m = eyeR < 0.055f ? WOOD : IVORY;
  // oars
  for (int i = 0; i < 12; i++) {
    float ox = -1.55f + i * 0.27f;
    h = uni(h, {sdCone(m, v(ox, -0.98f, 0.36f), v(ox - 0.42f, -1.55f, 1.05f), 0.018f, 0.018f), WOOD});
  }
  // shields along the rail
  for (int i = 0; i < 9; i++) {
    float ox = -1.5f + i * 0.375f;
    V q = m - v(ox, -0.86f, 0.46f);
    float sh = max(len(v(q.x, q.y, 0)) - 0.14f, std::fabs(q.z) - 0.025f);
    int mat = len(v(q.x, q.y, 0)) < 0.05f ? GOLD : (i % 2 ? VERMIL : IVORY);
    h = uni(h, {sh, mat});
  }
  // mast, yard, billowing sail
  h = uni(h, {sdCone(p, v(0.05f, -0.9f, 0), v(0.05f, 1.75f, 0), 0.045f, 0.03f), WOOD});
  h = uni(h, {sdCone(p, v(0.1f, 1.52f, -1.12f), v(0.1f, 1.52f, 1.12f), 0.032f, 0.032f), WOOD});
  {
    float v01 = clampf((1.50f - y) / 1.75f, 0, 1);
    float zz = clampf(p.z / 1.05f, -1, 1);
    float belly = 0.55f * std::sin(v01 * 2.6f) * (1 - 0.65f * zz * zz);
    float sail = std::fabs(x - 0.12f - belly) - 0.012f;
    float bottom = -0.22f + 0.2f * (1 - zz * zz);
    sail = max(sail, max(std::fabs(p.z) - 1.05f + 0.08f * std::sin(v01 * 3.1416f), max(y - 1.50f, bottom - y)));
    int mat = std::fmod(std::fabs(p.z) * 3.4f + 0.5f, 1.f) < 0.5f ? SAIL : IVORY;
    h = uni(h, {sail * 0.6f, mat});
  }
  h = uni(h, {max(sdBox(p, v(-0.18f, 1.86f, 0), v(0.24f, 0.09f, 0.008f), 0.0f), -x - 0.42f + std::fabs(y - 1.86f) * 1.4f), VERMIL});
  return h;
}

// =====================================================================
// 8. Golden apples of the Hesperides
// =====================================================================
static std::vector<Leaf> oleaves;
static const V APPLES[3] = {{-0.62f, -0.28f, 0.18f}, {0.36f, -0.62f, 0.42f}, {0.78f, 0.28f, -0.12f}};
static std::vector<V> branchA, branchB, branchC;
static void buildBranch() {
  branchA = bezier(v(-2.2f, 0.85f, -0.3f), v(-1.0f, 0.25f, 0.1f), v(0.1f, 0.65f, 0), v(2.0f, 1.15f, -0.2f), 24);
  branchB = bezier(v(-0.9f, 0.55f, -0.05f), v(-0.5f, 0.45f, 0.2f), v(-0.65f, 0.25f, 0.2f), APPLES[0] + v(0, 0.45f, 0), 10);
  branchC = bezier(v(0.05f, 0.55f, 0), v(0.25f, 0.3f, 0.35f), v(0.38f, 0.1f, 0.45f), APPLES[1] + v(0, 0.45f, 0), 12);
  for (int i = 0; i < 46; i++) {
    const std::vector<V>& b = i < 34 ? branchA : (i % 2 ? branchB : branchC);
    int k = 1 + (int)(hash(i, 4, 9) * (b.size() - 3));
    if (i < 34) k = 1 + (i * 5 % 23);
    Leaf L;
    V dir = norm(v(hash(i, 1, 1) - 0.5f, (i % 2 ? 0.8f : -0.5f) * (0.4f + hash(i, 2, 2)), (hash(i, 3, 3) - 0.35f) * 0.7f));
    L.l = 0.23f + 0.1f * hash(i, 8, 1);
    L.a = dir; L.c = b[k] + dir * (L.l * 1.05f);
    V n0 = norm(v(0.4f * (hash(i, 5, 5) - 0.5f), 0.5f * (hash(i, 6, 6) - 0.2f), 1));
    L.b = norm(cross(n0, L.a)); L.n = cross(L.a, L.b);
    oleaves.push_back(L);
  }
  Leaf s; s.l = 0.2f;
  for (int i = 0; i < 3; i++) {
    s.a = norm(v(0.8f, 0.55f - 0.1f * i, 0.2f)); s.c = APPLES[i] + v(0.2f, 0.52f, 0);
    s.b = norm(cross(v(0, 0.2f, 1), s.a)); s.n = cross(s.a, s.b); oleaves.push_back(s);
  }
}
static H mapApples(V p) {
  H h = {chain(p, branchA, 0.085f, 0.03f), WOOD};
  h = uni(h, {min(chain(p, branchB, 0.038f, 0.02f), chain(p, branchC, 0.04f, 0.02f)), WOOD});
  h = uni(h, {sdCone(p, APPLES[2] + v(0, 0.35f, 0), v(0.9f, 0.95f, -0.15f), 0.022f, 0.03f), WOOD});
  for (int i = 0; i < 3; i++) {
    V q = p - APPLES[i];
    float r = len(q);
    float d = r - 0.40f;
    if (d < 0.2f) {
      float top = q.y / max(r, 1e-4f);
      d += 0.10f * std::pow(clampf(top, 0, 1), 14.f) + 0.07f * std::pow(clampf(-top, 0, 1), 20.f);
      d += 0.008f * std::sin(std::atan2(q.z, q.x) * 5.f) * (1 - top * top);
    }
    h = uni(h, {d * 0.8f, APPLE});
  }
  for (const Leaf& L : oleaves) h = uni(h, {sdLeaf(p, L), LEAF});
  return h;
}

// =====================================================================
// 9. Hydra of bronze
// =====================================================================
static std::vector<std::vector<V>> necks;
static void buildHydra() {
  necks.push_back(bezier(v(0, -1.4f, 0), v(-0.2f, -0.2f, 0.3f), v(0.5f, 0.4f, 0.1f), v(-0.05f, 1.35f, 0.45f), 26));
  necks.push_back(bezier(v(-0.2f, -1.4f, 0), v(-1.5f, -0.8f, 0.2f), v(-0.3f, 0.3f, 0), v(-1.35f, 0.82f, 0.35f), 26));
  necks.push_back(bezier(v(0.2f, -1.4f, 0), v(1.6f, -0.9f, 0.1f), v(0.4f, 0.1f, 0.2f), v(1.32f, 0.74f, 0.4f), 26));
  necks.push_back(bezier(v(-0.2f, -1.4f, -0.2f), v(-1.9f, -1.1f, -0.3f), v(-1.9f, -0.2f, 0), v(-1.62f, -0.18f, 0.6f), 24));
  necks.push_back(bezier(v(0.2f, -1.4f, -0.2f), v(1.9f, -1.2f, -0.3f), v(1.9f, -0.3f, 0), v(1.55f, -0.30f, 0.65f), 24));
}
static H mapHydra(V p) {
  H h = {1e9f, BRONZE};
  for (size_t k = 0; k < necks.size(); k++) {
    const std::vector<V>& n = necks[k];
    float d = chain(p, n, k < 3 ? 0.30f : 0.24f, 0.115f);
    if (d < 0.05f) d += 0.012f * std::sin(p.x * 38.f + p.y * 11.f) * std::sin(p.y * 38.f - p.z * 17.f);
    V tip = n.back(), prev = n[n.size() - 3];
    V dir = norm(tip - prev + v(tip.x * 0.04f, -0.12f, 0.12f));
    V side = norm(cross(dir, v(0, 0, 1)));
    V up = norm(cross(side, dir));
    if (up.y < 0) up = up * -1.f;
    if (len(p - tip) < 0.9f) {
      float skull = sdCone(p, tip, tip + dir * 0.34f + up * 0.05f, 0.17f, 0.075f);
      float jaw = sdCone(p, tip + up * -0.08f, tip + dir * 0.30f + up * -0.19f, 0.10f, 0.045f);
      d = smin(d, skull, 0.07f);
      d = smin(d, jaw, 0.04f);
      std::vector<V> frill = {tip + up * 0.12f, tip + up * 0.30f + dir * -0.10f, tip + up * 0.36f + dir * -0.27f};
      d = smin(d, chain(p, frill, 0.055f, 0.008f), 0.04f);
      for (int s = -1; s <= 1; s += 2) {
        V e = tip + dir * 0.11f + up * 0.10f + v(0, 0, 0.11f * s);
        h = uni(h, {sdSphere(p, e, 0.038f), GOLD});
      }
      V fang = tip + dir * 0.27f + up * -0.02f;
      h = uni(h, {sdCone(p, fang, fang + up * -0.10f, 0.022f, 0.002f), IVORY});
      std::vector<V> tongue = {tip + dir * 0.2f + up * -0.10f, tip + dir * 0.48f + up * -0.10f, tip + dir * 0.62f + up * -0.04f};
      h = uni(h, {chain(p, tongue, 0.018f, 0.005f), VERMIL});
    }
    h = uni(h, {d * 0.8f, BRONZE});
  }
  float coil = std::sqrt(sq(len(v(p.x, 0, p.z * 1.2f)) - 0.55f) + sq(p.y + 1.45f)) - 0.30f;
  h = uni(h, {coil, BRONZE});
  return h;
}

// =====================================================================
// Shading and camera
// =====================================================================
typedef H (*MapFn)(V);
static MapFn MAP;
static V normalAt(V p) {
  const float e = 0.0016f;
  V k1 = v(1, -1, -1), k2 = v(-1, -1, 1), k3 = v(-1, 1, -1), k4 = v(1, 1, 1);
  return norm(k1 * MAP(p + k1 * e).d + k2 * MAP(p + k2 * e).d + k3 * MAP(p + k3 * e).d + k4 * MAP(p + k4 * e).d);
}
static float softShadow(V ro, V rd) {
  float res = 1, t = 0.02f;
  for (int i = 0; i < 56 && t < 5.f; i++) {
    float h = MAP(ro + rd * t).d;
    res = min(res, 9.f * h / t);
    if (res < 0.02f) return 0;
    t += clampf(h, 0.012f, 0.22f);
  }
  return clampf(res, 0, 1);
}
static float ambientOcc(V p, V n) {
  float o = 0, s = 1;
  for (int i = 1; i <= 5; i++) { float h = 0.015f + 0.07f * i; o += (h - MAP(p + n * h).d) * s; s *= 0.72f; }
  return clampf(1 - 1.7f * o, 0, 1);
}
static V envMap(V r) {  // golden Aegean sky above, teal sea below
  float t = r.y;
  V sky = mixv(v(1.05f, 0.62f, 0.34f), v(0.12f, 0.27f, 0.48f), smooth(0.0f, 0.75f, t));
  V sea = mixv(v(0.45f, 0.30f, 0.20f), v(0.015f, 0.07f, 0.10f), smooth(0.0f, -0.45f, t));
  V c = mixv(sea, sky, smooth(-0.22f, 0.22f, t));
  float s = max(0.f, dot(r, norm(v(-0.65f, 0.55f, 0.55f))));
  c = c + v(3.2f, 2.3f, 1.3f) * std::pow(s, 22.f);
  float s2 = max(0.f, dot(r, norm(v(0.8f, 0.15f, 0.35f))));
  c = c + v(1.2f, 0.55f, 0.35f) * std::pow(s2, 8.f);
  return c;
}
static V lin(float r, float g, float b) { return v(std::pow(r / 255.f, 2.2f), std::pow(g / 255.f, 2.2f), std::pow(b / 255.f, 2.2f)); }

static V shade(V p, V n, V rd, int m) {
  V base = lin(220, 210, 190);
  float metal = 0, rough = 0.6f, spec = 0.12f, wrap = 0.15f;
  switch (m) {
    case MARBLE: {
      float f = fbm(p * 2.2f, 5);
      float vein = std::pow(1 - std::fabs(std::sin(p.x * 2.1f + p.y * 1.3f + p.z * 1.7f + 7.f * f)), 16.f);
      float vein2 = std::pow(1 - std::fabs(std::sin(p.y * 4.3f - p.x * 2.6f + 9.f * fbm(p * 3.7f, 4))), 26.f);
      base = mixv(lin(228, 217, 196), lin(201, 187, 164), smooth(0.3f, 0.75f, fbm(p * 5.f, 4)));
      base = mixv(base, lin(112, 116, 122), clampf(vein * 0.7f + vein2 * 0.45f, 0, 1));
      base = mixv(base, lin(150, 125, 88), 0.55f * smooth(0.52f, 0.8f, fbm(p * 1.4f + v(5, 1, 2), 5)));
      spec = 0.22f; rough = 0.35f; wrap = 0.3f; break;
    }
    case STONE: base = mixv(lin(190, 172, 145), lin(120, 102, 84), smooth(0.35f, 0.7f, fbm(p * 11.f, 4))); spec = 0.04f; break;
    case IVORY: base = mixv(lin(236, 222, 192), lin(205, 180, 142), smooth(0.4f, 0.7f, fbm(p * 6.f, 4))); spec = 0.1f; break;
    case GOLD: base = lin(232, 178, 88); metal = 1; rough = 0.28f; break;
    case APPLE: base = mixv(lin(240, 186, 78), lin(214, 118, 52), smooth(0.45f, 0.75f, fbm(p * 2.6f, 4))); metal = 0.85f; rough = 0.22f; break;
    case BRONZE: {
      float pat = smooth(0.50f, 0.68f, fbm(p * 3.3f, 5) + 0.08f * (fbm(p * 15.f, 3) - 0.5f));
      base = mixv(lin(176, 112, 62), lin(72, 134, 120), pat);
      metal = 1 - pat * 0.85f; rough = 0.34f; break;
    }
    case HAIR_RED: {
      float s = noise(v(std::atan2(p.y - 0.22f, p.z) * 70.f, len(p) * 2.f, p.x * 30.f));
      base = mixv(lin(122, 34, 24), lin(214, 86, 50), s);
      float rr = std::sqrt((p.y - 0.22f) * (p.y - 0.22f) + p.z * p.z);
      if (rr > 1.14f && rr < 1.19f) base = mixv(lin(17, 47, 64), lin(49, 93, 131), s);
      spec = 0.18f; rough = 0.4f; wrap = 0.4f; break;
    }
    case CLAY: {
      base = mixv(lin(196, 98, 50), lin(158, 70, 38), smooth(0.35f, 0.7f, fbm(p * 7.f, 4)));
      spec = 0.25f; rough = 0.3f;
      if (MAP == mapAmphora && isGlaze(p)) { base = lin(27, 22, 23); spec = 0.55f; rough = 0.18f; }
      break;
    }
    case ROCK: {
      float s = fbm(v(p.x * 2.f, p.y * 7.f, p.z * 2.f), 4);
      base = mixv(lin(66, 54, 58), lin(150, 112, 88), s);
      if (n.y > 0.75f && p.y > -1.7f) base = mixv(base, lin(94, 106, 68), smooth(0.4f, 0.65f, fbm(p * 3.f, 4)));
      spec = 0.04f; break;
    }
    case LEAF: base = mixv(lin(58, 76, 48), lin(128, 140, 84), fbm(p * 9.f, 3)); spec = 0.25f; rough = 0.35f; wrap = 0.5f; break;
    case WOOD: base = mixv(lin(48, 30, 24), lin(92, 56, 36), fbm(v(p.x * 3.f, p.y * 30.f, p.z * 30.f), 3)); spec = 0.2f; rough = 0.3f; break;
    case SAIL: base = lin(185, 87, 56); wrap = 0.5f; spec = 0.03f; break;
    case VERMIL: base = lin(204, 82, 56); spec = 0.15f; break;
  }
  V L = norm(v(-0.68f, 0.56f, 0.48f));      // warm key
  V L2 = norm(v(0.82f, 0.18f, -0.35f));     // terracotta rim
  float ndl = dot(n, L);
  float dif = clampf((ndl + wrap) / (1 + wrap), 0, 1);
  float sh = ndl > -wrap ? softShadow(p + n * 0.012f, L) : 0;
  float ao = ambientOcc(p, n);
  V view = rd * -1.f;
  float fres = std::pow(1 - clampf(dot(n, view), 0, 1), 4.f);
  V r = rd - n * (2 * dot(rd, n));
  V hlf = norm(L + view);
  float sp = std::pow(clampf(dot(n, hlf), 0, 1), 2.f / (rough * rough * rough) + 6.f);
  V key = v(1.0f, 0.80f, 0.56f) * 2.35f;
  V amb = mixv(v(0.07f, 0.17f, 0.21f), v(0.30f, 0.40f, 0.60f), n.y * 0.5f + 0.5f);
  V col = base * (key * (dif * (0.18f + 0.82f * sh)) + amb * (ao * 0.95f));
  col = col + base * v(1.15f, 0.48f, 0.28f) * (clampf(dot(n, L2), 0, 1) * 0.85f * (0.4f + 0.6f * ao));
  col = col + v(1.0f, 0.86f, 0.66f) * (sp * sh * spec * 3.f);
  col = col + envMap(r) * (fres * spec * 1.1f * ao);
  if (metal > 0) {
    V env = envMap(norm(mixv(r, n, rough * 0.55f)));
    V mc = base * env * (0.35f + 0.75f * ao) + base * key * (sp * sh * 2.4f) + base * (key * (dif * sh * 0.22f)) + base * 0.04f;
    col = mixv(col, mc, metal);
  }
  return col;
}

static float aces(float x) { return clampf((x * (2.51f * x + 0.03f)) / (x * (2.43f * x + 0.59f) + 0.14f), 0, 1); }

int main(int argc, char** argv) {
  if (argc < 6) { fprintf(stderr, "usage: sculpt scene W H samples out [tex size]\n"); return 1; }
  std::string scene = argv[1];
  int W = atoi(argv[2]), Hh = atoi(argv[3]), S = atoi(argv[4]);
  // camera: yaw, pitch, target, vertical half-extent, bounding radius
  float yaw = 0, pitch = 0, half = 2.0f, bound = 3.5f; V tgt = v(0, 0, 0);
  if (scene == "head") { MAP = mapHead; buildCurls(); yaw = 0.56f; pitch = -0.03f; tgt = v(0, -0.38f, 0); half = 1.68f; bound = 2.6f; }
  else if (scene == "helmet") { MAP = mapHelmet; yaw = 0.68f; pitch = 0.02f; tgt = v(0, 0.22f, -0.05f); half = 1.45f; bound = 2.2f; }
  else if (scene == "column") { MAP = mapColumn; yaw = 0.42f; pitch = -0.16f; tgt = v(0, 0.05f, 0); half = 1.75f; bound = 2.6f; }
  else if (scene == "drum") { MAP = mapDrum; yaw = 0.2f; pitch = 0.42f; half = 1.25f; bound = 1.9f; }
  else if (scene == "wreath") { MAP = mapWreath; buildWreath(); yaw = 0.28f; pitch = 0.1f; half = 1.38f; bound = 1.9f; }
  else if (scene == "amphora") { MAP = mapAmphora; yaw = 0.16f; pitch = 0.07f; tgt = v(0, 0.04f, 0); half = 1.7f; bound = 2.4f; }
  else if (scene == "temple") { MAP = mapTemple; yaw = -0.46f; pitch = -0.02f; tgt = v(0, -0.45f, 0); half = 2.5f; bound = 5.2f; }
  else if (scene == "ship") { MAP = mapShip; yaw = -0.34f; pitch = 0.04f; tgt = v(0, 0.15f, 0); half = 2.05f; bound = 3.6f; }
  else if (scene == "apples") { MAP = mapApples; buildBranch(); yaw = 0.1f; pitch = 0.05f; tgt = v(0, 0.1f, 0); half = 1.55f; bound = 2.9f; }
  else if (scene == "hydra") { MAP = mapHydra; buildHydra(); yaw = 0.12f; pitch = 0.02f; tgt = v(0, -0.02f, 0); half = 1.9f; bound = 2.8f; }
  else { fprintf(stderr, "unknown scene\n"); return 1; }
  if (argc >= 8) {
    texSize = atoi(argv[7]); tex.resize((size_t)texSize * texSize * 3);
    FILE* f = fopen(argv[6], "rb");
    if (!f || fread(tex.data(), 1, tex.size(), f) != tex.size()) { fprintf(stderr, "texture read failed\n"); return 1; }
    fclose(f);
  }
  const float dist = 14.f;
  V fwd = v(-std::sin(yaw) * std::cos(pitch), -std::sin(pitch), -std::cos(yaw) * std::cos(pitch));
  V ro = tgt - fwd * dist;
  V right = norm(cross(fwd, v(0, 1, 0))), up = cross(right, fwd);
  float tanH = half / dist;
  std::vector<unsigned char> img((size_t)W * Hh * 4, 0);
  std::atomic<int> row(0);
  auto work = [&]() {
    for (;;) {
      int y = row++;
      if (y >= Hh) break;
      for (int x = 0; x < W; x++) {
        V acc = v(0, 0, 0); int hits = 0;
        for (int sy = 0; sy < S; sy++) for (int sx = 0; sx < S; sx++) {
          float px = ((x + (sx + 0.5f) / S) / W * 2 - 1) * ((float)W / Hh) * tanH;
          float py = (1 - (y + (sy + 0.5f) / S) / Hh * 2) * tanH;
          V rd = norm(fwd + right * px + up * py);
          V oc = ro - tgt;
          float b = dot(oc, rd), c = dot(oc, oc) - bound * bound, disc = b * b - c;
          if (disc < 0) continue;
          float t = max(0.f, -b - std::sqrt(disc)), tmax = -b + std::sqrt(disc);
          float pxSize = tanH * 2 / Hh / S;
          for (int i = 0; i < 320 && t < tmax; i++) {
            V p = ro + rd * t;
            H h = MAP(p);
            if (h.d < pxSize * t * 0.6f) {
              V n = normalAt(p);
              V col = shade(p, n, rd, h.m);
              col = v(aces(col.x * 0.92f), aces(col.y * 0.92f), aces(col.z * 0.92f));
              acc = acc + v(std::pow(col.x, 1 / 2.2f), std::pow(col.y, 1 / 2.2f), std::pow(col.z, 1 / 2.2f));
              hits++;
              break;
            }
            t += h.d;
          }
        }
        unsigned char* o = &img[((size_t)y * W + x) * 4];
        if (hits) {
          V c = acc * (1.f / hits);
          o[0] = (unsigned char)(clampf(c.x, 0, 1) * 255 + 0.5f);
          o[1] = (unsigned char)(clampf(c.y, 0, 1) * 255 + 0.5f);
          o[2] = (unsigned char)(clampf(c.z, 0, 1) * 255 + 0.5f);
          o[3] = (unsigned char)(255.f * hits / (S * S) + 0.5f);
        }
      }
    }
  };
  std::vector<std::thread> th;
  int nt = max(1u, std::thread::hardware_concurrency());
  for (int i = 0; i < nt; i++) th.emplace_back(work);
  for (auto& t : th) t.join();
  FILE* f = fopen(argv[5], "wb");
  if (!f) return 1;
  fwrite(img.data(), 1, img.size(), f);
  fclose(f);
  return 0;
}
