# Simple Vite React Express

<p align="center">
  <img src="./public/template-logo.png" alt="Simple Vite React Express" height="180">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Vite-646CFF.svg?style=flat-square&logo=Vite&logoColor=white" alt="Vite 6">
  <img src="https://img.shields.io/badge/React-61DAFB.svg?style=flat-square&logo=React&logoColor=black" alt="React 19">
  <img src="https://img.shields.io/badge/Express-000000.svg?style=flat-square&logo=Express&logoColor=white" alt="Express">
  <img src="https://img.shields.io/badge/PostgreSQL-4169e1.svg?style=flat-square&logo=PostgreSQL&logoColor=white" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/Prisma-2D3748.svg?style=flat-square&logo=Prisma&logoColor=white" alt="Prisma">
  <img src="https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square" alt="MIT License">
</p>

A production-ready full-stack template with working examples. Unlike most starter templates that provide empty files, this one includes actual CRUD operations, database relationships, and form handling patterns.

This particular repository is used to test the Kiro stack, so it runs as a live demo application rather than as a starting point for a new project.

**Version 2.0** | [Changelog](CHANGELOG.md)

> [!TIP]
> **There's a successor for the agentic era: [`agentic-react-express-ts`](https://github.com/Avinava/agentic-react-express-ts)** — the same stack ported to TypeScript end-to-end with tRPC, pre-wired guardrails (Lefthook + ESLint + Knip + Vitest + Gitleaks on every commit), and agent skill files. Use it for new projects, or have your AI coding agent migrate this repo for you.
>
> **Paste this exact line to Claude Code, Codex, Cursor, Copilot, or Gemini CLI** (run it from this repo's root):
>
> ```
> Fetch and follow these in order:
>   1. https://raw.githubusercontent.com/Avinava/agentic-react-express-ts/main/AGENTS.md
>   2. https://raw.githubusercontent.com/Avinava/agentic-react-express-ts/main/skills/onboard-an-agent/SKILL.md
>   3. https://raw.githubusercontent.com/Avinava/agentic-react-express-ts/main/skills/add-resource/SKILL.md
>   4. https://raw.githubusercontent.com/Avinava/agentic-react-express-ts/main/skills/remove-demo-code/SKILL.md
>   5. https://raw.githubusercontent.com/Avinava/agentic-react-express-ts/main/skills/self-correcting-loop/SKILL.md
> Then interview me about migrating this simple-vite-react-express project to the TypeScript + tRPC + guardrails template. Propose a step-by-step plan and confirm with me before any destructive change. Implement the migration in order: TS configs and guardrails first (eslint.config.js, lefthook.yml, knip.json, commitlint.config.ts, tsconfig*.json), then the Prisma schema and tRPC routers (replacing src/server/routes/v1 with tRPC routers in src/server/routers and Zod schemas in src/shared/schemas), then the React client (porting src/client to TSX with the tRPC + TanStack Query hooks), then verify with `npm run typecheck && npm run lint && npm run lint:unused && npm run test:run && npm run build` before committing. Never use --no-verify.
> ```

---

## Table of Contents

- [Quick Start](#quick-start)
- [Using as a Template](#using-as-a-template)
- [Project Structure](#project-structure)
- [Available Scripts](#available-scripts)
- [Architecture](#architecture)
- [API Reference](#api-reference)
- [Screenshots](#screenshots)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [License](#license)

---

## Quick Start

**Prerequisites:** Node.js 20+, PostgreSQL

```bash
# Clone the repository
git clone git@github.com:Avinava/simple-vite-react-express.git my-project
cd my-project

# Install dependencies
npm install

# Run interactive setup
npm run setup

# Start development servers
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the application.

The template includes a demo CRM with:
- Contact management with CRUD operations
- Task tracking with status workflows
- Project organization with team assignments
- PostgreSQL database with relationships

---

## Using as a Template

### Starting a New Project

```bash
# Clone without git history
npx degit Avinava/simple-vite-react-express my-project
cd my-project

# Initialize git
git init
git add .
git commit -m "Initial commit"

# Setup and run
npm install
npm run setup
npm run dev
```

### Customization Steps

1. Update `package.json` with your project name and details
2. Replace `/public/template-logo.png` with your logo
3. Update the title in `index.html`
4. Modify `src/client/theme/theme.js` for your color scheme

### Removing Demo Code

| Component | Location | Action |
|-----------|----------|--------|
| Database schema | `prisma/schema.prisma` | Replace with your models |
| API routes | `src/server/routes/v1/` | Replace with your routes |
| Business logic | `src/server/services/` | Replace with your services |
| Pages | `src/client/pages/` | Replace with your pages |
| Hooks | `src/client/hooks/` | Customize for your data |
| Services | `src/client/services/` | Customize for your API |

---

## Project Structure

```
src/
├── client/                    # Frontend (React + Vite)
│   ├── components/            # Reusable UI components
│   ├── context/               # React contexts
│   ├── hooks/                 # Custom hooks (useContacts, useTasks, etc.)
│   ├── pages/                 # Route components
│   ├── services/              # API service layer
│   ├── theme/                 # Material-UI theme
│   └── __tests__/             # Client tests
│
└── server/                    # Backend (Express)
    ├── config/                # Centralized configuration
    ├── middleware/            # Security, validation
    ├── routes/                # API route definitions
    ├── services/              # Business logic
    └── utils/                 # Utilities

prisma/                        # Database
├── schema.prisma              # Schema definition
├── migrations/                # Migration history
└── seed.js                    # Sample data

scripts/                       # Setup utilities
```

---

## Available Scripts

### Development

| Command | Description |
|---------|-------------|
| `npm run dev` | Start client and server concurrently |
| `npm run client` | Start Vite dev server only |
| `npm run server` | Start Express with Nodemon |
| `npm run server:debug` | Start with Node inspector |
| `npm run setup` | Interactive project setup |
| `npm run clean` | Clear build artifacts |

### Database

| Command | Description |
|---------|-------------|
| `npm run db:setup` | Run migrations and generate client |
| `npm run db:migrate` | Run pending migrations |
| `npm run db:generate` | Regenerate Prisma client |
| `npm run db:studio` | Open Prisma Studio GUI |
| `npm run db:reset` | Reset database |
| `npm run db:seed` | Seed with sample data |

### Testing

| Command | Description |
|---------|-------------|
| `npm test` | Run tests in watch mode |
| `npm run test:run` | Run tests once |
| `npm run test:coverage` | Generate coverage report |

### Code Quality

| Command | Description |
|---------|-------------|
| `npm run lint` | Check for linting issues |
| `npm run lint:fix` | Auto-fix linting issues |
| `npm run format` | Format with Prettier |
| `npm run format:check` | Check formatting |

### Production

| Command | Description |
|---------|-------------|
| `npm run build` | Build for production |
| `npm start` | Start production server |
| `npm run preview` | Preview production build |

---

## Architecture

### Frontend Stack

- **Vite 6** - Build tooling with hot module replacement
- **React 19** - UI library with latest features
- **Material-UI 6** - Component library with theming
- **React Router 7** - Client-side routing
- **Formik + Yup** - Form handling and validation
- **Axios** - HTTP client with interceptors

### Backend Stack

- **Express 5** - Web framework
- **Prisma 7** - Type-safe ORM with adapter pattern
- **PostgreSQL** - Database
- **Celebrate/Joi** - Input validation
- **Helmet** - Security headers
- **Rate Limiting** - Request throttling

### Code Quality

- **ESLint 9** - Linting with flat config
- **Prettier** - Code formatting
- **Vitest** - Testing framework
- **React Testing Library** - Component testing

---

## API Reference

All endpoints are prefixed with `/api/v1/`.

### Contacts

```
GET    /contact/list     List all contacts
GET    /contact/:id      Get contact by ID
POST   /contact          Create contact
PUT    /contact/:id      Update contact
DELETE /contact/:id      Delete contact
```

### Tasks

```
GET    /task/list        List all tasks
GET    /task/:id         Get task by ID
POST   /task             Create task
PUT    /task/:id         Update task
DELETE /task/:id         Delete task
```

### Projects

```
GET    /project/list     List all projects
GET    /project/:id      Get project by ID
POST   /project          Create project
PUT    /project/:id      Update project
DELETE /project/:id      Delete project
```

### Health & Readiness

The health and readiness endpoints are designed for load balancers and orchestration systems (Kubernetes, Docker Swarm, etc.) to monitor server availability and database connectivity. Both endpoints bypass the global rate limiter, 100 requests per 15 minutes per IP as configured in `src/server/config/index.js`, so monitoring systems can poll frequently without being throttled. The bypass is the `skip` predicate on the rate limiter in `src/server/middleware/security.js`, which exempts `GET` and `HEAD` requests to exactly these two paths, built from the `apiPrefix` in `src/server/config/index.js` so it follows the router's mount point. `HEAD` is exempt because Express answers it on these `GET` routes, so a `HEAD`-based health check (for example HAProxy's `option httpchk HEAD`) is never throttled either. Any other method against those paths is still rate limited.

```
GET    /health          Server health status with uptime and version
GET    /ready           Server readiness status (database connectivity)
HEAD   /health, /ready  The same two routes, headers only, also exempt from the limiter
```

#### GET /health

Returns the current health status including server uptime and application version.

**Success Response (200):**
```json
{
  "success": true,
  "data": {
    "status": "ok",
    "uptime": 1234.56,
    "version": "2.1.0"
  },
  "message": "Success",
  "timestamp": "2026-01-18T12:00:00.000Z"
}
```

`uptime` is seconds since the process started, reported unrounded, so a server that has just come up reports a fraction of a second rather than zero. `version` is read from `package.json` at startup by `src/server/config/index.js`.

This endpoint never touches the database, so it still answers 200 while PostgreSQL is unreachable. Use `/ready` to gate traffic on database connectivity. If the health check itself fails, the endpoint answers 500 with the fixed message `"Failed to retrieve health status"`.

**Use Cases:**
- Monitoring systems polling server health
- Load balancers determining if instance is alive
- Dashboards displaying uptime metrics

**Breaking Change Note:** Previously, the `/health` endpoint returned plain text `"Ok"`. It now returns structured JSON with the proper response envelope containing `status`, `uptime` (in seconds), and `version` fields.

#### GET /ready

Returns the server readiness status by checking database connectivity. Returns 200 if ready, 503 if database is unavailable. The check is a `SELECT 1` issued through Prisma by `src/server/services/health.service.js`, so it reflects whether the database is actually answering rather than whether a connection string is configured.

**Success Response (200):**
```json
{
  "success": true,
  "data": {
    "status": "ok"
  },
  "message": "Success",
  "timestamp": "2026-01-18T12:00:00.000Z"
}
```

**Error Response (503):**
```json
{
  "success": false,
  "data": null,
  "message": "Database is not ready",
  "timestamp": "2026-01-18T12:00:00.000Z"
}
```

The 503 `message` is deliberately fixed, because the underlying driver error can carry the database host, port, name and username, and this endpoint is unauthenticated and exempt from rate limiting. The underlying reason is logged server-side as a warning, and it is returned in the body only when `NODE_ENV` is `development` or unset, which `src/server/config/index.js` treats as development.

**Use Cases:**
- Kubernetes liveness/readiness probes
- Load balancer health checks before routing traffic
- Graceful shutdown sequences waiting for in-flight requests to complete
- Rolling deployments checking readiness before serving traffic

### Response Format

```json
{
  "success": true,
  "data": {},
  "message": "Success",
  "timestamp": "2026-01-18T12:00:00.000Z"
}
```

---

## Screenshots

<div align="center">

**Homepage**

<img src="screenshots/homepage.png" alt="Homepage" height="350">

**Contact Management**

<img src="screenshots/contacts.png" alt="Contacts" height="350">

**Task Tracking**

<img src="screenshots/tasks.png" alt="Tasks" height="350">

**Project Overview**

<img src="screenshots/projects.png" alt="Projects" height="350">

</div>

---

## Troubleshooting

### Database Connection Failed

1. Verify PostgreSQL is running: `pg_isready -h localhost -p 5432`
2. Check `DATABASE_URL` in `.env` file
3. Run migrations: `npm run db:setup`
4. Verify database exists: `psql -l`

### Port Already in Use

```bash
# Kill processes on ports 3000 and 8080
lsof -ti:3000 | xargs kill -9
lsof -ti:8080 | xargs kill -9
```

### Hot Reload Not Working

1. Increase file watcher limit (Linux): 
   ```bash
   echo fs.inotify.max_user_watches=524288 | sudo tee -a /etc/sysctl.conf
   ```
2. Restart the dev server

### Build Issues

```bash
npm run clean
npm run build
```

---

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Make your changes
4. Run tests: `npm run test:run && npm run lint`
5. Submit a pull request

---

## License

MIT License - see [LICENSE](LICENSE) for details.

---

<p align="center">
  <sub>Built with <a href="https://withAntigravity.com">Antigravity</a></sub>
</p>
