/**
 * @fileoverview Persistence layer for design save/load
 */

import { DesignState } from '../types'
import { DEFAULT_DESIGN_METADATA } from '../config/constants'
import { logger, LOG_CATEGORIES } from '../utils/logger'

const STORAGE_KEY = 'rtl_design_autosave'
const DESIGNS_KEY = 'rtl_designs_list'

export class PersistenceManager {
  /**
   * Save design to localStorage
   */
  static saveToLocalStorage(state: DesignState): boolean {
    try {
      const data = JSON.stringify(state)
      localStorage.setItem(STORAGE_KEY, data)
      logger.info(LOG_CATEGORIES.PERSISTENCE, 'Design saved to localStorage', {
        size: data.length,
        name: state.metadata.name,
      })
      return true
    } catch (error) {
      logger.error(LOG_CATEGORIES.PERSISTENCE, 'Failed to save design', error)
      return false
    }
  }

  /**
   * Load design from localStorage
   */
  static loadFromLocalStorage(): DesignState | null {
    try {
      const data = localStorage.getItem(STORAGE_KEY)
      if (!data) {
        logger.debug(LOG_CATEGORIES.PERSISTENCE, 'No saved design in localStorage')
        return null
      }

      const state = JSON.parse(data) as DesignState
      logger.info(LOG_CATEGORIES.PERSISTENCE, 'Design loaded from localStorage', {
        name: state.metadata.name,
      })
      return state
    } catch (error) {
      logger.error(LOG_CATEGORIES.PERSISTENCE, 'Failed to load design', error)
      return null
    }
  }

  /**
   * Export design to JSON string
   */
  static exportToJSON(state: DesignState): string {
    return JSON.stringify(
      {
        version: '1.0.0',
        timestamp: new Date().toISOString(),
        ...state,
      },
      null,
      2
    )
  }

  /**
   * Import design from JSON string
   */
  static importFromJSON(jsonString: string): DesignState | null {
    try {
      const data = JSON.parse(jsonString)

      // Validate structure
      if (!data.nodes || !data.edges || !data.metadata) {
        throw new Error('Invalid design file: missing required fields')
      }

      const state: DesignState = {
        nodes: data.nodes,
        edges: data.edges,
        metadata: {
          ...DEFAULT_DESIGN_METADATA,
          ...data.metadata,
          updatedAt: Date.now(),
        },
        zoom: data.zoom || 1,
        pan: data.pan || { x: 0, y: 0 },
      }

      logger.info(LOG_CATEGORIES.PERSISTENCE, 'Design imported from JSON', {
        name: state.metadata.name,
        nodeCount: state.nodes.length,
        edgeCount: state.edges.length,
      })

      return state
    } catch (error) {
      logger.error(LOG_CATEGORIES.PERSISTENCE, 'Failed to import design', error)
      return null
    }
  }

  /**
   * Export design to XSLASH (simple human-readable schematic DSL)
   * - plain text, easy to read/edit
   * - stores metadata, nodes (id,label,x,y,selected,locked,zIndex,properties), edges, view (pan/zoom)
   */
  static exportToXSLASH(state: DesignState): string {
    const lines: string[] = []
    lines.push('#XSLASH v1')
    lines.push(`# exportedAt: ${new Date().toISOString()}`)

    // metadata
    lines.push('META:')
    Object.entries(state.metadata || {}).forEach(([k, v]) => {
      try {
        if (typeof v === 'object') {
          lines.push(`@${k} ${JSON.stringify(v)}`)
        } else {
          lines.push(`@${k} ${String(v)}`)
        }
      } catch (err) {
        lines.push(`@${k} ${String(v)}`)
      }
    })
    lines.push('')

    // nodes
    lines.push('NODES:')
    ;(state.nodes || []).forEach((n: any) => {
      const props = n.data?.properties ? JSON.stringify(n.data.properties) : '{}'
      const sel = n.selected ? '1' : '0'
      const locked = n.locked ? '1' : '0'
      const z = typeof n.zIndex !== 'undefined' ? String(n.zIndex) : '0'
      const x = typeof n.position?.x === 'number' ? n.position.x : 0
      const y = typeof n.position?.y === 'number' ? n.position.y : 0
      const label = n.data?.label || 'NODE'
      lines.push(`${n.id} ${label} ${x} ${y} ${sel} ${locked} ${z} ${props}`)
    })
    lines.push('')

    // edges
    lines.push('EDGES:')
    ;(state.edges || []).forEach((e: any) => {
      const lbl = e.label ? ` ${JSON.stringify(e.label)}` : ''
      lines.push(`${e.id} ${e.source} ${e.target}${lbl}`)
    })
    lines.push('')

    // view
    lines.push(`PAN ${state.pan?.x ?? 0} ${state.pan?.y ?? 0}`)
    lines.push(`ZOOM ${state.zoom ?? 1}`)

    return lines.join('\n')
  }

  /**
   * Import design from XSLASH text
   */
  static importFromXSLASH(text: string): DesignState | null {
    try {
      const lines = String(text).split(/\r?\n/).map(l => l.trim())
      if (!lines[0] || !lines[0].toUpperCase().startsWith('#XSLASH')) {
        throw new Error('Not a XSLASH file')
      }

      const metadata: any = {}
      const nodes: any[] = []
      const edges: any[] = []
      let zoom = 1
      let pan = { x: 0, y: 0 }
      let section: string | null = null

      for (let raw of lines.slice(1)) {
        const line = raw.trim()
        if (!line) continue
        if (line.startsWith('#') || line.startsWith(';') || line.startsWith('//')) continue

        if (/^META:/i.test(line)) { section = 'META'; continue }
        if (/^NODES:/i.test(line)) { section = 'NODES'; continue }
        if (/^EDGES:/i.test(line)) { section = 'EDGES'; continue }
        if (/^PAN\s+/i.test(line)) { const p = line.split(/\s+/); pan = { x: parseFloat(p[1]) || 0, y: parseFloat(p[2]) || 0 }; continue }
        if (/^ZOOM\s+/i.test(line)) { zoom = parseFloat(line.split(/\s+/)[1]) || 1; continue }

        if (line.startsWith('@')) {
          const idx = line.indexOf(' ')
          const key = line.substring(1, idx)
          const val = line.substring(idx + 1)
          try { metadata[key] = JSON.parse(val) } catch { metadata[key] = val }
          continue
        }

        if (section === 'NODES') {
          // id label x y selected locked zIndex props(json)
          const parts = line.split(/\s+/)
          if (parts.length < 7) continue
          const id = parts[0]
          const label = parts[1]
          const x = parseFloat(parts[2]) || 0
          const y = parseFloat(parts[3]) || 0
          const selected = parts[4] === '1' || parts[4] === 'true'
          const locked = parts[5] === '1' || parts[5] === 'true'
          const zIndex = parseInt(parts[6]) || 0
          const propsRaw = line.split(/\s+/).slice(7).join(' ') || '{}'
          let properties = {}
          try { properties = JSON.parse(propsRaw) } catch { properties = {} }
          nodes.push({ id, data: { label, properties }, position: { x, y }, selected, type: 'default', zIndex, locked })
          continue
        }

        if (section === 'EDGES') {
          const m = line.match(/^(\S+)\s+(\S+)\s+(\S+)(?:\s+(.*))?$/)
          if (!m) continue
          const [_all, id, source, target, lbl] = m
          edges.push({ id, source, target, animated: true, ...(lbl ? { label: lbl.replace(/^"|"$/g, '') } : {}) })
          continue
        }
      }

      const state: DesignState = {
        nodes,
        edges,
        metadata: { ...DEFAULT_DESIGN_METADATA, ...metadata, updatedAt: Date.now() },
        zoom,
        pan,
      }

      logger.info(LOG_CATEGORIES.PERSISTENCE, 'Design imported from XSLASH', { name: state.metadata.name, nodeCount: nodes.length, edgeCount: edges.length })
      return state
    } catch (error) {
      logger.error(LOG_CATEGORIES.PERSISTENCE, 'Failed to import XSLASH', error)
      return null
    }
  }

  /**
   * Download design as JSON file
   */
  static downloadAsJSON(state: DesignState) {
    // Behavior changed: default export now produces XSLASH text (saved as .xslash)
    const txt = this.exportToXSLASH(state)
    const blob = new Blob([txt], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${state.metadata.name}_${Date.now()}.xslash`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)

    logger.info(LOG_CATEGORIES.PERSISTENCE, 'Design downloaded as XSLASH', {
      name: state.metadata.name,
    })
  }

  /**
   * List all saved designs
   */
  static listSavedDesigns(): Array<{ name: string; timestamp: number; size: number }> {
    try {
      const listStr = localStorage.getItem(DESIGNS_KEY)
      if (!listStr) return []
      return JSON.parse(listStr)
    } catch (error) {
      logger.error(LOG_CATEGORIES.PERSISTENCE, 'Failed to list saved designs', error)
      return []
    }
  }

  /**
   * Save design with name
   */
  static saveDesignAs(state: DesignState, name: string): boolean {
    try {
      const key = `rtl_design_${name}_${Date.now()}`
      const data = JSON.stringify(state)

      localStorage.setItem(key, data)

      // Update designs list
      const list = this.listSavedDesigns()
      list.push({
        name,
        timestamp: Date.now(),
        size: data.length,
      })
      localStorage.setItem(DESIGNS_KEY, JSON.stringify(list))

      logger.info(LOG_CATEGORIES.PERSISTENCE, 'Design saved with name', {
        name,
        size: data.length,
      })

      return true
    } catch (error) {
      logger.error(LOG_CATEGORIES.PERSISTENCE, 'Failed to save design with name', error)
      return false
    }
  }

  /**
   * Clear autosave
   */
  static clearAutosave(): boolean {
    try {
      localStorage.removeItem(STORAGE_KEY)
      logger.debug(LOG_CATEGORIES.PERSISTENCE, 'Autosave cleared')
      return true
    } catch (error) {
      logger.error(LOG_CATEGORIES.PERSISTENCE, 'Failed to clear autosave', error)
      return false
    }
  }

  /**
   * Get localStorage usage
   */
  static getStorageUsage(): {
    used: number
    available: number
    percentage: number
  } {
    let used = 0
    for (let key in localStorage) {
      if (localStorage.hasOwnProperty(key)) {
        used += localStorage[key].length + key.length
      }
    }

    // Approximate available space (typical 5-10MB)
    const available = 5 * 1024 * 1024 // 5MB
    return {
      used,
      available,
      percentage: (used / available) * 100,
    }
  }
}
