# gRPC Task Queue System

A robust, type-safe distributed task queue system built with **Node.js**, **TypeScript**, **gRPC**, and **BullMQ** (Redis). This project demonstrates a scalable architecture for handling asynchronous background jobs with varying resource requirements (I/O-bound vs CPU-bound).

## Architecture

The system consists of three main components:

1.  **gRPC API Server**: Accepts job submissions and status queries via a strongly-typed gRPC interface. It enqueues jobs into Redis.
2.  **Redis**: Acts as the message broker and state store, powered by BullMQ.
3.  **Worker Service**: Consumes jobs from queues and processes them. It features dynamic concurrency management to optimize for system resources.

## Features

- **gRPC Interface**: Defined via Protocol Buffers (`job.proto`) for strict contract enforcement.
- **Dual Queue Strategy**:
  - `queue-1`: Optimized for I/O-bound tasks (high concurrency).
  - `queue-2`: Optimized for CPU-bound tasks (safe concurrency).
- **Dead Letter Queue (DLQ)**: Failed jobs that exhaust their retries are automatically moved to a `dead-letter-queue` for inspection.
- **Dynamic Configuration**: Clients can specify:
  - `attempts`: Number of retry attempts.
  - `backoff`: Retry strategy (`fixed` or `exponential`) and delay.
- **Dynamic Concurrency**: Automatically detects CPU cores and adjusts worker parallelism:
  - I/O tasks run at `2 * CPU_CORES`.
  - CPU tasks run at `CPU_CORES - 1`.
- **Global Job IDs**: Uniquely identifies jobs across multiple queues (e.g., `q1:123`, `q2:456`).
- **Type Safety**: Full TypeScript support with Zod validation.

## Prerequisites

- **Node.js** (v18+)
- **pnpm** (or npm/yarn)
- **Docker** (for Redis)

## Getting Started

### 1. Installation

```bash
pnpm install
```

### 2. Start Full System (Docker)

To run the entire system (API, Worker, and Redis) in containers:

```bash
docker-compose up --build
```

> **Note**: Includes `.dockerignore` optimization for fast builds.

The gRPC API will be available at `localhost:3000`.

### 3. Start Manually (Development)

Alternatively, you can run services individually:

**Start Redis:**

```bash
docker-compose up -d redis
```

**Terminal 1: gRPC API**

```bash
pnpm start:api
```

**Terminal 2: Workers**

```bash
pnpm start:worker
```

### 4. Running Tests

The project includes scripts to simulate load and verify functionality:

- **Load Test**: Submits 500 jobs and verifies completion.
  ```bash
  npx ts-node scripts/load-test.ts
  ```
- **Job Cancellation**: Verifies cancelling a running/delayed job.
  ```bash
  npx ts-node scripts/test-cancellation.ts
  ```

## Project Structure

- `src/api`: gRPC server and handlers.
- `src/worker`: Worker entry point and processors.
- `src/shared`: Shared utilities (Redis connection, logger, types, queues).
- `src/proto`: Protocol Buffer definitions.
- `scripts`: Helper scripts for testing and debugging.

## Technology Stack

- **Language**: TypeScript
- **Communication**: gRPC (@grpc/grpc-js)
- **Queue Engine**: BullMQ
- **Database**: Redis (ioredis)
- **Logging**: Pino
