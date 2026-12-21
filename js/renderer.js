// ═══════════════════════════════════════════════════════════
//  SafePath — Canvas Renderer (FIXED VERSION)
// ═══════════════════════════════════════════════════════════

const Renderer = (() => {

  let canvas, ctx;
  let W = 0, H = 0;
  let PAD = 40;

  let pathAnimOffset = 0;
  let animFrame = null;

  let nodes = {};
  let edges = {};

  let pathNodes = new Set();
  let pathEdges = new Set();
  let bridgeEdges = new Set();
  let articulationPts = new Set();
  let components = [];

  let srcNode = null;
  let dstNode = null;
  let hoveredNode = null;

  const C = {
    bg: '#080c10',
    grid: '#0d1a24',
    edgeNorm: '#1e3448',
    edgePath: '#00e5ff',
    edgeBridge: '#ff6600',
    nodeBase: '#0a2035',
    nodeBorder: '#1e3448',
    nodeHazard: '#ff2020',
    nodeSrc: '#ffdd00',
    nodeDst: '#00ff44',
    nodeAP: '#cc44ff',
    nodeHover: '#ffffff',
    textNode: '#8ab4cc',
    comp: ['#00aaff','#ffaa00','#aa00ff','#00ffaa','#ff00aa','#ffff00']
  };

  function init(canvasEl) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
    startLoop();
  }

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    W = canvas.width = rect.width;
    H = canvas.height = rect.height;
    PAD = Math.min(W, H) * 0.07;
  }

  function toCanvas(px, py) {
    return {
      x: PAD + (px / 100) * (W - PAD * 2),
      y: PAD + (py / 100) * (H - PAD * 2)
    };
  }

  function nodeRadius() {
    return Math.max(12, Math.min(W, H) * 0.022);
  }

  function hitNode(cx, cy) {
    const R = nodeRadius();

    for (const id in nodes) {
      const n = nodes[id];
      const p = toCanvas(n.x, n.y);

      const dx = cx - p.x;
      const dy = cy - p.y;

      if (dx * dx + dy * dy <= (R + 4) * (R + 4)) {
        return Number(id);
      }
    }
    return null;
  }

  function setHover(cx, cy) {
    hoveredNode = hitNode(cx, cy);
    return hoveredNode;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    drawBackground();
    drawGrid();
    drawEdges();
    drawNodes();

    pathAnimOffset = (pathAnimOffset + 0.5) % 24;
  }

  function drawBackground() {
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);
  }

  function drawGrid() {
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 0.5;

    const step = Math.min(W, H) / 12;

    for (let x = 0; x < W; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }

    for (let y = 0; y < H; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
  }

  function drawEdges() {
    for (const id in edges) {
      const e = edges[id];

      const from = nodes[e.from];
      const to = nodes[e.to];
      if (!from || !to) continue;

      const fp = toCanvas(from.x, from.y);
      const tp = toCanvas(to.x, to.y);

      const eid = Number(id);

      const isPath = pathEdges.has(eid);
      const isBridge = bridgeEdges.has(eid);

      // RESET state per edge (IMPORTANT FIX)
      ctx.setLineDash([]);
      ctx.shadowBlur = 0;

      ctx.beginPath();
      ctx.moveTo(fp.x, fp.y);
      ctx.lineTo(tp.x, tp.y);

      if (e.isBlocked) {
        ctx.setLineDash([4, 6]);
        ctx.strokeStyle = '#550000';
        ctx.lineWidth = 2;

      } else if (isPath) {
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = -pathAnimOffset;
        ctx.strokeStyle = C.edgePath;
        ctx.lineWidth = 4;

      } else if (isBridge) {
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = C.edgeBridge;
        ctx.lineWidth = 3;

      } else {
        ctx.strokeStyle = C.edgeNorm;
        ctx.lineWidth = 1.5;
      }

      ctx.stroke();
      ctx.setLineDash([]);

      // label
      const mx = (fp.x + tp.x) / 2;
      const my = (fp.y + tp.y) / 2;

      ctx.fillStyle = isPath ? C.edgePath : '#2a4460';
      ctx.font = `bold ${Math.max(9, nodeRadius() * 0.55)}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(e.weight, mx, my);
    }
  }

  function drawNodes() {
    const R = nodeRadius();

    for (const id in nodes) {
      const n = nodes[id];
      const nid = Number(id);
      const p = toCanvas(n.x, n.y);

      const isHover = hoveredNode === nid;

      // FIX: safe component check
      let compIndex = -1;
      if (Array.isArray(components)) {
        compIndex = components.findIndex(c => Array.isArray(c) && c.includes(nid));
      }

      // reset shadow per node (IMPORTANT FIX)
      ctx.shadowBlur = 0;

      ctx.beginPath();
      ctx.arc(p.x, p.y, R, 0, Math.PI * 2);

      let fill = C.nodeBase;
      let stroke = isHover ? C.nodeHover : C.nodeBorder;

      if (n.isHazard) {
        fill = '#3a0505';
        stroke = C.nodeHazard;
      }

      ctx.fillStyle = fill;
      ctx.fill();

      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();

      // ID text
      ctx.fillStyle = '#8ab4cc';
      ctx.font = `bold ${Math.max(9, R * 0.7)}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(nid, p.x, p.y);
    }
  }

  function startLoop() {
    function loop() {
      draw();
      animFrame = requestAnimationFrame(loop);
    }
    loop();
  }

  return {
    init,
    resize,
    setHover,
    toCanvas,
    nodeRadius
  };

})();