import { CHAIN } from "../constants";

export interface SurfaceNodeInfo {
  type: "platform" | "asteroid";
  cx: number;
  cy: number;
  width?: number;
  height?: number;
  radius?: number;
}

export interface GraphNode {
  id: string;
  x: number;
  y: number;
  color?: number;
  surfaceInfo?: SurfaceNodeInfo;
}

/**
 * Linear chain from origin to goal.
 * Each pup has at most 2 links: one toward origin (prev), one toward goal (next).
 * Chain order: origin → pup_1 → pup_2 → ... → goal
 */
export class ChainGraph {
  private nodes = new Map<string, GraphNode>();
  /** Ordered list of node IDs in the chain (origin first, may end with goal) */
  private chainOrder: string[] = [];
  private prevLink = new Map<string, string | null>();
  private nextLink = new Map<string, string | null>();

  private get effectiveRadius(): number {
    return CHAIN.LINK_RADIUS + CHAIN.TENDRIL_LENGTH * 2;
  }

  addNode(id: string, x: number, y: number, color?: number, surfaceInfo?: SurfaceNodeInfo) {
    this.nodes.set(id, { id, x, y, color, surfaceInfo });
  }

  getNode(id: string): GraphNode | undefined {
    return this.nodes.get(id);
  }

  /** Initialize origin and goal anchors in the chain */
  initAnchors() {
    // Origin is the start of the chain, goal is not yet connected
    this.chainOrder = ["origin"];
    this.prevLink.set("origin", null);
    this.nextLink.set("origin", null);
  }

  /**
   * Try to insert a pup at the chain frontier (extending toward goal).
   * Returns true if the pup joined the chain, false if orphaned.
   */
  insertIntoChain(id: string): boolean {
    const node = this.nodes.get(id);
    if (!node) return false;

    const frontier = this.getFrontier();
    if (!frontier) return false;

    const frontierNode = this.nodes.get(frontier);
    if (!frontierNode) return false;

    // Check if new pup is within link range of frontier
    const dist = this.distBetween(node, frontierNode);
    if (dist > this.effectiveRadius) return false;

    // Append to chain: frontier → newPup
    this.nextLink.set(frontier, id);
    this.prevLink.set(id, frontier);
    this.nextLink.set(id, null);
    this.chainOrder.push(id);

    // Check if new pup can also reach the goal
    this.tryLinkGoal(id);

    return true;
  }

  /** Check if the given node can reach goal; if so, link them */
  private tryLinkGoal(id: string) {
    const node = this.nodes.get(id);
    const goal = this.nodes.get("goal");
    if (!node || !goal) return;

    const dist = this.distBetween(node, goal);
    if (dist <= this.effectiveRadius) {
      this.nextLink.set(id, "goal");
      this.prevLink.set("goal", id);
      if (!this.chainOrder.includes("goal")) {
        this.chainOrder.push("goal");
      }
    }
  }

  /** Return the ID of the last node in the chain (the extending tip, not goal) */
  getFrontier(): string | null {
    if (this.chainOrder.length === 0) return null;
    const last = this.chainOrder[this.chainOrder.length - 1]!;
    // If goal is the last, the frontier is the one before it
    if (last === "goal" && this.chainOrder.length >= 2) {
      return this.chainOrder[this.chainOrder.length - 2]!;
    }
    return last;
  }

  /** Walk the linked list: return true if origin→...→goal is complete */
  checkWin(): boolean {
    let current: string | null = "origin";
    const visited = new Set<string>();
    while (current) {
      if (current === "goal") return true;
      if (visited.has(current)) return false;
      visited.add(current);
      current = this.nextLink.get(current) ?? null;
    }
    return false;
  }

  /** Validate chain: walk from origin, verify each link is within range. Truncate if broken. */
  validateChain() {
    const newOrder: string[] = [];
    let current: string | null = "origin";
    let prev: GraphNode | null = null;

    while (current) {
      const node = this.nodes.get(current);
      if (!node) break;

      if (prev && this.distBetween(prev, node) > this.effectiveRadius) {
        // Link broken — truncate chain here
        this.nextLink.set(prev.id, null);
        break;
      }

      newOrder.push(current);
      prev = node;

      const nextId: string | null = this.nextLink.get(current) ?? null;
      current = nextId;
    }

    // Clean up nodes that fell off the chain
    for (const id of this.chainOrder) {
      if (!newOrder.includes(id)) {
        this.prevLink.delete(id);
        this.nextLink.delete(id);
      }
    }

    this.chainOrder = newOrder;
  }

  /** Get neighbor IDs for a node (max 2: prev and next in chain) */
  getNeighborIds(id: string): string[] {
    const result: string[] = [];
    const p = this.prevLink.get(id);
    const n = this.nextLink.get(id);
    if (p) result.push(p);
    if (n) result.push(n);
    return result;
  }

  getNeighborPositions(id: string): Array<{ x: number; y: number }> {
    return this.getNeighborIds(id)
      .map((nid) => this.nodes.get(nid))
      .filter((n): n is GraphNode => !!n)
      .map((n) => ({ x: n.x, y: n.y }));
  }

  hasNeighbors(id: string): boolean {
    return this.getNeighborIds(id).length > 0;
  }

  updateNodePosition(id: string, x: number, y: number) {
    const node = this.nodes.get(id);
    if (node) {
      node.x = x;
      node.y = y;
    }
  }

  getNodes(): Map<string, GraphNode> {
    return this.nodes;
  }

  /** Get the ordered chain (for respacing logic) */
  getChainOrder(): string[] {
    return [...this.chainOrder];
  }

  /** Return consecutive pairs in the chain for the renderer */
  getLinks(): Array<{ from: GraphNode; to: GraphNode }> {
    const links: Array<{ from: GraphNode; to: GraphNode }> = [];
    for (let i = 0; i < this.chainOrder.length - 1; i++) {
      const from = this.nodes.get(this.chainOrder[i]!);
      const to = this.nodes.get(this.chainOrder[i + 1]!);
      if (from && to) links.push({ from, to });
    }
    return links;
  }

  private distBetween(a: GraphNode, b: GraphNode): number {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }
}
