import Anthropic from '@anthropic-ai/sdk';
import fs from 'fs/promises';
import crypto from 'crypto';
import readlineSync from 'readline-sync';
import chalk from 'chalk';

// ============= CONFIGURATION =============
// Provide your Anthropic API key via the ANTHROPIC_API_KEY environment variable,
// or paste it directly between the quotes below (replacing the placeholder).
// Get a key at: https://console.anthropic.com/settings/keys
const API_KEY = process.env.ANTHROPIC_API_KEY || 'sk-ant-api03-YOUR-KEY-HERE';

// Error handling defaults
let MAX_RETRIES = 5;
let RETRY_DELAY_SECONDS = 15;

// Model configurations with precise cost estimates
const MODELS = {
  'haiku': {
    name: 'claude-3-haiku-20240307',
    displayName: 'Claude 3 Haiku (Fast & Cheapest)',
    costPerMillion: { input: 0.25, output: 1.25 },
    estimatedTokens: { input: 1200, output: 400 },
    maxTokens: 4096
  },
  'haiku2': {
    name: 'claude-3-5-haiku-20241022',
    displayName: 'Claude 3.5 Haiku (Fast & Cheap)',
    costPerMillion: { input: 0.80, output: 4.0 },
    estimatedTokens: { input: 1200, output: 400 },
    maxTokens: 8192
  },
  'sonnet': {
    name: 'claude-sonnet-4-20250514',
    displayName: 'Claude 4.0 Sonnet (Balanced)',
    costPerMillion: { input: 3.00, output: 15.00 },
    estimatedTokens: { input: 1200, output: 400 },
    maxTokens: 8192
  },
  'opus': {
    name: 'claude-opus-4-1-20250805',
    displayName: 'Claude 4.1 Opus (Most Capable)',
    costPerMillion: { input: 15.00, output: 75.00 },
    estimatedTokens: { input: 1200, output: 400 },
    maxTokens: 8192
  }
};

// View orientation options
const VIEW_ORIENTATIONS = {
  'isometric': {
    name: 'Isometric View (Classic)',
    description: 'Orthographic isometric view - standard angle',
    text: 'orthographic isometric view on plain dark-grey background'
  },
  'front45': {
    name: 'Front 45° View (Better Symmetry)',
    description: 'Front view with 45° camera angle from above',
    text: 'front view with 45 degree camera angle from above, ship nose pointing toward camera, on plain dark-grey background'
  }
};

// Calculate precise cost per prompt
function calculateCost(model, count) {
  const m = MODELS[model];
  const inputCost = (m.estimatedTokens.input / 1000000) * m.costPerMillion.input;
  const outputCost = (m.estimatedTokens.output / 1000000) * m.costPerMillion.output;
  return (inputCost + outputCost) * count;
}

// COLOR PALETTE DEFINITIONS
const COLOR_PALETTES = {
  'default': {
    name: 'Default (Dark & Mysterious)',
    description: 'Original dark sci-fi colors',
    primary: ['dark amber', 'toxic green', 'deep teal', 'pale blue', 'deep violet', 'obsidian black', 'cosmic purple', 'pale lavender', 'dark red', 'translucent quartz', 'charcoal grey'],
    secondary: ['bioluminescent green', 'pulsating yellow', 'neon orange', 'silver frost', 'shimmering teal', 'glowing orange', 'golden mist', 'electric blue', 'crimson veins'],
    tertiary: ['metallic accents', 'energy traces', 'plasma highlights', 'quantum shimmer', 'frost patterns'],
    quaternary: ['shadow details', 'light reflections', 'energy wisps', 'particle effects']
  },
  'vibrant': {
    name: 'Vibrant Colors',
    description: 'Bright, saturated, eye-catching colors',
    primary: ['electric blue', 'bright magenta', 'radiant cyan', 'vivid orange', 'brilliant yellow', 'neon green', 'hot purple', 'bright coral', 'electric teal', 'radiant fuchsia', 'brilliant turquoise'],
    secondary: ['glowing lime', 'neon pink', 'electric violet', 'bright amber', 'radiant gold', 'vivid scarlet', 'brilliant azure', 'neon yellow', 'bright emerald'],
    tertiary: ['rainbow iridescence', 'prismatic effects', 'chromatic shifts', 'luminous gradients', 'radiant bursts'],
    quaternary: ['sparkle effects', 'glow patterns', 'light trails', 'energy coronas']
  },
  'pastel': {
    name: 'Pastel Dreams',
    description: 'Soft, gentle, dreamy colors',
    primary: ['soft pink', 'baby blue', 'pale lavender', 'mint green', 'peach', 'soft yellow', 'powder blue', 'blush rose', 'pale coral', 'soft lilac', 'cream'],
    secondary: ['pearl white', 'soft gold', 'silver mist', 'pale turquoise', 'soft apricot', 'dusty rose', 'sage green', 'soft mauve', 'pale citron'],
    tertiary: ['opalescent sheen', 'mother-of-pearl', 'soft gradients', 'delicate highlights', 'misty effects'],
    quaternary: ['subtle shimmer', 'soft glow', 'gentle transitions', 'ethereal wisps']
  },
  'neon': {
    name: 'Neon Cyberpunk',
    description: 'Glowing neon colors on dark backgrounds',
    primary: ['deep black', 'midnight blue', 'dark purple', 'charcoal grey', 'obsidian', 'dark slate', 'deep indigo', 'shadow black', 'dark chrome'],
    secondary: ['neon pink', 'electric cyan', 'neon green', 'ultraviolet', 'neon orange', 'electric yellow', 'neon magenta', 'laser blue', 'neon red'],
    tertiary: ['glowing circuits', 'neon strips', 'laser lines', 'holographic panels', 'electric veins'],
    quaternary: ['data streams', 'pixel effects', 'digital artifacts', 'cyber patterns']
  },
  'cosmic': {
    name: 'Cosmic & Nebula',
    description: 'Deep space colors with nebula effects',
    primary: ['nebula purple', 'cosmic blue', 'stellar gold', 'galaxy green', 'supernova orange', 'void black', 'starlight silver', 'aurora teal', 'solar yellow', 'cosmic rose'],
    secondary: ['stardust shimmer', 'plasma glow', 'quantum blue', 'celestial white', 'meteor red', 'comet tail cyan', 'pulsar violet', 'dark matter grey', 'photon yellow'],
    tertiary: ['nebula clouds', 'star clusters', 'cosmic dust', 'aurora effects', 'gravitational lensing'],
    quaternary: ['stellar coronas', 'space-time distortions', 'quantum fluctuations', 'dark energy patterns']
  },
  'metallic': {
    name: 'Metallic Industrial',
    description: 'Realistic metal and industrial colors',
    primary: ['brushed steel', 'titanium grey', 'copper', 'bronze', 'gunmetal', 'chrome', 'brass', 'iron grey', 'aluminum silver', 'tungsten'],
    secondary: ['rust orange', 'oxidized green', 'oil slick iridescence', 'heat-treated blue', 'anodized red', 'weathered gold', 'tarnished silver', 'patina green', 'carbon black'],
    tertiary: ['weld marks', 'heat discoloration', 'metal fatigue', 'industrial wear', 'mechanical joints'],
    quaternary: ['rivets and bolts', 'panel lines', 'maintenance marks', 'serial numbers']
  },
  'organic': {
    name: 'Bio-Organic',
    description: 'Natural and biological colors',
    primary: ['bioluminescent blue', 'organic green', 'coral pink', 'bone white', 'chitin brown', 'membrane translucent', 'fungal purple', 'algae green', 'flesh tone', 'shell iridescent'],
    secondary: ['vein red', 'lymph yellow', 'spore orange', 'enzyme green', 'protein blue', 'cellular pink', 'bacterial violet', 'viral cyan', 'mucus clear'],
    tertiary: ['growth patterns', 'organic textures', 'living tissue', 'biological structures', 'evolutionary adaptations'],
    quaternary: ['cellular details', 'organic fluids', 'growth nodes', 'biological sensors']
  },
  'custom': {
    name: 'Custom Colors',
    description: 'Define your own color palette',
    primary: [],
    secondary: [],
    tertiary: [],
    quaternary: []
  },
  'none': {
    name: 'No Color Specification',
    description: 'Let me specify colors in additional prompt',
    primary: null,
    secondary: null,
    tertiary: null,
    quaternary: null
  },
  'random': {
    name: 'RANDOM (changes every 20 prompts)',
    description: 'Randomly selects palette for each batch',
    primary: null,
    secondary: null,
    tertiary: null,
    quaternary: null
  }
};

// Function to get random element from array
function getRandomElement(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

// Function to get random color settings for batch
function getRandomColorSettings() {
  const availablePalettes = Object.keys(COLOR_PALETTES).filter(
    key => key !== 'custom' && key !== 'none' && key !== 'random'
  );
  const randomPalette = getRandomElement(availablePalettes);
  const randomNumColors = Math.floor(Math.random() * 3) + 2; // 2-4 colors
  
  return {
    palette: randomPalette,
    numColors: randomNumColors
  };
}

// Function to get random ship type
function getRandomShipType() {
  const availableShips = Object.keys(SHIP_TYPES).filter(
    key => key !== 'planet'
  );
  return getRandomElement(availableShips);
}

// Helper function to build color description based on settings
function buildColorDescription(colorSettings) {
  const { palette, numColors } = colorSettings;
  
  // If no color specification
  if (palette === 'none') {
    return '';
  }
  
  const selectedPalette = COLOR_PALETTES[palette];
  
  // Build color description based on number of colors
  let colorDesc = '';
  
  if (numColors >= 2 && selectedPalette.primary && selectedPalette.secondary) {
    colorDesc = `in [PRIMARY COLOR] with [SECONDARY COLOR]`;
  }
  
  if (numColors >= 3 && selectedPalette.tertiary) {
    colorDesc = `in [PRIMARY COLOR] with [SECONDARY COLOR] and [TERTIARY ACCENTS]`;
  }
  
  if (numColors >= 4 && selectedPalette.quaternary) {
    colorDesc = `in [PRIMARY COLOR] with [SECONDARY COLOR], [TERTIARY ACCENTS] and [QUATERNARY DETAILS]`;
  }
  
  return colorDesc;
}

// Ship type configurations
const SHIP_TYPES = {
  'alien': {
    name: '👽 Alien Ships',
    description: 'Organic bio-ships with exotic materials',
    filePrefix: 'alien_',
    promptStrategy: alienPromptStrategy
  },
  'shut': {
    name: '📦 Shuttle/Freighter Ships',
    description: 'Cargo and freight vessels',
    filePrefix: 'shut_',
    promptStrategy: shuttlePromptStrategy
  },
  'carr': {
    name: '🛡️ Carrier Ships',
    description: 'Fleet command and fighter carriers',
    filePrefix: 'carr_',
    promptStrategy: carrierPromptStrategy
  },
  'mine': {
    name: '⛏️ Mining Ships',
    description: 'Resource extraction vessels',
    filePrefix: 'mine_',
    promptStrategy: minerPromptStrategy
  },
  'stsc': {
    name: '🌫️ Stealth Scout Ships',
    description: 'Reconnaissance and cloaking vessels',
    filePrefix: 'stsc_',
    promptStrategy: stealthPromptStrategy
  },
  'odp': {
    name: '🏰 Orbital Defense Platforms',
    description: 'Stationary defensive fortifications',
    filePrefix: 'odp_',
    promptStrategy: defensePromptStrategy
  },
  'tran': {
    name: '🚢 Transport Ships',
    description: 'Passenger and cargo transports',
    filePrefix: 'tran_',
    promptStrategy: transportPromptStrategy
  },
  'station': {
    name: '🛰️ Space Stations',
    description: 'Orbital installations and habitats',
    filePrefix: 'station_',
    promptStrategy: stationPromptStrategy
  },
  'planet': {
    name: '🌍 Planets',
    description: 'Alien worlds and celestial bodies',
    filePrefix: 'planet_',
    promptStrategy: planetPromptStrategy
  },
  'corv': {
    name: '⚡ Corvette Ships',
    description: 'Fast attack vessels',
    filePrefix: 'corv_',
    promptStrategy: corvettePromptStrategy
  },
  'crsr': {
    name: '⚔️ Cruiser Ships',
    description: 'Medium warships',
    filePrefix: 'crsr_',
    promptStrategy: cruiserPromptStrategy
  },
  'dest': {
    name: '💀 Destroyer Ships',
    description: 'Heavy assault vessels',
    filePrefix: 'dest_',
    promptStrategy: destroyerPromptStrategy
  },
  'batt': {
    name: '🏛️ Battleship Ships',
    description: 'Capital command ships',
    filePrefix: 'batt_',
    promptStrategy: battleshipPromptStrategy
  }
};

// Print colored banner
function printBanner() {
  console.clear();
  console.log(chalk.cyan('═══════════════════════════════════════════════════════'));
  console.log(chalk.cyan.bold('        🚀 SPACESHIP PROMPT GENERATOR v3.0 🚀         '));
  console.log(chalk.cyan('═══════════════════════════════════════════════════════'));
  console.log();
}

// ALIEN SHIP PROMPT STRATEGY
function alienPromptStrategy(count, startIndex, userHparticles, additionalContext = '', colorSettings = null, viewOrientation = 'isometric') {
  const alienFeatures = {
    organisms: ['fungal', 'coral-like', 'gelatinous', 'crystalline', 'insectoid', 'amoeboid', 'crustacean', 'molluscan', 'arachnid', 'cetacean', 'reptilian', 'floral', 'kelp-like', 'plankton-like', 'viral', 'bacterial', 'mycelial', 'spore-based', 'polyp-like', 'tentacled'],
    materials: ['bioluminescent', 'translucent', 'iridescent', 'pearlescent', 'opalescent', 'crystalline', 'chitinous', 'calcified', 'gelatinous', 'viscous', 'ethereal', 'gaseous', 'plasma-based', 'silicon-based', 'organic-metallic', 'bio-ceramic', 'living crystal', 'frozen organic', 'glowing bio-mass', 'quantum flesh'],
    structures: ['mushroom-cap hull', 'reef-like structure', 'jellyfish-like hull', 'silicon-crusted hull', 'cloud-like hull', 'exoskeletal hull', 'tubular hull', 'blob-like hull', 'vine-wrapped hull', 'spiral shell hull', 'web-like hull', 'pod-like hull', 'cocoon-like hull', 'barnacle-like hull', 'hive-like hull', 'lattice hull', 'fractal hull', 'asymmetric hull', 'segmented hull', 'porous hull'],
    features: ['pulsating spore vents', 'undulating membranes', 'glowing energy veins', 'swirling vapor trails', 'hexagonal energy ports', 'crystalline tendrils', 'oozing pseudopods', 'coiling tendrils', 'recursive patterns', 'drifting pollen clouds', 'snapping jaws', 'angular silk strands', 'flowing energy fins', 'ethereal gills', 'calcified nodules', 'segmented chrysalis pods', 'bubbling slime pools', 'frozen fronds', 'glowing cilia', 'thorned prismatic strands'],
    colorPrimary: ['dark amber', 'toxic green', 'deep teal', 'pale blue', 'deep violet', 'obsidian black', 'cosmic purple', 'pale lavender', 'dark red', 'translucent quartz', 'shimmering cyan', 'pale pink', 'dark amber', 'iridescent black', 'pale green', 'vibrant orange', 'dark red', 'opalescent white', 'soft pink', 'charcoal grey'],
    colorSecondary: ['bioluminescent green', 'pulsating yellow', 'neon orange', 'silver frost', 'shimmering teal', 'glowing orange', 'golden mist', 'glowing white', 'bioluminescent cyan', 'violet crystal', 'electric blue', 'electric yellow', 'neon jade', 'shimmering gold', 'frosted blue', 'electric purple', 'radiant yellow', 'neon cyan', 'golden vapor', 'crimson veins'],
    weapons: ['spore cloud emitters', 'bioelectric stingers', 'plasma shard launchers', 'plasma mist cannons', 'swarm drone launchers', 'cryogenic barb emitters', 'corrosive gel cannons', 'toxin spine launchers', 'photon fang blasters', 'sonic pulse emitters', 'digestive acid sprayers', 'webbing snare projectors', 'ion tail blasters', 'spectral mist emitters', 'neurotoxin barb cannons', 'adhesive pod launchers', 'larval swarm emitters', 'corrosive ooze cannons', 'bioelectric pulse cannons', 'plasma burst cloud emitters'],
    weaponEffects: ['misty discharges', 'arcing discharges', 'searing projectiles', 'diffuse beams', 'buzzing projectiles', 'freezing bursts', 'acidic sprays', 'venomous darts', 'radiant beams', 'resonant waves', 'corrosive streams', 'entangling beams', 'arcing streams', 'haunting clouds', 'paralyzing bursts', 'sticky projectiles', 'buzzing drones', 'melting sprays', 'shocking bursts', 'searing mists']
  };

  const context = additionalContext ? `\nAdditional creative direction: ${additionalContext}\n` : '';
  
  // Build color instructions based on settings
  let colorInstructions = '';
  let colorStructure = buildColorDescription(colorSettings);
  
  if (colorSettings && colorSettings.palette !== 'none') {
    const selectedPalette = COLOR_PALETTES[colorSettings.palette];
    colorInstructions = `\nColor Palette: ${selectedPalette.name}
Primary colors to use: ${selectedPalette.primary ? selectedPalette.primary.join(', ') : 'N/A'}`;
    
    if (colorSettings.numColors >= 2 && selectedPalette.secondary) {
      colorInstructions += `\nSecondary colors to use: ${selectedPalette.secondary.join(', ')}`;
    }
    if (colorSettings.numColors >= 3 && selectedPalette.tertiary) {
      colorInstructions += `\nTertiary accent colors: ${selectedPalette.tertiary.join(', ')}`;
    }
    if (colorSettings.numColors >= 4 && selectedPalette.quaternary) {
      colorInstructions += `\nQuaternary detail colors: ${selectedPalette.quaternary.join(', ')}`;
    }
  } else if (colorSettings && colorSettings.palette === 'none') {
    colorInstructions = '\nDo not specify any colors in the descriptions - colors will be added separately.';
    colorStructure = ''; // Remove color structure from prompt
  }

  // Build the prompt structure
  let promptStructure = `"realistic image of a symmetric [ORGANISM TYPE] alien starship with a [MATERIAL] [STRUCTURE] featuring [UNIQUE FEATURES] and [ENERGY PORTS]`;
  if (colorStructure) {
    promptStructure += ` ${colorStructure}`;
  }
  promptStructure += `, [WEAPON TYPE] with [WEAPON EFFECTS] and reflective armor effect, ${VIEW_ORIENTATIONS[viewOrientation].text}"`;

  return `You are a creative spaceship designer specializing in alien biotechnology and exotic spacecraft.
${context}${colorInstructions}
Generate EXACTLY ${count} unique alien spaceship descriptions in CSV format with these columns:
- ship_name: Two creative words separated by underscore (like "glowing_spore_nexus" or "crystalline_coral_weaver")
- description: A complete prompt following this EXACT structure:

${promptStructure}

Use this randomization seed for variety: ${userHparticles}
Start numbering from: ${startIndex}

Requirements:
1. Each ship MUST be completely unique - no repeated combinations
2. Mix biological and technological elements creatively
${colorSettings && colorSettings.palette !== 'none' ? `3. Use ONLY colors from the specified palette above
4. Ensure vibrant and varied color combinations as specified` : '3. Do not include any color specifications in the descriptions'}
5. Invent creative weapon systems that match the organism type
5. Ensure descriptions are detailed and visually distinct
6. Names should be evocative and mysterious

Available elements to combine creatively:
- Organism types: ${alienFeatures.organisms.join(', ')}
- Materials: ${alienFeatures.materials.join(', ')}
- Structure types: ${alienFeatures.structures.join(', ')}
- Feature examples: ${alienFeatures.features.slice(0, 10).join(', ')} (and invent more!)
- Color palettes: Create unique combinations, avoid common colors
- Weapons: Bio-weapons, energy weapons, exotic projectiles

Return ONLY the CSV data with header: ship_name,description
No additional text or formatting.`;
}

// SHUTTLE/FREIGHTER PROMPT STRATEGY
function shuttlePromptStrategy(count, startIndex, userHparticles, additionalContext = '', colorSettings = null, viewOrientation = 'isometric') {
  const shuttleFeatures = {
    cargoPrefixes: ['gaseous vault', 'bioluminescent crate', 'icy modular', 'radiant bulk', 'prismatic cargo', 'calcified freight', 'radiant bulk', 'floral vault', 'predatory cargo', 'arachnid freight', 'cetacean bulk', 'fungal vault', 'amoeboid freight', 'crustacean cargo', 'insectoid bulk', 'crystalline container', 'organic freight', 'plasma cargo', 'ethereal bulk', 'glowing freight'],
    shipTypes: ['hauler shuttle', 'barge shuttle', 'freighter shuttle', 'carrier shuttle', 'tug shuttle', 'scow shuttle', 'lighter shuttle', 'transport shuttle', 'cargo shuttle', 'freight shuttle', 'bulk shuttle', 'container shuttle', 'modular shuttle', 'heavy shuttle', 'rapid shuttle', 'secure shuttle', 'salvage shuttle', 'orbital shuttle', 'deep-space shuttle', 'interstellar shuttle'],
    hullMaterials: ['misty hull', 'coral-like hull', 'frosted lattice hull', 'glowing hull', 'crystalline hull', 'calcified hull', 'glowing particles-like hull', 'petal-like vapor hull', 'glowing polyp hull', 'jagged obsidian hull', 'crystalline web hull', 'streamlined hull', 'translucent hull', 'viscous glowing hull', 'segmented hull', 'thorny frost-wrapped hull', 'armored hull', 'organic hull', 'metallic hull', 'composite hull'],
    cargoFeatures: ['radiant cargo pods', 'branching container nodes', 'angular cargo spines', 'glowing container bays', 'jagged container spires', 'glowing cargo nodules', 'radiant container tendrils', 'radiant cargo facets', 'radiant cargo petals', 'razor-sharp container claws', 'angular container nodes', 'flowing container fins', 'ethereal container hyphae', 'bubbling container pools', 'stacked cargo modules', 'modular cargo silos', 'reinforced cargo vaults', 'articulated loading cranes', 'magnetic tow beams', 'expansive loading bays'],
    energyPorts: ['energy nebulae', 'power siphons', 'crystal ports', 'energy nodes', 'power vents', 'energy clouds', 'power tendrils', 'thruster ports', 'energy streams', 'power strands', 'propulsion arrays', 'energy fields', 'power conduits', 'drive nacelles', 'energy deflectors', 'dual thruster arrays', 'thermal regulation systems', 'plasma core vents', 'radiant energy trails', 'pulsating power nodes'],
    primaryColors: ['pearlescent haze', 'radiant nacre', 'glacial vellum', 'charred sable', 'translucent sypher', 'particlesen quill', 'polar ether', 'glowing knell', 'soft nacre', 'ebon tactic', 'translucent rime', 'radiant sypher', 'ghostly flux', 'toxic verdant', 'particlesen verve', 'dark quill', 'glacial knell', 'radiant fluxion', 'ebon vellum', 'translucent flux'],
    secondaryColors: ['neon zephyr streaks', 'electric quill tips', 'shimmering wraith pulses', 'radiant tinsel veins', 'radiant ziggurat veins', 'neon verdant spots', 'shimmering prow pulses', 'radiant ziggurat accents', 'bioluminescent fluxion accents', 'electric vellum tips', 'radiant sable cracks', 'radiant prow threads', 'electric wraith pulses', 'shimmering tinsel spores', 'pulsating zephyr cores', 'bioluminescent nexus spots', 'neon fluxion veins', 'shimmering prow thorns', 'electric rime tips', 'radiant tactic cracks'],
    cargoSystems: ['pulsating freight maws', 'bioelectric cargo nets', 'cryogenic hold arrays', 'plasma burst freight claws', 'sonic hold arrays', 'adhesive container pods', 'photon hold arrays', 'pollen container arrays', 'tectonic hold arrays', 'webbing cargo snares', 'ion cargo arrays', 'spectral cargo arrays', 'corrosive hold arrays', 'adhesive freight pods', 'larval cargo arrays', 'gravitic thruster arrays', 'electromagnetic lift arrays', 'fusion propulsion arrays', 'plasma drive arrays', 'warp coil arrays'],
    systemEffects: ['ethereal clamps', 'shimmering binds', 'freezing locks', 'searing grips', 'resonant fields', 'sticky locks', 'searing clamps', 'dusty fields', 'crushing grips', 'entangling fields', 'arcing clamps', 'haunting fields', 'acidic seals', 'buzzing clamps', 'steady glow', 'pulsing fields', 'radiant barriers', 'soft glow', 'steady hum', 'radiant trails']
  };

  const context = additionalContext ? `\nAdditional creative direction: ${additionalContext}\n` : '';

  return `You are a creative spaceship designer specializing in cargo vessels and freight haulers.
${context}
Generate EXACTLY ${count} unique shuttle/freighter spaceship descriptions in CSV format with these columns:
- ship_name: A creative compound name with unusual words (like "gloomveilfreight" or "crestwisphold" or "thornrimehaul")
- description: A complete prompt following this EXACT structure:

"realistic image of a symmetric [CARGO PREFIX] [SHIP TYPE] starship with a [HULL MATERIAL] featuring [CARGO FEATURES] and [ENERGY PORTS] in [PRIMARY COLOR] with [SECONDARY COLOR], [CARGO SYSTEM] with [SYSTEM EFFECTS] and reflective hull effect, ${VIEW_ORIENTATIONS[viewOrientation].text}"

Use this randomization seed for variety: ${userHparticles}
Start numbering from: ${startIndex}

Requirements:
1. Each ship MUST be completely unique - no repeated combinations
2. Mix industrial and exotic elements creatively
3. Use unusual, poetic color names (not standard colors)
4. Create inventive cargo handling systems
5. Names should be single compound words combining 2-3 concepts
6. Focus on freight, cargo, and transport functionality

Available elements to combine creatively:
- Cargo prefixes: ${shuttleFeatures.cargoPrefixes.join(', ')}
- Ship types: ${shuttleFeatures.shipTypes.slice(0, 10).join(', ')} (and variations)
- Hull materials: ${shuttleFeatures.hullMaterials.slice(0, 10).join(', ')} (and more)
- Use abstract color names like: vellum, sypher, knell, zephyr, rime, flux, nacre, etc.

Return ONLY the CSV data with header: ship_name,description
No additional text or formatting.`;
}

// CARRIER PROMPT STRATEGY
function carrierPromptStrategy(count, startIndex, userHparticles, additionalContext = '', colorSettings = null, viewOrientation = 'isometric') {
  const carrierFeatures = {
    structureTypes: ['crystalline ice', 'energetic wave', 'gaseous mist', 'radiant tempest', 'thorny prism', 'bioluminescent coral', 'icy aurora', 'radiant flame', 'floral vapor', 'crystalline wave', 'fungal spore', 'reptilian plate', 'molluscan spiral', 'predatory claw', 'arachnid silk', 'cetacean plasma', 'fungal mycelium', 'amoeboid blob', 'crustacean cluster', 'insectoid cocoon'],
    fortressTypes: ['stronghold carrier', 'fortress carrier', 'citadel carrier', 'bastion carrier', 'stronghold carrier', 'fortress carrier', 'citadel carrier', 'bastion carrier', 'citadel carrier', 'fortress carrier', 'stronghold carrier', 'fortress carrier', 'citadel carrier', 'bastion carrier', 'stronghold carrier', 'citadel carrier', 'fortress carrier', 'stronghold carrier', 'citadel carrier', 'fortress carrier'],
    hullDesigns: ['frosted angular hull', 'plasma-crusted hull', 'swirling vapor hull', 'glowing energy core hull', 'crystalline vine hull', 'glowing polyp hull', 'frosted crystalline hull', 'glowing energy core hull', 'petal-like mist hull', 'prismatic reef hull', 'pulsating cap hull', 'glowing scaly hull', 'glowing shell hull', 'jagged obsidian hull', 'crystalline web hull', 'streamlined hull', 'translucent hull', 'viscous glowing hull', 'calcified hull', 'segmented hull'],
    hangarFeatures: ['radiant shard hangars', 'glowing energy ports', 'radiant energy spirals', 'energy nodes', 'spiky hangar nodes', 'power conduits', 'radiant hangar bays', 'hangar forges', 'radiant energy petals', 'glowing hangar bays', 'bioluminescent hangar vents', 'radiant hangar bays', 'recursive hangar patterns', 'razor-sharp hangar bays', 'angular hangar nodes', 'flowing hangar fins', 'ethereal hangar hyphae', 'bubbling hangar pools', 'glowing hangar nodules', 'glowing hangar pods'],
    propulsionArrays: ['crystal ports', 'hangar bays', 'hangar pods', 'hangar forges', 'energy streams', 'hangar clusters', 'crystal ports', 'energy nodes', 'hangar pods', 'power conduits', 'energy vents', 'flared energy fins', 'energy coils', 'glowing energy claws', 'glowing energy filaments', 'dual propulsion fins', 'misty energy ports', 'energy bursts', 'power conduits', 'energy ports'],
    primaryColors: ['glacial silver', 'ebon black', 'cosmic purple', 'glowing crimson', 'translucent opal', 'deep teal', 'polar white', 'solar gold', 'soft lavender', 'translucent quartz', 'neon chartreuse', 'deep aquamarine', 'pearlescent alabaster', 'ebon black', 'translucent opal', 'radiant cobalt', 'ghostly lavender', 'toxic amethyst', 'particlesen ivory', 'dark topaz'],
    secondaryColors: ['neon cyan accents', 'radiant amber cracks', 'golden mist accents', 'radiant saffron veins', 'emerald thorn accents', 'neon magenta tips', 'shimmering teal pulses', 'glowing ruby accents', 'bioluminescent lime accents', 'radiant turquoise veins', 'violet spore clouds', 'neon vermilion scales', 'iridescent sapphire swirls', 'glowing ruby cracks', 'ruby crystal threads', 'electric magenta pulses', 'shimmering alabaster spores', 'pulsating saffron cores', 'bioluminescent coral spots', 'neon jade veins'],
    weaponArrays: ['cryogenic beam arrays', 'tectonic shard cannons', 'plasma cyclone turrets', 'plasma burst pulse arrays', 'sonic spine launchers', 'bioelectric barb turrets', 'cryogenic flare cannons', 'photon pulse arrays', 'pollen burst turrets', 'sonic reef cannons', 'toxic mist arrays', 'photon fang turrets', 'sonic pulse arrays', 'tectonic shard cannons', 'webbing snare turrets', 'ion tail arrays', 'spectral spore cannons', 'corrosive gel turrets', 'adhesive pod launchers', 'larval swarm turrets'],
    weaponEffects: ['freezing bursts', 'crushing projectiles', 'turbulent beams', 'searing blasts', 'resonant waves', 'shocking bursts', 'freezing arcs', 'searing beams', 'dusty discharges', 'resonant waves', 'corrosive bursts', 'searing beams', 'resonant waves', 'crushing projectiles', 'entangling beams', 'arcing streams', 'haunting clouds', 'acidic sprays', 'sticky projectiles', 'buzzing drones']
  };

  const context = additionalContext ? `\nAdditional creative direction: ${additionalContext}\n` : '';

  return `You are a creative spaceship designer specializing in massive carrier vessels and fleet command ships.
${context}
Generate EXACTLY ${count} unique carrier spaceship descriptions in CSV format with these columns:
- ship_name: Three words separated by underscores, poetic and mysterious (like "moonfrost_crystalwave" or "obsidianflow_energy coreclaw")
- description: A complete prompt following this EXACT structure:

"realistic image of a symmetric [STRUCTURE TYPE] [FORTRESS TYPE] starship with a [HULL DESIGN] featuring [HANGAR FEATURES] and [PROPULSION ARRAYS] in [PRIMARY COLOR] with [SECONDARY COLOR], [WEAPON ARRAYS] with [WEAPON EFFECTS] and reflective armor effect, ${VIEW_ORIENTATIONS[viewOrientation].text}"

Use this randomization seed for variety: ${userHparticles}
Start numbering from: ${startIndex}

Requirements:
1. Each carrier MUST be completely unique - no repeated combinations
2. Emphasize massive scale and command presence
3. Use poetic, evocative color combinations
4. Feature prominent hangar bays and launch systems
5. Names should combine natural phenomena with technical terms
6. Mix organic and crystalline elements with fortress architecture

Available elements to combine creatively:
- Structure types: ${carrierFeatures.structureTypes.join(', ')}
- Fortress designations: stronghold, fortress, citadel, bastion (vary these)
- Hull designs: Create varied descriptions emphasizing size and power
- Use abstract colors and materials: glacial, glowing, cosmic, ethereal, etc.

Return ONLY the CSV data with header: ship_name,description
No additional text or formatting.`;
}

// MINING SHIP PROMPT STRATEGY
function minerPromptStrategy(count, startIndex, userHparticles, additionalContext = '', colorSettings = null, viewOrientation = 'isometric') {
  const minerFeatures = {
    extractionTypes: ['glowing metal', 'gaseous crystal', 'icy mineral', 'radiant ore', 'prismatic rock', 'bioluminescent mineral', 'radiant crystal', 'floral vapor', 'predatory rock', 'arachnid mineral', 'cetacean plasma', 'fungal crystal', 'amoeboid ore', 'crustacean mineral', 'insectoid rock', 'crystalline ore', 'plasma mineral', 'ethereal crystal', 'energetic ore', 'frozen mineral'],
    minerTypes: ['extractor miner', 'siphon miner', 'cutter miner', 'smelter miner', 'grinder miner', 'harvester miner', 'collector miner', 'processor miner', 'drill miner', 'bore miner', 'excavator miner', 'refinery miner', 'scraper miner', 'crusher miner', 'melter miner', 'separator miner', 'purifier miner', 'concentrator miner', 'aggregator miner', 'distiller miner'],
    hullDesigns: ['plasma-crusted hull', 'swirling vapor hull', 'frosted crystalline hull', 'glowing energy core hull', 'crystalline hull', 'glowing reef-like hull', 'frosted lattice hull', 'glowing prismatic hull', 'petal-like mist hull', 'glowing polyp hull', 'jagged obsidian hull', 'crystalline web hull', 'streamlined hull', 'translucent hull', 'viscous glowing hull', 'calcified hull', 'segmented hull', 'thorny frost-wrapped hull', 'composite ore hull', 'metallic extraction hull'],
    collectionFeatures: ['glowing collection pods', 'radiant extraction tendrils', 'radiant drilling spines', 'glowing collection bays', 'jagged drilling claws', 'radiant extraction pods', 'radiant collection tendrils', 'radiant drilling facets', 'radiant extraction petals', 'branching drilling nodes', 'razor-sharp drilling claws', 'angular extraction nodes', 'flowing collection fins', 'ethereal drilling hyphae', 'bubbling collection pools', 'glowing extraction nodules', 'glowing drilling pods', 'crystalline drilling tendrils', 'ore processing chambers', 'mineral separation units'],
    propulsionArrays: ['energy nodes', 'energy mists', 'crystal ports', 'energy nodes', 'energy ports', 'power conduits', 'crystal ports', 'energy ports', 'energy mists', 'power conduits', 'glowing energy ports', 'glowing energy filaments', 'dual propulsion fins', 'misty energy ports', 'energy bursts', 'power conduits', 'energy ports', 'crystal ports', 'processing energys', 'refinery vents'],
    primaryColors: ['ebon black', 'ethereal lavender', 'glacial silver', 'glowing crimson', 'translucent opal', 'deep teal', 'glacial azure', 'solar gold', 'soft lavender', 'vibrant saffron', 'ebon black', 'translucent opal', 'radiant cobalt', 'ghostly lavender', 'toxic amethyst', 'particlesen ivory', 'dark topaz', 'glacial azure', 'industrial grey', 'metallic bronze'],
    secondaryColors: ['radiant amber cracks', 'golden mist accents', 'neon cyan pulses', 'radiant saffron veins', 'radiant turquoise veins', 'neon magenta tips', 'shimmering silver pulses', 'glowing ruby accents', 'bioluminescent lime accents', 'radiant indigo tips', 'radiant ruby cracks', 'radiant ruby threads', 'electric magenta pulses', 'shimmering alabaster spores', 'pulsating saffron cores', 'bioluminescent coral spots', 'neon jade veins', 'shimmering silver thorns', 'copper oxidation', 'quantum blue traces'],
    drillingSystems: ['tectonic shard drills', 'photon siphon arrays', 'cryogenic laser arrays', 'plasma burst pulse drills', 'sonic shard arrays', 'bioelectric bore arrays', 'cryogenic siphon arrays', 'photon pulse drills', 'pollen burst siphons', 'bioelectric bore arrays', 'tectonic shard drills', 'webbing snare drills', 'ion bore arrays', 'spectral bore arrays', 'corrosive gel drills', 'adhesive pod siphons', 'larval swarm drills', 'cryogenic spine drills', 'quantum extraction arrays', 'plasma mining beams'],
    drillEffects: ['crushing force', 'radiant beams', 'freezing cuts', 'searing blasts', 'resonant waves', 'shocking bursts', 'freezing streams', 'searing beams', 'dusty streams', 'shocking bursts', 'crushing force', 'entangling beams', 'arcing streams', 'haunting clouds', 'acidic sprays', 'sticky streams', 'buzzing force', 'freezing darts', 'quantum phasing', 'molecular disruption']
  };

  const context = additionalContext ? `\nAdditional creative direction: ${additionalContext}\n` : '';

  return `You are a creative spaceship designer specializing in mining vessels and resource extraction ships.
${context}
Generate EXACTLY ${count} unique mining spaceship descriptions in CSV format with these columns:
- ship_name: Two or three creative words, can be separated by underscore or compound (like "starforge_energy corecore" or "mistgleam_voidshard" or "frostvein_crystalbore")
- description: A complete prompt following this EXACT structure:

"realistic image of a symmetric [EXTRACTION TYPE] [MINER TYPE] starship with a [HULL DESIGN] featuring [COLLECTION FEATURES] and [PROPULSION ARRAYS] in [PRIMARY COLOR] with [SECONDARY COLOR], [DRILLING SYSTEM] with [DRILL EFFECTS] and reflective armor effect, ${VIEW_ORIENTATIONS[viewOrientation].text}"

Use this randomization seed for variety: ${userHparticles}
Start numbering from: ${startIndex}

Requirements:
1. Each mining ship MUST be completely unique - no repeated combinations
2. Mix industrial and exotic extraction methods
3. Feature prominent drilling and collection systems
4. Use both technical and fantastical elements
5. Names should combine material/geological terms with technical/mystical words
6. Focus on resource extraction and processing capabilities

Available elements to combine creatively:
- Extraction types: ${minerFeatures.extractionTypes.join(', ')}
- Miner designations: extractor, siphon, cutter, smelter, grinder, harvester, collector
- Focus on drilling, boring, extraction, collection, and processing features

Return ONLY the CSV data with header: ship_name,description
No additional text or formatting.`;
}

// STEALTH SCOUT PROMPT STRATEGY
function stealthPromptStrategy(count, startIndex, userHparticles, additionalContext = '', colorSettings = null, viewOrientation = 'isometric') {
  const stealthFeatures = {
    stealthPrefixes: ['fungal shadow', 'bioluminescent coral', 'icy fractal', 'metallic energy core', 'prismatic mist', 'silicone nodule', 'fungal tendril', 'crystalline particles', 'ethereal mist', 'bioluminescent reef', 'metallic shard', 'silicone web', 'prismatic plasma', 'fungal spore', 'silicone gel', 'bioluminescent shell', 'metallic hive', 'icy tendril', 'ethereal vapor', 'crystalline shadow'],
    scoutTypes: ['lattice stealth scout', 'whisper stealth scout', 'veil stealth scout', 'siphon stealth scout', 'lattice stealth scout', 'whisper stealth scout', 'veil stealth scout', 'siphon stealth scout', 'phantom stealth scout', 'wraith stealth scout', 'shadow stealth scout', 'ghost stealth scout', 'mirage stealth scout', 'echo stealth scout', 'shimmer stealth scout', 'phase stealth scout', 'cloak stealth scout', 'drift stealth scout', 'fade stealth scout', 'mist stealth scout'],
    hullMaterials: ['spore-like hull', 'pulsating reef-like hull', 'frosted angular hull', 'glowing alloy hull', 'crystalline hull', 'calcified hull', 'frosted lattice hull', 'glowing particles-like hull', 'petal-like vapor hull', 'glowing polyp hull', 'jagged alloy hull', 'crystalline web hull', 'streamlined hull', 'translucent hull', 'viscous glowing hull', 'calcified hull', 'segmented hull', 'thorny frost-wrapped hull', 'phase-shifting hull', 'light-bending hull'],
    sensorFeatures: ['tendril sensor hyphae', 'branching sensor nodes', 'cryogenic sensor spines', 'glowing sensor bays', 'jagged sensor spires', 'glowing sensor nodules', 'radiant sensor hyphae', 'radiant sensor facets', 'radiant sensor petals', 'branching sensor nodes', 'razor-sharp sensor claws', 'angular sensor nodes', 'flowing sensor fins', 'ethereal sensor hyphae', 'bubbling sensor pools', 'glowing sensor nodules', 'glowing sensor pods', 'crystalline sensor tendrils', 'quantum sensor arrays', 'phase detection nodes'],
    energyPorts: ['misty energy mists', 'power conduits', 'crystal ports', 'energy nodes', 'energy ports', 'power conduits', 'crystal ports', 'energy ports', 'energy mists', 'power conduits', 'glowing energy ports', 'glowing energy filaments', 'dual propulsion fins', 'misty energy ports', 'energy bursts', 'power conduits', 'energy ports', 'crystal ports', 'silent thruster ports', 'cloaked emission vents'],
    primaryColors: ['pearlescent haze', 'radiant nacre', 'glacial vellum', 'charred sable', 'translucent sypher', 'particlesen quill', 'polar ether', 'glowing knell', 'soft nacre', 'radiant corona', 'ebon tactic', 'translucent rime', 'radiant sypher', 'ghostly flux', 'toxic verdant', 'particlesen verve', 'dark quill', 'glacial knell', 'shadow obsidian', 'phantom violet'],
    secondaryColors: ['neon rime pulses', 'electric zephyr tips', 'shimmering umber pulses', 'radiant tinsel veins', 'radiant wraith veins', 'neon verdant spots', 'shimmering prow pulses', 'radiant ziggurat accents', 'bioluminescent fluxion accents', 'electric vellum tips', 'radiant sable cracks', 'radiant prow threads', 'electric wraith pulses', 'shimmering tinsel spores', 'pulsating zephyr cores', 'bioluminescent nexus spots', 'neon fluxion veins', 'shimmering prow thorns', 'void black traces', 'quantum shimmer'],
    cloakingSystems: ['bioluminescent cloaking arrays', 'silent pulse arrays', 'cloaking beam arrays', 'antimatter cloaking arrays', 'sonic cloaking arrays', 'adhesive pulse arrays', 'cryogenic cloaking arrays', 'photon cloaking arrays', 'pollen cloaking arrays', 'bioelectric cloaking arrays', 'tectonic cloaking arrays', 'webbing cloaking arrays', 'ion cloaking arrays', 'spectral cloaking arrays', 'corrosive cloaking arrays', 'adhesive cloaking arrays', 'swarm cloaking arrays', 'cryogenic cloaking arrays', 'phase cloak emitters', 'light-bending fields'],
    cloakEffects: ['ghostly streams', 'shimmering bursts', 'freezing arcs', 'searing streams', 'resonant waves', 'entangling beams', 'freezing fields', 'searing beams', 'dusty fields', 'shimmering bursts', 'crushing waves', 'entangling beams', 'arcing streams', 'haunting clouds', 'acidic sprays', 'sticky fields', 'buzzing drones', 'freezing fields', 'phase distortions', 'visual warping']
  };

  const context = additionalContext ? `\nAdditional creative direction: ${additionalContext}\n` : '';

  return `You are a creative spaceship designer specializing in stealth reconnaissance vessels.
${context}
Generate EXACTLY ${count} unique stealth scout spaceship descriptions in CSV format with these columns:
- ship_name: Abstract compound words without underscores (like "shadezephyrquell" or "wispnacresable" or "duskrimeprowl")
- description: A complete prompt following this EXACT structure:

"realistic image of a symmetric [STEALTH PREFIX] [SCOUT TYPE] starship with a [HULL MATERIAL] featuring [SENSOR FEATURES] and [ENERGY PORTS] in [PRIMARY COLOR] with [SECONDARY COLOR], [CLOAKING SYSTEM] with [CLOAK EFFECTS] and reflective cloaking effect, ${VIEW_ORIENTATIONS[viewOrientation].text}"

Use this randomization seed for variety: ${userHparticles}
Start numbering from: ${startIndex}

Requirements:
1. Each stealth scout MUST be completely unique - no repeated combinations
2. Emphasize stealth technology and reconnaissance capabilities
3. Use abstract, poetic color names (zephyr, quell, nacre, sypher, vellum, rime, etc.)
4. Feature advanced sensor arrays and cloaking systems
5. Names should be single abstract compound words, mysterious and flowing
6. Mix technological stealth with organic camouflage concepts

Available elements to combine creatively:
- Stealth prefixes: fungal shadow, metallic energy core, prismatic mist, ethereal vapor, etc.
- Scout types: lattice, whisper, veil, siphon, phantom, wraith, shadow, ghost
- Use abstract colors: sypher, nacre, vellum, knell, zephyr, rime, flux, quill, etc.

Return ONLY the CSV data with header: ship_name,description
No additional text or formatting.`;
}

// ORBITAL DEFENSE PLATFORM PROMPT STRATEGY
function defensePromptStrategy(count, startIndex, userHparticles, additionalContext = '', colorSettings = null, viewOrientation = 'isometric') {
  const defenseFeatures = {
    structureTypes: ['gaseous vortex', 'bioluminescent coral', 'icy fractal', 'radiant plasma', 'prismatic lattice', 'calcified cluster', 'icy tendril', 'radiant particles', 'floral mist', 'bioluminescent reef', 'predatory shard', 'arachnid web', 'cetacean plasma', 'fungal spore', 'amoeboid gel', 'crustacean shell', 'insectoid hive', 'crystalline fortress', 'energetic dome', 'ethereal barrier'],
    platformTypes: ['bastion orbital defense platform', 'stronghold orbital defense platform', 'citadel orbital defense platform', 'fortress orbital defense platform', 'bastion orbital defense platform', 'stronghold orbital defense platform', 'citadel orbital defense platform', 'fortress orbital defense platform', 'bulwark orbital defense platform', 'rampart orbital defense platform', 'keep orbital defense platform', 'garrison orbital defense platform', 'outpost orbital defense platform', 'watchtower orbital defense platform', 'aegis orbital defense platform', 'shield orbital defense platform', 'barrier orbital defense platform', 'ward orbital defense platform', 'guard orbital defense platform', 'sentinel orbital defense platform'],
    hullStructures: ['swirling mist hull', 'pulsating reef-like hull', 'frosted angular hull', 'glowing rock hull', 'crystalline hull', 'calcified hull', 'frosted lattice hull', 'glowing particles-like hull', 'petal-like vapor hull', 'glowing polyp hull', 'jagged obsidian hull', 'crystalline web hull', 'streamlined hull', 'translucent hull', 'viscous glowing hull', 'calcified hull', 'segmented hull', 'thorny frost-wrapped hull', 'armored dome hull', 'reinforced barrier hull'],
    turretFeatures: ['fractal turret tendrils', 'branching cannon nodes', 'radiant cryogenic turrets', 'glowing emitter bays', 'jagged turret spires', 'glowing turret nodules', 'radiant cryogenic tendrils', 'radiant emitter facets', 'radiant turret petals', 'branching cannon nodes', 'razor-sharp turret claws', 'angular turret nodes', 'flowing turret fins', 'ethereal turret hyphae', 'bubbling turret pools', 'glowing turret nodules', 'glowing turret pods', 'crystalline turret tendrils', 'heavy weapon emplacements', 'rotating defense arrays'],
    energyPorts: ['energy fields', 'power conduits', 'crystal ports', 'energy nodes', 'energy ports', 'power conduits', 'crystal ports', 'energy ports', 'energy mists', 'power conduits', 'glowing energy ports', 'glowing energy filaments', 'dual propulsion fins', 'misty energy ports', 'energy bursts', 'power conduits', 'energy ports', 'crystal ports', 'defensive propulsion arrays', 'shield vent systems'],
    primaryColors: ['pearlescent mist', 'radiant coral', 'glacial white', 'charred obsidian', 'translucent jade', 'particlesen pearl', 'polar azure', 'glowing bronze', 'soft orchid', 'radiant saffron', 'ebon slate', 'translucent alabaster', 'radiant cobalt', 'ghostly lilac', 'toxic amethyst', 'particlesen ivory', 'dark topaz', 'glacial azure', 'fortress grey', 'bulwark steel'],
    secondaryColors: ['neon amethyst pulses', 'electric cyan tips', 'shimmering violet pulses', 'radiant copper veins', 'radiant silver veins', 'neon citron spots', 'shimmering gold pulses', 'radiant garnet accents', 'bioluminescent teal accents', 'electric indigo tips', 'radiant topaz cracks', 'radiant ruby threads', 'electric magenta pulses', 'shimmering ivory spores', 'pulsating saffron cores', 'bioluminescent coral spots', 'neon jade veins', 'shimmering silver thorns', 'defensive gold traces', 'barrier blue fields'],
    weaponArrays: ['plasma disruption arrays', 'bioelectric pulse arrays', 'cryogenic beam arrays', 'plasma burst cannon arrays', 'sonic disruption arrays', 'adhesive pulse arrays', 'cryogenic snare arrays', 'photon pulse arrays', 'pollen disruption arrays', 'bioelectric pulse arrays', 'tectonic pulse arrays', 'webbing snare arrays', 'ion pulse arrays', 'spectral disruption arrays', 'corrosive pulse arrays', 'adhesive pulse arrays', 'larval swarm arrays', 'cryogenic snare arrays', 'quantum defense arrays', 'fortress cannon arrays'],
    weaponEffects: ['chaotic streams', 'shocking bursts', 'freezing arcs', 'searing blasts', 'resonant waves', 'entangling beams', 'freezing fields', 'searing beams', 'dusty fields', 'shocking bursts', 'crushing waves', 'entangling beams', 'arcing streams', 'haunting clouds', 'acidic sprays', 'sticky fields', 'buzzing drones', 'freezing fields', 'quantum barriers', 'defensive shields']
  };

  const context = additionalContext ? `\nAdditional creative direction: ${additionalContext}\n` : '';

  return `You are a creative designer specializing in orbital defense platforms and space fortifications.
${context}
Generate EXACTLY ${count} unique orbital defense platform descriptions in CSV format with these columns:
- ship_name: Two creative compound words or terms (like "vaporcrag_glintwhirl" or "flareboulder_tidespark" or "chillridge_dawnslice")
- description: A complete prompt following this EXACT structure:

"realistic image of a symmetric [STRUCTURE TYPE] [PLATFORM TYPE] with a [HULL STRUCTURE] featuring [TURRET FEATURES] and [ENERGY PORTS] in [PRIMARY COLOR] with [SECONDARY COLOR], [WEAPON ARRAYS] with [WEAPON EFFECTS] and reflective shielding effect, ${VIEW_ORIENTATIONS[viewOrientation].text}"

Use this randomization seed for variety: ${userHparticles}
Start numbering from: ${startIndex}

Requirements:
1. Each defense platform MUST be completely unique - no repeated combinations
2. Emphasize massive scale and defensive capabilities
3. Mix geological and atmospheric terms with defensive concepts
4. Feature heavy weapon emplacements and shield systems
5. Names should combine natural phenomena with defensive terms
6. Focus on stationary fortification and area denial

Available elements to combine creatively:
- Structure types: ${defenseFeatures.structureTypes.join(', ')}
- Platform types: bastion, stronghold, citadel, fortress, bulwark, rampart, keep
- Create names combining words like: crag, boulder, ridge, spire, barnacle, nodule, etc.

Return ONLY the CSV data with header: ship_name,description
No additional text or formatting.`;
}

// TRANSPORT SHIP PROMPT STRATEGY
function transportPromptStrategy(count, startIndex, userHparticles, additionalContext = '', colorSettings = null, viewOrientation = 'isometric') {
  const transportFeatures = {
    cargoTypes: ['modular cargo', 'rapid transit', 'heavy freight', 'long-range trade', 'massive convoy', 'secure transport', 'passenger ferry', 'heavy salvage', 'luxury passenger', 'orbital cargo', 'deep-space', 'rapid cargo', 'interstellar passenger', 'heavy cargo', 'bulk container', 'modular transport', 'rapid delivery', 'heavy lift', 'orbital cargo', 'armored cargo'],
    shipClasses: ['freighter transport', 'shuttle transport', 'hauler transport', 'liner transport', 'freighter transport', 'lifter transport', 'vault transport', 'shuttle transport', 'tug transport', 'liner transport', 'hub transport', 'freighter transport', 'shuttle transport', 'ferry transport', 'barge transport', 'freighter transport', 'shuttle transport', 'shuttle transport', 'freighter transport', 'tug transport'],
    hullTypes: ['streamlined hull', 'sleek hull', 'robust hull', 'elongated hull', 'blocky hull', 'broad hull', 'fortified hull', 'curved hull', 'rugged hull', 'elegant hull', 'circular hull', 'massive hull', 'compact hull', 'sleek hull', 'broad hull', 'blocky hull', 'versatile hull', 'sleek hull', 'robust hull', 'compact hull'],
    cargoFeatures: ['expansive loading bays', 'modular passenger pods', 'reinforced cargo vaults', 'spacious cargo holds', 'stacked container bays', 'articulated loading cranes', 'armored cargo pods', 'panoramic passenger cabins', 'magnetic tow beams', 'expansive viewing decks', 'rotating cargo rings', 'modular cargo silos', 'retractable loading ramps', 'modular cabins', 'reinforced cargo decks', 'stacked cargo modules', 'detachable cargo pods', 'aerodynamic cargo bays', 'massive cargo cranes', 'magnetic tow beams'],
    thrusterPorts: ['retractable docking arms', 'energy ports', 'extendable loading ramps', 'thermal thruster ports', 'magnetic docking clamps', 'power channels', 'energy deflectors', 'energy ports', 'reinforced docking ports', 'drive nacelles', 'energy ports', 'power channels', 'thruster ports', 'drive nacelles', 'energy ports', 'power channels', 'energy ports', 'drive nacelles', 'thruster ports', 'energy ports'],
    primaryColors: ['metallic silver', 'glossy titanium', 'matte graphite', 'polished chrome', 'industrial bronze', 'matte steel', 'dark obsidian', 'glossy alabaster', 'weathered iron', 'polished platinum', 'metallic cobalt', 'matte tungsten', 'glossy onyx', 'polished silver', 'industrial steel', 'matte graphite', 'glossy titanium', 'polished chrome', 'matte obsidian', 'weathered iron'],
    secondaryColors: ['glowing azure accents', 'neon orange streaks', 'electric teal highlights', 'shimmering violet accents', 'radiant crimson veins', 'glowing amber stripes', 'neon green accents', 'shimmering gold pulses', 'radiant saffron streaks', 'bioluminescent teal accents', 'electric magenta highlights', 'glowing ruby veins', 'shimmering emerald accents', 'neon indigo pulses', 'glowing amber streaks', 'radiant crimson highlights', 'electric teal accents', 'neon orange pulses', 'glowing saffron veins', 'radiant ruby accents'],
    propulsionSystems: ['ion propulsion arrays', 'pulse drive arrays', 'gravitic thruster arrays', 'warp coil arrays', 'fusion thruster arrays', 'electromagnetic lift arrays', 'photon shield arrays', 'ion pulse arrays', 'gravitic tow arrays', 'plasma drive arrays', 'gyroscopic stabilizer arrays', 'fusion propulsion arrays', 'ion thruster arrays', 'warp drive arrays', 'gravitic lift arrays', 'fusion thruster arrays', 'ion pulse arrays', 'plasma drive arrays', 'gravitic hoist arrays', 'electromagnetic tow arrays'],
    systemEffects: ['radiant trails', 'shimmering beams', 'steady glow', 'pulsing fields', 'radiant bursts', 'humming fields', 'radiant barriers', 'soft glow', 'pulsing fields', 'radiant streams', 'steady hum', 'radiant trails', 'radiant beams', 'pulsing fields', 'steady fields', 'radiant bursts', 'shimmering beams', 'radiant streams', 'pulsing fields', 'humming fields']
  };

  const context = additionalContext ? `\nAdditional creative direction: ${additionalContext}\n` : '';

  return `You are a creative spaceship designer specializing in transport and cargo vessels.
${context}
Generate EXACTLY ${count} unique transport spaceship descriptions in CSV format with these columns:
- ship_name: Two compound descriptive words (like "starfreight_cloudcarry" or "skycargo_swiftbay" or "bulkpulse_drifthold")
- description: A complete prompt following this EXACT structure:

"realistic image of a symmetric [CARGO TYPE] [SHIP CLASS] starship with a [HULL TYPE] featuring [CARGO FEATURES] and [THRUSTER PORTS] in [PRIMARY COLOR] with [SECONDARY COLOR], [PROPULSION SYSTEM] with [SYSTEM EFFECTS] and reinforced hull effect, ${VIEW_ORIENTATIONS[viewOrientation].text}"

Use this randomization seed for variety: ${userHparticles}
Start numbering from: ${startIndex}

Requirements:
1. Each transport ship MUST be completely unique - no repeated combinations
2. Focus on practical cargo and passenger capabilities
3. Use industrial and technical color schemes
4. Feature loading systems, cargo bays, and docking mechanisms
5. Names should combine transport/logistics terms
6. Emphasize functionality and efficiency

Available elements to combine creatively:
- Cargo types: modular, rapid, heavy, long-range, secure, luxury, orbital, etc.
- Ship classes: freighter, shuttle, hauler, liner, barge, tug, ferry, hub
- Create practical names like: starfreight, skycargo, bulkpulse, novahaul, etc.

Return ONLY the CSV data with header: ship_name,description
No additional text or formatting.`;
}

// SPACE STATION PROMPT STRATEGY
function stationPromptStrategy(count, startIndex, userHparticles, additionalContext = '', colorSettings = null, viewOrientation = 'isometric') {
  const stationFeatures = {
    structureTypes: ['crystalline fungal lattice', 'silicone vapor helix', 'chitinous plasma orb', 'quartz ether spire', 'coral plasma nexus', 'lichen spore cluster', 'nacre polyp fortress', 'fungal crystal matrix', 'silicone nebula vault', 'plasma coral reef', 'quartz fungal spire', 'chitin vapor helix', 'lichen plasma orb', 'nacre ether cluster', 'crystal polyp fortress', 'silicone spore matrix', 'plasma quartz vault', 'coral lichen nexus', 'fungal nacre spire', 'chitin ether orb'],
    materials: ['radiant prismatic structure', 'swirling translucent hull', 'segmented exoskeletal hull', 'faceted crystalline hull', 'porous glowing hull', 'tangled organic hull', 'calcified pearlescent hull', 'translucent lattice hull', 'swirling vaporous hull', 'pulsating organic hull', 'faceted crystalline hull', 'segmented exoskeletal hull', 'tangled organic hull', 'calcified pearlescent hull', 'prismatic lattice hull', 'translucent hull', 'pulsating crystalline hull', 'porous organic hull', 'calcified lattice hull', 'segmented exoskeletal hull'],
    features: ['pulsating spore vents', 'radiant siphon arrays', 'glowing emitter nodes', 'radiant pulse turrets', 'glowing collection bays', 'radiant fungal pods', 'glowing turret nodules', 'radiant spore tendrils', 'radiant siphon arrays', 'glowing emitter nodes', 'radiant spore turrets', 'radiant siphon tendrils', 'glowing emitter bays', 'radiant pulse nodules', 'glowing turret tendrils', 'radiant fungal pods', 'glowing emitter arrays', 'radiant spore bays', 'glowing turret tendrils', 'radiant pulse nodes'],
    energys: ['glowing energy streams', 'misty energy mists', 'energy nodes', 'crystal ports', 'energy ports', 'energy hazes', 'power conduits', 'energy mists', 'energy nodes', 'energy ports', 'crystal ports', 'misty energy mists', 'energy nodes', 'energy hazes', 'energy ports', 'energy mists', 'energy nodes', 'energy ports', 'energy hazes', 'energy mists'],
    primaryColors: ['translucent opal', 'pearlescent mist', 'ebon nacre', 'glacial quartz', 'charred coral', 'verdant lichen', 'particlesen nacre', 'ghostly opal', 'pearlescent mist', 'radiant coral', 'glacial quartz', 'ebon nacre', 'charred lichen', 'particlesen nacre', 'translucent opal', 'pearlescent mist', 'radiant quartz', 'verdant coral', 'particlesen nacre', 'ebon nacre'],
    secondaryColors: ['shimmering azure veins', 'neon saffron pulses', 'electric violet tips', 'shimmering amethyst streaks', 'radiant ruby veins', 'bioluminescent teal spots', 'neon citron pulses', 'shimmering silver veins', 'electric magenta streaks', 'bioluminescent azure tips', 'shimmering verdant pulses', 'neon saffron streaks', 'radiant ruby veins', 'bioluminescent teal spots', 'shimmering azure veins', 'neon citron pulses', 'electric magenta streaks', 'bioluminescent violet tips', 'shimmering silver pulses', 'neon azure streaks']
  };

  const context = additionalContext ? `\nAdditional creative direction: ${additionalContext}\n` : '';

  return `You are a creative designer specializing in exotic space stations and orbital habitats.
${context}
Generate EXACTLY ${count} unique space station descriptions in CSV format with these columns:
- ship_name: Two exotic compound words (like "lunacrista_stellavox" or "zohrasyl_nebukwe" or "hoshilith_kryozara")
- description: A complete prompt following this EXACT structure:

"realistic image of a [STRUCTURE TYPE] space station with a [MATERIAL] featuring [FEATURES] and [ENERGY] in [PRIMARY COLOR] with [SECONDARY COLOR], ${VIEW_ORIENTATIONS[viewOrientation].text}"

Use this randomization seed for variety: ${userHparticles}
Start numbering from: ${startIndex}

Requirements:
1. Each station MUST be completely unique - no repeated combinations
2. Mix organic, crystalline, and exotic materials
3. Use mystical, alien-sounding names with unique syllables
4. Feature unusual architectural elements
5. Names should combine exotic syllables that sound otherworldly
6. Focus on static structures with specific purposes

Available elements to combine creatively:
- Structure types: fungal lattice, vapor helix, plasma orb, ether spire, plasma nexus, etc.
- Materials: prismatic, translucent, exoskeletal, crystalline, organic, vaporous, etc.
- Create mystical names like: luna, stella, zohra, kwe, hoshi, kryo, veda, etc.

Return ONLY the CSV data with header: ship_name,description
No additional text or formatting.`;
}

// PLANET PROMPT STRATEGY
function planetPromptStrategy(count, startIndex, userHparticles, additionalContext = '', colorSettings = null, viewOrientation = 'isometric') {
  const planetFeatures = {
    biomes: ['crystalline fungal wasteland', 'silicone prismatic desert', 'bioluminescent coral ocean', 'icy tessellated tundra', 'glowing silicate energetic', 'crystalline gossamer ringed', 'calcified fungal jungle', 'icy silicone tundra', 'radiant plasma storm', 'floral mist clouded', 'bioluminescent reef ocean', 'predatory obsidian desert', 'arachnid crystalline jungle', 'cetacean plasma ocean', 'fungal spore wasteland', 'amoeboid silicone swamp', 'crustacean calcified desert', 'insectoid hive jungle', 'icy thorny tundra', 'ethereal vapor ocean'],
    terrainFeatures: ['bioluminescent spore clouds', 'fractal silicate dunes', 'radiant polyp reefs', 'frost-wrapped glaciers', 'glowing plasma rivers', 'prismatic cloud bands', 'nacreous spore forests', 'frost-wrapped silicate plains', 'glowing filament clouds', 'petal-like vapor continents', 'glowing polyp continents', 'jagged energetic spires', 'angular filament forests', 'streamlined tidal currents', 'ethereal hyphae plains', 'viscous glowing pools', 'glowing nodule plains', 'segmented pod forests', 'frost-wrapped spires', 'quantum phase fields'],
    atmosphereEffects: ['nacreous crystal spires', 'neon filament storms', 'pulsating indigo tides', 'shimmering cerulean mists', 'radiant copper storms', 'radiant silver storms', 'bioluminescent citron mists', 'shimmering gold auroras', 'radiant garnet hurricanes', 'bioluminescent teal storms', 'electric indigo tides', 'radiant topaz dust storms', 'radiant ruby mists', 'electric magenta storms', 'misty alabaster clouds', 'pulsating saffron mists', 'bioluminescent coral storms', 'neon jade mists', 'shimmering silver storms', 'quantum aurora fields'],
    primaryColors: ['shimmering celadon', 'opalescent mist', 'pearlescent coral', 'glacial alabaster', 'charred onyx', 'translucent jade', 'particlesen pearl', 'polar azure', 'glowing bronze', 'soft orchid', 'vibrant saffron', 'ebon slate', 'translucent alabaster', 'radiant cobalt', 'ghostly lavender', 'toxic amethyst', 'particlesen ivory', 'dark topaz', 'glacial azure', 'ethereal violet'],
    secondaryColors: ['amaranth storms', 'electric saffron rings', 'electric cyan clouds', 'violet ice rings', 'radiant bronze continents', 'shimmering opal rings', 'verdant landmasses', 'cerulean ice caps', 'electric magenta rings', 'shimmering amethyst rings', 'radiant cyan clouds', 'crimson landmasses', 'emerald continents', 'shimmering violet rings', 'shimmering ivory storms', 'verdant landmasses', 'cyan continents', 'radiant emerald rings', 'cerulean ice caps', 'quantum blue rings'],
    geologicalFeatures: ['glowing fungal seas', 'plasma geysers erupting', 'bioelectric auroras', 'cryogenic vapor seas', 'plasma burst particles clouds', 'sonic vortex oceans', 'adhesive fungal plains', 'cryogenic mist continents', 'photon surge oceans', 'pollen haze seas', 'bioelectric storm bands', 'tectonic rift valleys', 'webbing canopy seas', 'ion surge continents', 'spectral fungal oceans', 'corrosive gel seas', 'adhesive dune fields', 'larval swarm plains', 'cryogenic thorn seas', 'quantum field oceans']
  };

  const context = additionalContext ? `\nAdditional creative direction: ${additionalContext}\n` : '';

  return `You are a creative designer specializing in alien worlds and exotic planets.
${context}
Generate EXACTLY ${count} unique planet descriptions in CSV format with these columns:
- ship_name: Two exotic compound words (like "lunavox_stellakwe" or "caelizephyr_astranox" or "solisumbra_nimbuvata")
- description: A complete prompt following this EXACT structure:

"realistic image of a [BIOME] planet with [TERRAIN FEATURES] and [ATMOSPHERE EFFECTS] in [PRIMARY COLOR] with [SECONDARY COLOR], [GEOLOGICAL FEATURES], full planetary view from space on plain dark-grey background"

Use this randomization seed for variety: ${userHparticles}
Start numbering from: ${startIndex}

Requirements:
1. Each planet MUST be completely unique - no repeated combinations
2. Create exotic, non-Earth-like worlds
3. Use mystical, otherworldly names combining different linguistic roots
4. Feature unique atmospheric and geological phenomena
5. Names should combine syllables from different mythologies/languages
6. Show full planetary view from space perspective

Available elements to combine creatively:
- Biomes: crystalline wasteland, prismatic desert, coral ocean, tessellated tundra, etc.
- Terrain: spore clouds, silicate dunes, polyp reefs, plasma rivers, etc.
- Create mystical names using syllables like: luna, stella, caeli, zephyr, solis, umbra, etc.

Return ONLY the CSV data with header: ship_name,description
No additional text or formatting.`;
}

// CORVETTE PROMPT STRATEGY (More varied)
function corvettePromptStrategy(count, startIndex, userHparticles, additionalContext = '', colorSettings = null, viewOrientation = 'isometric') {
  const corvetteFeatures = {
    designPhilosophies: ['sleek symmetric', 'angular asymmetric', 'organic flowing', 'crystalline faceted', 'biomechanical hybrid', 'ethereal translucent', 'predatory aggressive', 'defensive rounded', 'stealth angular', 'modular segmented', 'fluid dynamic', 'geometric precise', 'chaotic fractured', 'minimalist clean', 'ornate decorated', 'industrial rugged', 'elegant curved', 'brutal jagged', 'mystical glowing', 'technological advanced'],
    hullShapes: ['jagged thorn-like hull', 'angular bat-winged design', 'crescent-shaped hull', 'spiked dragon-like frame', 'bird-of-prey silhouette', 'jagged claw-like front', 'glowing crystal-like structure', 'sleek eel-like shape', 'finned shark-like design', 'rounded beetle-like hull', 'jagged lightning-bolt shape', 'ghostly wraith-like form', 'energy-like silhouette', 'tall spire-like structure', 'dart-like design', 'rune-covered hull', 'broad shield-like front', 'sleek phantom-like form', 'chaotic lightning-shaped design', 'faceted gem-like design'],
    uniqueFeatures: ['spiraling ridges', 'sharp segmented wings', 'wide arcing bow', 'sinuous body', 'sharp angled wings', 'segmented pincer-like extensions', 'faceted hull', 'sinuous body', 'streamlined body', 'segmented carapace', 'zigzag hull', 'translucent hull', 'radiant hull', 'spiraling needle-like tower', 'sharp needle-like prow', 'angular frame', 'wide arcing bow', 'translucent hull', 'jagged hull', 'angular prismatic facets'],
    prowDesigns: ['curved asymmetrical prow', 'notched triangular prow', 'notched central ridge', 'snarling head-shaped prow', 'hooked beak-like prow', 'hooked asymmetrical stern', 'glowing central core', 'tapered head-like cockpit', 'pointed snout-like prow', 'protruding central dome', 'pointed bolt-like prow', 'crescent-shaped bow', 'pointed energy core-shaped prow', 'glowing orb at the tip', 'swept-back fins', 'crescent-shaped prow', 'notched central ridge', 'crescent-shaped bow', 'pointed bolt-like prow', 'glowing octahedral core'],
    colorSchemes: ['deep violet and crimson', 'matte black with sapphire', 'midnight blue and gold', 'shadowy green and silver', 'dark teal and amber', 'obsidian and ruby', 'pale blue and gold', 'deep purple with neon green', 'dark silver and crimson', 'emerald and bronze', 'stormy grey and electric blue', 'black and violet', 'radiant red and gold', 'dark teal and silver', 'midnight blue and amber', 'deep purple and gold', 'dark green and bronze', 'shadowy grey and neon green', 'stormy blue and silver', 'dark sapphire and ruby'],
    weaponSystems: ['twin laser turrets', 'retractable missile pods', 'communication dishes', 'point defense lasers', 'long-range sensors', 'heavy frontal cannons', 'hospital bays', 'cloaking panels', 'rapid-fire turrets', 'shield projectors', 'ion blasters', 'stealth thrusters', 'plasma cannons', 'long-range scanners', 'high-speed thrusters', 'arcane sensors', 'defensive turrets', 'cloaking tech', 'ion cannons', 'laser arrays'],
    weaponMounts: ['mounted on angular pods', 'hidden in curved compartments', 'with rotating mounts', 'on articulated mounts', 'with extended antennae', 'with glowing barrels', 'with transparent walls', 'with pulsating lights', 'with glowing barrels', 'with glowing emitters', 'with glowing muzzles', 'with faint glowing energy', 'with glowing muzzles', 'with rotating dishes', 'with glowing energys', 'with pulsating orbs', 'with rapid-fire barrels', 'with pulsating panels', 'with glowing muzzles', 'with pulsating beams'],
    specialEffects: ['advanced sensor arrays', 'reflective armor effect', 'law enforcement markings', 'reinforced hull', 'aerodynamic fins', 'modular weapon bays', 'red cross markings', 'high-resolution cameras', 'shield generators', 'defensive systems', 'plasma emitters', 'stealth coating', 'energy energys', 'scanner arrays', 'thruster systems', 'mystical runes', 'armor plating', 'cloaking fields', 'storm generators', 'prism arrays']
  };

  const context = additionalContext ? `\nAdditional creative direction: ${additionalContext}\n` : '';

  return `You are a creative spaceship designer specializing in fast, agile corvette vessels with MAXIMUM design variety.
${context}
Generate EXACTLY ${count} EXTREMELY DIVERSE corvette spaceship descriptions in CSV format with these columns:
- ship_name: Single creative compound word or two words (like "shadowthorn" or "nightshade" or "moonguard")
- description: A complete prompt following this EXACT structure:

"realistic image of a [DESIGN PHILOSOPHY] corvette starship with a [HULL SHAPE] featuring [UNIQUE FEATURES] and a [PROW DESIGN] resembling [INSPIRATION] in [COLOR SCHEME] hues glowing [ACCENT COLOR] accents [WEAPON SYSTEM] [WEAPON MOUNT] [SPECIAL SYSTEMS] with [SPECIAL FEATURES] and reflective armor effect ${VIEW_ORIENTATIONS[viewOrientation].text}"

Use this randomization seed for variety: ${userHparticles}
Start numbering from: ${startIndex}

CRITICAL Requirements for MAXIMUM DIVERSITY:
1. Each corvette MUST have a COMPLETELY DIFFERENT silhouette and design philosophy
2. Vary between: organic/crystalline/mechanical/ethereal/predatory/defensive designs
3. Mix inspirations: animals, plants, minerals, weather, mythology, technology
4. Use wildly different color combinations - avoid repeating any color schemes
5. Create unique weapon configurations and special systems for each
6. Names should be evocative single words or short compounds
7. AVOID military clichés - be creative and unexpected

Design variety inspiration:
- Biological: insect-like, aquatic, avian, reptilian, plant-based
- Elemental: fire, ice, lightning, crystal, shadow, light
- Mystical: rune-covered, ethereal, phantom-like, magical
- Technological: geometric, modular, cybernetic, holographic
- Natural phenomena: storm, aurora, nebula, comet

Return ONLY the CSV data with header: ship_name,description
No additional text or formatting.`;
}

// CRUISER PROMPT STRATEGY (More varied)
function cruiserPromptStrategy(count, startIndex, userHparticles, additionalContext = '', colorSettings = null, viewOrientation = 'isometric') {
  const cruiserFeatures = {
    architecturalStyles: ['biomechanical armored', 'knuckleduster armored', 'meteorological armored', 'energetic glass armored', 'spearpoint armored', 'constellation-shaped armored', 'terrifying armored', 'chelonian armored', 'belligerent armored', 'cetacean armored', 'medievalist armored', 'daemonic armored', 'celestial smparticleser armored', 'phalanx armored', 'percussion armored', 'crystalline fortress', 'organic cathedral', 'industrial siege', 'ethereal phantom', 'geological mountain'],
    hullConfigurations: ['broad fortress-like hull', 'massive gauntlet-shaped hull', 'wedge-shaped hull', 'tectonic plate profile', 'penetrating configuration', 'maul-like design', 'layered exoskeletal design', 'tortoise-inspired hull', 'aggressive angular design', 'marine mammal profile', 'bastion design', 'malevolent themed hull', 'stellar demolition configuration', 'hoplite shield-wall design', 'sound barrier silhouette', 'prismatic fortress hull', 'living coral hull', 'brutalist block hull', 'flowing energy hull', 'mountain-like bulk'],
    primaryFeatures: ['shaped like a towering castle', 'featuring articulated finger joints', 'resembling a cumulonimbus formation', 'featuring glossy black angular slopes', 'featuring a reinforced battering prow', 'featuring a massive cylindrical astrolabe head', 'resembling overlapping carapace shields', 'featuring interlocking hexagonal carapace panels', 'featuring serrated bayonet edges', 'featuring hydrodynamic front section', 'featuring multiple crenellated defensive towers', 'featuring twisted horn-like protrusions', 'featuring a spiked neutron-star head', 'featuring interlocking hoplon plates', 'featuring acoustic resonator hull sections', 'featuring crystal spire towers', 'featuring organic growth patterns', 'featuring industrial scaffolding', 'featuring phase-shifting panels', 'featuring geological strata layers'],
    secondaryFeatures: ['circulatory system tubes', 'pneumatic impact pistons', 'barometric pressure chambers', 'plasma circulation channels', 'swept-back deflection plates', 'reinforced stellar grip section', 'reinforced arthropod bulkheads', 'retractable defense ports', 'weapon-studded surfaces', 'fluked stern', 'reinforced portcullis walls', 'talon-shaped weapon mounts', 'reinforced gravitational shaft', 'defensive turrets', 'sonic discharge points', 'quantum resonance chambers', 'bio-luminescent veins', 'mechanical assembly lines', 'ethereal energy conduits', 'tectonic fault lines'],
    colorPrimary: ['deep crimson and obsidian', 'burnished tungsten and cobalt blue', 'pewter gray with electric cyan', 'iridescent obsidian with glowing orange', 'military olive with vermilion', 'lustrous silver with nebula gold', 'chitinous black with warning crimson', 'mossy viridian with antique bronze', 'arterial red with pitch black', 'abyssal azure with alabaster', 'weathered limestone with verdigris copper', 'abyssal black with bioluminescent crimson', 'cosmic violet with astral silver', 'athenian navy with spartan gold', 'timpani gray with cymbal lightning', 'prismatic crystal with aurora sheen', 'living coral with bioluminescent nodes', 'industrial rust with warning stripes', 'phantom mist with energy traces', 'granite grey with mineral veins'],
    weaponArrays: ['multiple turreted hemocyte railguns', 'rotating neutron batteries', 'plasma disruptor arrays', 'geo-thermal artillery', 'forward-mounted siege penetrators', 'rotary quasar cannons', 'tiered mandible gun decks', 'pop-up missile silos', 'gyroscopic gun batteries', 'broadside sonar cannon arrays', 'rotating ballista batteries', 'plasma accelerator arrays', 'supernova bomb launchers', 'point defense laser grids', 'thunder wave batteries', 'quantum disruption cannons', 'bio-plasma projectors', 'industrial forge cannons', 'phase cannon arrays', 'seismic pulse generators'],
    specialSystems: ['vertebral bridge tower', 'power core in wrist position', 'atmospheric monitoring bridge', 'vulcanology tower', 'elevated reconnaissance bridge', 'constellation mapping deck', 'central thorax command spire', 'domed plastron bridge', 'thorn-crowned bridge', 'mammalian command bridge', 'central keep observation bridge', 'horned observation bridge', 'command deck in grip section', 'raised strategos command platform', 'acoustic focusing bridge', 'crystal observatory dome', 'organic neural center', 'industrial command tower', 'ethereal navigation spire', 'geological survey station'],
    defenseFeatures: ['arterial shield generators', 'kinetic barrier projectors', 'weather manipulation emitters', 'heat shield generators', 'sensor array fins', 'gravitational wave field emitters', 'compound radar dome clusters', 'energy barrier projectors', 'plasma javelin arrays', 'echolocation sensor domes', 'portcullis shield generators', 'brimstone shield emitters', 'stellar mass manipulators', 'barrier field projectors', 'tesla amplifier arrays', 'quantum shield matrices', 'bio-regenerative armor', 'industrial blast shields', 'phase shift barriers', 'tectonic armor plates']
  };

  const context = additionalContext ? `\nAdditional creative direction: ${additionalContext}\n` : '';

  return `You are a creative spaceship designer specializing in medium cruiser warships with WILDLY DIVERSE designs.
${context}
Generate EXACTLY ${count} EXTREMELY UNIQUE cruiser spaceship descriptions in CSV format with these columns:
- ship_name: Single powerful word or compound (like "bloodspire" or "ironfist" or "stormbreaker")
- description: A complete prompt following this EXACT structure:

"realistic image of a [ARCHITECTURAL STYLE] warship spacecraft, menacing, battle-ready, futuristic with a [HULL CONFIGURATION] [PRIMARY FEATURES] with [SECONDARY FEATURES] and a [COMMAND STRUCTURE] in [COLOR PRIMARY] [WEAPON ARRAYS] on [WEAPON PLACEMENT] [SPECIAL SYSTEMS] with [VIEW FEATURES] [DEFENSE FEATURES] emitting [ENERGY SIGNATURE] and reflective armor effect ${VIEW_ORIENTATIONS[viewOrientation].text}"

Use this randomization seed for variety: ${userHparticles}
Start numbering from: ${startIndex}

CRITICAL Requirements for MAXIMUM DIVERSITY:
1. Each cruiser MUST have a COMPLETELY UNIQUE architectural philosophy
2. Vary wildly between: biomechanical, geological, mythological, industrial, ethereal
3. Mix unconventional inspirations: musical instruments, natural disasters, ancient ruins, cosmic phenomena
4. Create unique color palettes - no standard military greens/greys only
5. Invent creative weapon systems that match the design theme
6. Names should be powerful, memorable single words or short compounds
7. AVOID generic sci-fi military designs - be bold and experimental

Design inspiration categories:
- Biological: Living ships, organic growth, biological systems
- Geological: Mountain fortresses, crystal formations, energetic structures
- Mythological: Divine weapons, legendary creatures, ancient artifacts
- Industrial: Factory ships, construction vessels, mining platforms
- Ethereal: Energy beings, plasma constructs, quantum structures
- Natural: Storm systems, ocean depths, forest canopies
- Cosmic: Star fragments, nebula clouds, black hole effects

Return ONLY the CSV data with header: ship_name,description
No additional text or formatting.`;
}

// DESTROYER PROMPT STRATEGY (More varied)
function destroyerPromptStrategy(count, startIndex, userHparticles, additionalContext = '', colorSettings = null, viewOrientation = 'isometric') {
  const destroyerFeatures = {
    designConcepts: ['heavy armored huge', 'angular death heavy armored huge', 'crystalline heavy armored huge', 'sleek predator heavy armored huge', 'electromagnetic heavy armored huge', 'phase-shifting heavy armored huge', 'fusion-powered heavy armored huge', 'stealth heavy armored huge', 'insectoid heavy armored huge', 'cryogenic heavy armored huge', 'fusion heavy armored huge', 'dimensional heavy armored huge', 'carrier heavy armored huge', 'cybernetic heavy armored huge', 'gravity heavy armored huge', 'regenerative heavy armored huge', 'chemical heavy armored huge', 'temporal heavy armored huge', 'manufacturing heavy armored huge', 'organic heavy armored huge'],
    hullDesigns: ['long serpent-like hull', 'sharp-edged black hull', 'grown from living bio-crystals', 'swept-back hull design', 'tesla coil arrays running along the spine', 'hull that appears to exist in multiple dimensions', 'solar panel arrays that unfold like metallic wings', 'hull that absorbs all light', 'segmented hull sections', 'ice-blue hull plating', 'exposed plasma conduits', 'hull that phases in and out of reality', 'honeycomb launch bays', 'angular radar-deflecting surfaces', 'exposed neural pathways', 'massive gravitational field generators', 'hull panels that can self-repair', 'hull coated in acid-resistant ceramics', 'chrono-displacement drives', 'industrial fabrication bays'],
    primaryFeatures: ['coiling segmented scales', 'scythe-shaped wings', 'translucent hull segments', 'adaptive camouflage plating', 'generating visible lightning arcs', 'reality-warping weapon systems', 'plasma beam weapons', 'whisper-quiet engines', 'that can articulate independently', 'that generates sub-zero temperatures', 'running along the exterior hull', 'teleportation drives', 'that deploy autonomous drone fighters', 'matte black coating', 'running across the hull surface', 'creating visible space-time distortions', 'using nanotechnology', 'corrosive weapon systems', 'that appears to age and renew cyclically', 'hull covered in construction scaffolding'],
    secondaryFeatures: ['fanged prow with glowing slits', 'multiple plasma cannons', 'that pulse with inner light', 'that shimmers like nebula gas', 'between massive capacitor banks', 'probability field generators', 'powered by miniature star reactors', 'cloaking field generators', 'featuring retractable blade weapons', 'featuring freeze ray weapons', 'glowing bright blue-white', 'weapons that plasma through subspace portals', 'central hive command structure', 'featuring hidden weapon ports', 'featuring AI-controlled weapon systems', 'around the hull', 'featuring modular weapon systems', 'featuring toxic waste disposal units', 'featuring time-dilation weapons', 'featuring automated assembly lines'],
    colorSchemes: ['deep violet and crimson', 'black with red energy cores', 'translucent with inner light', 'nebula gas patterns', 'storm-cloud colored', 'multi-dimensional shimmer', 'orange-yellow solar glow', 'light-absorbing black', 'insectoid amber patterns', 'ice-blue and frost white', 'bright blue-white plasma', 'reality distortion effects', 'honeycomb yellow-black', 'matte black stealth', 'neural pathway glow', 'gravitational distortion', 'self-repairing nanometal', 'acid-resistant ceramic', 'temporal flux patterns', 'industrial grey-orange'],
    weaponSystems: ['heavy missile launchers', 'plasma cannons', 'geometric weapon arrays', 'retractable missile pods', 'tesla coil arrays', 'reality-warping weapons', 'plasma beam weapons', 'cloaking field generators', 'retractable blade weapons', 'freeze ray weapons', 'plasma torpedo launchers', 'teleportation weapons', 'autonomous drone fighters', 'hidden weapon ports', 'AI-controlled weapons', 'gravity well weapons', 'self-repairing weapons', 'corrosive spray nozzles', 'time-dilation weapons', 'matter conversion systems'],
    specialFeatures: ['embedded in lateral fins', 'along the bow', 'that emerge from faceted surfaces', 'adaptive camouflage', 'generating lightning arcs', 'simultaneously existing', 'glowing orange-yellow', 'visual distortions', 'compound sensor arrays', 'liquid nitrogen coolant', 'magnetic containment fields', 'subspace portals', 'distributed weapon arrays', 'silent running capabilities', 'adaptive learning protocols', 'space-time distortions', 'adaptive armor plating', 'chemical spray nozzles', 'cyclically aging hull', 'construction scaffolding'],
    uniqueSystems: ['radar towers with rotating dishes', 'stealth coating', 'living bio-crystals', 'nebula camouflage', 'storm generation', 'dimensional phasing', 'solar reactors', 'light absorption', 'articulated segments', 'cryogenic systems', 'plasma containment', 'reality phasing', 'drone deployment', 'stealth operations', 'neural networks', 'gravitational manipulation', 'nano-regeneration', 'chemical weapons', 'temporal manipulation', 'industrial fabrication']
  };

  const context = additionalContext ? `\nAdditional creative direction: ${additionalContext}\n` : '';

  return `You are a creative spaceship designer specializing in heavy destroyer vessels with RADICAL design diversity.
${context}
Generate EXACTLY ${count} EXTREMELY UNIQUE destroyer spaceship descriptions in CSV format with these columns:
- ship_name: Single fierce word or compound (like "nightsfang" or "voidreaper" or "crystalshard")
- description: A complete prompt following this EXACT structure:

"realistic image of a [DESIGN CONCEPT] destroyer starship with a [HULL DESIGN] featuring [PRIMARY FEATURES] and [SECONDARY FEATURES] with [COLOR SCHEME] [WEAPON SYSTEMS] [SPECIAL FEATURES] and reflective armor effect ${VIEW_ORIENTATIONS[viewOrientation].text}"

Use this randomization seed for variety: ${userHparticles}
Start numbering from: ${startIndex}

CRITICAL Requirements for MAXIMUM DIVERSITY:
1. Each destroyer MUST have a COMPLETELY DIFFERENT design philosophy
2. Explore unconventional concepts: living ships, dimensional vessels, time-ships, factory ships
3. Mix themes: biological horror, crystalline beauty, industrial brutalism, ethereal energy
4. Use unexpected color palettes - avoid military grey/green clichés
5. Create weapon systems that match the ship's unique theme
6. Names should be intimidating single words or short compounds
7. Push boundaries - these are experimental, cutting-edge designs

Design categories to explore:
- Biological: Living ships, parasitic vessels, evolved predators
- Crystalline: Grown crystals, geometric fractals, prismatic forms
- Dimensional: Phase-shifting, reality-bending, quantum uncertainty
- Elemental: Lightning ships, ice vessels, solar powered, energetic
- Industrial: Factory ships, mining vessels, construction platforms
- Temporal: Time-manipulation, age-shifting, chrono-weapons
- Swarm: Hive ships, drone carriers, collective intelligence
- Energy: Plasma beings, light constructs, force fields

Return ONLY the CSV data with header: ship_name,description
No additional text or formatting.`;
}

// BATTLESHIP PROMPT STRATEGY (More varied)
function battleshipPromptStrategy(count, startIndex, userHparticles, additionalContext = '', colorSettings = null, viewOrientation = 'isometric') {
  const battleshipFeatures = {
    fortressTypes: ['colossal fortress', 'massive siege', 'mystic flagship', 'predatory dreadnought', 'icy titan', 'radiant siege', 'stealth', 'radiant flagship', 'gemstone', 'lightning-charged', 'ancient', 'defensive', 'phantom', 'chaotic', 'crystalline', 'cloud-like', 'organic cathedral', 'living mountain', 'quantum fortress', 'stellar engine'],
    hullArchitecture: ['monolithic obsidian hull', 'hammerhead prow design', 'rune-etched cathedral hull', 'dragon-scale hull', 'crystalline fortress hull', 'jagged neon-lit hull', 'translucent phantom hull', 'energy-sculpted hull', 'faceted prismatic hull', 'jagged bolt-shaped hull', 'rune-covered hull', 'broad shield-like prow', 'sleek translucent hull', 'twisted thorn-like hull', 'faceted gem-like hull', 'wispy swirling hull', 'bio-organic cathedral', 'geological formation hull', 'quantum-entangled hull', 'star-forge hull'],
    monumentalFeatures: ['featuring jagged spires', 'featuring reinforced angular plating', 'featuring towering spires', 'featuring a snarling jaw-like prow', 'featuring angular ice shards', 'featuring glowing angular panels', 'featuring flowing tendrils', 'featuring glowing tendrils', 'featuring sharp refractive panels', 'featuring branching tendrils', 'featuring angular etched panels', 'featuring a notched central ridge', 'featuring flowing tendrils', 'featuring gnarled branches', 'featuring sharp angular facets', 'featuring flowing tendrils', 'featuring organic growth spires', 'featuring tectonic plate shifts', 'featuring probability matrices', 'featuring stellar forge cores'],
    commandStructures: ['fortified central bastion', 'segmented cylindrical core', 'glowing sigils', 'spiked dorsal ridges', 'glowing central spire', 'broad fortified base', 'crescent-shaped prow', 'pointed energy core prow', 'glowing octahedral core', 'pointed prow', 'crescent-shaped prow', 'streamlined tail', 'curved bow', 'pulsating nodes', 'glowing central core', 'glowing core', 'living neural center', 'mountain peak command', 'quantum observation deck', 'stellar navigation core'],
    primaryColors: ['deep black with crimson pulse veins', 'storm gray with bronze accents', 'indigo and gold', 'blood red and obsidian', 'pale blue with silver facets', 'deep violet and neon green', 'black with faint amethyst wisps', 'radiant red with gold corona', 'sapphire and ruby', 'stormy blue with silver arcs', 'deep purple with gold sigils', 'dark green with bronze plating', 'shadowy gray with neon green pulses', 'dark red with black veins', 'dark sapphire with ruby accents', 'shadowy gray with neon green wisps', 'organic amber with green veins', 'granite grey with crystal veins', 'quantum blue with probability clouds', 'stellar white with fusion cores'],
    weaponBatteries: ['superheavy plasma turrets', 'orbital ion cannons', 'arcane energy lances', 'spinal-mounted void cannon', 'cryogenic frost cannons', 'massive plasma arrays', 'cloaking pulse emitters', 'plasma plasma cannons', 'laser prism arrays', 'ion storm cannons', 'massive relic cannons', 'heavy turrets', 'cloaking emitters', 'chaos energy cannons', 'laser crystal arrays', 'massive nebula cannons', 'bio-plasma projectors', 'tectonic disruptors', 'quantum probability cannons', 'stellar manipulation arrays'],
    supportSystems: ['command decks with angular viewports', 'shield generators with pulsating fields', 'admiral quarters with stained-glass panels', 'escort hangars with articulated doors', 'command bridges with frosted viewports', 'shield generators with electric fields', 'stealth thrusters with muted energy', 'command decks with radiant viewports', 'long-range scanners with rotating dishes', 'shield generators with electric fields', 'ceremonial decks with glowing runes', 'reinforced hull with angular segments', 'stealth thrusters with faint glow', 'shield generators with unstable fields', 'command bridges with prismatic viewports', 'energy fields with shimmering lights', 'organic neural networks', 'geological sensor arrays', 'quantum entanglement chambers', 'stellar fuel collectors'],
    uniqueElements: ['glowing barrels', 'crackling muzzles', 'radiant beams', 'glowing barrel', 'misty muzzles', 'pulsating beams', 'subtle glow', 'glowing muzzles', 'chromatic beams', 'crackling muzzles', 'ornate barrels', 'rapid-fire barrels', 'pulsating panels', 'glowing barrels', 'radiant beams', 'pulsating muzzles', 'bio-luminescent channels', 'seismic resonators', 'probability field emitters', 'fusion containment fields']
  };

  const context = additionalContext ? `\nAdditional creative direction: ${additionalContext}\n` : '';

  return `You are a creative spaceship designer specializing in massive battleship capital ships with REVOLUTIONARY designs.
${context}
Generate EXACTLY ${count} SUPREMELY UNIQUE battleship descriptions in CSV format with these columns:
- ship_name: Three epic words separated by underscores (like "obsidian_void_citadel" or "celestial_rune_bastion")
- description: A complete prompt following this EXACT structure:

"realistic image of a [FORTRESS TYPE] battleship starship with a [HULL ARCHITECTURE] [MONUMENTAL FEATURES] and a [COMMAND STRUCTURE] in [PRIMARY COLORS] [WEAPON BATTERIES] with [UNIQUE ELEMENTS] [SUPPORT SYSTEMS] and reflective armor effect ${VIEW_ORIENTATIONS[viewOrientation].text}"

Use this randomization seed for variety: ${userHparticles}
Start numbering from: ${startIndex}

CRITICAL Requirements for ULTIMATE DIVERSITY:
1. Each battleship MUST represent a COMPLETELY DIFFERENT civilization or philosophy
2. Mix wildly different aesthetics: organic cathedrals, crystal palaces, void fortresses, living worlds
3. Create epic three-word names that tell a story
4. Use dramatic, non-military color schemes - think cosmic, mystical, geological
5. Design weapon systems that match the ship's unique culture
6. These are the ultimate expressions of their civilizations
7. Push creative boundaries - no generic dreadnoughts

Design philosophies to explore:
- Divine: Cathedral ships, temple fortresses, holy vessels
- Organic: Living world-ships, grown vessels, biological titans
- Crystalline: Geometric perfection, fractal growth, prismatic power
- Elemental: Storm fortresses, volcano ships, ice citadels
- Cosmic: Star harvesters, nebula vessels, black hole ships
- Ancient: Relic vessels, archaeological titans, prehistoric designs
- Quantum: Probability ships, dimension fortresses, reality anchors
- Geological: Mountain ships, tectonic vessels, mineral fortresses

Return ONLY the CSV data with header: ship_name,description
No additional text or formatting.`;
}

// Parse CSV response from API with validation
function parseCSVResponse(csvText, shipType, startIndex, filenamePrefix = '') {
  const lines = csvText.trim().split('\n');
  const entries = [];
  const invalidLines = [];
  
  // Skip header if present
  const startLine = lines[0].toLowerCase().includes('ship_name') ? 1 : 0;
  
  for (let i = startLine; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    
    // Handle CSV parsing with validation
    const match = line.match(/^([^,]+),(.+)$/);
    if (match) {
      const [_, shipName, description] = match;
      
      // Validate data
      const cleanName = shipName.trim().replace(/^"/, '').replace(/"$/, '');
      const cleanDesc = description.trim().replace(/^"/, '').replace(/"$/, '');
      
      // Check if name ended up in description or vice versa
      if (cleanDesc.length < 50 || cleanName.length > 100) {
        invalidLines.push({ line: i + 1, content: line.substring(0, 100) });
        continue;
      }
      
      // Check for common errors
      if (cleanDesc.includes('_') && !cleanName.includes('_')) {
        // Likely swapped
        invalidLines.push({ line: i + 1, content: line.substring(0, 100) });
        continue;
      }
      
      const index = startIndex + entries.length;
      const paddedIndex = String(index).padStart(5, '0');
      
      const prefix = filenamePrefix ? `${filenamePrefix}_` : '';
      entries.push({
        positive: cleanDesc,
        negative: `${prefix}${shipType}_${paddedIndex}_${cleanName}`
      });
    } else {
      invalidLines.push({ line: i + 1, content: line.substring(0, 100) });
    }
  }
  
  if (invalidLines.length > 0) {
    console.log(chalk.yellow(`\n⚠️  Rejected ${invalidLines.length} invalid lines:`));
    invalidLines.slice(0, 3).forEach(inv => {
      console.log(chalk.gray(`  Line ${inv.line}: ${inv.content}...`));
    });
  }
  
  return entries;
}

// Format output according to inspirepack requirements
function formatOutput(entries, isContinuation = false) {
  let result = '';
  
  // If continuation, start with dashes
  if (isContinuation) {
    result = '----\n';
  }
  
  entries.forEach((entry, index) => {
    result += `positive: ${entry.positive}\n\n`;
    result += `negative: ${entry.negative}`;
    
    // Special formatting: more dashes after first entry (unless continuation), none after last
    if (index < entries.length - 1) {
      // If continuation, always use short dashes
      // If not continuation, use long dashes after first entry
      result += (index === 0 && !isContinuation) ? '\n-----------------\n' : '\n----\n';
    }
  });
  return result;
}

// Main generation function with automatic retry logic
async function generatePrompts(anthropic, model, shipType, count, startIndex, userHash, additionalContext, filenamePrefix, isContinuation = false, colorSettings = null, viewOrientation = 'isometric') {
  console.log(chalk.yellow('\n📝 Starting Generation Process...'));
  console.log(chalk.gray(`   Configured: ${MAX_RETRIES} retries, ${RETRY_DELAY_SECONDS}s delay between attempts`));
  
  let allEntries = [];
  let currentIndex = startIndex;
  let remainingCount = count;
  let batchNumber = 1;
  let currentModel = model;
  const maxBatchSize = 20;
  
  const useRandomColors = colorSettings && colorSettings.palette === 'random';
  const useRandomNumColors = colorSettings && colorSettings.numColors === 'random';
  const useRandomShipType = shipType === 'random';
  
  let previewShown = false;
  
  while (remainingCount > 0) {
    const batchSize = Math.min(remainingCount, maxBatchSize);
    
    let currentShipType = shipType;
    let currentColorSettings = colorSettings;
    
    if (useRandomShipType) {
      currentShipType = getRandomShipType();
      console.log(chalk.magenta(`🎲 Random ship type for batch ${batchNumber}: ${SHIP_TYPES[currentShipType].name}`));
    }
    
    if (useRandomColors || useRandomNumColors) {
      if (useRandomColors) {
        const randomSettings = getRandomColorSettings();
        currentColorSettings = {
          palette: randomSettings.palette,
          numColors: useRandomNumColors ? randomSettings.numColors : colorSettings.numColors
        };
        console.log(chalk.magenta(`🎲 Random palette for batch ${batchNumber}: ${COLOR_PALETTES[currentColorSettings.palette].name} (${currentColorSettings.numColors} colors)`));
      } else if (useRandomNumColors) {
        currentColorSettings = {
          ...colorSettings,
          numColors: Math.floor(Math.random() * 3) + 2
        };
        console.log(chalk.magenta(`🎲 Random color count for batch ${batchNumber}: ${currentColorSettings.numColors} colors`));
      }
    }
    
    console.log(chalk.blue(`\n🚀 Generating batch ${batchNumber} (${batchSize} prompts)...`));
    
    let retryCount = 0;
    let success = false;
    
    while (!success) {
      try {
        const systemPrompt = SHIP_TYPES[currentShipType].promptStrategy(batchSize, currentIndex, userHash, additionalContext, currentColorSettings, viewOrientation);
        
        if (!previewShown) {
          console.log(chalk.gray('─'.repeat(60)));
          console.log(chalk.white('Prompt preview: ' + systemPrompt.substring(0, 300) + '...\n'));
          
          const confirm = readlineSync.question('Proceed with generation? (y/n): ');
          if (confirm.toLowerCase() !== 'y') {
            return null;
          }
          previewShown = true;
        }
        
        const response = await anthropic.messages.create({
          model: MODELS[currentModel].name,
          max_tokens: MODELS[model].maxTokens, 
          temperature: 0.9,
          system: systemPrompt,
          messages: [
            {
              role: 'user',
              content: `Generate EXACTLY ${batchSize} spaceship prompts as specified. Be extremely creative and ensure each one is completely unique. Return all ${batchSize} prompts in CSV format with ship_name,description columns.`
            }
          ]
        });
        
        const content = response.content[0].text;
        const entries = parseCSVResponse(content, SHIP_TYPES[currentShipType].filePrefix.replace('_', ''), currentIndex, filenamePrefix);
        
        if (entries.length === 0) {
          console.log(chalk.red('❌ No valid entries generated'));
          throw new Error('Invalid API response - no valid entries');
        }
        
        console.log(chalk.green(`✓ Generated ${entries.length} valid prompts in batch ${batchNumber}`));
        
        allEntries = allEntries.concat(entries);
        currentIndex += entries.length;
        remainingCount -= entries.length;
        
        if (entries.length < batchSize * 0.5 && remainingCount > 0) {
          console.log(chalk.yellow(`⚠️ Generated less than 50% of requested. Will retry...`));
          throw new Error('Insufficient generation');
        }
        
        success = true;
        batchNumber++;
        
        if (remainingCount > 0) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
        
      } catch (error) {
        retryCount++;
        console.error(chalk.red(`\n❌ Error: ${error.message}`));
        
        if (error.message.includes('overloaded') || error.status === 529) {
          console.log(chalk.yellow('⚠️  API is overloaded'));
        }
        
        if (retryCount <= MAX_RETRIES) {
          console.log(chalk.yellow(`🔄 Retrying automatically... (Attempt ${retryCount}/${MAX_RETRIES})`));
          console.log(chalk.gray(`   Waiting ${RETRY_DELAY_SECONDS} seconds...`));
          
          for (let i = RETRY_DELAY_SECONDS; i > 0; i--) {
            process.stdout.write(chalk.gray(`\r   ${i} seconds remaining...`));
            await new Promise(resolve => setTimeout(resolve, 1000));
          }
          console.log('\r' + ' '.repeat(30) + '\r');
          
          continue;
        } else {
          console.log(chalk.red(`\n❌ Automatic retries (${MAX_RETRIES}) exhausted`));
          
          const options = [];
          options.push('Retry manually');
          options.push('Change model and retry');
          if (allEntries.length > 0) {
            options.push('Save what we have and exit');
          }
          options.push('Skip this batch and continue');
          options.push('Abort generation');
          
          const choice = readlineSync.keyInSelect(options, 'What would you like to do?', { cancel: false });
          
          if (choice === 0) {
            // Manual retry - no limit
            console.log(chalk.yellow('Retrying manually...'));
            await new Promise(resolve => setTimeout(resolve, 2000));
            continue;
          } else if (choice === 1) {
            // Change model
            const modelOptions = Object.entries(MODELS).map(([key, value]) => 
              `${value.displayName}`
            );
            const modelIndex = readlineSync.keyInSelect(modelOptions, 'Select new model:', { cancel: false });
            if (modelIndex !== -1) {
              currentModel = Object.keys(MODELS)[modelIndex];
              console.log(chalk.green(`✓ Switched to ${MODELS[currentModel].displayName}`));
            }
            continue;
          } else if (choice === 2 && allEntries.length > 0) {
            // Save and exit
            console.log(chalk.yellow(`Saving ${allEntries.length} prompts...`));
            return formatOutput(allEntries, isContinuation);
          } else if (choice === (allEntries.length > 0 ? 3 : 2)) {
            // Skip batch
            console.log(chalk.yellow('Skipping failed batch...'));
            success = true;
            batchNumber++;
          } else {
            // Abort
            console.log(chalk.red('Generation aborted'));
            return allEntries.length > 0 ? formatOutput(allEntries, isContinuation) : null;
          }
        }
      }
    }
  }
  
  console.log(chalk.green(`\n✅ Total generated: ${allEntries.length} prompts`));
  return formatOutput(allEntries, isContinuation);
}

// Generate Anything function - completely freestyle generation
async function generateAnything(anthropic, modelChoice) {
  try {
    console.log(chalk.cyan('\n✨ Generate Anything Mode'));
    console.log(chalk.gray('─'.repeat(60)));
    console.log(chalk.yellow('Describe what you want to generate (be specific):'));
    console.log(chalk.gray('Example: "sci-fi space station interior elements - crates, panels, computers, machinery"'));
    
    const description = readlineSync.question('\nWhat to generate: ');
    if (!description) {
      console.log(chalk.red('No description provided. Exiting...'));
      return;
    }
    
    // Ask for background preference
    const greyBackground = readlineSync.keyInYN('\nOn plain grey background?');
    
    // Ask for perspective
    const isometricView = readlineSync.keyInYN('In orthographic isometric view?');
    
    // Number of prompts
    let count;
    while (true) {
      count = readlineSync.questionInt('\nHow many prompts to generate: ');
      if (count >= 1) break;
      console.log(chalk.red('Please enter a positive number'));
    }
    
    // Build the system prompt
    let systemPrompt = `You are a creative prompt generator. The user wants you to generate ${count} unique image generation prompts for: "${description}"

Requirements:
1. Each prompt should be detailed and specific
2. Each should be completely unique - no repetitions
3. Be creative and varied in your descriptions
4. Include specific details like colors, materials, styles, moods`;

    if (greyBackground) {
      systemPrompt += '\n5. Each prompt MUST end with "on plain dark-grey background"';
    }
    if (isometricView) {
      systemPrompt += '\n6. Each prompt MUST include "orthographic isometric view" or "isometric view"';
    }

    systemPrompt += `\n\nGenerate the prompts in CSV format with these columns:
- item_name: A creative short name (2-3 words)
- description: The full detailed prompt

Return ONLY the CSV data with header: item_name,description
No additional text or formatting.`;

    // Calculate cost
    const estimatedCost = calculateCost(modelChoice, count);
    console.log(chalk.yellow('\n💰 Cost Estimate'));
    console.log(chalk.gray('─'.repeat(60)));
    console.log(chalk.white(`  Model: ${MODELS[modelChoice].displayName}`));
    console.log(chalk.white(`  Prompts: ${count}`));
    console.log(chalk.green(`  Estimated cost: $${estimatedCost.toFixed(4)}`));
    
    const proceed = readlineSync.keyInYN('\nProceed with generation?');
    if (!proceed) {
      console.log(chalk.yellow('Generation cancelled.'));
      return;
    }
    
    // Generate prompts
    console.log(chalk.yellow('\n📝 Generating prompts...'));
    
    let allEntries = [];
    let remainingCount = count;
    let batchNumber = 1;
    const maxBatchSize = 20;
    
    while (remainingCount > 0) {
      const batchSize = Math.min(remainingCount, maxBatchSize);
      console.log(chalk.blue(`\n🚀 Generating batch ${batchNumber} (${batchSize} prompts)...`));
      
      let retryCount = 0;
      let success = false;
      
      while (!success) {
        try {
          const response = await anthropic.messages.create({
            model: MODELS[modelChoice].name,
            max_tokens: MODELS[modelChoice].maxTokens,
            temperature: 0.9,
            system: systemPrompt,
            messages: [
              {
                role: 'user',
                content: `Generate EXACTLY ${batchSize} unique and creative prompts as specified. Be extremely varied and imaginative.`
              }
            ]
          });
          
          const content = response.content[0].text;
          
          // Parse CSV
          const lines = content.trim().split('\n');
          const startLine = lines[0].toLowerCase().includes('item_name') ? 1 : 0;
          
          for (let i = startLine; i < lines.length; i++) {
            const line = lines[i].trim();
            if (!line) continue;
            
            const match = line.match(/^([^,]+),(.+)$/);
            if (match) {
              const [_, itemName, desc] = match;
              const cleanName = itemName.trim().replace(/^"/, '').replace(/"$/, '');
              const cleanDesc = desc.trim().replace(/^"/, '').replace(/"$/, '');
              
              if (cleanDesc.length > 50) {
                allEntries.push({
                  positive: cleanDesc,
                  negative: `item_${String(allEntries.length + 1).padStart(5, '0')}_${cleanName.replace(/\s+/g, '_')}`
                });
              }
            }
          }
          
          console.log(chalk.green(`✓ Generated ${Math.min(batchSize, lines.length - startLine)} prompts`));
          
          remainingCount -= batchSize;
          batchNumber++;
          success = true;
          
          if (remainingCount > 0) {
            await new Promise(resolve => setTimeout(resolve, 1000));
          }
          
        } catch (error) {
          retryCount++;
          console.error(chalk.red(`\n❌ Error: ${error.message}`));
          
          if (retryCount <= MAX_RETRIES) {
            console.log(chalk.yellow(`🔄 Retrying automatically... (Attempt ${retryCount}/${MAX_RETRIES})`));
            console.log(chalk.gray(`   Waiting ${RETRY_DELAY_SECONDS} seconds...`));
            
            for (let i = RETRY_DELAY_SECONDS; i > 0; i--) {
              process.stdout.write(chalk.gray(`\r   ${i} seconds remaining...`));
              await new Promise(resolve => setTimeout(resolve, 1000));
            }
            console.log('\r' + ' '.repeat(30) + '\r');
            
            continue;
          } else {
            console.log(chalk.red(`\n❌ Automatic retries (${MAX_RETRIES}) exhausted`));
            
            const options = ['Retry manually', 'Cancel'];
            const choice = readlineSync.keyInSelect(options, 'What would you like to do?', { cancel: false });
            
            if (choice === 0) {
              console.log(chalk.yellow('Retrying manually...'));
              await new Promise(resolve => setTimeout(resolve, 2000));
              continue;
            } else {
            console.log(chalk.red('Generation cancelled'));
            if (allEntries.length > 0) {
              const save = readlineSync.keyInYN('Save what was generated?');
              if (save) {
                const formatted = formatOutput(allEntries, false);
                const timestamp = new Date().toISOString().replace(/[:.-]/g, '_').substring(0, 19);
                const filename = `anything_prompts_${timestamp}.txt`;
                await fs.writeFile(filename, formatted);
                console.log(chalk.green(`\n✅ Saved ${allEntries.length} prompts to ${filename}`));
              }
            }
            return;
            }
          }
        }
      }
    }
    
    // Save results
    if (allEntries.length > 0) {
      const formatted = formatOutput(allEntries, false);
      const timestamp = new Date().toISOString().replace(/[:.-]/g, '_').substring(0, 19);
      const filename = `anything_prompts_${timestamp}.txt`;
      await fs.writeFile(filename, formatted);
      
      console.log(chalk.green('\n✅ Generation Complete!'));
      console.log(chalk.gray('─'.repeat(60)));
      console.log(chalk.white(`  📄 File saved: ${chalk.cyan(filename)}`));
      console.log(chalk.white(`  📊 Prompts generated: ${chalk.cyan(allEntries.length)}`));
      console.log(chalk.green(`  💵 Actual cost: ~$${estimatedCost.toFixed(4)}`));
    }
    
  } catch (error) {
    console.error(chalk.red('\n❌ Error in generateAnything:'), error.message);
  }
}

// Function to get custom colors from user
function getCustomColors() {
  console.log(chalk.cyan('\n🎨 Custom Color Configuration'));
  console.log(chalk.gray('─'.repeat(60)));
  console.log(chalk.yellow('Enter colors separated by commas (e.g., bright blue, neon green, silver)'));
  
  const primary = readlineSync.question('Primary colors: ').split(',').map(c => c.trim()).filter(c => c);
  const secondary = readlineSync.question('Secondary colors (or press Enter to skip): ').split(',').map(c => c.trim()).filter(c => c);
  const tertiary = readlineSync.question('Tertiary accent colors (or press Enter to skip): ').split(',').map(c => c.trim()).filter(c => c);
  const quaternary = readlineSync.question('Quaternary detail colors (or press Enter to skip): ').split(',').map(c => c.trim()).filter(c => c);
  
  return {
    primary: primary.length > 0 ? primary : ['silver', 'grey'],
    secondary: secondary.length > 0 ? secondary : [],
    tertiary: tertiary.length > 0 ? tertiary : [],
    quaternary: quaternary.length > 0 ? quaternary : []
  };
}

// Main program
async function main() {
  try {
    printBanner();
    
    // Check if API key is set
    if (!API_KEY || API_KEY === 'sk-ant-api03-YOUR-KEY-HERE') {
      console.log(chalk.red('\n⚠️  Anthropic API key is not set!'));
      console.log(chalk.yellow('   Option 1: set the ANTHROPIC_API_KEY environment variable, or'));
      console.log(chalk.yellow('   Option 2: edit the API_KEY constant near the top of spaceship-generator.js.'));
      console.log(chalk.gray('   Get a key at: https://console.anthropic.com/settings/keys\n'));
      process.exit(1);
    }
    
    const anthropic = new Anthropic({ apiKey: API_KEY });
    
    // Error handling configuration
    console.log(chalk.cyan('⚙️ Error Handling Configuration'));
    console.log(chalk.gray('─'.repeat(60)));
    
    const retriesInput = readlineSync.question('Max retries on error (press Enter for 5): ');
    MAX_RETRIES = retriesInput ? parseInt(retriesInput) : 5;
    console.log(chalk.green(`✓ Max retries set to: ${MAX_RETRIES}`));
    
    const delayInput = readlineSync.question('Pause between retries in seconds (press Enter for 15): ');
    RETRY_DELAY_SECONDS = delayInput ? parseInt(delayInput) : 15;
    console.log(chalk.green(`✓ Retry delay set to: ${RETRY_DELAY_SECONDS} seconds\n`));
    
    // Get user hparticles for randomization
    console.log(chalk.cyan('🔑 User Hparticles Configuration'));
    console.log(chalk.gray('─'.repeat(60)));
    const userHparticlesInput = readlineSync.question('Enter your user hparticles (numbers only, or press Enter for random): ');
    const userHparticles = userHparticlesInput || Date.now().toString();
    console.log(chalk.green(`✓ Using hparticles: ${userHparticles}\n`));
    
    // Select model with menu
    console.log(chalk.cyan('🤖 Select AI Model'));
    console.log(chalk.gray('─'.repeat(60)));
    const modelOptions = Object.entries(MODELS).map(([key, value], index) => {
      const cost = calculateCost(key, 1);
      return `${value.displayName} (~$${cost.toFixed(4)}/prompt)`;
    });
    const modelIndex = readlineSync.keyInSelect(modelOptions, 'Choose model:', { cancel: 'Exit' });
    if (modelIndex === -1) process.exit(0);
    const modelChoice = Object.keys(MODELS)[modelIndex];
    
    // Select generation type
    console.log(chalk.cyan('\n📋 Select Generation Type'));
    console.log(chalk.gray('─'.repeat(60)));
    const generationTypes = [
      '🚀 Spaceship Generation (Original)',
      '✨ Generate Anything (Freestyle)'
    ];
    const genTypeIndex = readlineSync.keyInSelect(generationTypes, 'Choose generation type:', { cancel: 'Exit' });
    if (genTypeIndex === -1) process.exit(0);
    
    // If freestyle generation selected
    if (genTypeIndex === 1) {
      await generateAnything(anthropic, modelChoice);
      return;
    }
    
    // Otherwise continue with spaceship generation
    console.log(chalk.cyan('\n🚀 Select Ship Type'));
    console.log(chalk.gray('─'.repeat(60)));
    const shipOptions = Object.entries(SHIP_TYPES).map(([key, value]) => 
      `${value.name} - ${value.description}`
    );
    shipOptions.push('🎲 RANDOM (changes every 20 prompts, excludes planets)');
    
    const shipIndex = readlineSync.keyInSelect(shipOptions, 'Choose ship type:', { cancel: 'Exit' });
    if (shipIndex === -1) process.exit(0);
    
    let shipChoice;
    if (shipIndex === shipOptions.length - 1) {
      shipChoice = 'random';
    } else {
      shipChoice = Object.keys(SHIP_TYPES)[shipIndex];
    }
    
    // Number of prompts with validation
    console.log(chalk.cyan('\n📊 Generation Settings'));
    console.log(chalk.gray('─'.repeat(60)));
    let count;
    while (true) {
      count = readlineSync.questionInt('How many prompts to generate: ');
      if (count >= 1) break;
      console.log(chalk.red('Please enter a positive number'));
    }
    
    // Starting index
    let startIndex;
    while (true) {
      startIndex = readlineSync.questionInt('Starting number (e.g., 1, 101, 501): ');
      if (startIndex >= 1) break;
      console.log(chalk.red('Please enter a positive number'));
    }
    
    // Check if this is a continuation
    const isContinuation = readlineSync.keyInYN('\nIs this a continuation of a previous generation?');
    
    // Optional prefix for filenames
    const filenamePrefix = readlineSync.question('Filename prefix (optional, press Enter to skip): ');
    
    // COLOR CONFIGURATION SECTION
    console.log(chalk.cyan('\n🎨 Color Configuration'));
    console.log(chalk.gray('─'.repeat(60)));
    
    // Select color palette
    const paletteOptions = Object.entries(COLOR_PALETTES).map(([key, value]) => 
      `${value.name} - ${value.description}`
    );
    const paletteIndex = readlineSync.keyInSelect(paletteOptions, 'Choose color palette:', { cancel: 'Exit' });
    if (paletteIndex === -1) process.exit(0);
    const paletteChoice = Object.keys(COLOR_PALETTES)[paletteIndex];
    
    let colorSettings = { palette: paletteChoice, numColors: 2 };
    
    // If custom colors selected, get them from user
    if (paletteChoice === 'custom') {
      const customColors = getCustomColors();
      COLOR_PALETTES.custom.primary = customColors.primary;
      COLOR_PALETTES.custom.secondary = customColors.secondary;
      COLOR_PALETTES.custom.tertiary = customColors.tertiary;
      COLOR_PALETTES.custom.quaternary = customColors.quaternary;
    }
    
    // If not "none", ask for number of colors
    if (paletteChoice !== 'none') {
      console.log(chalk.cyan('\n🔢 Number of Colors'));
      console.log(chalk.gray('─'.repeat(60)));
      const colorOptions = [
        '2 colors (Primary + Secondary)',
        '3 colors (Primary + Secondary + Tertiary accents)',
        '4 colors (Primary + Secondary + Tertiary + Quaternary details)',
        '🎲 RANDOM (2-4 colors, changes every 20 prompts)'
      ];
      const colorIndex = readlineSync.keyInSelect(colorOptions, 'How many color levels?', { cancel: 'Default (2)' });
      
      if (colorIndex === 3) {
        colorSettings.numColors = 'random';
      } else {
        colorSettings.numColors = colorIndex === -1 ? 2 : colorIndex + 2;
      }
    }
    
    // View orientation selection
    console.log(chalk.cyan('\n📐 View Orientation'));
    console.log(chalk.gray('─'.repeat(60)));
    const viewOptions = Object.entries(VIEW_ORIENTATIONS).map(([key, value]) => 
      `${value.name} - ${value.description}`
    );
    const viewIndex = readlineSync.keyInSelect(viewOptions, 'Choose view orientation:', { cancel: 'Default (Isometric)' });
    const viewOrientation = viewIndex === -1 ? 'isometric' : Object.keys(VIEW_ORIENTATIONS)[viewIndex];
    
    // Additional context
    const additionalContext = readlineSync.question('Any additional creative direction? (press Enter to skip): ');
    
    // Calculate cost estimate
    const estimatedCost = calculateCost(modelChoice, count);
    console.log(chalk.yellow('\n💰 Cost Estimate'));
    console.log(chalk.gray('─'.repeat(60)));
    console.log(chalk.white(`  Model: ${MODELS[modelChoice].displayName}`));
    console.log(chalk.white(`  Ship Type: ${shipChoice === 'random' ? '🎲 RANDOM' : SHIP_TYPES[shipChoice].name}`));
    console.log(chalk.white(`  View: ${VIEW_ORIENTATIONS[viewOrientation].name}`));
    console.log(chalk.white(`  Color Palette: ${COLOR_PALETTES[paletteChoice].name}`));
    if (paletteChoice !== 'none') {
      console.log(chalk.white(`  Color Levels: ${colorSettings.numColors === 'random' ? '🎲 RANDOM (2-4)' : colorSettings.numColors}`));
    }
    console.log(chalk.white(`  Prompts: ${count}`));
    console.log(chalk.green(`  Total cost: $${estimatedCost.toFixed(4)}`));
    console.log();
    
    const proceed = readlineSync.question('Proceed with generation? (y/n): ');
    if (proceed.toLowerCase() !== 'y') {
      console.log(chalk.yellow('Generation cancelled.'));
      process.exit(0);
    }
    
    // Generate prompts
    const result = await generatePrompts(
      anthropic,
      modelChoice,
      shipChoice,
      count,
      startIndex,
      userHparticles,
      additionalContext,
      filenamePrefix,
      isContinuation,
      colorSettings,  // Pass color settings to generation
      viewOrientation  // Pass view orientation
    );
    
    if (result) {
      // Save to file
      const timestamp = new Date().toISOString().replace(/[:.-]/g, '_').substring(0, 19);
      const filename = `${shipChoice}_prompts_${timestamp}.txt`;
      await fs.writeFile(filename, result);
      
      console.log(chalk.green('\n✅ Generation Complete!'));
      console.log(chalk.gray('─'.repeat(60)));
      console.log(chalk.white(`  📄 File saved: ${chalk.cyan(filename)}`));
      console.log(chalk.white(`  📊 Prompts generated: ${chalk.cyan(count)}`));
      console.log(chalk.white(`  🔢 Starting from: ${chalk.cyan(SHIP_TYPES[shipChoice].filePrefix + String(startIndex).padStart(5, '0'))}`));
      if (isContinuation) {
        console.log(chalk.white(`  ➕ Mode: ${chalk.cyan('Continuation (ready to append)')}`));
      }
      if (filenamePrefix) {
        console.log(chalk.white(`  🏷️ Filename prefix: ${chalk.cyan(filenamePrefix)}`));
      }
      console.log(chalk.green(`  💵 Actual cost: ~$${estimatedCost.toFixed(4)}`));
    }
  } catch (error) {
    console.error(chalk.red('\n❌ Error:'), error.message);
    process.exit(1);
  }
}

// Install instructions
console.log(chalk.gray('\nNote: This script requires additional packages.'));
console.log(chalk.gray('Install them with: npm install readline-sync chalk'));
console.log();

// Run the program
main().catch(console.error);