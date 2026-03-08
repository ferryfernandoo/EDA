// simple design rule engine for pcb shapes

export type RuleType = 'minWidth' | 'spacing' | 'enclosure' | 'custom'
export interface Rule {
  layer: string
  type: RuleType
  value: number // in same units as shape coordinates (µm etc)
  description?: string
}

// sample default rule set; real application would load from config per process node
export const defaultRules: Rule[] = [
  { layer: 'M1', type: 'minWidth', value: 0.1, description: 'minimum metal1 width' },
  { layer: 'M1', type: 'spacing', value: 0.1, description: 'minimum spacing between metal1 features' },
  { layer: 'VIA1', type: 'minWidth', value: 0.15, description: 'via diameter' },
  { layer: 'VIA1', type: 'enclosure', value: 0.05, description: 'via enclosure requirement' },
]

// geometry helpers
function bbox(shape: any) {
  // assume shape has x,y,width,height
  return { x1: shape.x, y1: shape.y, x2: shape.x + shape.width, y2: shape.y + shape.height }
}

function distanceBetween(b1: any, b2: any) {
  // compute min distance between two axis-aligned boxes
  const dx = Math.max(0, Math.max(b1.x1, b2.x1) - Math.min(b1.x2, b2.x2))
  const dy = Math.max(0, Math.max(b1.y1, b2.y1) - Math.min(b1.y2, b2.y2))
  return Math.hypot(dx, dy)
}

export interface Violation {
  shapeId: string
  rule: Rule
  message: string
}

export function checkShapes(shapes: any[], rules: Rule[]): Violation[] {
  const violations: Violation[] = []
  // minWidth enforcement
  shapes.forEach(s => {
    const layerRules = rules.filter(r => r.layer === s.layer)
    layerRules.forEach(r => {
      if (r.type === 'minWidth') {
        if ((s.width || 0) < r.value) {
          violations.push({ shapeId: s.id, rule: r, message: `width ${s.width} < ${r.value}` })
        }
      }
    })
  })
  // spacing enforcement (pairwise)
  shapes.forEach((s1, i) => {
    shapes.slice(i+1).forEach(s2 => {
      if (s1.layer !== s2.layer) return
      const spacingRule = rules.find(r => r.layer === s1.layer && r.type === 'spacing')
      if (!spacingRule) return
      const d = distanceBetween(bbox(s1), bbox(s2))
      if (d < spacingRule.value) {
        violations.push({
          shapeId: s1.id,
          rule: spacingRule,
          message: `spacing to ${s2.id} = ${d.toFixed(3)} < ${spacingRule.value}`
        })
        violations.push({
          shapeId: s2.id,
          rule: spacingRule,
          message: `spacing to ${s1.id} = ${d.toFixed(3)} < ${spacingRule.value}`
        })
      }
    })
  })

  // wire angle rule: no 90-degree bends
  shapes.forEach(s => {
    if (s.type === 'wire') {
      const pts: Array<{x:number,y:number}> = (s as any).points
      for (let i = 1; i < pts.length - 1; i++) {
        const p0 = pts[i-1]
        const p1 = pts[i]
        const p2 = pts[i+1]
        const v1 = { x: p1.x - p0.x, y: p1.y - p0.y }
        const v2 = { x: p2.x - p1.x, y: p2.y - p1.y }
        const mag1 = Math.hypot(v1.x, v1.y)
        const mag2 = Math.hypot(v2.x, v2.y)
        if (mag1 === 0 || mag2 === 0) continue
        const dot = v1.x * v2.x + v1.y * v2.y
        const angle = Math.acos(Math.max(-1, Math.min(1, dot / (mag1 * mag2)))) * 180 / Math.PI
        if (Math.abs(angle - 90) < 0.5) {
          violations.push({
            shapeId: s.id,
            rule: { layer: s.layer, type: 'custom', value: 90, description: 'no 90° wire bend' } as any,
            message: `right-angle bend at point ${i}`
          })
        }
      }
    }
  })

  return violations
}
