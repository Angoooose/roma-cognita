/**
 * How far beyond everything on the plan of Rome, metres, the ground still lies wholly on
 * the model's smoothed relief, and from where on it is the terrain's own again. For the
 * shader that lays it (shading.ts `groundLift`) and the mesh that has to follow it
 * (terrain/meshWorker.ts).
 */
export const LAID_TO_M = 640
export const OWN_FROM_M = 940
