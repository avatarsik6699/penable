import { RegionConfig } from "./regions.config";
import { RegionMask } from "./modules/mask";

export const BoardMasks = {
  REGION_LIMITS: RegionConfig.REGION_LIMITS,
  cloneMask: RegionMask.cloneMask,
  vertexCount: RegionMask.vertexCount,
  normalizeMask: RegionMask.normalizeMask,
  maskBounds: RegionMask.maskBounds,
};
