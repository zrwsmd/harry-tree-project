// ============================================================
// Harry Potter Character Graph - Force-Directed Visualization
// ============================================================

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const searchBox = document.getElementById('searchBox');
const characterInfo = document.getElementById('characterInfo');
const statsContainer = document.getElementById('statsContainer');

let graphData = { nodes: [], edges: [] };
let selectedNode = null;
let hoveredNode = null;
let dragNode = null;
let searchTerm = '';
let activeFilter = 'all';

// Camera / pan & zoom
let camera = { x: 0, y: 0, zoom: 1 };
let isDraggingCanvas = false;
let lastMouse = { x: 0, y: 0 };

// Force simulation state
let simulationRunning = true;
let simulationAlpha = 1;
const ALPHA_DECAY = 0.0028;
const MIN_ALPHA = 0.001;

// House colors with better contrast for dark bg
const houseColors = {
    'Gryffindor': '#c0392b',
    'Slytherin':  '#27ae60',
    'Ravenclaw':  '#2980b9',
    'Hufflepuff': '#f1c40f',
    'Beauxbatons':'#8e44ad',
    'Durmstrang': '#d35400',
    'None':       '#7f8c8d',
    'Muggle':     '#95a5a6'
};

// Edge category colors
const categoryColors = {
    'family':     '#f39c12',
    'friendship': '#2ecc71',
    'romance':    '#e74c3c',
    'mentor':     '#3498db',
    'rivalry':    '#e67e22',
    'enemy':      '#c0392b',
    'complex':    '#9b59b6'
};

// ============================================================
// Canvas sizing
// ============================================================
function resizeCanvas() {
    const container = canvas.parentElement;
    canvas.width = container.clientWidth - 40;
    canvas.height = 750;
    drawGraph();
}

// ============================================================
// Coordinate transforms (screen <-> world)
// ============================================================
function screenToWorld(sx, sy) {
    return {
        x: (sx - canvas.width / 2) / camera.zoom + camera.x,
        y: (sy - canvas.height / 2) / camera.zoom + camera.y
    };
}

function worldToScreen(wx, wy) {
    return {
        x: (wx - camera.x) * camera.zoom + canvas.width / 2,
        y: (wy - camera.y) * camera.zoom + canvas.height / 2
    };
}

// ============================================================
// Load data
// ============================================================
async function loadGraphData() {
    try {
        const response = await fetch('/api/graph');
        graphData = await response.json();

        // Build a node map for fast lookup
        graphData.nodeMap = {};
        graphData.nodes.forEach(n => graphData.nodeMap[n.id] = n);

        // Initialize positions with clustered layout by house
        const houseGroups = {};
        graphData.nodes.forEach(n => {
            if (!houseGroups[n.house]) houseGroups[n.house] = [];
            houseGroups[n.house].push(n);
        });

        const houses = Object.keys(houseGroups);
        const cx = 0, cy = 0;
        const groupRadius = 300;

        houses.forEach((house, hi) => {
            const angle = (hi / houses.length) * 2 * Math.PI;
            const gx = cx + groupRadius * Math.cos(angle);
            const gy = cy + groupRadius * Math.sin(angle);
            const members = houseGroups[house];
            members.forEach((node, ni) => {
                const a2 = (ni / members.length) * 2 * Math.PI;
                const r2 = 60 + Math.random() * 40;
                node.x = gx + r2 * Math.cos(a2);
                node.y = gy + r2 * Math.sin(a2);
                node.vx = 0;
                node.vy = 0;
            });
        });

        simulationAlpha = 1;
        simulationRunning = true;
        requestAnimationFrame(simulationLoop);
        loadStats();
    } catch (err) {
        console.error('Failed to load graph data:', err);
    }
}

async function loadStats() {
    try {
        const response = await fetch('/api/analyze');
        const stats = await response.json();

        statsContainer.innerHTML = `
            <div class="stat-card">
                <div class="stat-value">${stats.totalCharacters}</div>
                <div class="stat-label">Characters</div>
            </div>
            <div class="stat-card">
                <div class="stat-value">${stats.totalConnections}</div>
                <div class="stat-label">Connections</div>
            </div>
            <div class="stat-card">
                <div class="stat-value">${stats.averageConnections.toFixed(1)}</div>
                <div class="stat-label">Avg Links</div>
            </div>
            <div class="stat-card">
                <div class="stat-value">${Object.keys(stats.houseDistribution).length}</div>
                <div class="stat-label">Houses</div>
            </div>
        `;
    } catch (err) {
        console.error('Failed to load stats:', err);
    }
}

// ============================================================
// Force-directed simulation
// ============================================================
function simulationLoop() {
    if (!simulationRunning) return;

    tickSimulation();
    drawGraph();

    simulationAlpha -= ALPHA_DECAY;
    if (simulationAlpha < MIN_ALPHA && !dragNode) {
        simulationAlpha = MIN_ALPHA;
        simulationRunning = false;
        drawGraph();
        return;
    }
    requestAnimationFrame(simulationLoop);
}

function tickSimulation() {
    const nodes = graphData.nodes;
    const edges = graphData.edges;
    const alpha = Math.max(simulationAlpha, MIN_ALPHA);

    // Repulsion between all nodes (Barnes-Hut could optimize, but N<=80 is fine)
    const repulsionStrength = 5000;
    for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
            let dx = nodes[j].x - nodes[i].x;
            let dy = nodes[j].y - nodes[i].y;
            let dist = Math.sqrt(dx * dx + dy * dy) || 1;
            let force = repulsionStrength / (dist * dist);
            let fx = (dx / dist) * force * alpha;
            let fy = (dy / dist) * force * alpha;
            nodes[i].vx -= fx;
            nodes[i].vy -= fy;
            nodes[j].vx += fx;
            nodes[j].vy += fy;
        }
    }

    // Attraction along edges
    const attractionStrength = 0.007;
    const idealLength = 120;
    edges.forEach(edge => {
        const from = graphData.nodeMap[edge.from];
        const to = graphData.nodeMap[edge.to];
        if (!from || !to) return;
        let dx = to.x - from.x;
        let dy = to.y - from.y;
        let dist = Math.sqrt(dx * dx + dy * dy) || 1;
        let force = (dist - idealLength) * attractionStrength * alpha;
        let fx = (dx / dist) * force;
        let fy = (dy / dist) * force;
        from.vx += fx;
        from.vy += fy;
        to.vx -= fx;
        to.vy -= fy;
    });

    // Center gravity
    const gravityStrength = 0.01;
    nodes.forEach(node => {
        node.vx -= node.x * gravityStrength * alpha;
        node.vy -= node.y * gravityStrength * alpha;
    });

    // Apply velocity with damping
    const damping = 0.6;
    const maxV = 15;
    nodes.forEach(node => {
        if (node === dragNode) return;
        node.vx *= damping;
        node.vy *= damping;
        // Clamp velocity
        const speed = Math.sqrt(node.vx * node.vx + node.vy * node.vy);
        if (speed > maxV) {
            node.vx = (node.vx / speed) * maxV;
            node.vy = (node.vy / speed) * maxV;
        }
        node.x += node.vx;
        node.y += node.vy;
    });
}

// ============================================================
// Drawing
// ============================================================
function getNodeRadius(node) {
    // Size by number of connections
    const count = graphData.edges.filter(e => e.from === node.id || e.to === node.id).length;
    return Math.max(6, Math.min(22, 6 + count * 0.8));
}

function isNodeVisible(node) {
    if (activeFilter === 'all') return true;
    if (activeFilter === 'family') {
        return graphData.edges.some(e =>
            (e.from === node.id || e.to === node.id) && e.category === 'family');
    }
    if (activeFilter === 'enemy') {
        return graphData.edges.some(e =>
            (e.from === node.id || e.to === node.id) && e.category === 'enemy');
    }
    return true;
}

function isEdgeVisible(edge) {
    if (activeFilter === 'all') return true;
    return edge.category === activeFilter;
}

function drawGraph() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();

    // Apply camera transform
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);

    const isSearching = searchTerm.length > 0;
    const searchLower = searchTerm.toLowerCase();

    // Pre-compute search matches
    const searchMatches = new Set();
    const connectedToSelected = new Set();
    const selectedEdges = new Set();

    if (isSearching) {
        graphData.nodes.forEach(n => {
            if (n.name.toLowerCase().includes(searchLower) ||
                n.house.toLowerCase().includes(searchLower) ||
                (n.role && n.role.toLowerCase().includes(searchLower))) {
                searchMatches.add(n.id);
            }
        });
    }

    if (selectedNode) {
        graphData.edges.forEach((edge, idx) => {
            if (edge.from === selectedNode.id || edge.to === selectedNode.id) {
                connectedToSelected.add(edge.from === selectedNode.id ? edge.to : edge.from);
                selectedEdges.add(idx);
            }
        });
    }

    // Draw edges
    graphData.edges.forEach((edge, idx) => {
        if (!isEdgeVisible(edge)) return;
        const from = graphData.nodeMap[edge.from];
        const to = graphData.nodeMap[edge.to];
        if (!from || !to) return;

        let alpha = 0.25;
        let lineWidth = 1;
        let color = categoryColors[edge.category] || '#555';

        if (selectedNode) {
            if (selectedEdges.has(idx)) {
                alpha = 0.9;
                lineWidth = 2.5;
            } else {
                alpha = 0.06;
                lineWidth = 0.5;
            }
        }

        if (isSearching) {
            if (searchMatches.has(edge.from) || searchMatches.has(edge.to)) {
                alpha = Math.max(alpha, 0.5);
                lineWidth = Math.max(lineWidth, 1.5);
            } else {
                alpha = 0.04;
            }
        }

        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.strokeStyle = color;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = lineWidth / camera.zoom;
        ctx.stroke();
    });

    ctx.globalAlpha = 1;

    // Draw nodes
    graphData.nodes.forEach(node => {
        if (!isNodeVisible(node)) return;

        const isSelected = selectedNode && selectedNode.id === node.id;
        const isHovered = hoveredNode && hoveredNode.id === node.id;
        const isSearchMatch = isSearching && searchMatches.has(node.id);
        const isConnected = selectedNode && connectedToSelected.has(node.id);

        let r = getNodeRadius(node);
        let nodeAlpha = 1;

        // Dim nodes not connected to selection
        if (selectedNode && !isSelected && !isConnected) {
            nodeAlpha = 0.15;
        }
        if (isSearching && !isSearchMatch) {
            nodeAlpha = 0.12;
        }

        if (isSelected || isHovered) r += 4;

        ctx.globalAlpha = nodeAlpha;

        // Glow for selected / search match
        if (isSelected) {
            ctx.beginPath();
            ctx.arc(node.x, node.y, r + 6, 0, 2 * Math.PI);
            ctx.fillStyle = 'rgba(241,196,15,0.35)';
            ctx.fill();
        }
        if (isSearchMatch) {
            ctx.beginPath();
            ctx.arc(node.x, node.y, r + 5, 0, 2 * Math.PI);
            ctx.fillStyle = 'rgba(0,255,255,0.3)';
            ctx.fill();
        }

        // Node circle
        ctx.beginPath();
        ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);
        ctx.fillStyle = houseColors[node.house] || '#7f8c8d';
        ctx.fill();

        // Border
        if (isSelected) {
            ctx.strokeStyle = '#f1c40f';
            ctx.lineWidth = 3 / camera.zoom;
            ctx.stroke();
        } else if (isHovered) {
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2 / camera.zoom;
            ctx.stroke();
        } else if (isConnected) {
            ctx.strokeStyle = 'rgba(241,196,15,0.7)';
            ctx.lineWidth = 1.5 / camera.zoom;
            ctx.stroke();
        }

        // Label
        const fontSize = Math.max(9, Math.min(13, 11 / camera.zoom));
        ctx.font = `bold ${fontSize}px 'Segoe UI', sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';

        // White text with dark shadow for readability
        const labelY = node.y + r + 3;
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillText(node.name.split(' ')[0], node.x + 1, labelY + 1);
        ctx.fillStyle = '#fff';
        ctx.fillText(node.name.split(' ')[0], node.x, labelY);

        // Show full name for hovered/selected
        if (isSelected || isHovered) {
            const bigFont = Math.max(11, Math.min(15, 14 / camera.zoom));
            ctx.font = `bold ${bigFont}px 'Segoe UI', sans-serif`;
            ctx.fillStyle = 'rgba(0,0,0,0.8)';
            ctx.fillText(node.name, node.x + 1, labelY + fontSize + 3);
            ctx.fillStyle = '#f1c40f';
            ctx.fillText(node.name, node.x, labelY + fontSize + 2);
        }
    });

    ctx.globalAlpha = 1;

    // Draw tooltip for hovered edge relationship
    if (hoveredNode && selectedNode && connectedToSelected.has(hoveredNode.id)) {
        const edge = graphData.edges.find(e =>
            (e.from === selectedNode.id && e.to === hoveredNode.id) ||
            (e.to === selectedNode.id && e.from === hoveredNode.id)
        );
        if (edge) {
            const mx = (selectedNode.x + hoveredNode.x) / 2;
            const my = (selectedNode.y + hoveredNode.y) / 2;
            const tf = Math.max(10, 12 / camera.zoom);
            ctx.font = `bold ${tf}px 'Segoe UI', sans-serif`;
            const tw = ctx.measureText(edge.relation).width + 12;
            ctx.fillStyle = 'rgba(0,0,0,0.85)';
            ctx.beginPath();
            ctx.roundRect(mx - tw/2, my - tf - 4, tw, tf + 10, 4);
            ctx.fill();
            ctx.fillStyle = categoryColors[edge.category] || '#fff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(edge.relation, mx, my);
        }
    }

    ctx.restore();
}

// ============================================================
// Interaction helpers
// ============================================================
function getNodeAtScreen(sx, sy) {
    const w = screenToWorld(sx, sy);
    let best = null;
    let bestDist = Infinity;
    graphData.nodes.forEach(node => {
        const r = getNodeRadius(node) + 4;
        const dx = node.x - w.x;
        const dy = node.y - w.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < r && dist < bestDist) {
            bestDist = dist;
            best = node;
        }
    });
    return best;
}

function displayCharacterInfo(node) {
    if (!node) {
        characterInfo.innerHTML = '<div class="placeholder">Click on a character to see details</div>';
        return;
    }

    const connections = graphData.edges.filter(e =>
        e.from === node.id || e.to === node.id
    );

    // Group connections by category
    const grouped = {};
    connections.forEach(edge => {
        const cat = edge.category || 'other';
        if (!grouped[cat]) grouped[cat] = [];
        const otherId = edge.from === node.id ? edge.to : edge.from;
        const other = graphData.nodeMap[otherId];
        if (other) {
            grouped[cat].push({ other, relation: edge.relation, category: cat });
        }
    });

    const catLabels = {
        family: '👨‍👩‍👧‍👦 Family',
        friendship: '🤝 Friends & Allies',
        romance: '❤️ Romance',
        mentor: '🎓 Mentor / Teacher',
        rivalry: '⚡ Rivalry',
        enemy: '⚔️ Enemies',
        complex: '🔮 Complex'
    };

    let connectionsHTML = '';
    for (const cat of Object.keys(catLabels)) {
        if (!grouped[cat]) continue;
        connectionsHTML += `<div style="margin-top:10px;"><strong style="color:${categoryColors[cat]}">${catLabels[cat]}</strong></div>`;
        grouped[cat].forEach(c => {
            connectionsHTML += `
                <div class="connection-item" style="border-left-color:${categoryColors[c.category]}">
                    <strong>${c.other.name}</strong>
                    <span style="color:${houseColors[c.other.house]};font-size:0.8em;margin-left:6px;">[${c.other.house}]</span><br>
                    <em style="color:#888;">${c.relation}</em>
                </div>
            `;
        });
    }

    const houseColor = houseColors[node.house] || '#999';
    characterInfo.innerHTML = `
        <div class="character-info">
            <div class="character-name" style="border-bottom:3px solid ${houseColor};padding-bottom:8px;">${node.name}</div>
            <div class="character-detail"><strong>House:</strong> <span style="color:${houseColor};font-weight:bold;">${node.house}</span></div>
            <div class="character-detail"><strong>Role:</strong> ${node.role || 'N/A'}</div>
            <div class="character-detail"><strong>Description:</strong> ${node.description || 'N/A'}</div>

            <div class="connections-list">
                <h3 style="color: #16213e; margin: 15px 0 10px 0;">Connections (${connections.length})</h3>
                ${connectionsHTML}
            </div>
        </div>
    `;
}

// ============================================================
// Event handlers
// ============================================================
canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    const node = getNodeAtScreen(sx, sy);
    if (node) {
        dragNode = node;
        dragNode.vx = 0;
        dragNode.vy = 0;
    } else {
        isDraggingCanvas = true;
    }
    lastMouse = { x: e.clientX, y: e.clientY };
});

canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (dragNode) {
        const w = screenToWorld(sx, sy);
        dragNode.x = w.x;
        dragNode.y = w.y;
        dragNode.vx = 0;
        dragNode.vy = 0;
        // Keep simulation alive while dragging
        if (!simulationRunning) {
            simulationAlpha = 0.1;
            simulationRunning = true;
            requestAnimationFrame(simulationLoop);
        }
        return;
    }

    if (isDraggingCanvas) {
        const dx = (e.clientX - lastMouse.x) / camera.zoom;
        const dy = (e.clientY - lastMouse.y) / camera.zoom;
        camera.x -= dx;
        camera.y -= dy;
        lastMouse = { x: e.clientX, y: e.clientY };
        drawGraph();
        return;
    }

    const prevHovered = hoveredNode;
    hoveredNode = getNodeAtScreen(sx, sy);
    if (hoveredNode !== prevHovered) {
        canvas.style.cursor = hoveredNode ? 'pointer' : 'grab';
        drawGraph();
    }
});

canvas.addEventListener('mouseup', (e) => {
    if (dragNode) {
        // If barely moved, treat as click (select)
        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const node = getNodeAtScreen(sx, sy);
        if (node && node === dragNode) {
            selectedNode = (selectedNode === node) ? null : node;
            displayCharacterInfo(selectedNode);
        }
        dragNode = null;
    }
    isDraggingCanvas = false;
    drawGraph();
});

canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
    const newZoom = Math.max(0.2, Math.min(5, camera.zoom * zoomFactor));

    // Zoom toward mouse position
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const worldBefore = screenToWorld(sx, sy);

    camera.zoom = newZoom;

    const worldAfter = screenToWorld(sx, sy);
    camera.x -= (worldAfter.x - worldBefore.x);
    camera.y -= (worldAfter.y - worldBefore.y);

    drawGraph();
}, { passive: false });

searchBox.addEventListener('input', (e) => {
    searchTerm = e.target.value;
    drawGraph();
});

window.addEventListener('resize', resizeCanvas);

// ============================================================
// Filter buttons handler
// ============================================================
function setupFilterButtons() {
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activeFilter = btn.dataset.filter;
            drawGraph();
        });
    });
}

// ============================================================
// Initialize
// ============================================================
resizeCanvas();
loadGraphData();
setupFilterButtons();