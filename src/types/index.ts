/**
 * @fileoverview Type definitions for RTL Schematic Editor
 * Provides complete TypeScript type safety across the application
 */

// Gate and component types
export const GATE_TYPES = [
  'AND', 'OR', 'NAND', 'NOR', 'XOR',
  'NOT', 'BUF', 'FF',
  'R', 'L', 'C'
] as const

export type GateType = typeof GATE_TYPES[number]

export interface GateDefinition {
  label: GateType
  color: string
  icon: string
  shape: string
  inputs: number
  outputs: number
  description: string
}

export interface GateNodeData {
  label: GateType
  instanceName?: string
  properties?: Record<string, any>
}

export interface Position {
  x: number
  y: number
}

export interface SchematicNode {
  id: string
  data: GateNodeData
  position: Position
  selected: boolean
  type: string
  zIndex?: number
  locked?: boolean
}

export interface SchematicEdge {
  id: string
  source: string
  target: string
  sourceHandle?: string
  targetHandle?: string
  animated: boolean
  style?: Record<string, any>
  label?: string
}

export interface DesignMetadata {
  name: string
  description: string
  author: string
  version: string
  createdAt: number
  updatedAt: number
  tags?: string[]
}

// Material database schema used by Physics Simulator and PCB layer‑states
export interface Material {
  id: string
  name: string
  formula?: string
  // electrical
  bandGapEV?: number
  resistivityOhmM?: number
  conductivitySPerM?: number
  electronMobilityCm2Vsec?: number
  holeMobilityCm2Vsec?: number
  saturationVelocityMS?: number

  // thermal
  thermalConductivityWmK?: number
  specificHeatJkgK?: number
  densityKgM3?: number
  meltingPointK?: number
  maxOperatingTempK?: number

  // optical / dielectric
  refractiveIndex?: number
  dielectricConstant?: number

  // mechanical / process
  youngsModulusGPa?: number
  poissonRatio?: number
  etchRateNmPerMin?: number
  depositionMethods?: string[]

  // misc
  costIndex?: number
  comments?: string
  // tags for search/filter
  tags?: string[]
  // extensible map for extra properties
  properties?: Record<string, any>

  // composite / mixture support
  components?: Array<{ materialId: string; fractionPercent: number }>
}

export interface DesignState {
  nodes: SchematicNode[]
  edges: SchematicEdge[]
  metadata: DesignMetadata
  zoom: number
  pan: { x: number; y: number }
}

export interface HistoryEntry {
  timestamp: number
  state: DesignState
  action: string
}

export interface DRCError {
  id: string
  type: 'floating_net' | 'unconnected_pin' | 'type_mismatch' | 'dangling_node'
  severity: 'error' | 'warning' | 'info'
  message: string
  nodeId?: string
  edgeId?: string
  suggestion?: string
}

export interface SynthesisResult {
  success: boolean
  nodeCount: number
  netCount: number
  criticalPath?: number
  timing?: {
    setup: number
    hold: number
  }
  nodes?: Array<{ id: string; type: string }>
  nets?: Array<{ id: string; source: string; targets: string[] }>
  errors?: string[]
}

export interface GDSExportOptions {
  technologyNode: '5nm' | '7nm' | '14nm' | '28nm' | '65nm'
  layer: number
  datatype: number
  resolution: number
  exportMasks: boolean
  optimizePath: boolean
}

export interface ExportConfig {
  verilog: {
    hierarchical: boolean
    beautify: boolean
  }
  gds: GDSExportOptions
  netlist: {
    format: 'SPICE' | 'Verilog' | 'JSON'
  }
}

export interface AppContextType {
  // State
  designState: DesignState
  selectedNodeId: string | null
  selectedEdgeId: string | null
  zoom: number
  routingType: 'straight' | 'orthogonal' | 'curved'
  isDirty: boolean
  drcErrors: DRCError[]
  
  // Node operations
  addNode: (gate: GateType, position: Position) => void
  updateNode: (id: string, data: Partial<SchematicNode>) => void
  deleteNode: (id: string) => void
  selectNode: (id: string | null) => void
  
  // Edge operations
  addEdge: (source: string, target: string, sourceHandle?: string, targetHandle?: string) => void
  deleteEdge: (id: string) => void
  
  // Design operations
  clearDesign: () => void
  setMetadata: (metadata: Partial<DesignMetadata>) => void
  
  // History
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
  
  // Validation
  validateDesign: () => DRCError[]
  
  // I/O
  saveToLocalStorage: () => void
  loadFromLocalStorage: () => boolean
  exportJSON: () => string
  importJSON: (json: string) => boolean
  exportXSLASH: () => string
  importXSLASH: (text: string) => boolean
}
