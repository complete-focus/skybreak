// Skybreak Map Configuration & Deterministic Layout Helpers
// Matches WORLD_SIZE = 4400 (x/z span -2200 to +2200)

export const WORLD_SIZE = 4400;
export const WORLD_HALF = WORLD_SIZE / 2;

export const MAPS = {
  mountain: {
    name: 'Alpine Peaks',
    desc: 'Crisp daytime valleys, jagged snow peaks, dense pine forests, and a mountain lake.',
    biome: 'alpine',
    runway: 'airfield',
    weather: 'clear',
    propStyle: 'pines',
    hasWater: true,
    waterLevel: 0,
    surfaceType: 'water',
    sky: 0x38bdf8,
    skyTop: 0x0c4a6e,
    skyHorizon: 0xbae6fd,
    fog: 0xbae6fd,
    fogNear: 700,
    fogFar: 4200,
    groundLow: 0x2f6f3b,
    groundMid: 0x64748b,
    groundHigh: 0xf8fafc,
    water: 0x0284c7,
    tree: 0x14532d,
    sunColor: 0xfffbeb,
    sunIntensity: 1.55,
    sunPos: [900, 1200, 650],
    hemiSky: 0xbae6fd,
    hemiGround: 0x365314,
    hemiIntensity: 0.78,
    ambientColor: 0xffffff,
    ambientIntensity: 0.38,
    heightScale: 1.25,

    world: {
      size: WORLD_SIZE,
      ceilingY: 980,
      minSafeAlt: 22,
      softBorderRadius: 1750,
      hardBorderRadius: 2100
    },
    terrain: {
      mode: 'alpine',
      baseHeight: -10,
      amplitude: 230,
      noiseScale: 0.00085,
      ridgeScale: 0.00145,
      ridgeWeight: 0.62,
      rimStart: 1480,
      rimEnd: 2160,
      rimHeight: 215,
      runwayFlatten: true,
      lakeBasin: { x: -490, z: -60, rx: 320, rz: 430, depth: -18, feather: 130 },
      ridgeChains: [
        { z: -860, width: 300, height: 155, gapX: 0, gapWidth: 460 },
        { z: 860, width: 300, height: 165, gapX: 0, gapWidth: 460 }
      ]
    },
    runwayLayout: {
      type: 'airfield',
      x: 0,
      y: 12,
      z: 0,
      length: 460,
      width: 34,
      headingDeg: 0,
      approachClearance: 360,
      hasHangars: true,
      hasTower: true,
      lightsColor: 0xfef3c7,
      strobeColor: 0xf59e0b
    },
    spawns: {
      blue: [
        { x: 0, y: 85, z: -480, headingDeg: 0 },
        { x: -110, y: 95, z: -560, headingDeg: 0 },
        { x: 110, y: 95, z: -560, headingDeg: 0 }
      ],
      red: [
        { x: 0, y: 125, z: 680, headingDeg: 180 },
        { x: -120, y: 135, z: 760, headingDeg: 180 },
        { x: 120, y: 135, z: 760, headingDeg: 180 }
      ],
      resupplyRings: [
        { x: -480, y: 130, z: -120 },
        { x: 470, y: 160, z: 240 },
        { x: 0, y: 145, z: -780 }
      ]
    },
    landmarks: [
      { id: 'glacial_lake', type: 'lake_basin', x: -490, y: 0, z: -60, rx: 320, rz: 430, color: 0x0284c7 },
      { id: 'north_twin_west', type: 'peak', x: -640, y: 0, z: -900, radius: 340, height: 295, color: 0xf8fafc },
      { id: 'north_twin_east', type: 'peak', x: 640, y: 0, z: -870, radius: 310, height: 275, color: 0xf8fafc },
      { id: 'south_twin_west', type: 'peak', x: -610, y: 0, z: 900, radius: 320, height: 285, color: 0xf8fafc },
      { id: 'south_twin_east', type: 'peak', x: 650, y: 0, z: 880, radius: 350, height: 310, color: 0xf8fafc },
      { id: 'radar_outpost', type: 'outpost', x: 390, y: 58, z: -380, radius: 46, height: 32, color: 0x64748b }
    ],
    corridors: [
      {
        id: 'valley_floor',
        name: 'Central Valley',
        start: [0, 85, -1350],
        end: [0, 85, 1350],
        width: 360,
        floorY: 16,
        ceilingY: 220,
        purpose: 'main_runway_approach'
      },
      {
        id: 'lake_skim',
        name: 'Glacial Lake Trench',
        start: [-490, 38, -680],
        end: [-490, 38, 620],
        width: 240,
        floorY: 6,
        ceilingY: 110,
        purpose: 'low_altitude_evasion'
      },
      {
        id: 'east_pass',
        name: 'East Alpine Pass',
        start: [360, 120, -1100],
        end: [480, 120, 1100],
        width: 210,
        floorY: 45,
        ceilingY: 200,
        purpose: 'flanking_route'
      }
    ],
    propZones: {
      style: 'pines',
      count: { low: 180, medium: 360, high: 560 },
      minDist: 170,
      maxDist: 1650,
      minY: 5,
      maxY: 118,
      scaleRange: [0.75, 1.85],
      colors: [0x14532d, 0x166534, 0x1e4620],
      exclusions: [
        { type: 'circle', x: -490, z: -60, radius: 340 },
        { type: 'circle', x: 390, z: -380, radius: 68 }
      ]
    },
    atmosphere: {
      fogType: 'exp2',
      fogDensity: 0.00028,
      waterOpacity: 0.88,
      waterRoughness: 0.14,
      waterMetalness: 0.42,
      cloudHeightRange: [340, 620],
      cloudDensity: 1.0,
      precipitation: null
    },
    boundaries: {
      minAltitude: 6,
      maxAltitude: 980,
      surfaceHazard: 'water',
      hazardDamagePerSec: 100,
      borderRadius: 1950,
      borderTurnbackRadius: 1760
    }
  },

  desert: {
    name: 'Red Mesa Canyon',
    desc: 'Bone-dry sandstone floor, sheer flat-topped mesas, narrow canyon gaps, and amber dust.',
    biome: 'mesa',
    runway: 'dirtstrip',
    weather: 'dust',
    propStyle: 'canyon_rocks',
    hasWater: false,
    waterLevel: -999,
    surfaceType: 'dry',
    sky: 0x60a5fa,
    skyTop: 0x1d4ed8,
    skyHorizon: 0xfcd34d,
    fog: 0xe6b97a,
    fogNear: 520,
    fogFar: 3200,
    groundLow: 0xc27b44,
    groundMid: 0x9a3412,
    groundHigh: 0xfde68a,
    water: 0xd9a05b,
    tree: 0x7c2d12,
    sunColor: 0xffedd5,
    sunIntensity: 1.8,
    sunPos: [1100, 950, -500],
    hemiSky: 0xfde68a,
    hemiGround: 0x78350f,
    hemiIntensity: 0.72,
    ambientColor: 0xfef3c7,
    ambientIntensity: 0.42,
    heightScale: 1.35,

    world: {
      size: WORLD_SIZE,
      ceilingY: 940,
      minSafeAlt: 18,
      softBorderRadius: 1750,
      hardBorderRadius: 2100
    },
    terrain: {
      mode: 'mesa',
      baseHeight: 16,
      amplitude: 215,
      noiseScale: 0.00095,
      terraceSteps: 4,
      plateauSharpness: 2.4,
      rimStart: 1520,
      rimEnd: 2160,
      rimHeight: 185,
      runwayFlatten: true,
      canyons: [
        { x: -380, z: 0, halfW: 95, halfL: 1450, headingDeg: 0, floorY: 2, feather: 72 },
        { x: 0, z: 420, halfW: 85, halfL: 1400, headingDeg: 90, floorY: 2, feather: 68 },
        { x: 460, z: -260, halfW: 80, halfL: 1050, headingDeg: 28, floorY: 4, feather: 64 }
      ]
    },
    runwayLayout: {
      type: 'dirtstrip',
      x: 0,
      y: 42,
      z: 0,
      length: 460,
      width: 34,
      headingDeg: 0,
      approachClearance: 320,
      hasHangars: true,
      hasTower: true,
      lightsColor: 0xfde68a,
      strobeColor: 0xf97316
    },
    spawns: {
      blue: [
        { x: 0, y: 110, z: -460, headingDeg: 0 },
        { x: -115, y: 120, z: -530, headingDeg: 0 },
        { x: 115, y: 120, z: -530, headingDeg: 0 }
      ],
      red: [
        { x: 0, y: 135, z: 740, headingDeg: 180 },
        { x: -125, y: 145, z: 820, headingDeg: 180 },
        { x: 125, y: 145, z: 820, headingDeg: 180 }
      ],
      resupplyRings: [
        { x: -380, y: 72, z: -320 },
        { x: 460, y: 88, z: -220 },
        { x: 180, y: 105, z: 420 }
      ]
    },
    landmarks: [
      { id: 'mesa_nw', type: 'mesa', x: -780, y: 16, z: -640, topRadius: 195, bottomRadius: 270, height: 180, color: 0x9a3412 },
      { id: 'mesa_ne', type: 'mesa', x: 760, y: 16, z: -620, topRadius: 220, bottomRadius: 300, height: 195, color: 0xb45309 },
      { id: 'mesa_sw', type: 'mesa', x: -760, y: 16, z: 820, topRadius: 175, bottomRadius: 245, height: 165, color: 0x9a3412 },
      { id: 'mesa_se', type: 'mesa', x: 740, y: 16, z: 790, topRadius: 210, bottomRadius: 295, height: 175, color: 0xc2410c },
      { id: 'canyon_arch_west', type: 'rock_arch', x: -380, y: 2, z: 120, span: 155, height: 92, thickness: 28, rotationY: 0, color: 0xb45309 },
      { id: 'canyon_arch_south', type: 'rock_arch', x: 240, y: 2, z: 420, span: 140, height: 84, thickness: 26, rotationY: Math.PI / 2, color: 0x9a3412 },
      { id: 'spire_cluster_east', type: 'spire', x: 560, y: 16, z: 80, radius: 34, height: 142, color: 0x7c2d12 }
    ],
    corridors: [
      {
        id: 'west_canyon',
        name: 'West Red Trench',
        start: [-380, 46, -1250],
        end: [-380, 46, 1250],
        width: 150,
        floorY: 4,
        ceilingY: 115,
        purpose: 'missile_break_trench'
      },
      {
        id: 'south_cross_cut',
        name: 'South Cross-Cut',
        start: [-1200, 48, 420],
        end: [1200, 48, 420],
        width: 138,
        floorY: 4,
        ceilingY: 110,
        purpose: 'missile_break_trench'
      },
      {
        id: 'east_gorge',
        name: 'Sunburst Gorge',
        start: [-40, 56, -1100],
        end: [900, 56, 620],
        width: 128,
        floorY: 6,
        ceilingY: 120,
        purpose: 'slalom_run'
      }
    ],
    propZones: {
      style: 'canyon_rocks',
      count: { low: 90, medium: 170, high: 280 },
      minDist: 200,
      maxDist: 1680,
      minY: 2,
      maxY: 140,
      scaleRange: [0.9, 2.6],
      colors: [0x9a3412, 0x7c2d12, 0xc27b44],
      exclusions: [
        { type: 'rect', x: -380, z: 0, halfW: 65, halfL: 1400 },
        { type: 'rect', x: 0, z: 420, halfW: 1300, halfL: 60 }
      ]
    },
    atmosphere: {
      fogType: 'exp2',
      fogDensity: 0.00042,
      waterOpacity: 0,
      waterRoughness: 1.0,
      waterMetalness: 0,
      cloudHeightRange: [440, 700],
      cloudDensity: 0.45,
      precipitation: 'dust'
    },
    boundaries: {
      minAltitude: 4,
      maxAltitude: 940,
      surfaceHazard: 'dry',
      hazardDamagePerSec: 100,
      borderRadius: 1950,
      borderTurnbackRadius: 1760
    }
  },

  archipelago: {
    name: 'Tropical Atoll',
    desc: 'Wide turquoise ocean, scattered volcanic ring islands, coral sandbars, and a carrier deck.',
    biome: 'atoll',
    runway: 'carrier',
    weather: 'clear',
    propStyle: 'palms',
    hasWater: true,
    waterLevel: 0,
    surfaceType: 'water',
    sky: 0x0ea5e9,
    skyTop: 0x0369a1,
    skyHorizon: 0xa5f3fc,
    fog: 0xbef2f7,
    fogNear: 900,
    fogFar: 4600,
    groundLow: 0xfde08d,
    groundMid: 0x16a34a,
    groundHigh: 0x475569,
    water: 0x0284a3,
    tree: 0x15803d,
    sunColor: 0xffffff,
    sunIntensity: 1.7,
    sunPos: [300, 1600, 400],
    hemiSky: 0xe0f2fe,
    hemiGround: 0x0e7490,
    hemiIntensity: 0.85,
    ambientColor: 0xe0f2fe,
    ambientIntensity: 0.4,
    heightScale: 0.85,

    world: {
      size: WORLD_SIZE,
      ceilingY: 1020,
      minSafeAlt: 16,
      softBorderRadius: 1800,
      hardBorderRadius: 2120
    },
    terrain: {
      mode: 'atoll',
      baseHeight: -20,
      amplitude: 165,
      noiseScale: 0.001,
      runwayFlatten: false,
      lagoonRadius: 430,
      reefRadius: 1040,
      reefWidth: 230,
      reefHeight: 24,
      reefGapsDeg: [0, 90, 180, 270],
      reefGapWidthDeg: 28,
      islands: [
        { x: 0, z: -720, radius: 265, height: 158 },
        { x: 640, z: 420, radius: 290, height: 175 },
        { x: -640, z: 420, radius: 250, height: 146 },
        { x: -940, z: -560, radius: 145, height: 18 },
        { x: 980, z: -480, radius: 160, height: 22 }
      ]
    },
    runwayLayout: {
      type: 'carrier',
      x: 0,
      y: 14,
      z: 0,
      length: 420,
      width: 44,
      headingDeg: 0,
      approachClearance: 460,
      carrierDeck: true,
      hasHangars: false,
      hasTower: false,
      lightsColor: 0xfffbeb,
      strobeColor: 0x38bdf8
    },
    spawns: {
      blue: [
        { x: 0, y: 78, z: -380, headingDeg: 0 },
        { x: -120, y: 88, z: -450, headingDeg: 0 },
        { x: 120, y: 88, z: -450, headingDeg: 0 }
      ],
      red: [
        { x: 0, y: 118, z: 860, headingDeg: 180 },
        { x: -140, y: 128, z: 940, headingDeg: 180 },
        { x: 140, y: 128, z: 940, headingDeg: 180 }
      ],
      resupplyRings: [
        { x: 0, y: 175, z: -720 },
        { x: 640, y: 145, z: 420 },
        { x: -640, y: 145, z: 420 }
      ]
    },
    landmarks: [
      { id: 'flagship_carrier', type: 'carrier', x: 0, y: 0, z: 0, length: 420, width: 64, deckY: 14, headingDeg: 0, color: 0x475569 },
      { id: 'north_volcano', type: 'volcanic_isle', x: 0, y: 0, z: -720, radius: 265, height: 158, color: 0x16a34a },
      { id: 'se_volcano', type: 'volcanic_isle', x: 640, y: 0, z: 420, radius: 290, height: 175, color: 0x15803d },
      { id: 'sw_volcano', type: 'volcanic_isle', x: -640, y: 0, z: 420, radius: 250, height: 146, color: 0x16a34a },
      { id: 'coral_sandbar_w', type: 'sandbar', x: -340, y: 0, z: -180, rx: 145, rz: 48, height: 4, color: 0xfde08d },
      { id: 'coral_sandbar_e', type: 'sandbar', x: 360, y: 0, z: -110, rx: 125, rz: 42, height: 4, color: 0xfde08d }
    ],
    corridors: [
      {
        id: 'carrier_lane',
        name: 'Central Carrier Channel',
        start: [0, 58, -1400],
        end: [0, 58, 1400],
        width: 310,
        floorY: 8,
        ceilingY: 220,
        purpose: 'main_runway_approach'
      },
      {
        id: 'lagoon_ring',
        name: 'Atoll Lagoon Ring',
        start: [-430, 42, 0],
        end: [430, 42, 0],
        width: 240,
        floorY: 8,
        ceilingY: 160,
        purpose: 'turning_arena'
      },
      {
        id: 'reef_gap_east',
        name: 'East Reef Gate',
        start: [260, 48, 0],
        end: [1420, 48, 0],
        width: 260,
        floorY: 8,
        ceilingY: 180,
        purpose: 'flanking_route'
      }
    ],
    propZones: {
      style: 'palms',
      count: { low: 140, medium: 260, high: 420 },
      minDist: 230,
      maxDist: 1580,
      minY: 2.5,
      maxY: 62,
      scaleRange: [0.85, 1.55],
      colors: [0x15803d, 0x16a34a, 0x22c55e],
      exclusions: [
        { type: 'rect', x: 0, z: 0, halfW: 110, halfL: 340 }
      ]
    },
    atmosphere: {
      fogType: 'exp2',
      fogDensity: 0.00022,
      waterOpacity: 0.84,
      waterRoughness: 0.12,
      waterMetalness: 0.35,
      cloudHeightRange: [360, 680],
      cloudDensity: 1.15,
      precipitation: null
    },
    boundaries: {
      minAltitude: 5,
      maxAltitude: 1020,
      surfaceHazard: 'water',
      hazardDamagePerSec: 100,
      borderRadius: 1980,
      borderTurnbackRadius: 1800
    }
  },

  volcano: {
    name: 'Magma Caldera',
    desc: 'Dark ember twilight, ringed crater cliffs, glowing molten lava sea, and falling ash.',
    biome: 'caldera',
    runway: 'obsidian',
    weather: 'ash',
    propStyle: 'basalt_spires',
    hasWater: true,
    waterLevel: 0,
    surfaceType: 'lava',
    sky: 0x271717,
    skyTop: 0x120a0d,
    skyHorizon: 0xb45309,
    fog: 0x7c2d12,
    fogNear: 420,
    fogFar: 2900,
    groundLow: 0x292524,
    groundMid: 0x1c1917,
    groundHigh: 0xea580c,
    water: 0xff4500,
    tree: 0x44403c,
    sunColor: 0xfb923c,
    sunIntensity: 1.35,
    sunPos: [-900, 420, -700],
    hemiSky: 0xf97316,
    hemiGround: 0x450a0a,
    hemiIntensity: 0.65,
    ambientColor: 0xfdba74,
    ambientIntensity: 0.34,
    heightScale: 1.55,

    world: {
      size: WORLD_SIZE,
      ceilingY: 940,
      minSafeAlt: 24,
      softBorderRadius: 1700,
      hardBorderRadius: 2080
    },
    terrain: {
      mode: 'caldera',
      baseHeight: -14,
      amplitude: 270,
      noiseScale: 0.001,
      craterRadius: 1260,
      craterWidth: 340,
      craterHeight: 265,
      centralSpire: { x: 0, z: -120, radius: 225, height: 225 },
      runwayFlatten: true,
      ridgeShelf: { x: 0, z: 740, halfW: 320, halfL: 95, targetY: 26, feather: 120 }
    },
    runwayLayout: {
      type: 'obsidian',
      x: 0,
      y: 26,
      z: 740,
      length: 440,
      width: 34,
      headingDeg: 90,
      approachClearance: 320,
      hasHangars: false,
      hasTower: true,
      lightsColor: 0xfdba74,
      strobeColor: 0xff4500
    },
    spawns: {
      blue: [
        { x: -340, y: 115, z: 740, headingDeg: 90 },
        { x: -420, y: 125, z: 640, headingDeg: 90 },
        { x: -420, y: 125, z: 840, headingDeg: 90 }
      ],
      red: [
        { x: 0, y: 145, z: -780, headingDeg: 0 },
        { x: -135, y: 155, z: -840, headingDeg: 0 },
        { x: 135, y: 155, z: -840, headingDeg: 0 }
      ],
      resupplyRings: [
        { x: -560, y: 95, z: -120 },
        { x: 560, y: 115, z: -120 },
        { x: 0, y: 270, z: -120 }
      ]
    },
    landmarks: [
      { id: 'obsidian_spire', type: 'obsidian_spire', x: 0, y: -10, z: -120, radius: 195, height: 235, color: 0x1c1917 },
      { id: 'basalt_pillar_nw', type: 'basalt_pillar', x: -580, y: -8, z: -420, radius: 46, height: 158, color: 0x292524 },
      { id: 'basalt_pillar_ne', type: 'basalt_pillar', x: 590, y: -8, z: -390, radius: 52, height: 172, color: 0x292524 },
      { id: 'basalt_pillar_sw', type: 'basalt_pillar', x: -620, y: -8, z: 220, radius: 44, height: 144, color: 0x44403c },
      { id: 'basalt_pillar_se', type: 'basalt_pillar', x: 610, y: -8, z: 250, radius: 48, height: 155, color: 0x44403c },
      { id: 'crater_arch_north', type: 'lava_vent', x: 0, y: 0, z: -980, radius: 95, height: 65, color: 0xea580c }
    ],
    corridors: [
      {
        id: 'caldera_west_ring',
        name: 'West Magma Channel',
        start: [-360, 72, 540],
        end: [-360, 72, -880],
        width: 240,
        floorY: 16,
        ceilingY: 190,
        purpose: 'cover_slalom'
      },
      {
        id: 'caldera_east_ring',
        name: 'East Magma Channel',
        start: [360, 72, 540],
        end: [360, 72, -880],
        width: 240,
        floorY: 16,
        ceilingY: 190,
        purpose: 'cover_slalom'
      },
      {
        id: 'spire_high_overpass',
        name: 'Obsidian Overpass',
        start: [0, 265, -760],
        end: [0, 265, 580],
        width: 280,
        floorY: 235,
        ceilingY: 520,
        purpose: 'high_altitude_split'
      }
    ],
    propZones: {
      style: 'basalt_spires',
      count: { low: 70, medium: 140, high: 230 },
      minDist: 280,
      maxDist: 1420,
      minY: -6,
      maxY: 120,
      scaleRange: [1.0, 2.8],
      colors: [0x292524, 0x1c1917, 0x44403c],
      exclusions: [
        { type: 'circle', x: 0, z: -120, radius: 240 },
        { type: 'rect', x: 0, z: 740, halfW: 360, halfL: 130 }
      ]
    },
    atmosphere: {
      fogType: 'exp2',
      fogDensity: 0.00048,
      waterOpacity: 0.96,
      waterRoughness: 0.35,
      waterMetalness: 0.15,
      lavaGlow: true,
      cloudHeightRange: [410, 660],
      cloudDensity: 0.65,
      precipitation: 'ash'
    },
    boundaries: {
      minAltitude: 10,
      maxAltitude: 940,
      surfaceHazard: 'lava',
      hazardDamagePerSec: 120,
      borderRadius: 1900,
      borderTurnbackRadius: 1700
    }
  },

  tundra: {
    name: 'Polar Aurora',
    desc: 'Arctic twilight beneath aurora bands, frozen sea ice, towering glaciers, and snowfall.',
    biome: 'glacier',
    runway: 'icestrip',
    weather: 'snow',
    propStyle: 'icebergs',
    hasWater: true,
    waterLevel: 0,
    surfaceType: 'ice',
    sky: 0x0f172a,
    skyTop: 0x040b18,
    skyHorizon: 0x1e3a5f,
    fog: 0x1e293b,
    fogNear: 550,
    fogFar: 3400,
    groundLow: 0xcbd5e1,
    groundMid: 0x38bdf8,
    groundHigh: 0xf8fafc,
    water: 0x1e3a5f,
    tree: 0x0e7490,
    sunColor: 0x67e8f9,
    sunIntensity: 1.05,
    sunPos: [-600, 380, 900],
    hemiSky: 0x34d399,
    hemiGround: 0x1e3a8a,
    hemiIntensity: 0.72,
    ambientColor: 0xbae6fd,
    ambientIntensity: 0.42,
    heightScale: 1.1,

    world: {
      size: WORLD_SIZE,
      ceilingY: 960,
      minSafeAlt: 18,
      softBorderRadius: 1750,
      hardBorderRadius: 2100
    },
    terrain: {
      mode: 'glacier',
      baseHeight: 2,
      amplitude: 195,
      noiseScale: 0.0008,
      fjordBasin: { x: 0, z: -120, rx: 480, rz: 660, depth: -10, feather: 140 },
      coastalStart: 960,
      coastalEnd: 1780,
      coastalHeight: 190,
      runwayFlatten: true
    },
    runwayLayout: {
      type: 'icestrip',
      x: 0,
      y: 8,
      z: 660,
      length: 520,
      width: 36,
      headingDeg: 90,
      approachClearance: 360,
      hasHangars: true,
      hasTower: true,
      lightsColor: 0x67e8f9,
      strobeColor: 0x34d399
    },
    spawns: {
      blue: [
        { x: -380, y: 88, z: 660, headingDeg: 90 },
        { x: -460, y: 98, z: 560, headingDeg: 90 },
        { x: -460, y: 98, z: 760, headingDeg: 90 }
      ],
      red: [
        { x: 0, y: 122, z: -860, headingDeg: 0 },
        { x: -135, y: 132, z: -940, headingDeg: 0 },
        { x: 135, y: 132, z: -940, headingDeg: 0 }
      ],
      resupplyRings: [
        { x: 0, y: 108, z: -120 },
        { x: -580, y: 118, z: -260 },
        { x: 580, y: 124, z: 120 }
      ]
    },
    landmarks: [
      { id: 'research_fjord', type: 'fjord_basin', x: 0, y: 0, z: -120, rx: 480, rz: 660, color: 0x1e3a5f },
      { id: 'iceberg_alpha', type: 'table_iceberg', x: -240, y: 0, z: -320, width: 120, depth: 95, height: 68, color: 0xe0f2fe },
      { id: 'iceberg_beta', type: 'table_iceberg', x: 250, y: 0, z: -40, height: 82, width: 135, depth: 110, color: 0xbae6fd },
      { id: 'iceberg_gamma', type: 'table_iceberg', x: -180, y: 0, z: 220, width: 110, depth: 90, height: 58, color: 0xf8fafc },
      { id: 'glacier_wall_west', type: 'glacier', x: -1080, y: 0, z: -160, radius: 340, height: 215, color: 0x38bdf8 },
      { id: 'glacier_wall_east', type: 'glacier', x: 1090, y: 0, z: -80, radius: 360, height: 228, color: 0xbae6fd },
      { id: 'arctic_station', type: 'outpost', x: 430, y: 10, z: 540, radius: 52, height: 22, color: 0x0e7490 }
    ],
    corridors: [
      {
        id: 'fjord_slalom',
        name: 'Iceberg Slalom',
        start: [0, 44, -840],
        end: [0, 44, 460],
        width: 240,
        floorY: 6,
        ceilingY: 120,
        purpose: 'cover_slalom'
      },
      {
        id: 'packed_ice_approach',
        name: 'Southern Ice Corridor',
        start: [-1300, 72, 660],
        end: [1300, 72, 660],
        width: 340,
        floorY: 14,
        ceilingY: 220,
        purpose: 'main_runway_approach'
      }
    ],
    propZones: {
      style: 'icebergs',
      count: { low: 70, medium: 130, high: 220 },
      minDist: 210,
      maxDist: 1620,
      minY: -4,
      maxY: 65,
      scaleRange: [0.85, 2.2],
      colors: [0xe0f2fe, 0xbae6fd, 0x38bdf8],
      exclusions: [
        { type: 'rect', x: 0, z: 660, halfW: 410, halfL: 125 },
        { type: 'circle', x: 430, z: 540, radius: 85 }
      ]
    },
    atmosphere: {
      fogType: 'exp2',
      fogDensity: 0.00038,
      waterOpacity: 0.9,
      waterRoughness: 0.22,
      waterMetalness: 0.48,
      aurora: true,
      cloudHeightRange: [380, 680],
      cloudDensity: 0.6,
      precipitation: 'snow'
    },
    boundaries: {
      minAltitude: 5,
      maxAltitude: 960,
      surfaceHazard: 'ice',
      hazardDamagePerSec: 100,
      borderRadius: 1950,
      borderTurnbackRadius: 1760
    }
  },

  skyline: {
    name: 'Midnight Skyline',
    desc: 'Dense neon-lit skyscraper grid, urban canyon corridors, and an elevated rooftop runway.',
    biome: 'city',
    runway: 'rooftop',
    weather: 'neon',
    propStyle: 'skyscrapers',
    hasWater: false,
    waterLevel: -999,
    surfaceType: 'asphalt',
    sky: 0x0b1021,
    skyTop: 0x040610,
    skyHorizon: 0x312e81,
    fog: 0x171a38,
    fogNear: 480,
    fogFar: 3000,
    groundLow: 0x1f2937,
    groundMid: 0x334155,
    groundHigh: 0x38bdf8,
    water: 0x0f172a,
    tree: 0x0ea5e9,
    sunColor: 0x93c5fd,
    sunIntensity: 0.95,
    sunPos: [400, 900, -800],
    hemiSky: 0x6366f1,
    hemiGround: 0x0f172a,
    hemiIntensity: 0.7,
    ambientColor: 0xcbd5e1,
    ambientIntensity: 0.36,
    heightScale: 0.0,

    world: {
      size: WORLD_SIZE,
      ceilingY: 960,
      minSafeAlt: 20,
      softBorderRadius: 1720,
      hardBorderRadius: 2080
    },
    terrain: {
      mode: 'flat',
      baseHeight: 0,
      amplitude: 0,
      runwayFlatten: false
    },
    runwayLayout: {
      type: 'rooftop',
      x: 0,
      y: 68,
      z: 0,
      length: 440,
      width: 42,
      headingDeg: 0,
      approachClearance: 360,
      hasHangars: false,
      hasTower: false,
      lightsColor: 0x38bdf8,
      strobeColor: 0xa855f7
    },
    spawns: {
      blue: [
        { x: 0, y: 128, z: -460, headingDeg: 0 },
        { x: -120, y: 138, z: -520, headingDeg: 0 },
        { x: 120, y: 138, z: -520, headingDeg: 0 }
      ],
      red: [
        { x: 0, y: 165, z: 760, headingDeg: 180 },
        { x: -135, y: 175, z: 820, headingDeg: 180 },
        { x: 135, y: 175, z: 820, headingDeg: 180 }
      ],
      resupplyRings: [
        { x: -360, y: 112, z: -360 },
        { x: 360, y: 112, z: 360 },
        { x: 0, y: 158, z: -720 }
      ]
    },
    landmarks: [
      { id: 'rooftop_hub', type: 'rooftop_deck', x: 0, y: 0, z: 0, width: 78, length: 460, height: 68, color: 0x1f2937 },
      { id: 'plaza_nw', type: 'plaza', x: -360, y: 0, z: -360, radius: 155, color: 0x0f172a },
      { id: 'plaza_se', type: 'plaza', x: 360, y: 0, z: 360, radius: 155, color: 0x0f172a },
      { id: 'core_spire_w', type: 'skyscraper', x: -240, y: 0, z: 240, width: 72, depth: 72, height: 255, color: 0x1e293b, accent: 0x38bdf8 },
      { id: 'core_spire_e', type: 'skyscraper', x: 240, y: 0, z: -240, width: 76, depth: 76, height: 270, color: 0x1e293b, accent: 0x818cf8 },
      { id: 'twin_nexus_n', type: 'skyscraper', x: 240, y: 0, z: -600, width: 68, depth: 68, height: 220, color: 0x334155, accent: 0x0ea5e9 },
      { id: 'twin_nexus_s', type: 'skyscraper', x: -240, y: 0, z: 600, width: 68, depth: 68, height: 230, color: 0x334155, accent: 0xa855f7 }
    ],
    corridors: [
      {
        id: 'central_avenue',
        name: 'Central Rooftop Avenue',
        start: [0, 120, -1450],
        end: [0, 120, 1450],
        width: 170,
        floorY: 74,
        ceilingY: 320,
        purpose: 'main_runway_approach'
      },
      {
        id: 'cross_avenue_north',
        name: 'North Neon Canyon',
        start: [-1350, 82, -360],
        end: [1350, 82, -360],
        width: 132,
        floorY: 16,
        ceilingY: 190,
        purpose: 'missile_break_trench'
      },
      {
        id: 'cross_avenue_south',
        name: 'South Neon Canyon',
        start: [-1350, 82, 360],
        end: [1350, 82, 360],
        width: 132,
        floorY: 16,
        ceilingY: 190,
        purpose: 'missile_break_trench'
      }
    ],
    propZones: {
      style: 'skyscrapers',
      layout: 'grid',
      gridStep: 240,
      avenueHalfWidth: 52,
      minBlockExtent: 260,
      maxBlockExtent: 1520,
      coreRadius: 720,
      coreHeightRange: [135, 255],
      outerHeightRange: [65, 145],
      count: { low: 70, medium: 120, high: 175 },
      colors: [0x1f2937, 0x334155, 0x1e293b],
      neonColors: [0x38bdf8, 0x6366f1, 0x0ea5e9, 0xa855f7],
      exclusions: [
        { type: 'rect', x: 0, z: 0, halfW: 96, halfL: 1500 },
        { type: 'rect', x: 0, z: -360, halfW: 1500, halfL: 66 },
        { type: 'rect', x: 0, z: 360, halfW: 1500, halfL: 66 },
        { type: 'circle', x: -360, z: -360, radius: 175 },
        { type: 'circle', x: 360, z: 360, radius: 175 }
      ]
    },
    atmosphere: {
      fogType: 'exp2',
      fogDensity: 0.00044,
      waterOpacity: 0,
      waterRoughness: 1.0,
      waterMetalness: 0,
      cloudHeightRange: [440, 740],
      cloudDensity: 0.4,
      precipitation: 'neon'
    },
    boundaries: {
      minAltitude: 6,
      maxAltitude: 960,
      surfaceHazard: 'asphalt',
      hazardDamagePerSec: 100,
      borderRadius: 1920,
      borderTurnbackRadius: 1720
    }
  },

  ocean: {
    name: 'Storm Fleet',
    desc: 'Heavy overcast rainstorm over dark choppy seas, naval destroyers, oil rigs, and a carrier.',
    biome: 'storm_sea',
    runway: 'carrier',
    weather: 'rain',
    propStyle: 'fleet',
    hasWater: true,
    waterLevel: 0,
    surfaceType: 'storm_water',
    sky: 0x334155,
    skyTop: 0x0f172a,
    skyHorizon: 0x64748b,
    fog: 0x475569,
    fogNear: 380,
    fogFar: 2600,
    groundLow: 0x1e293b,
    groundMid: 0x334155,
    groundHigh: 0x94a3b8,
    water: 0x0b2538,
    tree: 0x475569,
    sunColor: 0xcbd5e1,
    sunIntensity: 0.9,
    sunPos: [200, 800, 600],
    hemiSky: 0x94a3b8,
    hemiGround: 0x0f172a,
    hemiIntensity: 0.75,
    ambientColor: 0x94a3b8,
    ambientIntensity: 0.38,
    heightScale: 0.25,

    world: {
      size: WORLD_SIZE,
      ceilingY: 960,
      minSafeAlt: 18,
      softBorderRadius: 1760,
      hardBorderRadius: 2100
    },
    terrain: {
      mode: 'ocean_floor',
      baseHeight: -22,
      amplitude: 6,
      runwayFlatten: false
    },
    runwayLayout: {
      type: 'carrier',
      x: 0,
      y: 16,
      z: 0,
      length: 440,
      width: 46,
      headingDeg: 0,
      approachClearance: 480,
      carrierDeck: true,
      hasHangars: false,
      hasTower: false,
      lightsColor: 0xfef3c7,
      strobeColor: 0xef4444
    },
    spawns: {
      blue: [
        { x: 0, y: 86, z: -420, headingDeg: 0 },
        { x: -140, y: 96, z: -480, headingDeg: 0 },
        { x: 140, y: 96, z: -480, headingDeg: 0 }
      ],
      red: [
        { x: 0, y: 122, z: 820, headingDeg: 180 },
        { x: -155, y: 132, z: 900, headingDeg: 180 },
        { x: 155, y: 132, z: 900, headingDeg: 180 }
      ],
      resupplyRings: [
        { x: -460, y: 98, z: -180 },
        { x: 460, y: 98, z: 180 },
        { x: 0, y: 140, z: -860 }
      ]
    },
    landmarks: [
      { id: 'storm_carrier', type: 'carrier', x: 0, y: 0, z: 0, length: 440, width: 66, deckY: 16, headingDeg: 0, color: 0x334155 },
      { id: 'destroyer_w1', type: 'destroyer', x: -340, y: 0, z: -260, length: 165, width: 24, height: 34, headingDeg: 0, color: 0x475569 },
      { id: 'destroyer_w2', type: 'destroyer', x: -380, y: 0, z: 310, length: 165, width: 24, height: 34, headingDeg: 6, color: 0x475569 },
      { id: 'destroyer_e1', type: 'destroyer', x: 350, y: 0, z: -220, length: 165, width: 24, height: 34, headingDeg: -4, color: 0x475569 },
      { id: 'destroyer_e2', type: 'destroyer', x: 370, y: 0, z: 340, length: 165, width: 24, height: 34, headingDeg: 0, color: 0x475569 },
      { id: 'rig_nw', type: 'oil_rig', x: -960, y: 0, z: -720, width: 92, height: 142, color: 0x64748b },
      { id: 'rig_ne', type: 'oil_rig', x: 960, y: 0, z: -700, width: 92, height: 148, color: 0x64748b },
      { id: 'rig_sw', type: 'oil_rig', x: -940, y: 0, z: 740, width: 92, height: 136, color: 0x64748b },
      { id: 'rig_se', type: 'oil_rig', x: 940, y: 0, z: 760, width: 92, height: 145, color: 0x64748b }
    ],
    corridors: [
      {
        id: 'battle_group_center',
        name: 'Carrier Strike Lane',
        start: [0, 56, -1450],
        end: [0, 56, 1450],
        width: 280,
        floorY: 10,
        ceilingY: 220,
        purpose: 'main_runway_approach'
      },
      {
        id: 'west_destroyer_lane',
        name: 'Port Escort Lane',
        start: [-620, 48, -1100],
        end: [-620, 48, 1100],
        width: 260,
        floorY: 10,
        ceilingY: 180,
        purpose: 'flanking_route'
      },
      {
        id: 'east_destroyer_lane',
        name: 'Starboard Escort Lane',
        start: [620, 48, -1100],
        end: [620, 48, 1100],
        width: 260,
        floorY: 10,
        ceilingY: 180,
        purpose: 'flanking_route'
      }
    ],
    propZones: {
      style: 'fleet',
      count: { low: 8, medium: 14, high: 20 },
      minDist: 480,
      maxDist: 1550,
      minY: 0,
      maxY: 0,
      scaleRange: [0.9, 1.2],
      colors: [0x334155, 0x475569, 0x1e293b],
      exclusions: [
        { type: 'rect', x: 0, z: 0, halfW: 190, halfL: 480 }
      ]
    },
    atmosphere: {
      fogType: 'exp2',
      fogDensity: 0.00054,
      waterOpacity: 0.94,
      waterRoughness: 0.34,
      waterMetalness: 0.55,
      cloudHeightRange: [280, 540],
      cloudDensity: 1.45,
      precipitation: 'rain'
    },
    boundaries: {
      minAltitude: 6,
      maxAltitude: 960,
      surfaceHazard: 'storm_water',
      hazardDamagePerSec: 100,
      borderRadius: 1960,
      borderTurnbackRadius: 1760
    }
  },

  cloudsea: {
    name: 'Sky Citadel',
    desc: 'Golden sunset above an endless cloud floor, floating rock islands, and a sky-dock runway.',
    biome: 'sky_islands',
    runway: 'skydock',
    weather: 'sunset',
    propStyle: 'floating_isles',
    hasWater: true,
    waterLevel: -45,
    surfaceType: 'clouds',
    sky: 0xfb7185,
    skyTop: 0x4c1d95,
    skyHorizon: 0xfde68a,
    fog: 0xfbcfe8,
    fogNear: 680,
    fogFar: 3800,
    groundLow: 0x78716c,
    groundMid: 0x84cc16,
    groundHigh: 0xfef3c7,
    water: 0xfff7ed,
    tree: 0x65a30d,
    sunColor: 0xfde047,
    sunIntensity: 1.75,
    sunPos: [-1200, 260, -500],
    hemiSky: 0xf9a8d4,
    hemiGround: 0x6d28d9,
    hemiIntensity: 0.85,
    ambientColor: 0xfef3c7,
    ambientIntensity: 0.44,
    heightScale: 1.0,

    world: {
      size: WORLD_SIZE,
      ceilingY: 1040,
      minSafeAlt: -22,
      softBorderRadius: 1780,
      hardBorderRadius: 2120
    },
    terrain: {
      mode: 'cloud_deck',
      baseHeight: -95,
      amplitude: 0,
      cloudDeckY: -45,
      runwayFlatten: false
    },
    runwayLayout: {
      type: 'skydock',
      x: 0,
      y: 36,
      z: 0,
      length: 440,
      width: 40,
      headingDeg: 0,
      approachClearance: 420,
      hasHangars: false,
      hasTower: true,
      lightsColor: 0xfde047,
      strobeColor: 0xfb7185
    },
    spawns: {
      blue: [
        { x: 0, y: 102, z: -440, headingDeg: 0 },
        { x: -130, y: 112, z: -510, headingDeg: 0 },
        { x: 130, y: 112, z: -510, headingDeg: 0 }
      ],
      red: [
        { x: 0, y: 138, z: 760, headingDeg: 180 },
        { x: -140, y: 148, z: 840, headingDeg: 180 },
        { x: 140, y: 148, z: 840, headingDeg: 180 }
      ],
      resupplyRings: [
        { x: -560, y: 92, z: -260 },
        { x: 560, y: 128, z: 260 },
        { x: 0, y: -6, z: 540 }
      ]
    },
    landmarks: [
      { id: 'central_citadel', type: 'floating_isle', x: 0, y: 34, z: 0, radius: 225, thickness: 48, spireDepth: 95, color: 0x84cc16, rockColor: 0x78716c },
      { id: 'isle_nw', type: 'floating_isle', x: -640, y: 68, z: -480, radius: 165, thickness: 42, spireDepth: 115, color: 0x65a30d, rockColor: 0x78716c },
      { id: 'isle_ne', type: 'floating_isle', x: 660, y: 96, z: -440, radius: 150, thickness: 38, spireDepth: 108, color: 0x84cc16, rockColor: 0x78716c },
      { id: 'isle_w', type: 'floating_isle', x: -860, y: 24, z: 180, radius: 145, thickness: 36, spireDepth: 98, color: 0x65a30d, rockColor: 0x78716c },
      { id: 'isle_e', type: 'floating_isle', x: 840, y: 112, z: 160, radius: 170, thickness: 46, spireDepth: 124, color: 0x84cc16, rockColor: 0x78716c },
      { id: 'isle_sw', type: 'floating_isle', x: -520, y: 54, z: 740, radius: 140, thickness: 34, spireDepth: 90, color: 0x65a30d, rockColor: 0x78716c },
      { id: 'isle_se', type: 'floating_isle', x: 540, y: 82, z: 720, radius: 155, thickness: 40, spireDepth: 102, color: 0x84cc16, rockColor: 0x78716c },
      { id: 'high_sanctuary', type: 'floating_isle', x: 0, y: 195, z: -860, radius: 130, thickness: 32, spireDepth: 88, color: 0xfef3c7, rockColor: 0x78716c }
    ],
    corridors: [
      {
        id: 'skydock_lane',
        name: 'Citadel Approach',
        start: [0, 88, -1400],
        end: [0, 88, 1400],
        width: 300,
        floorY: 42,
        ceilingY: 260,
        purpose: 'main_runway_approach'
      },
      {
        id: 'under_spire_dive',
        name: 'Underside Spire Weave',
        start: [-720, -10, -240],
        end: [720, -10, 240],
        width: 240,
        floorY: -36,
        ceilingY: 24,
        purpose: 'low_altitude_evasion'
      }
    ],
    propZones: {
      style: 'floating_isles',
      count: { low: 10, medium: 18, high: 28 },
      minDist: 420,
      maxDist: 1620,
      minY: -10,
      maxY: 220,
      scaleRange: [0.65, 1.35],
      colors: [0x78716c, 0x84cc16, 0x65a30d],
      exclusions: [
        { type: 'rect', x: 0, z: 0, halfW: 160, halfL: 420 }
      ]
    },
    atmosphere: {
      fogType: 'exp2',
      fogDensity: 0.00028,
      waterOpacity: 0.92,
      waterRoughness: 0.96,
      waterMetalness: 0.0,
      cloudHeightRange: [380, 700],
      cloudDensity: 1.25,
      precipitation: null
    },
    boundaries: {
      minAltitude: -40,
      maxAltitude: 1040,
      surfaceHazard: 'clouds',
      hazardDamagePerSec: 65,
      borderRadius: 1960,
      borderTurnbackRadius: 1780
    }
  }
};

export const MAP_ORDER = [
  'mountain',
  'desert',
  'archipelago',
  'volcano',
  'tundra',
  'skyline',
  'ocean',
  'cloudsea'
];

export const PUBLIC_MAP_POOL = [...MAP_ORDER];

export function getMapConfig(mapKey) {
  return MAPS[mapKey] || MAPS.mountain;
}

export function pickRandomMap(excludeKey = null) {
  if (excludeKey && PUBLIC_MAP_POOL.length > 1) {
    const filtered = PUBLIC_MAP_POOL.filter((k) => k !== excludeKey);
    return filtered[Math.floor(Math.random() * filtered.length)];
  }
  return PUBLIC_MAP_POOL[Math.floor(Math.random() * PUBLIC_MAP_POOL.length)];
}

// =========================================================
// PURE-JS GEOMETRY & TERRAIN HELPERS (Client + Worker safe)
// =========================================================

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  if (edge1 === edge0) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function hash2D(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise2D(x, z) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);

  const a = hash2D(xi, zi);
  const b = hash2D(xi + 1, zi);
  const c = hash2D(xi, zi + 1);
  const d = hash2D(xi + 1, zi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

function fbm2D(x, z, octaves = 4) {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise2D(x * freq, z * freq);
    norm += amp;
    freq *= 2.02;
    amp *= 0.5;
  }
  return norm > 0 ? value / norm : 0;
}

function distToOrientedRect(x, z, cx, cz, halfW, halfL, headingDeg = 0) {
  const rad = -(headingDeg * Math.PI) / 180;
  const dx = x - cx;
  const dz = z - cz;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const ox = Math.max(0, Math.abs(lx) - halfW);
  const oz = Math.max(0, Math.abs(lz) - halfL);
  return Math.hypot(ox, oz);
}

export function isInsideNoBuildZone(mapKeyOrConfig, x, z, padding = 0) {
  const m = typeof mapKeyOrConfig === 'string' ? getMapConfig(mapKeyOrConfig) : (mapKeyOrConfig || MAPS.mountain);
  const rw = m.runwayLayout;
  if (rw) {
    const halfW = rw.width * 0.5 + 52 + padding;
    const halfL = rw.length * 0.5 + (rw.approachClearance || 220) * 0.55 + padding;
    if (distToOrientedRect(x, z, rw.x, rw.z, halfW, halfL, rw.headingDeg) <= 0) {
      return true;
    }
  }
  const exclusions = m.propZones?.exclusions || [];
  for (const ex of exclusions) {
    if (ex.type === 'circle') {
      if (Math.hypot(x - ex.x, z - ex.z) < ex.radius + padding) return true;
    } else if (ex.type === 'rect') {
      if (distToOrientedRect(x, z, ex.x, ex.z, ex.halfW + padding, ex.halfL + padding, ex.headingDeg || 0) <= 0) {
        return true;
      }
    }
  }
  return false;
}

export function sampleMapHeight(mapKeyOrConfig, x, z) {
  const m = typeof mapKeyOrConfig === 'string' ? getMapConfig(mapKeyOrConfig) : (mapKeyOrConfig || MAPS.mountain);
  const t = m.terrain || {};
  const mode = t.mode || 'alpine';
  const r = Math.hypot(x, z);

  if (mode === 'flat') return t.baseHeight ?? 0;
  if (mode === 'ocean_floor') {
    return (t.baseHeight ?? -22) + (fbm2D(x * 0.001, z * 0.001, 2) - 0.5) * (t.amplitude ?? 6);
  }
  if (mode === 'cloud_deck') return t.baseHeight ?? -95;

  let h = t.baseHeight ?? 0;

  if (mode === 'alpine') {
    const amp = t.amplitude ?? 230;
    const n1 = fbm2D(x * (t.noiseScale ?? 0.00085) + 12.4, z * (t.noiseScale ?? 0.00085) - 7.1, 4);
    const ridged = 1 - Math.abs(fbm2D(x * (t.ridgeScale ?? 0.00145) - 3.2, z * (t.ridgeScale ?? 0.00145) + 5.7, 3) * 2 - 1);
    h = Math.pow(n1, 1.35) * amp * 0.58 + Math.pow(ridged, 2.1) * amp * (t.ridgeWeight ?? 0.62) - 18;

    for (const chain of (t.ridgeChains || [])) {
      const zBand = 1 - smoothstep(chain.width * 0.3, chain.width, Math.abs(z - chain.z));
      const gapMask = smoothstep(chain.gapWidth * 0.35, chain.gapWidth * 0.72, Math.abs(x - chain.gapX));
      const crest = 0.72 + ridged * 0.45;
      h += zBand * gapMask * chain.height * crest;
    }

    if (t.lakeBasin) {
      const lb = t.lakeBasin;
      const d = Math.hypot((x - lb.x) / lb.rx, (z - lb.z) / lb.rz);
      const lakeBlend = 1 - smoothstep(0.68, 1.15, d);
      h = lerp(h, lb.depth, lakeBlend);
    }

    const rim = smoothstep(t.rimStart ?? 1480, t.rimEnd ?? 2160, r);
    h += rim * (t.rimHeight ?? 215);
  } else if (mode === 'mesa') {
    const amp = t.amplitude ?? 215;
    const n = fbm2D(x * (t.noiseScale ?? 0.00095) + 4.2, z * (t.noiseScale ?? 0.00095) - 9.8, 4);
    const steps = t.terraceSteps ?? 4;
    const stepped = Math.floor(n * steps) / steps;
    const plateau = smoothstep(0.08, 0.24, (n * steps) % 1);
    const mesaVal = lerp(stepped, stepped + 1 / steps, Math.pow(plateau, t.plateauSharpness ?? 2.4));
    h = (t.baseHeight ?? 16) + Math.pow(clamp(mesaVal, 0, 1), 1.35) * amp;

    for (const c of (t.canyons || [])) {
      const d = distToOrientedRect(x, z, c.x, c.z, c.halfW, c.halfL, c.headingDeg || 0);
      const cut = 1 - smoothstep(0, c.feather ?? 70, d);
      h = lerp(h, c.floorY ?? 2, cut);
    }

    const rim = smoothstep(t.rimStart ?? 1520, t.rimEnd ?? 2160, r);
    h += rim * (t.rimHeight ?? 185);
  } else if (mode === 'atoll') {
    const n = fbm2D(x * (t.noiseScale ?? 0.001) + 7.7, z * (t.noiseScale ?? 0.001) + 2.3, 3);
    h = (t.baseHeight ?? -20) + n * 8;

    const ringDist = Math.abs(r - (t.reefRadius ?? 1040));
    let reefMask = 1 - smoothstep((t.reefWidth ?? 230) * 0.25, t.reefWidth ?? 230, ringDist);
    const angleDeg = (Math.atan2(z, x) * 180) / Math.PI;
    for (const gap of (t.reefGapsDeg || [])) {
      let diff = Math.abs(((angleDeg - gap + 540) % 360) - 180);
      reefMask *= smoothstep((t.reefGapWidthDeg ?? 28) * 0.4, t.reefGapWidthDeg ?? 28, diff);
    }
    h = Math.max(h, lerp(-20, (t.reefHeight ?? 24) * (0.55 + n * 0.65), reefMask));

    for (const isl of (t.islands || [])) {
      const d = Math.hypot(x - isl.x, z - isl.z);
      const peak = 1 - smoothstep(0, isl.radius, d);
      const craterDimple = d < isl.radius * 0.28 && isl.height > 80
        ? (1 - d / (isl.radius * 0.28)) * isl.height * 0.22
        : 0;
      const ih = (t.baseHeight ?? -20) + Math.pow(peak, 1.35) * (isl.height + 20) * (0.88 + n * 0.25) - craterDimple;
      h = Math.max(h, ih);
    }
  } else if (mode === 'caldera') {
    const n = fbm2D(x * (t.noiseScale ?? 0.001) - 5.1, z * (t.noiseScale ?? 0.001) + 8.6, 4);
    const ridged = 1 - Math.abs(fbm2D(x * 0.0016 + 1.4, z * 0.0016 - 4.2, 3) * 2 - 1);
    h = (t.baseHeight ?? -14) + n * 10;

    const rimDist = Math.abs(r - (t.craterRadius ?? 1260));
    const rimBand = 1 - smoothstep((t.craterWidth ?? 340) * 0.25, (t.craterWidth ?? 340) * 1.15, rimDist);
    const outerSlope = smoothstep(t.craterRadius ?? 1260, 2100, r);
    h += rimBand * (t.craterHeight ?? 265) * (0.72 + ridged * 0.45) + outerSlope * 110;

    if (t.centralSpire) {
      const sp = t.centralSpire;
      const sd = Math.hypot(x - sp.x, z - sp.z);
      const cone = 1 - smoothstep(0, sp.radius, sd);
      h = Math.max(h, -12 + Math.pow(cone, 1.7) * (sp.height + 12) * (0.88 + ridged * 0.24));
    }

    if (t.ridgeShelf) {
      const rs = t.ridgeShelf;
      const rd = distToOrientedRect(x, z, rs.x, rs.z, rs.halfW, rs.halfL, 0);
      const shelfBlend = 1 - smoothstep(0, rs.feather ?? 120, rd);
      h = lerp(h, rs.targetY ?? 26, shelfBlend);
    }
  } else if (mode === 'glacier') {
    const n = fbm2D(x * (t.noiseScale ?? 0.0008) + 3.4, z * (t.noiseScale ?? 0.0008) - 6.7, 4);
    const ridged = 1 - Math.abs(fbm2D(x * 0.0015 - 2.1, z * 0.0015 + 4.9, 3) * 2 - 1);
    h = (t.baseHeight ?? 2) + (n - 0.35) * 18;

    const coast = smoothstep(t.coastalStart ?? 960, t.coastalEnd ?? 1780, r);
    h += coast * (t.coastalHeight ?? 190) * (0.65 + ridged * 0.55);

    if (t.fjordBasin) {
      const fb = t.fjordBasin;
      const d = Math.hypot((x - fb.x) / fb.rx, (z - fb.z) / fb.rz);
      const basinBlend = 1 - smoothstep(0.65, 1.15, d);
      h = lerp(h, fb.depth, basinBlend);
    }
  }

  // Smooth runway grading for land-based runways
  const rw = m.runwayLayout;
  if (t.runwayFlatten && rw) {
    const d = distToOrientedRect(
      x,
      z,
      rw.x,
      rw.z,
      rw.width * 0.5 + 78,
      rw.length * 0.5 + 110,
      rw.headingDeg || 0
    );
    const flatBlend = 1 - smoothstep(0, 155, d);
    h = lerp(h, rw.y, flatBlend);
  }

  return h;
}
