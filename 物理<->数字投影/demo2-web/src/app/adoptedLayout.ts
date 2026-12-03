import { analyzeRouteReadiness } from './activeImportedLayout';
import type { ActiveImportedLayout, RouteReadinessIssue } from './activeImportedLayout';
import { polygonSelfIntersects, regionAreaPx2 } from './regionGeometry';

const ACTIVE_KEY = 'demo2.activePhysicalLayoutRevision.v1';

export type MetricPoint = { xM: number; yM: number };
export type MetricPhysicalGeometry = {
  widthM: number;
  heightM: number;
  regions: { id: string; name: string; type: string; startM: MetricPoint; endM: MetricPoint; verticesM?: MetricPoint[]; areaM2: number }[];
  lines: { id: string; name: string; type: 'wall' | 'aisle'; startM: MetricPoint; endM: MetricPoint;
    lengthM: number; widthM?: number; openings: { id: string; centerM: MetricPoint; widthM: number }[] }[];
  points: { id: string; name: string; type: string; positionM: MetricPoint }[];
};

export function toMetricPhysicalGeometry(layout: ActiveImportedLayout): MetricPhysicalGeometry {
  const scale = layout.scaleMetersPerPixel;
  const metric = (point: { x: number; y: number }): MetricPoint => ({ xM: point.x * scale, yM: point.y * scale });
  return {
    widthM: layout.width * scale,
    heightM: layout.height * scale,
    regions: layout.regions.map((region) => ({
      id: region.id, name: region.name, type: region.type,
      startM: metric(region.start), endM: metric(region.end), verticesM: region.vertices?.map(metric),
      areaM2: region.overrideAreaM2 ?? regionAreaPx2(region) * scale * scale,
    })),
    lines: layout.lines.map((line) => ({
      id: line.id, name: line.name, type: line.type,
      startM: metric(line.start), endM: metric(line.end),
      lengthM: Math.hypot(line.end.x - line.start.x, line.end.y - line.start.y) * scale,
      widthM: line.widthM,
      openings: (line.openings ?? []).map((opening) => ({ id: opening.id,
        centerM: metric({ x: line.start.x + (line.end.x - line.start.x) * opening.at,
          y: line.start.y + (line.end.y - line.start.y) * opening.at }), widthM: opening.widthM })),
    })),
    points: layout.objectPoints.map((point) => ({ id: point.id, name: point.name, type: point.type,
      positionM: metric(point.position) })),
  };
}

export type PhysicalLayoutRevision = {
  id: string;
  documentId: string;
  sourceVersion: number;
  revision: number;
  adoptedAt: string;
  status: 'geometry_adopted';
  layout: ActiveImportedLayout;
  metricGeometry: MetricPhysicalGeometry;
  reviewIssues: RouteReadinessIssue[];
};

export function validatePhysicalLayout(layout: ActiveImportedLayout): RouteReadinessIssue[] {
  const issues = [...analyzeRouteReadiness(layout)];
  const add = (id: string, message: string) => issues.push({ id, severity: 'blocker', message });
  const inBounds = (point: { x: number; y: number }) => Number.isFinite(point.x) && Number.isFinite(point.y) &&
    point.x >= 0 && point.y >= 0 && point.x <= layout.width && point.y <= layout.height;
  if (!layout.buildingName.trim() || !layout.floorLabel.trim()) add('floor-identity', '请填写楼栋与楼层，再采纳物理版本。');
  if (!layout.regions.length) add('regions-required', '尚未标注功能区，不能采纳物理版本。');
  const seen = new Set<string>();
  for (const object of [...layout.regions, ...layout.lines, ...layout.objectPoints]) {
    if (!object.id || seen.has(object.id)) add(`id:${object.id}`, '对象 ID 缺失或重复，不能采纳。');
    seen.add(object.id);
  }
  for (const region of layout.regions) {
    if (!region.name.trim() || !inBounds(region.start) || !inBounds(region.end) ||
        (region.vertices && (region.vertices.length < 3 || region.vertices.some((point) => !inBounds(point)) || polygonSelfIntersects(region.vertices))) ||
        regionAreaPx2(region) < 1)
      add(`region:${region.id}`, `${region.name || '未命名区域'} 范围或名称无效。`);
  }
  for (const line of layout.lines) {
    if (!inBounds(line.start) || !inBounds(line.end) || Math.hypot(line.end.x - line.start.x, line.end.y - line.start.y) < 1)
      add(`line:${line.id}`, `${line.name} 的端点或长度无效。`);
    const lengthM = Math.hypot(line.end.x - line.start.x, line.end.y - line.start.y) * layout.scaleMetersPerPixel;
    for (const opening of line.openings ?? []) {
      if (line.type !== 'wall' || !Number.isFinite(opening.at) || !Number.isFinite(opening.widthM) || opening.widthM <= 0 ||
          opening.at * lengthM < opening.widthM / 2 || (1 - opening.at) * lengthM < opening.widthM / 2)
        add(`opening:${opening.id}`, `${line.name} 的门洞位置或净宽无效。`);
    }
  }
  for (const point of layout.objectPoints) {
    if (!point.name.trim() || !inBounds(point.position)) add(`point:${point.id}`, `${point.name || '未命名点位'} 的名称或坐标无效。`);
  }
  return issues;
}

export function loadActivePhysicalLayout(): PhysicalLayoutRevision | null {
  try {
    const raw = window.localStorage.getItem(ACTIVE_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return null;
    const item = value as Partial<PhysicalLayoutRevision>;
    return item.status === 'geometry_adopted' && typeof item.documentId === 'string' &&
      Number.isInteger(item.revision) && item.layout?.schemaVersion === 'demo2-imported-layout-v1' ? item as PhysicalLayoutRevision : null;
  } catch { return null; }
}

export function persistActivePhysicalLayout(revision: PhysicalLayoutRevision | null): boolean {
  try {
    if (revision) window.localStorage.setItem(ACTIVE_KEY, JSON.stringify(revision));
    else window.localStorage.removeItem(ACTIVE_KEY);
    return true;
  } catch { return false; }
}
