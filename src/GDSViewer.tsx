import React, { useEffect, useRef, useState } from 'react'
import { LOG_CATEGORIES, logger } from './utils/logger'

interface GDSElement {
  type: 'boundary' | 'path'
  layer: number
  datatype: number
  points: Array<{ x: number; y: number }>
  width?: number
}

interface GDSCell {
  name: string
  elements: GDSElement[]
  bbox?: { minX: number; minY: number; maxX: number; maxY: number }
}

interface GDSViewerProps {
  gdsFile?: File | Blob
  gdsUrl?: string
  gdsData?: Uint8Array
  title?: string
}

const parseGDSBinary = (buffer: ArrayBuffer): { cells: GDSCell[]; libName?: string } => {
  const view = new DataView(buffer)
  const cells: GDSCell[] = []
  let pos = 0
  let libName = 'Unknown'
  let currentCell: GDSCell | null = null

  const readShort = () => {
    const val = view.getInt16(pos, false)
    pos += 2
    return val
  }

  const readInt = () => {
    const val = view.getInt32(pos, false)
    pos += 4
    return val
  }

  const readByte = () => {
    const val = view.getUint8(pos)
    pos += 1
    return val
  }

  const readString = (len: number) => {
    let str = ''
    for (let i = 0; i < len; i++) {
      str += String.fromCharCode(readByte())
    }
    return str
  }

  try {
    while (pos < buffer.byteLength - 4) {
      const recLen = readShort()
      if (recLen < 4) break

      const recType = readByte()
      const dataType = readByte()

      const dataLen = recLen - 4
      const dataStart = pos

      if (recType === 0 && dataType === 2) {
        // LIBNAME
        const name = readString(dataLen)
        libName = name.trim()
      } else if (recType === 5 && dataType === 2) {
        // STRNAME - start of cell
        const cellName = readString(dataLen).trim()
        currentCell = { name: cellName, elements: [] }
      } else if (recType === 7) {
        // ENDSTR - end of cell
        if (currentCell) {
          // Calculate bounding box
          let minX = Infinity,
            minY = Infinity,
            maxX = -Infinity,
            maxY = -Infinity
          currentCell.elements.forEach((el) => {
            el.points.forEach((p) => {
              minX = Math.min(minX, p.x)
              minY = Math.min(minY, p.y)
              maxX = Math.max(maxX, p.x)
              maxY = Math.max(maxY, p.y)
            })
          })
          if (minX !== Infinity) {
            currentCell.bbox = { minX, minY, maxX, maxY }
          }
          cells.push(currentCell)
          currentCell = null
        }
      } else if (recType === 4 && dataType === 1) {
        // XY coordinates
        const points: Array<{ x: number; y: number }> = []
        let coordPos = dataStart
        while (coordPos < pos + dataLen - 8) {
          const x = view.getInt32(coordPos, false)
          coordPos += 4
          const y = view.getInt32(coordPos, false)
          coordPos += 4
          points.push({ x: x / 1000, y: y / 1000 })
        }
        if (currentCell && currentCell.elements.length > 0) {
          const lastEl = currentCell.elements[currentCell.elements.length - 1]
          lastEl.points = points
        }
      } else if (recType === 8 && dataType === 2) {
        // BGNSTR
        if (currentCell) {
          currentCell.elements.push({
            type: 'boundary',
            layer: 1,
            datatype: 0,
            points: [],
          })
        }
      } else if (recType === 13 && dataType === 2) {
        // LAYER
        if (currentCell && currentCell.elements.length > 0) {
          currentCell.elements[currentCell.elements.length - 1].layer = readShort()
        } else {
          pos += 2
        }
      } else if (recType === 14 && dataType === 2) {
        // DATATYPE
        if (currentCell && currentCell.elements.length > 0) {
          currentCell.elements[currentCell.elements.length - 1].datatype = readByte()
        } else {
          pos += 1
        }
      } else {
        pos += dataLen
      }
    }
  } catch (err) {
    logger.error(LOG_CATEGORIES.EXPORT, 'GDS parse error:', err)
  }

  return { cells, libName }
}

export const GDSViewer: React.FC<GDSViewerProps> = ({ gdsFile, gdsUrl, gdsData, title = 'GDS Viewer' }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [cells, setCells] = useState<GDSCell[]>([])
  const [selectedCell, setSelectedCell] = useState<string>('')
  const [zoom, setZoom] = useState(1)
  const [panX, setPanX] = useState(0)
  const [panY, setPanY] = useState(0)
  const [libName, setLibName] = useState('Unknown')
  const [error, setError] = useState('')

  useEffect(() => {
    const loadGDS = async () => {
      try {
        let buffer: ArrayBufferLike
        
        if (gdsData) {
          buffer = gdsData.buffer.slice(gdsData.byteOffset, gdsData.byteOffset + gdsData.byteLength)
        } else if (gdsFile) {
          buffer = await gdsFile.arrayBuffer()
        } else if (gdsUrl) {
          const response = await fetch(gdsUrl)
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          buffer = await response.arrayBuffer()
        } else {
          return
        }

        const { cells: parsedCells, libName: parsedLibName } = parseGDSBinary(buffer as ArrayBuffer)
        setCells(parsedCells)
        setLibName(parsedLibName)
        if (parsedCells.length > 0) {
          setSelectedCell(parsedCells[0].name)
        }
        setError('')
      } catch (err) {
        logger.error(LOG_CATEGORIES.EXPORT, 'GDS load error:', err)
        setError(`Error loading GDS: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    loadGDS()
  }, [gdsData, gdsFile, gdsUrl])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !selectedCell) return

    const cell = cells.find((c) => c.name === selectedCell)
    if (!cell || cell.elements.length === 0) {
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#f5f5f5'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = '#999'
      ctx.font = '14px monospace'
      ctx.fillText('No geometry data', 20, 30)
      return
    }

    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    const bbox = cell.bbox
    if (!bbox) return

    const padding = 40
    const width = canvas.width - padding * 2
    const height = canvas.height - padding * 2
    const bboxWidth = bbox.maxX - bbox.minX || 1
    const bboxHeight = bbox.maxY - bbox.minY || 1
    const scaleX = width / bboxWidth
    const scaleY = height / bboxHeight
    const scale = Math.min(scaleX, scaleY) * zoom

    const centerX = canvas.width / 2
    const centerY = canvas.height / 2
    const offsetX = centerX - ((bbox.minX + bbox.maxX) / 2) * scale + panX
    const offsetY = centerY + ((bbox.minY + bbox.maxY) / 2) * scale + panY

    // Draw grid
    ctx.strokeStyle = '#e0e0e0'
    ctx.lineWidth = 0.5
    for (let x = Math.floor(bbox.minX / 100) * 100; x <= bbox.maxX; x += 100) {
      const px = offsetX + x * scale
      ctx.beginPath()
      ctx.moveTo(px, offsetY - (bbox.maxY - bbox.minY) * scale)
      ctx.lineTo(px, offsetY)
      ctx.stroke()
    }

    // Draw elements with layer colors
    const layerColors: Record<number, string> = {
      1: '#ff6b6b',
      2: '#4ecdc4',
      10: '#45b7d1',
      20: '#96ceb4',
      30: '#ffeaa7',
      50: '#dfe6e9',
    }

    cell.elements.forEach((el) => {
      const color = layerColors[el.layer] || '#' + Math.random().toString(16).slice(2, 8)
      ctx.fillStyle = color + '40'
      ctx.strokeStyle = color
      ctx.lineWidth = 1

      if (el.type === 'boundary' && el.points.length > 0) {
        ctx.beginPath()
        ctx.moveTo(
          offsetX + el.points[0].x * scale,
          offsetY - el.points[0].y * scale
        )
        for (let i = 1; i < el.points.length; i++) {
          ctx.lineTo(
            offsetX + el.points[i].x * scale,
            offsetY - el.points[i].y * scale
          )
        }
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
      }
    })

    // Draw labels
    ctx.fillStyle = '#333'
    ctx.font = 'bold 12px monospace'
    ctx.fillText(`Cell: ${cell.name}`, 10, 20)
    ctx.font = '10px monospace'
    ctx.fillText(`Library: ${libName}`, 10, 35)
    ctx.fillText(`Elements: ${cell.elements.length}`, 10, 50)
    ctx.fillText(`Zoom: ${(zoom * 100).toFixed(0)}% | Pan: (${panX.toFixed(0)}, ${panY.toFixed(0)})`, 10, 65)
  }, [selectedCell, cells, zoom, panX, panY, libName])

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault()
    const delta = e.deltaY > 0 ? 0.9 : 1.1
    setZoom((z) => Math.max(0.1, Math.min(10, z * delta)))
  }

  const handleMouseDown = useRef({ x: 0, y: 0, panning: false })

  const handleMouseMove = (e: React.MouseEvent) => {
    if (handleMouseDown.current.panning) {
      const dx = e.clientX - handleMouseDown.current.x
      const dy = e.clientY - handleMouseDown.current.y
      setPanX((p) => p + dx)
      setPanY((p) => p + dy)
      handleMouseDown.current.x = e.clientX
      handleMouseDown.current.y = e.clientY
    }
  }

  const handleMouseDownCanvas = (e: React.MouseEvent) => {
    if (e.button === 2) {
      // Right click for pan
      handleMouseDown.current = { x: e.clientX, y: e.clientY, panning: true }
    }
  }

  const handleMouseUpCanvas = () => {
    handleMouseDown.current.panning = false
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        padding: '16px',
        backgroundColor: '#f9f9f9',
        borderRadius: '8px',
        border: '1px solid #e0e0e0',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <h3 style={{ margin: 0, color: '#333' }}>{title}</h3>
        <button
          onClick={() => {
            setZoom(1)
            setPanX(0)
            setPanY(0)
          }}
          style={{
            padding: '6px 12px',
            fontSize: '12px',
            backgroundColor: '#e0e0e0',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
          }}
        >
          🔄 Reset View
        </button>
      </div>

      {error && (
        <div
          style={{
            padding: '8px 12px',
            backgroundColor: '#ffebee',
            color: '#c62828',
            borderRadius: '4px',
            fontSize: '12px',
          }}
        >
          ❌ {error}
        </div>
      )}

      {cells.length > 0 && (
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <label style={{ fontSize: '12px', fontWeight: 600 }}>Cell:</label>
          <select
            value={selectedCell}
            onChange={(e) => {
              setSelectedCell(e.target.value)
              setZoom(1)
              setPanX(0)
              setPanY(0)
            }}
            style={{
              padding: '6px',
              borderRadius: '4px',
              border: '1px solid #ccc',
              fontSize: '12px',
            }}
          >
            {cells.map((cell) => (
              <option key={cell.name} value={cell.name}>
                {cell.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <canvas
        ref={canvasRef}
        width={600}
        height={400}
        onWheel={handleWheel}
        onMouseMove={handleMouseMove}
        onMouseDown={handleMouseDownCanvas}
        onMouseUp={handleMouseUpCanvas}
        onMouseLeave={handleMouseUpCanvas}
        onContextMenu={(e) => e.preventDefault()}
        style={{
          border: '1px solid #ccc',
          borderRadius: '4px',
          backgroundColor: '#fff',
          cursor: 'grab',
          display: 'block',
        }}
      />

      <div style={{ fontSize: '11px', color: '#666' }}>
        📌 Scroll to zoom | Right-click + drag to pan | {cells.length} cell(s) total
      </div>
    </div>
  )
}

export default GDSViewer
