/* Dải màu vật liệu OKLCH — uỷ quyền cho lõi màu thống nhất (color-engine.js) và xuất lại để giữ tương thích 100%. */
export {
  MATERIAL_PROFILES,
  DIFFUSE_PROFILES,
  MATERIAL_RAMP_PRESETS,
  materialRampDefault,
  intToOKLab,
  toOKLCH,
  oklchToHex,
  buildMaterialRamp,
  inferMaterialProfile,
  indexPalette,
  createPaletteStylist,
  stepPixelOnRamp,
  OUTFIT_PRESETS,
  recolorSheet,
  applyOutfitPreset,
} from './color-engine.js';
