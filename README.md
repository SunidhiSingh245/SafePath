# SafePath
A graph-based route-planning project with a C++ HTTP backend, sample map data, and a browser interface prototype. The backend processes graphs, marks hazard nodes, and computes alternative paths. The HTML mockup and JavaScript modules are included as separate frontend pieces.

## Build and run the backend
Ubuntu: `g++ -std=c++17 -pthread backend/server.cpp -o safepath`.

Windows with MinGW GCC: `g++ -std=c++17 backend/server.cpp -o safepath.exe -lws2_32`.

Run the compiled server. It listens locally on port 8080. The backend includes `/api/state`, `/api/analysis`, `/api/graph`, `/api/hazard`, and `/api/path`. Open `frontend/index.html` to view the page mockup.
