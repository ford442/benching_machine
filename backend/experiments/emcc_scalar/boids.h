/*
 * The physics_sim kernel, shared by every C/C++ rack so that only the compiler
 * flags and the threading model differ. Structure-of-arrays and branch-free, so
 * that -msimd128 can auto-vectorise it; without that flag it stays scalar.
 * One step moves every boid and bounces it off the walls.
 */
#ifndef BOIDS_H
#define BOIDS_H

#define MAX_BOIDS 4096
#define BOID_WIDTH 800.0f
#define BOID_HEIGHT 600.0f

static float boid_x[MAX_BOIDS], boid_y[MAX_BOIDS];
static float boid_vx[MAX_BOIDS], boid_vy[MAX_BOIDS];
static int boid_count = 0;

/* Same starting state in every build. */
static void boids_init(int count) {
  unsigned seed = 1u;
  boid_count = count < 0 ? 0 : count > MAX_BOIDS ? MAX_BOIDS : count;
  for (int i = 0; i < boid_count; i++) {
    float r[4];
    for (int k = 0; k < 4; k++) {
      seed = seed * 1103515245u + 12345u;
      r[k] = (float)((seed >> 16) & 0x7fffu) / 32767.0f;
    }
    boid_x[i] = r[0] * BOID_WIDTH;
    boid_y[i] = r[1] * BOID_HEIGHT;
    boid_vx[i] = (r[2] - 0.5f) * 4.0f;
    boid_vy[i] = (r[3] - 0.5f) * 4.0f;
  }
}

static void boids_step(float dt, int start, int end) {
  float *__restrict x = boid_x, *__restrict y = boid_y;
  float *__restrict vx = boid_vx, *__restrict vy = boid_vy;
  for (int i = start; i < end; i++) {
    const float nx = x[i] + vx[i] * dt;
    const float ny = y[i] + vy[i] * dt;
    x[i] = nx;
    y[i] = ny;
    vx[i] = ((nx < 0.0f) | (nx > BOID_WIDTH)) ? -vx[i] : vx[i];
    vy[i] = ((ny < 0.0f) | (ny > BOID_HEIGHT)) ? -vy[i] : vy[i];
  }
}

#endif
