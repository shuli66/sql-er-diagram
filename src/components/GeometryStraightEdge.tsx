import {
  BaseEdge,
  EdgeLabelRenderer,
  getStraightPath,
  useStoreApi,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import { getBoundaryIntersection, getLabelPoint, type ShapeBox } from '../utils/geometry';

type GeometryEdgeData = {
  label?: string;
  labelOffset?: { x?: number; y?: number };
};

export type GeometryEdge = Edge<GeometryEdgeData, 'geometry'>;

function inferShapeType(nodeType?: string): ShapeBox['type'] {
  if (nodeType === 'attribute') return 'attribute';
  if (nodeType === 'relationship') return 'relationship';
  return 'entity';
}

function getNodeBox(internalNode: any): ShapeBox | null {
  if (!internalNode) return null;

  const width = internalNode.measured?.width ?? internalNode.width ?? 0;
  const height = internalNode.measured?.height ?? internalNode.height ?? 0;
  const abs = internalNode.internals?.positionAbsolute ?? internalNode.position ?? { x: 0, y: 0 };
  const userNode = internalNode.internals?.userNode ?? internalNode;

  if (!width || !height) return null;

  return {
    x: abs.x,
    y: abs.y,
    width,
    height,
    type: inferShapeType(userNode.type),
  };
}

export function GeometryStraightEdge(props: EdgeProps<GeometryEdge>) {
  const { id, source, target, style, markerEnd, data } = props;
  const store = useStoreApi();
  const state = store.getState();
  const sourceNode = state.nodeLookup.get(source);
  const targetNode = state.nodeLookup.get(target);

  const sourceBox = getNodeBox(sourceNode);
  const targetBox = getNodeBox(targetNode);

  if (!sourceBox || !targetBox) {
    const [fallbackPath] = getStraightPath({
      sourceX: props.sourceX,
      sourceY: props.sourceY,
      targetX: props.targetX,
      targetY: props.targetY,
    });
    return <BaseEdge id={id} path={fallbackPath} style={style} markerEnd={markerEnd} />;
  }

  const sourcePoint = getBoundaryIntersection(sourceBox, targetBox);
  const targetPoint = getBoundaryIntersection(targetBox, sourceBox);
  const [edgePath] = getStraightPath({
    sourceX: sourcePoint.x,
    sourceY: sourcePoint.y,
    targetX: targetPoint.x,
    targetY: targetPoint.y,
  });

  const labelPoint = getLabelPoint(sourcePoint, targetPoint, 0.5);
  const labelX = labelPoint.x + (data?.labelOffset?.x ?? 0);
  const labelY = labelPoint.y + (data?.labelOffset?.y ?? 0);

  return (
    <>
      <BaseEdge id={id} path={edgePath} style={style} markerEnd={markerEnd} />
      {data?.label && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              fontSize: 'var(--er-edge-label-font-size, 13px)',
              fontWeight: 700,
              color: '#333',
              background: 'rgba(255,255,255,0.9)',
              padding: '0 4px',
              lineHeight: 1.2,
              pointerEvents: 'none',
              whiteSpace: 'nowrap',
            }}
            className="nodrag nopan"
          >
            {data.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
