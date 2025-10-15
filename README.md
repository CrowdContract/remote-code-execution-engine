# Remote Code Execution Engine (RCEE)

A production-grade, multi-language code execution engine with Docker-based sandboxing, GPU/CUDA support, async job queuing, rate limiting, and observability — built for high-performance computing workloads.

---

## Architecture

```
Client
  │
  ▼
Express HTTP API  ──►  Rate Limiter  ──►  Input Validator
  │
  ├── POST /execute        ──►  Job Queue (async, configurable concurrency)
  ├── POST /execute/sync   ──►  Direct executor (synchronous)
  │
  ▼
Executor Router
  ├── JavaScript  ──►  Node.js vm sandbox (in-process, zero latency)
  ├── Python      ──►  Docker: python:3.11-slim
  ├── C++         ──►  Docker: gcc:13  (g++ -O2)
  └── CUDA        ──►  Docker: nvidia/cuda:12.3.0-devel  (nvcc + --gpus all)

All Docker containers run with:
  --network none        (no internet)
  --memory 128m         (memory cap)
  --cpus 0.5            (CPU cap)
  --pids-limit 64       (fork bomb prevention)
  --read-only           (immutable root filesystem)
  --tmpfs /tmp:size=64m (writable scratch space only)
```

---

## Supported Languages

| Language   | Runtime                          | Notes                          |
|------------|----------------------------------|--------------------------------|
| JavaScript | Node.js 20 vm sandbox            | In-process, fastest path       |
| Python     | python:3.11-slim Docker image    | Full stdlib available          |
| C++        | gcc:13 Docker image              | Compiled with `-O2`            |
| CUDA       | nvidia/cuda:12.3.0-devel         | Requires nvidia-container-toolkit + GPU |

---

## Quick Start

### Prerequisites
- Node.js ≥ 18
- Docker (for Python, C++, CUDA execution)
- NVIDIA Container Toolkit (for CUDA only)

### Install & Run

```bash
git clone <repo>
cd remote-code-execution-engine-main
npm install
npm start
# Server running on http://localhost:3000
```

### Run with Docker Compose

```bash
docker-compose up --build
```

---

## API Reference

### `POST /execute` — Async execution

Submit a job and get a job ID back immediately.

```bash
curl -X POST http://localhost:3000/execute \
  -H "Content-Type: application/json" \
  -d '{"language": "javascript", "code": "console.log(\"Hello, NVIDIA!\");"}'
```

Response:
```json
{
  "jobId": "550e8400-e29b-41d4-a716-446655440000",
  "status": "queued",
  "pollUrl": "/jobs/550e8400-e29b-41d4-a716-446655440000"
}
```

### `POST /execute/sync` — Synchronous execution

Run code and wait for the result.

```bash
curl -X POST http://localhost:3000/execute/sync \
  -H "Content-Type: application/json" \
  -d '{"language": "python", "code": "print(\"GPU-accelerated AI!\")"}'
```

Response:
```json
{
  "language": "python",
  "stdout": "GPU-accelerated AI!",
  "stderr": "",
  "exitCode": 0,
  "durationMs": 312
}
```

### `GET /jobs/:id` — Poll job result

```bash
curl http://localhost:3000/jobs/550e8400-e29b-41d4-a716-446655440000
```

### `GET /metrics` — Execution statistics

```bash
curl http://localhost:3000/metrics
```

Response:
```json
{
  "jobs_total": 42,
  "jobs_success": 40,
  "jobs_failed": 1,
  "jobs_timeout": 1,
  "latency_ms": { "avg": 284.5, "p50": 210, "p95": 890, "p99": 1200 },
  "by_language": { "javascript": 20, "python": 15, "cpp": 5, "cuda": 2 }
}
```

### `GET /health` — Liveness probe
### `GET /ready` — Readiness probe (checks Docker availability)

---

## CUDA Example

```bash
curl -X POST http://localhost:3000/execute/sync \
  -H "Content-Type: application/json" \
  -d '{
    "language": "cuda",
    "code": "#include <stdio.h>\n__global__ void hello() { printf(\"Hello from GPU thread %d!\\n\", threadIdx.x); }\nint main() { hello<<<1,4>>>(); cudaDeviceSynchronize(); return 0; }"
  }'
```

---

## Configuration

All settings are controlled via environment variables (see `.env.example`):

| Variable             | Default  | Description                        |
|----------------------|----------|------------------------------------|
| `PORT`               | `3000`   | HTTP server port                   |
| `EXEC_TIMEOUT_MS`    | `10000`  | Max execution time (ms)            |
| `EXEC_MEMORY_LIMIT`  | `128m`   | Docker memory limit per container  |
| `EXEC_CPU_LIMIT`     | `0.5`    | Docker CPU share per container     |
| `QUEUE_CONCURRENCY`  | `4`      | Max parallel jobs                  |
| `RATE_MAX`           | `30`     | Max requests per window per IP     |
| `RATE_WINDOW_MS`     | `60000`  | Rate limit window (ms)             |
| `LOG_LEVEL`          | `debug`  | Log level: error/warn/info/debug   |

---

## Security Model

- **No network access** inside containers (`--network none`)
- **Memory & CPU hard limits** prevent resource exhaustion
- **PID limit** prevents fork bombs
- **Read-only filesystem** — only `/tmp` is writable
- **Execution timeout** kills runaway processes
- **Input size cap** — 64 KB max code payload
- **Rate limiting** — 30 requests/minute per IP

---

## Running Tests

```bash
node --test tests/
```
