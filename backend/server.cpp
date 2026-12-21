/*
╔══════════════════════════════════════════════════════════════╗
║         SafePath: Real-Time Disaster Response System         ║
║                    C++ Backend Server                        ║
║                                                              ║
║  Algorithms:                                                 ║
║   1. BFS          - Unweighted shortest safe path            ║
║   2. Dijkstra     - Weighted shortest safe path              ║
║   3. DSU          - Detect isolated/disconnected zones       ║
║   4. Tarjan       - Find bridges & articulation points       ║
║                                                              ║
║  HTTP API (port 8080):                                       ║
║   POST /api/graph    - Load graph (nodes + edges)            ║
║   POST /api/hazard   - Mark/unmark a hazard node             ║
║   POST /api/path     - Compute safe evacuation path          ║
║   GET  /api/analysis - Full connectivity + critical analysis ║
║   GET  /api/state    - Return current graph state            ║
╚══════════════════════════════════════════════════════════════╝
*/

#include <iostream>
#include <sstream>
#include <string>
#include <vector>
#include <map>
#include <set>
#include <queue>
#include <limits>
#include <algorithm>
#include <functional>
#include <thread>
#include <mutex>
#include <cstring>

// ── Platform socket headers ──────────────────────────────────
#ifdef _WIN32
  #include <winsock2.h>
  #include <ws2tcpip.h>
  #pragma comment(lib, "Ws2_32.lib")
  typedef int socklen_t;
  #define CLOSE_SOCK(s) closesocket(s)
  #define SOCK_BAD      INVALID_SOCKET
  #define SOCK_ERR      SOCKET_ERROR
#else
  #include <sys/socket.h>
  #include <netinet/in.h>
  #include <unistd.h>
  #define SOCKET    int
  #define CLOSE_SOCK(s) close(s)
  #define SOCK_BAD  (-1)
  #define SOCK_ERR  (-1)
#endif

// ── Constants ────────────────────────────────────────────────
static const int    PORT    = 8080;
static const double INF_VAL = std::numeric_limits<double>::infinity();


struct Node {
    int         id;
    std::string label;
    double      x, y;       
    bool        isHazard;
};

struct Edge {
    int    id;
    int    from, to;
    double weight;
    bool   isBlocked;
};

// Shared graph state 
struct Graph {
    std::map<int, Node>              nodes;
    std::map<int, Edge>              edges;
    std::map<int, std::vector<int>>  adj; 
    void clear() {
        nodes.clear();
        edges.clear();
        adj.clear();
    }

    void buildAdj() {
        adj.clear();
        for (auto& kv : edges) {
            adj[kv.second.from].push_back(kv.first);
            adj[kv.second.to  ].push_back(kv.first);
        }
    }

    struct Neighbour { int node, edge; double w; };

    // Returns safe neighbours (skips blocked edges and hazard nodes)
    std::vector<Neighbour> safeNeighbours(int n) const {
        std::vector<Neighbour> res;
        auto it = adj.find(n);
        if (it == adj.end()) return res;
        for (int eid : it->second) {
            const Edge& e = edges.at(eid);
            if (e.isBlocked) continue;
            int other = (e.from == n) ? e.to : e.from;
            if (nodes.at(other).isHazard) continue;
            res.push_back({other, eid, e.weight});
        }
        return res;
    }

    // Returns all neighbours (ignores hazard/blocked - used by Tarjan)
    std::vector<Neighbour> allNeighbours(int n) const {
        std::vector<Neighbour> res;
        auto it = adj.find(n);
        if (it == adj.end()) return res;
        for (int eid : it->second) {
            const Edge& e = edges.at(eid);
            int other = (e.from == n) ? e.to : e.from;
            res.push_back({other, eid, e.weight});
        }
        return res;
    }
} G;

std::mutex G_mutex;


// ════════════════════════════════════════════════════════════
//  ALGORITHM 1: BFS (Breadth-First Search)
//  Purpose: Find shortest path by number of hops (unweighted)
// ════════════════════════════════════════════════════════════

struct PathResult {
    bool             found;
    std::vector<int> nodeSeq;  // node IDs from src to dst
    std::vector<int> edgeSeq;  // edge IDs traversed
    double           totalWeight;
    std::string      algorithm;
};

PathResult runBFS(int src, int dst) {
    PathResult pr;
    pr.found = false;
    pr.totalWeight = 0;
    pr.algorithm = "BFS";

    if (!G.nodes.count(src) || !G.nodes.count(dst)) return pr;
    if (G.nodes.at(src).isHazard || G.nodes.at(dst).isHazard) return pr;

    std::map<int, int> prevNode, prevEdge;
    std::set<int>      visited;
    std::queue<int>    q;

    prevNode[src] = -1;
    prevEdge[src] = -1;
    visited.insert(src);
    q.push(src);

    while (!q.empty()) {
        int cur = q.front(); q.pop();
        if (cur == dst) break;
        for (auto& nb : G.safeNeighbours(cur)) {
            if (!visited.count(nb.node)) {
                visited.insert(nb.node);
                prevNode[nb.node] = cur;
                prevEdge[nb.node] = nb.edge;
                q.push(nb.node);
            }
        }
    }

    if (!prevNode.count(dst)) return pr;

    pr.found = true;
    for (int n = dst; n != src; n = prevNode[n]) {
        pr.nodeSeq.push_back(n);
        pr.edgeSeq.push_back(prevEdge[n]);
        pr.totalWeight += G.edges.at(prevEdge[n]).weight;
    }
    pr.nodeSeq.push_back(src);
    std::reverse(pr.nodeSeq.begin(), pr.nodeSeq.end());
    std::reverse(pr.edgeSeq.begin(), pr.edgeSeq.end());
    return pr;
}


// ════════════════════════════════════════════════════════════
//  ALGORITHM 2: DIJKSTRA'S ALGORITHM
//  Purpose: Find minimum-weight safe evacuation path
// ════════════════════════════════════════════════════════════

PathResult runDijkstra(int src, int dst) {
    PathResult pr;
    pr.found = false;
    pr.totalWeight = 0;
    pr.algorithm = "Dijkstra";

    if (!G.nodes.count(src) || !G.nodes.count(dst)) return pr;
    if (G.nodes.at(src).isHazard || G.nodes.at(dst).isHazard) return pr;

    std::map<int, double> dist;
    std::map<int, int>    prevNode, prevEdge;

    for (auto& kv : G.nodes) dist[kv.first] = INF_VAL;
    dist[src]     = 0;
    prevNode[src] = -1;
    prevEdge[src] = -1;

    // min-heap: (distance, node_id)
    using PD = std::pair<double, int>;
    std::priority_queue<PD, std::vector<PD>, std::greater<PD>> pq;
    pq.push({0.0, src});

    while (!pq.empty()) {
        auto [d, u] = pq.top(); pq.pop();
        if (d > dist[u]) continue;
        if (u == dst)    break;

        for (auto& nb : G.safeNeighbours(u)) {
            double nd = dist[u] + nb.w;
            if (nd < dist[nb.node]) {
                dist[nb.node]    = nd;
                prevNode[nb.node] = u;
                prevEdge[nb.node] = nb.edge;
                pq.push({nd, nb.node});
            }
        }
    }

    if (dist[dst] == INF_VAL) return pr;

    pr.found = true;
    pr.totalWeight = dist[dst];
    for (int n = dst; n != src; n = prevNode[n]) {
        pr.nodeSeq.push_back(n);
        pr.edgeSeq.push_back(prevEdge[n]);
    }
    pr.nodeSeq.push_back(src);
    std::reverse(pr.nodeSeq.begin(), pr.nodeSeq.end());
    std::reverse(pr.edgeSeq.begin(), pr.edgeSeq.end());
    return pr;
}


//DISJOINT SET UNION

struct DSU {
    std::map<int, int> parent, rank_;

    void init(const std::vector<int>& ids) {
        for (int i : ids) { parent[i] = i; rank_[i] = 0; }
    }

    int find(int x) {
        if (parent[x] != x) parent[x] = find(parent[x]); // path compression
        return parent[x];
    }

    void unite(int a, int b) {
        a = find(a); b = find(b);
        if (a == b) return;
        if (rank_[a] < rank_[b]) std::swap(a, b);
        parent[b] = a;
        if (rank_[a] == rank_[b]) rank_[a]++;
    }

    bool connected(int a, int b) { return find(a) == find(b); }
};

struct ConnResult {
    int                        numComponents;
    std::vector<std::vector<int>> components;  
    std::vector<int>           isolatedNodes;
    std::vector<int>           trapZones;      
};

ConnResult runDSU() {
    ConnResult cr;
    cr.numComponents = 0;

    // Only consider safe (non-hazard) nodes
    std::vector<int> safeNodes;
    for (auto& kv : G.nodes)
        if (!kv.second.isHazard) safeNodes.push_back(kv.first);

    DSU dsu;
    dsu.init(safeNodes);

    // Union nodes connected by non-blocked edges
    for (auto& kv : G.edges) {
        const Edge& e = kv.second;
        if (e.isBlocked) continue;
        if (G.nodes.at(e.from).isHazard || G.nodes.at(e.to).isHazard) continue;
        dsu.unite(e.from, e.to);
    }

    // Group nodes by root
    std::map<int, std::vector<int>> compMap;
    for (int n : safeNodes) compMap[dsu.find(n)].push_back(n);

    for (auto& kv : compMap) {
        cr.components.push_back(kv.second);
        cr.numComponents++;
        if ((int)kv.second.size() == 1)
            cr.isolatedNodes.push_back(kv.second[0]);
    }

    cr.trapZones = cr.isolatedNodes;
    return cr;
}

// TARJAN'S ALGORITHM

struct TarjanResult {
    std::vector<int> bridges;          // edge IDs
    std::vector<int> articulationPts;  // node IDs
};

struct TarjanState {
    std::map<int, int> disc, low, parent;
    std::set<int>visited;
    std::set<int>ap;   // articulation points
    std::set<int>br;   // bridge edge IDs
    int timer = 0;
};

void tarjanDFS(int u, int parentEdgeId, TarjanState& ts) {
    ts.visited.insert(u);
    ts.disc[u] = ts.low[u] = ts.timer++;
    int children = 0;

    for (auto& nb : G.allNeighbours(u)) {
        if (G.nodes.at(nb.node).isHazard) continue;  // skip hazard nodes

        if (!ts.visited.count(nb.node)) {
            children++;
            ts.parent[nb.node] = u;
            tarjanDFS(nb.node, nb.edge, ts);

            ts.low[u] = std::min(ts.low[u], ts.low[nb.node]);

            // Articulation point check
            bool isRoot = (ts.parent.find(u) == ts.parent.end());
            if (isRoot && children > 1) ts.ap.insert(u);
            if (!isRoot && ts.low[nb.node] >= ts.disc[u]) ts.ap.insert(u);

            // Bridge check
            if (ts.low[nb.node] > ts.disc[u]) ts.br.insert(nb.edge);

        } else if (nb.edge != parentEdgeId) {
            ts.low[u] = std::min(ts.low[u], ts.disc[nb.node]);
        }
    }
}

TarjanResult runTarjan() {
    TarjanResult tr;
    TarjanState  ts;

    for (auto& kv : G.nodes) {
        if (!kv.second.isHazard && !ts.visited.count(kv.first))
            tarjanDFS(kv.first, -1, ts);
    }

    tr.bridges        = std::vector<int>(ts.br.begin(), ts.br.end());
    tr.articulationPts = std::vector<int>(ts.ap.begin(), ts.ap.end());
    return tr;
}


static std::string jBool(bool b) { return b ? "true" : "false"; }
static std::string jInt (int  i) { return std::to_string(i); }
static std::string jDbl (double d) {
    if (d >= INF_VAL) return "999999";
    std::ostringstream o; o << d; return o.str();
}
static std::string jStr(const std::string& s) {
    std::string o = "\"";
    for (char c : s) {
        if      (c == '"')  o += "\\\"";
        else if (c == '\\') o += "\\\\";
        else                o += c;
    }
    return o + "\"";
}
static std::string jIntArr(const std::vector<int>& v) {
    std::string o = "[";
    for (size_t i = 0; i < v.size(); i++) {
        if (i) o += ",";
        o += std::to_string(v[i]);
    }
    return o + "]";
}

static std::string serialiseGraph() {
    std::ostringstream o;
    o << "{\"nodes\":[";
    bool first = true;
    for (auto& kv : G.nodes) {
        if (!first) o << ","; first = false;
        const Node& n = kv.second;
        o << "{\"id\":" << n.id
          << ",\"label\":" << jStr(n.label)
          << ",\"x\":"    << n.x
          << ",\"y\":"    << n.y
          << ",\"isHazard\":" << jBool(n.isHazard) << "}";
    }
    o << "],\"edges\":[";
    first = true;
    for (auto& kv : G.edges) {
        if (!first) o << ","; first = false;
        const Edge& e = kv.second;
        o << "{\"id\":"        << e.id
          << ",\"from\":"      << e.from
          << ",\"to\":"        << e.to
          << ",\"weight\":"    << e.weight
          << ",\"isBlocked\":" << jBool(e.isBlocked) << "}";
    }
    o << "]}";
    return o.str();
}

static std::string serialisePath(const PathResult& pr) {
    std::ostringstream o;
    o << "{\"found\":"       << jBool(pr.found)
      << ",\"algorithm\":"   << jStr(pr.algorithm)
      << ",\"totalWeight\":" << jDbl(pr.totalWeight)
      << ",\"nodes\":"       << jIntArr(pr.nodeSeq)
      << ",\"edges\":"       << jIntArr(pr.edgeSeq)
      << "}";
    return o.str();
}

static std::string serialiseAnalysis(const ConnResult& cr, const TarjanResult& tr) {
    std::ostringstream o;
    o << "{\"connectivity\":{";
    o << "\"numComponents\":" << cr.numComponents;
    o << ",\"components\":[";
    for (size_t i = 0; i < cr.components.size(); i++) {
        if (i) o << ",";
        o << jIntArr(cr.components[i]);
    }
    o << "]";
    o << ",\"isolatedNodes\":" << jIntArr(cr.isolatedNodes);
    o << ",\"trapZones\":"     << jIntArr(cr.trapZones);
    o << "},\"critical\":{";
    o << "\"bridges\":"            << jIntArr(tr.bridges);
    o << ",\"articulationPoints\":" << jIntArr(tr.articulationPts);
    o << "}}";
    return o.str();
}


//  MINIMAL JSON PARSER (hand-written, no dependencies)


struct JNode {
    enum Type { OBJ, ARR, STR, NUM, BOOL_, NUL } type;
    std::string                         s;
    double                              n   = 0;
    bool                                b   = false;
    std::map<std::string, JNode*>       obj;
    std::vector<JNode*>                 arr;

    ~JNode() {
        for (auto& kv : obj) delete kv.second;
        for (auto*  v : arr) delete v;
    }

    // Safe accessors
    double      num (const std::string& k, double   def=0)    const { auto it=obj.find(k); return (it!=obj.end()&&it->second->type==NUM)   ? it->second->n : def; }
    bool        bl  (const std::string& k, bool     def=false) const { auto it=obj.find(k); return (it!=obj.end()&&it->second->type==BOOL_) ? it->second->b : def; }
    std::string str (const std::string& k, std::string def="") const { auto it=obj.find(k); return (it!=obj.end()&&it->second->type==STR)   ? it->second->s : def; }
    bool        has (const std::string& k) const { return obj.count(k) > 0; }
};

static void skipWS(const std::string& s, size_t& i) {
    while (i < s.size() && (s[i]==' '||s[i]=='\n'||s[i]=='\r'||s[i]=='\t')) i++;
}

static JNode* parseVal(const std::string& s, size_t& i);

static JNode* parseStr(const std::string& s, size_t& i) {
    i++; // skip opening "
    std::string r;
    while (i < s.size() && s[i] != '"') {
        if (s[i] == '\\' && i+1 < s.size()) { i++; r += s[i]; }
        else r += s[i];
        i++;
    }
    if (i < s.size()) i++; // skip closing "
    JNode* v = new JNode; v->type = JNode::STR; v->s = r; return v;
}

static JNode* parseNum(const std::string& s, size_t& i) {
    size_t st = i;
    if (s[i] == '-') i++;
    while (i < s.size() && (isdigit(s[i]) || s[i]=='.' || s[i]=='e' || s[i]=='E' || s[i]=='+' || s[i]=='-')) i++;
    JNode* v = new JNode; v->type = JNode::NUM;
    try { v->n = std::stod(s.substr(st, i-st)); } catch(...) { v->n = 0; }
    return v;
}

static JNode* parseVal(const std::string& s, size_t& i) {
    skipWS(s, i);
    if (i >= s.size()) return nullptr;

    if (s[i] == '"') return parseStr(s, i);

    if (s[i] == '{') {
        i++;
        JNode* v = new JNode; v->type = JNode::OBJ;
        skipWS(s, i);
        while (i < s.size() && s[i] != '}') {
            skipWS(s, i);
            if (s[i] != '"') { i++; continue; }
            JNode* kn = parseStr(s, i);
            std::string key = kn->s; delete kn;
            skipWS(s, i);
            if (i < s.size() && s[i] == ':') i++; // skip colon
            JNode* val = parseVal(s, i);
            if (val) v->obj[key] = val;
            skipWS(s, i);
            if (i < s.size() && s[i] == ',') i++;
            skipWS(s, i);
        }
        if (i < s.size()) i++; // skip }
        return v;
    }

    if (s[i] == '[') {
        i++;
        JNode* v = new JNode; v->type = JNode::ARR;
        skipWS(s, i);
        while (i < s.size() && s[i] != ']') {
            JNode* el = parseVal(s, i);
            if (el) v->arr.push_back(el);
            skipWS(s, i);
            if (i < s.size() && s[i] == ',') i++;
            skipWS(s, i);
        }
        if (i < s.size()) i++; // skip ]
        return v;
    }

    if (i+4 <= s.size() && s.substr(i,4) == "true" ) { i+=4; JNode* v=new JNode; v->type=JNode::BOOL_; v->b=true;  return v; }
    if (i+5 <= s.size() && s.substr(i,5) == "false") { i+=5; JNode* v=new JNode; v->type=JNode::BOOL_; v->b=false; return v; }
    if (i+4 <= s.size() && s.substr(i,4) == "null" ) { i+=4; JNode* v=new JNode; v->type=JNode::NUL;              return v; }

    return parseNum(s, i);
}

static JNode* parseJSON(const std::string& s) {
    size_t i = 0; return parseVal(s, i);
}

//  HTTP HELPERS


static std::string httpResp(int code, const std::string& body,
                             const std::string& ct = "application/json") {
    std::string status;
    if      (code == 200) status = "OK";
    else if (code == 400) status = "Bad Request";
    else if (code == 404) status = "Not Found";
    else                  status = "Internal Server Error";

    std::ostringstream r;
    r << "HTTP/1.1 " << code << " " << status << "\r\n"
      << "Content-Type: "   << ct   << "\r\n"
      << "Content-Length: " << body.size() << "\r\n"
      << "Access-Control-Allow-Origin: *\r\n"
      << "Access-Control-Allow-Methods: GET,POST,OPTIONS\r\n"
      << "Access-Control-Allow-Headers: Content-Type\r\n"
      << "Connection: close\r\n\r\n"
      << body;
    return r.str();
}

struct HttpReq { std::string method, path, body; };

static HttpReq parseHTTP(const std::string& raw) {
    HttpReq req;
    std::istringstream ss(raw);
    ss >> req.method >> req.path;
    auto pos = raw.find("\r\n\r\n");
    if (pos != std::string::npos) req.body = raw.substr(pos + 4);
    return req;
}

static std::string errJson(const std::string& msg) {
    return "{\"error\":" + jStr(msg) + "}";
}
//  REQUEST HANDLERS


// POST /api/graph  — Load full graph from JSON
static std::string handleGraph(const std::string& body) {
    JNode* root = parseJSON(body);
    if (!root || root->type != JNode::OBJ) {
        delete root;
        return httpResp(400, errJson("Invalid JSON body"));
    }

    std::lock_guard<std::mutex> lk(G_mutex);
    G.clear();

    // Parse nodes
    if (root->has("nodes") && root->obj["nodes"]->type == JNode::ARR) {
        for (JNode* jn : root->obj["nodes"]->arr) {
            if (!jn || jn->type != JNode::OBJ) continue;
            Node n;
            n.id       = (int)jn->num("id");
            n.label    = jn->str("label", "N" + std::to_string(n.id));
            n.x        = jn->num("x", 0);
            n.y        = jn->num("y", 0);
            n.isHazard = false;
            G.nodes[n.id] = n;
        }
    }

    // Parse edges
    if (root->has("edges") && root->obj["edges"]->type == JNode::ARR) {
        for (JNode* je : root->obj["edges"]->arr) {
            if (!je || je->type != JNode::OBJ) continue;
            Edge e;
            e.id        = (int)je->num("id");
            e.from      = (int)je->num("from");
            e.to        = (int)je->num("to");
            e.weight    = je->num("weight", 1.0);
            e.isBlocked = false;
            G.edges[e.id] = e;
        }
    }

    G.buildAdj();
    delete root;

    std::ostringstream o;
    o << "{\"status\":\"ok\",\"nodes\":" << G.nodes.size()
      << ",\"edges\":" << G.edges.size() << "}";
    return httpResp(200, o.str());
}

// POST /api/hazard  — Mark or unmark a hazard node
static std::string handleHazard(const std::string& body) {
    JNode* root = parseJSON(body);
    if (!root || root->type != JNode::OBJ) {
        delete root;
        return httpResp(400, errJson("Invalid JSON body"));
    }

    int  nodeId = (int)root->num("nodeId");
    bool hazard =      root->bl ("hazard", true);
    delete root;

    std::lock_guard<std::mutex> lk(G_mutex);
    if (!G.nodes.count(nodeId))
        return httpResp(404, errJson("Node not found"));

    G.nodes[nodeId].isHazard = hazard;

    // Block/unblock adjacent edges based on hazard state
    for (int eid : G.adj[nodeId]) {
        Edge& e = G.edges[eid];
        if (hazard) {
            e.isBlocked = true;
        } else {
            // Unblock only if BOTH endpoints are now safe
            if (!G.nodes[e.from].isHazard && !G.nodes[e.to].isHazard)
                e.isBlocked = false;
        }
    }

    std::ostringstream o;
    o << "{\"status\":\"ok\",\"nodeId\":" << nodeId
      << ",\"hazard\":" << jBool(hazard) << "}";
    return httpResp(200, o.str());
}

// POST /api/path  — Compute safe evacuation path
static std::string handlePath(const std::string& body) {
    JNode* root = parseJSON(body);
    if (!root || root->type != JNode::OBJ) {
        delete root;
        return httpResp(400, errJson("Invalid JSON body"));
    }

    int         src  = (int)root->num("src");
    int         dst  = (int)root->num("dst");
    std::string algo =      root->str("algo", "dijkstra");
    delete root;

    std::lock_guard<std::mutex> lk(G_mutex);
    PathResult pr = (algo == "bfs") ? runBFS(src, dst) : runDijkstra(src, dst);
    return httpResp(200, serialisePath(pr));
}

// GET /api/analysis  — Full DSU + Tarjan analysis
static std::string handleAnalysis() {
    std::lock_guard<std::mutex> lk(G_mutex);
    ConnResult   cr = runDSU();
    TarjanResult tr = runTarjan();
    return httpResp(200, serialiseAnalysis(cr, tr));
}

// GET /api/state  — Return full graph state
static std::string handleState() {
    std::lock_guard<std::mutex> lk(G_mutex);
    return httpResp(200, serialiseGraph());
}



//  CLIENT THREAD

void handleClient(SOCKET sock) {
    char   buf[65536] = {};
    int    total      = 0;

    // Read until we have full headers + body
    while (total < (int)sizeof(buf) - 1) {
        int n = recv(sock, buf + total, (int)sizeof(buf) - 1 - total, 0);
        if (n <= 0) break;
        total += n;
        std::string raw(buf, total);
        auto hdrEnd = raw.find("\r\n\r\n");
        if (hdrEnd == std::string::npos) continue;
        // Check Content-Length
        size_t cl = 0;
        auto clp = raw.find("Content-Length:");
        if (clp != std::string::npos)
            try { cl = std::stoul(raw.substr(clp + 15)); } catch(...) {}
        if (total >= (int)(hdrEnd + 4 + cl)) break;
    }

    std::string raw(buf, total);
    HttpReq req = parseHTTP(raw);
    std::string resp;

    if (req.method == "OPTIONS") {
        resp = httpResp(200, "");
    } else if (req.method == "POST" && req.path == "/api/graph") {
        resp = handleGraph(req.body);
    } else if (req.method == "POST" && req.path == "/api/hazard") {
        resp = handleHazard(req.body);
    } else if (req.method == "POST" && req.path == "/api/path") {
        resp = handlePath(req.body);
    } else if (req.method == "GET"  && req.path == "/api/analysis") {
        resp = handleAnalysis();
    } else if (req.method == "GET"  && req.path == "/api/state") {
        resp = handleState();
    } else {
        resp = httpResp(404, errJson("Endpoint not found"));
    }

    send(sock, resp.c_str(), (int)resp.size(), 0);
    CLOSE_SOCK(sock);
}

//  MAIN — Start HTTP server


int main() {
#ifdef _WIN32
    WSADATA wsa;
    if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0) {
        std::cerr << "[ERROR] WSAStartup failed\n"; return 1;
    }
#endif

    SOCKET srv = socket(AF_INET, SOCK_STREAM, 0);
    if (srv == SOCK_BAD) {
        std::cerr << "[ERROR] socket() failed\n"; return 1;
    }

    int opt = 1;
#ifdef _WIN32
    setsockopt(srv, SOL_SOCKET, SO_REUSEADDR, (char*)&opt, sizeof(opt));
#else
    setsockopt(srv, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));
#endif

    sockaddr_in addr{};
    addr.sin_family      = AF_INET;
    addr.sin_port        = htons(PORT);
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);

    if (bind(srv, (sockaddr*)&addr, sizeof(addr)) == SOCK_ERR) {
        std::cerr << "[ERROR] bind() failed — port " << PORT << " may be in use\n";
        CLOSE_SOCK(srv); return 1;
    }
    listen(srv, 10);

    std::cout << "\n";
    std::cout << "  ╔══════════════════════════════════════════╗\n";
    std::cout << "  ║  SafePath: Disaster Response System      ║\n";
    std::cout << "  ║  Backend Server — C++                    ║\n";
    std::cout << "  ╠══════════════════════════════════════════╣\n";
    std::cout << "  ║  Listening on http://localhost:" << PORT << "      ║\n";
    std::cout << "  ╠══════════════════════════════════════════╣\n";
    std::cout << "  ║  POST /api/graph    Load graph           ║\n";
    std::cout << "  ║  POST /api/hazard   Mark hazard zone     ║\n";
    std::cout << "  ║  POST /api/path     Compute safe path    ║\n";
    std::cout << "  ║  GET  /api/analysis DSU + Tarjan         ║\n";
    std::cout << "  ║  GET  /api/state    Current graph        ║\n";
    std::cout << "  ╚══════════════════════════════════════════╝\n\n";

    while (true) {
        sockaddr_in cli{};
        socklen_t   len = sizeof(cli);
        SOCKET cs = accept(srv, (sockaddr*)&cli, &len);
        if (cs == SOCK_BAD) continue;
        std::thread(handleClient, cs).detach();
    }

    CLOSE_SOCK(srv);
#ifdef _WIN32
    WSACleanup();
#endif
    return 0;
}
