/**
 * @fileoverview Design Validation and DRC (Design Rule Check) engine
 */

import { SchematicNode, SchematicEdge, DRCError } from '../types'
import { GATE_LIBRARY, DRC_RULES } from '../config/constants'
import { logger, LOG_CATEGORIES } from '../utils/logger'

export class DesignValidator {
  /**
   * Run complete design validation
   */
  static validateDesign(nodes: SchematicNode[], edges: SchematicEdge[]): DRCError[] {
    const errors: DRCError[] = []

    logger.debug(LOG_CATEGORIES.DRC, 'Starting design validation', { nodeCount: nodes.length, edgeCount: edges.length })

    // Check design size limits
    errors.push(...this.checkDesignSize(nodes, edges))

    // Check for disconnected nodes
    errors.push(...this.checkConnectivity(nodes, edges))

    // Check port compatibility
    errors.push(...this.checkPortCompatibility(nodes, edges))

    // Check for floating nets
    errors.push(...this.checkFloatingNets(nodes, edges))

    // Check fanout/fanin limits
    errors.push(...this.checkFanoutFanin(nodes, edges))

    logger.info(LOG_CATEGORIES.DRC, `Validation complete: ${errors.length} issues found`)
    return errors
  }

  /**
   * Check if design size is within limits
   */
  private static checkDesignSize(nodes: SchematicNode[], edges: SchematicEdge[]): DRCError[] {
    const errors: DRCError[] = []

    if (nodes.length > DRC_RULES.MAX_NODES) {
      errors.push({
        id: 'size_nodes',
        type: 'type_mismatch',
        severity: 'error',
        message: `Too many nodes (${nodes.length} > ${DRC_RULES.MAX_NODES})`,
        suggestion: 'Consider using hierarchical design or breaking into sub-modules',
      })
    }

    if (edges.length > DRC_RULES.MAX_NETS) {
      errors.push({
        id: 'size_nets',
        type: 'type_mismatch',
        severity: 'error',
        message: `Too many nets (${edges.length} > ${DRC_RULES.MAX_NETS})`,
        suggestion: 'Optimize routing or use hierarchical blocks',
      })
    }

    return errors
  }

  /**
   * Check for isolated/unconnected nodes
   */
  private static checkConnectivity(nodes: SchematicNode[], edges: SchematicEdge[]): DRCError[] {
    const errors: DRCError[] = []
    const nodeIds = new Set(nodes.map((n) => n.id))
    const connectedNodes = new Set<string>()

    edges.forEach((edge) => {
      connectedNodes.add(edge.source)
      connectedNodes.add(edge.target)
    })

    nodes.forEach((node) => {
      if (!connectedNodes.has(node.id)) {
        errors.push({
          id: `dangling_${node.id}`,
          type: 'dangling_node',
          severity: 'warning',
          message: `Unconnected component: ${node.data.label}`,
          nodeId: node.id,
          suggestion: 'Connect this component to the design or remove it',
        })
      }
    })

    return errors
  }

  /**
   * Check output port compatibility
   */
  private static checkPortCompatibility(nodes: SchematicNode[], edges: SchematicEdge[]): DRCError[] {
    const errors: DRCError[] = []
    const nodeOutputCount = new Map<string, number>()

    nodes.forEach((node) => {
      const gateDef = GATE_LIBRARY[node.data.label]
      nodeOutputCount.set(node.id, gateDef?.outputs || 0)
    })

    edges.forEach((edge) => {
      const sourceNode = nodes.find((n) => n.id === edge.source)
      const targetNode = nodes.find((n) => n.id === edge.target)

      if (!sourceNode || !targetNode) {
        errors.push({
          id: `invalid_connection_${edge.id}`,
          type: 'type_mismatch',
          severity: 'error',
          message: `Invalid connection: missing node`,
          edgeId: edge.id,
        })
        return
      }

      const sourceGate = GATE_LIBRARY[sourceNode.data.label]
      const targetGate = GATE_LIBRARY[targetNode.data.label]

      // Check if target can accept more inputs
      const targetInputCount = edges.filter((e) => e.target === targetNode.id).length
      if (targetInputCount > (targetGate?.inputs || 0)) {
        errors.push({
          id: `overfanin_${targetNode.id}`,
          type: 'type_mismatch',
          severity: 'warning',
          message: `Input overload: ${targetGate?.label} can only accept ${targetGate?.inputs} inputs`,
          nodeId: targetNode.id,
          suggestion: `Add buffer or cascade logic`,
        })
      }
    })

    return errors
  }

  /**
   * Check for floating nets (nets not connected on both sides)
   */
  private static checkFloatingNets(nodes: SchematicNode[], edges: SchematicEdge[]): DRCError[] {
    const errors: DRCError[] = []
    const nodeIds = new Set(nodes.map((n) => n.id))

    edges.forEach((edge) => {
      if (!nodeIds.has(edge.source)) {
        errors.push({
          id: `floating_src_${edge.id}`,
          type: 'floating_net',
          severity: 'error',
          message: `Floating net: no source node`,
          edgeId: edge.id,
        })
      }

      if (!nodeIds.has(edge.target)) {
        errors.push({
          id: `floating_tgt_${edge.id}`,
          type: 'floating_net',
          severity: 'error',
          message: `Floating net: no target node`,
          edgeId: edge.id,
        })
      }
    })

    return errors
  }

  /**
   * Check fanout and fanin constraints
   */
  private static checkFanoutFanin(nodes: SchematicNode[], edges: SchematicEdge[]): DRCError[] {
    const errors: DRCError[] = []
    const fanout = new Map<string, number>()
    const fanin = new Map<string, number>()

    // Initialize counters
    nodes.forEach((node) => {
      fanout.set(node.id, 0)
      fanin.set(node.id, 0)
    })

    // Count connections
    edges.forEach((edge) => {
      fanout.set(edge.source, (fanout.get(edge.source) || 0) + 1)
      fanin.set(edge.target, (fanin.get(edge.target) || 0) + 1)
    })

    // Check limits
    fanout.forEach((count, nodeId) => {
      if (count > DRC_RULES.MAX_FANOUT) {
        const node = nodes.find((n) => n.id === nodeId)
        errors.push({
          id: `high_fanout_${nodeId}`,
          type: 'type_mismatch',
          severity: 'warning',
          message: `High fanout (${count}): may impact timing`,
          nodeId,
          suggestion: 'Consider adding buffer stages for better timing',
        })
      }
    })

    fanin.forEach((count, nodeId) => {
      if (count > DRC_RULES.MAX_FANIN) {
        const node = nodes.find((n) => n.id === nodeId)
        errors.push({
          id: `high_fanin_${nodeId}`,
          type: 'type_mismatch',
          severity: 'warning',
          message: `High fanin (${count}): may require buffering`,
          nodeId,
          suggestion: 'Consider adding buffer stages',
        })
      }
    })

    return errors
  }

  /**
   * Get suggested fixes for an error
   */
  static getSuggestion(error: DRCError): string {
    return error.suggestion || 'Please review design constraints'
  }

  /**
   * Format error for user display
   */
  static formatError(error: DRCError): string {
    const icon = error.severity === 'error' ? '🔴' : error.severity === 'warning' ? '🟡' : '🔵'
    return `${icon} ${error.message}`
  }
}
