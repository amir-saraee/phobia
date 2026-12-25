// The picture's finishing passes: the composer, bloom, contact shadows, edge
// smoothing and the grade. Kept out of the engine's own imports because the
// low tier draws straight to the canvas and never uses them: about 55 KB that
// a phone on a slow line would wait for before its first room. engine.js
// fetches this module for the tiers that do (loadRealm).
export { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
export { RenderPass } from "three/addons/postprocessing/RenderPass.js";
export { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
export { OutputPass } from "three/addons/postprocessing/OutputPass.js";
// Tier-1 quality passes: contact-shadow AO + cleaner edge anti-aliasing.
export { SSAOPass } from "three/addons/postprocessing/SSAOPass.js";
export { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
// ShaderPass hosts the in-render fear grade (desaturate/contrast/black-crush/
// vignette in one full-screen pass), on for every scene unless result.fearGradePass is false.
export { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
export { FearGradeShader, makeOutputGradePass } from "./postfx.js";
