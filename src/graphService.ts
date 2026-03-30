export interface Node {
  id: number;
  name: string;
  house: string;
  role?: string;
  description?: string;
}

export interface Edge {
  from: number;
  to: number;
  relation: string;
  category?: string;
  strength?: number;
}

export interface GraphData {
  nodes: Node[];
  edges: Edge[];
}

export function getGraphData(): GraphData {
  return require('./data/harryPotterGraph.json');
}

export function searchCharacters(query: string): Node[] {
  const data = getGraphData();
  const lowerQuery = query.toLowerCase();
  
  return data.nodes.filter(node => 
    node.name.toLowerCase().includes(lowerQuery) ||
    node.house.toLowerCase().includes(lowerQuery) ||
    (node.role && node.role.toLowerCase().includes(lowerQuery))
  );
}

export function getCharacterById(id: number): Node | undefined {
  const data = getGraphData();
  return data.nodes.find(node => node.id === id);
}

export function getCharacterConnections(characterId: number): Edge[] {
  const data = getGraphData();
  return data.edges.filter(edge => 
    edge.from === characterId || edge.to === characterId
  );
}

export function analyzeGraph() {
  const data = getGraphData();
  
  // Count connections per character
  const connections: { [key: number]: number } = {};
  
  data.edges.forEach(edge => {
    connections[edge.from] = (connections[edge.from] || 0) + 1;
    connections[edge.to] = (connections[edge.to] || 0) + 1;
  });
  
  // Find most connected characters
  const sortedByConnections = Object.entries(connections)
    .map(([id, count]) => ({
      character: getCharacterById(parseInt(id)),
      connections: count
    }))
    .sort((a, b) => b.connections - a.connections);
  
  // House distribution
  const houseCount: { [key: string]: number } = {};
  data.nodes.forEach(node => {
    houseCount[node.house] = (houseCount[node.house] || 0) + 1;
  });
  
  return {
    totalCharacters: data.nodes.length,
    totalConnections: data.edges.length,
    mostConnected: sortedByConnections.slice(0, 5),
    houseDistribution: houseCount,
    averageConnections: (data.edges.length * 2) / data.nodes.length
  };
}