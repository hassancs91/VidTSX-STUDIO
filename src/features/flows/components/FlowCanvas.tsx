import { useCallback, useEffect, useMemo, type CSSProperties } from 'react';
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type OnEdgesChange,
  type OnNodesChange,
  type Viewport,
} from 'reactflow';
import 'reactflow/dist/style.css';
import './flow-canvas.css';
import './connection-effect/connection-effect.css';
import { isPortCompatible } from '@shared/types/flows';
import { useNodeSpecs } from '../hooks/useNodeSpecs';
import { DATA_TYPE_COLOR } from '../services/node-style';
import type { FlowCanvasNodeData } from '../types';
import { CustomNode } from './CustomNode';
import { CONNECTION_EFFECT_ENABLED, CONNECTION_RADIUS, WIRE_EDGE_TYPE } from './connection-effect/config';
import { ConnectionEffectContext } from './connection-effect/connection-effect-context';
import { ConnectionEffectOverlay } from './connection-effect/ConnectionEffectOverlay';
import { PrismConnectionLine } from './connection-effect/PrismConnectionLine';
import { PrismWireEdge } from './connection-effect/PrismWireEdge';
import { useConnectionEffectController } from './connection-effect/useConnectionEffectController';
import { PALETTE_DRAG_TYPE } from './NodePalette';

type FlowNode = Node<FlowCanvasNodeData>;
type FlowEdge = Edge;

interface Props {
  nodes: FlowNode[];
  edges: FlowEdge[];
  viewport: Viewport;
  onNodesChange: OnNodesChange;
  onEdgesChange: OnEdgesChange;
  onConnect: (connection: Connection) => void;
  onViewportChange: (vp: Viewport) => void;
  onSelectionChange: (nodeId: string | null) => void;
  onDropNode: (typeId: string, position: { x: number; y: number }) => void;
  /** W8 Stage 4: bump to fit the view (a proposal landed on an empty canvas). */
  fitToken?: number;
}

const NODE_TYPES = { flowNode: CustomNode };
const EDGE_TYPES = { [WIRE_EDGE_TYPE]: PrismWireEdge };

// Where the canvas chrome sits. The mockup (and React Flow's own default) has
// the zoom buttons bottom-left and the minimap bottom-right; the app has had
// them the other way round, and the restyle keeps that. Swap the two to flip.
const CONTROLS_POSITION = 'bottom-right' as const;
const MINIMAP_POSITION = 'bottom-left' as const;

// One style object per wire color, so an edge's `style` keeps its identity
// between renders and React Flow does not redraw the wire on every node drag.
const WIRE_STYLES = new Map<string, CSSProperties>();
function wireStyle(color: string): CSSProperties {
  let style = WIRE_STYLES.get(color);
  if (!style) {
    style = { '--flow-wire': color } as CSSProperties;
    WIRE_STYLES.set(color, style);
  }
  return style;
}

function FlowCanvasInner({
  nodes,
  edges,
  viewport,
  onNodesChange,
  onEdgesChange,
  onConnect,
  onViewportChange,
  onSelectionChange,
  onDropNode,
  fitToken,
}: Props) {
  const { screenToFlowPosition, fitView } = useReactFlow();
  useEffect(() => {
    if (fitToken) window.setTimeout(() => fitView({ padding: 0.25, duration: 300 }), 50);
  }, [fitToken, fitView]);
  const { byId: specs } = useNodeSpecs();

  const isValidConnection = useCallback(
    (connection: Connection): boolean => {
      if (!connection.source || !connection.target) return false;
      if (connection.source === connection.target) return false;
      const sourceNode = nodes.find((n) => n.id === connection.source);
      const targetNode = nodes.find((n) => n.id === connection.target);
      if (!sourceNode || !targetNode) return false;
      const sourceSpec = specs[sourceNode.data.toolId];
      const targetSpec = specs[targetNode.data.toolId];
      if (!sourceSpec || !targetSpec) return false;
      const sourcePort = sourceSpec.outputs.find((p) => p.id === connection.sourceHandle);
      const targetPort = targetSpec.inputs.find((p) => p.id === connection.targetHandle);
      if (!sourcePort || !targetPort) return false;
      return isPortCompatible(sourcePort.dataType, targetPort.dataType);
    },
    [nodes, specs],
  );

  // Look only: each wire carries the color of its source port's data type as
  // the `--flow-wire` variable (flow-canvas.css draws with it). These are the
  // edges handed to React Flow for drawing; the graph hook's own edges, and so
  // what gets saved, are untouched. An edge that brings its own style (a
  // proposal's added / removed wire) keeps it.
  const paintedEdges = useMemo(() => {
    const toolOf = new Map(nodes.map((n) => [n.id, n.data.toolId]));
    return edges.map((edge) => {
      const toolId = toolOf.get(edge.source);
      const port = toolId ? specs[toolId]?.outputs.find((p) => p.id === edge.sourceHandle) : undefined;
      if (!port) return edge;
      const wire = wireStyle(DATA_TYPE_COLOR[port.dataType]);
      return { ...edge, style: edge.style ? { ...wire, ...edge.style } : wire };
    });
  }, [edges, nodes, specs]);

  // The connection effect (components/connection-effect/, one switch in its
  // config.ts). All of it is for drawing: the wires get the effect's edge type
  // on the copies handed to React Flow only; `onConnect` is called exactly as
  // before, after a note to the effect that a connection was made.
  // `isValidConnection` above stays the only judge of what may connect.
  const effect = useConnectionEffectController();
  const { noteConnect } = effect;
  const shownEdges = useMemo(
    () => (CONNECTION_EFFECT_ENABLED ? paintedEdges.map((edge) => (edge.type ? edge : { ...edge, type: WIRE_EDGE_TYPE })) : paintedEdges),
    [paintedEdges],
  );
  const handleConnect = useCallback(
    (connection: Connection) => {
      noteConnect(connection);
      onConnect(connection);
    },
    [noteConnect, onConnect],
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (e.dataTransfer.types.includes(PALETTE_DRAG_TYPE)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      const typeId = e.dataTransfer.getData(PALETTE_DRAG_TYPE);
      if (!typeId) return;
      e.preventDefault();
      const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      onDropNode(typeId, position);
    },
    [screenToFlowPosition, onDropNode],
  );

  return (
    <div className="flow-canvas w-full h-full" onDragOver={handleDragOver} onDrop={handleDrop}>
     <ConnectionEffectContext.Provider value={effect.state}>
      <ReactFlow
        nodes={nodes}
        edges={shownEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={CONNECTION_EFFECT_ENABLED ? handleConnect : onConnect}
        {...(CONNECTION_EFFECT_ENABLED
          ? {
              connectionRadius: CONNECTION_RADIUS,
              connectionLineComponent: PrismConnectionLine,
              edgeTypes: EDGE_TYPES,
              onConnectStart: effect.onConnectStart,
              onConnectEnd: effect.onConnectEnd,
            }
          : {})}
        onMove={(_e, vp) => onViewportChange(vp)}
        onSelectionChange={({ nodes: selectedNodes }) => {
          onSelectionChange(selectedNodes[0]?.id ?? null);
        }}
        isValidConnection={isValidConnection}
        nodeTypes={NODE_TYPES}
        defaultViewport={viewport}
        minZoom={0.2}
        maxZoom={2}
        deleteKeyCode={['Delete', 'Backspace']}
      >
        <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="var(--color-border)" />
        <Controls position={CONTROLS_POSITION} showInteractive={false} />
        <MiniMap
          position={MINIMAP_POSITION}
          pannable
          zoomable
          nodeColor="var(--color-border-hover)"
          maskColor="var(--color-scrim)"
          maskStrokeColor="var(--color-accent)"
        />
        {CONNECTION_EFFECT_ENABLED ? <ConnectionEffectOverlay /> : null}
      </ReactFlow>
     </ConnectionEffectContext.Provider>
    </div>
  );
}

export function FlowCanvas(props: Props) {
  return (
    <ReactFlowProvider>
      <FlowCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
