/** Generic A*. graph: { nodes: Map<id,node>, adj: Map<id, edge[]> } */
export function astar(graph, start, goal, { heuristic, passable = () => true }) {
  if (!graph.nodes.has(start) || !graph.nodes.has(goal)) return null;
  const open = new Set([start]), closed = new Set(), came = new Map();
  const g = new Map([[start, 0]]), f = new Map([[start, heuristic(start, goal)]]);
  const explored = [];
  while (open.size) {
    let cur = null;
    for (const id of open) if (cur === null || f.get(id) < f.get(cur)) cur = id;
    explored.push(cur);
    if (cur === goal) {
      const path = [cur], edges = [];
      while (came.has(cur)) { const step = came.get(cur); edges.unshift(step.edge); cur = step.from; path.unshift(cur); }
      return { path, edges, cost: g.get(goal), explored };
    }
    open.delete(cur); closed.add(cur);
    for (const e of graph.adj.get(cur) ?? []) {
      if (closed.has(e.to) || !passable(e)) continue;
      const tentative = g.get(cur) + e.cost;
      if (tentative < (g.get(e.to) ?? Infinity)) {
        came.set(e.to, { from: cur, edge: e });
        g.set(e.to, tentative);
        f.set(e.to, tentative + heuristic(e.to, goal));
        open.add(e.to);
      }
    }
  }
  return null;
}
