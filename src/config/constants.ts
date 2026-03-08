/**
 * @fileoverview Application constants and configuration
 */

import { GateDefinition } from '../types'

// Color palette
export const COLORS = {
  primary: '#3b82f6',
  secondary: '#8b5cf6',
  success: '#10b981',
  warning: '#f59e0b',
  danger: '#ef4444',
  neutral: '#6b7280',
  background: '#ffffff',
  surfaceLight: '#f8fafc',
  surfaceDark: '#1e293b',
  border: '#e2e8f0',
  text: '#0f172a',
  textMuted: '#64748b',
} as const

// Gate library with complete definitions
export const GATE_LIBRARY: Record<string, GateDefinition> = {
  AND: {
    label: 'AND',
    color: '#FF6B6B',
    icon: '&',
    shape: 'and',
    inputs: 2,
    outputs: 1,
    description: 'AND logic gate - output high when all inputs are high',
  },
  OR: {
    label: 'OR',
    color: '#4ECDC4',
    icon: '|',
    shape: 'or',
    inputs: 2,
    outputs: 1,
    description: 'OR logic gate - output high when any input is high',
  },
  NAND: {
    label: 'NAND',
    color: '#FF8C42',
    icon: '⊼',
    shape: 'nand',
    inputs: 2,
    outputs: 1,
    description: 'NAND logic gate - inverted AND',
  },
  NOR: {
    label: 'NOR',
    color: '#95E1D3',
    icon: '⊽',
    shape: 'nor',
    inputs: 2,
    outputs: 1,
    description: 'NOR logic gate - inverted OR',
  },
  XOR: {
    label: 'XOR',
    color: '#FFE66D',
    icon: '⊕',
    shape: 'xor',
    inputs: 2,
    outputs: 1,
    description: 'XOR logic gate - exclusive OR',
  },
  NOT: {
    label: 'NOT',
    color: '#FFCCBC',
    icon: '¬',
    shape: 'not',
    inputs: 1,
    outputs: 1,
    description: 'NOT logic gate - inverter/buffer',
  },
  BUF: {
    label: 'BUF',
    color: '#C7CEEA',
    icon: '→',
    shape: 'buf',
    inputs: 1,
    outputs: 1,
    description: 'Buffer - signal amplification/isolation',
  },
  FF: {
    label: 'FF',
    color: '#A8E6CF',
    icon: 'D',
    shape: 'ff',
    inputs: 2,
    outputs: 1,
    description: 'D Flip-Flop - sequential logic',
  },
  R: {
    label: 'R',
    color: '#E91E63',
    icon: 'Ω',
    shape: 'resistor',
    inputs: 1,
    outputs: 1,
    description: 'Resistor - passive component',
  },
  L: {
    label: 'L',
    color: '#2196F3',
    icon: '⧕',
    shape: 'inductor',
    inputs: 1,
    outputs: 1,
    description: 'Inductor - passive component',
  },
  C: {
    label: 'C',
    color: '#FF9800',
    icon: '▯',
    shape: 'capacitor',
    inputs: 1,
    outputs: 1,
    description: 'Capacitor - passive component',
  },
} as const

// Keyboard shortcuts
export const KEYBOARD_SHORTCUTS = {
  SAVE: ['Control', 's'],
  UNDO: ['Control', 'z'],
  REDO: ['Control', 'y'],
  DELETE: ['Delete'],
  DUPLICATE: ['Control', 'd'],
  SELECT_ALL: ['Control', 'a'],
  DESELECT: ['Escape'],
  ZOOM_IN: ['Control', '+'],
  ZOOM_OUT: ['Control', '-'],
  FIT_VIEW: ['Control', 'Home'],
  EXPORT_VERILOG: ['Control', 'e'],
  EXPORT_GDS: ['Control', 'g'],
} as const

// Design rules
export const DRC_RULES = {
  MIN_GATE_SPACING: 10,
  MAX_FANOUT: 32,
  MAX_FANIN: 8,
  MIN_WIRE_LENGTH: 5,
  MAX_NETS: 10000,
  MAX_NODES: 5000,
} as const

// Technology nodes for manufacturing
export const TECH_NODES = {
  '5nm': { name: '5nm (TSMC N5)', density: 1.0, power: 1.0 },
  '7nm': { name: '7nm (TSMC N7)', density: 0.92, power: 1.05 },
  '14nm': { name: '14nm (TSMC N14)', density: 0.65, power: 1.15 },
  '28nm': { name: '28nm (TSMC N28)', density: 0.35, power: 1.25 },
  '65nm': { name: '65nm (Foundry)', density: 0.15, power: 1.4 },
} as const

// Default design metadata
export const DEFAULT_DESIGN_METADATA = {
  name: 'Untitled Design',
  description: 'New RTL schematic design',
  author: 'EDA User',
  version: '1.0.0',
  createdAt: Date.now(),
  updatedAt: Date.now(),
} as const

// History settings
export const HISTORY_CONFIG = {
  MAX_HISTORY: 100,
  DEBOUNCE_MS: 500,
} as const

// Export options
export const DEFAULT_EXPORT_CONFIG = {
  verilog: {
    hierarchical: true,
    beautify: true,
  },
  gds: {
    technologyNode: '28nm' as const,
    layer: 10,
    datatype: 0,
    resolution: 0.001,
    exportMasks: true,
    optimizePath: true,
  },
  netlist: {
    format: 'SPICE' as const,
  },
} as const

// Synthesis configuration
export const SYNTHESIS_CONFIG = {
  TIMEOUT_MS: 30000,
  POLLING_INTERVAL_MS: 500,
  RETRIES: 3,
} as const

// Logger configuration
export const LOG_LEVEL = {
  DEBUG: 0,
  INFO: 1,
  WARN: 2,
  ERROR: 3,
} as const

// Feature flags
export const FEATURES = {
  ADVANCED_ROUTING: true,
  PARAMETRIC_CELLS: false,
  HIERARCHICAL_DESIGN: false,
  COLLABORATIVE_EDITING: false,
  CLOUD_SYNC: false,
  AI_SUGGESTIONS: false,
} as const
