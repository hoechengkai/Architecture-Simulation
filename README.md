# Architecture Simulator

This project provides a React and TypeScript architecture editor and trace player for the supplied simulation service.

## Demo video

[<video src="docs/demo.mp4" controls width="800"></video>](https://github.com/user-attachments/assets/e2c3cbf8-1cea-45bf-9c2a-cd70677ae683)

## Quick start with Docker

Docker Desktop or Docker Engine with Compose is required.

```bash
docker compose up --build
```

Open `http://localhost:5173`. The API documentation is available at `http://localhost:8000/docs`.

Stop the containers with:

```bash
docker compose down
```

The host ports can be changed with `.env.example` values.

## Run without Docker

Terminal 1:

```bash
cd simulation-service
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn simulation_service:app --port 8000
```

Terminal 2:

```bash
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`.

## Using the app

The application is seeded with Internet, Web Server and Database. Text commands add, rename and remove nodes and connections.

Examples:

| Command | Result |
|---|---|
| `add node Cache` | Adds a Cache node |
| `connect Web Server to Database` | Adds a directed connection |
| `remove node Cache` | Removes the node and its connections |
| `run simulation` | Runs the external simulation |
| `help` | Lists available commands |

Edges are directed. `connect A to B` creates an edge from A to B.

## Simulation API

The browser calls only same-origin `/api` paths. Vite rewrites `/api` and proxies requests to the backend. This avoids the supplied service CORS limitation.

The app polls for up to 45 seconds, every second. The service receives nodes in stable topological order. It uses the first node as source and the last node as destination, shuffles middle nodes and does not follow architecture connections. Architecture connections and returned trace edges remain separate.

## Testing

```bash
cd frontend
npm test
npm run build
npm run lint
```

With Docker:

```bash
docker compose run --rm --no-deps frontend npm test
```
