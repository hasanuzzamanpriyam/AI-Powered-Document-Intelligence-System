# AI-Powered Document Intelligence System

A monorepo for an AI-powered document intelligence platform built with Turborepo, featuring document processing, validation, and search capabilities.

## Project Structure

```
document-intelligence/
├── apps/                    # Applications (to be created in later tasks)
│   ├── api/                 # Hono API server
│   └── web/                 # Next.js frontend
├── packages/                # Shared packages (to be created in later tasks)
│   ├── shared/              # Shared types, utilities, and constants
│   ├── api/                 # API client and types
│   ├── web/                 # Web UI components
│   ├── database/            # Prisma schema and database client
│   └── queue/               # BullMQ queue configuration
├── docker/                  # Docker initialization scripts
│   └── init-db.sql          # Database initialization (pgvector, enums)
├── docker-compose.yml       # PostgreSQL (pgvector) and Redis services
├── package.json             # Root package.json with workspace config
├── pnpm-workspace.yaml      # pnpm workspace configuration
├── turbo.json               # Turborepo pipeline configuration
├── tsconfig.base.json       # Base TypeScript configuration
├── .env.example             # Environment variables template
└── .gitignore               # Git ignore rules
```

## Quick Start

### Prerequisites

- Node.js >= 20.0.0
- pnpm 9.4.0
- Docker & Docker Compose

### Installation

1. **Clone and install dependencies:**
   ```bash
   pnpm install
   ```

2. **Start infrastructure services:**
   ```bash
   docker-compose up -d
   ```

3. **Copy environment variables:**
   ```bash
   cp .env.example .env
   # Edit .env with your actual values (especially GEMINI_API_KEY and BETTER_AUTH_SECRET)
   ```

4. **Generate database client and push schema (after database package is added):**
   ```bash
   pnpm db:generate
   pnpm db:push
   ```

5. **Start development servers:**
   ```bash
   pnpm dev
   ```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `NODE_ENV` | Environment mode | `development` |
| `PORT` | API server port | `3000` |
| `API_URL` | API base URL | `http://localhost:3000` |
| `WEB_URL` | Web frontend URL | `http://localhost:3001` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://postgres:postgres@localhost:5432/document_intelligence` |
| `REDIS_URL` | Redis connection string | `redis://localhost:6379` |
| `GEMINI_API_KEY` | Google Gemini API key | Required |
| `GEMINI_MODEL` | Gemini model for generation | `gemini-1.5-flash` |
| `GEMINI_EMBEDDING_MODEL` | Gemini embedding model | `embedding-001` |
| `BETTER_AUTH_SECRET` | Better Auth secret (32+ chars) | Required |
| `BETTER_AUTH_URL` | Better Auth callback URL | `http://localhost:3000` |
| `UPLOAD_DIR` | File upload directory | `./uploads` |
| `MAX_FILE_SIZE` | Max upload size in bytes | `52428800` (50MB) |
| `QUEUE_CONCURRENCY` | Job processing concurrency | `2` |
| `JOB_TIMEOUT` | Job timeout in ms | `300000` |
| `TESSERACT_LANG` | OCR language | `eng` |
| `OCR_DPI` | OCR DPI setting | `300` |

## Available Scripts

| Command | Description |
|---------|-------------|
| `pnpm build` | Build all packages and apps |
| `pnpm dev` | Start all apps in development mode |
| `pnpm lint` | Run linting across all packages |
| `pnpm test` | Run tests across all packages |
| `pnpm test:watch` | Run tests in watch mode |
| `pnpm db:generate` | Generate Prisma client |
| `pnpm db:push` | Push database schema |
| `pnpm db:studio` | Open Prisma Studio |
| `pnpm format` | Format code with Prettier |
| `pnpm check-types` | Type-check all packages |

## API Documentation

Once the API server is running (Task 1.3+), documentation will be available at:
- **API Base URL:** `http://localhost:3000`
- **Health Check:** `GET /health`
- **OpenAPI/Swagger:** `GET /docs` (when implemented)

## Frontend URLs

Once the web app is running (Task 1.4+):
- **Web App:** `http://localhost:3001`
- **Login:** `http://localhost:3001/login`
- **Dashboard:** `http://localhost:3001/dashboard`

## Infrastructure

### PostgreSQL (pgvector)
- **Image:** `pgvector/pgvector:pg16`
- **Port:** 5432
- **Database:** `document_intelligence`
- **User:** `postgres`
- **Password:** `postgres`
- **Extensions:** `vector` (for embeddings)

### Redis
- **Image:** `redis:7-alpine`
- **Port:** 6379
- **Usage:** Caching, BullMQ queues, session storage

## Development Workflow

1. Create feature branch from `main`
2. Make changes following TDD (write tests first)
3. Run `pnpm check-types` and `pnpm lint` before committing
4. Commit with conventional commit messages
5. Open PR for review

## License

Proprietary - All rights reserved