// Importing this package registers the `scene` layer schema. The painter needs a compiled timeline and a
// browser to dispose of, so the render pipeline registers it through `prepareSceneLayers`.
export { sceneLayerSchema, MAX_BLUR } from "./schema.js";
export type { SceneLayer } from "./schema.js";
export { isSceneLayer, prepareSceneLayers, subFrameTime } from "./render.js";
export type { SceneLayers } from "./render.js";
export { SceneError } from "./browser.js";
