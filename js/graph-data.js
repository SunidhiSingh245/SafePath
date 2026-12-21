// ═══════════════════════════════════════════════════════════
//  SafePath — Preset Graph Data
//  Three city presets: City Grid, Coastal Town, Mountain Road
// ═══════════════════════════════════════════════════════════

const PRESETS = {

  // ── PRESET 1: City Grid (20 nodes, dense connections) ──
  city: {
    name: "City Grid",
    nodes: [
      { id:1,  label:"City Hall",       x:50, y:15 },
      { id:2,  label:"North Station",   x:30, y:15 },
      { id:3,  label:"East Market",     x:70, y:15 },
      { id:4,  label:"Police HQ",       x:20, y:30 },
      { id:5,  label:"Hospital",        x:50, y:30 },
      { id:6,  label:"Fire Station",    x:80, y:30 },
      { id:7,  label:"West Bridge",     x:15, y:50 },
      { id:8,  label:"Central Park",    x:35, y:50 },
      { id:9,  label:"Town Square",     x:65, y:50 },
      { id:10, label:"East Bridge",     x:85, y:50 },
      { id:11, label:"Shelter A",       x:20, y:68 },
      { id:12, label:"School",          x:42, y:68 },
      { id:13, label:"Stadium",         x:60, y:68 },
      { id:14, label:"Mall",            x:80, y:68 },
      { id:15, label:"South Gate A",    x:15, y:83 },
      { id:16, label:"Shelter B",       x:35, y:83 },
      { id:17, label:"Shelter C",       x:55, y:83 },
      { id:18, label:"South Gate B",    x:75, y:83 },
      { id:19, label:"Safe Zone West",  x:25, y:93 },
      { id:20, label:"Safe Zone East",  x:65, y:93 }
    ],
    edges: [
      { id:1,  from:1,  to:2,  weight:4 },
      { id:2,  from:1,  to:3,  weight:4 },
      { id:3,  from:1,  to:5,  weight:3 },
      { id:4,  from:2,  to:4,  weight:3 },
      { id:5,  from:3,  to:6,  weight:3 },
      { id:6,  from:4,  to:7,  weight:5 },
      { id:7,  from:4,  to:8,  weight:4 },
      { id:8,  from:5,  to:8,  weight:3 },
      { id:9,  from:5,  to:9,  weight:3 },
      { id:10, from:6,  to:9,  weight:4 },
      { id:11, from:6,  to:10, weight:5 },
      { id:12, from:7,  to:11, weight:4 },
      { id:13, from:8,  to:11, weight:3 },
      { id:14, from:8,  to:12, weight:3 },
      { id:15, from:9,  to:12, weight:3 },
      { id:16, from:9,  to:13, weight:3 },
      { id:17, from:10, to:14, weight:4 },
      { id:18, from:11, to:15, weight:4 },
      { id:19, from:12, to:16, weight:3 },
      { id:20, from:13, to:17, weight:3 },
      { id:21, from:14, to:18, weight:4 },
      { id:22, from:15, to:19, weight:3 },
      { id:23, from:16, to:19, weight:3 },
      { id:24, from:17, to:20, weight:3 },
      { id:25, from:18, to:20, weight:3 },
      { id:26, from:2,  to:5,  weight:5 },
      { id:27, from:7,  to:8,  weight:4 },
      { id:28, from:9,  to:10, weight:4 }
    ]
  },

  // ── PRESET 2: Coastal Town (linear, bridge-heavy) ──
  coastal: {
    name: "Coastal Town",
    nodes: [
      { id:1,  label:"Lighthouse",      x:12, y:20 },
      { id:2,  label:"North Dock",      x:30, y:15 },
      { id:3,  label:"Ferry Terminal",  x:55, y:12 },
      { id:4,  label:"Harbour Master",  x:78, y:18 },
      { id:5,  label:"Fish Market",     x:20, y:38 },
      { id:6,  label:"Coast Road N",    x:45, y:35 },
      { id:7,  label:"Bridge Toll",     x:70, y:32 },
      { id:8,  label:"Island Node",     x:88, y:40 },
      { id:9,  label:"Beach Resort",    x:15, y:55 },
      { id:10, label:"Promenade",       x:40, y:55 },
      { id:11, label:"Coast Road S",    x:65, y:55 },
      { id:12, label:"Evacuation Port", x:85, y:60 },
      { id:13, label:"Inland Route A",  x:25, y:72 },
      { id:14, label:"Inland Route B",  x:50, y:72 },
      { id:15, label:"Highway Ramp",    x:35, y:88 },
      { id:16, label:"Safe Zone",       x:60, y:88 }
    ],
    edges: [
      { id:1,  from:1,  to:2,  weight:5 },
      { id:2,  from:2,  to:3,  weight:6 },
      { id:3,  from:3,  to:4,  weight:5 },
      { id:4,  from:1,  to:5,  weight:4 },
      { id:5,  from:2,  to:5,  weight:3 },
      { id:6,  from:2,  to:6,  weight:4 },
      { id:7,  from:3,  to:6,  weight:3 },
      { id:8,  from:3,  to:7,  weight:4 },
      { id:9,  from:4,  to:7,  weight:3 },
      { id:10, from:4,  to:8,  weight:6 }, // bridge to island
      { id:11, from:7,  to:8,  weight:5 }, // bridge
      { id:12, from:5,  to:9,  weight:4 },
      { id:13, from:6,  to:10, weight:3 },
      { id:14, from:7,  to:11, weight:3 },
      { id:15, from:8,  to:12, weight:4 },
      { id:16, from:9,  to:10, weight:5 },
      { id:17, from:10, to:11, weight:4 },
      { id:18, from:11, to:12, weight:4 },
      { id:19, from:9,  to:13, weight:5 },
      { id:20, from:10, to:14, weight:4 },
      { id:21, from:13, to:14, weight:4 },
      { id:22, from:13, to:15, weight:4 },
      { id:23, from:14, to:16, weight:3 },
      { id:24, from:15, to:16, weight:4 }
    ]
  },

  // ── PRESET 3: Mountain Road (sparse, critical paths) ──
  mountain: {
    name: "Mountain Road",
    nodes: [
      { id:1,  label:"Summit Camp",     x:50, y:8  },
      { id:2,  label:"North Slope A",   x:30, y:20 },
      { id:3,  label:"North Slope B",   x:70, y:20 },
      { id:4,  label:"Ridge Pass",      x:50, y:33 },
      { id:5,  label:"East Cliff",      x:82, y:38 },
      { id:6,  label:"West Valley",     x:18, y:42 },
      { id:7,  label:"Gorge Bridge",    x:40, y:52 }, // critical bridge
      { id:8,  label:"Tunnel Entry",    x:62, y:52 },
      { id:9,  label:"Lookout Post",    x:25, y:65 },
      { id:10, label:"Ranger Station",  x:55, y:65 },
      { id:11, label:"Forest Trail A",  x:20, y:78 },
      { id:12, label:"Forest Trail B",  x:45, y:78 },
      { id:13, label:"Forest Trail C",  x:70, y:78 },
      { id:14, label:"Valley Floor",    x:35, y:90 },
      { id:15, label:"Safe Zone A",     x:60, y:90 }
    ],
    edges: [
      { id:1,  from:1,  to:2,  weight:6 },
      { id:2,  from:1,  to:3,  weight:6 },
      { id:3,  from:2,  to:4,  weight:5 },
      { id:4,  from:3,  to:4,  weight:5 },
      { id:5,  from:3,  to:5,  weight:7 },
      { id:6,  from:2,  to:6,  weight:6 },
      { id:7,  from:4,  to:7,  weight:4 },
      { id:8,  from:4,  to:8,  weight:4 },
      { id:9,  from:5,  to:8,  weight:6 },
      { id:10, from:6,  to:7,  weight:5 },
      { id:11, from:7,  to:9,  weight:5 }, // gorge bridge is critical
      { id:12, from:8,  to:10, weight:4 },
      { id:13, from:9,  to:11, weight:4 },
      { id:14, from:10, to:12, weight:4 },
      { id:15, from:10, to:13, weight:5 },
      { id:16, from:11, to:14, weight:4 },
      { id:17, from:12, to:14, weight:3 },
      { id:18, from:13, to:15, weight:4 },
      { id:19, from:14, to:15, weight:5 },
      { id:20, from:6,  to:9,  weight:7 }
    ]
  }
};