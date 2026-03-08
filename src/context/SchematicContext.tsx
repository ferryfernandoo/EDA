/**
 * @fileoverview Centralized state management for schematic editor
 * Provides context-based state, history, and design operations
 */

import React, { createContext, useContext, useCallback, useState, useRef, useEffect } from 'react'
import {
  DesignState,
  SchematicNode,
  SchematicEdge,
  GateType,
  Position,
  DRCError,
  DesignMetadata,
  AppContextType,
} from '../types'
import { DEFAULT_DESIGN_METADATA, HISTORY_CONFIG } from '../config/constants'
import { HistoryManager } from '../utils/historyManager'
import { DesignValidator } from '../utils/designValidator'
import { PersistenceManager } from '../utils/persistenceManager'
import { logger, LOG_CATEGORIES } from '../utils/logger'
import { GATE_LIBRARY } from '../config/constants'

const SchematicContext = createContext<AppContextType | undefined>(undefined)

// Initial design state
const createInitialState = (): DesignState => ({
  nodes: [],
  edges: [],
  metadata: { ...DEFAULT_DESIGN_METADATA },
  zoom: 1,
  pan: { x: 0, y: 0 },
})

export function SchematicProvider({ children }: { children: React.ReactNode }) {
  const [designState, setDesignState] = useState<DesignState>(createInitialState)
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null)
  const [drcErrors, setDrcErrors] = useState<DRCError[]>([])
  const historyManagerRef = useRef(new HistoryManager())
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // Initialize: load from localStorage if available
  useEffect(() => {
    const saved = PersistenceManager.loadFromLocalStorage()
    if (saved) {
      setDesignState(saved)
      historyManagerRef.current.push(saved, 'Load from localStorage')
      logger.info(LOG_CATEGORIES.STATE, 'Loaded design from localStorage', {
        name: saved.metadata.name,
      })
    }
  }, [])

  // Auto-save on state change
  useEffect(() => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current)
    }

    saveTimeoutRef.current = setTimeout(() => {
      PersistenceManager.saveToLocalStorage(designState)
    }, HISTORY_CONFIG.DEBOUNCE_MS)

    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current)
      }
    }
  }, [designState])

  // Validate design on state change
  useEffect(() => {
    const errors = DesignValidator.validateDesign(designState.nodes, designState.edges)
    setDrcErrors(errors)

    if (errors.length > 0) {
      logger.warn(LOG_CATEGORIES.DRC, `Design validation found ${errors.length} issues`)
    }
  }, [designState.nodes, designState.edges])

  // Add node to design
  const addNode = useCallback(
    (gate: GateType, position: Position) => {
      const newNode: SchematicNode = {
        id: `${gate}-${Date.now()}`,
        data: { label: gate },
        position,
        selected: false,
        type: 'default',
        zIndex: designState.nodes.length,
      }

      const newState: DesignState = {
        ...designState,
        nodes: [...designState.nodes, newNode],
        metadata: { ...designState.metadata, updatedAt: Date.now() },
      }

      setDesignState(newState)
      historyManagerRef.current.push(newState, `Add ${gate}`)
      logger.debug(LOG_CATEGORIES.STATE, `Added node: ${gate}`, { id: newNode.id })
    },
    [designState]
  )

  // Update node
  const updateNode = useCallback(
    (id: string, data: Partial<SchematicNode>) => {
      const newNodes = designState.nodes.map((n) => (n.id === id ? { ...n, ...data } : n))
      const newState: DesignState = {
        ...designState,
        nodes: newNodes,
        metadata: { ...designState.metadata, updatedAt: Date.now() },
      }

      setDesignState(newState)
      historyManagerRef.current.push(newState, `Update node: ${id}`)
      logger.debug(LOG_CATEGORIES.STATE, `Updated node: ${id}`)
    },
    [designState]
  )

  // Delete node and its edges
  const deleteNode = useCallback(
    (id: string) => {
      const newNodes = designState.nodes.filter((n) => n.id !== id)
      const newEdges = designState.edges.filter((e) => e.source !== id && e.target !== id)

      const newState: DesignState = {
        ...designState,
        nodes: newNodes,
        edges: newEdges,
        metadata: { ...designState.metadata, updatedAt: Date.now() },
      }

      setDesignState(newState)
      if (selectedNodeId === id) {
        setSelectedNodeId(null)
      }
      historyManagerRef.current.push(newState, `Delete node: ${id}`)
      logger.debug(LOG_CATEGORIES.STATE, `Deleted node: ${id}`)
    },
    [designState, selectedNodeId]
  )

  // Add edge (connection)
  const addEdge = useCallback(
    (source: string, target: string, sourceHandle?: string, targetHandle?: string) => {
      // Prevent self-connections
      if (source === target) {
        logger.warn(LOG_CATEGORIES.STATE, 'Cannot connect node to itself')
        return
      }

      // Check if connection already exists
      if (designState.edges.some((e) => e.source === source && e.target === target)) {
        logger.warn(LOG_CATEGORIES.STATE, 'Connection already exists')
        return
      }

      const newEdge: SchematicEdge = {
        id: `${source}-${target}`,
        source,
        target,
        sourceHandle,
        targetHandle,
        animated: true,
      }

      const newState: DesignState = {
        ...designState,
        edges: [...designState.edges, newEdge],
        metadata: { ...designState.metadata, updatedAt: Date.now() },
      }

      setDesignState(newState)
      historyManagerRef.current.push(newState, `Connect ${source} to ${target}`)
      logger.debug(LOG_CATEGORIES.STATE, `Added edge: ${newEdge.id}`)
    },
    [designState]
  )

  // Delete edge
  const deleteEdge = useCallback(
    (id: string) => {
      const newEdges = designState.edges.filter((e) => e.id !== id)
      const newState: DesignState = {
        ...designState,
        edges: newEdges,
        metadata: { ...designState.metadata, updatedAt: Date.now() },
      }

      setDesignState(newState)
      if (selectedEdgeId === id) {
        setSelectedEdgeId(null)
      }
      historyManagerRef.current.push(newState, `Delete edge: ${id}`)
      logger.debug(LOG_CATEGORIES.STATE, `Deleted edge: ${id}`)
    },
    [designState, selectedEdgeId]
  )

  // Clear design
  const clearDesign = useCallback(() => {
    const newState = createInitialState()
    setDesignState(newState)
    setSelectedNodeId(null)
    setSelectedEdgeId(null)
    historyManagerRef.current.clear()
    historyManagerRef.current.push(newState, 'Clear design')
    logger.info(LOG_CATEGORIES.STATE, 'Design cleared')
  }, [])

  // Update metadata
  const setMetadata = useCallback(
    (metadata: Partial<DesignMetadata>) => {
      const newState: DesignState = {
        ...designState,
        metadata: {
          ...designState.metadata,
          ...metadata,
          updatedAt: Date.now(),
        },
      }

      setDesignState(newState)
      logger.debug(LOG_CATEGORIES.STATE, 'Metadata updated')
    },
    [designState]
  )

  // Undo
  const undo = useCallback(() => {
    const previousState = historyManagerRef.current.undo()
    if (previousState) {
      setDesignState(previousState)
      setSelectedNodeId(null)
      setSelectedEdgeId(null)
      logger.info(LOG_CATEGORIES.STATE, 'Undo executed')
    }
  }, [])

  // Redo
  const redo = useCallback(() => {
    const nextState = historyManagerRef.current.redo()
    if (nextState) {
      setDesignState(nextState)
      setSelectedNodeId(null)
      setSelectedEdgeId(null)
      logger.info(LOG_CATEGORIES.STATE, 'Redo executed')
    }
  }, [])

  // Validate design
  const validateDesign = useCallback(() => {
    return DesignValidator.validateDesign(designState.nodes, designState.edges)
  }, [designState.nodes, designState.edges])

  // Export to JSON (DEPRECATED) — now returns XSLASH content by default
  const exportJSON = useCallback(() => {
    // return XSLASH text so 'Export' produces .xslash files per user preference
    return PersistenceManager.exportToXSLASH({ nodes: designState.nodes, edges: designState.edges, metadata: designState.metadata, zoom: designState.zoom, pan: designState.pan } as any)
  }, [designState])

  // Import from JSON
  const importJSON = useCallback((json: string) => {
    const loaded = PersistenceManager.importFromJSON(json)
    if (loaded) {
      setDesignState(loaded)
      historyManagerRef.current.clear()
      historyManagerRef.current.push(loaded, 'Import from JSON')
      return true
    }
    return false
  }, [])

  // Export to XSLASH (custom simple text DSL)
  const exportXSLASH = useCallback(() => {
    return PersistenceManager.exportToXSLASH(designState)
  }, [designState])

  // Import from XSLASH
  const importXSLASH = useCallback((text: string) => {
    const loaded = PersistenceManager.importFromXSLASH(text)
    if (loaded) {
      setDesignState(loaded)
      historyManagerRef.current.clear()
      historyManagerRef.current.push(loaded, 'Import from XSLASH')
      return true
    }
    return false
  }, [])

  const value: AppContextType = {
    designState,
    selectedNodeId,
    selectedEdgeId,
    zoom: designState.zoom,
    routingType: 'curved',
    isDirty: true,
    drcErrors,
    addNode,
    updateNode,
    deleteNode,
    selectNode: setSelectedNodeId,
    addEdge,
    deleteEdge,
    clearDesign,
    setMetadata,
    undo,
    redo,
    canUndo: historyManagerRef.current.canUndo(),
    canRedo: historyManagerRef.current.canRedo(),
    validateDesign,
    saveToLocalStorage: () => PersistenceManager.saveToLocalStorage(designState),
    loadFromLocalStorage: () => {
      const loaded = PersistenceManager.loadFromLocalStorage()
      if (loaded) {
        setDesignState(loaded)
        return true
      }
      return false
    },
    exportJSON,
    importJSON,
    exportXSLASH,
    importXSLASH,
  }

  return <SchematicContext.Provider value={value}>{children}</SchematicContext.Provider>
}

/**
 * Hook to use schematic context
 */
export function useSchematicContext(): AppContextType {
  const context = useContext(SchematicContext)
  if (!context) {
    throw new Error('useSchematicContext must be used within SchematicProvider')
  }
  return context
}
