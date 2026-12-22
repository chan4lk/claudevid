// Importing this package registers the `scene` layer's schema and painter. The painter works only on a
// timeline that the render has readied with `prepareSceneLayers`, which owns the browser.
export { sceneLayerSchema, MAX_BLUR } from "./schema.js";
export type { SceneLayer } from "./schema.js";
export { isSceneLayer, prepareSceneLayers, subFrameTime } from "./render.js";
export type { SceneLayers } from "./render.js";
export { SceneError } from "./browser.js";
