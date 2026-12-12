// Shared architectural constants for Floor 1 and U-Shaped Floor 2 (Mezzanine)
// Extracted to a leaf module to avoid circular imports between mezzanineStructure.ts and hologramProjector3D.ts.

export const FLOOR1_MIN_X = -22.6;
export const FLOOR1_MAX_X = 22.6;
export const FLOOR1_MIN_Z = -11.5;
export const FLOOR1_MAX_Z = 17.36;

export const FLOOR1_WIDTH = FLOOR1_MAX_X - FLOOR1_MIN_X; // 45.20 m
export const FLOOR1_DEPTH = FLOOR1_MAX_Z - FLOOR1_MIN_Z; // 28.86 m
export const FLOOR1_AREA = FLOOR1_WIDTH * FLOOR1_DEPTH; // 1,304.47 m²

export const BUILDING_HEIGHT_1X = 7.2;
export const BUILDING_HEIGHT_2X = BUILDING_HEIGHT_1X * 2; // 14.40 m
export const CEILING_UNDERSIDE_2X = 7.16 * 2; // 14.32 m

export const MEZZANINE_MIN_X = FLOOR1_MIN_X; // -22.60 m
export const MEZZANINE_MAX_X = FLOOR1_MAX_X; // +22.60 m
export const MEZZANINE_MIN_Z = FLOOR1_MIN_Z; // -11.50 m
export const MEZZANINE_MAX_Z = 17.14; // flush with interior face of front facade
export const MEZZANINE_FRONT_MIN_Z = 8.14; // 9.00 m deep front cross-bridge
export const MEZZANINE_WING_WIDTH = 6.4; // 6.40 m wide side wings
export const MEZZANINE_WEST_INNER_X = MEZZANINE_MIN_X + MEZZANINE_WING_WIDTH; // -16.20 m
export const MEZZANINE_EAST_INNER_X = MEZZANINE_MAX_X - MEZZANINE_WING_WIDTH; // +16.20 m

export const MEZZANINE_SLAB_THICKNESS = 0.24;
export const MEZZANINE_TOP_Y = 6.8;
export const MEZZANINE_UNDERSIDE_Y = MEZZANINE_TOP_Y - MEZZANINE_SLAB_THICKNESS; // 6.56 m
export const MEZZANINE_EYE_Y = MEZZANINE_TOP_Y + 1.75; // 8.55 m
export const MEZZANINE_SEATED_EYE_Y = MEZZANINE_TOP_Y + 1.24; // 8.04 m (seated operator eye level)

export const LIFT_MIN_X = -9.64;
export const LIFT_MAX_X = -7.16;
export const LIFT_CENTER_X = (LIFT_MIN_X + LIFT_MAX_X) * 0.5; // -8.40 m
export const LIFT_MIN_Z = 11.8;
export const LIFT_MAX_Z = 14.28;
export const LIFT_CENTER_Z = (LIFT_MIN_Z + LIFT_MAX_Z) * 0.5; // +13.04 m
