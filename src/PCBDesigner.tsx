import React, { useEffect, useRef, useState } from 'react'
import { PersistenceManager } from './utils/persistenceManager'
import { DEFAULT_DESIGN_METADATA } from './config/constants'
import MaterialLibrary from './components/MaterialLibrary'
import { useMaterials } from './context/MaterialsContext'

// pcb design rule engine
import { defaultRules, checkShapes, Violation } from './utils/designRules'


type Vec2 = { x: number; y: number }

// common properties shared by most shapes; wire inherits these but mostly leaves
// them undefined. making them optional on the base type saves us from having to
// constantly narrow the union when reading coordinates, group ids, fills, etc.
//
// note: we keep `type` as a discriminant so the individual variants can still
// be distinguished.

interface BaseShape {
  id: string
  type: string
  layer: string
  // optional for wire (and others when not relevant)
  x?: number
  y?: number
  w?: number
  h?: number
  stateId?: string
  fill?: string
  opacity?: number  // 0..1, new per-request property
  groupId?: string
  blockName?: string
  // generic human-readable tag available on all shapes
  label?: string
}

type RectShape = BaseShape & {
  type: 'rect'
  x: number
  y: number
  w: number
  h: number
  // thickness in meters (optional) � used by side-view for realistic stackup height
  thicknessMeters?: number
}

// wires are just a list of points on a layer; they inherit the base props so that
// loops over Shape can safely access optional fields without TS errors.

type WireShape = BaseShape & {
  type: 'wire'
  points: Vec2[]
  width?: number // nominal wire stroke width in grid units
}

type ViaShape = BaseShape & {
  type: 'via'
  x: number
  y: number
  // use w/h as diameter so bounding-box math still works
  w: number
  h: number
  topLayer: string
  bottomLayer: string
  count?: number
  pitch?: number
}

// text shape placed on canvas
interface TextShape extends BaseShape {
  type: 'text'
  x: number
  y: number
  text: string
  fontSize: number
  fontFamily: string
  w: number // approximate bounding box used for export/selection
  h: number
}

// image shape referencing data URL or external src
interface ImageShape extends BaseShape {
  type: 'image'
  x: number
  y: number
  w: number
  h: number
  src: string // data URL or path
}

// simple helper types used throughout the file

type Rect = { x: number; y: number; w: number; h: number }

type Group = { id: string; memberIds: string[]; locked: boolean }

type LayerMeta = { id: string; name: string; visible: boolean; states: Array<{ id: string; name: string; color: string; materialId?: string }>; activeStateId?: string }

// shapes union already defined earlier

type Shape = RectShape | ViaShape | WireShape | TextShape | ImageShape

// A panel represents a separate canvas/document with its own content and view
interface PanelState {
  shapes: Shape[]
  groups: Group[]
  layersMeta: LayerMeta[]
  selectedIds: string[]
  printArea: Rect | null
  layer: string
  activeLayers: string[]
  // we capture history and view so that switching panels preserves undo stack and zoom/offset
  history: { past: any[]; future: any[] }
  view: { x: number; y: number; k: number }
}

// Color palette for states - distinct colors cycling through
const STATE_COLOR_PALETTE = [
  '#9ca3ff',  // light blue (default)
  '#f97316',  // orange
  '#10b981',  // green
  '#ec4899',  // pink
  '#8b5cf6',  // purple
  '#f59e0b',  // amber
  '#06b6d4',  // cyan
  '#ef4444',  // red
  '#6366f1',  // indigo
  '#14b8a6',  // teal
]

// Helper: get next color from palette that isn't already used in this layer
const getNextStateColor = (existingColors: string[], colorIndex?: number): string => {
  if (colorIndex !== undefined && colorIndex < STATE_COLOR_PALETTE.length) {
    return STATE_COLOR_PALETTE[colorIndex % STATE_COLOR_PALETTE.length]
  }
  // Find first unused color in palette
  for (const color of STATE_COLOR_PALETTE) {
    if (!existingColors.includes(color)) return color
  }
  // If all palette colors used, cycle based on count
  return STATE_COLOR_PALETTE[existingColors.length % STATE_COLOR_PALETTE.length]
}


export default function PCBDesigner() {
  const [shapes, setShapes] = useState<Shape[]>([])
  const [violations, setViolations] = useState<Violation[]>([])
  const [tool, setTool] = useState<'select' | 'rect' | 'print' | 'pan' | 'via' | 'wire' | 'text' | 'image' | 'macro'>('rect')

  // refs for image import
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  const pendingImagePos = useRef<{ x: number; y: number } | null>(null)

  // ---- svg export states ----
  const [showSvgExport, setShowSvgExport] = useState(false)
  const [svgExportUnit, setSvgExportUnit] = useState<'m'|'mm'|'�m'|'nm'>('nm')
  const [svgExportScale, setSvgExportScale] = useState<number>(1)
  const [svgExportPerLayer, setSvgExportPerLayer] = useState(true)
  const [svgExportShowBorder, setSvgExportShowBorder] = useState(false)

  // layers to include in export/print (empty => all)
  const [exportLayerFilter, setExportLayerFilter] = useState<string[]>([])


  // ---- print area support ----
  // user draws a dedicated rectangle that defines the export footprint
  const [currentPrintRect, setCurrentPrintRect] = useState<{x:number,y:number,w:number,h:number} | null>(null)
  const [printArea, setPrintArea] = useState<Rect | null>(null)


  // computed connectors and block fill mapping
  const blockFill = React.useMemo(() => {
    const map = new Map<string,string>()
    shapes.forEach(s => {
      // only rects and vias participate in block fills; wires don't have these
      if ((s.type === 'rect' || s.type === 'via') && s.blockName && s.fill) {
        map.set(s.blockName, s.fill)
      }
    })
    return map
  }, [shapes])

  const connectors = React.useMemo(() => {
    const byName = new Map<string, Array<{cx:number,cy:number}>>()
    shapes.forEach(s => {
      if ((s.type === 'rect' || s.type === 'via') && s.blockName) {
        const cx = (s.x || 0) + (s.w || 0) / 2
        const cy = (s.y || 0) + (s.h || 0) / 2
        if (!byName.has(s.blockName)) byName.set(s.blockName, [])
        byName.get(s.blockName)!.push({cx, cy})
      }
    })
    const lines: Array<{name:string;x1:number;y1:number;x2:number;y2:number}> = []
    byName.forEach((pts, name) => {
      if (pts.length < 2) return
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i]
        const b = pts[i+1]
        lines.push({ name, x1: a.cx, y1: a.cy, x2: b.cx, y2: b.cy })
      }
    })
    return lines
  }, [shapes])

  // enforce uniform fill/ material for shapes sharing a blockName
  useEffect(() => {
    let changed = false
    const fillByName = new Map<string,string>()
    const newShapes = shapes.map(s => {
      if ((s.type === 'rect' || s.type === 'via') && s.blockName) {
        const existing = fillByName.get(s.blockName)
        if (!existing && s.fill) {
          fillByName.set(s.blockName, s.fill)
        } else if (existing && s.fill && s.fill !== existing) {
          changed = true
          return { ...s, fill: existing }
        }
      }
      return s
    })
    if (changed) {
      setShapes(newShapes)
    }
  }, [shapes])

  // run lightweight design-rule checks whenever shapes change
  useEffect(() => {
    const v = checkShapes(shapes, defaultRules)
    setViolations(v)
    if (v.length) {
      console.warn('?? Design rule violations detected', v)
    }
  }, [shapes])

  const [currentRect, setCurrentRect] = useState<RectShape | null>(null)
  const [currentWire, setCurrentWire] = useState<WireShape | null>(null)
  const wireDragRef = useRef<{lastX:number,lastY:number; horiz?:boolean} | null>(null) // dragging state + locked orientation
  const [wireWidth, setWireWidth] = useState<number>(1) // grid units

  // macro editor state ----------------------------------------------------
  const [macroText, setMacroText] = useState<string>('')
  const [macroError, setMacroError] = useState<string | null>(null)
  const macroTextareaRef = useRef<HTMLTextAreaElement | null>(null)

  // panel dragging state (for macro, saved/chip panel and side-view)
  const [macroPanelPos, setMacroPanelPos] = useState<{x:number,y:number}>({x:20,y:20})
  const [savedPanelPos, setSavedPanelPos] = useState<{x:number,y:number}>({x:20,y:200})
  const [sidePanelPos, setSidePanelPos] = useState<{x:number,y:number}>({x:window.innerWidth-460,y:24})
  const panelDragRef = useRef<{type:'macro'|'saved'|'side'; startX:number; startY:number; origX:number; origY:number} | null>(null)

  React.useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!panelDragRef.current) return
      const dx = e.clientX - panelDragRef.current.startX
      const dy = e.clientY - panelDragRef.current.startY
      switch(panelDragRef.current.type) {
        case 'macro':
          setMacroPanelPos({ x: panelDragRef.current.origX + dx, y: panelDragRef.current.origY + dy })
          break
        case 'saved':
          setSavedPanelPos({ x: panelDragRef.current.origX + dx, y: panelDragRef.current.origY + dy })
          break
        case 'side':
          setSidePanelPos({ x: panelDragRef.current.origX + dx, y: panelDragRef.current.origY + dy })
          break
      }
    }
    const onMouseUp = () => { panelDragRef.current = null }
    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('mouseup', onMouseUp)
    return () => {
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseup', onMouseUp)
    }
  }, [])

  React.useEffect(() => {
    if (tool === 'macro') {
      // give user immediate focus when switching modes
      setTimeout(() => macroTextareaRef.current?.focus(), 0)
    }
  }, [tool])

  // make sure floating side panel stays within viewport when window resizes
  React.useEffect(() => {
    const onResize = () => {
      setSidePanelPos(pos => {
        const maxX = window.innerWidth - 440 // width + small margin
        const maxY = window.innerHeight - 60
        return {
          x: Math.min(Math.max(pos.x, 0), maxX),
          y: Math.min(Math.max(pos.y, 0), maxY)
        }
      })
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // helper: convert a length string (e.g. "200nm" or "5") into grid units
  const parseLengthToGrid = (str: string): number => {
    str = str.trim()
    const m = str.match(/^([\d\.]+)\s*(m|mm|�m|nm)?$/)
    if (!m) return 1
    const val = parseFloat(m[1])
    const unit = (m[2] as keyof typeof unitToMeters) || gridSizeUnit
    const meters = val * (unitToMeters[unit] || 1)
    const gridMeters = gridSizeValue * (unitToMeters[gridSizeUnit] || 1)
    const gu = meters / gridMeters
    // allow zero coordinate; caller can enforce minimum for widths
    return gu
  }

  const runMacro = () => {
    setMacroError(null)
    try {
      pushHistory()
      let tempShapes = [...shapes]
      const lines = macroText.split('\n')
      for (let raw of lines) {
        const line = raw.trim()
        if (!line || line.startsWith('//') || line.startsWith('#')) continue
        if (/^tag_conn(?:ect|tect):/.test(line)) {
          // support both correct spelling and common typo
          const body = line.replace(/^tag_conn(?:ect|tect):/, '')
          const m = body.match(/([^\/]+)\/([^\{\(]+)\{to\}([^\/]+)\/([^\(]+)(?:\(([^)]+)\))?/) as RegExpMatchArray | null
          if (!m) throw new Error('invalid tag_connect syntax: ' + line)
          const tagA = m[1].trim(), layerA = m[2].trim()
          const tagB = m[3].trim(), layerB = m[4].trim()
          const widthText = m[5] ? m[5].trim() : ''
          const widthGrid = widthText ? parseLengthToGrid(widthText) : 1
          const shapeA = tempShapes.find(s => ('label' in s) && s.label === tagA && s.layer === layerA)
          const shapeB = tempShapes.find(s => ('label' in s) && s.label === tagB && s.layer === layerB)
          if (!shapeA || !shapeB) {
            console.warn('macro line skipped, shapes not found', tagA,layerA, tagB,layerB)
            continue
          }
          const center = (s: Shape) => {
            if ('w' in s && 'h' in s && typeof s.x === 'number' && typeof s.y === 'number') {
              return { x: s.x + (s.w || 0) / 2, y: s.y + (s.h || 0) / 2 }
            }
            return { x: s.x || 0, y: s.y || 0 }
          }
          const ptA = center(shapeA)
          const ptB = center(shapeB)
          const id = `wire-${Date.now()}-${Math.random()}`
          const wire: WireShape = { id, type: 'wire', layer: layerA, points: [ptA, ptB], width: Math.max(1, Math.round(widthGrid)), stateId: getLayerActiveState(layerA)?.id }
          tempShapes.push(wire)
        } else if (line.startsWith('rect ')) {
          const parts = line.slice(5).split(/\s+/)
          if (parts.length < 5) throw new Error('rect requires at least 5 args')
          const layer = parts[0]
          const x = parseLengthToGrid(parts[1])
          const y = parseLengthToGrid(parts[2])
          const w = parseLengthToGrid(parts[3])
          const h = parseLengthToGrid(parts[4])
          let label: string | undefined
          for (let p of parts.slice(5)) {
            if (p.startsWith('label=')) label = p.slice(6)
          }
          const id = `r-${Date.now()}-${Math.random()}`
          const rect: RectShape = { id, type: 'rect', layer, x, y, w, h, fill: '#ccc', opacity: 1, stateId: undefined }
          if (label) rect.label = label
          tempShapes.push(rect)
        } else if (line.startsWith('via ')) {
          const parts = line.slice(4).split(/\s+/)
          if (parts.length < 3) throw new Error('via requires layer x y')
          const layer = parts[0]
          const x = parseLengthToGrid(parts[1])
          const y = parseLengthToGrid(parts[2])
          let dia = gridSizeValue // default one grid
          let label: string | undefined
          for (let p of parts.slice(3)) {
            if (p.startsWith('dia=')) dia = parseLengthToGrid(p.slice(4))
            if (p.startsWith('label=')) label = p.slice(6)
          }
          const id = `v-${Date.now()}-${Math.random()}`
          const via: ViaShape = { id, type: 'via', layer, x, y, w: dia, h: dia, topLayer: layer, bottomLayer: layer, stateId: undefined, fill: '#111' }
          if (label) via.label = label
          tempShapes.push(via)
        } else if (line.startsWith('wire ')) {
          const parts = line.slice(5).split(/\s+/)
          if (parts.length < 5) throw new Error('wire requires layer and at least two points')
          const layer = parts[0]
          let pts: Vec2[] = []
          let width = 1
          for (let i = 1; i < parts.length; i++) {
            const p = parts[i]
            if (p.startsWith('width=')) {
              width = Math.max(1, Math.round(parseLengthToGrid(p.slice(6))))
            } else {
              const xy = p.split(',')
              if (xy.length === 2) {
                pts.push({ x: parseLengthToGrid(xy[0]), y: parseLengthToGrid(xy[1]) })
              }
            }
          }
          if (pts.length < 2) throw new Error('wire needs at least two coordinate pairs')
          const id = `wire-${Date.now()}-${Math.random()}`
          const wire: WireShape = { id, type: 'wire', layer, points: pts, width, stateId: getLayerActiveState(layer)?.id }
          tempShapes.push(wire)
        } else if (line.startsWith('text ')) {
          // text <layer> <x> <y> "hello world" [fontSize=<n>] [label=<name>]
          const m = line.match(/^text\s+(\S+)\s+(\S+)\s+(\S+)\s+"([^"]+)"(.*)$/)
          if (!m) throw new Error('text syntax error')
          const layer = m[1]
          const x = parseLengthToGrid(m[2])
          const y = parseLengthToGrid(m[3])
          const content = m[4]
          let fontSize = 12
          let label: string | undefined
          const rest = m[5].trim().split(/\s+/)
          for (let p of rest) {
            if (p.startsWith('fontSize=')) fontSize = Number(p.slice(9)) || fontSize
            if (p.startsWith('label=')) label = p.slice(6)
          }
          // approximate bounding box
          const w = content.length * fontSize * 0.6
          const h = fontSize * 1.2
          const id = `t-${Date.now()}-${Math.random()}`
          const txt: TextShape = { id, type: 'text', layer, x, y, text: content, fontSize, fontFamily: 'Arial', w, h, fill: '#000', opacity: 1 }
          if (label) txt.label = label
          tempShapes.push(txt)
        } else if (line.startsWith('image ')) {
          // image <layer> <x> <y> <src> [w=<n>] [h=<n>]
          const parts = line.slice(6).split(/\s+/)
          if (parts.length < 4) throw new Error('image syntax error')
          const layer = parts[0]
          const x = parseLengthToGrid(parts[1])
          const y = parseLengthToGrid(parts[2])
          const src = parts[3]
          let w = 100, h = 100
          for (let p of parts.slice(4)) {
            if (p.startsWith('w=')) w = parseLengthToGrid(p.slice(2))
            if (p.startsWith('h=')) h = parseLengthToGrid(p.slice(2))
          }
          const id = `img-${Date.now()}-${Math.random()}`
          const img: ImageShape = { id, type: 'image', layer, x, y, w, h, src }
          tempShapes.push(img)
        } else if (line.startsWith('label ')) {
          // label <shapeId> <name>
          const parts = line.split(/\s+/)
          if (parts.length >= 3) {
            const sid = parts[1]
            const name = parts.slice(2).join(' ')
            tempShapes = tempShapes.map(s => s.id === sid ? { ...s, label: name } : s)
          }
        } else {
          console.warn('unknown macro command:', line)
        }
      }
      setShapes(tempShapes)
    } catch (err: any) {
      setMacroError(String(err))
    }
  }

  const finishWire = () => {
    if (currentWire) {
      if (currentWire.points.length > 1) {
        setShapes(prev => [...prev, currentWire])
        pushHistory()
      }
      setCurrentWire(null)
    }
    wireDragRef.current = null
  }
  // multi-select state + groups + context menu
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [groups, setGroups] = useState<Group[]>([])

  // saved components/groups for reuse
  type SavedGroup = { id: string; name: string; shapes: Shape[] }
  const [savedGroups, setSavedGroups] = useState<SavedGroup[]>([])
  const dragFromSavedRef = useRef<boolean>(false)

  // load/save persistence
  const savedGroupsKey = 'pcbDesigner.savedGroups'
  React.useEffect(() => {
    const stored = localStorage.getItem(savedGroupsKey)
    if (stored) {
      try { setSavedGroups(JSON.parse(stored)) } catch {}
    }
  }, [])
  React.useEffect(() => {
    localStorage.setItem(savedGroupsKey, JSON.stringify(savedGroups))
  }, [savedGroups])
  const [contextMenu, setContextMenu] = useState<{ visible: boolean; x: number; y: number; targetId?: string }>({ visible: false, x: 0, y: 0 })
  // Dialog for configuring via layer connections
  const [viaLayerConfigDialog, setViaLayerConfigDialog] = useState<{ viaId: string; selectedLayers: string[] } | null>(null)
  // in-memory clipboard for copy/paste (stores shapes + optional whole-group metadata)
  const [clipboard, setClipboard] = useState<null | { shapes: Shape[]; group?: { memberIds: string[]; locked: boolean } }>(null)

  const copySelected = () => {
    if (selectedIds.length === 0) return alert('Tidak ada objek yang dipilih untuk disalin')
    const selShapes = shapes.filter(s => selectedIds.includes(s.id)).map(s => JSON.parse(JSON.stringify(s))) as Shape[]
    // if selection exactly matches a group, capture the group's meta so paste can recreate the group
    const possibleGroupId = Array.from(new Set(selShapes.map(s => (s as any).groupId).filter(Boolean as any)))[0]
    let groupCopy: { memberIds: string[]; locked: boolean } | undefined
    if (possibleGroupId) {
      const g = groups.find(x => x.id === possibleGroupId)
      if (g && g.memberIds.length === selectedIds.length && g.memberIds.every(id => selectedIds.includes(id))) {
        groupCopy = { memberIds: [...g.memberIds], locked: g.locked }
      }
    }
    setClipboard({ shapes: selShapes, group: groupCopy })
    // small UX feedback
    // keep selection as-is
  }

  // optionally paste at a specific canvas coordinate; by default shift by offsetPx
  const pasteClipboard = (offsetPx = 12, at?: { x: number; y: number }) => {
    if (!clipboard) return alert('Clipboard kosong')
    pushHistory()
    const now = Date.now()
    const idMap: Record<string, string> = {}
    // determine base offset
    let baseX = offsetPx
    let baseY = offsetPx
    if (at) {
      let minx = Infinity, miny = Infinity
      clipboard.shapes.forEach(s => {
        if (s.x !== undefined) minx = Math.min(minx, s.x)
        if (s.y !== undefined) miny = Math.min(miny, s.y)
      })
      if (isFinite(minx) && isFinite(miny)) {
        baseX = at.x - minx
        baseY = at.y - miny
      }
    }
    const newShapes: Shape[] = clipboard.shapes.map((s, i) => {
      const nid = `${s.type === 'rect' ? 'r' : 'v'}-${now}-${i}`
      idMap[(s as any).id] = nid
      const clone = JSON.parse(JSON.stringify(s)) as any
      clone.id = nid
      clone.x = (clone.x || 0) + baseX
      clone.y = (clone.y || 0) + baseY
      // clear old group reference � will reattach if groupCopy exists
      clone.groupId = undefined
      return clone as Shape
    })

    const newGroups = [] as Array<{ id: string; memberIds: string[]; locked: boolean }>
    if (clipboard.group) {
      const newGid = `g-${now}`
      const memberIds = clipboard.shapes.map((s) => idMap[(s as any).id])
      newGroups.push({ id: newGid, memberIds, locked: !!clipboard.group.locked })
      // attach groupId to newly created shapes
      newShapes.forEach(ns => { (ns as any).groupId = newGid })
    }

    setShapes(prev => [...prev, ...newShapes])
    if (newGroups.length) setGroups(prev => [...prev, ...newGroups])
    // select pasted items
    setSelectedIds(newShapes.map(s => s.id))
  }

  const deleteSelected = () => {
    if (selectedIds.length === 0) return
    // prevent deleting locked groups
    const affectedGroupIds = Array.from(new Set(selectedIds.map(id => shapes.find(s => s.id === id)?.groupId).filter(Boolean as any))) as string[]
    const locked = affectedGroupIds.map(gid => groups.find(g => g.id === gid)).find(g => g?.locked)
    if (locked) return alert('Group terkunci � buka kunci terlebih dahulu')
    pushHistory()
    setShapes(prev => prev.filter(s => !selectedIds.includes(s.id)))
    // remove deleted members from groups; drop empty groups
    setGroups(prev => prev.map(g => ({ ...g, memberIds: g.memberIds.filter(id => !selectedIds.includes(id)) })).filter(g => g.memberIds.length > 0))
    setSelectedIds([])
  }

  // keyboard shortcuts for copy/paste/delete/escape
  React.useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const isMod = e.ctrlKey || (e as any).metaKey
      if (isMod && e.key.toLowerCase() === 'c') {
        e.preventDefault(); copySelected()
      } else if (isMod && e.key.toLowerCase() === 'v') {
        e.preventDefault(); pasteClipboard()
      } else if (e.key === 'Delete') {
        e.preventDefault(); deleteSelected()
      } else if (e.key === 'Escape') {
        closeContextMenu()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [selectedIds, clipboard, shapes, groups])

  // show background grid pattern? default off so it doesn�t interfere with positioning
  const [grid, setGrid] = useState(false)
  // whether to snap shapes to grid when moving/creating
  const [snap, setSnap] = useState(true)
  // visual grid spacing in pixels (pattern cell)
  const [gridStepPx, setGridStepPx] = useState<number>(20)
  // physical size per grid (user-configurable) + unit
  const [gridSizeValue, setGridSizeValue] = useState<number>(1)
  const [gridSizeUnit, setGridSizeUnit] = useState<'m'|'mm'|'�m'|'nm'>('�m')

  // when exporting, default scale so that 1 grid step corresponds to
  // the selected gridSizeValue/unit and output unit. user can still override.
  React.useEffect(() => {
    if (!showSvgExport) return
    const base = gridSizeValue * (unitToMeters[gridSizeUnit] || 1) / (unitToMeters[svgExportUnit] || 1)
    setSvgExportScale(base)
  }, [showSvgExport, svgExportUnit, gridSizeValue, gridSizeUnit])
  // indicate middle-button panning (forces re-render for cursor / overlay)
  const [middlePanning, setMiddlePanning] = useState(false)
  // re-render hook for view changes (zoom) so overlay updates
  const [viewTick, setViewTick] = useState(0)
  const unitToMeters: Record<string, number> = { m: 1, mm: 1e-3, '�m': 1e-6, nm: 1e-9 }

  // overlay display unit preference (auto | m | mm | �m | nm)
  const [overlayUnit, setOverlayUnit] = useState<'auto'|'m'|'mm'|'�m'|'nm'>('auto')

  // Side-view preview toggle
  const [sideViewOpen, setSideViewOpen] = useState(false)
  // Side-view controls: zoom + full-layer slice inspection
  const [sideViewScale, setSideViewScale] = useState<number>(1)
  const [sideViewFullLayer, setSideViewFullLayer] = useState<boolean>(false)
  const [sideViewSlices, setSideViewSlices] = useState<number>(5)
  const [sideViewSliceIndex, setSideViewSliceIndex] = useState<number>(3)
  // collapse state for the Scale & Grid panel
  const [scaleOpen, setScaleOpen] = useState(true)

  // Rect thickness control (user chooses BEFORE drawing)
  const [rectThicknessValue, setRectThicknessValue] = useState<number>(0.1)
  const [rectThicknessUnit, setRectThicknessUnit] = useState<'m'|'mm'|'�m'|'nm'>('�m')

  // Side-view floating / maximize state
  const [sideViewFloating, setSideViewFloating] = useState<boolean>(false)
  const [sideViewMaximized, setSideViewMaximized] = useState<boolean>(false)

  // Left & right panel resizable widths
  const [leftPanelWidth, setLeftPanelWidth] = useState<number>(260)  // left panel default a bit wider
  const leftResizerRef = useRef<{ resizing: boolean; startX: number; startWidth: number }>({ resizing: false, startX: 0, startWidth: 260 })
  const [rightPanelWidth, setRightPanelWidth] = useState<number>(300) // right panel baseline a bit larger
  const rightResizerRef = useRef<{ resizing: boolean; startX: number; startWidth: number }>({ resizing: false, startX: 0, startWidth: 300 })

  // persistent defaults (save/restore grid + overlay prefs)
  const defaultsKey = 'pcbDesigner.gridDefaults'
  const [savedDefaults, setSavedDefaults] = useState<{ gridSizeValue: number; gridSizeUnit: string; gridStepPx: number; overlayUnit?: string; grid?: boolean; snap?: boolean } | null>(null)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(defaultsKey)
      if (!raw) return
      const d = JSON.parse(raw)
      if (typeof d.gridSizeValue === 'number') setGridSizeValue(d.gridSizeValue)
      if (typeof d.gridSizeUnit === 'string') setGridSizeUnit(d.gridSizeUnit as any)
      if (typeof d.gridStepPx === 'number') setGridStepPx(d.gridStepPx)
      if (typeof d.overlayUnit === 'string') setOverlayUnit(d.overlayUnit as any)
      if (typeof d.grid === 'boolean') setGrid(d.grid)
      if (typeof d.snap === 'boolean') setSnap(d.snap)
      setSavedDefaults(d)
    } catch (err) {
      /* ignore malformed */
    }
  }, [])

  const saveDefaults = () => {
    const d: any = { gridSizeValue, gridSizeUnit, gridStepPx, overlayUnit, grid, snap }
    localStorage.setItem(defaultsKey, JSON.stringify(d))
    setSavedDefaults(d)
    alert('Saved grid settings as default')
  }
  const applySavedDefaults = () => {
    if (!savedDefaults) return alert('No saved default')
    setGridSizeValue(savedDefaults.gridSizeValue)
    setGridSizeUnit(savedDefaults.gridSizeUnit as any)
    setGridStepPx(savedDefaults.gridStepPx)
    if (savedDefaults.overlayUnit) setOverlayUnit(savedDefaults.overlayUnit as any)
    if (typeof savedDefaults.grid === 'boolean') setGrid(savedDefaults.grid)
    if (typeof savedDefaults.snap === 'boolean') setSnap(savedDefaults.snap)
    alert('Applied saved default')
  }
  const clearSavedDefaults = () => {
    localStorage.removeItem(defaultsKey)
    setSavedDefaults(null)
    alert('Cleared saved default')
  }

  // Layers metadata with per-layer "states" (each state has its own color/name).
  // Each layer has at least one state; `activeStateId` selects which state is the layer default for new shapes.
  const [layersMeta, setLayersMeta] = useState<LayerMeta[]>(() => [])

  // keep export filter in sync when layers change
  useEffect(() => {
    setExportLayerFilter(prev => {
      const ids = layersMeta.map(l => l.id)
      const filtered = prev.filter(id => ids.includes(id))
      if (filtered.length === 0 && ids.length) return [...ids]
      return filtered
    })
  }, [layersMeta])

  const [pickingMaterialForLayer, setPickingMaterialForLayer] = useState<string | null>(null)
  const [pickingMaterialForExisting, setPickingMaterialForExisting] = useState<{ layerId: string; stateId: string } | null>(null)
  const [unassignedStatesPrompt, setUnassignedStatesPrompt] = useState<Array<{ layerId: string; stateId: string; layerName?: string; stateName?: string }>>([])
  const initialUnassignedPromptShown = useRef(false)
  const { getById } = useMaterials()

  // ---------------------------------------------------------------------------
  // panel management
  // ---------------------------------------------------------------------------
  const emptyPanel: PanelState = {
    shapes: [],
    groups: [],
    layersMeta: [],
    selectedIds: [],
    printArea: null,
    layer: '',
    activeLayers: [],
    history: { past: [], future: [] },
    view: { x: 0, y: 0, k: 1 }
  }
  const [panels, setPanels] = useState<PanelState[]>([emptyPanel])
  const [currentPanelIndex, setCurrentPanelIndex] = useState(0)

  const saveCurrentPanel = () => {
    const pstate: PanelState = {
      shapes,
      groups,
      layersMeta,
      selectedIds,
      printArea,
      layer,
      activeLayers,
      history: { past: [...historyRef.current.past], future: [...historyRef.current.future] },
      view: { ...viewRef.current }
    }
    setPanels(prev => prev.map((p, i) => (i === currentPanelIndex ? pstate : p)))
  }

  const loadPanel = (idx: number) => {
    const p = panels[idx]
    setCurrentPanelIndex(idx)
    setShapes(p.shapes)
    setGroups(p.groups)
    setLayersMeta(p.layersMeta)
    setSelectedIds(p.selectedIds)
    setPrintArea(p.printArea)
    setLayer(p.layer)
    setActiveLayers(p.activeLayers)
    historyRef.current = { past: [...p.history.past], future: [...p.history.future] }
    viewRef.current = { ...p.view }
  }

  const createNewPanel = () => {
    saveCurrentPanel()
    setPanels(prev => [...prev, { ...emptyPanel }])
    setCurrentPanelIndex(prev => prev + 1)
    // reset state to blank
    setShapes([])
    setGroups([])
    setLayersMeta([])
    setSelectedIds([])
    setPrintArea(null)
    setLayer('')
    setActiveLayers([])
    historyRef.current = { past: [], future: [] }
    viewRef.current = { x: 0, y: 0, k: 1 }
  }

  const switchPanel = (idx: number) => {
    if (idx === currentPanelIndex) return
    saveCurrentPanel()
    loadPanel(idx)
  }

  // Active layer id (where new shapes are placed)
  const [layer, setLayer] = useState<string>('')
  // Active layers set (supports multi-layer editing/selections). Defaults to the single active layer.
  const [activeLayers, setActiveLayers] = useState<string[]>([])

  // Via settings (empty until there are layers)
  const [viaTopLayer, setViaTopLayer] = useState<string>('')
  const [viaBottomLayer, setViaBottomLayer] = useState<string>('')
  const [viaArrayCount, setViaArrayCount] = useState<number>(4)
  const [viaPitch, setViaPitch] = useState<number>(24)
  const [viaDiameter, setViaDiameter] = useState<number>(8)
  const [viaFreeDraw, setViaFreeDraw] = useState<boolean>(false)
  const viaDrawRef = useRef<{ drawing: boolean; startX?: number; startY?: number; lastPlacedX?: number; lastPlacedY?: number; moved?: boolean }>({ drawing: false })
  const [viaPreview, setViaPreview] = useState<ViaShape | null>(null)

  const svgRef = useRef<SVGSVGElement | null>(null)
  const viewRef = useRef({ x: 0, y: 0, k: 1 })
  const panRef = useRef<{ dragging: boolean; sx: number; sy: number }>({ dragging: false, sx: 0, sy: 0 })
  // dragMoveRef now stores initial pointer and startPositions for multi-drag
  const dragMoveRef = useRef<{
    dragging: boolean
    pointerStartX?: number
    pointerStartY?: number
    pointerCurrentX?: number
    pointerCurrentY?: number
    marquee?: boolean
    marqueeShift?: boolean
    startPositions?: Record<string, { x: number; y: number; w?: number; h?: number }>
    id?: string
    copyOnDrag?: boolean
    // optional resize mode
    resizeHandle?: 'n'|'s'|'e'|'w'|'ne'|'nw'|'se'|'sw'
    resizeStart?: { bbox?: { minX: number; minY: number; w: number; h: number }; shape?: { x: number; y: number; w: number; h: number; id: string } }
  }>({ dragging: false })

  // History (undo/redo)
  const historyRef = useRef<{ past: any[]; future: any[] }>({ past: [], future: [] })
  const [historyTick, setHistoryTick] = useState(0)
  const snapshot = () => ({
    shapes: JSON.parse(JSON.stringify(shapes)),
    groups: JSON.parse(JSON.stringify(groups)),
    layersMeta: JSON.parse(JSON.stringify(layersMeta)),
    selectedIds: [...selectedIds],
    printArea,
    layer,
    activeLayers: [...activeLayers]
  })
  const pushHistory = () => {
    historyRef.current.past.push(snapshot())
    // keep history bounded
    if (historyRef.current.past.length > 120) historyRef.current.past.shift()
    historyRef.current.future = []
    setHistoryTick((t) => t + 1)
  }
  const undo = () => {
    const h = historyRef.current
    if (!h.past.length) return
    const prev = h.past.pop()!
    h.future.push(snapshot())
    setShapes(prev.shapes || [])
    setGroups(prev.groups || [])
    setLayersMeta(prev.layersMeta || [])
    setSelectedIds(prev.selectedIds || [])
    setPrintArea(prev.printArea || null)
    setLayer(prev.layer || '')
    setActiveLayers(prev.activeLayers || [])
    setHistoryTick((t) => t + 1)
  }
  const redo = () => {
    const h = historyRef.current
    if (!h.future.length) return
    const nxt = h.future.pop()!
    h.past.push(snapshot())
    setShapes(nxt.shapes || [])
    setGroups(nxt.groups || [])
    setLayersMeta(nxt.layersMeta || [])
    setSelectedIds(nxt.selectedIds || [])
    setPrintArea(nxt.printArea || null)
    setLayer(nxt.layer || '')
    setActiveLayers(nxt.activeLayers || [])
    setHistoryTick((t) => t + 1)
  }

  // create a new layer (optionally supplying an id) and make it active
  // returns the id of the created layer
  const addLayerMeta = (id?: string): string => {
    pushHistory()
    const newId = id || `layer_${Date.now()}`
    const sid = `${newId}-s0`
    // determine default name based on number of existing layers
    const defaultName = `Layer ${layersMeta.length + 1}`
    // Use first palette color for initial state
    const initialColor = STATE_COLOR_PALETTE[layersMeta.length % STATE_COLOR_PALETTE.length]
    setLayersMeta((s) => [...s, { id: newId, name: defaultName, visible: true, states: [{ id: sid, name: 'default', color: initialColor }], activeStateId: sid }])
    setLayer(newId)
    setActiveLayers([newId])
    // initialize via layers if needed
    setViaTopLayer(prev => prev || newId)
    setViaBottomLayer(prev => prev || newId)
    return newId
  }

  const toggleLayerVisibility = (id: string) => { pushHistory(); setLayersMeta((s) => s.map(l => l.id === id ? { ...l, visible: !l.visible } : l)) }
  const renameLayer = (id: string, name: string) => { pushHistory(); setLayersMeta((s) => s.map(l => l.id === id ? { ...l, name } : l)) }
  const deleteLayerMeta = (id: string) => {
    if (layersMeta.length === 1) return alert('Minimal harus ada 1 layer')
    pushHistory()
    // Remove shapes that reference this layer (rects or vias)
    setShapes((sh) => sh.filter((x: any) => {
      if (x.type === 'rect') return x.layer !== id
      if (x.type === 'via') return x.topLayer !== id && x.bottomLayer !== id
      return true
    }))
    setLayersMeta((s) => s.filter(l => l.id !== id))
    if (layer === id) {
      const fallback = layersMeta.find(l => l.id !== id)?.id || layersMeta[0].id
      setLayer(fallback)
      setActiveLayers([fallback])
    }
  }

  // move a state up/down within its layer's state array
  const moveLayerState = (layerId: string, stateId: string, direction: 'up' | 'down') => {
    pushHistory()
    setLayersMeta(prev => prev.map(l => {
      if (l.id !== layerId) return l
      const idx = l.states.findIndex(s => s.id === stateId)
      if (idx < 0) return l
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1
      if (swapIdx < 0 || swapIdx >= l.states.length) return l
      const newStates = [...l.states]
      ;[newStates[idx], newStates[swapIdx]] = [newStates[swapIdx], newStates[idx]]
      return { ...l, states: newStates }
    }))
  }

  // Ctrl / multi-layer click behavior: single-click -> single active layer; Ctrl+click -> toggle/include or (for layer index >= 12) select 3 consecutive layers
  const handleLayerClick = (e: React.MouseEvent, l: { id: string; name: string; visible: boolean; states: Array<{ id: string; name: string; color: string }>; activeStateId?: string }, idx: number) => {
    e.stopPropagation()
    const isCtrl = e.ctrlKey || (e as any).metaKey
    if (isCtrl) {
      // if clicking layer 12 (index >= 11) or later, activate 3 consecutive layers starting at this index
      if (idx >= 11) {
        const ids = [layersMeta[idx]?.id, layersMeta[idx + 1]?.id, layersMeta[idx + 2]?.id].filter(Boolean) as string[]
        if (ids.length) {
          setActiveLayers(ids)
          setLayer(ids[0])
          // convenience: select all shapes that belong to these layers so user can group them immediately
          const sel = shapes.filter(s => {
            if (s.type === 'rect') return ids.includes((s as RectShape).layer)
            if (s.type === 'via') return ids.includes((s as ViaShape).topLayer) || ids.includes((s as ViaShape).bottomLayer)
            // text and image shapes sit on single layer
            if (s.type === 'text' || s.type === 'image') return ids.includes(s.layer)
            return false
          }).map(s => s.id)
          if (sel.length) setSelectedIds(sel)
        }
        return
      }
      // otherwise toggle inclusion of this single layer in the active set
      setActiveLayers((prev) => prev.includes(l.id) ? prev.filter(x => x !== l.id) : [...prev, l.id])
      setLayer(l.id)
      return
    }

    // normal single-click -> single active layer
    setLayer(l.id)
    setActiveLayers([l.id])
  }

  useEffect(() => {
    // Load startup layout if provided
    const key = localStorage.getItem('startupLayout')
    if (!key) return
    ;(async () => {
      try {
        const resp = await fetch(key)
        if (!resp.ok) throw new Error(`Cannot fetch ${key}`)

        // Read as text first � try XSLASH when content looks like text/plain or file ends with .xslash
        const rawText = await resp.text()
        const trimmed = rawText.trim()

        // If the file looks like XSLASH, parse via PersistenceManager.importFromXSLASH
        if (key.toLowerCase().endsWith('.xslash') || trimmed.startsWith('#XSLASH')) {
          const loaded = PersistenceManager.importFromXSLASH(rawText)

          if (!loaded) throw new Error('Failed to parse XSLASH startup layout')

          // If file contains PCB `metadata.shapes`, load directly.
          if (loaded.metadata && (loaded.metadata as any).shapes) {
            setShapes((loaded.metadata as any).shapes)
            if ((loaded.metadata as any).printArea) {
              setPrintArea((loaded.metadata as any).printArea)
            }
            if (loaded.metadata && Array.isArray((loaded.metadata as any).layersMeta)) {
              setLayersMeta((loaded.metadata as any).layersMeta.map((l: any) => {
                if (Array.isArray(l.states) && l.states.length) {
                  return { id: l.id, name: l.name || l.id, visible: l.visible !== false, states: l.states.map((s: any) => ({ id: s.id || `${l.id}-s0`, name: s.name || 'state', color: s.color || '#9ca3ff', materialId: s.materialId || undefined })), activeStateId: l.activeStateId || (l.states[0] && l.states[0].id) }
                }
                const cid = `${l.id}-s0`
                return { id: l.id, name: l.name || l.id, visible: l.visible !== false, states: [{ id: cid, name: 'default', color: l.color || '#9ca3ff' }], activeStateId: cid }
              }))
              const initialLayer = (loaded.metadata as any).layersMeta?.[0]?.id || layersMeta[0]?.id || ''
              if (initialLayer) {
                setLayer(initialLayer)
                setActiveLayers([initialLayer])
                if (!viaTopLayer) setViaTopLayer(initialLayer)
                if (!viaBottomLayer) setViaBottomLayer(initialLayer)
              }
            } else {
              const ids = Array.from(new Set(((loaded.metadata as any).shapes as any[]).map((s: any) => String(s.layer)))).filter(Boolean) as string[]
              setLayersMeta((prev) => {
                const merged = [...prev]
                ids.forEach((id) => {
                  if (!merged.find(m => m.id === id)) {
                    const sid = `${id}-s0`
                    merged.push({ id, name: id, visible: true, states: [{ id: sid, name: 'default', color: '#9ca3ff' }], activeStateId: sid })
                  }
                })
                return merged
              })
              if (ids.length) {
                setLayer(ids[0]); setActiveLayers([ids[0]])
                if (!viaTopLayer) setViaTopLayer(ids[0])
                if (!viaBottomLayer) setViaBottomLayer(ids[0])
              }
            }

            alert('? Contoh layout dimuat � multi-layer ready.')
            return
          }

          // If file contains schematic `nodes`, auto-convert nodes ? PCB rect shapes.
          if (Array.isArray(loaded.nodes) && loaded.nodes.length) {
            const nodeCount = loaded.nodes.length
            const W = 80
            const H = 40
            let defaultLayer = layersMeta[0]?.id || ''
            if (!defaultLayer) {
              defaultLayer = addLayerMeta()
            }
            const defaultStateId = layersMeta.find(l => l.id === defaultLayer)?.activeStateId
            const conv = loaded.nodes.map((n: any) => ({
              id: n.id,
              type: 'rect' as const,
              x: Math.round((n.position?.x || 0) - W / 2),
              y: Math.round((n.position?.y || 0) - H / 2),
              w: W,
              h: H,
              layer: defaultLayer,
              thicknessMeters: 0.001,
              stateId: defaultStateId,
            }))
            setShapes(conv)
            setGroups([])
            setSelectedIds(conv.map(s => s.id))
            // restore view if provided
            if (typeof loaded.zoom === 'number') viewRef.current.k = loaded.zoom
            if (loaded.pan) viewRef.current.x = loaded.pan.x || 0; viewRef.current.y = loaded.pan.y || 0
            alert(`? Imported ${nodeCount} nodes from XSLASH as PCB shapes`) 
            return
          }

          throw new Error('XSLASH file did not contain PCB shapes or schematic nodes')
        }

        // Not XSLASH � try JSON parse (legacy examples)
        let json: any = null
        try {
          json = JSON.parse(rawText)
        } catch (err) {
          throw new Error(`Startup layout is not valid JSON or XSLASH: ${key}`)
        }

        if (json.shapes) {
          setShapes(json.shapes)
          // if example provides layersMeta, use it; otherwise derive from shapes
          if (json.layersMeta && Array.isArray(json.layersMeta)) {
            setLayersMeta(json.layersMeta.map((l: any) => {
              if (Array.isArray(l.states) && l.states.length) {
                return { id: l.id, name: l.name || l.id, visible: l.visible !== false, states: l.states.map((s: any) => ({ id: s.id || `${l.id}-s0`, name: s.name || 'state', color: s.color || '#9ca3ff', materialId: s.materialId || undefined })), activeStateId: l.activeStateId || (l.states[0] && l.states[0].id) }
              }
              const cid = `${l.id}-s0`
              return { id: l.id, name: l.name || l.id, visible: l.visible !== false, states: [{ id: cid, name: 'default', color: l.color || '#9ca3ff' }], activeStateId: cid }
            }))
            const initialLayer = json.layersMeta?.[0]?.id || layersMeta[0]?.id || ''
            if (initialLayer) {
              setLayer(initialLayer)
              setActiveLayers([initialLayer])
              if (!viaTopLayer) setViaTopLayer(initialLayer)
              if (!viaBottomLayer) setViaBottomLayer(initialLayer)
            }
          } else {
            const ids = Array.from(new Set((json.shapes as any[]).map((s: any) => String(s.layer)))).filter(Boolean) as string[]
            setLayersMeta((prev) => {
              const merged = [...prev]
              ids.forEach((id) => {
                if (!merged.find(m => m.id === id)) {
                  const sid = `${id}-s0`
                  merged.push({ id, name: id, visible: true, states: [{ id: sid, name: 'default', color: '#9ca3ff' }], activeStateId: sid })
                }
              })
              return merged
            })
            if (ids.length) { setLayer(ids[0]); setActiveLayers([ids[0]]) }
          }
          alert('? Contoh layout dimuat � multi-layer ready.')
        }
      } catch (err) {
        console.error('Failed to load startup layout', err)
      } finally {
        localStorage.removeItem('startupLayout')
      }
    })()
  }, [])

  // Coordinate transform helpers
  const toView = (clientX: number, clientY: number) => {
    const svg = svgRef.current
    if (!svg) return { x: clientX, y: clientY }
    const pt = svg.createSVGPoint()
    pt.x = clientX
    pt.y = clientY
    // Prefer the view-group CTM so returned coordinates are in the same
    // local space as shapes (this fixes pointer/grid mismatch after pan/zoom)
    const group = document.getElementById('view-group') as unknown as SVGGraphicsElement | null
    const ctm = (group?.getScreenCTM() ?? svg.getScreenCTM())?.inverse()
    if (!ctm) return { x: clientX, y: clientY }
    const transformed = pt.matrixTransform(ctm)
    return { x: transformed.x, y: transformed.y }
  }

  const snapToGrid = (v: number) => {
    if (!snap) return v
    // gridStepPx is measured in screen pixels; convert to SVG/user units
    // so snapping matches the visible grid (patternSize uses same formula).
    const stepSvg = Math.max(1, gridStepPx) / Math.max(1e-12, viewRef.current.k)
    return Math.round(v / stepSvg) * stepSvg
  }

  // Mouse handlers for drawing
  const handleMouseDown = (e: React.MouseEvent) => {
    // middle-click (press-and-hold scroll wheel) starts a pan drag regardless of active tool
    if ((e as any).button === 1) {
      e.preventDefault()
      panRef.current = { dragging: true, sx: e.clientX, sy: e.clientY }
      setMiddlePanning(true)
      return
    }

    // finish wire on right-click
    if (tool === 'wire' && (e as any).button === 2 && currentWire) {
      finishWire()
      return
    }

    if (tool === 'via') {
      if (!layer) {
        createLayerAndPick()
        return
      }
      const p = toView(e.clientX, e.clientY)
      // start a drawing session (supports click-to-place array, drag-to-size single via, or free-draw)
      // record snapped start so array/drag follow the grid
      const sx = snapToGrid(p.x)
      const sy = snapToGrid(p.y)
      viaDrawRef.current = { drawing: true, startX: sx, startY: sy, lastPlacedX: sx, lastPlacedY: sy, moved: false }
      setViaPreview(null)
      // push history once at the start of via placement
      pushHistory()
      // if free-draw � immediately place the first via
      if (viaFreeDraw) {
        const id = `v-${Date.now()}-0`
        const topState = getLayerActiveState(viaTopLayer)
      const v: ViaShape = { id, type: 'via', layer: viaTopLayer, x: sx, y: sy, w: viaDiameter, h: viaDiameter, topLayer: viaTopLayer, bottomLayer: viaBottomLayer, stateId: topState?.id, count: 1, pitch: viaPitch, fill: topState?.color || '#111827' }
        setShapes((s) => [...s, v])
        setSelectedIds([v.id])
        viaDrawRef.current.lastPlacedX = v.x
        viaDrawRef.current.lastPlacedY = v.y
      }
      return
    } else if (tool === 'wire') {
      if (!layer) {
        createLayerAndPick()
        return
      }
      const p = toView(e.clientX, e.clientY)
      let pt = { x: snapToGrid(p.x), y: snapToGrid(p.y) }
      // when starting a new wire or adding a vertex by click, we
      // simply reset the drag state. orientation will be determined as soon
      // as the user drags a significant distance.
      wireDragRef.current = { lastX: pt.x, lastY: pt.y, horiz: undefined }
      if (!currentWire) {
        // ensure wires live in their own state; create one if necessary
        // this mirrors the behaviour users expect from drawing rects.
        const stateName = `wire_${layer}`
        addLayerState(layer, { name: stateName })
        pushHistory()
        const id = `wire-${Date.now()}`
        const w: WireShape = { id, type: 'wire', points: [pt, pt], layer, width: wireWidth, stateId: getLayerActiveState(layer)?.id }
        setCurrentWire(w)
        setSelectedIds([])
        wireDragRef.current = { lastX: pt.x, lastY: pt.y, horiz: wireDragRef.current?.horiz }
      } else {
        // lock the current preview point as a fixed vertex and reset
        // orientation so the next segment can determine its own direction
        setCurrentWire({ ...currentWire, points: [...currentWire.points, pt] })
        wireDragRef.current = { lastX: pt.x, lastY: pt.y, horiz: undefined }
      }
    } else if (tool === 'text') {
      if (!layer) {
        createLayerAndPick()
        return
      }
      const p = toView(e.clientX, e.clientY)
      const x = snapToGrid(p.x)
      const y = snapToGrid(p.y)
      const txt = prompt('Enter text', '')
      if (txt && txt.trim()) {
        const id = `t-${Date.now()}`
        const fontSize = 12
        const fontFamily = 'Arial'
        // approximate size
        const w = txt.length * fontSize * 0.6
        const h = fontSize * 1.2
        const activeState = getLayerActiveState(layer)
        const textShape: TextShape = { id, type: 'text', layer, x, y, text: txt, fontSize, fontFamily, w, h, fill: '#000', opacity: 1, stateId: activeState?.id }
        pushHistory()
        setShapes(s => [...s, textShape])
        setSelectedIds([id])
      }
    } else if (tool === 'image') {
      if (!layer) {
        createLayerAndPick()
        return
      }
      // remember where to place the image when file is chosen
      const p = toView(e.clientX, e.clientY)
      pendingImagePos.current = { x: snapToGrid(p.x), y: snapToGrid(p.y) }
      imageInputRef.current?.click()
    } else if (tool === 'rect') {
      if (!layer) {
        createLayerAndPick()
        return
      }
      const p = toView(e.clientX, e.clientY)
      const id = `r-${Date.now()}`
      const activeState = getLayerActiveState(layer)
      const layerColor = activeState?.color || '#9ca3ff'
      const startX = snapToGrid(p.x)
      const startY = snapToGrid(p.y)
      const thicknessMeters = (rectThicknessValue || 0) * (unitToMeters[rectThicknessUnit] || 1)
      const rect: RectShape = { id, type: 'rect', x: startX, y: startY, w: 0, h: 0, layer, label: undefined, thicknessMeters, stateId: activeState?.id, fill: layerColor, opacity: 1 }
      setCurrentRect(rect)
      setSelectedIds([])
    } else if (tool === 'print') {
      // start drawing print/export area
      const p = toView(e.clientX, e.clientY)
      const startX = snapToGrid(p.x)
      const startY = snapToGrid(p.y)
      setCurrentPrintRect({ x: startX, y: startY, w: 0, h: 0 })
      setSelectedIds([])
    } else if (tool === 'pan') {
      panRef.current = { dragging: true, sx: e.clientX, sy: e.clientY }
    } else if (tool === 'select') {
      // start marquee selection on background click (hold Shift while dragging -> select ALL)
      setSelectedIds([])
      setContextMenu({ visible: false, x: 0, y: 0 })
      const p = toView(e.clientX, e.clientY)
      // record a marquee selection state in the drag ref so handleMouseMove can update selection
      dragMoveRef.current = { dragging: true, pointerStartX: p.x, pointerStartY: p.y, marquee: true, pointerCurrentX: p.x, pointerCurrentY: p.y, marqueeShift: e.shiftKey }
    }
  }

  const handleMouseMove = (e: React.MouseEvent) => {
    if (tool === 'macro') return
    if (tool === 'wire' && currentWire) {
      const p = toView(e.clientX, e.clientY)
      let pt = { x: snapToGrid(p.x), y: snapToGrid(p.y) }
      let cw = currentWire

      // orientation initialization (only set once per drag/segment)
      if (!wireDragRef.current || wireDragRef.current.horiz === undefined) {
        const anchor = cw.points[cw.points.length - 1]
        const dx = Math.abs(pt.x - anchor.x)
        const dy = Math.abs(pt.y - anchor.y)
        let horiz: boolean | undefined = undefined
        if (Math.max(dx, dy) >= 1) horiz = dx >= dy
        if (!wireDragRef.current) wireDragRef.current = { lastX: pt.x, lastY: pt.y, horiz }
        else wireDragRef.current.horiz = horiz
      }

      // detect orientation flip and insert a 45� corner if needed
      if (wireDragRef.current && wireDragRef.current.horiz !== undefined) {
        const anchor = cw.points[cw.points.length - 1]
        const dx = pt.x - anchor.x
        const dy = pt.y - anchor.y
        const absdx = Math.abs(dx)
        const absdy = Math.abs(dy)
        const wantHoriz = absdx >= absdy
        if (wantHoriz !== wireDragRef.current.horiz && Math.max(absdx, absdy) >= 1) {
          // use a fixed length for the chamfer so the diagonal is clearly
          // 45� and not a tiny dot; one grid step is a reasonable minimum.
          // make the 45� chamfer a few grid steps long so the turn is
          // obvious even on a fine grid; helps impedance control.
          const cornerLen = Math.max(1, snapToGrid(3))
          const d = cornerLen
          const corner = { x: anchor.x + Math.sign(dx) * d, y: anchor.y + Math.sign(dy) * d }
          cw = { ...cw, points: [...cw.points, corner] }
          wireDragRef.current.horiz = wantHoriz
          wireDragRef.current.lastX = corner.x
          wireDragRef.current.lastY = corner.y
          if (wantHoriz) pt.y = corner.y
          else pt.x = corner.x
        }
      }

      // apply orientation constraint based on current orientation
      if (wireDragRef.current && wireDragRef.current.horiz !== undefined) {
        const anchor = cw.points[cw.points.length - 1]
        if (wireDragRef.current.horiz) pt.y = anchor.y
        else pt.x = anchor.x
      }

      // update preview point regardless of button state; vertices are
      // added by clicking (handled in handleMouseDown) so drag-to-draw is
      // no longer required.
      cw = { ...cw, points: [...cw.points.slice(0, -1), pt] }
      setCurrentWire(cw)
    } else if (tool === 'rect' && currentRect) {
      const p = toView(e.clientX, e.clientY)
      const nx = snapToGrid(Math.min(p.x, currentRect.x))
      const ny = snapToGrid(Math.min(p.y, currentRect.y))
      const nw = Math.abs(snapToGrid(p.x) - snapToGrid(currentRect.x))
      const nh = Math.abs(snapToGrid(p.y) - snapToGrid(currentRect.y))
      setCurrentRect({ ...currentRect, x: nx, y: ny, w: nw, h: nh })
    } else if (tool === 'print' && currentPrintRect) {
      const p = toView(e.clientX, e.clientY)
      const nx = snapToGrid(Math.min(p.x, currentPrintRect.x))
      const ny = snapToGrid(Math.min(p.y, currentPrintRect.y))
      const nw = Math.abs(snapToGrid(p.x) - snapToGrid(currentPrintRect.x))
      const nh = Math.abs(snapToGrid(p.y) - snapToGrid(currentPrintRect.y))
      setCurrentPrintRect({ ...currentPrintRect, x: nx, y: ny, w: nw, h: nh })
    } else if (panRef.current.dragging) {
      const dx = e.clientX - panRef.current.sx
      const dy = e.clientY - panRef.current.sy
      viewRef.current.x += dx
      viewRef.current.y += dy
      panRef.current.sx = e.clientX
      panRef.current.sy = e.clientY
      requestUpdate()
    } else if (dragMoveRef.current.dragging && dragMoveRef.current.marquee) {
      // marquee selection in-progress (background drag)
      const p = toView(e.clientX, e.clientY)
      ;(dragMoveRef.current as any).pointerCurrentX = p.x
      ;(dragMoveRef.current as any).pointerCurrentY = p.y

      // Shift+drag => quick select-all
      if ((dragMoveRef.current as any).marqueeShift) {
        setSelectedIds(shapes.map(s => s.id))
      } else {
        const sx = dragMoveRef.current.pointerStartX ?? p.x
        const sy = dragMoveRef.current.pointerStartY ?? p.y
        const minX = Math.min(sx, p.x)
        const minY = Math.min(sy, p.y)
        const maxX = Math.max(sx, p.x)
        const maxY = Math.max(sy, p.y)
        const sel = shapes.filter(s => {
          const sx0 = s.x
          const sy0 = s.y
          const sx1 = s.x + (s as any).w
          const sy1 = s.y + (s as any).h
          return !(sx1 < minX || sx0 > maxX || sy1 < minY || sy0 > maxY)
        }).map(s => s.id)
        setSelectedIds(sel)
      }
      // force re-render so marquee rect updates visually
      setViewTick(t => t + 1)
    } else if (dragMoveRef.current.dragging && dragMoveRef.current.resizeHandle) {
      // resize-mode (single-shape OR group bbox)
      const p = toView(e.clientX, e.clientY)
      const dx = p.x - (dragMoveRef.current.pointerStartX || 0)
      const dy = p.y - (dragMoveRef.current.pointerStartY || 0)
      const handle = dragMoveRef.current.resizeHandle
      const MIN_SIZE = Math.max(1, snapToGrid(1))

      // single-shape resize
      if (dragMoveRef.current.resizeStart?.shape && dragMoveRef.current.resizeStart.shape.id) {
        const s0 = dragMoveRef.current.resizeStart.shape
        setShapes(prev => prev.map(sh => {
          if (sh.id !== s0.id) return sh
          // compute same deltas as before
          let nx = s0.x
          let ny = s0.y
          let nw = s0.w
          let nh = s0.h
          const ddx = dx
          const ddy = dy
          const applyW = (val: number) => Math.max(MIN_SIZE, snapToGrid(val))
          const applyH = (val: number) => Math.max(MIN_SIZE, snapToGrid(val))

          if (handle.includes('e')) nw = applyW(s0.w + ddx)
          if (handle.includes('s')) nh = applyH(s0.h + ddy)
          if (handle.includes('w')) {
            const candidateW = s0.w - ddx
            const clampedW = Math.max(MIN_SIZE, snapToGrid(candidateW))
            // compute new left so that right edge follows pointer but clamp width
            const right = s0.x + s0.w
            nw = clampedW
            nx = snapToGrid(Math.min(right - MIN_SIZE, Math.max(s0.x + ddx, s0.x + s0.w - nw)))
          }
          if (handle.includes('n')) {
            const candidateH = s0.h - ddy
            const clampedH = Math.max(MIN_SIZE, snapToGrid(candidateH))
            const bottom = s0.y + s0.h
            nh = clampedH
            ny = snapToGrid(Math.min(bottom - MIN_SIZE, Math.max(s0.y + ddy, s0.y + s0.h - nh)))
          }

          // ensure we don't set negative widths/heights
          nw = Math.max(MIN_SIZE, nw)
          nh = Math.max(MIN_SIZE, nh)

          // apply updates differently depending on shape type
          if (sh.type === 'rect' || sh.type === 'image') {
            return { ...(sh as any), x: nx, y: ny, w: nw, h: nh }
          } else if (sh.type === 'text') {
            // adjust font size so text roughly fits new box
            const txt = sh as TextShape
            // font size based on height, but also keep width constraint
            const sizeFromHeight = nh
            const sizeFromWidth = txt.text.length > 0 ? nw / (txt.text.length * 0.6) : nh
            const newFont = Math.max(1, Math.min(sizeFromHeight, sizeFromWidth))
            return { ...(sh as TextShape), x: nx, y: ny, w: nw, h: nh, fontSize: newFont }
          }
          return sh
        }))
        return
      }

      // group / multi-shape resize using stored startPositions + bbox
      if (dragMoveRef.current.resizeStart?.bbox && dragMoveRef.current.startPositions) {
        const bbox0 = dragMoveRef.current.resizeStart.bbox
        const starts = dragMoveRef.current.startPositions || {}
        // compute new bbox depending on handle
        let newMinX = bbox0.minX
        let newMinY = bbox0.minY
        let newW = bbox0.w
        let newH = bbox0.h

        if (handle.includes('e')) newW = Math.max(MIN_SIZE, snapToGrid(bbox0.w + dx))
        if (handle.includes('s')) newH = Math.max(MIN_SIZE, snapToGrid(bbox0.h + dy))
        if (handle.includes('w')) {
          const candidateW = bbox0.w - dx
          newW = Math.max(MIN_SIZE, snapToGrid(candidateW))
          newMinX = snapToGrid(bbox0.minX + dx)
          // clamp so we don't invert
          if (newMinX > bbox0.minX + bbox0.w - MIN_SIZE) newMinX = bbox0.minX + bbox0.w - MIN_SIZE
        }
        if (handle.includes('n')) {
          const candidateH = bbox0.h - dy
          newH = Math.max(MIN_SIZE, snapToGrid(candidateH))
          newMinY = snapToGrid(bbox0.minY + dy)
          if (newMinY > bbox0.minY + bbox0.h - MIN_SIZE) newMinY = bbox0.minY + bbox0.h - MIN_SIZE
        }

        const scaleX = bbox0.w > 0 ? newW / bbox0.w : 1
        const scaleY = bbox0.h > 0 ? newH / bbox0.h : 1

        setShapes(prev => prev.map(sh => {
          if (!selectedIds.includes(sh.id)) return sh
          const s0 = starts[sh.id]
          if (!s0) return sh
          const relX = (s0.x - bbox0.minX)
          const relY = (s0.y - bbox0.minY)
          const newX = snapToGrid(newMinX + relX * scaleX)
          const newY = snapToGrid(newMinY + relY * scaleY)
          const newWShape = Math.max(MIN_SIZE, snapToGrid((s0.w || 0) * scaleX))
          const newHShape = Math.max(MIN_SIZE, snapToGrid((s0.h || 0) * scaleY))
          if (sh.type === 'rect' || sh.type === 'image') {
            return { ...(sh as any), x: newX, y: newY, w: newWShape, h: newHShape }
          }
          if (sh.type === 'text') {
            const t = sh as TextShape
            const newFont = Math.max(1, Math.round(t.fontSize * scaleY))
            return { ...(t as TextShape), x: newX, y: newY, w: newWShape, h: newHShape, fontSize: newFont }
          }
          return sh
        }))
        return
      }

    } else if (dragMoveRef.current.dragging && dragMoveRef.current.startPositions) {
      // If ctrl+drag requested a copy, perform duplication now (once)
      if (dragMoveRef.current.copyOnDrag) {
        dragMoveRef.current.copyOnDrag = false
        // copy current selection into clipboard and paste without offset
        copySelected()
        pasteClipboard(0)
        // after pasting, selection now refers to clones; recompute startPositions
        const newStarts: Record<string, { x: number; y: number; w?: number; h?: number }> = {}
        shapes.forEach((sh) => {
          if (selectedIds.includes(sh.id)) {
            newStarts[sh.id] = { x: sh.x, y: sh.y, w: (sh as any).w, h: (sh as any).h }
          }
        })
        dragMoveRef.current.startPositions = newStarts
      }

      // multi-drag: move all shapes that had start positions recorded
      const p = toView(e.clientX, e.clientY)
      const dx = p.x - (dragMoveRef.current.pointerStartX || 0)
      const dy = p.y - (dragMoveRef.current.pointerStartY || 0)
      const starts = dragMoveRef.current.startPositions || {}

      // when snapping is enabled we want to snap the offset once and
      // apply the same delta to every shape � this prevents rounding
      // drift where each shape snaps separately and the group stretches.
      let offsetX = dx
      let offsetY = dy
      if (snap) {
        // replicate snapToGrid logic for a delta value (grid in SVG units)
        const stepSvg = Math.max(1, gridStepPx) / Math.max(1e-12, viewRef.current.k)
        offsetX = Math.round(dx / stepSvg) * stepSvg
        offsetY = Math.round(dy / stepSvg) * stepSvg
      }

      setShapes((prev) => prev.map((sh) => {
        const start = starts[sh.id]
        if (!start) return sh
        return { ...sh, x: start.x + offsetX, y: start.y + offsetY }
      }))
      // keep pointerStart as initial anchor so dx/dy remains cumulative
    } else if (tool === 'via' && viaDrawRef.current.drawing) {
      // handle via-draw preview / free-draw placement
      const p = toView(e.clientX, e.clientY)
      const sx = viaDrawRef.current.startX ?? p.x
      const sy = viaDrawRef.current.startY ?? p.y
      const dx = p.x - sx
      const dy = p.y - sy
      const dist = Math.hypot(dx, dy)
      // if free-draw: place vias along path based on pitch
      if (viaFreeDraw) {
        const lastX = viaDrawRef.current.lastPlacedX ?? sx
        const lastY = viaDrawRef.current.lastPlacedY ?? sy
        const dlast = Math.hypot(p.x - lastX, p.y - lastY)
        if (dlast >= viaPitch) {
          const id = `v-${Date.now()}-${Math.floor(Math.random() * 10000)}`
          const topState = getLayerActiveState(viaTopLayer)
          const v: ViaShape = { id, type: 'via', layer: viaTopLayer, x: snapToGrid(p.x), y: snapToGrid(p.y), w: viaDiameter, h: viaDiameter, topLayer: viaTopLayer, bottomLayer: viaBottomLayer, stateId: topState?.id, count: 1, pitch: viaPitch, fill: topState?.color || '#111827' }
          setShapes((s) => [...s, v])
          setSelectedIds([v.id])
          viaDrawRef.current.lastPlacedX = v.x
          viaDrawRef.current.lastPlacedY = v.y
        }
      } else {
        // update preview for drag-to-size
        if (dist > 4) {
          viaDrawRef.current.moved = true
          const dia = Math.max(1, Math.round(dist))
          const topState = getLayerActiveState(viaTopLayer)
          setViaPreview({ id: '__preview', type: 'via', layer: viaTopLayer, x: snapToGrid(sx), y: snapToGrid(sy), w: dia, h: dia, topLayer: viaTopLayer, bottomLayer: viaBottomLayer, stateId: topState?.id, count: 1, pitch: viaPitch, fill: topState?.color || '#111827' })
        }
      }
    }
  }

  const handleMouseUp = (e: React.MouseEvent) => {
    if (tool === 'macro') {
      // ignore canvas events while editing macro
      return
    }
    if (dragFromSavedRef.current) {
      const rect = svgRef.current?.getBoundingClientRect()
      if (rect) {
        const x = e.clientX - rect.left
        const y = e.clientY - rect.top
        pasteClipboard(12, { x, y })
      }
      dragFromSavedRef.current = false
    }
    if (tool === 'rect' && currentRect) {
      // finalize
      if (currentRect.w > 0 && currentRect.h > 0) {
        pushHistory()
        setShapes((prev) => {
          // insert then re-sort only shapes that share layer+state
          const arr = [...prev, currentRect]
          // keep original relative order for shapes from other layers/states
          return arr.sort((a, b) => {
            if (a.type === 'rect' && b.type === 'rect' && a.layer === b.layer && a.stateId === b.stateId) {
              const ta = (a as RectShape).thicknessMeters || 0
              const tb = (b as RectShape).thicknessMeters || 0
              return ta - tb // ascending: thinner (smaller thickness) later in array
            }
            return 0
          })
        })
      }
      setCurrentRect(null)
    }
    if (tool === 'print' && currentPrintRect) {
      // finish print-area definition
      if (currentPrintRect.w > 0 && currentPrintRect.h > 0) {
        setPrintArea(currentPrintRect)
      }
      setCurrentPrintRect(null)
    }
    // wire finalisation is no longer triggered by mouseup; user can
    // right-click or press Escape to end the current path.
    // if (tool === 'wire' && currentWire) {
    //   finishWire()
    // }

    if (tool === 'via' && viaDrawRef.current.drawing) {
      const p = toView(e.clientX, e.clientY)
      const sx = viaDrawRef.current.startX ?? p.x
      const sy = viaDrawRef.current.startY ?? p.y
      // if user dragged -> finalize single sized via
      if (viaDrawRef.current.moved && viaPreview) {
        const newId = `v-${Date.now()}`
        setShapes((s) => [...s, { ...viaPreview, id: newId }])
        setSelectedIds([ newId ])
      } else if (!viaDrawRef.current.moved && !viaFreeDraw) {
        // short click -> place array centered at start
        const baseP = { x: sx, y: sy }
        const baseId = `v-${Date.now()}`
        const count = Math.max(1, Math.min(64, viaArrayCount))
        const pitch = viaPitch
        const startOffset = -((count - 1) / 2) * pitch
        const topState = getLayerActiveState(viaTopLayer)
        const vias: ViaShape[] = []
        for (let i = 0; i < count; i++) {
          const x = snapToGrid(baseP.x + startOffset + i * pitch)
          const y = snapToGrid(baseP.y)
          vias.push({ id: `${baseId}-${i}`, type: 'via', layer: viaTopLayer, x, y, w: viaDiameter, h: viaDiameter, topLayer: viaTopLayer, bottomLayer: viaBottomLayer, stateId: topState?.id, count: 1, pitch, fill: topState?.color || '#111827' })
        }
        setShapes((s) => [...s, ...vias])
        setSelectedIds(vias.map(v => v.id))
      }
      // reset
      viaDrawRef.current = { drawing: false }
      setViaPreview(null)
    }

    if (panRef.current.dragging) {
      panRef.current.dragging = false
      setMiddlePanning(false)
    }
    if (dragMoveRef.current.dragging) {
      // Select mode: just does marquee selection, doesn't create print area
      // Print area is created only via print tool (tool === 'print')
      dragMoveRef.current.dragging = false
      dragMoveRef.current.id = undefined
      // clear any marquee state when mouse is released
      delete (dragMoveRef.current as any).marquee
      delete (dragMoveRef.current as any).pointerCurrentX
      delete (dragMoveRef.current as any).pointerCurrentY
      delete (dragMoveRef.current as any).marqueeShift
    }
  }

  // Wheel to zoom
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault()
    const delta = -e.deltaY
    const factor = delta > 0 ? 1.08 : 0.92
    viewRef.current.k *= factor
    // clamp � allow much deeper zoom-in and finer zoom-out so user can reach nm scale
    viewRef.current.k = Math.max(1e-4, Math.min(1000, viewRef.current.k))
    requestUpdate()
    setViewTick(v => v + 1)
  }

  // --- Right-panel resizer handlers (drag left edge of right panel) ---
  const startRightPanelResize = (e: React.MouseEvent) => {
    e.preventDefault()
    rightResizerRef.current = { resizing: true, startX: e.clientX, startWidth: rightPanelWidth }
    window.addEventListener('mousemove', onRightPanelResizerMove)
    window.addEventListener('mouseup', stopRightPanelResize)
  }

  // left panel resize handlers
  const startLeftPanelResize = (e: React.MouseEvent) => {
    e.preventDefault()
    leftResizerRef.current = { resizing: true, startX: e.clientX, startWidth: leftPanelWidth }
    window.addEventListener('mousemove', onLeftPanelResizerMove)
    window.addEventListener('mouseup', stopLeftPanelResize)
  }

  const onLeftPanelResizerMove = (ev: MouseEvent) => {
    if (!leftResizerRef.current.resizing) return
    const dx = ev.clientX - leftResizerRef.current.startX // moving right increases width
    const newW = Math.max(120, Math.min(window.innerWidth - 160, Math.round(leftResizerRef.current.startWidth + dx)))
    setLeftPanelWidth(newW)
  }

  const stopLeftPanelResize = () => {
    leftResizerRef.current.resizing = false
    window.removeEventListener('mousemove', onLeftPanelResizerMove)
    window.removeEventListener('mouseup', stopLeftPanelResize)
  }

  const onRightPanelResizerMove = (ev: MouseEvent) => {
    if (!rightResizerRef.current.resizing) return
    const dx = rightResizerRef.current.startX - ev.clientX // move left -> increase width
    const newW = Math.max(120, Math.min(window.innerWidth - 160, Math.round(rightResizerRef.current.startWidth + dx)))
    setRightPanelWidth(newW)
  }

  const stopRightPanelResize = () => {
    rightResizerRef.current.resizing = false
    window.removeEventListener('mousemove', onRightPanelResizerMove)
    window.removeEventListener('mouseup', stopRightPanelResize)
  }

  // cleanup on unmount
  React.useEffect(() => {
    return () => {
      stopRightPanelResize()
      stopLeftPanelResize()
    }
  }, [])

  // --- scale / formatting helpers ---
  const niceNumber = (x: number) => {
    if (!isFinite(x) || x <= 0) return 1
    const exp = Math.floor(Math.log10(x))
    const frac = x / Math.pow(10, exp)
    let niceFrac = 1
    if (frac < 1.5) niceFrac = 1
    else if (frac < 3) niceFrac = 2
    else if (frac < 7) niceFrac = 5
    else niceFrac = 10
    return niceFrac * Math.pow(10, exp)
  }

  const formatPretty = (v: number) => {
    if (!isFinite(v)) return '0'
    const abs = Math.abs(v)
    if (abs >= 1000) return Math.round(v).toLocaleString()
    if (abs >= 1) return (Math.round(v * 100) / 100).toString()
    if (abs >= 0.001) return (Math.round(v * 10000) / 10000).toString()
    return v.toExponential(2)
  }

  // human-friendly zoom label (more precision when <100%)
  const formatZoom = () => {
    const k = viewRef.current.k
    if (!isFinite(k)) return '100%'
    if (k >= 1) return `${Math.round(k * 100).toLocaleString()}%`
    return `${(k * 100).toFixed(1)}%`
  }

  // ---------- helpers for SVG export ----------
  // compute bounding box of shapes, optionally filtering by layer and/or state
  const computeOverallBBox = (layerId?: string, stateId?: string, layerFilter?: string[]) => {
    // if a print area has been defined, always use that box
    if (printArea) {
      return {
        minX: printArea.x,
        minY: printArea.y,
        maxX: printArea.x + printArea.w,
        maxY: printArea.y + printArea.h,
        w: printArea.w,
        h: printArea.h
      }
    }
    if (!shapes || shapes.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0, w: 0, h: 0 }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    shapes.forEach(s => {
      // layer filter excludes shapes entirely
      if (layerFilter && layerFilter.length) {
        if (s.type === 'via') {
          const v = s as ViaShape
          if (!layerFilter.includes(v.topLayer) && !layerFilter.includes(v.bottomLayer)) return
        } else {
          if (s.layer && !layerFilter.includes(s.layer)) return
        }
      }
      if (layerId && s.layer !== layerId) return
      // include wires in bounding box no matter what state filter is
      if (s.type !== 'wire' && stateId && s.stateId !== stateId) return
      if (s.type === 'rect' || s.type === 'via' || s.type === 'text' || s.type === 'image') {
        minX = Math.min(minX, s.x!) // eslint-disable-line @typescript-eslint/no-non-null-assertion
        minY = Math.min(minY, s.y!) // eslint-disable-line @typescript-eslint/no-non-null-assertion
        maxX = Math.max(maxX, s.x! + s.w!) // eslint-disable-line @typescript-eslint/no-non-null-assertion
        maxY = Math.max(maxY, s.y! + s.h!) // eslint-disable-line @typescript-eslint/no-non-null-assertion
      } else if (s.type === 'wire') {
        s.points.forEach(p => {
          minX = Math.min(minX, p.x)
          minY = Math.min(minY, p.y)
          maxX = Math.max(maxX, p.x)
          maxY = Math.max(maxY, p.y)
        })
      }
    })
    return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY }
  }

  const downloadString = (str: string, filename: string) => {
    const blob = new Blob([str], { type: 'image/svg+xml' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const generateSVGForLayer = (layerId: string | undefined, bbox: ReturnType<typeof computeOverallBBox>, scale: number, stateId?: string, layerFilter?: string[]) => {
    // convert user-space dimensions to "design grid units" (1 grid step = 1 DU)
    const userPerGrid = gridStepPx // when k=1 this is stepSvg; using constant simplifies export
    const designW = bbox.w / userPerGrid
    const designH = bbox.h / userPerGrid
    const wOut = designW * scale
    const hOut = designH * scale
    let content = ''
    let shapesToRender = shapes
    if (layerFilter && layerFilter.length) {
      shapesToRender = shapes.filter(s => {
        if (s.type === 'via') {
          const v = s as ViaShape
          return layerFilter.includes(v.topLayer) || layerFilter.includes(v.bottomLayer)
        }
        return s.layer && layerFilter.includes(s.layer)
      })
    }
    shapesToRender.forEach(s => {
      if (layerId && s.layer !== layerId) return
      // wires don�t belong to a material state; always render them
      if (s.type !== 'wire' && stateId && s.stateId !== stateId) return
      if (s.type === 'rect' || s.type === 'via' || s.type === 'text' || s.type === 'image') {
        const x = (s.x! - bbox.minX) / userPerGrid * scale
        const y = (s.y! - bbox.minY) / userPerGrid * scale
        const w = (s.w! || 0) / userPerGrid * scale
        const h = (s.h! || 0) / userPerGrid * scale
        const op = s.opacity != null ? s.opacity : 1
        if (s.type === 'rect') {
          content += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${s.fill || 'none'}" stroke="${s.fill || 'black'}" opacity="${op}" />\n`
        } else if (s.type === 'via') {
          const r = w / 2
          content += `<circle cx="${x + r}" cy="${y + r}" r="${r}" fill="${s.fill || 'none'}" stroke="${s.fill || 'black'}" opacity="${op}" />\n`
        } else if (s.type === 'text') {
          const t = s as TextShape
          const fontSize = t.fontSize / userPerGrid * scale
          const fillColor = t.fill || '#000'
          content += `<text x="${x}" y="${y + fontSize}" font-size="${fontSize}" font-family="${t.fontFamily}" fill="${fillColor}" opacity="${op}">${t.text}</text>\n`
        } else if (s.type === 'image') {
          const img = s as ImageShape
          if (img.src.startsWith('data:application/pdf')) {
            // placeholder rectangle with PDF label
            content += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#eeeeee" stroke="#999999" />\n`
            content += `<text x="${x + 4}" y="${y + 14}" font-size="12" fill="#333">PDF</text>\n`
          } else {
            content += `<image x="${x}" y="${y}" width="${w}" height="${h}" href="${img.src}" opacity="${op}" />\n`
          }
        }
      } else if (s.type === 'wire') {
        if (s.points && s.points.length > 1) {
          // build a simplified point list: drop duplicates and colinear
          // intermediate points to avoid tiny wiggles that look broken in
          // exported SVGs.
          const simplifyPoints = (pts: {x:number,y:number}[]) => {
            if (pts.length <= 2) return pts.slice()
            const out: {x:number,y:number}[] = [pts[0]]
            for (let i = 1; i < pts.length; i++) {
              const curr = pts[i]
              const prev = out[out.length - 1]
              // skip exact duplicates
              if (curr.x === prev.x && curr.y === prev.y) continue
              if (out.length >= 2) {
                const prev2 = out[out.length - 2]
                // check colinearity: (prev - prev2) x (curr - prev) == 0
                const cross = (prev.x - prev2.x) * (curr.y - prev.y) - (prev.y - prev2.y) * (curr.x - prev.x)
                if (Math.abs(cross) < 1e-6) {
                  // replace prev with curr (keep direction)
                  out[out.length - 1] = curr
                  continue
                }
              }
              out.push(curr)
            }
            return out
          }
          const rawPts = simplifyPoints(s.points.map(p => ({ x: Math.round(p.x*1e6)/1e6, y: Math.round(p.y*1e6)/1e6 })))
          const pts = rawPts.map(p => `${(p.x - bbox.minX) / userPerGrid * scale},${(p.y - bbox.minY) / userPerGrid * scale}`).join(' ')
          const lineWidth = ((s as WireShape).width || 1) * scale
          content += `<polyline points="${pts}" stroke="${s.fill || 'black'}" fill="none" stroke-width="${Math.max(1, lineWidth)}" />\n`
        }
      }
    })
    const unitLabel = svgExportUnit
    if (svgExportShowBorder) {
      content += `<rect x="0" y="0" width="${wOut}" height="${hOut}" fill="none" stroke="red" stroke-width="${Math.max(1, scale)}" />\n`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${wOut}${unitLabel}" height="${hOut}${unitLabel}" viewBox="0 0 ${wOut} ${hOut}">\n${content}</svg>`
  }

  const exportSVG = () => {
    if (!printArea) {
      alert('Please draw a print area before exporting. Use the ?? Print tool to define the box.');
      return
    }
    if (exportLayerFilter.length === 0) {
      alert('Please select at least one layer to include in export.');
      return
    }
    const scale = svgExportScale
    // determine all layer/state combinations to export
    let combos: Array<{ layerId?: string; stateId?: string }> = []
    if (svgExportPerLayer) {
      const set = new Set<string>()
      shapes.forEach(s => {
        // respect layer filter
        if (exportLayerFilter.length && !(s.layer && exportLayerFilter.includes(s.layer))) {
          if (s.type === 'via') {
            const v = s as ViaShape
            if (!exportLayerFilter.includes(v.topLayer) && !exportLayerFilter.includes(v.bottomLayer)) return
          } else {
            return
          }
        }
        const key = `${s.layer || ''}||${s.stateId || ''}`
        set.add(key)
      })
      combos = Array.from(set).map(k => {
        const [l, sid] = k.split('||')
        return { layerId: l || undefined, stateId: sid || undefined }
      })
    } else {
      combos = [{ layerId: undefined, stateId: undefined }]
    }
    // ask user for a filename prefix so exports are identifiable
    const defaultName = 'layout'
    const baseName = prompt('Base filename for SVG export', defaultName)?.trim().replace(/\s+/g, '_') || defaultName
    combos.forEach(c => {
      const bbox = computeOverallBBox(c.layerId, c.stateId)
      const svgStr = generateSVGForLayer(c.layerId, bbox, scale, c.stateId)
      let suff = ''
      if (c.layerId) suff += `_${c.layerId}`
      if (c.stateId) suff += `_${c.stateId}`
      downloadString(svgStr, `${baseName}${suff}.svg`)
    })
    setShowSvgExport(false)
  }

  // preview content used in export dialog (shows combined view)
  const exportPreviewSvg = showSvgExport && printArea ? generateSVGForLayer(undefined, computeOverallBBox(undefined, undefined, exportLayerFilter), svgExportScale, undefined, exportLayerFilter) : ''

  // which layer/state combinations would be produced by export
  const exportCombos = React.useMemo(() => {
    if (!svgExportPerLayer) return [{ layerId: undefined, stateId: undefined }]
    const set = new Set<string>()
    shapes.forEach(s => {
      const key = `${s.layer || ''}||${s.stateId || ''}`
      set.add(key)
    })
    return Array.from(set).map(k => {
      const [l, sid] = k.split('||')
      return { layerId: l || undefined, stateId: sid || undefined }
    })
  }, [svgExportPerLayer, shapes])

  // pick a human-friendly display unit given meters
  const chooseDisplayUnitFromMeters = (meters: number) => {
    const a = Math.abs(meters)
    if (!isFinite(a)) return 'm'
    if (a >= 1) return 'm'
    if (a >= 1e-3) return 'mm'
    if (a >= 1e-6) return '�m'
    return 'nm'
  }

  // convert a numeric value expressed in `fromUnit` into a display string using the best unit
  // if `forceUnit` is provided (m|mm|�m|nm), the result will be expressed in that unit
  const formatNumberWithBestUnit = (valueInFromUnit: number, fromUnit: string, forceUnit?: 'm'|'mm'|'�m'|'nm'|'auto') => {
    const meters = (valueInFromUnit || 0) * (unitToMeters[fromUnit] || 1)
    let chosen = 'auto'
    if (forceUnit && forceUnit !== 'auto') chosen = forceUnit
    const dispUnit = chosen === 'auto' ? chooseDisplayUnitFromMeters(meters) : chosen
    const dispVal = meters / (unitToMeters[dispUnit] || 1)
    return { value: dispVal, unit: dispUnit, text: `${formatPretty(dispVal)} ${dispUnit}` }
  }

  // returns {pxWidth, labelValue} in currently selected unit
  const computeScaleBar = () => {
    // px-per-unit (unit = selected gridSizeUnit)
    const safeGridSize = Math.max(1e-12, gridSizeValue)
    const pxPerUnit = gridStepPx / safeGridSize
    // use exact zoom factor here so small/large zooms are reflected correctly
    const pxPerUnitZoomed = pxPerUnit * viewRef.current.k

    // desired pixel width for bar
    const targetPx = 120
    const approxUnits = targetPx / pxPerUnitZoomed
    const niceUnits = Math.max(1e-12, niceNumber(approxUnits))
    const widthPx = Math.max(8, niceUnits * pxPerUnitZoomed)
    return { pxWidth: widthPx, labelUnits: niceUnits }
  }

  const getViewportPhysicalSize = () => {
    const svg = svgRef.current
    if (!svg) return { w: 0, h: 0 }
    const viewW = (svg.clientWidth || 0) / Math.max(1, viewRef.current.k)
    const viewH = (svg.clientHeight || 0) / Math.max(1, viewRef.current.k)
    // units per px = gridSizeValue / gridStepPx
    const unitsPerPx = gridSizeValue / Math.max(1e-12, gridStepPx)
    const wUnits = viewW * unitsPerPx
    const hUnits = viewH * unitsPerPx
    return { w: wUnits, h: hUnits }
  }

  // --- Selection helpers for Side-view & 3D preview ---
  const getSelectionShapes = React.useCallback(() => shapes.filter(s => selectedIds.includes(s.id)), [shapes, selectedIds])

  const bboxMemo = React.useMemo(() => {
    const sel = getSelectionShapes()
    if (!sel.length) return null
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    sel.forEach(s => {
      if (s.type === 'rect') {
        minX = Math.min(minX, s.x)
        minY = Math.min(minY, s.y)
        maxX = Math.max(maxX, s.x + s.w)
        maxY = Math.max(maxY, s.y + s.h)
      } else {
        minX = Math.min(minX, s.x)
        minY = Math.min(minY, s.y)
        maxX = Math.max(maxX, s.x + s.w)
        maxY = Math.max(maxY, s.y + s.h)
      }
    })
    return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY }
  }, [shapes, selectedIds])

  const getSelectionBBox = () => bboxMemo

  // helpers for new layer-state model
  const getLayerById = (id?: string) => layersMeta.find(l => l.id === id)
  const getLayerActiveState = (layerId?: string) => {
    const layer = getLayerById(layerId)
    if (!layer || !Array.isArray(layer.states) || !layer.states.length) return undefined
    return layer.states.find(s => s.id === layer.activeStateId) || layer.states[0]
  }
  const getLayerStateById = (layerId: string | undefined, stateId?: string) => {
    const layer = getLayerById(layerId)
    if (!layer) return undefined
    return layer.states.find(s => s.id === stateId) || undefined
  }
  const getLayerActiveColor = (layerId?: string) => getLayerActiveState(layerId)?.color || '#9ca3ff'

  // On first non-empty project load, prompt to assign missing material->state mappings
  React.useEffect(() => {
    if (initialUnassignedPromptShown.current) return
    if (!shapes || shapes.length === 0) return
    initialUnassignedPromptShown.current = true
    const list: Array<{ layerId: string; stateId: string; layerName?: string; stateName?: string }> = []
    layersMeta.forEach(l => {
      l.states.forEach(s => {
        if (!s.materialId) list.push({ layerId: l.id, stateId: s.id, layerName: l.name, stateName: s.name })
      })
    })
    if (list.length) setUnassignedStatesPrompt(list)
  }, [layersMeta, shapes])

  const addLayerState = (layerId: string, opts?: { name?: string; color?: string; materialId?: string }) => {
    pushHistory()
    setLayersMeta(prev => prev.map(l => {
      if (l.id !== layerId) return l
      // If color explicitly provided, use it; otherwise use next palette color
      let newColor = opts?.color
      if (!newColor) {
        const existingColors = l.states.map(s => s.color)
        newColor = getNextStateColor(existingColors, l.states.length)
      }
      const id = `${l.id}-s${Date.now()}`
      const name = opts?.name || (opts?.materialId ? `${opts.materialId}` : `state ${l.states.length + 1}`)
      return { ...l, states: [...l.states, { id, name, color: newColor, materialId: opts?.materialId }], activeStateId: id }
    }))
  }

  const removeLayerState = (layerId: string, stateId: string) => {
    const layer = getLayerById(layerId)
    if (!layer) return
    if (layer.states.length <= 1) return alert('Layer harus memiliki minimal 1 state')
    pushHistory()
    setLayersMeta(prev => prev.map(l => {
      if (l.id !== layerId) return l
      const nextStates = l.states.filter(s => s.id !== stateId)
      const newActive = l.activeStateId === stateId ? nextStates[0].id : l.activeStateId
      return { ...l, states: nextStates, activeStateId: newActive }
    }))
    // reassign shapes that referenced the removed state to the layer default
    const newDefault = getLayerActiveState(layerId)?.id
    setShapes(prev => prev.map(sh => ((sh as any).stateId === stateId) ? ({ ...sh, stateId: newDefault }) : sh))
  }

  const setLayerActiveState = (layerId: string, stateId: string) => { pushHistory(); setLayersMeta(prev => prev.map(l => l.id === layerId ? { ...l, activeStateId: stateId } : l)) }
  const updateLayerStateColor = (layerId: string, stateId: string, color: string) => { pushHistory(); setLayersMeta(prev => prev.map(l => l.id === layerId ? { ...l, states: l.states.map(s => s.id === stateId ? { ...s, color } : s) } : l)) }
  const renameLayerState = (layerId: string, stateId: string, name: string) => { pushHistory(); setLayersMeta(prev => prev.map(l => l.id === layerId ? { ...l, states: l.states.map(s => s.id === stateId ? { ...s, name } : s) } : l)) }

  // determine if a layer contains any selected geometry
  const selectedLayersSet = () => {
    const set = new Set<string>()
    getSelectionShapes().forEach(s => { if (s.type === 'rect') set.add((s as RectShape).layer); else { set.add((s as ViaShape).topLayer); set.add((s as ViaShape).bottomLayer) } })
    return set
  }

  // pattern size in SVG user units so `Pixels / grid` remains screen-pixel based
  const patternSize = Math.max(0.5, gridStepPx / Math.max(1e-12, viewRef.current.k))

  // Simple render transform
  const requestUpdate = () => {
    const group = document.getElementById('view-group')
    if (!group) return
    const { x, y, k } = viewRef.current
    group.setAttribute('transform', `translate(${x}, ${y}) scale(${k})`)
  }

  // Keyboard shortcuts (undo/redo, group/ungroup)
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const meta = e.ctrlKey || e.metaKey
      if (meta) {
        const k = e.key.toLowerCase()
        if (k === 'z') {
          if (e.shiftKey) redo()
          else undo()
          e.preventDefault()
        } else if (k === 'y') {
          redo()
          e.preventDefault()
        } else if (k === 'g') {
          if (selectedIds.length >= 2) {
            groupSelected()
            e.preventDefault()
          }
        } else if (k === 'u') {
          ungroupSelected()
          e.preventDefault()
        }
      } else {
        // tool shortcuts
        switch (e.key.toLowerCase()) {
          case 's': setTool('select'); break
          case 'r': setTool('rect'); break
          case 'a': setTool('print'); break // draw print/export area
          case 'v': setTool('via'); break
          case 'w': setTool('wire'); break
          case 'p': setTool('pan'); break
          case 'm': setTool('macro'); break
        }
        // cancel in-progress drawing
        if (e.key === 'Escape') {
          if (currentWire) { setCurrentWire(null); e.preventDefault() }
          if (currentRect) { setCurrentRect(null); e.preventDefault() }
        }
        if (e.key === 'Enter') {
          if (currentWire) { finishWire(); e.preventDefault() }
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedIds, currentWire, currentRect])

  // if user switches tool while drawing a wire, finish it automatically
  React.useEffect(() => {
    if (tool !== 'wire' && currentWire) {
      finishWire()
    }
  }, [tool, currentWire])

  // Helper: whether a shape should be interactive for the current active `layer` or `activeLayers`
  const isShapeOnActiveLayer = (sh: Shape) => {
    if (!sh) return false
    if (activeLayers.length === 0) return false
    if (sh.type === 'rect') return activeLayers.includes((sh as RectShape).layer)
    const v = sh as ViaShape
    return activeLayers.includes(v.topLayer) || activeLayers.includes(v.bottomLayer)
  }

  // Shape interaction
  // Select / start-drag shapes (supports multi-select with Ctrl/Shift)
  // NOTE: allow selecting shapes even if the active tool isn't `select` so
  // users can click a shape immediately after drawing without switching tools.
  const onShapeMouseDown = (e: React.MouseEvent, id: string) => {
    // ignore right-click here; context menu handles selection
    if ((e as any).button === 2) {
      return
    }
    e.stopPropagation()
    const clickedShape = shapes.find((sh) => sh.id === id)
    // if the shape isn't on the active layer, auto-switch to its layer instead of
    // ignoring the click. this makes drag/selection intuitive for imported
    // designs or when user forgot to pick the right layer.
    if (clickedShape && !isShapeOnActiveLayer(clickedShape)) {
      let shapeLayer: string | undefined
      if (clickedShape.type === 'via') {
        shapeLayer = (clickedShape as ViaShape).topLayer
      } else if ((clickedShape as any).layer) {
        shapeLayer = (clickedShape as any).layer
      }
      if (shapeLayer) {
        setLayer(shapeLayer)
        setActiveLayers([shapeLayer])
      }
      // continue handling the click after switching layers
    }

    // if middle button pressed on a shape, start panning instead of selecting
    if ((e as any).button === 1) {
      panRef.current = { dragging: true, sx: e.clientX, sy: e.clientY }
      setMiddlePanning(true)
      return
    }

    // determine selection / move set
    let selectionAfterClick: string[] = []
    const already = selectedIds.includes(id)
    // if clicked shape belongs to a group, move the entire group (unless locked)
    if (clickedShape && clickedShape.groupId) {
      const g = groups.find((gg) => gg.id === clickedShape.groupId)
      if (g) {
        if (g.locked) {
          alert('This group is locked � unlock to move.')
          return
        }
        selectionAfterClick = g.memberIds.slice()
        setSelectedIds(selectionAfterClick)
      } else {
        selectionAfterClick = [id]
        setSelectedIds(selectionAfterClick)
      }
    } else if ((e.ctrlKey || e.shiftKey) && !((e.ctrlKey && already))) {
      // toggle selection when modifier is pressed, except when ctrl+already
      // selected: that combination is reserved for copy-on-drag
      selectionAfterClick = already ? selectedIds.filter(x => x !== id) : [...selectedIds, id]
      setSelectedIds(selectionAfterClick)
    } else {
      // single-select
      selectionAfterClick = [id]
      setSelectedIds(selectionAfterClick)
    }

    const p = toView(e.clientX, e.clientY)

    // prepare startPositions for all shapes that will move (respect group semantics)
    const startPositions: Record<string, { x: number; y: number; w?: number; h?: number }> = {}
    shapes.forEach((sh) => {
      if (selectionAfterClick.includes(sh.id)) startPositions[sh.id] = { x: sh.x, y: sh.y, w: (sh as any).w, h: (sh as any).h }
      // also, if one of the selected ids is in a group, include other group members
      else if (sh.groupId && selectionAfterClick.some(sel => groups.find(g => g.id === sh.groupId)?.memberIds.includes(sel))) {
        // include entire group when any member selected
        startPositions[sh.id] = { x: sh.x, y: sh.y, w: (sh as any).w, h: (sh as any).h }
        if (!selectionAfterClick.includes(sh.id)) selectionAfterClick.push(sh.id)
      }
    })

    // record history for the upcoming drag/move
    pushHistory()
    dragMoveRef.current = { dragging: true, pointerStartX: p.x, pointerStartY: p.y, startPositions, id, copyOnDrag: e.ctrlKey && already }
  }

  // Grouping utilities
  const groupSelected = () => {
    if (selectedIds.length < 2) return alert('Pilih minimal 2 objek untuk di-group')
    pushHistory()
    const gid = `g-${Date.now()}`
    setGroups((g) => [...g, { id: gid, memberIds: selectedIds.slice(), locked: false }])
    setShapes((s) => s.map(x => selectedIds.includes(x.id) ? { ...x, groupId: gid } : x))
    // keep selection
    setSelectedIds(selectedIds.slice())
  }

  const ungroupSelected = () => {
    const gid = Array.from(new Set(selectedIds.map(id => shapes.find(s => s.id === id)?.groupId).filter(Boolean as any)))[0]
    if (!gid) return alert('Tidak ada group terpilih')
    pushHistory()
    setGroups((g) => g.filter(x => x.id !== gid))
    setShapes((s) => s.map(x => x.groupId === gid ? { ...x, groupId: undefined } : x))
    setSelectedIds([])
  }

  const toggleLockGroupForSelected = () => {
    const gid = Array.from(new Set(selectedIds.map(id => shapes.find(s => s.id === id)?.groupId).filter(Boolean as any)))[0]
    if (!gid) return alert('No group selected')
    pushHistory()
    setGroups((gs) => gs.map(g => g.id === gid ? { ...g, locked: !g.locked } : g))
  }

  const onShapeContextMenu = (e: React.MouseEvent, id: string) => {
    e.preventDefault()
    e.stopPropagation()
    // if the clicked shape belongs to a group, select the whole group
    const sh = shapes.find(s => s.id === id)
    if (sh && sh.groupId) {
      const g = groups.find(gg => gg.id === sh.groupId)
      if (g) {
        setSelectedIds(g.memberIds.slice())
      } else if (!selectedIds.includes(id)) {
        setSelectedIds([id])
      }
    } else {
      if (!selectedIds.includes(id)) setSelectedIds([id])
    }
    setContextMenu({ visible: true, x: e.clientX, y: e.clientY, targetId: id })
  }

  // reordering selected shapes within drawing order
  const bringSelectionToFront = () => {
    if (!selectedIds.length) return
    pushHistory()
    setShapes(prev => {
      const selectedSet = new Set(selectedIds)
      const rest = prev.filter(s => !selectedSet.has(s.id))
      const selectedShapes = prev.filter(s => selectedSet.has(s.id))
      return [...rest, ...selectedShapes]
    })
  }

  const sendSelectionToBack = () => {
    if (!selectedIds.length) return
    pushHistory()
    setShapes(prev => {
      const selectedSet = new Set(selectedIds)
      const rest = prev.filter(s => !selectedSet.has(s.id))
      const selectedShapes = prev.filter(s => selectedSet.has(s.id))
      return [...selectedShapes, ...rest]
    })
  }

  // create a new layer and immediately open material picker for its state
  const createLayerAndPick = () => {
    const newId = addLayerMeta()
    setPickingMaterialForLayer(newId)
  }

  const assignBlockName = () => {
    if (!selectedIds.length) return
    const name = prompt('Enter block name')?.trim()
    if (!name) return
    pushHistory()
    setShapes(prev => prev.map(s => selectedIds.includes(s.id) ? { ...s, blockName: name } : s))
  }

  const assignLabel = () => {
    if (!selectedIds.length) return
    const name = prompt('Enter label for rect')?.trim()
    if (name === null) return
    pushHistory()
    setShapes(prev => prev.map(s => selectedIds.includes(s.id) && s.type === 'rect' ? { ...(s as RectShape), label: name || undefined } : s))
  }

  const saveSelectionAsComponent = () => {
    if (!selectedIds.length) return
    const name = prompt('Component name')?.trim()
    if (!name) return
    // if any selected shape belongs to a group, include all members of that group
    const selectedShapes = shapes.filter(s => selectedIds.includes(s.id))
    const groupIds = new Set<string>(selectedShapes.map(s => s.groupId).filter(Boolean) as string[])
    const compShapes = shapes.filter(s =>
      selectedIds.includes(s.id) || (s.groupId && groupIds.has(s.groupId))
    ).map(s => JSON.parse(JSON.stringify(s))) as Shape[]
    const id = `comp-${Date.now()}`
    pushHistory()
    setSavedGroups(prev => [...prev, { id, name, shapes: compShapes }])
  }

  const exportSavedGroup = (g: { id: string; name: string; shapes: Shape[] }) => {
    const name = g.name
    const stateForXslash = {
      nodes: [],
      edges: [],
      metadata: { ...DEFAULT_DESIGN_METADATA, name, shapes: g.shapes, layersMeta: [], groups: [] as any[], printArea: printArea || undefined, createdAt: Date.now(), updatedAt: Date.now() },
      zoom: 1,
      pan: { x: 0, y: 0 },
    }
    const txt = PersistenceManager.exportToXSLASH(stateForXslash)
    const blob = new Blob([txt], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${name}.xslash`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  const deleteSavedGroup = (id: string) => {
    setSavedGroups(prev => prev.filter(x => x.id !== id))
  }

  const exportBlock = () => {
    if (!selectedIds.length) return
    const name = prompt('Filename for block export', 'block')?.trim() || 'block'
    const blockShapes = shapes.filter(s => selectedIds.includes(s.id))
    const stateForXslash = {
      nodes: [],
      edges: [],
      metadata: { ...DEFAULT_DESIGN_METADATA, name, shapes: blockShapes, layersMeta: [], groups: [] as any[], printArea: printArea || undefined, createdAt: Date.now(), updatedAt: Date.now() },
      zoom: 1,
      pan: { x: 0, y: 0 },
    }
    const txt = PersistenceManager.exportToXSLASH(stateForXslash)
    const blob = new Blob([txt], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${name}.xslash`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  // Start a resize operation (single-shape or selection bbox)
  const startResize = (e: React.MouseEvent, handle: 'n'|'s'|'e'|'w'|'ne'|'nw'|'se'|'sw', targetShapeId?: string) => {
    e.preventDefault()
    e.stopPropagation()
    const p = toView(e.clientX, e.clientY)
    const selShapes = getSelectionShapes()
    if (!selShapes.length) return

    // ctrl+drag on border should duplicate group instead of resizing
    if (e.ctrlKey) {
      // start a copy-drag of the current selection
      pushHistory()
      const startPositions: Record<string, { x: number; y: number; w?: number; h?: number }> = {}
      selShapes.forEach(sh => {
        startPositions[sh.id] = { x: sh.x, y: sh.y, w: (sh as any).w, h: (sh as any).h }
      })
      dragMoveRef.current = { dragging: true, pointerStartX: p.x, pointerStartY: p.y, startPositions, id: selShapes[0]?.id, copyOnDrag: true }
      return
    }

    // prevent resizing if selection belongs to a locked group
    const selGroupId = Array.from(new Set(selShapes.map(s => (s as any).groupId).filter(Boolean as any)))[0]
    if (selGroupId) {
      const lockedGroup = groups.find(g => g.id === selGroupId)
      if (lockedGroup?.locked) return alert('This group is locked � unlock to resize.')
    }
    pushHistory()

    // single-shape resize
    if (targetShapeId && selShapes.length === 1) {
      const sh = selShapes[0] as any
      // only shapes with numeric w/h can be resized
      if (typeof sh.w === 'number' && typeof sh.h === 'number') {
        dragMoveRef.current = { dragging: true, pointerStartX: p.x, pointerStartY: p.y, resizeHandle: handle, resizeStart: { shape: { x: sh.x, y: sh.y, w: sh.w, h: sh.h, id: sh.id } } }
        return
      }
    }

    // group / multi-shape resize � capture selection bbox + per-shape starting geometry
    const bbox = getSelectionBBox()
    if (!bbox) return
    const starts: Record<string, { x: number; y: number; w?: number; h?: number }> = {}
    selShapes.forEach(s => { starts[s.id] = { x: s.x, y: s.y, w: (s as any).w, h: (s as any).h } })
    dragMoveRef.current = { dragging: true, pointerStartX: p.x, pointerStartY: p.y, resizeHandle: handle, resizeStart: { bbox, shape: { x: 0, y: 0, w: 0, h: 0, id: '' } }, startPositions: starts }
  }

  const closeContextMenu = () => setContextMenu({ visible: false, x: 0, y: 0 })

  const openViaLayerConfig = () => {
    if (!contextMenu.targetId) return
    const via = shapes.find(s => s.id === contextMenu.targetId && s.type === 'via') as ViaShape | undefined
    if (!via) return
    // Initialize with current layers
    const currentLayers = [via.topLayer, via.bottomLayer].filter((l, i, a) => a.indexOf(l) === i)
    setViaLayerConfigDialog({ viaId: via.id, selectedLayers: currentLayers })
    closeContextMenu()
  }

  const saveViaLayerConfig = () => {
    if (!viaLayerConfigDialog) return
    const { viaId, selectedLayers } = viaLayerConfigDialog
    if (selectedLayers.length < 2) {
      alert('Please select at least 2 layers to connect')
      return
    }
    // Update via to connect all selected layers (stored as array or keep top/bottom for compatibility)
    pushHistory()
    setShapes(prev => prev.map(s => {
      if (s.id !== viaId || s.type !== 'via') return s
      const v = s as ViaShape
      return { ...v, topLayer: selectedLayers[0], bottomLayer: selectedLayers[selectedLayers.length - 1] }
    }))
    setViaLayerConfigDialog(null)
  }

  const clearCanvas = () => {
    pushHistory()
    setShapes([])
    setSelectedIds([])
    setGroups([])
    setPrintArea(null)
    // also clear current panel store
    setPanels(prev => prev.map((p,i) => i === currentPanelIndex ? {
      ...p,
      shapes: [],
      groups: [],
      selectedIds: [],
      printArea: null
    } : p))
  }

  const clearPrintArea = () => {
    setPrintArea(null)
  }

  const setPrintAreaFromSelection = () => {
    const bbox = getSelectionBBox()
    if (!bbox) {
      alert('No shapes selected to define print area from.');
      return
    }
    setPrintArea({ x: bbox.minX, y: bbox.minY, w: bbox.w, h: bbox.h })
    alert('Print area set from current selection.')
  }

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // Export PCB layout as XSLASH (embed shapes into metadata.shapes)
  const exportJSON = () => {
    const stateForXslash = {
      nodes: [],
      edges: [],
      metadata: { ...DEFAULT_DESIGN_METADATA, name: 'chip-layout', shapes, layersMeta, groups, printArea: printArea || undefined, createdAt: Date.now(), updatedAt: Date.now() },
      zoom: 1,
      pan: { x: 0, y: 0 },
    }

    const txt = PersistenceManager.exportToXSLASH(stateForXslash)

    // prefer using app PersistenceManager if available, otherwise fallback to a basic text wrapper
    const blob = new Blob([txt], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${stateForXslash.metadata.name || 'chip-layout'}.xslash`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  const importFromFile = (file: File | null) => {
    if (!file) return
    pushHistory()
    const reader = new FileReader()
    reader.onload = (ev) => {
      try {
        const raw = String(ev.target?.result || '')

        // support .xslash (text-based XSLASH format) � parse via PersistenceManager
        if (file.name.toLowerCase().endsWith('.xslash')) {
          const loaded = PersistenceManager.importFromXSLASH(raw)

          if (loaded) {
          // If file contains PCB `metadata.shapes`, merge with existing shapes.
          if (loaded.metadata && (loaded.metadata as any).shapes) {
            const importedShapes = (loaded.metadata as any).shapes as any[]
            const existingIds = new Set(shapes.map(s => s.id))
            const idMap: Record<string, string> = {}
            
            // Fix ID conflicts by remapping imported shape IDs
            const mergedShapes = importedShapes.map(s => {
              let newId = s.id
              if (existingIds.has(newId)) {
                newId = `${s.id}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
              }
              idMap[s.id] = newId
              existingIds.add(newId)
              return { ...s, id: newId }
            })
            
            // Create a group for all imported shapes if they don't have groups
            const gid = `g-${Date.now()}`
            const groupedShapes = mergedShapes.map(s => ({ ...s, groupId: gid }))
            setShapes(prev => [...prev, ...groupedShapes])
            
            // Merge groups and apply ID remap
            const importedGroups = ((loaded.metadata as any).groups || []) as any[]
            const remappedGroups = importedGroups.map(g => ({
              ...g,
              id: `${g.id}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
              memberIds: (g.memberIds || []).map((mid: string) => idMap[mid] || mid)
            }))
            // Add the auto-created group plus any imported groups
            setGroups(prev => [...prev, { id: gid, memberIds: mergedShapes.map(s => s.id), locked: false }, ...remappedGroups])

            // Merge layersMeta (only add new layers)
            if (Array.isArray((loaded.metadata as any).layersMeta)) {
              const importedLayers = (loaded.metadata as any).layersMeta
              const existingLayerIds = new Set(layersMeta.map(l => l.id))
              
              const newLayers = importedLayers.filter((l: any) => !existingLayerIds.has(l.id)).map((l: any) => {
                if (Array.isArray(l.states) && l.states.length) {
                  return {
                    id: l.id,
                    name: l.name || l.id,
                    visible: l.visible !== false,
                    states: l.states.map((s: any) => ({
                      id: s.id || `${l.id}-s0`,
                      name: s.name || 'state',
                      color: s.color || '#9ca3ff',
                      materialId: s.materialId || undefined,
                    })),
                    activeStateId: l.activeStateId || (l.states[0] && l.states[0].id),
                  }
                }
                const cid = `${l.id}-s0`
                return {
                  id: l.id,
                  name: l.name || l.id,
                  visible: l.visible !== false,
                  states: [{ id: cid, name: 'default', color: '#9ca3ff' }],
                  activeStateId: cid,
                }
              })
              
              if (newLayers.length > 0) {
                setLayersMeta(prev => [...prev, ...newLayers])
              }
            }

            setSelectedIds(groupedShapes.map(s => s.id))
            alert(`✓ Merged ${mergedShapes.length} shapes with current design`)
          }
          // If file contains schematic `nodes`, auto-convert nodes ? PCB rect shapes.
          else if (Array.isArray(loaded.nodes) && loaded.nodes.length) {
            const nodeCount = loaded.nodes.length
            const W = 80
            const H = 40
            let defaultLayer = layersMeta[0]?.id || ''
            if (!defaultLayer) {
              defaultLayer = addLayerMeta()
            }
            const defaultStateId = layersMeta.find(l => l.id === defaultLayer)?.activeStateId
            const existingIds = new Set(shapes.map(s => s.id))
            const gid = `g-${Date.now()}`
            const conv = loaded.nodes.map((n: any) => {
              let newId = n.id
              if (existingIds.has(newId)) {
                newId = `${n.id}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
              }
              existingIds.add(newId)
              return {
                id: newId,
                type: 'rect' as const,
                x: Math.round((n.position?.x || 0) - W / 2),
                y: Math.round((n.position?.y || 0) - H / 2),
                w: W,
                h: H,
                layer: defaultLayer,
                thicknessMeters: 0.001,
                stateId: defaultStateId,
                groupId: gid,
              }
            })
            setShapes(prev => [...prev, ...conv])
            setGroups(prev => [...prev, { id: gid, memberIds: conv.map(s => s.id), locked: false }])
            setSelectedIds(conv.map(s => s.id))
            alert(`✓ Merged ${nodeCount} schematic nodes (converted to PCB shapes)`)
          } else {
            // fallback: look for @shapes JSON in file
            const m = raw.match(/@shapes\s+(\{.*\})/s)
            if (m) {
              try {
                const fallbackShapes = JSON.parse(m[1])
                if (Array.isArray(fallbackShapes) && fallbackShapes.length > 0) {
                  setShapes(prev => [...prev, ...fallbackShapes])
                }
              } catch (e) { /* ignore */ }
            }
          }
        }
        return
        }

        // default: JSON file (legacy)
        const json = JSON.parse(raw)
        let loadedShapes: any[] = Array.isArray(json.shapes) ? json.shapes : []

        // Merge layersMeta (only add new layers that don't already exist)
        if (Array.isArray(json.layersMeta)) {
          const existingLayerIds = new Set(layersMeta.map(l => l.id))
          const newLayers = json.layersMeta.filter((l: any) => !existingLayerIds.has(l.id)).map((l: any) => {
            if (Array.isArray(l.states) && l.states.length) {
              return { id: l.id, name: l.name || l.id, visible: l.visible !== false, states: l.states.map((s: any) => ({ id: s.id || `${l.id}-s0`, name: s.name || 'state', color: s.color || '#9ca3ff', materialId: s.materialId || undefined })), activeStateId: l.activeStateId || (l.states[0] && l.states[0].id) }
            }
            const cid = `${l.id}-s0`
            return { id: l.id, name: l.name || l.id, visible: l.visible !== false, states: [{ id: cid, name: 'default', color: l.color || '#9ca3ff' }], activeStateId: cid }
          })
          if (newLayers.length > 0) {
            setLayersMeta(prev => [...prev, ...newLayers])
          }
        } else {
          // if file did not include layersMeta, derive layers from shapes
          const ids = Array.from(new Set(loadedShapes.map(s => String(s.layer)).filter(Boolean))) as string[]
          if (ids.length) {
            const existingLayerIds = new Set(layersMeta.map(l => l.id))
            const newLayerIds = ids.filter(id => !existingLayerIds.has(id))
            if (newLayerIds.length) {
              const derived = newLayerIds.map(id => {
                const sid = `${id}-s0`
                return { id, name: id, visible: true, states: [{ id: sid, name: 'default', color: '#9ca3ff' }], activeStateId: sid }
              })
              setLayersMeta(prev => [...prev, ...derived])
            }
          }
        }

        // Fix ID conflicts
        const existingIds = new Set(shapes.map(s => s.id))
        const idMap: Record<string, string> = {}
        const gid = `g-${Date.now()}`
        loadedShapes = loadedShapes.map(s => {
          let newId = s.id
          if (existingIds.has(newId)) {
            newId = `${s.id}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
          }
          idMap[s.id] = newId
          existingIds.add(newId)
          return { ...s, id: newId, groupId: gid }
        })

        // Merge groups and apply ID remap
        const remappedGroups = (json.groups as any[] || []).map(g => ({
          ...g,
          id: `${g.id}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          memberIds: (g.memberIds || []).map((mid: string) => idMap[mid] || mid)
        }))
        setGroups(prev => [...prev, { id: gid, memberIds: loadedShapes.map(s => s.id), locked: false }, ...remappedGroups])

        // Merge shapes
        setShapes(prev => [...prev, ...loadedShapes])
        setSelectedIds(loadedShapes.map(s => s.id))
        alert(`✓ Merged ${loadedShapes.length} shapes with current design`)
      } catch (err) {
        alert('Invalid JSON file')
      }
    }
    reader.readAsText(file)
  }

  const loadExample = async () => {
    try {
      pushHistory()
      const resp = await fetch('/examples/draw_chip_macro_layout.json')
      if (!resp.ok) throw new Error('not found')
      const json = await resp.json()
      if (json.layersMeta && Array.isArray(json.layersMeta)) {
        setLayersMeta(json.layersMeta.map((l: any) => {
          if (Array.isArray(l.states) && l.states.length) {
            return { id: l.id, name: l.name || l.id, visible: l.visible !== false, states: l.states.map((s: any) => ({ id: s.id || `${l.id}-s0`, name: s.name || 'state', color: s.color || '#9ca3ff', materialId: s.materialId || undefined })), activeStateId: l.activeStateId || (l.states[0] && l.states[0].id) }
          }
          // backward-compat: single color -> convert to one default state
          const cid = `${l.id}-s0`
          return { id: l.id, name: l.name || l.id, visible: l.visible !== false, states: [{ id: cid, name: 'default', color: l.color || '#9ca3ff' }], activeStateId: cid }
        }))
        const exampleInitial = json.layersMeta?.[0]?.id || layersMeta[0]?.id || ''
        if (exampleInitial) {
          setLayer(exampleInitial)
          setActiveLayers([exampleInitial])
          if (!viaTopLayer) setViaTopLayer(exampleInitial)
          if (!viaBottomLayer) setViaBottomLayer(exampleInitial)
        }
      }
      if (json.groups && Array.isArray(json.groups)) {
        setGroups(json.groups)
        const shapesWithGroup = (json.shapes || []).map((s: any) => {
          const g = json.groups.find((gg: any) => Array.isArray(gg.memberIds) && gg.memberIds.includes(s.id))
          return g ? { ...s, groupId: g.id } : s
        })
        setShapes(shapesWithGroup)
      } else if (json.shapes) {
        setShapes(json.shapes)
      }
    } catch (err) {
      alert('Failed to load example: ' + String(err))
    }
  }

  // Precomputed inspector JSX (avoids inline IIFE inside JSX)
  const inspectorContent = (() => {
    if (selectedIds.length !== 1) return null
    const s = shapes.find(sh => sh.id === selectedIds[0]) as Shape | undefined
    if (!s) return null

    if (s.type === 'via') {
      const via = s as ViaShape
      return (
        <div style={{ marginTop: 8, padding: 8, background: '#fff', borderRadius: 8 }}>
          <div style={{ fontSize: 12, marginBottom: 6 }}>Via properties</div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, color: '#6b7280' }}>Top</div>
              <select value={via.topLayer} onChange={(e) => { pushHistory(); setShapes(prev => prev.map(p => p.id === via.id && p.type === 'via' ? { ...(p as ViaShape), topLayer: e.target.value } : p)) }} style={{ width: '100%', padding: 6 }}>
                {layersMeta.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, color: '#6b7280' }}>Bottom</div>
              <select value={via.bottomLayer} onChange={(e) => { pushHistory(); setShapes(prev => prev.map(p => p.id === via.id && p.type === 'via' ? { ...(p as ViaShape), bottomLayer: e.target.value } : p)) }} style={{ width: '100%', padding: 6 }}>
                {layersMeta.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
            <div style={{ fontSize: 11, color: '#6b7280' }}>State</div>
            <select value={via.stateId || getLayerActiveState(via.topLayer)?.id} onChange={(e) => { pushHistory(); const sid = e.target.value; setShapes(prev => prev.map(p => p.id === via.id && p.type === 'via' ? { ...(p as ViaShape), stateId: sid, fill: undefined } : p)) }} style={{ padding: 6 }}>
              {(getLayerById(via.topLayer)?.states || []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <div style={{ fontSize: 11, color: '#9ca3af' }}>uses top-layer states</div>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 120px' }}>
              <div style={{ fontSize: 11, color: '#6b7280' }}>Diameter</div>
              <input type="number" min={1} value={via.w} onChange={(e) => setShapes(prev => prev.map(p => p.id === via.id && p.type === 'via' ? { ...(p as ViaShape), w: Math.max(1, Number(e.target.value) || 1), h: Math.max(1, Number(e.target.value) || 1) } : p))} onFocus={() => pushHistory()} style={{ width: '100%', padding: 6 }} />
            </div>
            <div style={{ flex: '1 1 120px' }}>
              <div style={{ fontSize: 11, color: '#6b7280' }}>Block name</div>
              <input type="text" value={via.blockName || ''} onChange={(e) => { pushHistory(); const name = e.target.value; setShapes(prev => prev.map(p => p.id === via.id && p.type === 'via' ? { ...(p as ViaShape), blockName: name || undefined } : p)) }} style={{ width: '100%', padding: 6 }} />
            </div>
            <div style={{ width: 96 }}>
              <div style={{ fontSize: 11, color: '#6b7280' }}>Group</div>
              <div style={{ padding: 6 }}>{via.groupId || '-'}</div>
            </div>
          </div>
        </div>
      )
    }

    if (s.type === 'wire') {
      const w = s as WireShape
      return (
        <div style={{ marginTop: 8, padding: 8, background: '#fff', borderRadius: 8 }}>
          <div style={{ fontSize: 12, marginBottom: 6 }}>Wire properties</div>
          <div style={{ display:'flex', gap:6, alignItems:'center', marginBottom:6 }}>
            <div style={{ fontSize:11, color:'#6b7280' }}>Width (grid units)</div>
            <input type="number" min={1} value={w.width||1} onChange={(e)=>{ pushHistory(); const v=Number(e.target.value)||1; setShapes(prev=>prev.map(p=>p.id===w.id&&p.type==='wire'?({...p as WireShape,width:v}):p)); }} style={{width:80,padding:6}} />
          </div>
          <div style={{ display:'flex', gap:6, alignItems:'center', marginBottom:6 }}>
            <div style={{ fontSize:11, color:'#6b7280' }}>State</div>
            <select value={w.stateId || getLayerActiveState(w.layer)?.id} onChange={(e)=>{ pushHistory(); const sid=e.target.value; setShapes(prev=>prev.map(p=>p.id===w.id&&p.type==='wire'?({...p as WireShape,stateId:sid}):p)); }} style={{padding:6}}>
              {(getLayerById(w.layer)?.states||[]).map(s=> <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <button onClick={()=>{ pushHistory(); setShapes(prev=>prev.map(p=>p.id===w.id&&p.type==='wire'?({...p as WireShape,stateId:undefined}):p)); }} style={{padding:'4px 8px',borderRadius:6}}>Use layer default</button>
          </div>
          <div style={{ display:'flex', gap:6, alignItems:'center' }}>
            <div style={{ fontSize:11, color:'#6b7280' }}>Opacity</div>
            <input type="number" min={0} max={1} step="0.05" value={w.opacity ?? 1} onChange={(e)=>{ const v=Math.min(1,Math.max(0,Number(e.target.value)||0)); pushHistory(); setShapes(prev=>prev.map(p=>p.id===w.id&&p.type==='wire'?({...p as WireShape,opacity:v}):p)); }} style={{width:80,padding:6}} />
          </div>
        </div>
      )
    }

    if (s.type === 'text') {
      const t = s as TextShape
      return (
        <div style={{ marginTop: 8, padding: 8, background: '#fff', borderRadius: 8 }}>
          <div style={{ fontSize: 12, marginBottom: 6 }}>Text properties</div>
          <div style={{ marginBottom: 6 }}>
            <div style={{ fontSize: 11, color: '#6b7280' }}>Content</div>
            <input type="text" value={t.text} onChange={(e) => { pushHistory(); const txt = e.target.value; setShapes(prev => prev.map(p => {
                  if (p.id === t.id && p.type === 'text') {
                    const fs = (p as TextShape).fontSize
                    const newW = txt.length * fs * 0.6
                    const newH = fs * 1.2
                    return ({ ...(p as TextShape), text: txt, w: newW, h: newH })
                  }
                  return p
                })); }} style={{ width: '100%', padding: 6 }} />
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
            <div style={{ fontSize: 11, color: '#6b7280' }}>Font size</div>
            <input type="number" min={1} value={t.fontSize} onChange={(e) => { pushHistory(); const v = Number(e.target.value)||1; setShapes(prev => prev.map(p => {
                    if (p.id === t.id && p.type === 'text') {
                      const txt = (p as TextShape).text || ''
                      const newW = txt.length * v * 0.6
                      const newH = v * 1.2
                      return ({ ...(p as TextShape), fontSize: v, w: newW, h: newH })
                    }
                    return p
                  })); }} style={{ width: 60, padding: 6 }} />
            <div style={{ fontSize: 11, color: '#6b7280' }}>Font family</div>
            <input type="text" value={t.fontFamily} onChange={(e) => { pushHistory(); const v = e.target.value; setShapes(prev => prev.map(p => p.id === t.id && p.type === 'text' ? ({ ...(p as TextShape), fontFamily: v }) : p)); }} style={{ flex:1, padding:6 }} />
          </div>
          <div style={{ marginTop: 8, display:'flex', gap:6, alignItems:'center' }}>
            <div style={{ fontSize:11, color:'#6b7280' }}>Color</div>
            <input type="color" value={t.fill || '#000000'} onChange={(e) => { pushHistory(); setShapes(prev => prev.map(p => p.id === t.id && p.type === 'text' ? ({ ...(p as TextShape), fill: e.target.value }) : p)); }} />
          </div>
          <div style={{ marginTop: 8, display:'flex', gap:6, alignItems:'center' }}>
            <div style={{ fontSize:11, color:'#6b7280' }}>State</div>
            <select value={t.stateId || getLayerActiveState(t.layer)?.id} onChange={(e) => { pushHistory(); const sid = e.target.value; setShapes(prev => prev.map(p => p.id === t.id && p.type === 'text' ? ({ ...(p as TextShape), stateId: sid }) : p)); }} style={{ padding: 6 }}>
              {(getLayerById(t.layer)?.states || []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <button onClick={() => { pushHistory(); setShapes(prev => prev.map(p => p.id === t.id && p.type === 'text' ? ({ ...(p as TextShape), stateId: undefined }) : p)); }} style={{ padding: '4px 8px', borderRadius: 6 }}>Use layer default</button>
          </div>
          <div style={{ marginTop: 8, display:'flex', gap:6, alignItems:'center' }}>
            <div style={{ fontSize:11, color:'#6b7280' }}>Opacity</div>
            <input type="number" min={0} max={1} step="0.05" value={t.opacity ?? 1} onChange={(e)=>{ const v=Math.min(1,Math.max(0,Number(e.target.value)||0)); pushHistory(); setShapes(prev=>prev.map(p=>p.id===t.id&&p.type==='text'?({...p as TextShape,opacity:v}):p));}} style={{width:80,padding:6}} />
          </div>
        </div>
      )
    }
    if (s.type === 'image') {
      const img = s as ImageShape
      return (
        <div style={{ marginTop: 8, padding: 8, background: '#fff', borderRadius: 8 }}>
          <div style={{ fontSize: 12, marginBottom: 6 }}>Image properties</div>
          <div style={{ marginBottom: 6 }}>
            <div style={{ fontSize: 11, color: '#6b7280' }}>Source</div>
            <div style={{ padding:6, wordBreak:'break-all', fontSize:10 }}>{img.src.substring(0,50)}{img.src.length>50?'...':''}</div>
          </div>
          <div style={{ marginBottom: 6 }}>
            {img.src.startsWith('data:application/pdf') ? (
              <div style={{ width: 120, height: 90, background: '#eee', display:'flex', alignItems:'center', justifyContent:'center', color:'#666', fontSize:12 }}>PDF</div>
            ) : (
              <img src={img.src} style={{ maxWidth: '120px', maxHeight: '90px', display:'block' }} alt="preview" />
            )}
          </div>
          <div style={{ display:'flex', gap:6, alignItems:'center', marginBottom:6 }}>
            <div style={{ fontSize:11, color:'#6b7280' }}>Width</div>
            <input type="number" min={1} value={img.w} onChange={(e)=>{ pushHistory(); const v=Number(e.target.value)||1; setShapes(prev=>prev.map(p=>p.id===img.id&&p.type==='image'?({...p as ImageShape,w:v}):p)); }} style={{width:80,padding:6}} />
            <div style={{ fontSize:11, color:'#6b7280' }}>Height</div>
            <input type="number" min={1} value={img.h} onChange={(e)=>{ pushHistory(); const v=Number(e.target.value)||1; setShapes(prev=>prev.map(p=>p.id===img.id&&p.type==='image'?({...p as ImageShape,h:v}):p)); }} style={{width:80,padding:6}} />
          </div>
          <div style={{ marginTop: 8, display:'flex', gap:6, alignItems:'center' }}>
            <div style={{ fontSize:11, color:'#6b7280' }}>State</div>
            <select value={img.stateId || getLayerActiveState(img.layer)?.id} onChange={(e)=>{ pushHistory(); const sid=e.target.value; setShapes(prev=>prev.map(p=>p.id===img.id&&p.type==='image'?({...p as ImageShape,stateId:sid}):p)); }} style={{padding:6}}>
              {(getLayerById(img.layer)?.states || []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <button onClick={()=>{ pushHistory(); setShapes(prev=>prev.map(p=>p.id===img.id&&p.type==='image'?({...p as ImageShape,stateId:undefined}):p)); }} style={{padding:'4px 8px', borderRadius:6}}>Use layer default</button>
          </div>
          <div style={{ marginTop: 8, display:'flex', gap:6, alignItems:'center' }}>
            <div style={{ fontSize:11, color:'#6b7280' }}>Opacity</div>
            <input type="number" min={0} max={1} step="0.05" value={img.opacity ?? 1} onChange={(e)=>{ const v=Math.min(1,Math.max(0,Number(e.target.value)||0)); pushHistory(); setShapes(prev=>prev.map(p=>p.id===img.id&&p.type==='image'?({...p as ImageShape,opacity:v}):p));}} style={{width:80,padding:6}} />
          </div>
        </div>
      )
    }

    if (s.type === 'rect') {
      const r = s as RectShape
      return (
        <div style={{ marginTop: 8, padding: 8, background: '#fff', borderRadius: 8 }}>
          <div style={{ fontSize: 12, marginBottom: 6 }}>Rect properties</div>

          <div style={{ display: 'flex', gap: 6 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, color: '#6b7280' }}>W</div>
              <input type="number" min={0} value={r.w} onChange={(e) => setShapes(prev => prev.map(p => p.id === r.id && p.type === 'rect' ? { ...(p as RectShape), w: Math.max(0, Number(e.target.value) || 0) } : p))} onFocus={() => pushHistory()} style={{ width: '100%', padding: 6 }} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, color: '#6b7280' }}>H</div>
              <input type="number" min={0} value={r.h} onChange={(e) => setShapes(prev => prev.map(p => p.id === r.id && p.type === 'rect' ? { ...(p as RectShape), h: Math.max(0, Number(e.target.value) || 0) } : p))} onFocus={() => pushHistory()} style={{ width: '100%', padding: 6 }} />
            </div>
          </div>

          <div style={{ marginTop: 8, display: 'flex', gap: 6, alignItems: 'center' }}>
            <div style={{ fontSize: 11, color: '#6b7280' }}>Thickness</div>
            <input type="number" min={0} step="any" value={(r.thicknessMeters || 0) / (unitToMeters[rectThicknessUnit] || 1)} onChange={(e) => { const val = Number(e.target.value) || 0; setShapes(prev => prev.map(p => p.id === r.id && p.type === 'rect' ? { ...(p as RectShape), thicknessMeters: val * (unitToMeters[rectThicknessUnit] || 1) } : p)); }} onFocus={() => pushHistory()} style={{ width: 120, padding: 6 }} />
            <select value={rectThicknessUnit} onChange={(e) => setRectThicknessUnit(e.target.value as any)} style={{ padding: 6 }}>
              <option value="m">m</option>
              <option value="mm">mm</option>
              <option value="�m">�m</option>
              <option value="nm">nm</option>
            </select>
            <div style={{ fontSize: 11, color: '#9ca3af' }}>{r.thicknessMeters ? formatNumberWithBestUnit(r.thicknessMeters, 'm').text : '�'}</div>
          </div>

          <div style={{ marginTop: 8, display: 'flex', gap: 6, alignItems: 'center' }}>
            <div style={{ fontSize: 11, color: '#6b7280' }}>Label</div>
            <input type="text" value={r.label || ''} onChange={(e) => { pushHistory(); const val = e.target.value; setShapes(prev => prev.map(p => p.id === r.id && p.type === 'rect' ? ({ ...(p as RectShape), label: val || undefined }) : p)) }} style={{ flex: 1, padding: 6 }} />
          </div>

          <div style={{ marginTop: 8, display: 'flex', gap: 6, alignItems: 'center' }}>
            <div style={{ fontSize: 11, color: '#6b7280' }}>State</div>
            <select value={r.stateId || getLayerActiveState(r.layer)?.id} onChange={(e) => { pushHistory(); const sid = e.target.value; setShapes(prev => prev.map(p => p.id === r.id && p.type === 'rect' ? { ...(p as RectShape), stateId: sid, fill: undefined } : p)) }} style={{ padding: 6 }}>
              {(getLayerById(r.layer)?.states || []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <button onClick={() => { pushHistory(); setShapes(prev => prev.map(p => p.id === r.id && p.type === 'rect' ? ({ ...(p as RectShape), stateId: undefined }) : p)) }} style={{ padding: '4px 8px', borderRadius: 6 }}>Use layer default</button>
          </div>

          {/* opacity control */}
          <div style={{ marginTop: 8, display: 'flex', gap: 6, alignItems: 'center' }}>
            <div style={{ fontSize: 11, color: '#6b7280' }}>Opacity</div>
            <input type="number" min={0} max={1} step="0.05" value={r.opacity ?? 1} onChange={(e) => { const v = Math.min(1, Math.max(0, Number(e.target.value)||0)); pushHistory(); setShapes(prev => prev.map(p => p.id === r.id && p.type === 'rect' ? ({ ...(p as RectShape), opacity: v }) : p)); }} style={{ width: 80, padding: 6 }} />
          </div>
        </div>
      )
    }
    return null
  })()

  // Precomputed context-menu group controls
  const contextMenuGroupControls = (() => {
    const selShape = selectedIds.length === 1 ? shapes.find(x => x.id === selectedIds[0]) : null
    const selGroup = selShape?.groupId ? groups.find(x => x.id === selShape.groupId) : undefined
    if (!selGroup) return null
    return (
      <div>
        <div onClick={() => { copySelected(); closeContextMenu() }} style={{ padding: 10, cursor: 'pointer', borderBottom: '1px solid #f1f5f9' }}>?? Copy group</div>
        <div onClick={() => { pasteClipboard(); closeContextMenu() }} style={{ padding: 10, cursor: clipboard ? 'pointer' : 'not-allowed', borderBottom: '1px solid #f1f5f9', color: clipboard ? undefined : '#9ca3af' }}>?? Paste</div>
        <div onClick={() => { toggleLockGroupForSelected(); closeContextMenu() }} style={{ padding: 10, cursor: 'pointer', borderBottom: '1px solid #f1f5f9' }}>{selGroup.locked ? '?? Unlock group' : '?? Lock group'}</div>
        <div onClick={() => { ungroupSelected(); closeContextMenu() }} style={{ padding: 10, cursor: 'pointer' }}>?? Ungroup</div>
      </div>
    )
  })()

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', gap: 0 }}>
      {/* left panel */}
      <div style={{ width: leftPanelWidth, minWidth: 180, maxWidth: 600, borderRight: '1px solid #e5e7eb', padding: 14, boxSizing: 'border-box', background: 'linear-gradient(180deg, #f9fafb 0%, #f3f4f6 100%)', display: 'flex', flexDirection: 'column', gap: 12, height: '100vh', overflowY: 'auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 12, borderBottom: '1px solid #e5e7eb' }}>
          <a href="#" style={{ display: 'flex', alignItems: 'center', gap: 8, textDecoration: 'none' }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
              <path d="M12 2L19 6V18L12 22L5 18V6L12 2Z" fill="rgba(59,130,246,0.15)" />
              <path d="M12 4.5L17 7.75V16.25L12 19.5L7 16.25V7.75L12 4.5Z" fill="#3b82f6" />
            </svg>
            <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.2 }}>
              <span style={{ color: '#1f2937', fontSize: 15, fontWeight: 700 }}>Deepernova</span>
              <span style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 500 }}>Layout mode</span>
            </div>
          </a>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button onClick={createNewPanel} style={{ padding: '7px 12px', borderRadius: 6, background: '#3b82f6', color: '#fff', border: 'none', fontSize: 12, fontWeight: 500, cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 1px 3px rgba(59,130,246,0.3)' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#2563eb'; e.currentTarget.style.boxShadow = '0 4px 6px rgba(59,130,246,0.4)' }} onMouseLeave={(e) => { e.currentTarget.style.background = '#3b82f6'; e.currentTarget.style.boxShadow = '0 1px 3px rgba(59,130,246,0.3)' }}>New panel</button>
            <select value={currentPanelIndex} onChange={e => switchPanel(Number(e.target.value))} style={{ padding: '6px 8px', borderRadius: 6, border: '1px solid #d1d5db', background: '#fff', fontSize: 12, cursor: 'pointer' }}>
              {panels.map((_, i) => <option key={i} value={i}>{`Panel ${i+1}`}</option>)}
            </select>
            <button onClick={undo} disabled={historyRef.current.past.length === 0} style={{ padding: '6px 8px', borderRadius: 6, background: '#e5e7eb', border: 'none', fontSize: 13, cursor: 'pointer', transition: 'all 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#d1d5db' }} onMouseLeave={(e) => { e.currentTarget.style.background = '#e5e7eb' }}>?</button>
            <button onClick={redo} disabled={historyRef.current.future.length === 0} style={{ padding: '6px 8px', borderRadius: 6, background: '#e5e7eb', border: 'none', fontSize: 13, cursor: 'pointer', transition: 'all 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#d1d5db' }} onMouseLeave={(e) => { e.currentTarget.style.background = '#e5e7eb' }}>?</button>
          </div>
        </div>
        {/* Tools section */}
        <div style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 12, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 10, color: '#1f2937', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Tools</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {/* tool buttons below */}
            {[{ name: 'select', icon: '??', label: 'Select' }, { name: 'rect', icon: '?', label: 'Rect' }, { name: 'print', icon: '??', label: 'Print' }, { name: 'via', icon: '??', label: 'Via' }, { name: 'wire', icon: '-', label: 'Wire' }, { name: 'pan', icon: '?', label: 'Pan' }, { name: 'text', icon: '??', label: 'Text' }, { name: 'image', icon: '???', label: 'Image' }, { name: 'macro', icon: '??', label: 'Macro' }].map(t => (
              <button key={t.name} onClick={() => setTool(t.name as any)} style={{ padding: '10px', borderRadius: 8, background: tool === t.name ? '#dbeafe' : '#f3f4f6', border: tool === t.name ? '1.5px solid #3b82f6' : '1px solid #e5e7eb', fontSize: 13, fontWeight: 500, color: tool === t.name ? '#1e40af' : '#374151', cursor: 'pointer', transition: 'all 0.2s' }} onMouseEnter={(e) => { if (tool !== t.name) { e.currentTarget.style.background = '#e5e7eb'; e.currentTarget.style.borderColor = '#d1d5db' } }} onMouseLeave={(e) => { if (tool !== t.name) { e.currentTarget.style.background = '#f3f4f6'; e.currentTarget.style.borderColor = '#e5e7eb' } }}>{t.icon} {t.label}</button>
            ))}
          </div>
        </div>

        {/* File actions */}
        <div style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 12, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 10, color: '#1f2937', textTransform: 'uppercase', letterSpacing: '0.5px' }}>File</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input ref={fileInputRef} type="file" accept=".xslash,application/json,.json" style={{ display: 'none' }} onChange={(e) => importFromFile(e.target.files?.[0] ?? null)} />
            <input ref={imageInputRef} type="file" accept="image/*,.svg,.png,.jpg,.jpeg,.pdf" style={{ display: 'none' }} onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) {
                const reader = new FileReader()
                reader.onload = () => {
                  const data = reader.result as string
                  const pos = pendingImagePos.current || { x: 0, y: 0 }
                  const id = `img-${Date.now()}`
                  // default size 100x100
                  const activeState = getLayerActiveState(layer)
                  const imgShape: ImageShape = { id, type: 'image', layer, x: pos.x, y: pos.y, w: 100, h: 100, src: data, stateId: activeState?.id }
                  pushHistory()
                  setShapes(s => [...s, imgShape])
                  setSelectedIds([id])
                  pendingImagePos.current = null
                }
                reader.readAsDataURL(file)
              }
              // clear value so same file can be reselected later
              e.target.value = ''
              pendingImagePos.current = null
            }} />
            <button onClick={() => fileInputRef.current?.click()} style={{ flex: 1, padding: '8px 12px', borderRadius: 6, background: '#f3f4f6', border: '1px solid #e5e7eb', fontSize: 12, fontWeight: 500, color: '#374151', cursor: 'pointer', transition: 'all 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#e5e7eb' }} onMouseLeave={(e) => { e.currentTarget.style.background = '#f3f4f6' }}>Import</button>
            <button onClick={exportJSON} style={{ flex: 1, padding: '8px 12px', borderRadius: 6, background: '#f3f4f6', border: '1px solid #e5e7eb', fontSize: 12, fontWeight: 500, color: '#374151', cursor: 'pointer', transition: 'all 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#e5e7eb' }} onMouseLeave={(e) => { e.currentTarget.style.background = '#f3f4f6' }}>Export</button>
            <button onClick={() => setShowSvgExport(true)} style={{ flex: 1, padding: '8px 12px', borderRadius: 6, background: '#f3f4f6', border: '1px solid #e5e7eb', fontSize: 12, fontWeight: 500, color: '#374151', cursor: 'pointer', transition: 'all 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#e5e7eb' }} onMouseLeave={(e) => { e.currentTarget.style.background = '#f3f4f6' }}>SVG Export</button>
            {printArea && (
              <div style={{ fontSize: 11, color: '#6b7280', marginTop: 2 }}>
                Print area: {printArea.w}�{printArea.h} @ {printArea.x},{printArea.y}
              </div>
            )}
            <button onClick={clearPrintArea} style={{ flex: 1, padding: '8px 12px', borderRadius: 6, background: '#f3f4f6', border: '1px solid #e5e7eb', fontSize: 12, fontWeight: 500, color: '#374151', cursor: 'pointer', opacity: !printArea ? 0.5 : 1, transition: 'all 0.2s' }} disabled={!printArea}>Clear print area</button>
            <button onClick={loadExample} style={{ flex: 1, padding: '8px 12px', borderRadius: 6, background: '#f3f4f6', border: '1px solid #e5e7eb', fontSize: 12, fontWeight: 500, color: '#374151', cursor: 'pointer', transition: 'all 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#e5e7eb' }} onMouseLeave={(e) => { e.currentTarget.style.background = '#f3f4f6' }}>Example</button>
            <button onClick={clearCanvas} style={{ flex: 1, padding: '8px 12px', borderRadius: 6, background: '#fee2e2', border: '1px solid #fecaca', fontSize: 12, fontWeight: 500, color: '#991b1b', cursor: 'pointer', transition: 'all 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#fecaca' }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fee2e2' }}>Clear</button>
          </div>
        </div>

        {/* Properties card */}
        <div style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 12, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 10, color: '#1f2937', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Properties</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ fontSize: 12, color: '#6b7280', minWidth: 80, fontWeight: 500 }}>wire width</div>
            <input type="number" min={1} value={wireWidth} onChange={e=>setWireWidth(Number(e.target.value)||1)} style={{ width:80, padding:'7px 8px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 12 }} />
          </div>
        </div>

        {/* SVG export dialog */}
        {showSvgExport && (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000
          }}>
            <div style={{
              background: '#fff',
              borderRadius: 12,
              padding: 24,
              width: '80vw',
              maxWidth: 800,
              boxShadow: '0 10px 30px rgba(0,0,0,0.2)'
            }}>
              <h3 style={{ marginTop:0 }}>?? Export to SVG</h3>
              <div style={{ fontSize: 11, color: '#555', marginBottom: 8 }}>
                The exported image will be cropped to the print area box. <br />
                <strong>Draw a print area with the ?? Print tool before exporting.</strong>
              </div>
              {/* layer chooser */}
              <div style={{ marginBottom:12, maxHeight:150, overflowY:'auto' }}>
                <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:4 }}>
                  <span>Include layers</span>
                  <span>
                    <button onClick={() => setExportLayerFilter(layersMeta.map(l => l.id))} style={{ fontSize:11, padding:'2px 4px', marginRight:4 }}>All</button>
                    <button onClick={() => setExportLayerFilter([])} style={{ fontSize:11, padding:'2px 4px' }}>None</button>
                  </span>
                </div>
                {layersMeta.map(l => (
                  <label key={l.id} style={{ display:'block', fontSize:12 }}>
                    <input type="checkbox"
                      checked={exportLayerFilter.includes(l.id)}
                      onChange={e => {
                        if (e.target.checked) setExportLayerFilter(prev => [...prev, l.id])
                        else setExportLayerFilter(prev => prev.filter(x => x !== l.id))
                      }}
                    /> {l.name || l.id}
                  </label>
                ))}
              </div>
              {/* preview area */}
              <div style={{ border: '1px solid #ccc', height: 150, overflow: 'auto', marginBottom: 12 }}>
                {printArea ? (
                  exportPreviewSvg ? <div dangerouslySetInnerHTML={{ __html: exportPreviewSvg }} />
                                   : <div style={{padding:12,color:'#888'}}>no content</div>
                ) : (
                  <div style={{padding:12,color:'#888'}}>
                    no print area defined � draw a box with the ?? Print tool first.<br />
                    (you can also drag a marquee with the **Select** tool or
                    use the "Set print area from selection" button above)
                  </div>
                )}
              </div>
              <div style={{ marginBottom:12 }}>
                <label style={{ display:'block', fontSize:12, marginBottom:4 }}>output unit</label>
                <select value={svgExportUnit} onChange={e=>setSvgExportUnit(e.target.value as any)} style={{ width:'100%', padding:6 }}>
                  <option value="m">m</option>
                  <option value="mm">mm</option>
                  <option value="�m">�m</option>
                  <option value="nm">nm</option>
                </select>
              </div>
              <div style={{ marginBottom:12 }}>
                <label style={{ display:'block', fontSize:12, marginBottom:4 }}>scale factor (grid-step ? output unit)</label>
                <input type="number" min={0} step="any" value={svgExportScale} onChange={e=>setSvgExportScale(Number(e.target.value)||0)} style={{ width:'100%', padding:6 }} />
                <button onClick={()=>{
                  const base = gridSizeValue * (unitToMeters[gridSizeUnit] || 1) / (unitToMeters[svgExportUnit] || 1)
                  setSvgExportScale(base)
                }} style={{ marginTop:4, padding:'4px 8px', borderRadius:6 }}>use grid units ({gridSizeValue}{gridSizeUnit})</button>
              </div>
              <div style={{ marginBottom:12 }}>
                <label style={{ fontSize:12 }}><input type="checkbox" checked={svgExportPerLayer} onChange={e=>setSvgExportPerLayer(e.target.checked)} /> export separate files per layer/state</label>
              </div>
              <div style={{ marginBottom:16 }}>
                <label style={{ fontSize:12 }}><input type="checkbox" checked={svgExportShowBorder} onChange={e=>setSvgExportShowBorder(e.target.checked)} /> include print-area border</label>
              </div>
              {svgExportPerLayer && (
                <div style={{ fontSize:11, color:'#555', marginBottom:12 }}>
                  Will export: {exportCombos.map(c => `${c.layerId||'all'}${c.stateId?`_${c.stateId}`:''}`).join(', ')}
                  <div style={{marginTop:4}}><em>Wires are included in every exported file regardless of state.</em></div>
                </div>
              )}
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:8 }}>
                {(!printArea && selectedIds.length > 0) && (
                  <button onClick={() => { setPrintAreaFromSelection(); }} style={{ padding:'6px 10px', borderRadius:6 }}>Use selection</button>
                )}
                {(!printArea) && (
                  <button onClick={() => { setTool('print'); setShowSvgExport(false); }} style={{ padding:'6px 10px', borderRadius:6 }}>Draw now</button>
                )}
                <div style={{ marginLeft: 'auto', display:'flex', gap:8 }}>
                  <button onClick={()=>setShowSvgExport(false)} style={{ padding:'6px 10px' }}>Cancel</button>
                  <button onClick={exportSVG} style={{ padding:'6px 10px', background:'#3b82f6', color:'#fff', border:'none', borderRadius:6 }} disabled={!printArea || exportLayerFilter.length === 0}>Export</button>
                </div>
              </div>
            </div>
          </div>
        )}


        {/* DRC violation summary */}
        {violations.length > 0 && (
          <div style={{ marginTop: 12, padding: 8, background: '#fde2e2', borderRadius: 6 }}>
            <div style={{ fontSize: 11, fontWeight: 'bold', color: '#b91c1c' }}>DRC Violations ({violations.length})</div>
            <ul style={{ fontSize: 10, margin: 0, paddingLeft: 16 }}>
              {violations.map((v, i) => (
                <li key={i}>{v.shapeId}: {v.message}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Saved components list (drag to canvas) */}
        {savedGroups.length > 0 && (
          <div
            style={{ position: 'absolute', left: savedPanelPos.x, top: savedPanelPos.y, width: 200, background: '#fff', padding: 8, borderRadius: 8, boxShadow: '0 4px 12px rgba(0,0,0,0.1)', cursor: 'move' }}
            onMouseDown={e => {
              if ((e.target as HTMLElement).closest('button')) return
              panelDragRef.current = { type: 'saved', startX: e.clientX, startY: e.clientY, origX: savedPanelPos.x, origY: savedPanelPos.y }
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6, cursor: 'inherit' }}>Saved</div>
            {savedGroups.map(g => (
              <div
                key={g.id}
                draggable
                onDragStart={() => { setClipboard({ shapes: JSON.parse(JSON.stringify(g.shapes)) }); dragFromSavedRef.current = true }}
                onDragEnd={() => { dragFromSavedRef.current = false }}
                onDoubleClick={() => {
                  const nn = prompt('Rename component', g.name)?.trim()
                  if (nn) setSavedGroups(prev => prev.map(x => x.id === g.id ? { ...x, name: nn } : x))
                }}
                onContextMenu={(e) => {
                  e.preventDefault()
                  const action = prompt('E=export, D=delete')?.trim().toUpperCase()
                  if (action === 'E') exportSavedGroup(g)
                  else if (action === 'D') deleteSavedGroup(g.id)
                }}
                style={{ padding: '6px 8px', borderRadius: 6, background: '#fff', marginBottom: 6, cursor: 'grab' }}>
                {g.name}
              </div>
            ))}
          </div>
        )}

        {/* Rect thickness (pre-draw) */}
        <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
          <div style={{ fontSize: 11, color: '#6b7280' }}>Thickness</div>
          <input type="number" min={0} step="any" value={rectThicknessValue} onChange={(e) => setRectThicknessValue(Number(e.target.value) || 0)} style={{ width: 100, padding: 6 }} />
          <select value={rectThicknessUnit} onChange={(e) => setRectThicknessUnit(e.target.value as any)} style={{ padding: 6 }}>
            <option value="m">m</option>
            <option value="mm">mm</option>
            <option value="�m">�m</option>
            <option value="nm">nm</option>
          </select>
        </div>

        {tool === 'macro' && (
          <div
            style={{
              position: 'absolute',
              left: macroPanelPos.x,
              top: macroPanelPos.y,
              width: 320,
              background: '#fff',
              padding: 8,
              borderRadius: 8,
              boxShadow: '0 6px 20px rgba(0,0,0,0.2)',
              cursor: 'move',
              zIndex: 1300
            }}
            onMouseDown={e => {
              if ((e.target as HTMLElement).closest('textarea')) return
              panelDragRef.current = { type: 'macro', startX: e.clientX, startY: e.clientY, origX: macroPanelPos.x, origY: macroPanelPos.y }
            }}
          >
            <div style={{ fontSize: 12, marginBottom: 4 }}>Macro editor</div>
            <textarea
              ref={macroTextareaRef}
              value={macroText}
              onChange={e => setMacroText(e.target.value)}
              placeholder="commands, one per line"
              style={{ width: '100%', height: 120, fontFamily: 'monospace', fontSize: 11 }}
            />
            <button onClick={runMacro} style={{ marginTop: 6, padding: '6px 8px', borderRadius: 6 }}>Run</button>
            {macroError && <div style={{ color: '#dc2626', marginTop: 4, fontSize: 11 }}>{macroError}</div>}
            <div style={{ marginTop: 6, fontSize: 10, color: '#6b7280' }}>
              Examples:<br />
              <code>rect L1 0 0 10 5 label=gate1</code><br />
              <code>via L2 20 20 dia=0.5�m label=v1</code><br />
              <code>text L1 5 5 "Hello" fontSize=8</code><br />
              <code>wire L1 0,0 10,0 10,10 width=2</code><br />
              <code>image L1 5 5 https://example.com/foo.png w=20 h=10</code><br />
              <code>tag_connect:gate1/L1{'{to}'}gate2/L2(200nm)</code> (also accepts <code>tag_conntect</code>)
            </div>
            <div style={{ marginTop: 8, fontSize: 10 }}>
              <strong>More info:</strong> see the <a href="./docs/MACRO_MODE.md" target="_blank" rel="noopener" style={{ color: '#3b82f6' }}>macro documentation</a> in the project�s <code>docs/</code> folder. The panel and the saved-components window are both draggable � click their headers and move them anywhere.
            </div>
          </div>
        )}

        {/* Group / Ungroup quick actions */}
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => { if (selectedIds.length >= 2) groupSelected() }} disabled={selectedIds.length < 2} style={{ flex: 1, padding: '8px 12px', borderRadius: 6, background: selectedIds.length >= 2 ? '#f3f4f6' : '#f9fafb', border: '1px solid #e5e7eb', fontSize: 12, fontWeight: 500, color: '#374151', cursor: 'pointer', opacity: selectedIds.length >= 2 ? 1 : 0.5, transition: 'all 0.2s' }} onMouseEnter={(e) => { if (selectedIds.length >= 2) { e.currentTarget.style.background = '#e5e7eb' } }} onMouseLeave={(e) => { if (selectedIds.length >= 2) { e.currentTarget.style.background = '#f3f4f6' } }}>?? Group</button>
          <button onClick={() => { ungroupSelected() }} disabled={!selectedIds.some(id => shapes.find(s => s.id === id)?.groupId)} style={{ flex: 1, padding: '8px 12px', borderRadius: 6, background: selectedIds.some(id => shapes.find(s => s.id === id)?.groupId) ? '#f3f4f6' : '#f9fafb', border: '1px solid #e5e7eb', fontSize: 12, fontWeight: 500, color: '#374151', cursor: 'pointer', opacity: selectedIds.some(id => shapes.find(s => s.id === id)?.groupId) ? 1 : 0.5, transition: 'all 0.2s' }} onMouseEnter={(e) => { if (selectedIds.some(id => shapes.find(s => s.id === id)?.groupId)) { e.currentTarget.style.background = '#e5e7eb' } }} onMouseLeave={(e) => { if (selectedIds.some(id => shapes.find(s => s.id === id)?.groupId)) { e.currentTarget.style.background = '#f3f4f6' } }}>?? Ungroup</button>
        </div>

        {/* Scale & Grid (simplified for debug) */}
        <div style={{ marginTop: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#fff', padding: 12, borderRadius: 10, border: '1px solid #e5e7eb', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#1f2937', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Scale & Grid</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <div style={{ fontSize: 12, color: '#6b7280', marginRight: 4 }}>1 grid = <strong style={{ color: '#1f2937' }}>{gridSizeValue}{gridSizeUnit}</strong></div>
              <button onClick={() => setScaleOpen(s => !s)} style={{ padding: '5px 8px', borderRadius: 6, background: '#e5e7eb', border: 'none', fontSize: 13, cursor: 'pointer', transition: 'all 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#d1d5db' }} onMouseLeave={(e) => { e.currentTarget.style.background = '#e5e7eb' }}>{scaleOpen ? '?' : '?'}</button>
            </div>
          </div>

          {scaleOpen && (
            <div style={{ marginTop: 8, padding: 12, background: '#fff', borderRadius: 10, border: '1px solid #e5e7eb', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}>
                <input type="number" min={1e-12} step="any" value={gridSizeValue} onChange={(e) => setGridSizeValue(Number(e.target.value) || 0)} style={{ width: 100, padding: '7px 8px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 12 }} />
                <select value={gridSizeUnit} onChange={(e) => setGridSizeUnit(e.target.value as any)} style={{ padding: '7px 8px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 12 }}>
                  <option value="m">m</option>
                  <option value="mm">mm</option>
                  <option value="�m">�m</option>
                  <option value="nm">nm</option>
                </select>
                <div style={{ fontSize: 12, color: '#6b7280', fontWeight: 500 }}>per grid</div>
              </div>

              <div style={{ display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
                {[{ unit: 'nm', val: 1, label: '1 nm' }, { unit: 'nm', val: 10, label: '10 nm' }, { unit: '�m', val: 0.1, label: '0.1 �m' }, { unit: '�m', val: 1, label: '1 �m' }, { unit: '�m', val: 10, label: '10 �m' }].map(p => (
                  <button key={p.label} onClick={() => { setGridSizeUnit(p.unit as any); setGridSizeValue(p.val) }} style={{ padding: '6px 10px', borderRadius: 6, background: '#f3f4f6', border: '1px solid #e5e7eb', fontSize: 11, fontWeight: 500, color: '#374151', cursor: 'pointer', transition: 'all 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#e5e7eb' }} onMouseLeave={(e) => { e.currentTarget.style.background = '#f3f4f6' }}>{p.label}</button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontSize: 12, color: '#6b7280', minWidth: 100, fontWeight: 500 }}>Pixels / grid</div>
                <input type="number" min={1} step={1} value={gridStepPx} onChange={(e) => setGridStepPx(Math.max(1, Number(e.target.value) || 1))} style={{ width: 100, padding: '7px 8px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 12 }} />
                <div style={{ fontSize: 12, color: '#9ca3af' }}>px</div>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
                  <input type="checkbox" checked={grid} onChange={(e) => setGrid(e.target.checked)} style={{ cursor: 'pointer' }} />
                  <span style={{ fontSize: 12, color: '#6b7280', fontWeight: 500 }}>Show grid</span>
                </label>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
                  <input type="checkbox" checked={snap} onChange={(e) => setSnap(e.target.checked)} style={{ cursor: 'pointer' }} />
                  <span style={{ fontSize: 12, color: '#6b7280', fontWeight: 500 }}>Snap to grid</span>
                </label>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontSize: 12, color: '#6b7280', minWidth: 100, fontWeight: 500 }}>Overlay unit</div>
                <select value={overlayUnit} onChange={(e) => setOverlayUnit(e.target.value as any)} style={{ padding: '7px 8px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 12 }}>
                  <option value="auto">Auto</option>
                  <option value="m">m</option>
                  <option value="mm">mm</option>
                  <option value="�m">�m</option>
                  <option value="nm">nm</option>
                </select>
              </div>

              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={saveDefaults} style={{ padding: '6px 10px', borderRadius: 6, background: '#f3f4f6', border: '1px solid #e5e7eb', fontSize: 12, fontWeight: 500, color: '#374151', cursor: 'pointer', transition: 'all 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#e5e7eb' }} onMouseLeave={(e) => { e.currentTarget.style.background = '#f3f4f6' }}>Save as default</button>
                <button onClick={applySavedDefaults} disabled={!savedDefaults} style={{ padding: '6px 10px', borderRadius: 6, background: savedDefaults ? '#f3f4f6' : '#f9fafb', border: '1px solid #e5e7eb', fontSize: 12, fontWeight: 500, color: '#374151', cursor: 'pointer', opacity: savedDefaults ? 1 : 0.5, transition: 'all 0.2s' }} onMouseEnter={(e) => { if (savedDefaults) e.currentTarget.style.background = '#e5e7eb' }} onMouseLeave={(e) => { if (savedDefaults) e.currentTarget.style.background = '#f3f4f6' }}>Use saved</button>
                <button onClick={clearSavedDefaults} disabled={!savedDefaults} style={{ padding: '6px 10px', borderRadius: 6, background: savedDefaults ? '#f3f4f6' : '#f9fafb', border: '1px solid #e5e7eb', fontSize: 12, fontWeight: 500, color: '#374151', cursor: 'pointer', opacity: savedDefaults ? 1 : 0.5, transition: 'all 0.2s' }} onMouseEnter={(e) => { if (savedDefaults) e.currentTarget.style.background = '#e5e7eb' }} onMouseLeave={(e) => { if (savedDefaults) e.currentTarget.style.background = '#f3f4f6' }}>Clear default</button>
              </div>

              {savedDefaults && (
                <div style={{ marginTop: 8, fontSize: 11, color: '#9ca3af', fontWeight: 500 }}>
                  Saved: {savedDefaults.gridSizeValue}{savedDefaults.gridSizeUnit} � {savedDefaults.gridStepPx}px � overlay: {savedDefaults.overlayUnit || 'auto'} � show grid: {savedDefaults.grid ? 'yes' : 'no'} � snap: {savedDefaults.snap ? 'yes' : 'no'}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Minimal inspector + tips */}
        <div>
          {inspectorContent}
          <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 8 }}>Tips: use Ctrl+Z / Ctrl+Y for undo/redo.</div>
        </div>
      </div>

      {/* resizer: drag to resize left panel */}
      <div onMouseDown={startLeftPanelResize} style={{ width: 10, cursor: 'col-resize', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 2 }}>
        <div style={{ width: 2, height: '36%', background: '#e6edf3', borderRadius: 2 }} />
      </div>

      <div style={{ flex: 1, position: 'relative', background: '#f8fafc' }}
           onDragOver={(e) => {
             e.preventDefault()
             e.dataTransfer.dropEffect = 'copy'
             // Visual feedback for drag over
             if (e.dataTransfer.types.includes('Files')) {
               ; (e.currentTarget as HTMLElement).style.background = '#f0f4f8'
             }
           }}
           onDragLeave={(e) => {
             if (e.currentTarget === e.target) {
               ; (e.currentTarget as HTMLElement).style.background = '#f8fafc'
             }
           }}
           onDrop={(e) => {
             e.preventDefault()
             ; (e.currentTarget as HTMLElement).style.background = '#f8fafc'
             
             if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
               const file = e.dataTransfer.files[0]
               
               // Handle XSLASH/JSON design files
               if (file.name.toLowerCase().endsWith('.xslash') || file.name.toLowerCase().endsWith('.json')) {
                 importFromFile(file)
                 return
               }
               
               // Handle image/pdf files
               if (file.type.startsWith('image/') || file.type === 'application/pdf') {
                 if (!layer) {
                   createLayerAndPick()
                   return
                 }
                 const rect = svgRef.current?.getBoundingClientRect()
                 if (rect) {
                   const pos = toView(e.clientX, e.clientY)
                   const reader = new FileReader()
                   reader.onload = () => {
                     const data = reader.result as string
                     const id = `img-${Date.now()}`
                     const activeState = getLayerActiveState(layer)
                     const imgShape: ImageShape = { id, type: 'image', layer, x: snapToGrid(pos.x), y: snapToGrid(pos.y), w: 100, h: 100, src: data, stateId: activeState?.id }
                     pushHistory()
                     setShapes(s => [...s, imgShape])
                     setSelectedIds([id])
                   }
                   reader.readAsDataURL(file)
                 }
                 return
               }
             }
             if (dragFromSavedRef.current) {
               const rect = svgRef.current?.getBoundingClientRect()
               if (rect) {
                 const x = e.clientX - rect.left
                 const y = e.clientY - rect.top
                 pasteClipboard(12, { x, y })
               }
               dragFromSavedRef.current = false
             }
           }}>
        <svg
          ref={svgRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onWheel={handleWheel}
          style={{ width: '100%', height: '100vh', display: 'block', cursor: (tool === 'pan' || middlePanning) ? 'grab' : 'crosshair', background: '#fff' }}
        >
          {/* defs for grid and hatch patterns */}
          <defs>
            <pattern id="grid" width={patternSize} height={patternSize} patternUnits="userSpaceOnUse">
              <path d={`M ${patternSize} 0 L 0 0 0 ${patternSize}`} fill="none" stroke="#eef2f7" strokeWidth="1" />
            </pattern>
            {/* Hatch pattern for rect fills in design mode (45 degree diagonal lines) */}
            <pattern id="rectHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <line x1="0" y1="0" x2="0" y2="8" stroke="#999" strokeWidth="2" />
            </pattern>
          </defs>

          <g id="view-group" transform={`translate(${viewRef.current.x}, ${viewRef.current.y}) scale(${viewRef.current.k})`}>
            {/* background grid moved INSIDE the view-group so it pans/zooms with shapes */}
            <rect x={-20000} y={-20000} width={40000} height={40000} fill={grid ? 'url(#grid)' : '#ffffff'} />
            {/* highlight print area if defined */}
            {printArea && (
              <rect
                x={printArea.x} y={printArea.y}
                width={printArea.w} height={printArea.h}
                fill="none" stroke="#f59e0b" strokeDasharray="4 2" pointerEvents="none" />
            )}
            {/* while user is drawing a print area show temporary box */}
            {currentPrintRect && (
              <rect
                x={currentPrintRect.x} y={currentPrintRect.y}
                width={currentPrintRect.w} height={currentPrintRect.h}
                fill="none" stroke="#f59e0b" strokeWidth={2} pointerEvents="none" />
            )}
            {/* draw automatic connectors between blocks sharing a name */}
            {connectors.map((ln, i) => (
              <line key={i}
                    x1={ln.x1} y1={ln.y1} x2={ln.x2} y2={ln.y2}
                    stroke={blockFill.get(ln.name) || '#888'}
                    strokeWidth={2} strokeDasharray="4 2" />
            ))}
            {/* Render shapes in layer order (layersMeta bottom ? top) so stacking always follows layer order */}
            {/* Render shapes in layer order (layersMeta bottom ? top) so stacking always follows layer order */}
            {React.useMemo(() => {
              // Viewport culling: calculate visible bounds
              // SVG is 100vh, so when view-group is transformed, we need inverse bounds
              const svgRect = svgRef.current?.getBoundingClientRect()
              const svgW = svgRect?.width || 1000
              const svgH = svgRect?.height || 800
              const view = viewRef.current
              // Inverse transform: which world coords are visible?
              const viewX = -view.x / view.k
              const viewY = -view.y / view.k
              const viewW = svgW / view.k
              const viewH = svgH / view.k
              // Add 20% buffer to prevent pop-in
              const vpMinX = viewX - viewW * 0.2
              const vpMaxX = viewX + viewW * 1.2
              const vpMinY = viewY - viewH * 0.2
              const vpMaxY = viewY + viewH * 1.2

              // Helper to check if shape is in viewport
              const isInViewport = (s: Shape): boolean => {
                const x = s.x, y = s.y, w = (s as any).w || 0, h = (s as any).h || 0
                return !(x + w < vpMinX || x > vpMaxX || y + h < vpMinY || y > vpMaxY)
              }

              const layerIndex: Record<string, number> = {}
              layersMeta.forEach((lm, i) => { layerIndex[lm.id] = i })

              const getZ = (sh: Shape) => {
                if (sh.type === 'rect' || sh.type === 'text' || sh.type === 'image') {
                  return layerIndex[(sh as any).layer] ?? -1
                }
                if (sh.type === 'wire') return layerIndex[(sh as WireShape).layer] ?? -1
                const v = sh as ViaShape
                const it = Math.max(layerIndex[v.topLayer] ?? -1, layerIndex[v.bottomLayer] ?? -1)
                return it
              }

              // keep original insertion order within same layer by stable sort
              const sorted = [...shapes].filter(s => {
                if (s.type === 'rect' || s.type === 'text' || s.type === 'image') {
                  const meta = layersMeta.find(m => m.id === (s as any).layer)
                  return !(meta && meta.visible === false)
                }
                if (s.type === 'wire') {
                  const meta = layersMeta.find(m => m.id === (s as WireShape).layer)
                  return !(meta && meta.visible === false)
                }
                const v = s as ViaShape
                const topVisible = layersMeta.find(m => m.id === v.topLayer)?.visible
                const bottomVisible = layersMeta.find(m => m.id === v.bottomLayer)?.visible
                return !!(topVisible || bottomVisible)
              }).filter(isInViewport).sort((a, b) => getZ(a) - getZ(b))

              // Skip text rendering when zoomed out significantly (k < 0.5)
              const renderLabels = view.k >= 0.5

              return sorted.map((s) => {
                if (s.type === 'text') {
                  const t = s as TextShape
                  const interactive = isShapeOnActiveLayer(s)
                  const allowEvents = tool === 'select' ? 'all' : (interactive ? 'auto' : 'none')
                  return (
                    <g key={s.id} transform={`translate(${t.x}, ${t.y})`} onMouseDown={(e) => onShapeMouseDown(e, s.id)} onContextMenu={(e) => onShapeContextMenu(e, s.id)} style={{ cursor: interactive ? (tool === 'select' ? 'move' : 'pointer') : 'default', pointerEvents: allowEvents }}>
                      <text x={0} y={0} fontSize={t.fontSize} fontFamily={t.fontFamily} fill={t.fill || '#000'} opacity={t.opacity ?? 1}>{t.text}</text>
                    </g>
                  )
                }
                if (s.type === 'image') {
                  const img = s as ImageShape
                  const interactive = isShapeOnActiveLayer(s)
                  const allowEvents = tool === 'select' ? 'all' : (interactive ? 'auto' : 'none')
                  return (
                    <g key={s.id} transform={`translate(${img.x}, ${img.y})`} onMouseDown={(e) => onShapeMouseDown(e, s.id)} onContextMenu={(e) => onShapeContextMenu(e, s.id)} style={{ cursor: interactive ? (tool === 'select' ? 'move' : 'pointer') : 'default', pointerEvents: allowEvents }}>
                      {img.src.startsWith('data:application/pdf') ? (
                        <rect x={0} y={0} width={img.w} height={img.h} fill="#eee" stroke="#999" />
                      ) : (
                        <image x={0} y={0} width={img.w} height={img.h} href={img.src} opacity={img.opacity ?? 1} />
                      )}
                    </g>
                  )
                }
                if (s.type === 'rect') {
                  const meta = layersMeta.find(m => m.id === s.layer)
                  const stateColor = (s as RectShape).stateId ? meta?.states.find(st => st.id === (s as RectShape).stateId)?.color : undefined
                  const activeColor = getLayerActiveColor(s.layer)
                  const fill = stateColor || s.fill || activeColor
                  const interactive = isShapeOnActiveLayer(s)
                  const allowEvents = tool === 'select' ? 'all' : (interactive ? 'auto' : 'none')
                  return (
                    <g key={s.id} transform={`translate(${s.x}, ${s.y})`} onMouseDown={(e) => onShapeMouseDown(e, s.id)} onContextMenu={(e) => onShapeContextMenu(e, s.id)} style={{ cursor: interactive ? (tool === 'select' ? 'move' : 'pointer') : 'default', pointerEvents: allowEvents }}>
                      {(() => {
                        const hasVio = violations.some(v => v.shapeId === s.id)
                        return (
                          <>
                            {/* Base color rectangle with reduced opacity */}
                            <rect
                              x={0} y={0} width={s.w} height={s.h}
                              fill={fill}
                              opacity={(s.opacity ?? 1) * 0.4}
                              pointerEvents={tool === 'select' ? 'auto' : 'none'}
                            />
                            {/* Hatch pattern overlay for design mode */}
                            <rect
                              x={0} y={0} width={s.w} height={s.h}
                              fill="url(#rectHatch)"
                              opacity={s.opacity ?? 1}
                              pointerEvents={tool === 'select' ? 'auto' : 'none'}
                            />
                            {/* Border/stroke */}
                            <rect
                              x={0} y={0} width={s.w} height={s.h}
                              fill="none"
                              stroke={
                                hasVio ? '#dc2626' :
                                (selectedIds.includes(s.id) ? '#000' : 'rgba(0,0,0,0.12)')
                              }
                              strokeWidth={selectedIds.includes(s.id) ? 2 : 1}
                            />
                          </>
                        )
                      })()}
                      {renderLabels && (<>
                        <text x={6} y={14} fontSize={10} fill="#fff" style={{ pointerEvents: 'none' }}>{layersMeta.find(l => l.id === s.layer)?.name || s.layer}</text>
                        {s.label && (
                          <text x={6} y={24} fontSize={9} fill="#fff" style={{ pointerEvents: 'none' }}>{s.label}</text>
                        )}
                        {s.blockName && (
                          <text x={6} y={(s.h || 0) - 4} fontSize={8} fill="#000" style={{ pointerEvents: 'none' }}>{s.blockName}</text>
                        )}
                      </>)}
                    </g>
                  )
                }
                if (s.type === 'wire') {
                  const w = s as WireShape
                  const interactive = isShapeOnActiveLayer(s)
                  const allowEvents = tool === 'select' ? 'all' : (interactive ? 'auto' : 'none')
                  const baseColor = getLayerActiveColor(s.layer)
                  const stateColor = w.stateId ? getLayerStateById(w.layer, w.stateId)?.color : undefined
                  const hasVio = violations.some(v => v.shapeId === s.id)
                  const strokeColor = hasVio ? '#dc2626' : (stateColor || baseColor)
                  const sw = Math.max(1, w.width || 1)
                  return (
                    <polyline
                      key={s.id}
                      points={ w.points.map(p => `${p.x},${p.y}`).join(' ') }
                      stroke={ strokeColor }
                      strokeWidth={ sw }
                      fill="none"
                      onMouseDown={(e) => onShapeMouseDown(e, s.id)}
                      onContextMenu={(e) => onShapeContextMenu(e, s.id)}
                      style={{ cursor: interactive ? (tool === 'select' ? 'move' : 'pointer') : 'default', pointerEvents: allowEvents }}
                    />
                  )
                }

                const via = s as ViaShape
                const metaTop = layersMeta.find(m => m.id === via.topLayer)
                const stateColor = via.stateId ? metaTop?.states.find(st => st.id === via.stateId)?.color : undefined
                const fill = stateColor || via.fill || getLayerActiveColor(via.topLayer) || '#111827'
                const r = Math.max(1, (via.w || 6) / 2)
                const interactiveVia = isShapeOnActiveLayer(via)
                const allowViaEvents = tool === 'select' ? 'all' : (interactiveVia ? 'auto' : 'none')
                // Get layer names for display
                const topLayerName = layersMeta.find(l => l.id === via.topLayer)?.name || via.topLayer
                const bottomLayerName = layersMeta.find(l => l.id === via.bottomLayer)?.name || via.bottomLayer
                return (
                  <g key={via.id} transform={`translate(${via.x}, ${via.y})`} onMouseDown={(e) => onShapeMouseDown(e, via.id)} onContextMenu={(e) => onShapeContextMenu(e, via.id)} style={{ cursor: interactiveVia ? (tool === 'select' ? 'move' : 'pointer') : 'default', pointerEvents: allowViaEvents }}>
                    <circle cx={r} cy={r} r={r} fill={fill} stroke={selectedIds.includes(via.id) ? '#000' : 'rgba(0,0,0,0.12)'} strokeWidth={selectedIds.includes(via.id) ? 2 : 1} opacity={0.95} />
                    <text x={via.w + 4} y={r + 3} fontSize={10} fill="#111827" style={{ pointerEvents: 'none' }}>{`${topLayerName}?${bottomLayerName}`}</text>
                  </g>
                )
              })
            }, [shapes, layersMeta, selectedIds, tool, violations, layer, activeLayers, currentWire, gridStepPx, viewTick])}()
            {/* Group outlines */}
            {React.useMemo(() => groups.map((g) => {
              const members = shapes.filter(s => g.memberIds.includes(s.id))
              if (members.length === 0) return null
              const xs = members.map(m => m.x)
              const ys = members.map(m => m.y)
              const ws = members.map(m => m.x + (m.w || 0))
              const hs = members.map(m => m.y + (m.h || 0))
              const minX = xs.length ? Math.min(...xs) : 0
              const minY = ys.length ? Math.min(...ys) : 0
              const maxX = ws.length ? Math.max(...ws) : 0
              const maxY = hs.length ? Math.max(...hs) : 0
              return (
                <g key={g.id} pointerEvents="none">
                  <rect x={minX - 6} y={minY - 6} width={maxX - minX + 12} height={maxY - minY + 12} fill="none" stroke={g.locked ? '#f97316' : '#3b82f6'} strokeDasharray="6 4" strokeWidth={1.5} opacity={0.9} />
                  <text x={minX} y={minY - 8} fontSize={11} fill={g.locked ? '#f97316' : '#3b82f6'}>{g.locked ? '?? Group' : 'Group'}</text>
                </g>
              )
            }), [groups, shapes])}

            {/* Selection bounding box + resize handles */}
            {(() => {
              const bbox = getSelectionBBox()
              if (!bbox) return null
              const hs = 8
              const cx = bbox.minX + bbox.w / 2
              const cy = bbox.minY + bbox.h / 2
              const singleRectId = selectedIds.length === 1 && shapes.find(s => s.id === selectedIds[0] && s.type === 'rect') ? selectedIds[0] : undefined
              const handle = (x: number, y: number, k: 'nw'|'n'|'ne'|'e'|'se'|'s'|'sw'|'w') => (
                <rect key={`h-${k}`} x={x - (hs/2)} y={y - (hs/2)} width={hs} height={hs} fill="#fff" stroke="#111827" strokeWidth={1} rx={1} style={{ cursor: k === 'n' || k === 's' ? 'ns-resize' : (k === 'e' || k === 'w' ? 'ew-resize' : (k === 'nw' || k === 'se' ? 'nwse-resize' : 'nesw-resize')) }} pointerEvents="all" onMouseDown={(e) => startResize(e, k === 'nw' ? 'nw' : k === 'ne' ? 'ne' : k === 'se' ? 'se' : k === 'sw' ? 'sw' : k as any, singleRectId)} />
              )

              return (
                // group itself should not intercept events; let clicks reach shapes
                <g pointerEvents="none">
                  <rect x={bbox.minX - 6} y={bbox.minY - 6} width={bbox.w + 12} height={bbox.h + 12} fill="none" stroke={'#111827'} strokeDasharray="4 4" strokeWidth={1} rx={4} pointerEvents="none" />

                  {/* corners */}
                  {handle(bbox.minX, bbox.minY, 'nw')}
                  {handle(cx, bbox.minY, 'n')}
                  {handle(bbox.maxX, bbox.minY, 'ne')}
                  {handle(bbox.maxX, cy, 'e')}
                  {handle(bbox.maxX, bbox.maxY, 'se')}
                  {handle(cx, bbox.maxY, 's')}
                  {handle(bbox.minX, bbox.maxY, 'sw')}
                  {handle(bbox.minX, cy, 'w')}
                </g>
              )
            })()}

            {currentWire && (
              <polyline
                points={currentWire.points.map(p => `${p.x},${p.y}`).join(' ')}
                stroke={getLayerActiveColor(currentWire.layer)}
                strokeWidth={Math.max(1, currentWire.width || 1)}
                strokeDasharray="4 4"
                fill="none"
              />
            )}
            {currentRect && (
              <g transform={`translate(${currentRect.x}, ${currentRect.y})`}>
                <rect x={0} y={0} width={currentRect.w} height={currentRect.h} fill={currentRect.fill} stroke="#111827" strokeDasharray="4 4" opacity={0.9} />
              </g>
            )}

            {viaPreview && (
              <g transform={`translate(${viaPreview.x}, ${viaPreview.y})`} pointerEvents="none">
                <circle cx={viaPreview.w / 2} cy={viaPreview.h / 2} r={Math.max(1, viaPreview.w / 2)} fill={viaPreview.fill} stroke="#111827" strokeDasharray="3 3" opacity={0.9} />
                <text x={viaPreview.w + 6} y={(viaPreview.h / 2) + 3} fontSize={10} fill="#111827">preview</text>
              </g>
            )}

            {/* Marquee selection overlay (background drag) */}
            {dragMoveRef.current.dragging && (dragMoveRef.current as any).marquee && (() => {
              const sx = dragMoveRef.current.pointerStartX ?? 0
              const sy = dragMoveRef.current.pointerStartY ?? 0
              const cx = (dragMoveRef.current as any).pointerCurrentX ?? sx
              const cy = (dragMoveRef.current as any).pointerCurrentY ?? sy
              const rx = Math.min(sx, cx)
              const ry = Math.min(sy, cy)
              const rw = Math.abs(cx - sx)
              const rh = Math.abs(cy - sy)
              return <rect x={rx} y={ry} width={rw} height={rh} fill={'rgba(59,130,246,0.08)'} stroke={'rgba(59,130,246,0.32)'} strokeDasharray={'4 4'} pointerEvents={'none'} />
            })()}

            {/* Resize handles for selection (single-shape or group bbox) */}
            {(() => {
              const bbox = getSelectionBBox()
              if (!bbox) return null
              const hs = Math.max(6 / Math.max(1, viewRef.current.k), 4)
              const cx = bbox.minX + bbox.w / 2
              const cy = bbox.minY + bbox.h / 2
              const handles: Array<{ key: string; x: number; y: number; dir: string; cursor: string }> = [
                { key: 'nw', x: bbox.minX, y: bbox.minY, dir: 'nw', cursor: 'nwse-resize' },
                { key: 'n', x: cx, y: bbox.minY, dir: 'n', cursor: 'ns-resize' },
                { key: 'ne', x: bbox.maxX, y: bbox.minY, dir: 'ne', cursor: 'nesw-resize' },
                { key: 'e', x: bbox.maxX, y: cy, dir: 'e', cursor: 'ew-resize' },
                { key: 'se', x: bbox.maxX, y: bbox.maxY, dir: 'se', cursor: 'nwse-resize' },
                { key: 's', x: cx, y: bbox.maxY, dir: 's', cursor: 'ns-resize' },
                { key: 'sw', x: bbox.minX, y: bbox.maxY, dir: 'sw', cursor: 'nesw-resize' },
                { key: 'w', x: bbox.minX, y: cy, dir: 'w', cursor: 'ew-resize' },
              ]
              return handles.map(h => (
                <rect
                  key={h.key + '-handle'}
                  x={h.x - hs / 2}
                  y={h.y - hs / 2}
                  width={hs}
                  height={hs}
                  fill="#fff"
                  stroke="#111827"
                  strokeWidth={1}
                  style={{ cursor: h.cursor }}
                  onMouseDown={(e) => { e.stopPropagation(); startResize(e as any, h.dir as any, getSelectionShapes().length === 1 ? getSelectionShapes()[0].id : undefined) }}
                />
              ))
            })()}
          </g>
        </svg>
      </div>

      {/* resizer: drag to resize right panel */}
      <div onMouseDown={startRightPanelResize} style={{ width: 10, cursor: 'col-resize', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 2 }}>
        <div style={{ width: 2, height: '36%', background: '#e6edf3', borderRadius: 2 }} />
      </div>

      <div style={{ width: rightPanelWidth, minWidth: 120, maxWidth: 800, borderLeft: '1px solid #e6edf3', padding: 12, boxSizing: 'border-box', background: '#fbfdff', display: 'flex', flexDirection: 'column', gap: 12, height: '100vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: 14, fontWeight: 700 }}>Layers</div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button onClick={() => createLayerAndPick()} style={{ padding: '6px 8px', borderRadius: 6 }}>+</button>
            <button onClick={() => { pushHistory(); const allVisible = layersMeta.every(l => l.visible); setLayersMeta(prev => prev.map(x => ({ ...x, visible: !allVisible }))) }} style={{ padding: '6px 8px', borderRadius: 6 }}>{layersMeta.every(l => l.visible) ? '??' : '?????'}</button>
            <button onClick={saveSelectionAsComponent} disabled={!selectedIds.length} style={{ padding: '6px 8px', borderRadius: 6, opacity: selectedIds.length ? 1 : 0.4 }}>??</button>
          </div>
        </div>

        {layersMeta.length === 0 && (
          <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 8 }}>No layers yet. Click + to add one or draw on canvas to auto-create.</div>
        )}

        {layersMeta.length > 0 && (
          <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#1f2937', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Layers</div>
            <button onClick={() => addLayerMeta()} style={{ padding: '5px 10px', borderRadius: 6, background: '#3b82f6', color: '#fff', border: 'none', fontSize: 11, fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#2563eb' }} onMouseLeave={(e) => { e.currentTarget.style.background = '#3b82f6' }}>+ Add</button>
          </div>
        )}

        {layersMeta.map((l, idx) => (
          <div key={l.id} onClick={(e) => handleLayerClick(e, l, idx)} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '8px', borderRadius: 6, background: activeLayers.includes(l.id) ? '#dbeafe' : '#f3f4f6', border: activeLayers.includes(l.id) ? '1.5px solid #3b82f6' : '1px solid #e5e7eb', cursor: 'pointer', transition: 'all 0.2s', marginBottom: 4 }} onMouseEnter={(e) => { if (!activeLayers.includes(l.id)) { e.currentTarget.style.background = '#e5e7eb'; e.currentTarget.style.borderColor = '#d1d5db' } }} onMouseLeave={(e) => { if (!activeLayers.includes(l.id)) { e.currentTarget.style.background = '#f3f4f6'; e.currentTarget.style.borderColor = '#e5e7eb' } }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'center' }}>
              <button onClick={(e) => { e.stopPropagation(); toggleLayerVisibility(l.id) }} style={{ width: 30, height: 30, borderRadius: 6, background: l.visible ? '#c7d2fe' : '#fecaca', border: 'none', fontSize: 16, cursor: 'pointer', transition: 'all 0.2s', padding: 0 }} onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.8' }} onMouseLeave={(e) => { e.currentTarget.style.opacity = '1' }}>{l.visible ? '??' : '??'}</button>
              <div style={{ display: 'flex', gap: 2 }}>
                <button onClick={(e) => { e.stopPropagation(); if (idx > 0) { pushHistory(); setLayersMeta(prev => { const a = [...prev]; [a[idx - 1], a[idx]] = [a[idx], a[idx - 1]]; return a }) } }} style={{ padding: '4px 6px', borderRadius: 4, background: '#f0fdf4', border: '1px solid #86efac', fontSize: 11, cursor: 'pointer', transition: 'all 0.2s', lineHeight: 1 }} onMouseEnter={(e) => { e.currentTarget.style.background = '#dcfce7' }} onMouseLeave={(e) => { e.currentTarget.style.background = '#f0fdf4' }}>?</button>
                <button onClick={(e) => { e.stopPropagation(); if (idx < layersMeta.length - 1) { pushHistory(); setLayersMeta(prev => { const a = [...prev]; [a[idx + 1], a[idx]] = [a[idx], a[idx + 1]]; return a }) } }} style={{ padding: '4px 6px', borderRadius: 4, background: '#f0fdf4', border: '1px solid #86efac', fontSize: 11, cursor: 'pointer', transition: 'all 0.2s', lineHeight: 1 }} onMouseEnter={(e) => { e.currentTarget.style.background = '#dcfce7' }} onMouseLeave={(e) => { e.currentTarget.style.background = '#f0fdf4' }}>?</button>
              </div>
            </div>

            <div style={{ flex: 1, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', minWidth: 0 }}>
              <div style={{ width: 14, height: 14, background: getLayerActiveColor(l.id), borderRadius: 3, border: '1.5px solid rgba(0,0,0,0.1)', boxShadow: '0 1px 2px rgba(0,0,0,0.05)', flexShrink: 0 }} />
              <input defaultValue={l.name} onBlur={(e) => renameLayer(l.id, e.target.value)} onClick={(e) => e.stopPropagation()} style={{ border: 'none', background: 'transparent', fontSize: 12, fontWeight: 600, color: '#1f2937', flex: 1, outline: 'none', minWidth: 80 }} />

              <select value={l.activeStateId} onChange={(e) => { setLayerActiveState(l.id, e.target.value) }} onClick={(e) => e.stopPropagation()} style={{ padding: '5px 8px', fontSize: 11, borderRadius: 4, border: '1px solid #d1d5db', background: '#fff', cursor: 'pointer', minWidth: 120 }}>
                {l.states.map(s => <option key={s.id} value={s.id}>{s.name + (s.materialId ? ' � ' + (getById(s.materialId)?.name || s.materialId) : '')}</option>)}
              </select>
            </div>

            <input type="color" value={(getLayerActiveState(l.id)?.color) || '#9ca3ff'} onChange={(e) => { updateLayerStateColor(l.id, l.activeStateId || l.states[0].id, e.target.value) }} onClick={(e) => e.stopPropagation()} style={{ width: 26, height: 26, padding: 2, border: '1px solid #d1d5db', borderRadius: 4, background: 'transparent', cursor: 'pointer', flexShrink: 0 }} />

            <button title="Material" onClick={(e) => { e.stopPropagation(); const sid = l.activeStateId || l.states[0].id; setPickingMaterialForExisting({ layerId: l.id, stateId: sid }) }} style={{ padding: '5px 6px', borderRadius: 4, background: '#f3f4f6', border: '1px solid #d1d5db', fontSize: 11, cursor: 'pointer', transition: 'all 0.2s', flexShrink: 0 }} onMouseEnter={(e) => { e.currentTarget.style.background = '#e5e7eb' }} onMouseLeave={(e) => { e.currentTarget.style.background = '#f3f4f6' }}>??</button>

            <button title="Add" onClick={(e) => { e.stopPropagation(); setPickingMaterialForLayer(l.id) }} style={{ padding: '5px 6px', borderRadius: 4, background: '#f3f4f6', border: '1px solid #d1d5db', fontSize: 11, cursor: 'pointer', transition: 'all 0.2s', flexShrink: 0 }} onMouseEnter={(e) => { e.currentTarget.style.background = '#e5e7eb' }} onMouseLeave={(e) => { e.currentTarget.style.background = '#f3f4f6' }}>+</button>

            <button onClick={(e) => { e.stopPropagation(); deleteLayerMeta(l.id) }} style={{ padding: '5px 8px', borderRadius: 6, background: '#fee2e2', border: '1px solid #fecaca', fontSize: 11, cursor: 'pointer', transition: 'all 0.2s', color: '#991b1b', flexShrink: 0 }} onMouseEnter={(e) => { e.currentTarget.style.background = '#fecaca' }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fee2e2' }}>??</button>
          </div>
        ))}

        <MaterialLibrary open={!!pickingMaterialForLayer} onClose={() => setPickingMaterialForLayer(null)} onSelect={(m) => {
          const layerId = pickingMaterialForLayer
          if (!layerId) return
          pushHistory()
          setLayersMeta(prev => prev.map(l => {
            if (l.id !== layerId) return l
            const id = `${l.id}-s${Date.now()}`
            // Use next palette color for new material state
            const existingColors = l.states.map(s => s.color)
            const newColor = getNextStateColor(existingColors, l.states.length)
            const newState = { id, name: m.name || 'state', color: newColor, materialId: m.id }
            // if layer has only a generic auto name (Layer N) or is empty, adopt the material name
            let newName = l.name
            if (!newName || /^Layer\s*\d+$/i.test(newName)) {
              newName = m.name || newName || ''
            }
            return { ...l, name: newName, states: [...l.states, newState], activeStateId: id }
          }))
          setPickingMaterialForLayer(null)
        }} />

        <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 8 }}>Active: <strong>{activeLayers.length === 1 ? (layersMeta.find(x => x.id === activeLayers[0])?.name || '-') : `${layersMeta.find(x => x.id === activeLayers[0])?.name || '-'} +${activeLayers.length - 1}`}</strong></div>

        {/* Side-view toggle */}
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button onClick={() => setSideViewOpen(s => !s)} style={{ flex: 1, padding: 8, borderRadius: 6 }}>{sideViewOpen ? '?? Samping: On' : '?? Samping'}</button>
          <button onClick={() => { setSideViewOpen(true); setSideViewFloating(f => !f); setSideViewMaximized(false) }} style={{ padding: 8, borderRadius: 6 }}>{/* Pop-out / float */}??</button>
          <button onClick={() => { setSideViewOpen(true); setSideViewFloating(true); setSideViewMaximized(s => !s) }} style={{ padding: 8, borderRadius: 6 }}>{sideViewMaximized ? '??' : '?'}</button>
        </div>

        {savedGroups.length > 0 && (
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, marginTop: 12 }}>Components</div>
            {savedGroups.map(g => (
              <div key={g.id} style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '6px 8px', borderRadius: 6, background: '#fff' }}>
                <div style={{ flex: 1, fontSize: 13 }}>{g.name}</div>
                <button onClick={() => { setClipboard({ shapes: JSON.parse(JSON.stringify(g.shapes)) }); }} style={{ padding: '4px 6px', borderRadius: 6 }}>??</button>
                <button onClick={() => exportSavedGroup(g)} style={{ padding: '4px 6px', borderRadius: 6 }}>??</button>
                <button onClick={() => deleteSavedGroup(g.id)} style={{ padding: '4px 6px', borderRadius: 6 }}>???</button>
              </div>
            ))}
          </div>
        )}

        {sideViewOpen && (
          <div style={{ marginTop: 10, padding: 8, background: '#fff', borderRadius: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <div style={{ fontSize: 12, fontWeight: 600 }}>Side view (stackup)</div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <button onClick={() => setSideViewScale(s => Math.max(0.25, +(s / 1.25).toFixed(2)))} style={{ padding: '4px 8px', borderRadius: 6 }}>-</button>
                  <button onClick={() => setSideViewScale(s => Math.min(8, +(s * 1.25).toFixed(2)))} style={{ padding: '4px 8px', borderRadius: 6 }}>+</button>
                  <button onClick={() => setSideViewScale(1)} style={{ padding: '4px 8px', borderRadius: 6 }}>Reset</button>

                  {/* Full-layer slice inspection toggle */}
                  <button onClick={() => setSideViewFullLayer(v => !v)} style={{ marginLeft: 8, padding: '4px 8px', borderRadius: 6, background: sideViewFullLayer ? '#ecfdf5' : undefined }}>{sideViewFullLayer ? 'Full layer: On' : 'Full layer'}</button>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexDirection: 'column' }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input type="range" min={0.25} max={8} step={0.25} value={sideViewScale} onChange={(e) => setSideViewScale(Number(e.target.value))} style={{ width: 120 }} />
                  <div style={{ fontSize: 12, color: '#6b7280' }}>{sideViewScale}�</div>
                </div>

                {/* slice selector (visible when full-layer enabled and footprint selected) */}
                {sideViewFullLayer && getSelectionBBox() && (
                  <div style={{ display: 'flex', gap: 6, marginTop: 6, alignItems: 'center' }}>
                    {Array.from({ length: sideViewSlices }, (_, i) => (
                      <button key={i} onClick={() => setSideViewSliceIndex(i + 1)} style={{ padding: '4px 8px', borderRadius: 6, background: sideViewSliceIndex === i + 1 ? '#eef2ff' : undefined }}>{i + 1}</button>
                    ))}
                    <div style={{ marginLeft: 6, fontSize: 11, color: '#6b7280' }}>slice {sideViewSliceIndex}/{sideViewSlices}</div>
                  </div>
                )}
              </div>
            </div>

            {(() => {
              const bbox = getSelectionBBox()
              const selLayers = selectedLayersSet()

              // If nothing selected, show empty placeholder (don't draw stacks)
              if (!bbox) {
                return (
                  <div style={{ padding: 24, minHeight: 120, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9ca3af' }}>
                    Pilih area atau group terlebih dahulu � side view kosong sampai ada pilihan.
                  </div>
                )
              }

              // visual layout
              const layerHeightPx = 18
              const totalH = layersMeta.length * layerHeightPx
              const svgW = 420
              const leftSvgW = Math.max(160, Math.floor(svgW * 0.55))
              const rightW = svgW - leftSvgW - 12

              // compute selected layer index range (for grouped cross-section highlight)
              const selIdxs = Array.from(selLayers).map(id => layersMeta.findIndex(x => x.id === id)).filter(i => i >= 0)
              const hasSel = selIdxs.length > 0 && !!bbox
              const minSelIdx = hasSel ? Math.min(...selIdxs) : -1
              const maxSelIdx = hasSel ? Math.max(...selIdxs) : -1

              const vp = getViewportPhysicalSize()
              const markerWidth = bbox && vp.w > 0 ? Math.min(leftSvgW - 48, Math.max(12, (bbox.w / Math.max(1, vp.w)) * (leftSvgW - 48))) : Math.min(120, leftSvgW - 48)

              // --- compute per-layer thickness (meters) from shapes that intersect the selected bbox ---
              const layerThicknessMeters: number[] = layersMeta.map((lm) => {
                if (!bbox) return 0
                const shapesOnLayer = shapes.filter(s => (
                    (s.type === 'rect' && (s as RectShape).layer === lm.id) ||
                    (s.type === 'text' && s.layer === lm.id) ||
                    (s.type === 'image' && s.layer === lm.id) ||
                    (s.type === 'via' && ((s as ViaShape).topLayer === lm.id || (s as ViaShape).bottomLayer === lm.id))
                  ) && !((s as any).x + (s as any).w < bbox.minX || (s as any).x > bbox.maxX || (s as any).y + (s as any).h < bbox.minY || (s as any).y > bbox.maxY)) as any[]
                const ths = shapesOnLayer.map(r => r.thicknessMeters || 0)
                return ths.length ? Math.max(...ths) : 0
              })

              const totalStackThickness = layerThicknessMeters.reduce((a, b) => a + b, 0)
              const hasThicknessData = totalStackThickness > 0

              // layout the stack visualization: reserve full height == totalH so vertical alignment matches layer list
              const stackSvgH = totalH
              const minZeroPx = 2
              const positiveTotal = layerThicknessMeters.reduce((a, b) => a + (b > 0 ? b : 0), 0)
              const zeroCount = layerThicknessMeters.filter(v => v <= 0).length
              const availableForPositive = Math.max(stackSvgH - zeroCount * minZeroPx, 1)

              const layerHeightsPx = layerThicknessMeters.map(v => {
                if (!hasThicknessData) return 2
                if (v <= 0) return minZeroPx
                return Math.max(2, (v / Math.max(1e-12, positiveTotal)) * availableForPositive)
              })

              // --- shapes intersecting selection (for position/size/gap details) ---
              const shapesInSelection = bbox ? shapes.filter(s => (
                    s.type === 'rect' || s.type === 'text' || s.type === 'image' || s.type === 'via'
                  ) && !((s as any).x + (s as any).w < bbox.minX || (s as any).x > bbox.maxX || (s as any).y + (s as any).h < bbox.minY || (s as any).y > bbox.maxY)) as any[] : []

              // produce clipped / normalized view info for each shape (clipped to selection footprint)
              const clippedShapes = shapesInSelection.map(r => {
                const vx = Math.max(r.x, bbox!.minX)
                const vx2 = Math.min(r.x + r.w, bbox!.maxX)
                const vw = Math.max(0, vx2 - vx)
                const relX = bbox ? (vx - bbox.minX) / Math.max(1, bbox.w) : 0
                const relW = bbox ? vw / Math.max(1, bbox.w) : 0
                return { ...r, visibleX: vx, visibleW: vw, visRelX: relX, visRelW: relW }
              })

              // compute minimum horizontal gap per layer using clipped shapes
              const layerGaps = layersMeta.map(lm => {
                const rects = clippedShapes.filter(r => r.layer === lm.id && r.visibleW > 0).slice().sort((a, b) => a.visibleX - b.visibleX)
                if (rects.length < 2) return { layerId: lm.id, minGap: null, pairs: [] as Array<{a: any,b: any,gap:number}> }
                let minGap = Infinity
                const pairs: Array<{a: any,b: any,gap:number}> = []
                for (let i = 0; i < rects.length - 1; i++) {
                  const a = rects[i]
                  const b = rects[i + 1]
                  const gap = Math.max(0, b.visibleX - (a.visibleX + a.visibleW))
                  pairs.push({ a, b, gap })
                  if (gap < minGap) minGap = gap
                }
                return { layerId: lm.id, minGap: minGap === Infinity ? null : Math.max(0, minGap), pairs }
              })
              const allGaps = layerGaps.map(g => g.minGap).filter((v): v is number => typeof v === 'number')
              const globalMinGap = allGaps.length ? Math.min(...allGaps) : null

              // --- Slice / full-layer mode: compute per-slice (X) vertical stack for selected slice index ---
              const sliceCount = Math.max(1, sideViewSlices)
              const sliceIdx = Math.min(sliceCount, Math.max(1, sideViewSliceIndex))
              const sliceRel = bbox ? ((sliceIdx - 0.5) / sliceCount) : 0

              const sliceStackThicknessMeters = layersMeta.map(lm => {
                const rects = clippedShapes.filter(r => r.layer === lm.id)
                const hits = rects.filter(r => (sliceRel >= r.visRelX && sliceRel <= (r.visRelX + r.visRelW)))
                return hits.length ? Math.max(...hits.map(h => h.thicknessMeters || 0)) : 0
              })

              const shapesPerLayerCount = layersMeta.map(lm => clippedShapes.filter(r => r.layer === lm.id).length)
              const shapesIntersectSliceCount = layersMeta.map(lm => clippedShapes.filter(r => (sliceRel >= r.visRelX && sliceRel <= (r.visRelX + r.visRelW)) && r.layer === lm.id).length)

              // --- compute columns (lateral positions) from clipped shapes to render per-footprint stacked columns ---
              const centerKeys = Array.from(new Set(clippedShapes.map(r => Math.round(((r.visRelX + (r.visRelW / 2)) * 1e6))))).map(k => k / 1e6).sort((a, b) => a - b)
              const columns = centerKeys.map(center => {
                const perLayer = layersMeta.map(lm => {
                  const hits = clippedShapes.filter(r => r.layer === lm.id && center >= r.visRelX && center <= (r.visRelX + r.visRelW))
                  return hits.length ? Math.max(...hits.map(h => h.thicknessMeters || 0)) : 0
                })
                const total = perLayer.reduce((a, b) => a + b, 0)
                return { center, perLayer, total }
              })
              const maxColumnTotal = Math.max(1e-12, ...(columns.map(c => c.total)))

              const scaledTotalH = Math.max(40, Math.min(800, stackSvgH * sideViewScale))

              // compute display heights depending on mode (aggregate vs slice)
              const displayLayerThicknessMeters = sideViewFullLayer ? sliceStackThicknessMeters : layerThicknessMeters
              const displayPositiveTotal = displayLayerThicknessMeters.reduce((a, b) => a + (b > 0 ? b : 0), 0)
              const displayLayerHeightsPx = displayLayerThicknessMeters.map(v => {
                if (displayPositiveTotal <= 0) return 2
                if (v <= 0) return 2
                return Math.max(2, (v / Math.max(1e-12, displayPositiveTotal)) * availableForPositive)
              })

              return (
                <div>
                  <div style={{ width: '100%', height: Math.min(360, scaledTotalH), overflow: 'auto' }}>
                    <div style={{ transform: `scale(${sideViewScale})`, transformOrigin: 'top left', paddingBottom: 6 }}>
                      <div style={{ display: 'flex', gap: 12 }}>
                        {/* Left: layer names + footprint marker */}
                        <svg width={leftSvgW} height={totalH} style={{ border: '1px solid #eef2f7', borderRadius: 6, background: '#fff' }}>
                          {layersMeta.map((lm, i) => {
                            const y = totalH - (i + 1) * layerHeightPx
                            const isSel = selLayers.has(lm.id)
                            return (
                              <g key={lm.id}>
                                <rect x={8} y={y} width={leftSvgW - 16} height={layerHeightPx - 2} fill={getLayerActiveColor(lm.id)} opacity={isSel ? 1 : 0.32} stroke={isSel ? '#111827' : 'rgba(0,0,0,0.06)'} rx={4} />
                                <text x={12} y={y + (layerHeightPx / 2) + 4} fontSize={11} fill="#fff" style={{ pointerEvents: 'none' }}>{lm.name}</text>
                              </g>
                            )
                          })}

                          {/* Group footprint / cross-section highlight (vertical slice across selected layers) */}
                          {hasSel && (
                            (() => {
                              const topY = totalH - (maxSelIdx + 1) * layerHeightPx + 3
                              const height = (maxSelIdx - minSelIdx + 1) * layerHeightPx - 6
                              const x = (leftSvgW - markerWidth) / 2
                              return (
                                <g>
                                  <rect x={x} y={topY} width={markerWidth} height={height} fill={'rgba(59,130,246,0.12)'} stroke={'#3b82f6'} strokeDasharray={'4 4'} rx={6} />
                                  <text x={x + 6} y={topY + 14} fontSize={11} fill={'#1f2937'}>{`Group footprint: ${formatNumberWithBestUnit(bbox!.w, gridSizeUnit).text} � ${formatNumberWithBestUnit(bbox!.h, gridSizeUnit).text}`}</text>
                                </g>
                              )
                            })()
                          )}

                          {/* draw clipped markers and gap indicators for each rect in selection */}
                          {clippedShapes.map(r => {
                            const idx = layersMeta.findIndex(x => x.id === r.layer)
                            const y = totalH - (idx + 1) * layerHeightPx + 4
                            const w = Math.max(2, Math.min(leftSvgW - 40, r.visRelW * (leftSvgW - 48)))
                            const x = Math.max(12, r.visRelX * (leftSvgW - 48) + 12)
                            return <rect key={r.id + '-mark'} x={x} y={y} width={w} height={layerHeightPx - 10} fill={'rgba(0,0,0,0.12)'} stroke={'rgba(0,0,0,0.06)'} rx={2} />
                          })}

                          {/* draw gap markers per layer (between adjacent clipped rects) */}
                          {layerGaps.map(lg => {
                            if (!lg.pairs || lg.pairs.length === 0) return null
                            const idx = layersMeta.findIndex(x => x.id === lg.layerId)
                            const y = totalH - (idx + 1) * layerHeightPx + 2
                            return (
                              <g key={`gaps-${lg.layerId}`}>
                                {lg.pairs.map((p: any, i: number) => {
                                  if (p.gap <= 0) return null
                                  const relX = ((p.a.visibleX + p.a.visibleW) - (bbox!.minX)) / Math.max(1, bbox!.w)
                                  const relW = p.gap / Math.max(1, bbox!.w)
                                  const gx = Math.max(12, relX * (leftSvgW - 48) + 12)
                                  const gw = Math.max(2, relW * (leftSvgW - 48))
                                  return (
                                    <g key={`gap-${lg.layerId}-${i}`}>
                                      <rect x={gx} y={y} width={gw} height={layerHeightPx - 14} fill={'rgba(239,68,68,0.06)'} stroke={'rgba(239,68,68,0.18)'} rx={1} />
                                      <text x={gx + (gw / 2)} y={y - 2} fontSize={9} fill={'#b91c1c'} textAnchor="middle">{formatNumberWithBestUnit(p.gap, gridSizeUnit).text}</text>
                                    </g>
                                  )
                                })}
                              </g>
                            )
                          })}
                        </svg>

                        {/* Right: stacked thickness visualization (scaled to real thicknessMeters) */}
                        <div style={{ width: rightW, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                          <svg width={rightW} height={stackSvgH} style={{ border: '1px solid #eef2f7', borderRadius: 6, background: '#fff' }}>
                            {/* draw stacked segments from bottom -> top */}
                            {(() => {
                              let y = stackSvgH
                              return layersMeta.map((lm, i) => {
                                const h = displayLayerHeightsPx[i]
                                y -= h
                                const isSel = selLayers.has(lm.id)
                                return (
                                  <g key={`stack-${lm.id}`}>
                                    <rect x={8} y={y} width={rightW - 24} height={Math.max(1, h)} fill={getLayerActiveColor(lm.id)} opacity={isSel ? 1 : 0.86} stroke={isSel ? '#111827' : 'rgba(0,0,0,0.06)'} rx={2} />
                                    <text x={rightW - 8} y={y + (Math.max(1, h) / 2) + 4} fontSize={10} fill={'#111827'} textAnchor="end">{displayLayerThicknessMeters[i] > 0 ? formatNumberWithBestUnit(displayLayerThicknessMeters[i], 'm').text : '-'}</text>

                                    {/* per-layer mini-slabs (show multiple rects on same layer) */}
                                    {sideViewFullLayer && (() => {
                                      const layerRects = clippedShapes.filter(r => r.layer === lm.id && r.visibleW > 0)
                                      if (!layerRects.length) return null
                                      const mmX = 16
                                      const mmWidth = Math.max(24, rightW - 64)
                                      const miniH = Math.min(12, Math.max(6, Math.floor(Math.max(1, h) / 2)))
                                      return (
                                        <g>
                                          {layerRects.map(r => {
                                            const mmRectX = mmX + r.visRelX * mmWidth
                                            const mmRectW = Math.max(2, r.visRelW * mmWidth)
                                            return <rect key={r.id + '-mini'} x={mmRectX} y={y + (Math.max(1, h) / 2) - (miniH / 2)} width={mmRectW} height={miniH} fill={r.fill || 'rgba(0,0,0,0.12)'} stroke={'rgba(0,0,0,0.12)'} rx={1} />
                                          })}
                                          {layerRects.length > 1 && <text x={rightW - 36} y={y + 12} fontSize={9} fill={'#374151'} textAnchor="end">{`x${layerRects.length}`}</text>}
                                        </g>
                                      )
                                    })()}
                                  </g>
                                )
                              })
                            })()}

                            {/* optionally draw a magnified cross-section for a single selected rect */}
                            {shapesInSelection.length === 1 && (() => {
                              const r = shapesInSelection[0]
                              const shapeLayerIdx = Math.max(0, layersMeta.findIndex(x => x.id === r.layer))
                              const aboveLayers = layersMeta.slice(shapeLayerIdx + 1)
                              const belowLayers = layersMeta.slice(0, shapeLayerIdx)
                              const x0 = 12
                              const magW = rightW - 24
                              const magX = x0
                              const magBaseY = stackSvgH - displayLayerHeightsPx.slice(0, shapeLayerIdx).reduce((a, b) => a + b, 0)
                              // draw a highlighted block representing the rect thickness at its layer (uses slice/aggregate mode)
                              const rectH = Math.max(2, displayLayerHeightsPx[shapeLayerIdx])
                              const rectY = magBaseY - rectH
                              return (
                                <g>
                                  <rect x={magX + 6} y={rectY + 6} width={magW - 12} height={rectH - 12} fill={'rgba(16,185,129,0.12)'} stroke={'#10b981'} rx={2} />
                                  <text x={magX + 12} y={rectY + 20} fontSize={11} fill={'#065f46'}>{`W=${formatNumberWithBestUnit(r.w, gridSizeUnit).text} L=${formatNumberWithBestUnit(r.h, gridSizeUnit).text}`}</text>
                                  {sideViewFullLayer && (
                                    <text x={magX + 12} y={rectY + 36} fontSize={11} fill={'#374151'}>{`Shapes on this layer: ${shapesPerLayerCount[shapeLayerIdx]}  |  at-slice count: ${shapesIntersectSliceCount[shapeLayerIdx]}`}</text>
                                  )}
                                </g>
                              )
                            })()}
                          </svg>

                          {/* Group shape side silhouette (replaces stack thickness summary) */}
                          <div style={{ width: '100%', marginTop: 8 }}>
                            {(() => {
                              const layerBaseMeters = layersMeta.map((_, i) => layerThicknessMeters.slice(0, i).reduce((a, b) => a + b, 0))
                              const stackHeightMeters = Math.max(1e-12, layerBaseMeters.reduce((a, b, i) => a + (layerThicknessMeters[i] || 0), 0))
                              const visualH = Math.min(360, Math.max(120, Math.ceil(stackSvgH * Math.max(1, sideViewScale))))
                              const metersPerPx = stackHeightMeters > 0 ? stackHeightMeters / Math.max(1, visualH - 24) : 1
                              const padX = 12
                              const availW = Math.max(80, rightW - padX * 2)

                              return (
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                  <svg width={rightW} height={visualH} style={{ border: '1px solid #eef2f7', borderRadius: 6, background: '#fff' }}>
                                    {layersMeta.map((lm, i) => {
                                      const base = layerBaseMeters[i]
                                      const y = Math.round(visualH - (base / Math.max(1e-12, metersPerPx)))
                                      return (
                                        <g key={`base-${lm.id}`}>
                                          <line x1={padX} x2={rightW - padX} y1={y} y2={y} stroke={'rgba(0,0,0,0.06)'} strokeDasharray={'2 3'} />
                                          <text x={padX + 4} y={y - 4} fontSize={10} fill={'#374151'}>{lm.name}</text>
                                        </g>
                                      )
                                    })}

                                    {clippedShapes.map(r => {
                                      const li = Math.max(0, layersMeta.findIndex(x => x.id === r.layer))
                                      const base = layerBaseMeters[li]
                                      const hMeters = (r.thicknessMeters || layerThicknessMeters[li] || 0)
                                      const hPx = Math.max(1, Math.round(hMeters / Math.max(1e-12, metersPerPx)))
                                      const bottomY = Math.round(visualH - (base / Math.max(1e-12, metersPerPx)))
                                      const topY = Math.max(6, bottomY - hPx)
                                      const x = Math.round(padX + r.visRelX * availW)
                                      const w = Math.max(2, Math.round(r.visRelW * availW))
                                      return (
                                        <g key={`side-shape-${r.id}`}>
                                          <rect x={x} y={topY} width={w} height={Math.max(1, bottomY - topY)} fill={r.fill || 'rgba(17,24,39,0.12)'} stroke={'rgba(0,0,0,0.12)'} rx={2} />
                                          <text x={x + 4} y={topY + 12} fontSize={10} fill={'#111827'}>{r.id}</text>
                                        </g>
                                      )
                                    })}

                                    <g>
                                      <line x1={rightW - padX} x2={rightW - padX} y1={8} y2={visualH - 8} stroke={'rgba(0,0,0,0.06)'} />
                                      <text x={rightW - padX - 6} y={16} fontSize={10} fill={'#6b7280'} textAnchor="end">{formatNumberWithBestUnit(stackHeightMeters, 'm').text}</text>
                                    </g>
                                  </svg>

                                  <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 8 }}>Group shape from side � positions, widths & thickness shown.</div>
                                </div>
                              )
                            })()}
                          </div>

                          {/* Full-layer lateral columns (show per-shape stacked columns when enabled) */}
                          {sideViewFullLayer && columns.length > 0 && (
                            <div style={{ width: '100%', marginTop: 12 }}>
                              <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 6 }}>Per-footprint cross-columns</div>
                              <svg width={rightW} height={140} style={{ border: '1px solid #eef2f7', borderRadius: 6, background: '#fff' }}>
                                {columns.map((c, ci) => {
                                  const cx = 12 + c.center * (rightW - 24)
                                  let y = 130
                                  return (
                                    <g key={`col-${ci}`}>
                                      {c.perLayer.map((th, li) => {
                                        const h = Math.max(2, (th / maxColumnTotal) * 110)
                                        y -= h
                                        return <rect key={`col-${ci}-l-${li}`} x={cx - 8} y={y} width={16} height={h} fill={getLayerActiveColor(layersMeta[li].id)} stroke={'rgba(0,0,0,0.06)'} rx={2} />
                                      })}
                                      <text x={cx} y={128} fontSize={10} textAnchor="middle" fill={'#374151'}>{c.total > 0 ? formatNumberWithBestUnit(c.total, 'm').text : '-'}</text>
                                    </g>
                                  )
                                })}
                              </svg>
                            </div>
                          )}

                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Details: shapes, positions, sizes, gaps */}
                  <div style={{ marginTop: 8, padding: 8, borderRadius: 6, background: '#fff', border: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Footprint & shape details</div>
                    {bbox ? (
                      <div style={{ display: 'flex', gap: 12 }}>
                        <div style={{ flex: 1 }}>
                          {shapesInSelection.length === 0 ? <div style={{ color: '#9ca3af' }}>No shapes inside selection.</div> : (
                            shapesInSelection.map(r => (
                              <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}>
                                <div>
                                  <div style={{ fontSize: 11, fontWeight: 700 }}>{r.id}</div>
                                  <div style={{ fontSize: 11, color: '#6b7280' }}>{layersMeta.find(l => l.id === r.layer)?.name || r.layer}</div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                  <div style={{ fontSize: 11 }}>{formatNumberWithBestUnit(r.w, gridSizeUnit).text} � {formatNumberWithBestUnit(r.h, gridSizeUnit).text}</div>
                                  <div style={{ fontSize: 11, color: '#9ca3af' }}>pos {formatNumberWithBestUnit(r.x, gridSizeUnit).text}, {formatNumberWithBestUnit(r.y, gridSizeUnit).text}</div>
                                  <div style={{ fontSize: 11, color: '#065f46' }}>{r.thicknessMeters ? formatNumberWithBestUnit(r.thicknessMeters, 'm').text : 'thickness: �'}</div>
                                </div>
                              </div>
                            ))
                          )}
                        </div>

                        <div style={{ width: 160 }}>
                          <div style={{ fontSize: 11, color: '#6b7280' }}>Min gap (per layer)</div>
                          <div style={{ marginTop: 6 }}>
                            {layerGaps.map(g => (
                              <div key={g.layerId} style={{ fontSize: 11, marginBottom: 4 }}>{layersMeta.find(x => x.id === g.layerId)?.name}: {g.minGap !== null ? formatNumberWithBestUnit(g.minGap, gridSizeUnit).text : '�'}</div>
                            ))}
                          </div>

                          <div style={{ marginTop: 8, fontSize: 11, color: '#6b7280' }}>Closest gap in footprint</div>
                          <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4 }}>{globalMinGap !== null ? formatNumberWithBestUnit(globalMinGap, gridSizeUnit).text : '�'}</div>
                        </div>
                      </div>
                    ) : (
                      <div style={{ color: '#9ca3af' }}>Pilih area atau group untuk melihat detail posisi, ukuran dan gap.</div>
                    )}
                  </div>
                </div>
              )
            })()}
          </div>
        )}
      </div>

      {/* Floating side-view overlay (top-right or centered when maximized) */}
      {sideViewOpen && sideViewFloating && (() => {
        const bbox = getSelectionBBox()
        const layerHeightPx = 18
        const layerThicknessMetersOverlay: number[] = layersMeta.map((lm) => {
          if (!bbox) return 0
          const shapesOnLayer = shapes.filter(s => (
                    (s.type === 'rect' && (s as RectShape).layer === lm.id) ||
                    (s.type === 'text' && s.layer === lm.id) ||
                    (s.type === 'image' && s.layer === lm.id) ||
                    (s.type === 'via' && ((s as ViaShape).topLayer === lm.id || (s as ViaShape).bottomLayer === lm.id))
                  ) && !((s as any).x + (s as any).w < bbox.minX || (s as any).x > bbox.maxX || (s as any).y + (s as any).h < bbox.minY || (s as any).y > bbox.maxY)) as any[]
          const ths = shapesOnLayer.map(r => r.thicknessMeters || 0)
          return ths.length ? Math.max(...ths) : 0
        })
        const layerBaseMeters = layerThicknessMetersOverlay.map((_, i) => layerThicknessMetersOverlay.slice(0, i).reduce((a, b) => a + b, 0))
        const stackHeightMeters = Math.max(1e-12, layerBaseMeters.reduce((a, b, i) => a + (layerThicknessMetersOverlay[i] || 0), 0))

        const overlayStyle: React.CSSProperties = sideViewMaximized
          ? {
              position: 'fixed',
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
              width: '60vw',
              height: '70vh',
              // always above macro/editor panels
              zIndex: 1400,
              background: '#fff',
              borderRadius: 10,
              boxShadow: '0 12px 40px rgba(2,6,23,0.2)',
              padding: 12,
              overflow: 'auto'
            }
          : {
              position: 'fixed',
              left: sidePanelPos.x,
              top: sidePanelPos.y,
              width: 420,
              height: 360,
              zIndex: 1400,
              // always above macro/editor panels
              background: '#fff',
              borderRadius: 10,
              boxShadow: '0 8px 30px rgba(2,6,23,0.12)',
              padding: 12,
              overflow: 'auto'
            }

        return (
          <div style={overlayStyle}
               onMouseDown={e=>{
                 // only start drag if clicking header area
                 const tgt = e.target as HTMLElement
                 if (tgt.closest('button')) return
                 panelDragRef.current = { type:'side', startX:e.clientX, startY:e.clientY, origX: sidePanelPos.x, origY: sidePanelPos.y }
               }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, cursor:'move' }}>
              <div style={{ fontWeight: 700 }}>Side view (floating)</div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={() => { setSideViewMaximized(s => !s) }} style={{ padding: '6px 8px', borderRadius: 6 }}>{sideViewMaximized ? '??' : '?'}</button>
                <button onClick={() => { setSideViewFloating(false); setSideViewMaximized(false) }} style={{ padding: '6px 8px', borderRadius: 6 }}>?</button>
                <button onClick={() => setSideViewOpen(false)} style={{ padding: '6px 8px', borderRadius: 6 }}>?</button>
              </div>
            </div>

            {!bbox ? (
              <div style={{ color: '#9ca3af', padding: 12 }}>Pilih area atau group terlebih dahulu � side view kosong sampai ada pilihan.</div>
            ) : (
              <div>
                {/* reuse same accurate group-from-side rendering (scaled to overlay size) */}
                {(() => {
                  const visualW = sideViewMaximized ? Math.max(360, window.innerWidth * 0.6 - 48) : Math.max(280, 420 - 48)
                  const visualH = sideViewMaximized ? Math.max(240, window.innerHeight * 0.7 - 48) : 240
                  const metersPerPx = stackHeightMeters > 0 ? stackHeightMeters / Math.max(1, visualH - 24) : 1
                  const padX = 12
                  const availW = Math.max(80, visualW - padX * 2)

                  // clipped shapes for overlay
                  const shapesInSelection = shapes.filter(s => (
                    s.type === 'rect' || s.type === 'text' || s.type === 'image' || s.type === 'via'
                  ) && !((s as any).x + (s as any).w < bbox.minX || (s as any).x > bbox.maxX || (s as any).y + (s as any).h < bbox.minY || (s as any).y > bbox.maxY)) as any[]
                  const clippedShapes = shapesInSelection.map(r => {
                    const vx = Math.max(r.x, bbox.minX)
                    const vx2 = Math.min(r.x + r.w, bbox.maxX)
                    const vw = Math.max(0, vx2 - vx)
                    const relX = (vx - bbox.minX) / Math.max(1, bbox.w)
                    const relW = vw / Math.max(1, bbox.w)
                    return { ...r, visibleX: vx, visibleW: vw, visRelX: relX, visRelW: relW }
                  })

                  return (
                    <div>
                      <svg width={visualW} height={visualH} style={{ border: '1px solid #eef2f7', borderRadius: 6, background: '#fff' }}>
                        {/* layer baselines */}
                        {layersMeta.map((lm, i) => {
                          const base = layerBaseMeters[i]
                          const y = Math.round(visualH - (base / Math.max(1e-12, metersPerPx)))
                          return (
                            <g key={`ov-baseline-${lm.id}`}>
                              <line x1={padX} x2={visualW - padX} y1={y} y2={y} stroke={'rgba(0,0,0,0.06)'} strokeDasharray={'2 3'} />
                              <text x={padX + 4} y={y - 4} fontSize={10} fill={'#374151'}>{lm.name}</text>
                            </g>
                          )
                        })}

                        {/* side blocks */}
                        {clippedShapes.map(r => {
                          const li = Math.max(0, layersMeta.findIndex(x => x.id === r.layer))
                          const base = layerBaseMeters[li]
                          const hMeters = (r.thicknessMeters || layerThicknessMetersOverlay[li] || 0)
                          const hPx = Math.max(1, Math.round(hMeters / Math.max(1e-12, metersPerPx)))
                          const bottomY = Math.round(visualH - (base / Math.max(1e-12, metersPerPx)))
                          const topY = Math.max(6, bottomY - hPx)
                          const x = Math.round(padX + r.visRelX * availW)
                          const w = Math.max(2, Math.round(r.visRelW * availW))
                          return (
                            <g key={`ov-side-shape-${r.id}`}>
                              <rect x={x} y={topY} width={w} height={Math.max(1, bottomY - topY)} fill={r.fill || 'rgba(17,24,39,0.12)'} stroke={'rgba(0,0,0,0.12)'} rx={2} />
                              <text x={x + 4} y={topY + 12} fontSize={10} fill={'#111827'}>{r.id}</text>
                            </g>
                          )
                        })}

                        {/* scale */}
                        <g>
                          <line x1={visualW - padX} x2={visualW - padX} y1={8} y2={visualH - 8} stroke={'rgba(0,0,0,0.06)'} />
                          <text x={visualW - padX - 6} y={16} fontSize={10} fill={'#6b7280'} textAnchor="end">{formatNumberWithBestUnit(stackHeightMeters, 'm').text}</text>
                        </g>
                      </svg>

                      <div style={{ marginTop: 8, display: 'flex', gap: 8, justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ fontSize: 12, color: '#6b7280' }}>{clippedShapes.length} shapes � {formatNumberWithBestUnit(bbox.w, gridSizeUnit).text} � {formatNumberWithBestUnit(bbox.h, gridSizeUnit).text}</div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button onClick={() => { setSideViewMaximized(true) }} style={{ padding: '6px 8px', borderRadius: 6 }}>Maximize (60%)</button>
                          <button onClick={() => { setSideViewMaximized(false); setSideViewFloating(false) }} style={{ padding: '6px 8px', borderRadius: 6 }}>Dock back</button>
                        </div>
                      </div>
                    </div>
                  )
                })()}
              </div>
            )}
          </div>
        )
      })()}

      {/* Via Layer Configuration Dialog */}
      {viaLayerConfigDialog && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.3)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1700
        }}>
          <div style={{
            background: '#fff',
            borderRadius: 12,
            boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
            padding: 24,
            maxWidth: 400,
            width: '90%'
          }}>
            <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 16, color: '#0f172a' }}>?? Connect Via Layers</div>
            <div style={{ fontSize: 12, color: '#64748b', marginBottom: 16 }}>Select which layers this via connects</div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20, maxHeight: 300, overflowY: 'auto' }}>
              {layersMeta.map(layer => (
                <label key={layer.id} style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: 10,
                  borderRadius: 6,
                  background: viaLayerConfigDialog.selectedLayers.includes(layer.id) ? '#dbeafe' : '#f8fafc',
                  cursor: 'pointer',
                  border: '1px solid ' + (viaLayerConfigDialog.selectedLayers.includes(layer.id) ? '#3b82f6' : '#e2e8f0'),
                  transition: 'all 0.2s'
                }}>
                  <input
                    type="checkbox"
                    checked={viaLayerConfigDialog.selectedLayers.includes(layer.id)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setViaLayerConfigDialog(prev => prev ? {
                          ...prev,
                          selectedLayers: [...prev.selectedLayers, layer.id]
                        } : null)
                      } else {
                        setViaLayerConfigDialog(prev => prev ? {
                          ...prev,
                          selectedLayers: prev.selectedLayers.filter(l => l !== layer.id)
                        } : null)
                      }
                    }}
                    style={{ cursor: 'pointer' }}
                  />
                  <div style={{
                    width: 12,
                    height: 12,
                    borderRadius: 2,
                    background: getLayerActiveColor(layer.id),
                    border: '1px solid rgba(0,0,0,0.1)'
                  }} />
                  <span style={{ fontSize: 13, fontWeight: 500, color: '#1f2937' }}>{layer.name}</span>
                </label>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                onClick={() => setViaLayerConfigDialog(null)}
                style={{
                  padding: '10px 16px',
                  borderRadius: 6,
                  border: '1px solid #e5e7eb',
                  background: '#f3f4f6',
                  color: '#374151',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#e5e7eb' }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#f3f4f6' }}
              >
                ? Cancel
              </button>
              <button
                onClick={saveViaLayerConfig}
                disabled={!viaLayerConfigDialog || viaLayerConfigDialog.selectedLayers.length < 2}
                style={{
                  padding: '10px 16px',
                  borderRadius: 6,
                  border: 'none',
                  background: viaLayerConfigDialog && viaLayerConfigDialog.selectedLayers.length >= 2 ? '#3b82f6' : '#d1d5db',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: viaLayerConfigDialog && viaLayerConfigDialog.selectedLayers.length >= 2 ? 'pointer' : 'not-allowed',
                  transition: 'all 0.2s'
                }}
                onMouseEnter={(e) => { if (viaLayerConfigDialog && viaLayerConfigDialog.selectedLayers.length >= 2) e.currentTarget.style.background = '#2563eb' }}
                onMouseLeave={(e) => { if (viaLayerConfigDialog && viaLayerConfigDialog.selectedLayers.length >= 2) e.currentTarget.style.background = '#3b82f6' }}
              >
                ? Save Connection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Context menu (right-click) */}
      {contextMenu.visible && (
        <div style={{ position: 'fixed', left: contextMenu.x, top: contextMenu.y, zIndex: 1600, minWidth: 160, background: '#fff', borderRadius: 6, boxShadow: '0 8px 30px rgba(2,6,23,0.12)', border: '1px solid #eef2f7' }} onMouseDown={(e) => e.stopPropagation()}>
          <div onClick={() => { bringSelectionToFront(); closeContextMenu() }} style={{ padding: 10, cursor: selectedIds.length ? 'pointer' : 'not-allowed', borderBottom: '1px solid #f8fafc', color: selectedIds.length ? undefined : '#9ca3af' }}>?? Bring to front</div>
          <div onClick={() => { sendSelectionToBack(); closeContextMenu() }} style={{ padding: 10, cursor: selectedIds.length ? 'pointer' : 'not-allowed', borderBottom: '1px solid #f8fafc', color: selectedIds.length ? undefined : '#9ca3af' }}>?? Send to back</div>
          <div onClick={() => { deleteSelected(); closeContextMenu() }} style={{ padding: 10, cursor: selectedIds.length ? 'pointer' : 'not-allowed', borderBottom: '1px solid #f8fafc', color: selectedIds.length ? undefined : '#9ca3af' }}>??? Delete</div>
          <div onClick={() => { copySelected(); closeContextMenu() }} style={{ padding: 10, cursor: selectedIds.length ? 'pointer' : 'not-allowed', borderBottom: '1px solid #f8fafc', color: selectedIds.length ? undefined : '#9ca3af' }}>?? Copy</div>
          <div onClick={() => { pasteClipboard(); closeContextMenu() }} style={{ padding: 10, cursor: clipboard ? 'pointer' : 'not-allowed', color: clipboard ? undefined : '#9ca3af' }}>?? Paste</div>
          <div onClick={() => { assignBlockName(); closeContextMenu() }} style={{ padding: 10, cursor: selectedIds.length ? 'pointer' : 'not-allowed', borderBottom: '1px solid #f8fafc', color: selectedIds.length ? undefined : '#9ca3af' }}>?? Block�</div>
          <div onClick={() => { assignLabel(); closeContextMenu() }} style={{
            padding: 10,
            cursor: selectedIds.length && selectedIds.every(id => shapes.find(s => s.id === id)?.type === 'rect') ? 'pointer' : 'not-allowed',
            borderBottom: '1px solid #f8fafc',
            color: selectedIds.length && selectedIds.every(id => shapes.find(s => s.id === id)?.type === 'rect') ? undefined : '#9ca3af'
          }}>??? Tag</div>
          {(() => {
            const isViaSelected = contextMenu.targetId && shapes.find(s => s.id === contextMenu.targetId)?.type === 'via'
            return isViaSelected ? (
              <div onClick={() => { openViaLayerConfig(); closeContextMenu() }} style={{ padding: 10, cursor: 'pointer', borderBottom: '1px solid #f8fafc' }}>?? Connect Layers</div>
            ) : null
          })()}
          <div onClick={() => { exportBlock(); closeContextMenu() }} style={{ padding: 10, cursor: selectedIds.length ? 'pointer' : 'not-allowed', color: selectedIds.length ? undefined : '#9ca3af' }}>?? Export Block</div>
          <div onClick={() => { saveSelectionAsComponent(); closeContextMenu() }} style={{ padding: 10, cursor: selectedIds.length ? 'pointer' : 'not-allowed', color: selectedIds.length ? undefined : '#9ca3af' }}>?? Save Component</div>
          {contextMenuGroupControls}
        </div>
      )}
    </div>
  )
}

