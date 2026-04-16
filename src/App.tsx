import { useState, useCallback, useRef, useEffect } from 'react';
import {
  ReactFlow,
  Controls,
  MiniMap,
  Background,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type NodeChange,
  ReactFlowProvider,
  Panel,
  useReactFlow,
  ConnectionMode,
  applyNodeChanges,
  useUpdateNodeInternals,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import {
  EntityNodeComponent,
  AttributeNodeComponent,
  RelationshipNodeComponent,
} from './components/ERNodes';
import { GeometryStraightEdge } from './components/GeometryStraightEdge';
import { parseSQL } from './utils/sqlParser';
import { generateERDiagram, getEntityFootprint, getRelationshipPosition, type LayoutOptions } from './utils/erGenerator';
import { toPng, toSvg } from 'html-to-image';
import { saveAs } from 'file-saver';

const nodeTypes = {
  entity: EntityNodeComponent,
  attribute: AttributeNodeComponent,
  relationship: RelationshipNodeComponent,
};

const edgeTypes = {
  geometry: GeometryStraightEdge,
};

const DEFAULT_SQL = `-- 示例：简单的用户-订单系统
CREATE TABLE users (
  id INT PRIMARY KEY AUTO_INCREMENT COMMENT '用户ID',
  username VARCHAR(50) NOT NULL UNIQUE COMMENT '用户名',
  email VARCHAR(100) NOT NULL COMMENT '邮箱',
  password VARCHAR(255) NOT NULL COMMENT '密码',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间'
) COMMENT='用户表';

CREATE TABLE orders (
  id INT PRIMARY KEY AUTO_INCREMENT COMMENT '订单ID',
  user_id INT NOT NULL COMMENT '用户ID',
  total_amount DECIMAL(10,2) NOT NULL COMMENT '总金额',
  status ENUM('pending','paid','shipped','completed') DEFAULT 'pending' COMMENT '订单状态',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  FOREIGN KEY (user_id) REFERENCES users(id)
) COMMENT='订单表';

CREATE TABLE order_items (
  id INT PRIMARY KEY AUTO_INCREMENT COMMENT '明细ID',
  order_id INT NOT NULL COMMENT '订单ID',
  product_name VARCHAR(200) NOT NULL COMMENT '商品名称',
  quantity INT NOT NULL DEFAULT 1 COMMENT '数量',
  price DECIMAL(10,2) NOT NULL COMMENT '单价',
  FOREIGN KEY (order_id) REFERENCES orders(id)
) COMMENT='订单明细表';`;

function ERDiagramCanvas() {
  const [sql, setSql] = useState(DEFAULT_SQL);
  const sqlRef = useRef(sql);
  useEffect(() => { sqlRef.current = sql; }, [sql]);
  const fontScaleRef = useRef(1);
  const [nodes, setNodes] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  const nodeOffsetsRef = useRef<Record<string, { parentId: string; dx: number; dy: number }>>({});

  const rebuildOffsets = useCallback((newNodes: Node[]) => {
    const offsets: Record<string, { parentId: string; dx: number; dy: number }> = {};
    const entityNodes = newNodes.filter((n) => n.type === 'entity');

    newNodes.forEach((n) => {
      if (n.type === 'attribute') {
        const match = n.id.match(/^attr-(\w+)-(\w+)$/);
        if (!match) return;
        const entity = entityNodes.find((e) => e.id === `entity-${match[1]}`);
        if (!entity) return;
        offsets[n.id] = {
          parentId: entity.id,
          dx: n.position.x - entity.position.x,
          dy: n.position.y - entity.position.y,
        };
      }
    });

    nodeOffsetsRef.current = offsets;
  }, []);

  const onNodesChange = useCallback((changes: NodeChange[]) => {
    setNodes((nds) => {
      const movedEntityIds = new Set(
        changes
          .filter((change) => change.type === 'position' && change.position)
          .map((change) => {
            const node = nds.find((n) => n.id === change.id);
            return node?.type === 'entity' ? change.id : null;
          })
          .filter(Boolean) as string[]
      );

      const movedAttributeIds = new Set(
        changes
          .filter((change) => change.type === 'position' && change.position)
          .map((change) => {
            const node = nds.find((n) => n.id === change.id);
            return node?.type === 'attribute' ? change.id : null;
          })
          .filter(Boolean) as string[]
      );

      let nextNodes = applyNodeChanges(changes, nds);
      const nodeMap = new Map(nextNodes.map((n) => [n.id, n]));

      if (movedEntityIds.size > 0) {
        nextNodes = nextNodes.map((node) => {
          if (node.type === 'attribute') {
            const offset = nodeOffsetsRef.current[node.id];
            if (offset && movedEntityIds.has(offset.parentId)) {
              const parent = nodeMap.get(offset.parentId);
              if (parent) {
                return {
                  ...node,
                  position: {
                    x: parent.position.x + offset.dx,
                    y: parent.position.y + offset.dy,
                  },
                };
              }
            }
          }

          if (node.type === 'relationship') {
            const match = node.id.match(/^rel-(\w+)-(\w+)$/);
            if (!match) return node;
            const entityA = nodeMap.get(`entity-${match[1]}`);
            const entityB = nodeMap.get(`entity-${match[2]}`);
            if (!entityA || !entityB) return node;
            if (!movedEntityIds.has(entityA.id) && !movedEntityIds.has(entityB.id)) return node;

            const parsed = parseSQL(sqlRef.current);
            const tableColumnCountMap = Object.fromEntries(parsed.tables.map((t) => [t.name, t.columns.length]));
            const entityAName = match[1];
            const entityBName = match[2];
            const oneCenter = { x: entityB.position.x + 60, y: entityB.position.y + 25 };
            const manyCenter = { x: entityA.position.x + 60, y: entityA.position.y + 25 };
            const oneFootprint = getEntityFootprint(tableColumnCountMap, entityBName, fontScaleRef.current);
            const manyFootprint = getEntityFootprint(tableColumnCountMap, entityAName, fontScaleRef.current);

            return {
              ...node,
              position: getRelationshipPosition(oneCenter, manyCenter, oneFootprint, manyFootprint),
            };
          }

          return node;
        });
      }

      if (movedAttributeIds.size > 0) {
        const finalNodeMap = new Map(nextNodes.map((n) => [n.id, n]));
        movedAttributeIds.forEach((attrId) => {
          const attrNode = finalNodeMap.get(attrId);
          if (!attrNode) return;
          const match = attrId.match(/^attr-(\w+)-(\w+)$/);
          if (!match) return;
          const parent = finalNodeMap.get(`entity-${match[1]}`);
          if (!parent) return;
          nodeOffsetsRef.current[attrId] = {
            parentId: parent.id,
            dx: attrNode.position.x - parent.position.x,
            dy: attrNode.position.y - parent.position.y,
          };
        });
      }

      return nextNodes;
    });
  }, [setNodes]);
  const [errors, setErrors] = useState<string[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [fontScale, setFontScale] = useState(1);
  const [layoutOptions, setLayoutOptions] = useState<LayoutOptions>({
    direction: 'TB',
    nodeSpacing: 60,
    rankSpacing: 100,
    showAttributes: true,
    layoutMode: 'radial',
  });
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const { fitView } = useReactFlow();
  const updateNodeInternals = useUpdateNodeInternals();

  // Fullscreen state
  const [isFullscreen, setIsFullscreen] = useState(false);
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
      setTimeout(() => fitView({ padding: 0.2 }), 100);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [fitView]);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      reactFlowWrapper.current?.requestFullscreen();
    } else {
      document.exitFullscreen();
    }
  }, []);

  const handleGenerate = useCallback(() => {
    const result = parseSQL(sql);
    setErrors(result.errors);

    if (result.tables.length > 0) {
      const { nodes: newNodes, edges: newEdges } = generateERDiagram(result, { ...layoutOptions, fontScale });
      rebuildOffsets(newNodes);
      setNodes(newNodes);
      setEdges(newEdges);
      setTimeout(() => fitView({ padding: 0.2 }), 100);
    }
  }, [sql, layoutOptions, fontScale, setNodes, setEdges, fitView, rebuildOffsets]);

  const handleAutoLayout = useCallback(() => {
    if (nodes.length === 0) return;
    const result = parseSQL(sql);
    if (result.tables.length > 0) {
      const { nodes: newNodes, edges: newEdges } = generateERDiagram(result, { ...layoutOptions, fontScale });
      rebuildOffsets(newNodes);
      setNodes(newNodes);
      setEdges(newEdges);
      setTimeout(() => fitView({ padding: 0.2 }), 100);
    }
  }, [nodes.length, sql, layoutOptions, fontScale, setNodes, setEdges, fitView, rebuildOffsets]);

  // Font size — applied live to canvas
  useEffect(() => {
    const el = document.querySelector('.react-flow') as HTMLElement;
    if (!el) return;
    fontScaleRef.current = fontScale;
    el.style.setProperty('--er-entity-font-size', `${Math.round(14 * fontScale)}px`);
    el.style.setProperty('--er-entity-comment-font-size', `${Math.round(10 * fontScale)}px`);
    el.style.setProperty('--er-attribute-font-size', `${Math.round(12 * fontScale)}px`);
    el.style.setProperty('--er-relationship-font-size', `${Math.round(11 * fontScale)}px`);
    el.style.setProperty('--er-edge-label-font-size', `${Math.round(13 * fontScale)}px`);

    if (nodes.length === 0) return;
    requestAnimationFrame(() => {
      updateNodeInternals(nodes.map((n) => n.id));
      requestAnimationFrame(() => {
        const result = parseSQL(sqlRef.current);
        if (result.tables.length === 0) return;
        const { nodes: newNodes, edges: newEdges } = generateERDiagram(result, { ...layoutOptions, fontScale });
        rebuildOffsets(newNodes);
        setNodes(newNodes);
        setEdges(newEdges);
        setTimeout(() => fitView({ padding: 0.2 }), 100);
      });
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fontScale]);

  const handleExport = useCallback(async (format: 'png' | 'svg') => {
    const el = document.querySelector('.react-flow') as HTMLElement;
    if (!el) return;
    try {
      if (format === 'png') {
        const dataUrl = await toPng(el, { backgroundColor: '#fafafa', pixelRatio: 2 });
        saveAs(dataUrl, 'er-diagram.png');
      } else {
        const dataUrl = await toSvg(el, { backgroundColor: '#fafafa' });
        saveAs(dataUrl, 'er-diagram.svg');
      }
    } catch (err) {
      console.error('Export failed:', err);
    }
  }, []);

  const toggleAttributes = useCallback(() => {
    const newShow = !layoutOptions.showAttributes;
    setLayoutOptions(prev => ({ ...prev, showAttributes: newShow }));
    // Re-generate to add/remove attribute nodes
    const result = parseSQL(sql);
    if (result.tables.length > 0) {
      const { nodes: newNodes, edges: newEdges } = generateERDiagram(result, {
        ...layoutOptions,
        showAttributes: newShow,
        fontScale: fontScale,
      });
      rebuildOffsets(newNodes);
      setNodes(newNodes);
      setEdges(newEdges);
      setTimeout(() => fitView({ padding: 0.2 }), 100);
    }
  }, [layoutOptions, sql, setNodes, setEdges, fitView]);

  return (
    <div style={{ display: 'flex', height: '100vh', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
      {/* Left panel - SQL input */}
      <div
        style={{
          width: 400,
          minWidth: 320,
          borderRight: '1px solid #e8e8e8',
          display: 'flex',
          flexDirection: 'column',
          background: '#fff',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid #e8e8e8',
            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            color: '#fff',
          }}
        >
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>SQL to ER Diagram</h1>
          <p style={{ margin: '4px 0 0', fontSize: 12, opacity: 0.9 }}>
            输入 CREATE TABLE SQL 语句，生成标准 Chen's E-R 图
          </p>
        </div>

        {/* SQL Input */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '12px 16px', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={handleGenerate} style={btnPrimary}>
              生成 E-R 图
            </button>
            <button onClick={() => setSql('')} style={btnDefault}>
              清空
            </button>
          </div>

          <textarea
            value={sql}
            onChange={(e) => setSql(e.target.value)}
            placeholder="在此输入 CREATE TABLE SQL 语句..."
            style={{
              flex: 1,
              padding: 12,
              fontFamily: '"Fira Code", "Cascadia Code", Consolas, monospace',
              fontSize: 13,
              lineHeight: 1.6,
              border: '1px solid #d9d9d9',
              borderRadius: 6,
              resize: 'none',
              outline: 'none',
              background: '#fafafa',
              color: '#333',
            }}
            spellCheck={false}
          />

          {errors.length > 0 && (
            <div
              style={{
                padding: '8px 12px',
                background: '#fff2f0',
                border: '1px solid #ffccc7',
                borderRadius: 6,
                fontSize: 12,
                color: '#cf1322',
              }}
            >
              {errors.map((err, i) => (
                <div key={i}>{err}</div>
              ))}
            </div>
          )}
        </div>

        {/* Legend */}
        <div style={{ padding: '12px 16px', borderTop: '1px solid #e8e8e8', fontSize: 12, color: '#595959' }}>
          <div style={{ fontWeight: 600, marginBottom: 6 }}>图例</div>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <div style={{ width: 20, height: 14, border: '2px solid #333', borderRadius: 1 }} />
              <span>实体</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <div style={{ width: 20, height: 14, border: '2px solid #333', borderRadius: '50%' }} />
              <span>属性</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <svg width="20" height="14" viewBox="0 0 20 14">
                <polygon points="10,1 19,7 10,13 1,7" fill="#fff" stroke="#333" strokeWidth="1.5" />
              </svg>
              <span>联系</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ textDecoration: 'underline', fontWeight: 700 }}>id</span>
              <span>= 主键</span>
            </div>
          </div>
        </div>

        {/* Settings panel */}
        <div style={{ borderTop: '1px solid #e8e8e8' }}>
          <button
            onClick={() => setShowSettings(!showSettings)}
            style={{
              width: '100%',
              padding: '10px 16px',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 13,
              color: '#595959',
              fontWeight: 500,
            }}
          >
            <span>布局设置</span>
            <span style={{ transform: showSettings ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
              &#9660;
            </span>
          </button>
          {showSettings && (
            <div style={{ padding: '0 16px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={labelStyle}>
                <span>排版方案</span>
                <select
                  value={layoutOptions.layoutMode}
                  onChange={(e) => setLayoutOptions(prev => ({ ...prev, layoutMode: e.target.value as 'radial' | 'hierarchical' | 'circular' }))}
                  style={selectStyle}
                >
                  <option value="radial">辐射布局</option>
                  <option value="hierarchical">层级布局</option>
                  <option value="circular">环形布局</option>
                </select>
              </label>
              <label style={labelStyle}>
                <span>布局方向</span>
                <select
                  value={layoutOptions.direction}
                  onChange={(e) => setLayoutOptions(prev => ({ ...prev, direction: e.target.value as 'TB' | 'LR' }))}
                  style={selectStyle}
                >
                  <option value="TB">从上到下</option>
                  <option value="LR">从左到右</option>
                </select>
              </label>
              <label style={labelStyle}>
                <span>节点间距</span>
                <input
                  type="range"
                  min={30}
                  max={200}
                  value={layoutOptions.nodeSpacing}
                  onChange={(e) => setLayoutOptions(prev => ({ ...prev, nodeSpacing: Number(e.target.value) }))}
                  style={{ flex: 1 }}
                />
                <span style={{ fontSize: 12, width: 30, textAlign: 'right' }}>{layoutOptions.nodeSpacing}</span>
              </label>
              <label style={labelStyle}>
                <span>层级间距</span>
                <input
                  type="range"
                  min={50}
                  max={300}
                  value={layoutOptions.rankSpacing}
                  onChange={(e) => setLayoutOptions(prev => ({ ...prev, rankSpacing: Number(e.target.value) }))}
                  style={{ flex: 1 }}
                />
                <span style={{ fontSize: 12, width: 30, textAlign: 'right' }}>{layoutOptions.rankSpacing}</span>
              </label>
            </div>
          )}
        </div>

        {/* Export & Fullscreen */}
        <div style={{ borderTop: '1px solid #e8e8e8', padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 13, color: '#595959', whiteSpace: 'nowrap' }}>字号</span>
            <input
              type="range"
              min={0.5}
              max={3}
              step={0.1}
              value={fontScale}
              onChange={(e) => setFontScale(Number(e.target.value))}
              style={{ flex: 1 }}
            />
            <span style={{ fontSize: 12, color: '#8c8c8c', width: 32, textAlign: 'right' }}>{fontScale.toFixed(1)}x</span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => handleExport('png')} style={{ ...btnDefault, flex: 1, fontSize: 13 }}>
              导出 PNG
            </button>
            <button onClick={() => handleExport('svg')} style={{ ...btnDefault, flex: 1, fontSize: 13 }}>
              导出 SVG
            </button>
            <button onClick={toggleFullscreen} style={{ ...btnDefault, fontSize: 13, padding: '8px 12px' }} title="图布全屏">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Right panel - ER diagram */}
      <div style={{ flex: 1, position: 'relative', background: '#fafafa' }} ref={reactFlowWrapper}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          connectionMode={ConnectionMode.Loose}
          fitView
          minZoom={0.1}
          maxZoom={3}
          defaultEdgeOptions={{
            type: 'geometry',
          }}
        >
          {!isFullscreen && <Controls />}
          {!isFullscreen && <MiniMap
            nodeColor={(node) => {
              if (node.type === 'entity') return '#4a90d9';
              if (node.type === 'attribute') return '#87d068';
              if (node.type === 'relationship') return '#fa8c16';
              return '#ccc';
            }}
            style={{ borderRadius: 6 }}
          />}
          <Background gap={16} size={1} color="#e8e8e8" />

          {/* Toolbar - hidden in fullscreen */}
          {!isFullscreen && <Panel position="top-right">
            <div style={{ display: 'flex', gap: 6, background: '#fff', padding: 8, borderRadius: 8, boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
              <button onClick={handleAutoLayout} style={toolbarBtn} title="美化排版">
                美化
              </button>
              <button onClick={toggleAttributes} style={toolbarBtn} title={layoutOptions.showAttributes ? '隐藏属性' : '显示属性'}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  {layoutOptions.showAttributes ? (
                    <>
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </>
                  ) : (
                    <>
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </>
                  )}
                </svg>
              </button>
            </div>
          </Panel>}

          {/* Empty state */}
          {nodes.length === 0 && (
            <Panel position="top-center">
              <div
                style={{
                  marginTop: 200,
                  textAlign: 'center',
                  color: '#bfbfbf',
                  fontSize: 16,
                }}
              >
                <div style={{ fontSize: 48, marginBottom: 16 }}>&#9783;</div>
                <div>在左侧输入 SQL 语句</div>
                <div>点击「生成 E-R 图」查看结果</div>
              </div>
            </Panel>
          )}
        </ReactFlow>
      </div>
    </div>
  );
}

// Styles
const btnPrimary: React.CSSProperties = {
  flex: 1,
  padding: '8px 16px',
  background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
  color: '#fff',
  border: 'none',
  borderRadius: 6,
  cursor: 'pointer',
  fontWeight: 600,
  fontSize: 14,
};

const btnDefault: React.CSSProperties = {
  padding: '8px 16px',
  background: '#fff',
  color: '#595959',
  border: '1px solid #d9d9d9',
  borderRadius: 6,
  cursor: 'pointer',
  fontSize: 14,
};

const toolbarBtn: React.CSSProperties = {
  padding: '6px 10px',
  background: 'none',
  border: '1px solid #e8e8e8',
  borderRadius: 4,
  cursor: 'pointer',
  fontSize: 12,
  fontWeight: 600,
  color: '#595959',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const labelStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  fontSize: 13,
  color: '#595959',
};

const selectStyle: React.CSSProperties = {
  flex: 1,
  padding: '4px 8px',
  border: '1px solid #d9d9d9',
  borderRadius: 4,
  fontSize: 13,
};

export default function App() {
  return (
    <ReactFlowProvider>
      <ERDiagramCanvas />
    </ReactFlowProvider>
  );
}
