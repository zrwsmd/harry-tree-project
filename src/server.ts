import express, { Request, Response } from 'express';
import cors from 'cors';
import path from 'path';
import { GraphData, searchCharacters, getCharacterById, analyzeGraph } from './graphService';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// API Routes
app.get('/api/graph', (req: Request, res: Response) => {
  try {
    const graphData: GraphData = require('./data/harryPotterGraph.json');
    res.json(graphData);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load graph data' });
  }
});

app.get('/api/characters', (req: Request, res: Response) => {
  try {
    const graphData: GraphData = require('./data/harryPotterGraph.json');
    res.json(graphData.nodes);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load characters' });
  }
});

app.get('/api/characters/:id', (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    const character = getCharacterById(id);
    
    if (character) {
      res.json(character);
    } else {
      res.status(404).json({ error: 'Character not found' });
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve character' });
  }
});

app.get('/api/search', (req: Request, res: Response) => {
  try {
    const query = req.query.q as string;
    
    if (!query) {
      return res.status(400).json({ error: 'Query parameter "q" is required' });
    }
    
    const results = searchCharacters(query);
    res.json(results);
  } catch (error) {
    res.status(500).json({ error: 'Search failed' });
  }
});

app.get('/api/analyze', (req: Request, res: Response) => {
  try {
    const analysis = analyzeGraph();
    res.json(analysis);
  } catch (error) {
    res.status(500).json({ error: 'Graph analysis failed' });
  }
});

// Serve the main HTML page
app.get('/', (req: Request, res: Response) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Start server
app.listen(PORT, () => {
  console.log(`
  ⚡ Harry Potter Graph Server is running!
  🌐 Server URL: http://localhost:${PORT}
  📊 API Endpoints:
     - GET /api/graph          - Full graph data
     - GET /api/characters     - All characters
     - GET /api/characters/:id - Character by ID
     - GET /api/search?q=name  - Search characters
     - GET /api/analyze        - Graph analysis
  `);
});