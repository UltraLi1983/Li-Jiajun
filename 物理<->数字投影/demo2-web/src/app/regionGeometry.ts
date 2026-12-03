export type GeometryPoint = { x: number; y: number };
export type GeometryRegion = { start: GeometryPoint; end: GeometryPoint; vertices?: GeometryPoint[] };

export function regionVertices(region: GeometryRegion): GeometryPoint[] {
  if (region.vertices && region.vertices.length >= 3) return region.vertices;
  const left = Math.min(region.start.x, region.end.x), right = Math.max(region.start.x, region.end.x);
  const top = Math.min(region.start.y, region.end.y), bottom = Math.max(region.start.y, region.end.y);
  return [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];
}

export function polygonBounds(vertices: GeometryPoint[]) {
  return { start: { x: Math.min(...vertices.map((p) => p.x)), y: Math.min(...vertices.map((p) => p.y)) },
    end: { x: Math.max(...vertices.map((p) => p.x)), y: Math.max(...vertices.map((p) => p.y)) } };
}

export function regionAreaPx2(region: GeometryRegion): number {
  const vertices = regionVertices(region);
  return Math.abs(vertices.reduce((sum, point, i) => {
    const next = vertices[(i + 1) % vertices.length];
    return sum + point.x * next.y - next.x * point.y;
  }, 0)) / 2;
}

function cross(a: GeometryPoint, b: GeometryPoint, c: GeometryPoint) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

export function polygonSelfIntersects(vertices: GeometryPoint[]): boolean {
  for (let i = 0; i < vertices.length; i++) for (let j = i + 1; j < vertices.length; j++) {
    if (j === i + 1 || i === 0 && j === vertices.length - 1) continue;
    const a = vertices[i], b = vertices[(i + 1) % vertices.length];
    const c = vertices[j], d = vertices[(j + 1) % vertices.length];
    const abC = cross(a, b, c), abD = cross(a, b, d), cdA = cross(c, d, a), cdB = cross(c, d, b);
    if (abC * abD <= 0 && cdA * cdB <= 0) return true;
  }
  return false;
}

export function pointInRegion(point: GeometryPoint, region: GeometryRegion): boolean {
  const vertices = regionVertices(region);
  let inside = false;
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const a = vertices[j], b = vertices[i];
    if (Math.abs(cross(a, b, point)) < 1e-7 && point.x >= Math.min(a.x, b.x) - 1e-7 &&
        point.x <= Math.max(a.x, b.x) + 1e-7 && point.y >= Math.min(a.y, b.y) - 1e-7 &&
        point.y <= Math.max(a.y, b.y) + 1e-7) return true;
    if ((a.y > point.y) !== (b.y > point.y) &&
        point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function segmentEntersRegion(start: GeometryPoint, end: GeometryPoint, region: GeometryRegion): boolean {
  const vertices = regionVertices(region);
  const parameters = [0, 1];
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i], b = vertices[(i + 1) % vertices.length];
    const dx = end.x - start.x, dy = end.y - start.y;
    const ex = b.x - a.x, ey = b.y - a.y;
    const denominator = dx * ey - dy * ex;
    if (Math.abs(denominator) < 1e-9) continue;
    const t = ((a.x - start.x) * ey - (a.y - start.y) * ex) / denominator;
    const u = ((a.x - start.x) * dy - (a.y - start.y) * dx) / denominator;
    if (t > 0 && t < 1 && u >= 0 && u <= 1) parameters.push(t);
  }
  parameters.sort((a, b) => a - b);
  for (let i = 1; i < parameters.length; i++) {
    if (parameters[i] - parameters[i - 1] < 1e-6) continue;
    const t = (parameters[i] + parameters[i - 1]) / 2;
    const point = { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t };
    if (pointInRegion(point, region) && vertices.every((a, k) => {
      const b = vertices[(k + 1) % vertices.length];
      return Math.abs(cross(a, b, point)) > 1e-6 || point.x < Math.min(a.x, b.x) - 1e-6 ||
        point.x > Math.max(a.x, b.x) + 1e-6 || point.y < Math.min(a.y, b.y) - 1e-6 ||
        point.y > Math.max(a.y, b.y) + 1e-6;
    })) return true;
  }
  return false;
}

export function polygonPoints(vertices: GeometryPoint[]): string {
  return vertices.map((point) => `${point.x},${point.y}`).join(' ');
}
