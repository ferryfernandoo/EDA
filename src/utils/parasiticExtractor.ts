/**
 * Parasitic Extraction Engine
 * Extracts resistance, capacitance, and inductance from layout geometry
 */

export interface GeometryElement {
  layer: number
  datatype: number
  x0: number
  y0: number
  x1: number
  y1: number
  height?: number  // For 3D extraction
}

export interface ParasiticExtraction {
  resistance: number           // ohms
  capacitance: number          // farads
  inductance: number           // henries
  Q_factor: number             // quality factor
  resonantFrequency: number    // Hz
}

export class ParasiticExtractor {
  /**
   * Extract resistance from routing path
   * Assumes copper with specified via count
   */
  static extractResistance(
    pathLength: number,      // micrometers
    pathWidth: number,       // micrometers
    pathHeight: number,      // micrometers
    material: 'copper' | 'aluminum' = 'copper',
    viaCount: number = 0
  ): number {
    // Resistivity of materials (ohm·m)
    const resistivity = material === 'copper' ? 1.68e-8 : 2.82e-8

    // Convert to meters
    const L = pathLength * 1e-6
    const W = pathWidth * 1e-6
    const H = pathHeight * 1e-6

    // R = ρ * L / (W * H)
    const mainResistance = resistivity * L / (W * H)

    // Via resistance (typical via ~5 mΩ)
    const viaResistance = viaCount * 5e-3

    return mainResistance + viaResistance
  }

  /**
   * Extract capacitance from parallel routing paths
   * Uses parallel plate and fringing models
   */
  static extractCapacitance(
    pathLength: number,      // micrometers
    pathWidth: number,       // micrometers
    spacingToNeighbor: number, // micrometers
    spacingAbove: number,    // micrometers (for vertical spacing)
    spacingBelow: number     // micrometers
  ): number {
    const L = pathLength * 1e-6      // meters
    const W = pathWidth * 1e-6
    const S_side = spacingToNeighbor * 1e-6
    const S_top = spacingAbove * 1e-6
    const S_bot = spacingBelow * 1e-6

    const epsilon0 = 8.854187817e-12  // F/m
    const epsilonR = 2.0               // oxide permittivity

    // Parallel plate capacitance to sides
    const capSide = (epsilon0 * epsilonR * L * W) / S_side

    // Parallel plate capacitance to top
    const capTop = (epsilon0 * epsilonR * L * W) / S_top

    // Parallel plate capacitance to bottom
    const capBot = (epsilon0 * epsilonR * L * W) / S_bot

    // Fringing capacitance (approximate 30% of parallel)
    const fringingFactor = 1.3

    // Total capacitance
    const totalCap = fringingFactor * (capSide + capTop + capBot)

    return totalCap
  }

  /**
   * Extract inductance from routing path
   * Uses formula for rectangular conductor
   */
  static extractInductance(
    pathLength: number,      // micrometers
    pathWidth: number,       // micrometers
    pathHeight: number,      // micrometers
    returnPathDistance: number = 100  // micrometers (distance to return path)
  ): number {
    const mu0 = 1.25663706212e-6     // H/m (permeability of free space)

    const L = pathLength * 1e-6       // meters
    const W = pathWidth * 1e-6
    const H = pathHeight * 1e-6
    const S = returnPathDistance * 1e-6

    // Self-inductance of rectangular conductor
    // L ≈ (μ₀/π) * l * [ln(2l/(w+h)) + 0.25]
    const selfInductance = (mu0 / Math.PI) * L * (Math.log(2 * L / (W + H)) + 0.25)

    // Mutual inductance to return path (approximately equal and opposite)
    // Reduces net inductance
    const mutualInductance = (mu0 / (2 * Math.PI)) * L * Math.log(2 * S / (W + H))

    // Net inductance = self - mutual (due to return path)
    const netInductance = Math.max(selfInductance - mutualInductance, 0)

    return netInductance
  }

  /**
   * Calculate RLC circuit parameters
   */
  static analyzeRLCCircuit(
    resistance: number,      // ohms
    inductance: number,      // henries
    capacitance: number      // farads
  ): { Q_factor: number; resonantFrequency: number; characteristicImpedance: number } {
    // Quality factor Q = ω₀L/R = (1/R) * √(L/C)
    const qFactor = (1 / resistance) * Math.sqrt(inductance / capacitance)

    // Resonant frequency f₀ = 1/(2π√LC)
    const resonantFrequency = 1 / (2 * Math.PI * Math.sqrt(inductance * capacitance))

    // Characteristic impedance Z₀ = √(L/C)
    const characteristicImpedance = Math.sqrt(inductance / capacitance)

    return {
      Q_factor: qFactor,
      resonantFrequency,
      characteristicImpedance
    }
  }

  /**
   * Estimate crosstalk capacitance between adjacent traces
   */
  static estimateCrosstalkCapacitance(
    traceLength: number,        // micrometers
    traceWidth: number,         // micrometers
    spacing: number,            // micrometers
    numberOfNeighbors: number = 1
  ): number {
    const L = traceLength * 1e-6
    const W = traceWidth * 1e-6
    const S = spacing * 1e-6

    const epsilon0 = 8.854187817e-12
    const epsilonR = 2.0

    // Fringing capacitance per neighbor
    const capPerNeighbor = (epsilon0 * epsilonR * L * W) / (2 * S)

    return capPerNeighbor * numberOfNeighbors
  }

  /**
   * Extract parasitic values from layout geometry
   */
  static extractFromGeometry(
    elements: GeometryElement[],
    techNode: string,
    material: 'copper' | 'aluminum' = 'copper'
  ): ParasiticExtraction {
    // Calculate dimensions from elements
    let totalLength = 0
    let maxWidth = 0
    let maxHeight = 0
    let viaCount = 0

    for (const elem of elements) {
      const width = Math.abs(elem.x1 - elem.x0) * 1e-3  // convert nm to µm
      const length = Math.abs(elem.y1 - elem.y0) * 1e-3
      const height = elem.height || 0.1

      totalLength += length
      maxWidth = Math.max(maxWidth, width)
      maxHeight = Math.max(maxHeight, height)

      // Count vias (layer difference)
      if (elem.layer >= 40 && elem.layer <= 50) viaCount++
    }

    const resistance = this.extractResistance(
      totalLength,
      maxWidth || 0.1,
      maxHeight,
      material,
      viaCount
    )

    const capacitance = this.extractCapacitance(
      totalLength,
      maxWidth || 0.1,
      0.2,  // typical spacing
      0.2,  // spacing above
      0.2   // spacing below
    )

    const inductance = this.extractInductance(
      totalLength,
      maxWidth || 0.1,
      maxHeight
    )

    const rlcAnalysis = this.analyzeRLCCircuit(resistance, inductance, capacitance)

    return {
      resistance,
      capacitance,
      inductance,
      Q_factor: rlcAnalysis.Q_factor,
      resonantFrequency: rlcAnalysis.resonantFrequency
    }
  }
}
