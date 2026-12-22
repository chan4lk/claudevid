import { z } from "zod";
import { registerLayer } from "@claudevid/core";

// Core exports the base layer types but not their Zod schemas, so the shared fields are restated
// here, as `layer-code` and `layer-captions` do.
const coordinateSchema = z.union([
  z.number(),
  z.literal("center"),
  z.string().regex(/^-?\d+(\.\d+)?%$/, 'expected a percentage string like "50%"'),
]);

const animationSchema = z.object({
  enter: z.string().optional(),
  exit: z.string().optional(),
  duration: z.number().min(0).optional(),
  delay: z.number().min(0).optional(),
  easing: z.string().optional(),
  stagger: z
    .object({ each: z.number().positive(), from: z.enum(["first", "center", "last", "random"]).optional() })
    .optional(),
});

const URL_SCHEME_PATTERN = /^[A-Za-z][A-Za-z0-9+.-]+:/;

export const MAX_BLUR = 8;

export const sceneLayerSchema = z.object({
  x: coordinateSchema.optional(),
  y: coordinateSchema.optional(),
  start: z.number().min(0).optional(),
  duration: z.number().min(0).optional(),
  animation: animationSchema.optional(),
  type: z.literal("scene"),
  src: z
    .string()
    .min(1)
    .refine((value) => !value.includes("://") && !URL_SCHEME_PATTERN.test(value), {
      message: "src must be a plain file path, not a URL",
    }),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  /** Handed to the page as `window.sceneInput.params`. */
  params: z.record(z.unknown()).optional(),
  /** Named moments in seconds from the layer's start: `window.sceneInput.cues`. */
  cues: z.record(z.number().min(0)).optional(),
  /** Sub-frames averaged per frame over a 180-degree shutter. */
  blur: z.number().int().min(1).max(MAX_BLUR).optional(),
});
export type SceneLayer = z.infer<typeof sceneLayerSchema>;

registerLayer("scene", sceneLayerSchema);
