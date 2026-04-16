import { memo } from 'react';
import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import type { Column } from '../utils/sqlParser';

export interface TableNodeData {
  label: string;
  columns: Column[];
  comment: string | null;
  headerColor: string;
  showAttributes: boolean;
}

export type TableNode = Node<TableNodeData, 'table'>;

const constraintIcons: Record<string, { label: string; color: string; title: string }> = {
  pk: { label: 'PK', color: '#e6a23c', title: 'Primary Key' },
  fk: { label: 'FK', color: '#409eff', title: 'Foreign Key' },
  nn: { label: 'NN', color: '#f56c6c', title: 'NOT NULL' },
  uq: { label: 'UQ', color: '#67c23a', title: 'Unique' },
  ai: { label: 'AI', color: '#909399', title: 'Auto Increment' },
};

function ConstraintBadge({ type }: { type: string }) {
  const info = constraintIcons[type];
  if (!info) return null;
  return (
    <span
      title={info.title}
      style={{
        display: 'inline-block',
        padding: '0 4px',
        marginLeft: 4,
        fontSize: 9,
        fontWeight: 700,
        borderRadius: 3,
        color: '#fff',
        background: info.color,
        lineHeight: '16px',
        verticalAlign: 'middle',
      }}
    >
      {info.label}
    </span>
  );
}

export const TableNodeComponent = memo(({ data }: NodeProps<TableNode>) => {
  const { label, columns, comment, headerColor, showAttributes } = data;

  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 6,
        border: '2px solid ' + headerColor,
        minWidth: 220,
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
        fontSize: 13,
        overflow: 'hidden',
      }}
    >
      {/* Table header */}
      <div
        style={{
          background: headerColor,
          color: '#fff',
          padding: '8px 12px',
          fontWeight: 700,
          fontSize: 14,
          textAlign: 'center',
          position: 'relative',
        }}
      >
        <Handle
          type="target"
          position={Position.Top}
          style={{ background: headerColor, border: 'none', width: 8, height: 8 }}
        />
        <div>{label}</div>
        {comment && (
          <div style={{ fontSize: 10, fontWeight: 400, opacity: 0.9, marginTop: 2 }}>
            {comment}
          </div>
        )}
      </div>

      {/* Columns */}
      {showAttributes && columns.length > 0 && (
        <div style={{ padding: 0 }}>
          {columns.map((col, idx) => (
            <div
              key={col.name}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '5px 12px',
                borderBottom: idx < columns.length - 1 ? '1px solid #f0f0f0' : 'none',
                background: col.isPrimaryKey ? '#fffbe6' : 'transparent',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', flex: 1, minWidth: 0 }}>
                <span
                  style={{
                    fontWeight: col.isPrimaryKey ? 600 : 400,
                    marginRight: 6,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {col.name}
                </span>
                {col.isPrimaryKey && <ConstraintBadge type="pk" />}
                {col.isForeignKey && <ConstraintBadge type="fk" />}
                {col.isNotNull && !col.isPrimaryKey && <ConstraintBadge type="nn" />}
                {col.isUnique && <ConstraintBadge type="uq" />}
                {col.isAutoIncrement && <ConstraintBadge type="ai" />}
              </div>
              <span style={{ color: '#8c8c8c', fontSize: 11, marginLeft: 8, whiteSpace: 'nowrap' }}>
                {col.type}
              </span>
            </div>
          ))}
        </div>
      )}

      <Handle
        type="source"
        position={Position.Bottom}
        style={{ background: headerColor, border: 'none', width: 8, height: 8 }}
      />
    </div>
  );
});

TableNodeComponent.displayName = 'TableNodeComponent';
