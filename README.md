# SQL ER Diagram / SQL 转 ER 图工具

> 将 SQL DDL 语句实时转换为 Chen 符号 E-R 图的交互式可视化工具。

[English](#english) | [中文](#中文)

---

## 中文

### 功能特性

- **SQL 解析**：支持 `CREATE TABLE` 和 `ALTER TABLE ... ADD FOREIGN KEY` 语句
- **Chen 符号**：实体用矩形、属性用椭圆、关系用菱形，符合标准 ER 图规范
- **三种布局**：
  - 放射状（Radial）：高连接度实体居中，其余环绕
  - 层次状（Hierarchical）：基于 Dagre 算法的有向图布局
  - 环形（Circular）：所有实体均匀分布在圆上
- **实时字号调节**：滑块控制 0.5x–3.0x 比例，图形几何尺寸不变，适合导出论文插图
- **拖拽交互**：实体和属性节点均可自由拖拽，拖动实体时属性保持相对偏移
- **全屏模式**：仅右侧画布进入全屏，左侧 SQL 面板保持可见
- **导出**：一键导出 PNG / SVG 文件

### 技术栈

| 技术 | 用途 |
|------|------|
| React 19 + TypeScript | 前端框架 |
| Vite | 构建工具 |
| @xyflow/react | 流程图画布 |
| @dagrejs/dagre | 层次布局算法 |
| html-to-image | 画布导出 |
| file-saver | 文件下载 |

### 快速开始

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 构建生产版本
npm run build
```

启动后访问 http://localhost:5173

### 使用方法

1. 在左侧编辑器粘贴 SQL DDL 语句
2. 点击 **生成 ER 图** 按钮
3. 使用顶部工具栏切换布局模式、显示/隐藏属性
4. 拖拽节点调整位置，滚轮缩放画布
5. 调节 **字号** 滑块放大文字（适合导出高清图）
6. 点击 **导出 PNG** 或 **导出 SVG** 保存图片

### SQL 示例

```sql
CREATE TABLE users (
  id INT PRIMARY KEY AUTO_INCREMENT COMMENT '用户ID',
  name VARCHAR(100) NOT NULL COMMENT '用户名',
  email VARCHAR(200) UNIQUE COMMENT '邮箱'
);

CREATE TABLE orders (
  id INT PRIMARY KEY AUTO_INCREMENT COMMENT '订单ID',
  user_id INT NOT NULL COMMENT '用户',
  amount DECIMAL(10,2) COMMENT '金额'
);

ALTER TABLE orders
  ADD FOREIGN KEY (user_id) REFERENCES users(id);
```

### 项目结构

```
src/
├── App.tsx                        # 主入口：编辑器、布局控制、画布、导出
├── utils/
│   ├── sqlParser.ts               # SQL DDL 解析器
│   ├── erGenerator.ts             # 节点/边生成 + 布局算法
│   └── geometry.ts                # 形状边界交点计算
└── components/
    ├── ERNodes.tsx                # 实体/属性/关系节点组件
    └── GeometryStraightEdge.tsx   # 几何直线边组件
```

---

## English

### Features

- **SQL Parsing**: Supports `CREATE TABLE` and `ALTER TABLE ... ADD FOREIGN KEY`
- **Chen Notation**: Rectangles for entities, ellipses for attributes, diamonds for relationships
- **Three Layouts**: Radial, Hierarchical (Dagre), Circular
- **Real-time Font Scaling**: 0.5x–3.0x slider — enlarges text without changing geometry, ideal for paper figures
- **Drag & Drop**: Entities and attributes are freely draggable; attributes maintain relative offsets when their parent entity moves
- **Fullscreen**: Right-side canvas only, left SQL panel stays visible
- **Export**: One-click PNG / SVG download

### Quick Start

```bash
npm install
npm run dev
```

Visit http://localhost:5173

### Tech Stack

React 19 · TypeScript · Vite · @xyflow/react · Dagre · html-to-image

---

## License

MIT
