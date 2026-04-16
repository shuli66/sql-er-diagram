import type { Node, Edge } from '@xyflow/react';
import type { ParseResult, Relationship } from './sqlParser';
import type { EntityNodeData, AttributeNodeData, RelationshipNodeData } from '../components/ERNodes';
import Dagre from '@dagrejs/dagre';

export interface LayoutOptions {
  direction: 'TB' | 'LR';
  nodeSpacing: number;
  rankSpacing: number;
  showAttributes: boolean;
  layoutMode: 'radial' | 'hierarchical' | 'circular';
  fontScale: number;
}

const defaultOptions: LayoutOptions = {
  direction: 'TB',
  nodeSpacing: 60,
  rankSpacing: 100,
  showAttributes: true,
  layoutMode: 'radial',
  fontScale: 1,
};

type ERNode = Node<EntityNodeData | AttributeNodeData | RelationshipNodeData>;

const ENTITY_W = 120;
const ENTITY_H = 50;
const ATTR_W = 90;
const ATTR_H = 34;
const REL_W = 100;
const REL_H = 60;
const DEFAULT_ENTITY_FOOTPRINT = 380;

type Point = { x: number; y: number };

export function generateERDiagram(
  parseResult: ParseResult,
  options: Partial<LayoutOptions> = {}
): { nodes: ERNode[]; edges: Edge[] } {
  const opts = { ...defaultOptions, ...options };
  const { tables, relationships } = parseResult;
  const s = opts.fontScale;

  const nodes: ERNode[] = [];
  const edges: Edge[] = [];

  const tableColumnCountMap = Object.fromEntries(tables.map((t) => [t.name, t.columns.length]));
  const entityPositions = computeEntityPositions(
    tables.map((t) => t.name),
    relationships,
    opts,
    tableColumnCountMap,
  );
  const relationAnglesMap = buildRelationAnglesMap(entityPositions, relationships);

  tables.forEach((table) => {
    const pos = entityPositions[table.name];
    const center = getEntityCenter(pos);
    const entityId = `entity-${table.name}`;
    const label = table.comment || table.name;

    nodes.push({
      id: entityId,
      type: 'entity',
      position: pos,
      data: { label, comment: null } as EntityNodeData,
      style: { zIndex: 10 },
      draggable: true,
    });

    if (opts.showAttributes) {
      const attrCount = table.columns.length;
      const minRadius = attrCount > 0 ? (attrCount * (ATTR_W * s + 20)) / (2 * Math.PI) : 0;
      const radius = Math.max(140 * s, minRadius);
      const attributeAngles = getAttributeAngles(attrCount, relationAnglesMap[table.name] ?? []);

      table.columns.forEach((col, attrIdx) => {
        const angle = attributeAngles[attrIdx] ?? ((2 * Math.PI * attrIdx) / Math.max(attrCount, 1) - Math.PI / 2);
        const attrId = `attr-${table.name}-${col.name}`;

        nodes.push({
          id: attrId,
          type: 'attribute',
          position: {
            x: center.x + radius * Math.cos(angle) - (ATTR_W * s) / 2,
            y: center.y + radius * Math.sin(angle) - (ATTR_H * s) / 2,
          },
          data: {
            label: col.comment || col.name,
            isPrimaryKey: col.isPrimaryKey,
            isForeignKey: col.isForeignKey,
          } as AttributeNodeData,
          style: { zIndex: 5 },
          draggable: true,
        });

        edges.push({
          id: `e-${entityId}-${attrId}`,
          source: entityId,
          target: attrId,
          type: 'geometry',
          style: { stroke: '#333', strokeWidth: 1.5 },
        });
      });
    }
  });

  const processedRels = new Set<string>();
  relationships.forEach((rel) => {
    const relKey = [rel.fromTable, rel.toTable].sort().join('-');
    if (processedRels.has(relKey)) return;
    processedRels.add(relKey);

    const oneSidePos = entityPositions[rel.toTable];
    const manySidePos = entityPositions[rel.fromTable];
    if (!oneSidePos || !manySidePos) return;

    const oneCenter = getEntityCenter(oneSidePos);
    const manyCenter = getEntityCenter(manySidePos);
    const oneFootprint = getEntityFootprint(tableColumnCountMap, rel.toTable, s);
    const manyFootprint = getEntityFootprint(tableColumnCountMap, rel.fromTable, s);

    const relId = `rel-${rel.fromTable}-${rel.toTable}`;
    const fromTable = tables.find((t) => t.name === rel.fromTable);
    const fkCol = fromTable?.columns.find((c) => c.name === rel.fromColumn);
    const relLabel = fkCol?.comment || rel.fromColumn.replace(/_?id$/i, '') || rel.fromColumn;
    const relPosition = getRelationshipPosition(oneCenter, manyCenter, oneFootprint, manyFootprint);

    nodes.push({
      id: relId,
      type: 'relationship',
      position: relPosition,
      data: { label: relLabel } as RelationshipNodeData,
      style: { zIndex: 10 },
      draggable: false,
      selectable: false,
    });

    edges.push({
      id: `e-from-${relId}`,
      source: `entity-${rel.toTable}`,
      target: relId,
      type: 'geometry',
      style: { stroke: '#333', strokeWidth: 1.5 },
      data: { label: '1', labelOffset: { x: -10, y: -8 } },
    });

    edges.push({
      id: `e-to-${relId}`,
      source: relId,
      target: `entity-${rel.fromTable}`,
      type: 'geometry',
      style: { stroke: '#333', strokeWidth: 1.5 },
      data: { label: 'N', labelOffset: { x: 10, y: -8 } },
    });
  });

  return { nodes, edges };
}

function getEntityCenter(position: Point): Point {
  return {
    x: position.x + ENTITY_W / 2,
    y: position.y + ENTITY_H / 2,
  };
}

export function getEntityFootprint(tableColumnCountMap: Record<string, number>, tableName: string, fontScale = 1): number {
  const attrCount = tableColumnCountMap[tableName] ?? 0;
  const minRadius = attrCount > 0 ? (attrCount * (ATTR_W * fontScale + 20)) / (2 * Math.PI) : 0;
  const radius = Math.max(140 * fontScale, minRadius);
  return Math.max(DEFAULT_ENTITY_FOOTPRINT * fontScale, radius * 2 + ATTR_H * fontScale + 60);
}

function computeEntityPositions(
  tableNames: string[],
  relationships: Relationship[],
  opts: LayoutOptions,
  tableColumnCountMap: Record<string, number>,
): Record<string, Point> {
  switch (opts.layoutMode) {
    case 'hierarchical':
      return dagreEntityLayout(tableNames, relationships, opts, tableColumnCountMap);
    case 'circular':
      return circularEntityLayout(tableNames, tableColumnCountMap, opts.fontScale);
    default:
      return radialEntityLayout(tableNames, relationships, tableColumnCountMap, opts.fontScale);
  }
}

function buildRelationAnglesMap(
  entityPositions: Record<string, Point>,
  relationships: Relationship[],
): Record<string, number[]> {
  const result: Record<string, number[]> = {};
  Object.keys(entityPositions).forEach((name) => {
    result[name] = [];
  });

  relationships.forEach((rel) => {
    const fromPos = entityPositions[rel.fromTable];
    const toPos = entityPositions[rel.toTable];
    if (!fromPos || !toPos) return;

    const fromCenter = getEntityCenter(fromPos);
    const toCenter = getEntityCenter(toPos);
    result[rel.fromTable].push(Math.atan2(toCenter.y - fromCenter.y, toCenter.x - fromCenter.x));
    result[rel.toTable].push(Math.atan2(fromCenter.y - toCenter.y, fromCenter.x - toCenter.x));
  });

  return result;
}

function getAverageAngle(angles: number[]): number {
  if (!angles.length) return -Math.PI / 2;

  const vector = angles.reduce(
    (acc, angle) => ({ x: acc.x + Math.cos(angle), y: acc.y + Math.sin(angle) }),
    { x: 0, y: 0 },
  );

  if (vector.x === 0 && vector.y === 0) return -Math.PI / 2;
  return Math.atan2(vector.y, vector.x);
}

function getAttributeAngles(attrCount: number, relationAngles: number[]): number[] {
  if (attrCount <= 0) return [];
  if (attrCount === 1) {
    return relationAngles.length ? [getAverageAngle(relationAngles) + Math.PI] : [-Math.PI / 2];
  }

  if (relationAngles.length === 0) {
    return Array.from({ length: attrCount }, (_, i) => (2 * Math.PI * i) / attrCount - Math.PI / 2);
  }

  const safeCenter = getAverageAngle(relationAngles) + Math.PI;
  const arcSpan = (Math.PI * 4) / 3;
  return Array.from(
    { length: attrCount },
    (_, i) => safeCenter - arcSpan / 2 + (arcSpan * i) / (attrCount - 1),
  );
}

export function getRelationshipPosition(
  oneCenter: Point,
  manyCenter: Point,
  oneFootprint: number,
  manyFootprint: number,
): Point {
  const dx = manyCenter.x - oneCenter.x;
  const dy = manyCenter.y - oneCenter.y;
  const distance = Math.hypot(dx, dy) || 1;
  const ux = dx / distance;
  const uy = dy / distance;

  const start = {
    x: oneCenter.x + ux * Math.max(oneFootprint / 2 - 30, 0),
    y: oneCenter.y + uy * Math.max(oneFootprint / 2 - 30, 0),
  };
  const end = {
    x: manyCenter.x - ux * Math.max(manyFootprint / 2 - 30, 0),
    y: manyCenter.y - uy * Math.max(manyFootprint / 2 - 30, 0),
  };

  const center = {
    x: (start.x + end.x) / 2,
    y: (start.y + end.y) / 2,
  };

  return {
    x: center.x - REL_W / 2,
    y: center.y - REL_H / 2,
  };
}

function radialEntityLayout(
  tableNames: string[],
  relationships: Relationship[],
  tableColumnCountMap: Record<string, number>,
  fontScale = 1,
): Record<string, Point> {
  const positions: Record<string, Point> = {};
  const n = tableNames.length;
  const centerX = 600;
  const centerY = 500;

  if (n === 0) return positions;
  if (n === 1) {
    positions[tableNames[0]] = { x: centerX - ENTITY_W / 2, y: centerY - ENTITY_H / 2 };
    return positions;
  }

  const degree: Record<string, number> = {};
  tableNames.forEach((t) => { degree[t] = 0; });
  relationships.forEach((r) => {
    if (degree[r.fromTable] !== undefined) degree[r.fromTable]++;
    if (degree[r.toTable] !== undefined) degree[r.toTable]++;
  });

  const sorted = [...tableNames].sort((a, b) => degree[b] - degree[a]);
  const centerTable = sorted[0];
  const others = sorted.slice(1);
  const centerFootprint = getEntityFootprint(tableColumnCountMap, centerTable, fontScale);
  const maxOuterFootprint = Math.max(
    ...others.map((name) => getEntityFootprint(tableColumnCountMap, name, fontScale)),
    DEFAULT_ENTITY_FOOTPRINT * fontScale,
  );
  const radius = Math.max(centerFootprint / 2 + maxOuterFootprint / 2 + 140 * fontScale, others.length * 150 * fontScale);

  positions[centerTable] = { x: centerX - ENTITY_W / 2, y: centerY - ENTITY_H / 2 };
  others.forEach((name, i) => {
    const angle = (2 * Math.PI * i) / others.length - Math.PI / 2;
    positions[name] = {
      x: centerX + radius * Math.cos(angle) - ENTITY_W / 2,
      y: centerY + radius * Math.sin(angle) - ENTITY_H / 2,
    };
  });

  return positions;
}

function dagreEntityLayout(
  tableNames: string[],
  relationships: Relationship[],
  opts: LayoutOptions,
  tableColumnCountMap: Record<string, number>,
): Record<string, Point> {
  const g = new Dagre.graphlib.Graph().setDefaultEdgeLabel(() => ({}));
  const maxFootprint = Math.max(
    ...tableNames.map((name) => getEntityFootprint(tableColumnCountMap, name)),
    DEFAULT_ENTITY_FOOTPRINT,
  );

  g.setGraph({
    rankdir: opts.direction,
    nodesep: Math.max(maxFootprint, opts.nodeSpacing + 260),
    ranksep: Math.max(maxFootprint, opts.rankSpacing + 260),
    marginx: 180,
    marginy: 180,
  });

  tableNames.forEach((name) => g.setNode(name, { width: ENTITY_W, height: ENTITY_H }));
  relationships.forEach((rel) => {
    if (tableNames.includes(rel.fromTable) && tableNames.includes(rel.toTable)) {
      g.setEdge(rel.toTable, rel.fromTable);
    }
  });

  Dagre.layout(g);

  const positions: Record<string, Point> = {};
  tableNames.forEach((name) => {
    const node = g.node(name);
    positions[name] = {
      x: node.x - ENTITY_W / 2,
      y: node.y - ENTITY_H / 2,
    };
  });
  return positions;
}

function circularEntityLayout(
  tableNames: string[],
  tableColumnCountMap: Record<string, number>,
  fontScale = 1,
): Record<string, Point> {
  const positions: Record<string, Point> = {};
  const n = tableNames.length;
  const centerX = 600;
  const centerY = 500;
  const maxFootprint = Math.max(
    ...tableNames.map((name) => getEntityFootprint(tableColumnCountMap, name, fontScale)),
    DEFAULT_ENTITY_FOOTPRINT * fontScale,
  );
  const radius = Math.max(
    maxFootprint / (2 * Math.sin(Math.PI / Math.max(n, 3))) + 100 * fontScale,
    n * 120 * fontScale,
  );

  tableNames.forEach((name, i) => {
    const angle = (2 * Math.PI * i) / n - Math.PI / 2;
    positions[name] = {
      x: centerX + radius * Math.cos(angle) - ENTITY_W / 2,
      y: centerY + radius * Math.sin(angle) - ENTITY_H / 2,
    };
  });

  return positions;
}
