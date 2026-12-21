// Feature switches shared by the job code and the Claude presets (no imports: claude.mjs and the jobs both read it).

// 3D (3d-story, cvr-film: Blender HD 3D): off. While false, caps hide them, their jobs are refused and the studio
// preset allows no `film` command.
// STUDIO_3D_ENABLED=1 in the agent's environment switches it on for a test on one Mac (never set for users).
export const STUDIO_3D_ENABLED = process.env.STUDIO_3D_ENABLED === '1';
