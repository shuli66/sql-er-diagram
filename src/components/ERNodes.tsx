// Chen's ER Diagram Node Components
// Entity = Rectangle, Attribute = Ellipse, Relationship = Diamond

import { memo } from 'react';
import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';

// ============ Entity Node (Rectangle) ============
export interface EntityNodeData {
  label: string;
  comment: string | null;
}
export type EntityNode = Node<EntityNodeData, 'entity'>;

export const EntityNodeComponent = memo(({ data }: NodeProps<EntityNode>) => {
  return (
    <div
      style={{
        background: '#fff',
        border: '2px solid #333',
        borderRadius: 2,
        padding: '0.7em 1.7em',
        fontWeight: 700,
        fontSize: 'var(--er-entity-font-size, 14px)',
        textAlign: 'center',
        minWidth: '5em',
        position: 'relative',
      }}
    >
      <Handle type="source" position={Position.Top} id="top" style={handleStyle} />
      <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyle} />
      <Handle type="source" position={Position.Left} id="left" style={handleStyle} />
      <Handle type="source" position={Position.Right} id="right" style={handleStyle} />
      <Handle type="target" position={Position.Top} id="t-top" style={handleStyle} />
      <Handle type="target" position={Position.Bottom} id="t-bottom" style={handleStyle} />
      <Handle type="target" position={Position.Left} id="t-left" style={handleStyle} />
      <Handle type="target" position={Position.Right} id="t-right" style={handleStyle} />
      <div>{data.label}</div>
      {data.comment && (
        <div style={{ fontSize: 'var(--er-entity-comment-font-size, 10px)', color: '#888', marginTop: 2 }}>{data.comment}</div>
      )}
    </div>
  );
});
EntityNodeComponent.displayName = 'EntityNodeComponent';

// ============ Attribute Node (Ellipse) ============
export interface AttributeNodeData {
  label: string;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
}
export type AttributeNode = Node<AttributeNodeData, 'attribute'>;

export const AttributeNodeComponent = memo(({ data }: NodeProps<AttributeNode>) => {
  return (
    <div
      style={{
        background: '#fff',
        border: '2px solid #333',
        borderRadius: '50%',
        padding: '0.5em 1.3em',
        fontSize: 'var(--er-attribute-font-size, 12px)',
        textAlign: 'center',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
      }}
    >
      <Handle type="target" position={Position.Top} id="top" style={handleStyle} />
      <Handle type="target" position={Position.Bottom} id="bottom" style={handleStyle} />
      <Handle type="target" position={Position.Left} id="left" style={handleStyle} />
      <Handle type="target" position={Position.Right} id="right" style={handleStyle} />
      <span
        style={{
          textDecoration: data.isPrimaryKey ? 'underline' : 'none',
          fontWeight: data.isPrimaryKey ? 700 : 400,
        }}
      >
        {data.label}
      </span>
    </div>
  );
});
AttributeNodeComponent.displayName = 'AttributeNodeComponent';

// ============ Relationship Node (Diamond) ============
export interface RelationshipNodeData {
  label: string;
}
export type RelationshipNode = Node<RelationshipNodeData, 'relationship'>;

export const RelationshipNodeComponent = memo(({ data }: NodeProps<RelationshipNode>) => {
  return (
    <div
      style={{
        position: 'relative',
        width: 'calc(var(--er-relationship-font-size, 11px) * 9)',
        height: 'calc(var(--er-relationship-font-size, 11px) * 5.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Handles at the 4 diamond tips */}
      <Handle type="target" position={Position.Top} id="top"
        style={{ ...handleStyle, top: 2, left: '50%' }} />
      <Handle type="target" position={Position.Bottom} id="bottom"
        style={{ ...handleStyle, bottom: 2, left: '50%' }} />
      <Handle type="target" position={Position.Left} id="left"
        style={{ ...handleStyle, left: 2, top: '50%' }} />
      <Handle type="target" position={Position.Right} id="right"
        style={{ ...handleStyle, right: 2, top: '50%' }} />
      <Handle type="source" position={Position.Top} id="s-top"
        style={{ ...handleStyle, top: 2, left: '50%' }} />
      <Handle type="source" position={Position.Bottom} id="s-bottom"
        style={{ ...handleStyle, bottom: 2, left: '50%' }} />
      <Handle type="source" position={Position.Left} id="s-left"
        style={{ ...handleStyle, left: 2, top: '50%' }} />
      <Handle type="source" position={Position.Right} id="s-right"
        style={{ ...handleStyle, right: 2, top: '50%' }} />
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 100 60"
        style={{ position: 'absolute', top: 0, left: 0 }}
      >
        <polygon
          points="50,2 98,30 50,58 2,30"
          fill="#fff"
          stroke="#333"
          strokeWidth="2"
        />
      </svg>
      <span
        style={{
          position: 'relative',
          zIndex: 1,
          fontSize: 'var(--er-relationship-font-size, 11px)',
          fontWeight: 600,
          textAlign: 'center',
          maxWidth: '70%',
          wordBreak: 'break-all',
        }}
      >
        {data.label}
      </span>
    </div>
  );
});
RelationshipNodeComponent.displayName = 'RelationshipNodeComponent';

const handleStyle: React.CSSProperties = {
  background: '#333',
  border: 'none',
  width: 6,
  height: 6,
  opacity: 0,
};
