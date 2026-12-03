import { aisleEntersRegion, wallPieces } from './activeImportedLayout';
import type { ActiveImportedLayout, LayoutPoint } from './activeImportedLayout';

export type PhysicalRoutingMode = 'aisle_preferred' | 'shortest_geometry';

export type PhysicalRouteCandidate = {
  targetId: string;
  targetName: string;
  targetType: 'delivery_point' | 'production_station';
  originId?: string;
  originName?: string;
  status: 'reachable' | 'unreachable';
  distanceM?: number;
  offAisleDistanceM?: number;
  segmentOnAisle?: boolean[];
  points: LayoutPoint[];
  reviewRegions: string[];
  reason?: string;
};

type GraphNode = { x: number; y: number };
type Edge = { to: number; distancePx: number; onAisle: boolean };

function cross(a: LayoutPoint, b: LayoutPoint, c: LayoutPoint) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function onSegment(a: LayoutPoint, b: LayoutPoint, p: LayoutPoint) {
  return Math.abs(cross(a, b, p)) < 1e-7 && p.x >= Math.min(a.x, b.x) - 1e-7 &&
    p.x <= Math.max(a.x, b.x) + 1e-7 && p.y >= Math.min(a.y, b.y) - 1e-7 && p.y <= Math.max(a.y, b.y) + 1e-7;
}

function touchesWall(a: LayoutPoint, b: LayoutPoint, c: LayoutPoint, d: LayoutPoint) {
  const abC = cross(a, b, c), abD = cross(a, b, d), cdA = cross(c, d, a), cdB = cross(c, d, b);
  if (abC * abD < -1e-12 && cdA * cdB < -1e-12) return true;
  return onSegment(a, b, c) || onSegment(a, b, d) || onSegment(c, d, a) || onSegment(c, d, b);
}

function segmentIntersection(a: LayoutPoint, b: LayoutPoint, c: LayoutPoint, d: LayoutPoint): LayoutPoint | null {
  const dx = b.x - a.x, dy = b.y - a.y, ex = d.x - c.x, ey = d.y - c.y;
  const denominator = dx * ey - dy * ex;
  if (Math.abs(denominator) < 1e-9) return null;
  const t = ((c.x - a.x) * ey - (c.y - a.y) * ex) / denominator;
  const u = ((c.x - a.x) * dy - (c.y - a.y) * dx) / denominator;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a.x + t * dx, y: a.y + t * dy } : null;
}

function closestOnSegment(point: LayoutPoint, start: LayoutPoint, end: LayoutPoint): LayoutPoint {
  const dx = end.x - start.x, dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared ? Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared)) : 0;
  return { x: start.x + t * dx, y: start.y + t * dy };
}

export function calculatePhysicalRouteCandidates(layout: ActiveImportedLayout,
  mode: PhysicalRoutingMode = 'aisle_preferred'): PhysicalRouteCandidate[] {
  const origins = layout.objectPoints.filter((point) => point.type === 'warehouse_origin');
  const targets = layout.objectPoints.filter((point): point is typeof point & { type: 'delivery_point' | 'production_station' } =>
    point.type === 'delivery_point' || point.type === 'production_station');
  if (!targets.length) return [];
  if (!origins.length) return targets.map((target) => ({ targetId: target.id, targetName: target.name, targetType: target.type,
    status: 'unreachable', points: [], reviewRegions: [], reason: '缺少仓库出发点' }));

  const solidWalls = layout.lines.filter((line) => line.type === 'wall').flatMap((line) => wallPieces(line, layout.scaleMetersPerPixel));
  const aisles = layout.lines.filter((line) => line.type === 'aisle');
  const isAisleSegment = (a: LayoutPoint, b: LayoutPoint) => aisles.some((line) =>
    onSegment(line.start, line.end, a) && onSegment(line.start, line.end, b));
  const nodes: GraphNode[] = [];
  const indexByPosition = new Map<string, number>();
  const add = (point: LayoutPoint) => {
    const key = `${point.x.toFixed(4)},${point.y.toFixed(4)}`;
    const existing = indexByPosition.get(key);
    if (existing !== undefined) return existing;
    const index = nodes.length;
    nodes.push({ x: point.x, y: point.y });
    indexByPosition.set(key, index);
    return index;
  };
  const originIndexes = origins.map((origin) => add(origin.position));
  const targetIndexes = targets.map((target) => add(target.position));
  for (const line of aisles) { add(line.start); add(line.end); }
  for (let i = 0; i < aisles.length; i++) for (let j = i + 1; j < aisles.length; j++) {
    const crossing = segmentIntersection(aisles[i].start, aisles[i].end, aisles[j].start, aisles[j].end);
    if (crossing) add(crossing);
  }
  for (const object of [...origins, ...targets]) {
    const nearest = aisles.map((line) => closestOnSegment(object.position, line.start, line.end))
      .sort((a, b) => Math.hypot(a.x - object.position.x, a.y - object.position.y) -
        Math.hypot(b.x - object.position.x, b.y - object.position.y))[0];
    if (nearest) add(nearest);
  }
  for (const wall of layout.lines.filter((item) => item.type === 'wall')) {
    for (const opening of wall.openings ?? []) {
      add({ x: wall.start.x + (wall.end.x - wall.start.x) * opening.at,
        y: wall.start.y + (wall.end.y - wall.start.y) * opening.at });
    }
  }
  // The four nearby positions let a path turn around a free wall end without slipping through a joined corner.
  for (const wall of layout.lines.filter((item) => item.type === 'wall')) for (const vertex of [wall.start, wall.end]) {
    for (const dx of [-2, 2]) for (const dy of [-2, 2]) {
      const point = { x: vertex.x + dx, y: vertex.y + dy };
      if (point.x >= 0 && point.y >= 0 && point.x <= layout.width && point.y <= layout.height) add(point);
    }
  }

  const edges: Edge[][] = nodes.map(() => []);
  for (let a = 0; a < nodes.length; a++) for (let b = a + 1; b < nodes.length; b++) {
    if (solidWalls.some((wall) => touchesWall(nodes[a], nodes[b], wall.start, wall.end))) continue;
    const distancePx = Math.hypot(nodes[b].x - nodes[a].x, nodes[b].y - nodes[a].y);
    if (distancePx < 1e-7) continue;
    const onAisle = isAisleSegment(nodes[a], nodes[b]);
    edges[a].push({ to: b, distancePx, onAisle });
    edges[b].push({ to: a, distancePx, onAisle });
  }

  const distance = nodes.map(() => Infinity);
  const previous = nodes.map(() => -1);
  const originFor = nodes.map(() => -1);
  const visited = nodes.map(() => false);
  originIndexes.forEach((index, origin) => { distance[index] = 0; originFor[index] = origin; });
  for (let step = 0; step < nodes.length; step++) {
    let best = -1;
    for (let index = 0; index < nodes.length; index++) if (!visited[index] && (best < 0 || distance[index] < distance[best])) best = index;
    if (best < 0 || !Number.isFinite(distance[best])) break;
    visited[best] = true;
    for (const edge of edges[best]) {
      // Preference affects selection only; reported route distance remains the true geometric length.
      const next = distance[best] + edge.distancePx * (mode === 'aisle_preferred' && !edge.onAisle ? 3 : 1);
      if (next + 1e-8 < distance[edge.to]) {
        distance[edge.to] = next;
        previous[edge.to] = best;
        originFor[edge.to] = originFor[best];
      }
    }
  }

  return targets.map((target, targetIndex) => {
    const index = targetIndexes[targetIndex];
    if (!Number.isFinite(distance[index]) || originFor[index] < 0) return {
      targetId: target.id, targetName: target.name, targetType: target.type, status: 'unreachable' as const,
      points: [], reviewRegions: [], reason: '与所有仓库出发点之间存在不可穿越的墙，或目标点落在墙上',
    };
    const points: LayoutPoint[] = [];
    for (let cursor = index; cursor >= 0; cursor = previous[cursor]) points.push(nodes[cursor]);
    points.reverse();
    const segmentOnAisle = points.slice(1).map((point, part) => isAisleSegment(points[part], point));
    const physicalDistancePx = points.slice(1).reduce((sum, point, part) =>
      sum + Math.hypot(point.x - points[part].x, point.y - points[part].y), 0);
    const offAisleDistancePx = points.slice(1).reduce((sum, point, part) =>
      sum + (segmentOnAisle[part] ? 0 : Math.hypot(point.x - points[part].x, point.y - points[part].y)), 0);
    const reviewRegions = layout.regions.filter((region) => region.type === 'production_line' &&
      points.slice(1).some((point, part) => aisleEntersRegion({ id: '', name: '', type: 'aisle',
        start: points[part], end: point }, region))).map((region) => region.name);
    const origin = origins[originFor[index]];
    return { targetId: target.id, targetName: target.name, targetType: target.type,
      originId: origin.id, originName: origin.name, status: 'reachable' as const,
      distanceM: Math.round(physicalDistancePx * layout.scaleMetersPerPixel * 10) / 10,
      offAisleDistanceM: Math.round(offAisleDistancePx * layout.scaleMetersPerPixel * 10) / 10,
      segmentOnAisle, points, reviewRegions };
  });
}
