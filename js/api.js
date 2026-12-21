// ═══════════════════════════════════════════════════════════
//  SafePath — API Layer
//  All communication with the C++ backend
// ═══════════════════════════════════════════════════════════

const API = (() => {

  const BASE = 'http://localhost:8080';
  let _online = false;

  // ── Generic fetch wrapper ──────────────────────────────
  async function _post(endpoint, data) {
    const resp = await fetch(BASE + endpoint, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(data)
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return resp.json();
  }

  async function _get(endpoint) {
    const resp = await fetch(BASE + endpoint);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return resp.json();
  }

  // ── PUBLIC METHODS ─────────────────────────────────────

  /**
   * Check if backend is reachable by fetching /api/state
   * Returns true/false
   */
  async function ping() {
    try {
      await _get('/api/state');
      _online = true;
      return true;
    } catch {
      _online = false;
      return false;
    }
  }

  /**
   * Load a full graph into the backend
   * @param {object} graphData - { nodes: [...], edges: [...] }
   */
  async function loadGraph(graphData) {
    return _post('/api/graph', graphData);
  }

  /**
   * Mark or unmark a node as a hazard zone
   * @param {number} nodeId
   * @param {boolean} hazard - true = mark hazard, false = clear
   */
  async function setHazard(nodeId, hazard = true) {
    return _post('/api/hazard', { nodeId, hazard });
  }

  /**
   * Compute safe evacuation path
   * @param {number} src  - source node ID
   * @param {number} dst  - destination node ID
   * @param {string} algo - 'dijkstra' or 'bfs'
   */
  async function findPath(src, dst, algo = 'dijkstra') {
    return _post('/api/path', { src, dst, algo });
  }

  /**
   * Run full DSU + Tarjan analysis
   * Returns { connectivity: {...}, critical: {...} }
   */
  async function analyse() {
    return _get('/api/analysis');
  }

  /**
   * Get current full graph state from backend
   */
  async function getState() {
    return _get('/api/state');
  }

  return { ping, loadGraph, setHazard, findPath, analyse, getState,
           isOnline: () => _online };

})();