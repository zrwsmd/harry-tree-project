# Harry Potter Character Graph Recognition

A Node.js/TypeScript server application that visualizes Harry Potter character relationships as an interactive graph.

## Quick Start

1. **Install dependencies:**
```bash
npm install
```

2. **Build TypeScript:**
```bash
npm run build
```

3. **Start server:**
```bash
npm start
```

4. **Visit:** http://localhost:3000

## API Endpoints

- GET /api/graph - Full graph data
- GET /api/characters - All characters
- GET /api/characters/:id - Character by ID
- GET /api/search?q=name - Search characters
- GET /api/analyze - Graph statistics

## Development

Run in dev mode with auto-reload:
```bash
npm run dev
```

## Features

- Interactive graph visualization
- Character search
- Relationship mapping
- House-based coloring
- Real-time statistics

Enjoy exploring the wizarding world! ⚡
