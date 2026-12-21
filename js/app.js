// ═══════════════════════════════════════════════════════════
//  SafePath — Main Application Controller
//  Manages UI state, canvas interaction, API calls
// ═══════════════════════════════════════════════════════════

// ── App State ─────────────────────────────────────────────
const State = {
  mode:       'hazard',   // 'hazard' | 'src' | 'dst' | 'clear'
  srcNode:    null,
  dstNode:    null,
  hazardSet:  new Set(),
  online:     false,
  graphLoaded: false,
  currentPreset: null
};

// ── DOM refs ──────────────────────────────────────────────
const $ = id => document.getElementById(id);

// ── Bootstrap ────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  const canvas = $('mapCanvas');
  Renderer.init(canvas);

  // Canvas interaction
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('click',     onCanvasClick);
  canvas.addEventListener('mouseleave', () => {
    Renderer.setHover(-1, -1);
    $('hoverNode').textContent = 'Hover over node for info';
    $('coordDisplay').textContent = 'X: — Y: —';
  });

  log('System initialised. Click CONNECT SERVER then choose a preset map.', 'ok');
});

// ════════════════════════════════════════════════════════
//  SERVER CONNECTION
// ════════════════════════════════════════════════════════

async function connectBackend() {
  log('Attempting to connect to backend server...');
  const ok = await API.ping();
  if (ok) {
    State.online = true;
    $('statusDot').classList.add('online');
    $('statusTxt').textContent  = 'ONLINE';
    $('btnConnect').textContent = '✓ CONNECTED';
    $('btnConnect').style.borderColor = 'var(--safe)';
    $('btnConnect').style.color       = 'var(--safe)';
    log('Connected to SafePath backend on port 8080', 'ok');
  } else {
    log('Cannot reach backend. Start the server first: ./safepath_server', 'err');
    alert('Cannot reach the C++ backend.\n\nPlease:\n1. Open a terminal in VS Code\n2. cd SafePath/backend\n3. Run: g++ -std=c++17 -O2 -pthread -o safepath_server server.cpp\n4. Run: ./safepath_server\n5. Then click CONNECT SERVER again');
  }
}

// ════════════════════════════════════════════════════════
//  PRESET LOADING
// ════════════════════════════════════════════════════════

async function loadPreset(name) {
  if (!State.online) {
    log('Connect to server first!', 'err');
    alert('Please connect to the server first by clicking CONNECT SERVER');
    return;
  }

  const preset = PRESETS[name];
  if (!preset) return;

  // Reset state
  State.srcNode     = null;
  State.dstNode     = null;
  State.hazardSet   = new Set();
  State.currentPreset = name;

  try {
    log(`Loading preset: ${preset.name}...`);
    const result = await API.loadGraph(preset);
    log(`Graph loaded: ${result.nodes} nodes, ${result.edges} edges`, 'ok');

    // Update renderer
    Renderer.setGraph(preset.nodes, preset.edges);
    Renderer.setEndpoints(null, null);
    Renderer.clearHighlights();

    // Update UI
    updateSelectionUI();
    clearResults();
    hideMapHint();
    State.graphLoaded = true;

    log(`Preset "${preset.name}" ready. Mark hazards and find evacuation paths.`, 'ok');
  } catch(e) {
    log(`Failed to load graph: ${e.message}`, 'err');
  }
}

// ════════════════════════════════════════════════════════
//  INTERACTION MODE
// ════════════════════════════════════════════════════════

function setMode(mode) {
  State.mode = mode;
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
  $('mode' + mode.charAt(0).toUpperCase() + mode.slice(1)).classList.add('active');

  const modeLabels = {
    hazard: 'Click nodes to mark hazard zones',
    src:    'Click a node to set as evacuation SOURCE',
    dst:    'Click a node to set as evacuation DESTINATION',
    clear:  'Click hazard nodes to clear them'
  };
  log(modeLabels[mode]);
}

// ════════════════════════════════════════════════════════
//  CANVAS EVENTS
// ════════════════════════════════════════════════════════

function onMouseMove(e) {
  const rect = e.target.getBoundingClientRect();
  const cx   = e.clientX - rect.left;
  const cy   = e.clientY - rect.top;
  const gp   = Renderer.toGraph(cx, cy);

  $('coordDisplay').textContent = `X: ${gp.x.toFixed(1)} Y: ${gp.y.toFixed(1)}`;

  const nodeId = Renderer.setHover(cx, cy);
  if (nodeId !== null) {
    const nodes  = Renderer.getNodes();
    const n      = nodes[nodeId];
    const status = n.isHazard ? '☣ HAZARD' : (State.srcNode===nodeId ? '◉ SOURCE' : (State.dstNode===nodeId ? '◎ DEST' : '✓ Safe'));
    $('hoverNode').textContent = `Node ${nodeId}: ${n.label} [${status}]`;
    e.target.style.cursor = 'pointer';
  } else {
    $('hoverNode').textContent = 'Hover over node for info';
    e.target.style.cursor = 'crosshair';
  }
}

async function onCanvasClick(e) {
  if (!State.graphLoaded) return;

  const rect   = e.target.getBoundingClientRect();
  const cx     = e.clientX - rect.left;
  const cy     = e.clientY - rect.top;
  const nodeId = Renderer.hitNode(cx, cy);

  if (nodeId === null) return;

  const nodes = Renderer.getNodes();
  const node  = nodes[nodeId];
  if (!node) return;

  switch (State.mode) {
    case 'hazard':
      await markHazard(nodeId, true);
      break;

    case 'clear':
      if (node.isHazard) await markHazard(nodeId, false);
      else log(`Node ${nodeId} is not a hazard`, 'warn');
      break;

    case 'src':
      if (node.isHazard) { log(`Cannot set hazard node as source`, 'err'); return; }
      State.srcNode = nodeId;
      Renderer.setEndpoints(State.srcNode, State.dstNode);
      log(`Source set: Node ${nodeId} (${node.label})`);
      updateSelectionUI();
      setMode('dst'); // auto-switch to destination selection
      break;

    case 'dst':
      if (node.isHazard) { log(`Cannot set hazard node as destination`, 'err'); return; }
      if (nodeId === State.srcNode) { log('Source and destination cannot be the same', 'err'); return; }
      State.dstNode = nodeId;
      Renderer.setEndpoints(State.srcNode, State.dstNode);
      log(`Destination set: Node ${nodeId} (${node.label})`);
      updateSelectionUI();
      setMode('hazard'); // reset mode
      break;
  }
}

// ════════════════════════════════════════════════════════
//  HAZARD MARKING
// ════════════════════════════════════════════════════════

async function markHazard(nodeId, isHazard) {
  if (!State.online) return;

  // Cannot hazard the source or destination
  if (isHazard && (nodeId === State.srcNode || nodeId === State.dstNode)) {
    log(`Cannot mark source/destination as hazard`, 'err');
    return;
  }

  try {
    await API.setHazard(nodeId, isHazard);
    Renderer.updateNode(nodeId, { isHazard });

    // Update edges connected to this node
    const edges = Renderer.getEdges();
    for (const eid in edges) {
      const e = edges[eid];
      if (e.from === nodeId || e.to === nodeId) {
        if (isHazard) {
          Renderer.updateEdge(parseInt(eid), { isBlocked: true });
        } else {
          const nodes = Renderer.getNodes();
          const bothSafe = !nodes[e.from].isHazard && !nodes[e.to].isHazard;
          if (bothSafe) Renderer.updateEdge(parseInt(eid), { isBlocked: false });
        }
      }
    }

    if (isHazard) {
      State.hazardSet.add(nodeId);
      log(`☣ Hazard marked: Node ${nodeId}`, 'warn');
    } else {
      State.hazardSet.delete(nodeId);
      log(`✓ Hazard cleared: Node ${nodeId}`, 'ok');
    }

    updateSelectionUI();

    // Auto re-run analysis if it was done before
    // (optional: uncomment to auto-refresh)
    // await runAnalysis();

  } catch(e) {
    log(`Hazard update failed: ${e.message}`, 'err');
  }
}

// ════════════════════════════════════════════════════════
//  COMPUTE PATH
// ════════════════════════════════════════════════════════

async function computePath() {
  if (!State.online) { log('Server offline', 'err'); return; }
  if (!State.graphLoaded) { log('Load a map first', 'err'); return; }

  if (!State.srcNode) { log('Set a SOURCE node first (click ◉ SET SOURCE)', 'warn'); return; }
  if (!State.dstNode) { log('Set a DESTINATION node first (click ◎ SET DEST)', 'warn'); return; }

  const algo = document.querySelector('input[name="algo"]:checked').value;
  log(`Computing ${algo.toUpperCase()} path from node ${State.srcNode} to ${State.dstNode}...`);

  try {
    const result = await API.findPath(State.srcNode, State.dstNode, algo);
    displayPathResult(result);

    if (result.found) {
      Renderer.setPath(result.nodes, result.edges);
      log(`✓ Path found! ${result.nodes.length} nodes, weight=${result.totalWeight.toFixed(1)}`, 'ok');
      $('pathCard').classList.add('path-found-flash');
      setTimeout(() => $('pathCard').classList.remove('path-found-flash'), 600);
    } else {
      Renderer.setPath([], []);
      log(`✗ No safe path found — area may be isolated`, 'err');
    }
  } catch(e) {
    log(`Path computation failed: ${e.message}`, 'err');
  }
}

// ════════════════════════════════════════════════════════
//  FULL ANALYSIS (DSU + TARJAN)
// ════════════════════════════════════════════════════════

async function runAnalysis() {
  if (!State.online) { log('Server offline', 'err'); return; }
  if (!State.graphLoaded) { log('Load a map first', 'err'); return; }

  log('Running full analysis: DSU (connectivity) + Tarjan (critical infra)...');

  try {
    const result = await API.analyse();
    Renderer.setAnalysis(result.connectivity, result.critical);
    displayConnResult(result.connectivity);
    displayCritResult(result.critical);
    log(`✓ Analysis complete: ${result.connectivity.numComponents} components, ${result.critical.bridges.length} bridges, ${result.critical.articulationPoints.length} APs`, 'ok');
  } catch(e) {
    log(`Analysis failed: ${e.message}`, 'err');
  }
}

// ════════════════════════════════════════════════════════
//  RESET
// ════════════════════════════════════════════════════════

async function resetAll() {
  if (!State.graphLoaded) return;

  // Reload the current preset
  if (State.currentPreset) {
    State.srcNode   = null;
    State.dstNode   = null;
    State.hazardSet = new Set();
    Renderer.clearHighlights();
    clearResults();
    await loadPreset(State.currentPreset);
    log('Reset complete — all hazards cleared', 'ok');
  }
}

// ════════════════════════════════════════════════════════
//  DISPLAY HELPERS
// ════════════════════════════════════════════════════════

function displayPathResult(pr) {
  const el = $('pathResult');
  const badge = $('algoBadge');
  badge.textContent = pr.algorithm;

  if (!pr.found) {
    el.innerHTML = `
      <div style="color:var(--danger);font-family:var(--mono);font-size:12px;padding:8px 0;">
        ✗ NO SAFE PATH FOUND<br>
        <span style="color:var(--text3);font-size:10px;margin-top:4px;display:block;">
          The destination may be isolated or surrounded by hazards.
          Try clearing some hazard zones or choosing different endpoints.
        </span>
      </div>`;
    return;
  }

  const nodes   = Renderer.getNodes();
  const nodeNames = pr.nodes.map(id => {
    const n = nodes[id];
    return `<span class="path-node-chip" title="${n ? n.label : ''}">${id}</span>`;
  }).join(' → ');

  el.innerHTML = `
    <div class="path-stat"><span class="ps-label">Status</span>     <span class="ps-val" style="color:var(--safe)">✓ FOUND</span></div>
    <div class="path-stat"><span class="ps-label">Algorithm</span>   <span class="ps-val">${pr.algorithm}</span></div>
    <div class="path-stat"><span class="ps-label">Total Weight</span><span class="ps-val">${pr.totalWeight.toFixed(1)} units</span></div>
    <div class="path-stat"><span class="ps-label">Hops</span>        <span class="ps-val">${pr.nodes.length - 1} roads</span></div>
    <div class="path-stat"><span class="ps-label">Nodes</span>       <span class="ps-val">${pr.nodes.length}</span></div>
    <div class="path-nodes">Route: ${nodeNames}</div>`;
}

function displayConnResult(cr) {
  const el = $('connResult');
  const nodes = Renderer.getNodes();

  let html = `
    <div class="path-stat"><span class="ps-label">Components</span><span class="ps-val">${cr.numComponents}</span></div>
    <div class="path-stat"><span class="ps-label">Isolated</span>  <span class="ps-val" style="color:${cr.isolatedNodes.length?'var(--danger)':'var(--safe)'}">${cr.isolatedNodes.length}</span></div>
    <div style="margin-top:8px;">`;

  cr.components.forEach((comp, i) => {
    const isTrap = comp.length === 1;
    const names  = comp.map(id => nodes[id] ? nodes[id].label : `N${id}`).join(', ');
    html += `
      <div class="comp-row">
        <span class="comp-id">Z${i+1}</span>
        <span class="comp-nodes">${names}</span>
        ${isTrap ? '<span class="trap-badge">TRAPPED</span>' : ''}
      </div>`;
  });

  if (cr.isolatedNodes.length > 0) {
    html += `<div style="margin-top:8px;color:var(--danger);font-size:10px;font-family:var(--mono);">
      ⚠ ${cr.isolatedNodes.length} zone(s) are completely isolated!</div>`;
  }

  html += '</div>';
  el.innerHTML = html;
}

function displayCritResult(cr) {
  const el    = $('critResult');
  const edges = Renderer.getEdges();
  const nodes = Renderer.getNodes();

  let html = `
    <div class="path-stat"><span class="ps-label">Critical Bridges</span>  <span class="ps-val" style="color:var(--bridge)">${cr.bridges.length}</span></div>
    <div class="path-stat"><span class="ps-label">Articulation Pts</span>  <span class="ps-val" style="color:var(--art)">${cr.articulationPoints.length}</span></div>`;

  if (cr.bridges.length > 0) {
    html += `<div class="crit-section" style="margin-top:8px;">
      <div class="crit-section-lbl">BRIDGE ROADS (removing these disconnects the network)</div>`;
    cr.bridges.forEach(eid => {
      const e = edges[eid];
      if (!e) return;
      const fn = nodes[e.from], tn = nodes[e.to];
      const label = fn && tn ? `${fn.label} ↔ ${tn.label}` : `Edge ${eid}`;
      html += `<span class="crit-chip bridge">Edge ${eid}: ${label}</span>`;
    });
    html += '</div>';
  }

  if (cr.articulationPoints.length > 0) {
    html += `<div class="crit-section" style="margin-top:6px;">
      <div class="crit-section-lbl">ARTICULATION POINTS (critical intersections)</div>`;
    cr.articulationPoints.forEach(nid => {
      const n = nodes[nid];
      html += `<span class="crit-chip ap">Node ${nid}: ${n ? n.label : ''}</span>`;
    });
    html += '</div>';
  }

  if (cr.bridges.length === 0 && cr.articulationPoints.length === 0) {
    html += `<div style="margin-top:8px;color:var(--safe);font-size:11px;font-family:var(--mono);">
      ✓ No critical infrastructure detected — network is robust</div>`;
  }

  el.innerHTML = html;
}

// ════════════════════════════════════════════════════════
//  UTILITY
// ════════════════════════════════════════════════════════

function updateSelectionUI() {
  const nodes = Renderer.getNodes();
  $('selSrc').textContent     = State.srcNode ? `Node ${State.srcNode}` : '—';
  $('selDst').textContent     = State.dstNode ? `Node ${State.dstNode}` : '—';
  $('selHazards').textContent = State.hazardSet.size;
}

function clearResults() {
  $('pathResult').innerHTML = '<div class="no-result">Run path search to see results</div>';
  $('connResult').innerHTML = '<div class="no-result">Run analysis to see connectivity</div>';
  $('critResult').innerHTML = '<div class="no-result">Run analysis to identify critical roads</div>';
  $('algoBadge').textContent = '—';
}

function hideMapHint() {
  $('mapHint').classList.add('hidden');
  setTimeout(() => { $('mapHint').style.display = 'none'; }, 400);
}

// Log system (rotating messages in footer)
const logQueue = [];
function log(msg, type = '') {
  const el   = $('logMsgs');
  const entry = document.createElement('span');
  entry.className   = 'log-entry' + (type ? ' ' + type : '');
  const time = new Date().toTimeString().slice(0, 8);
  entry.textContent = `[${time}] ${msg}`;

  // Keep last 3 messages visible
  logQueue.push(entry);
  if (logQueue.length > 3) logQueue.shift().remove();

  el.innerHTML = '';
  logQueue.forEach(e => el.appendChild(e));
  console.log(`[SafePath] ${msg}`);
}