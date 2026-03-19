// Derived from pixel-agents (MIT) - https://github.com/pablodelucca/pixel-agents
import type { OrgNode } from '../../api/agents.js';
import type { FloorColor, OfficeLayout, PlacedFurniture, TileType as TileTypeVal } from '../types.js';
import { FurnitureType, TileType } from '../types.js';

/** Flattened agent entry with hierarchy info */
interface FlatAgent {
  id: string;
  name: string;
  role: string;
  status: string;
  reportsTo: string | null;
  depth: number;
}

/** A team cluster: a manager and their direct reports */
interface TeamCluster {
  manager: FlatAgent;
  members: FlatAgent[];
}

// Layout constants
const DESK_W = 2; // desk footprint width
const DESK_H = 2; // desk footprint height
const DESK_SPACING = 4; // tiles between desk centers in a row
const TEAM_ROW_HEIGHT = 5; // tiles per team row (desk + corridor)
const CORRIDOR_WIDTH = 2; // walkable corridor between rows
const WALL_BORDER = 1; // wall border on each side
const MIN_WIDTH = 16;
const MIN_HEIGHT = 12;

// Floor colors
const MAIN_FLOOR_COLOR: FloorColor = { h: 35, s: 30, b: 15, c: 0 };
const LEADER_FLOOR_COLOR: FloorColor = { h: 25, s: 45, b: 5, c: 10 };
const CORRIDOR_COLOR: FloorColor = { h: 35, s: 25, b: 10, c: 0 };

/** Flatten an org tree into a list of agents with hierarchy metadata */
function flattenOrg(nodes: OrgNode[], reportsTo: string | null = null, depth = 0): FlatAgent[] {
  const result: FlatAgent[] = [];
  for (const node of nodes) {
    result.push({
      id: node.id,
      name: node.name,
      role: node.role,
      status: node.status,
      reportsTo,
      depth,
    });
    if (node.reports && node.reports.length > 0) {
      result.push(...flattenOrg(node.reports, node.id, depth + 1));
    }
  }
  return result;
}

/** Group flattened agents into team clusters by their manager */
function buildTeamClusters(agents: FlatAgent[]): TeamCluster[] {
  // Find root agents (no manager) -- these are leaders
  const roots = agents.filter((a) => a.reportsTo === null);
  const byManager = new Map<string, FlatAgent[]>();

  for (const a of agents) {
    if (a.reportsTo !== null) {
      const list = byManager.get(a.reportsTo) || [];
      list.push(a);
      byManager.set(a.reportsTo, list);
    }
  }

  const clusters: TeamCluster[] = [];

  // Each root and their direct reports form a cluster
  for (const root of roots) {
    const members = byManager.get(root.id) || [];
    clusters.push({ manager: root, members });

    // Sub-managers with their own reports get separate clusters
    for (const member of members) {
      const subMembers = byManager.get(member.id) || [];
      if (subMembers.length > 0) {
        clusters.push({ manager: member, members: subMembers });
      }
    }
  }

  // Handle single-agent case (no hierarchy)
  if (clusters.length === 0 && agents.length > 0) {
    clusters.push({ manager: agents[0], members: agents.slice(1) });
  }

  return clusters;
}

let uidCounter = 0;

function uid(prefix: string): string {
  return `${prefix}-${uidCounter++}`;
}

/**
 * Generate an office layout from the org chart.
 *
 * Places the CEO/leader in a "corner office" area at the top,
 * then arranges teams in rows below. Each team gets a row with
 * the manager's desk on the left and member desks to the right.
 */
export function generateOfficeLayout(orgNodes: OrgNode[]): OfficeLayout {
  uidCounter = 0;

  const allAgents = flattenOrg(orgNodes);
  const clusters = buildTeamClusters(allAgents);

  if (allAgents.length === 0) {
    return emptyLayout();
  }

  // Calculate dimensions
  const maxTeamSize = Math.max(...clusters.map((c) => c.members.length + 1), 1);
  const desksPerRow = Math.min(maxTeamSize, 6); // cap at 6 desks per row
  const innerWidth = Math.max(desksPerRow * DESK_SPACING + 2, MIN_WIDTH - 2 * WALL_BORDER);

  // Leader area: 4 rows (wall + 2 floor + corridor)
  const leaderAreaHeight = 4;
  // Team rows
  const teamRowCount = clusters.length > 1 ? clusters.length - 1 : 0;
  // If there's only 1 cluster (the leader cluster), still need at least enough for the leader
  const teamAreaHeight = teamRowCount > 0 ? teamRowCount * TEAM_ROW_HEIGHT : 0;
  const innerHeight = Math.max(
    leaderAreaHeight + teamAreaHeight + CORRIDOR_WIDTH,
    MIN_HEIGHT - 2 * WALL_BORDER,
  );

  const cols = innerWidth + 2 * WALL_BORDER;
  const rows = innerHeight + 2 * WALL_BORDER;

  // Build tile grid and colors
  const tiles: TileTypeVal[] = [];
  const tileColors: Array<FloorColor | null> = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // Walls on perimeter
      if (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) {
        tiles.push(TileType.WALL);
        tileColors.push(null);
        continue;
      }

      // Leader office area (rows 1-2, behind a corridor)
      if (r <= leaderAreaHeight) {
        tiles.push(TileType.FLOOR_2);
        tileColors.push(LEADER_FLOOR_COLOR);
        continue;
      }

      // Corridor rows between team sections
      const teamAreaStart = WALL_BORDER + leaderAreaHeight + 1;
      const relRow = r - teamAreaStart;
      if (relRow >= 0 && teamRowCount > 0) {
        const inTeamRow = relRow % TEAM_ROW_HEIGHT;
        if (inTeamRow >= TEAM_ROW_HEIGHT - CORRIDOR_WIDTH) {
          tiles.push(TileType.FLOOR_4);
          tileColors.push(CORRIDOR_COLOR);
          continue;
        }
      }

      // Default floor
      tiles.push(TileType.FLOOR_1);
      tileColors.push(MAIN_FLOOR_COLOR);
    }
  }

  const furniture: PlacedFurniture[] = [];

  // ---- Place leader desk (top center "corner office") ----
  const leaderCluster = clusters[0];
  if (leaderCluster) {
    const leaderCol = Math.floor(cols / 2) - 1; // center the 2-wide desk
    const leaderRow = 2; // row 2 inside the wall

    // Desk
    furniture.push({ uid: uid('desk'), type: FurnitureType.DESK, col: leaderCol, row: leaderRow });
    // Chair below desk (facing up toward desk)
    furniture.push({
      uid: uid('chair'),
      type: FurnitureType.CHAIR,
      col: leaderCol,
      row: leaderRow + DESK_H,
    });
    // Decorative: plants flanking the leader area
    furniture.push({
      uid: uid('plant'),
      type: FurnitureType.PLANT,
      col: WALL_BORDER,
      row: WALL_BORDER,
    });
    furniture.push({
      uid: uid('plant'),
      type: FurnitureType.PLANT,
      col: cols - WALL_BORDER - 1,
      row: WALL_BORDER,
    });
    // Bookshelf behind leader
    furniture.push({
      uid: uid('bookshelf'),
      type: FurnitureType.BOOKSHELF,
      col: leaderCol + DESK_W,
      row: WALL_BORDER,
    });
  }

  // ---- Place team rows ----
  const teamAreaStart = WALL_BORDER + leaderAreaHeight + 1;
  const teamClusters = clusters.slice(1); // skip the leader cluster

  // If there was only 1 cluster, treat its members as a team row
  const teamsToPlace =
    teamClusters.length > 0
      ? teamClusters
      : leaderCluster && leaderCluster.members.length > 0
        ? [{ manager: leaderCluster.manager, members: leaderCluster.members }]
        : [];

  for (let ti = 0; ti < teamsToPlace.length; ti++) {
    const team = teamsToPlace[ti];
    const rowBase = teamAreaStart + ti * TEAM_ROW_HEIGHT;

    // Team lead desk on the left
    const mgrCol = WALL_BORDER + 1;
    const mgrRow = rowBase;

    furniture.push({ uid: uid('desk'), type: FurnitureType.DESK, col: mgrCol, row: mgrRow });
    // Chair to the right of the manager desk (facing left toward desk)
    furniture.push({
      uid: uid('chair'),
      type: FurnitureType.CHAIR,
      col: mgrCol + DESK_W,
      row: mgrRow + 1,
    });

    // Team whiteboard
    furniture.push({
      uid: uid('wb'),
      type: FurnitureType.WHITEBOARD,
      col: mgrCol,
      row: rowBase > 0 ? rowBase - 1 : rowBase,
    });

    // Member desks in a row to the right
    const memberStartCol = mgrCol + DESK_W + 2;
    for (let mi = 0; mi < team.members.length; mi++) {
      const deskCol = memberStartCol + mi * DESK_SPACING;
      // Skip if desk would go out of bounds
      if (deskCol + DESK_W >= cols - WALL_BORDER) break;

      furniture.push({ uid: uid('desk'), type: FurnitureType.DESK, col: deskCol, row: mgrRow });
      // Chair below desk
      furniture.push({
        uid: uid('chair'),
        type: FurnitureType.CHAIR,
        col: deskCol,
        row: mgrRow + DESK_H,
      });
    }

    // Team plant
    furniture.push({
      uid: uid('plant'),
      type: FurnitureType.PLANT,
      col: cols - WALL_BORDER - 1,
      row: rowBase,
    });
  }

  // ---- Break area (if > 6 agents) ----
  if (allAgents.length > 6) {
    const breakRow = rows - WALL_BORDER - 2;
    const breakCol = cols - WALL_BORDER - 3;
    if (breakRow > teamAreaStart && breakCol > WALL_BORDER) {
      furniture.push({
        uid: uid('cooler'),
        type: FurnitureType.COOLER,
        col: breakCol,
        row: breakRow,
      });
    }
  }

  // ---- Wall bookshelves ----
  const shelfRow = Math.min(rows - WALL_BORDER - 2, teamAreaStart + 1);
  if (shelfRow > WALL_BORDER) {
    furniture.push({
      uid: uid('bookshelf'),
      type: FurnitureType.BOOKSHELF,
      col: WALL_BORDER,
      row: shelfRow,
    });
  }

  return {
    version: 1,
    cols,
    rows,
    tiles,
    tileColors,
    furniture,
  };
}

/** Create an empty office layout (no agents) */
function emptyLayout(): OfficeLayout {
  const cols = MIN_WIDTH;
  const rows = MIN_HEIGHT;
  const tiles: TileTypeVal[] = [];
  const tileColors: Array<FloorColor | null> = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) {
        tiles.push(TileType.WALL);
        tileColors.push(null);
      } else {
        tiles.push(TileType.FLOOR_1);
        tileColors.push(MAIN_FLOOR_COLOR);
      }
    }
  }

  return { version: 1, cols, rows, tiles, tileColors, furniture: [] };
}
