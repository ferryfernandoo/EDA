import React, { useCallback, useState } from 'react'
import ReactFlow, {
  Node,
  Edge,
  addEdge,
  Connection,
  useNodesState,
  useEdgesState,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  useViewport,
} from 'reactflow'
import 'reactflow/dist/style.css'
import ThreeViewer from './ThreeViewer'
import GDSExporter from './GDSExporter'
import { PersistenceManager } from './utils/persistenceManager'

const nodeTypes = {
  AND: { label: 'AND', color: '#FF6B6B', icon: '&', shape: 'and' },
  OR: { label: 'OR', color: '#4ECDC4', icon: '|', shape: 'or' },
  NAND: { label: 'NAND', color: '#FF8C42', icon: '⊼', shape: 'nand' },
  NOR: { label: 'NOR', color: '#95E1D3', icon: '⊽', shape: 'nor' },
  XOR: { label: 'XOR', color: '#FFE66D', icon: '⊕', shape: 'xor' },
  FF: { label: 'FF', color: '#A8E6CF', icon: 'D', shape: 'ff' },
  BUF: { label: 'BUF', color: '#C7CEEA', icon: '→', shape: 'buf' },
  NOT: { label: 'NOT', color: '#FFCCBC', icon: '¬', shape: 'not' },
  R: { label: 'R', color: '#E91E63', icon: 'Ω', shape: 'resistor' },
  L: { label: 'L', color: '#2196F3', icon: '⧕', shape: 'inductor' },
  C: { label: 'C', color: '#FF9800', icon: '▯', shape: 'capacitor' },

  // Power & sources
  VCC: { label: 'VCC', color: '#10B981', icon: '⊕', shape: 'vcc' },
  GND: { label: 'GND', color: '#475569', icon: '⊖', shape: 'gnd' },
  VS: { label: 'VSource', color: '#06B6D4', icon: '🔋', shape: 'vsource' },

  // Instruments
  VM: { label: 'Voltmeter', color: '#8B5CF6', icon: '🔌', shape: 'voltmeter' },
  AM: { label: 'Ammeter', color: '#F97316', icon: '🔋', shape: 'ammeter' },
}

const initialNodes: Node[] = []
const initialEdges: Edge[] = []

// Logic gate SVG shapes
function LogicGateShape({ type, selected }: { type: string; selected: boolean }) {
  const shapeMap: { [key: string]: React.ReactNode } = {
    and: (
      <svg viewBox="0 0 120 80" style={{ width: '100%', height: '100%' }}>
        {/* Input pins */}
        <line x1="0" y1="25" x2="20" y2="25" stroke="#FFF" strokeWidth="2" />
        <line x1="0" y1="55" x2="20" y2="55" stroke="#FFF" strokeWidth="2" />
        {/* AND shape: rectangle on left, curved on right */}
        <path d="M 20 10 L 70 10 Q 100 10 100 40 Q 100 70 70 70 L 20 70 Z" fill="currentColor" stroke="#000" strokeWidth="2" />
        {/* Output pin */}
        <line x1="100" y1="40" x2="120" y2="40" stroke="#FFF" strokeWidth="2" />
        {/* Label */}
        <text x="45" y="48" fontSize="16" fontWeight="bold" textAnchor="middle" fill="#000">AND</text>
      </svg>
    ),
    or: (
      <svg viewBox="0 0 120 80" style={{ width: '100%', height: '100%' }}>
        {/* Input pins */}
        <line x1="0" y1="25" x2="20" y2="25" stroke="#FFF" strokeWidth="2" />
        <line x1="0" y1="55" x2="20" y2="55" stroke="#FFF" strokeWidth="2" />
        {/* OR shape: curved input, curved output */}
        <path d="M 15 10 Q 25 10 25 25 L 25 55 Q 25 70 15 70 Q 35 40 15 10 M 30 10 L 80 10 Q 110 10 110 40 Q 110 70 80 70 L 30 70 Q 35 55 35 40 Q 35 25 30 10" fill="currentColor" stroke="#000" strokeWidth="2" />
        {/* Output pin */}
        <line x1="110" y1="40" x2="120" y2="40" stroke="#FFF" strokeWidth="2" />
        {/* Label */}
        <text x="50" y="48" fontSize="14" fontWeight="bold" textAnchor="middle" fill="#000">OR</text>
      </svg>
    ),
    xor: (
      <svg viewBox="0 0 120 80" style={{ width: '100%', height: '100%' }}>
        {/* Input pins */}
        <line x1="0" y1="25" x2="18" y2="25" stroke="#FFF" strokeWidth="2" />
        <line x1="0" y1="55" x2="18" y2="55" stroke="#FFF" strokeWidth="2" />
        {/* XOR shape: two curved input lines */}
        <path d="M 12 10 Q 22 10 22 25 L 22 55 Q 22 70 12 70 Q 32 40 12 10" fill="currentColor" stroke="#000" strokeWidth="1.5" />
        <path d="M 18 10 L 80 10 Q 110 10 110 40 Q 110 70 80 70 L 18 70 Q 35 55 35 40 Q 35 25 18 10" fill="currentColor" stroke="#000" strokeWidth="2" />
        {/* Output pin */}
        <line x1="110" y1="40" x2="120" y2="40" stroke="#FFF" strokeWidth="2" />
        {/* Label */}
        <text x="50" y="48" fontSize="14" fontWeight="bold" textAnchor="middle" fill="#000">XOR</text>
      </svg>
    ),
    not: (
      <svg viewBox="0 0 100 60" style={{ width: '100%', height: '100%' }}>
        {/* Input pin */}
        <line x1="0" y1="30" x2="15" y2="30" stroke="#FFF" strokeWidth="2" />
        {/* NOT: triangle */}
        <polygon points="15,10 15,50 60,30" fill="currentColor" stroke="#000" strokeWidth="2" />
        {/* Bubble for inversion */}
        <circle cx="65" cy="30" r="6" fill="none" stroke="#000" strokeWidth="2" />
        {/* Output pin */}
        <line x1="71" y1="30" x2="100" y2="30" stroke="#FFF" strokeWidth="2" />
      </svg>
    ),
    nand: (
      <svg viewBox="0 0 120 80" style={{ width: '100%', height: '100%' }}>
        {/* Input pins */}
        <line x1="0" y1="25" x2="20" y2="25" stroke="#FFF" strokeWidth="2" />
        <line x1="0" y1="55" x2="20" y2="55" stroke="#FFF" strokeWidth="2" />
        {/* AND part */}
        <path d="M 20 10 L 70 10 Q 90 10 90 40 Q 90 70 70 70 L 20 70 Z" fill="currentColor" stroke="#000" strokeWidth="2" />
        {/* NOT bubble */}
        <circle cx="100" cy="40" r="8" fill="none" stroke="#000" strokeWidth="2" />
        {/* Output pin */}
        <line x1="108" y1="40" x2="120" y2="40" stroke="#FFF" strokeWidth="2" />
        {/* Label */}
        <text x="40" y="48" fontSize="14" fontWeight="bold" textAnchor="middle" fill="#000">NAND</text>
      </svg>
    ),
    nor: (
      <svg viewBox="0 0 120 80" style={{ width: '100%', height: '100%' }}>
        {/* Input pins */}
        <line x1="0" y1="25" x2="18" y2="25" stroke="#FFF" strokeWidth="2" />
        <line x1="0" y1="55" x2="18" y2="55" stroke="#FFF" strokeWidth="2" />
        {/* OR part */}
        <path d="M 12 10 Q 22 10 22 25 L 22 55 Q 22 70 12 70 Q 32 40 12 10 M 25 10 L 80 10 Q 90 10 90 40 Q 90 70 80 70 L 25 70 Q 35 55 35 40 Q 35 25 25 10" fill="currentColor" stroke="#000" strokeWidth="2" />
        {/* NOT bubble */}
        <circle cx="100" cy="40" r="8" fill="none" stroke="#000" strokeWidth="2" />
        {/* Output pin */}
        <line x1="108" y1="40" x2="120" y2="40" stroke="#FFF" strokeWidth="2" />
        {/* Label */}
        <text x="45" y="48" fontSize="13" fontWeight="bold" textAnchor="middle" fill="#000">NOR</text>
      </svg>
    ),
    buf: (
      <svg viewBox="0 0 100 60" style={{ width: '100%', height: '100%' }}>
        {/* Input pin */}
        <line x1="0" y1="30" x2="15" y2="30" stroke="#FFF" strokeWidth="2" />
        {/* BUF: triangle (buffer/driver) */}
        <polygon points="15,10 15,50 55,30" fill="currentColor" stroke="#000" strokeWidth="2" />
        {/* Output pin */}
        <line x1="55" y1="30" x2="100" y2="30" stroke="#FFF" strokeWidth="2" />
      </svg>
    ),
    ff: (
      <svg viewBox="0 0 100 80" style={{ width: '100%', height: '100%' }}>
        {/* Input (D) */}
        <line x1="0" y1="25" x2="15" y2="25" stroke="#FFF" strokeWidth="2" />
        {/* Clock */}
        <line x1="0" y1="55" x2="15" y2="55" stroke="#FFF" strokeWidth="2" />
        {/* Flip-flop rectangle */}
        <rect x="15" y="10" width="50" height="60" fill="currentColor" stroke="#000" strokeWidth="2" />
        {/* Output (Q) */}
        <line x1="65" y1="25" x2="100" y2="25" stroke="#FFF" strokeWidth="2" />
        {/* Label */}
        <text x="40" y="50" fontSize="16" fontWeight="bold" textAnchor="middle" fill="#000">FF</text>
      </svg>
    ),
    resistor: (
      <svg viewBox="0 0 100 60" style={{ width: '100%', height: '100%' }}>
        {/* Left input pin */}
        <line x1="0" y1="30" x2="10" y2="30" stroke="#FFF" strokeWidth="2" />
        {/* Resistor zigzag */}
        <polyline points="10,30 15,20 20,40 25,20 30,40 35,20 40,40 45,30" stroke="currentColor" strokeWidth="2" fill="none" />
        {/* Right output pin */}
        <line x1="45" y1="30" x2="100" y2="30" stroke="#FFF" strokeWidth="2" />
        {/* Label */}
        <text x="50" y="50" fontSize="12" fontWeight="bold" textAnchor="middle" fill="#000">R</text>
      </svg>
    ),

    // VCC (power rail)
    vcc: (
      <svg viewBox="0 0 80 60" style={{ width: '100%', height: '100%' }}>
        <line x1="10" y1="40" x2="40" y2="40" stroke="#FFF" strokeWidth="2" />
        <path d="M20 15 L40 15 L40 40 L20 40 Z" fill="currentColor" stroke="#000" strokeWidth="1" />
        <text x="45" y="22" fontSize="12" fontWeight="700" fill="#000">VCC</text>
      </svg>
    ),

    // GND symbol
    gnd: (
      <svg viewBox="0 0 80 60" style={{ width: '100%', height: '100%' }}>
        <line x1="20" y1="35" x2="60" y2="35" stroke="#FFF" strokeWidth="2" />
        <line x1="28" y1="40" x2="52" y2="40" stroke="currentColor" strokeWidth="2" />
        <line x1="32" y1="45" x2="48" y2="45" stroke="currentColor" strokeWidth="2" />
        <line x1="36" y1="50" x2="44" y2="50" stroke="currentColor" strokeWidth="2" />
        <text x="10" y="22" fontSize="12" fontWeight="700" fill="#000">GND</text>
      </svg>
    ),

    // Voltage source
    vsource: (
      <svg viewBox="0 0 100 60" style={{ width: '100%', height: '100%' }}>
        <line x1="0" y1="30" x2="30" y2="30" stroke="#FFF" strokeWidth="2" />
        <circle cx="50" cy="30" r="10" fill="none" stroke="currentColor" strokeWidth="3" />
        <line x1="60" y1="30" x2="100" y2="30" stroke="#FFF" strokeWidth="2" />
        <text x="50" y="18" fontSize="12" fontWeight="700" fill="#000">Vsrc</text>
      </svg>
    ),

    // Voltmeter
    voltmeter: (
      <svg viewBox="0 0 80 60" style={{ width: '100%', height: '100%' }}>
        <circle cx="40" cy="30" r="16" fill="none" stroke="currentColor" strokeWidth="3" />
        <text x="40" y="34" fontSize="12" fontWeight="700" textAnchor="middle" fill="#000">V</text>
      </svg>
    ),

    // Ammeter
    ammeter: (
      <svg viewBox="0 0 80 60" style={{ width: '100%', height: '100%' }}>
        <circle cx="40" cy="30" r="16" fill="none" stroke="currentColor" strokeWidth="3" />
        <text x="40" y="34" fontSize="12" fontWeight="700" textAnchor="middle" fill="#000">A</text>
      </svg>
    ),
    inductor: (
      <svg viewBox="0 0 100 60" style={{ width: '100%', height: '100%' }}>
        {/* Left input pin */}
        <line x1="0" y1="30" x2="10" y2="30" stroke="#FFF" strokeWidth="2" />
        {/* Inductor coils */}
        <path d="M 10 30 Q 15 20 20 30 Q 25 40 30 30 Q 35 20 40 30 Q 45 40 50 30" stroke="currentColor" strokeWidth="2.5" fill="none" />
        {/* Right output pin */}
        <line x1="50" y1="30" x2="100" y2="30" stroke="#FFF" strokeWidth="2" />
        {/* Label */}
        <text x="55" y="50" fontSize="12" fontWeight="bold" textAnchor="middle" fill="#000">L</text>
      </svg>
    ),
    capacitor: (
      <svg viewBox="0 0 100 60" style={{ width: '100%', height: '100%' }}>
        {/* Left input pin */}
        <line x1="0" y1="30" x2="35" y2="30" stroke="#FFF" strokeWidth="2" />
        {/* First plate */}
        <line x1="35" y1="15" x2="35" y2="45" stroke="currentColor" strokeWidth="3" />
        {/* Second plate */}
        <line x1="45" y1="15" x2="45" y2="45" stroke="currentColor" strokeWidth="3" />
        {/* Right output pin */}
        <line x1="45" y1="30" x2="100" y2="30" stroke="#FFF" strokeWidth="2" />
        {/* Label */}
        <text x="70" y="50" fontSize="12" fontWeight="bold" textAnchor="middle" fill="#000">C</text>
      </svg>
    ),
  }

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: shapeMap[type] ? 'currentColor' : '#FFF',
      }}
    >
      {shapeMap[type] || <span>?</span>}
    </div>
  )
}

// Custom gate component with handles
function GateNode({ data, selected }: { data: any; selected: boolean }) {
  const gateInfo = nodeTypes[data.label as keyof typeof nodeTypes]
  const isSingleInput = ['NOT', 'BUF', 'FF'].includes(data.label)
  const isTwoPin = ['R', 'L', 'C'].includes(data.label)

  const handleStyle = {
    width: '20px',
    height: '20px',
    borderRadius: '50%',
    border: '3px solid #0f172a',
    cursor: 'crosshair',
    zIndex: 100,
    backgroundColor: '#00D9FF',
  }

  return (
    <div
      style={{
        width: 120,
        height: isTwoPin ? 60 : 80,
        position: 'relative',
        pointerEvents: 'none', // Allow handles to capture events
      }}
    >
      {/* Input Handles - Left Side */}
      {isTwoPin ? (
        <Handle 
          type="target" 
          position={Position.Left} 
          id="A"
          style={{ ...handleStyle, backgroundColor: '#00D9FF', pointerEvents: 'auto' }}
          isConnectable={true}
        />
      ) : (
        <>
          <Handle 
            type="target" 
            position={Position.Left} 
            id="A"
            style={{ ...handleStyle, backgroundColor: '#00D9FF', top: '20%', pointerEvents: 'auto' }}
            isConnectable={true}
          />
          {!isSingleInput && (
            <Handle 
              type="target" 
              position={Position.Left} 
              id="B"
              style={{ ...handleStyle, backgroundColor: '#00D9FF', top: '80%', pointerEvents: 'auto' }}
              isConnectable={true}
            />
          )}
          {data.label === 'FF' && (
            <Handle 
              type="target" 
              position={Position.Bottom} 
              id="CLK"
              style={{ ...handleStyle, backgroundColor: '#FFD700', left: '30%', pointerEvents: 'auto' }}
              isConnectable={true}
            />
          )}
        </>
      )}

      {/* Output Handles - Right Side */}
      {isTwoPin ? (
        <Handle 
          type="source" 
          position={Position.Right} 
          id="B"
          style={{ ...handleStyle, backgroundColor: '#00FF00', pointerEvents: 'auto' }}
          isConnectable={true}
        />
      ) : (
        <Handle 
          type="source" 
          position={Position.Right} 
          id="Y"
          style={{ ...handleStyle, backgroundColor: '#00FF00', pointerEvents: 'auto' }}
          isConnectable={true}
        />
      )}

      {/* Main Node Content */}
      <div
        style={{
          width: 120,
          height: isTwoPin ? 60 : 80,
          backgroundColor: gateInfo?.color || '#666',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          border: selected ? '3px solid #fff' : '2px solid rgba(0,0,0,0.3)',
          boxShadow: selected ? '0 0 20px rgba(255,255,255,0.9)' : '0 4px 12px rgba(0,0,0,0.3)',
          cursor: 'grab',
          transition: 'all 0.2s',
          borderRadius: '4px',
          position: 'absolute',
          top: 0,
          left: 0,
          pointerEvents: 'auto',
        }}
        title={gateInfo?.label}
      >
        <LogicGateShape type={gateInfo?.shape || 'and'} selected={selected} />
      </div>
    </div>
  )
}

// Generate Verilog from schematic
function generateVerilog(nodes: Node[], edges: Edge[]): string {
  // Track ports and wires
  const internalWires = new Set<string>()
  const portInputs = new Set<string>()
  const portOutputs = new Set<string>()
  
  // Map nodes by ID for easier lookup
  const nodeMap = new Map(nodes.map(n => [n.id, n]))
  
  // Analyze edges to determine port directions
  const nodeInputs = new Map<string, Set<string>>()
  const nodeOutputs = new Map<string, Set<string>>()
  
  nodes.forEach(node => {
    nodeInputs.set(node.id, new Set())
    nodeOutputs.set(node.id, new Set())
  })
  
  edges.forEach((edge) => {
    const wireId = `net_${edge.id}`
    internalWires.add(wireId)
    
    const targetNode = nodeMap.get(edge.target)
    const sourceNode = nodeMap.get(edge.source)
    
    if (targetNode) {
      nodeInputs.get(edge.target)?.add(wireId)
    }
    if (sourceNode) {
      nodeOutputs.get(edge.source)?.add(wireId)
    }
    
    // If edge connects to parent (no target), it's a module output
    if (!targetNode) {
      portOutputs.add(wireId)
    }
    // If edge connects from parent (no source), it's a module input
    if (!sourceNode) {
      portInputs.add(wireId)
    }
  })
  
  // Build module declaration
  let verilog = `module top(\n`
  
  // System signals
  verilog += `  input clk,\n  input rst`
  
  // Module ports
  const allPorts = Array.from(portInputs).concat(Array.from(portOutputs))
  if (allPorts.length > 0) {
    verilog += `,\n`
    allPorts.forEach((port, i) => {
      const isInput = portInputs.has(port)
      const direction = isInput ? 'input' : 'output'
      verilog += `  ${direction} ${port}`
      verilog += i < allPorts.length - 1 ? ',\n' : '\n'
    })
  } else {
    verilog += '\n'
  }
  
  verilog += `);\n\n`
  
  // Wire declarations (exclude system signals)
  if (internalWires.size > 0) {
    verilog += `  // Internal wires\n`
    internalWires.forEach((wire) => {
      verilog += `  wire ${wire};\n`
    })
    verilog += `\n`
  }
  
  // Gate instances
  if (nodes.length > 0) {
    verilog += `  // Gate instances\n`
    nodes.forEach((node, i) => {
      const gateType = node.data.label.toLowerCase()
      const inputs = Array.from(nodeInputs.get(node.id) || []).slice(0, 2)
      const outputs = Array.from(nodeOutputs.get(node.id) || []).slice(0, 1)
      
      let inputA = inputs[0] || 'net_unused_0'
      let inputB = inputs[1] || 'net_unused_1'
      let output = outputs[0] || 'net_unused_out'
      
      verilog += `  ${gateType} u_${gateType}_${i} (`
      
      switch (gateType.toLowerCase()) {
        case 'not':
        case 'buf':
          verilog += `.A(${inputA}), .Y(${output})`
          break
        case 'ff':
          verilog += `.D(${inputA}), .CLK(clk), .Q(${output})`
          break
        case 'r':
        case 'l':
        case 'c':
          // Passive components: 2 pins (A, B)
          verilog += `.A(${inputA}), .B(${inputB})`
          break
        default: // AND, OR, NAND, NOR, XOR
          verilog += `.A(${inputA}), .B(${inputB}), .Y(${output})`
      }
      
      verilog += `);\n`
    })
  }
  
  verilog += `\nendmodule\n`
  return verilog
}

// CPU Region Layer Component - Uses viewport to properly track pan/zoom
function CpuRegionLayer({ cpuRegion }: { cpuRegion: any }) {
  const viewport = useViewport()
  
  if (!cpuRegion) return null
  
  // Transform coordinates based on current viewport pan and zoom
  // ReactFlow uses a transform matrix internally, we need to adjust our coordinates
  const x = cpuRegion.x * viewport.zoom + viewport.x
  const y = cpuRegion.y * viewport.zoom + viewport.y
  const w = cpuRegion.w * viewport.zoom
  const h = cpuRegion.h * viewport.zoom
  
  return (
    <svg
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 0,
      }}
    >
      <defs>
        <pattern id="dashed-border" x="12" y="0" patternUnits="userSpaceOnUse" width="12" height="2">
          <line x1="0" y1="0" x2="6" y2="0" stroke="#3b82f6" strokeWidth="2" />
        </pattern>
      </defs>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        fill="rgba(59,130,246,0.06)"
        stroke="#3b82f6"
        strokeWidth="3"
        strokeDasharray="8,4"
        rx={8}
      />
      <text
        x={x + 12}
        y={y + 20}
        fontSize="12"
        fontWeight="700"
        fill="#3b82f6"
        style={{ pointerEvents: 'none' }}
      >
        🖥️ Inside CPU
      </text>
    </svg>
  )
}

export default function SchematicEditor() {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges)
  const [routingType, setRoutingType] = useState<'straight' | 'orthogonal' | 'curved'>('curved')
  const [showSynthesis, setShowSynthesis] = useState(false)
  const [synthesisLoading, setSynthesisLoading] = useState(false)
  const [synthesisResult, setSynthesisResult] = useState<any>(null)
  const [verilogCode, setVerilogCode] = useState('')
  const [selectedNode, setSelectedNode] = useState<string | null>(null)
  const [showFileMenu, setShowFileMenu] = useState(false)
  const [rfInstance, setRfInstance] = useState<any>(null)
  const xslashFileInputRef = React.useRef<HTMLInputElement | null>(null)
  const [showGDSExporter, setShowGDSExporter] = useState(false)
  const [rightSidebarWidth, setRightSidebarWidth] = useState(280)
  const [isResizing, setIsResizing] = useState(false)

  // Load startup example (if set by Welcome). Supports .xslash (project state) and .v (loads verilog into panel).
  React.useEffect(() => {
    const key = localStorage.getItem('startupExample')
    if (!key) return
    ;(async () => {
      try {
        const resp = await fetch(key)
        if (!resp.ok) throw new Error(`Failed to fetch ${key}`)
        const text = await resp.text()
        if (key.endsWith('.json')) {
          const data = JSON.parse(text)
          if (data.nodes && data.edges) {
            setNodes(data.nodes)
            setEdges(data.edges)
            setVerilogCode('')
            alert('✅ Contoh "chip-macro" dimuat ke editor.')
          }
        } else if (key.endsWith('.xslash')) {
          const loaded = PersistenceManager.importFromXSLASH(text)
          if (loaded) {
            setNodes(loaded.nodes as any)
            setEdges(loaded.edges as any)
            setVerilogCode('')
            alert('✅ XSLASH contoh dimuat ke editor.')
          }
        } else if (key.endsWith('.v')) {
          setVerilogCode(text)
          alert('✅ Verilog contoh dimuat di panel Verilog. Klik Export / Synth untuk menjalankan.')
        }
      } catch (err) {
        console.error('Startup example load failed', err)
        alert('⚠️ Gagal memuat contoh startup: ' + String(err))
      } finally {
        localStorage.removeItem('startupExample')
      }
    })()
  }, [])

  // CPU Region state
  const [cpuRegion, setCpuRegion] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [drawingCpuRegion, setDrawingCpuRegion] = useState(false)
  const [cpuDrawStart, setCpuDrawStart] = useState<{ x: number; y: number } | null>(null)
  const [cpuDrawMode, setCpuDrawMode] = useState(false)

  // Pin editor state
  const [editingPin, setEditingPin] = useState<{ nodeId: string; pinIndex: number } | null>(null)
  const [pinForm, setPinForm] = useState<{ name: string; direction: 'in' | 'out' }>({ name: '', direction: 'in' })

  const handleMouseDown = () => {
    setIsResizing(true)
  }

  React.useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing) return
      const newWidth = Math.max(200, Math.min(600, window.innerWidth - e.clientX))
      setRightSidebarWidth(newWidth)
    }

    const handleMouseUp = () => {
      setIsResizing(false)
    }

    if (isResizing) {
      document.addEventListener('mousemove', handleMouseMove)
      document.addEventListener('mouseup', handleMouseUp)
      return () => {
        document.removeEventListener('mousemove', handleMouseMove)
        document.removeEventListener('mouseup', handleMouseUp)
      }
    }
  }, [isResizing])

  const onConnect = useCallback(
    (connection: Connection) => {
      // Validate connection: must be from source to target
      if (!connection.source || !connection.target) {
        console.warn('Invalid connection: missing source or target')
        return
      }

      // Prevent self-connections
      if (connection.source === connection.target) {
        console.warn('Cannot connect node to itself')
        return
      }

      const newEdge: Edge = {
        ...connection,
        id: `${connection.source}-${connection.target}-${Date.now()}`,
        animated: true,
        style: { stroke: '#00D9FF', strokeWidth: 2 },
      }
      
      console.log('✓ Connection created:', newEdge.id, 'from', connection.sourceHandle, 'to', connection.targetHandle)
      setEdges((eds) => addEdge(newEdge, eds))
    },
    [setEdges]
  )

  // Validation: only allow source -> target connections
  const isValidConnection = useCallback((connection: Connection) => {
    // Source must be a source handle (type 'source')
    // Target must be a target handle (type 'target')
    const sourceNode = nodes.find((n) => n.id === connection.source)
    const targetNode = nodes.find((n) => n.id === connection.target)
    
    if (!sourceNode || !targetNode) return false
    if (connection.source === connection.target) return false
    
    return true
  }, [nodes])

  // Debug: connection lifecycle handlers
  const onConnectStart = useCallback((event: React.MouseEvent<Element, MouseEvent> | React.TouchEvent<Element>, params: any) => {
    console.log('[Connect] start', params)
  }, [])

  const onConnectEnd = useCallback((event: React.MouseEvent<Element, MouseEvent> | React.TouchEvent<Element>) => {
    console.log('[Connect] end', event)
  }, [])

  const onDragStart = (event: React.DragEvent, gateType: string) => {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('gateType', gateType)
  }

  const onDragOver = (event: React.DragEvent) => {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
  }

  const handleCpuRegionStart = (e: React.MouseEvent) => {
    if (!cpuDrawMode) return
    e.preventDefault()
    e.stopPropagation()
    const canvasRect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    setCpuDrawStart({ x: e.clientX - canvasRect.left, y: e.clientY - canvasRect.top })
    setDrawingCpuRegion(true)
  }

  const handleCpuRegionMove = (e: React.MouseEvent) => {
    if (!drawingCpuRegion || !cpuDrawStart || !cpuDrawMode) return
    e.preventDefault()
    e.stopPropagation()
    const canvasRect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const currentX = e.clientX - canvasRect.left
    const currentY = e.clientY - canvasRect.top
    const w = currentX - cpuDrawStart.x
    const h = currentY - cpuDrawStart.y
    setCpuRegion({
      x: Math.min(cpuDrawStart.x, currentX),
      y: Math.min(cpuDrawStart.y, currentY),
      w: Math.abs(w),
      h: Math.abs(h),
    })
  }

  const handleCpuRegionEnd = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    setDrawingCpuRegion(false)
    if (cpuRegion && cpuRegion.w > 0 && cpuRegion.h > 0) {
      setCpuDrawMode(false) // Auto-disable mode after drawing
    }
  }

  // Helper: check if node is inside CPU region
  const isInsideCpuRegion = (nodePos: { x: number; y: number }): boolean => {
    if (!cpuRegion) return false
    return (
      nodePos.x >= cpuRegion.x &&
      nodePos.x <= cpuRegion.x + cpuRegion.w &&
      nodePos.y >= cpuRegion.y &&
      nodePos.y <= cpuRegion.y + cpuRegion.h
    )
  }

  const onDrop = (event: React.DragEvent) => {
    event.preventDefault()
    
    // Validate: CPU zone must exist before placing components
    if (!cpuRegion) {
      alert('⚠️ Buat CPU Zone terlebih dahulu!\n\n1. Klik tombol "📦 CPU Zone" di toolbar\n2. Drag untuk menggambar area CPU\n3. Kemudian barulah taruh komponen')
      return
    }
    
    const gateType = event.dataTransfer.getData('gateType')
    const canvasRect = (event.currentTarget as HTMLElement).getBoundingClientRect()
    const x = event.clientX - canvasRect.left
    const y = event.clientY - canvasRect.top

    // Default data per component type
    const defaultData: any = { label: gateType }
    if (gateType === 'R') defaultData.value = '1k'
    if (gateType === 'VS') defaultData.voltage = 5
    if (gateType === 'VCC') { defaultData.voltage = 5; defaultData.fixed = true }
    if (gateType === 'GND') { defaultData.voltage = 0; defaultData.fixed = true }
    if (gateType === 'VM') defaultData.mode = 'voltage'
    if (gateType === 'AM') defaultData.mode = 'current'

    const newNode: Node = {
      id: `${gateType}-${Date.now()}`,
      data: defaultData,
      position: { x, y },
      type: 'default',
    }

    setNodes((nds) => [...nds, newNode])
  }

  const handleExportVerilog = () => {
    const code = generateVerilog(nodes, edges)
    setVerilogCode(code)
    navigator.clipboard.writeText(code)
    alert('✅ Verilog exported and copied to clipboard!')
  }

  // Import .xslash file into schematic editor
  const handleImportXSLASH = (file: File | null) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      try {
        const raw = String(ev.target?.result || '')
        console.debug('[ImportXSLASH] file size:', raw.length)

        const loaded = (window as any).PersistenceManager?.importFromXSLASH
          ? (window as any).PersistenceManager.importFromXSLASH(raw)
          : null

        if (!loaded) {
          alert('⚠️ Gagal memuat .xslash — format tidak valid atau kosong.')
          return
        }

        // If XSLASH contains explicit schematic nodes, load them directly
        if (Array.isArray(loaded.nodes) && loaded.nodes.length) {
          setNodes(loaded.nodes as any)
          setEdges((loaded.edges || []) as any)
          setVerilogCode('')
          console.info('[ImportXSLASH] Loaded schematic:', loaded.nodes.length, 'nodes,', (loaded.edges || []).length, 'edges')

          // Ensure nodes are visible — ask react-flow to fit view after nodes mount
          setTimeout(() => rfInstance?.fitView?.({ padding: 0.1 }), 100)
        }
        // If XSLASH contains PCB shapes in metadata, convert shapes -> schematic nodes
        else if (loaded.metadata && Array.isArray((loaded.metadata as any).shapes)) {
          const shapes = (loaded.metadata as any).shapes as any[]
          const conv = shapes.map((s: any) => {
            const cx = (s.x || 0) + ((s.w || 0) / 2)
            const cy = (s.y || 0) + ((s.h || 0) / 2)
            return {
              id: s.id || `shape-${Math.random().toString(36).slice(2, 8)}`,
              type: 'default',
              position: { x: Math.round(cx), y: Math.round(cy) },
              data: { label: (s.type || s.id || 'SHAPE').toString().toUpperCase(), properties: { ...s } },
            }
          })
          setNodes(conv as any)
          setEdges([])
          setVerilogCode('')
          console.info('[ImportXSLASH] Converted', conv.length, 'shapes -> schematic nodes')

          setTimeout(() => rfInstance?.fitView?.({ padding: 0.1 }), 100)
        }
        // If metadata contains nodes (non-standard), use that
        else if (loaded.metadata && Array.isArray((loaded.metadata as any).nodes)) {
          setNodes((loaded.metadata as any).nodes as any)
          setEdges([])
          setVerilogCode('')
          console.info('[ImportXSLASH] Loaded nodes from metadata.nodes')

          setTimeout(() => rfInstance?.fitView?.({ padding: 0.1 }), 100)
        }
        // Nothing recognized — show helpful message
        else {
          alert('⚠️ File XSLASH tidak berisi nodes atau shapes yang bisa dimuat ke editor.')
          return
        }

        // Restore view if provided
        if (rfInstance?.setViewport && (typeof loaded.zoom === 'number' || loaded.pan)) {
          const vx = (loaded.pan && loaded.pan.x) || 0
          const vy = (loaded.pan && loaded.pan.y) || 0
          const vz = loaded.zoom || 1
          // slight delay to ensure react-flow instance ready
          setTimeout(() => rfInstance.setViewport({ x: vx, y: vy, zoom: vz }), 50)
        }

        alert('✅ Berhasil mengimpor .xslash ke editor')
      } catch (err) {
        console.error('Import .xslash failed', err)
        alert('⚠️ Gagal mengimpor .xslash: ' + String(err))
      }
    }
    reader.readAsText(file)
  }

  const handleSynthesize = async () => {
    // Filter nodes and edges to only include CPU zone components
    const cpuNodeIds = new Set(nodes.filter(n => isInsideCpuRegion(n.position)).map(n => n.id))
    const cpuNodes = nodes.filter(n => cpuNodeIds.has(n.id))
    const cpuEdges = edges.filter(e => cpuNodeIds.has(e.source) && cpuNodeIds.has(e.target))
    
    const code = generateVerilog(cpuNodes, cpuEdges)
    setSynthesisLoading(true)
    try {
      console.log('[Synth] Sending Verilog:', code)
      const response = await fetch('http://localhost:3000/api/synth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verilog: code }),
      })
      const data = await response.json()
      console.log('[Synth] Response:', data)
      console.log('[Synth] Nodes:', data.nodes?.length || 0, data.nodes)
      console.log('[Synth] Nets:', data.nets?.length || 0, data.nets)
      setSynthesisResult(data)
      setShowSynthesis(true)
    } catch (err) {
      console.error('[Synth] Error:', err)
      alert(`❌ Synthesis error: ${err}`)
    } finally {
      setSynthesisLoading(false)
    }
  }

  return (
    <div style={{ display: 'flex', height: '100vh', backgroundColor: '#ffffff', color: '#0f172a', fontFamily: 'Segoe UI, system-ui, sans-serif' }}>
      {/* Left Sidebar - Gate Palette */}
      <div style={{ width: 200, backgroundColor: '#f8fafc', borderRight: '2px solid #e2e8f0', padding: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <div style={{ padding: 16, borderBottom: '1px solid #e2e8f0', backgroundColor: '#f3f4f6' }}>
          <h2 style={{ margin: 0, fontSize: 14, fontWeight: 700, letterSpacing: 1, color: '#000000' }}>COMPONENTS</h2>
        </div>

        {/* Gate Palette */}
        <div style={{ padding: 12, flex: 1 }}>
          {Object.entries(nodeTypes).map(([key, gate]) => (
            <div
              key={key}
              draggable
              onDragStart={(e) => onDragStart(e, key)}
              style={{
                padding: '12px 10px',
                backgroundColor: gate.color + '20',
                borderRadius: 6,
                marginBottom: 10,
                cursor: 'grab',
                fontSize: 13,
                fontWeight: 600,
                border: `2px solid ${gate.color}40`,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                transition: 'all 0.2s',
              }}
              onMouseEnter={(e) => {
                const el = e.currentTarget as HTMLDivElement
                el.style.backgroundColor = gate.color + '20'
                el.style.borderColor = gate.color + '60'
                el.style.transform = 'translateX(4px)'
              }}
              onMouseLeave={(e) => {
                const el = e.currentTarget as HTMLDivElement
                el.style.backgroundColor = gate.color + '10'
                el.style.borderColor = gate.color + '30'
                el.style.transform = 'translateX(0)'
              }}
            >
              <div
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 4,
                  backgroundColor: gate.color,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {gate.icon}
              </div>
              {gate.label}
            </div>
          ))}
        </div>

        {/* Routing Options */}
        <div style={{ padding: 12, borderTop: '1px solid #e2e8f0' }}>
          <p style={{ fontSize: 11, color: '#888', textTransform: 'uppercase', letterSpacing: 0.8, margin: '0 0 8px 0' }}>Routing Mode</p>
          {['straight', 'orthogonal', 'curved'].map((type) => (
            <label key={type} style={{ display: 'flex', alignItems: 'center', marginBottom: 8, fontSize: 12, cursor: 'pointer' }}>
              <input
                type="radio"
                name="routing"
                value={type}
                checked={routingType === type}
                onChange={(e) => setRoutingType(e.target.value as any)}
                style={{ marginRight: 8, cursor: 'pointer' }}
              />
              <span style={{ textTransform: 'capitalize' }}>{type}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Main Canvas */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        {/* Top Toolbar */}
        <div style={{ height: 60, backgroundColor: '#f3f4f6', borderBottom: '2px solid #e2e8f0', display: 'flex', alignItems: 'center', paddingLeft: 16, gap: 8 }}>
          {/* Logo/Title */}
          <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: 1, marginRight: 24 }}>RTL DESIGNER</div>

          {/* Toolbar Buttons */}
          <button
            onClick={() => {
              setNodes([])
              setEdges([])
            }}
            style={{
              padding: '10px 16px',
              backgroundColor: '#fee2e2',
              color: '#dc2626',
              border: '1px solid #fecaca',
              borderRadius: 6,
              cursor: 'pointer',
              fontSize: 12,
              fontWeight: 600,
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => {
              const el = e.currentTarget as HTMLButtonElement
              el.style.backgroundColor = '#fecaca'
              el.style.boxShadow = '0 0 12px rgba(220, 38, 38, 0.3)'
            }}
            onMouseLeave={(e) => {
              const el = e.currentTarget as HTMLButtonElement
              el.style.backgroundColor = '#fee2e2'
              el.style.boxShadow = 'none'
            }}
          >
            🗑️ Clear
          </button>

          <button
            onClick={handleExportVerilog}
            style={{
              padding: '10px 16px',
              backgroundColor: '#dbeafe',
              color: '#0284c7',
              border: '1px solid #bfdbfe',
              borderRadius: 6,
              cursor: 'pointer',
              fontSize: 12,
              fontWeight: 600,
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => {
              const el = e.currentTarget as HTMLButtonElement
              el.style.backgroundColor = '#bfdbfe'
              el.style.boxShadow = '0 0 12px rgba(2, 132, 199, 0.3)'
            }}
            onMouseLeave={(e) => {
              const el = e.currentTarget as HTMLButtonElement
              el.style.backgroundColor = '#dbeafe'
              el.style.boxShadow = 'none'
            }}
          >
            📄 Export Verilog
          </button>

          <button
            onClick={handleSynthesize}
            disabled={synthesisLoading}
            style={{
              padding: '10px 16px',
              backgroundColor: synthesisLoading ? '#f3f4f6' : '#dbeafe',
              color: synthesisLoading ? '#9ca3af' : '#0284c7',
              border: synthesisLoading ? '1px solid #e5e7eb' : '1px solid #bfdbfe',
              borderRadius: 6,
              cursor: synthesisLoading ? 'not-allowed' : 'pointer',
              fontSize: 12,
              fontWeight: 600,
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => {
              if (!synthesisLoading) {
                const el = e.currentTarget as HTMLButtonElement
                el.style.backgroundColor = '#bfdbfe'
                el.style.boxShadow = '0 0 12px rgba(2, 132, 199, 0.3)'
              }
            }}
            onMouseLeave={(e) => {
              if (!synthesisLoading) {
                const el = e.currentTarget as HTMLButtonElement
                el.style.backgroundColor = '#dbeafe'
                el.style.boxShadow = 'none'
              }
            }}
          >
            {synthesisLoading ? '⏳ Synthesizing...' : '⚡ Synth & 3D'}
          </button>

          <button
            onClick={() => {
              // Auto-generate Verilog if not already generated
              if (!verilogCode) {
                const code = generateVerilog(nodes, edges)
                setVerilogCode(code)
              }
              setShowGDSExporter(!showGDSExporter)
            }}
            style={{
              padding: '10px 16px',
              marginLeft: 8,
              backgroundColor: '#f0fdf4',
              color: '#166534',
              border: '1px solid #bbf7d0',
              borderRadius: 6,
              cursor: 'pointer',
              fontSize: 12,
              fontWeight: 600,
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => {
              const el = e.currentTarget as HTMLButtonElement
              el.style.backgroundColor = '#dcfce7'
              el.style.boxShadow = '0 0 12px rgba(22, 101, 52, 0.3)'
            }}
            onMouseLeave={(e) => {
              const el = e.currentTarget as HTMLButtonElement
              el.style.backgroundColor = '#f0fdf4'
              el.style.boxShadow = 'none'
            }}
          >
            📦 ASML Export
          </button>

          <button
            onClick={() => {
              const state = {
                nodes: nodes as any,
                edges: edges as any,
                metadata: { name: `project_${Date.now()}`, description: '', author: '', version: '1.0', createdAt: Date.now(), updatedAt: Date.now() },
                zoom: 1,
                pan: { x: 0, y: 0 },
              }
              const txt = PersistenceManager.exportToXSLASH(state as any)
              const blob = new Blob([txt], { type: 'text/plain' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url
              a.download = `${state.metadata.name || 'design'}.xslash`
              document.body.appendChild(a)
              a.click()
              a.remove()
              URL.revokeObjectURL(url)
              alert('✅ Exported .xslash file')
            }}
            style={{ padding: '10px 16px', marginLeft: 8, backgroundColor: '#fff7ed', color: '#92400e', border: '1px solid #fed7aa', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}
            title="Export XSLASH"
          >
            ✨ Export .xslash
          </button>

          <input ref={xslashFileInputRef} type="file" accept=".xslash,text/xslash" style={{ display: 'none' }} onChange={(e) => handleImportXSLASH(e.target.files?.[0] ?? null)} />
          <button onClick={() => xslashFileInputRef.current?.click()} style={{ padding: '10px 16px', marginLeft: 8, backgroundColor: '#eef2ff', color: '#3730a3', border: '1px solid #e0e7ff', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 600 }} title="Import XSLASH">📁 Import .xslash</button>

          {/* Zoom Controls */}
          <button
            onClick={() => rfInstance?.zoomOut?.()}
            style={{ padding: '8px 12px', marginLeft: 8, borderRadius: 6, backgroundColor: '#f3f4f6', color: '#0f172a', border: '1px solid #e2e8f0' }}
            title="Zoom Out"
          >
            ➖ Zoom Out
          </button>
          <button
            onClick={() => rfInstance?.zoomIn?.()}
            style={{ padding: '8px 12px', marginLeft: 8, borderRadius: 6, backgroundColor: '#f3f4f6', color: '#0f172a', border: '1px solid #e2e8f0' }}
            title="Zoom In"
          >
            ➕ Zoom In
          </button>
          <button
            onClick={() => rfInstance?.fitView?.({ padding: 0.1 })}
            style={{ padding: '8px 12px', marginLeft: 8, borderRadius: 6, backgroundColor: '#f3f4f6', color: '#0f172a', border: '1px solid #e2e8f0' }}
            title="Fit View"
          >
            🔎 Fit
          </button>
          <button
            onClick={() => rfInstance?.setViewport?.({ x: 0, y: 0, zoom: 1 })}
            style={{ padding: '8px 12px', marginLeft: 8, borderRadius: 6, backgroundColor: '#f3f4f6', color: '#0f172a', border: '1px solid #e2e8f0' }}
            title="Reset View"
          >
            ↺ Reset
          </button>

          {/* CPU Region Drawing Mode Toggle */}
          <button
            onClick={() => {
              setCpuDrawMode(!cpuDrawMode)
              setDrawingCpuRegion(false)
            }}
            style={{
              padding: '8px 14px',
              marginLeft: 12,
              backgroundColor: cpuDrawMode ? '#06b6d4' : '#ffffff',
              border: cpuDrawMode ? '2px solid #06b6d4' : '1px solid #cbd5e1',
              borderRadius: '6px',
              cursor: 'crosshair',
              fontSize: '12px',
              fontWeight: '600',
              color: cpuDrawMode ? '#ffffff' : '#0f172a',
              transition: 'all 0.2s',
            }}
            title={cpuDrawMode ? 'CPU draw mode ON - drag to draw region' : 'Enable CPU region drawing'}
          >
            📦 {cpuDrawMode ? 'Drawing...' : 'CPU Zone'}
          </button>

          {/* Status Bar */}
          <div style={{ marginLeft: 'auto', marginRight: 16, fontSize: 11, color: '#888', display: 'flex', gap: 16 }}>
            <span>🔲 Gates: <strong style={{ color: '#00D9FF' }}>{nodes.length}</strong></span>
            <span>🔗 Nets: <strong style={{ color: '#FFE66D' }}>{edges.length}</strong></span>
            <span>📐 Routing: <strong style={{ color: '#A8E6CF' }}>{routingType}</strong></span>
          </div>
        </div>

        {/* React Flow Canvas */}
        <div 
          style={{ flex: 1, position: 'relative' }} 
          onDragOver={cpuDrawMode ? undefined : onDragOver}
          onDrop={cpuDrawMode ? undefined : onDrop}
          onMouseDown={cpuDrawMode ? handleCpuRegionStart : undefined}
          onMouseMove={cpuDrawMode ? handleCpuRegionMove : undefined}
          onMouseUp={handleCpuRegionEnd}
          onMouseLeave={handleCpuRegionEnd}
        >
          <ReactFlow
            nodes={nodes.map((n) => ({
              ...n,
              selected: n.id === selectedNode,
              type: 'default',
            }))}
            edges={edges.map((e) => ({
              ...e,
              type: routingType === 'straight' ? 'straight' : routingType === 'orthogonal' ? 'step' : 'bezier',
            }))}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            isValidConnection={isValidConnection}
            onConnectStart={onConnectStart}
            nodesConnectable={true}
            onNodeClick={(e, node) => setSelectedNode(node.id)}
            nodeTypes={{ default: GateNode }}
            minZoom={0.02}
            maxZoom={50}
            onInit={(instance) => setRfInstance(instance)}
            panOnDrag={!cpuDrawMode}
            zoomOnScroll={!cpuDrawMode}
            fitView
          >
            <CpuRegionLayer cpuRegion={cpuRegion} />
            <Background color="#e5e7eb" gap={20} size={1} />
            <Controls />
            <MiniMap style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }} />
          </ReactFlow>
        </div>
      </div>

      {/* Resize Handle */}
      <div
        onMouseDown={handleMouseDown}
        style={{
          width: 4,
          backgroundColor: isResizing ? '#3b82f6' : '#e2e8f0',
          cursor: 'col-resize',
          transition: 'all 0.2s',
          userSelect: 'none',
        }}
        title="Drag to resize"
      />

      {/* Right Sidebar - Properties & Hierarchy */}
      <div style={{ width: rightSidebarWidth, backgroundColor: '#f8fafc', borderLeft: '2px solid #e2e8f0', display: 'flex', flexDirection: 'column', overflowY: 'auto', minWidth: 200 }}>
        {/* Design Hierarchy */}
        <div style={{ padding: 16, borderBottom: '1px solid #e2e8f0' }}>
          <h3 style={{ margin: '0 0 12px 0', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#475569' }}>Hierarchy</h3>
          <div style={{ fontSize: 11, backgroundColor: '#ffffff', padding: 8, borderRadius: 4, maxHeight: 200, overflowY: 'auto', border: '1px solid #e2e8f0' }}>
            {nodes.length === 0 ? (
              <p style={{ color: '#cbd5e1', margin: 0 }}>No components added</p>
            ) : !cpuRegion ? (
              <p style={{ color: '#f97316', margin: 0, fontWeight: 700 }}>⚠️ Create CPU Zone first!</p>
            ) : (() => {
              const insideNodes = nodes.filter((n) => isInsideCpuRegion(n.position))
              const outsideNodes = nodes.filter((n) => !isInsideCpuRegion(n.position))
              
              return (
                <>
                  {/* CPU Zone Group */}
                  {insideNodes.length > 0 && (
                    <div style={{ marginBottom: 12 }}>
                      <div style={{ fontSize: 10, fontWeight: 700, color: '#10b981', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                        🖥️ <span>Inside CPU ({insideNodes.length})</span>
                      </div>
                      {insideNodes.map((node) => (
                        <div
                          key={node.id}
                          onClick={() => setSelectedNode(node.id)}
                          style={{
                            padding: '4px 6px',
                            cursor: 'pointer',
                            backgroundColor: selectedNode === node.id ? '#d1fae5' : 'transparent',
                            borderRadius: 3,
                            fontSize: 10,
                            marginBottom: 2,
                            marginLeft: 12,
                            color: selectedNode === node.id ? '#10b981' : '#64748b',
                            transition: 'all 0.2s',
                            borderLeft: '2px solid #10b981',
                            paddingLeft: 6,
                          }}
                        >
                          ✓ {node.data.label}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* PCB Group */}
                  {outsideNodes.length > 0 && (
                    <div>
                      <div style={{ fontSize: 10, fontWeight: 700, color: '#f97316', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                        📋 <span>PCB Design ({outsideNodes.length})</span>
                      </div>
                      {outsideNodes.map((node) => (
                        <div
                          key={node.id}
                          onClick={() => setSelectedNode(node.id)}
                          style={{
                            padding: '4px 6px',
                            cursor: 'pointer',
                            backgroundColor: selectedNode === node.id ? '#fed7aa' : 'transparent',
                            borderRadius: 3,
                            fontSize: 10,
                            marginBottom: 2,
                            marginLeft: 12,
                            color: selectedNode === node.id ? '#f97316' : '#64748b',
                            transition: 'all 0.2s',
                            borderLeft: '2px solid #f97316',
                            paddingLeft: 6,
                          }}
                        >
                          ✕ {node.data.label}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )
            })()}
          </div>
        </div>

        {/* Properties */}
        <div style={{ padding: 16, borderBottom: '1px solid #e2e8f0' }}>
          <h3 style={{ margin: '0 0 12px 0', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#475569' }}>Properties</h3>
          <div style={{ fontSize: 11, color: '#64748b' }}>
            <div style={{ marginBottom: 8 }}>
              <span style={{ color: '#94a3b8' }}>Total Nodes:</span> <strong style={{ color: '#3b82f6' }}>{nodes.length}</strong>
            </div>
            <div style={{ marginBottom: 8 }}>
              <span style={{ color: '#94a3b8' }}>Total Nets:</span> <strong style={{ color: '#f59e0b' }}>{edges.length}</strong>
            </div>
            <div style={{ marginBottom: 12 }}>
              <span style={{ color: '#94a3b8' }}>Routing:</span> <strong style={{ color: '#10b981', textTransform: 'capitalize' }}>{routingType}</strong>
            </div>
          </div>

          {/* CPU Region Status */}
          {cpuRegion && (
            <div style={{ padding: 8, borderRadius: 6, background: 'rgba(6,182,212,0.04)', border: '1px solid #06b6d4', marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#06b6d4' }}>🖥️ CPU Region</div>
                <button 
                  onClick={() => { setCpuRegion(null); setCpuDrawMode(false); setCpuDrawStart(null); setDrawingCpuRegion(false) }}
                  style={{ fontSize: 10, padding: '4px 6px', borderRadius: 4, border: 'none', background: '#f97316', color: '#fff', cursor: 'pointer' }}
                >
                  Clear
                </button>
              </div>
              <div style={{ fontSize: 10, color: '#64748b', paddingLeft: 8 }}>
                <div>Width: <strong>{Math.round(cpuRegion.w)}</strong> px</div>
                <div>Height: <strong>{Math.round(cpuRegion.h)}</strong> px</div>
              </div>
            </div>
          )}

          {/* Node-specific properties */}
          {selectedNode && (() => {
            const node = nodes.find(n => n.id === selectedNode)
            if (!node) return null
            const update = (patch: any) => setNodes(ns => ns.map(n => n.id === node.id ? { ...n, data: { ...n.data, ...patch } } : n))
            const inside = isInsideCpuRegion(node.position)

            return (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px dashed rgba(15,23,42,0.04)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <strong style={{ fontSize: 12 }}>{node.data.label} <span style={{ fontSize: 10, color: '#94a3b8' }}>({node.id})</span></strong>
                  <button onClick={() => { setNodes(ns => ns.filter(n => n.id !== node.id)); setSelectedNode(null) }} style={{ fontSize: 11, padding: '6px 8px', borderRadius: 8, background: 'linear-gradient(90deg,#ef4444,#f97316)', color: '#fff', border: 'none' }}>Delete</button>
                </div>

                {/* Inside/Outside status */}
                <div style={{ marginBottom: 8, padding: 8, borderRadius: 6, background: inside ? 'rgba(16,185,129,0.04)' : 'rgba(249,115,22,0.04)', border: `1px solid ${inside ? '#10b981' : '#f97316'}` }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: inside ? '#10b981' : '#f97316' }}>
                    {inside ? '🔒 Inside CPU' : '🔓 Outside CPU (PCB)'}
                  </div>
                </div>

                <div style={{ display: 'grid', gap: 8 }}>
                  <label style={{ fontSize: 12, color: '#475569' }}>Label</label>
                  <input value={node.data.label} onChange={(e) => update({ label: e.target.value })} style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 12 }} />

                  {node.data.value !== undefined && (
                    <>
                      <label style={{ fontSize: 12, color: '#475569' }}>Value (e.g., 1k, 10u)</label>
                      <input value={node.data.value} onChange={(e) => update({ value: e.target.value })} style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 12 }} />
                    </>
                  )}

                  {node.data.voltage !== undefined && (
                    <>
                      <label style={{ fontSize: 12, color: '#475569' }}>Voltage (V)</label>
                      <input type="number" value={node.data.voltage} onChange={(e) => update({ voltage: Number(e.target.value) })} style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 12 }} />
                      {node.data.fixed && <div style={{ fontSize: 11, color: '#94a3b8' }}>Sumber tegangan tetap (rail)</div>}
                    </>
                  )}

                  {(node.data.mode === 'voltage' || node.data.mode === 'current') && (
                    <div style={{ fontSize: 12, color: '#475569' }}>
                      <div style={{ marginBottom: 6 }}>Mode: <strong>{node.data.mode}</strong></div>
                      <div style={{ fontSize: 11, color: '#64748b' }}>Probe will read values when a simulation is run.</div>
                    </div>
                  )}

                  {/* IC Pin Editor */}
                  {(node.data.label === 'IC' || node.data.pins) && (
                    <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px dashed rgba(15,23,42,0.04)' }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 8 }}>Pins:</div>
                      <div style={{ display: 'grid', gap: 6, marginBottom: 8 }}>
                        {(node.data.pins || []).map((pin: any, idx: number) => (
                          <div key={idx} style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 11, padding: 6, background: '#f8fafc', borderRadius: 6 }}>
                            <span style={{ flex: 1 }}>{pin.name} ({pin.direction})</span>
                            <button onClick={() => { setEditingPin({ nodeId: node.id, pinIndex: idx }); setPinForm({ name: pin.name, direction: pin.direction }) }} style={{ padding: '4px 6px', borderRadius: 4, border: 'none', background: '#e2e8f0', cursor: 'pointer', fontSize: 10 }}>Edit</button>
                            <button onClick={() => update({ pins: (node.data.pins || []).filter((_, i: number) => i !== idx) }) } style={{ padding: '4px 6px', borderRadius: 4, border: 'none', background: '#fecaca', color: '#7f1d1d', cursor: 'pointer', fontSize: 10 }}>×</button>
                          </div>
                        ))}
                      </div>

                      {/* Add Pin UI */}
                      {editingPin?.nodeId === node.id ? (
                        <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
                          <input value={pinForm.name} onChange={(e) => setPinForm({ ...pinForm, name: e.target.value })} placeholder="Pin name" style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid #3b82f6', fontSize: 11 }} />
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button onClick={() => setPinForm({ ...pinForm, direction: 'in' })} style={{ flex: 1, padding: '6px 8px', borderRadius: 6, border: 'none', background: pinForm.direction === 'in' ? '#3b82f6' : '#e2e8f0', color: pinForm.direction === 'in' ? '#fff' : '#475569', cursor: 'pointer', fontSize: 11 }}>Input</button>
                            <button onClick={() => setPinForm({ ...pinForm, direction: 'out' })} style={{ flex: 1, padding: '6px 8px', borderRadius: 6, border: 'none', background: pinForm.direction === 'out' ? '#3b82f6' : '#e2e8f0', color: pinForm.direction === 'out' ? '#fff' : '#475569', cursor: 'pointer', fontSize: 11 }}>Output</button>
                          </div>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button onClick={() => {
                              if (editingPin.pinIndex < node.data.pins.length) {
                                const updated = [...(node.data.pins || [])]; updated[editingPin.pinIndex] = { name: pinForm.name, direction: pinForm.direction };
                                update({ pins: updated });
                              } else {
                                update({ pins: [...(node.data.pins || []), { name: pinForm.name, direction: pinForm.direction }] });
                              }
                              setEditingPin(null);
                            }} style={{ flex: 1, padding: '6px 8px', borderRadius: 6, border: 'none', background: '#10b981', color: '#fff', cursor: 'pointer', fontSize: 11 }}>Save</button>
                            <button onClick={() => setEditingPin(null)} style={{ flex: 1, padding: '6px 8px', borderRadius: 6, border: 'none', background: '#e2e8f0', cursor: 'pointer', fontSize: 11 }}>Cancel</button>
                          </div>
                        </div>
                      ) : (
                        <button onClick={() => { setEditingPin({ nodeId: node.id, pinIndex: (node.data.pins || []).length }); setPinForm({ name: `pin${(node.data.pins || []).length + 1}`, direction: 'in' }) }} style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px dashed #3b82f6', background: 'transparent', color: '#3b82f6', cursor: 'pointer', fontSize: 11 }}>+ Add Pin</button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )
          })()}
        </div>

        {/* Synthesis Results */}
        {showSynthesis && synthesisResult && (
          <div style={{ padding: 16, borderBottom: '1px solid #e2e8f0' }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#3b82f6' }}>Synthesis</h3>
            <div style={{ fontSize: 10, backgroundColor: '#f0f4f8', padding: 8, borderRadius: 4, marginBottom: 12 }}>
              <p style={{ margin: '4px 0', color: '#64748b' }}>
                ✓ Nodes: <strong>{synthesisResult.nodes?.length || 0}</strong>
              </p>
              <p style={{ margin: '4px 0', color: '#64748b' }}>
                ✓ Nets: <strong>{synthesisResult.nets?.length || 0}</strong>
              </p>
            </div>

            {synthesisResult.nodes && synthesisResult.nets && (
              <ThreeViewer nodes={synthesisResult.nodes} nets={synthesisResult.nets} />
            )}
          </div>
        )}

        {/* GDS/ASML Export */}
        {showGDSExporter && (
          <div style={{ padding: 16, borderTop: '1px solid #e2e8f0' }}>
            <GDSExporter verilogCode={verilogCode} onExportComplete={() => setShowGDSExporter(false)} />
          </div>
        )}

        {/* Verilog Export */}
        {verilogCode && (
          <div style={{ padding: 16 }}>
            <h3 style={{ margin: '0 0 8px 0', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#06b6d4' }}>Generated Verilog</h3>
            <pre
              style={{
                fontSize: 9,
                backgroundColor: '#f8fafc',
                padding: 8,
                borderRadius: 4,
                overflow: 'auto',
                maxHeight: 200,
                margin: 0,
                color: '#64748b',
                fontFamily: 'Courier New, monospace',
                border: '1px solid #e2e8f0',
              }}
            >
              {verilogCode}
            </pre>
          </div>
        )}
      </div>
    </div>
  )
}
