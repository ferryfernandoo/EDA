/**
 * Electron Transport Simulator
 * Simulates electron movement in nanoscale conductor paths
 * Based on semiconductor physics and transport equations
 */

export interface PhysicalParameters {
  techNode: string           // nm (5nm, 7nm, 14nm, 28nm, etc)
  temperature: number        // Kelvin (default 300K)
  appliedVoltage: number     // Volts
  pathLength: number         // micrometers
  pathWidth: number          // nanometers
  pathHeight: number         // nanometers
  material: 'copper' | 'aluminum' | 'tungsten' | 'polysilicon'

  // Advanced optional parameters (for more detailed modeling)
  surfaceRoughness?: number   // nm (surface roughness)
  grainSize?: number          // nm (average grain size)
  contactResistance?: number  // ohms (contact pads/vias)
  edgeScattering?: number     // 0..1 (fractional edge scattering factor)
  relativePermittivity?: number // dielectric constant for capacitance
  fringingFactor?: number     // multiplier for fringing capacitance
}

export interface ElectronTransportResult {
  driftVelocity: number           // m/s
  diffusionCoefficient: number    // m²/s
  mobilityElectrons: number       // cm²/Vs
  resistivity: number             // ohm·m (effective, including roughness/grain effects)
  effectiveResistivity?: number   // ohm·m (alias for clarity)
  sheetResistance: number         // ohms/square
  totalResistance: number         // ohms
  contactResistance?: number      // ohms
  capacitancePerLength: number    // F/m
  totalCapacitance: number        // F
  RC_time_constant: number        // seconds
  electronFlux: number            // electrons/m²/s
  currentDensity: number          // A/m²
  powerDissipation: number        // W
  timeDelay: number               // nanoseconds
  electronMeanFreePath: number    // nanometers
  scatteringTime: number          // femtoseconds
  temperatureRise?: number        // Kelvin (estimated steady-state rise)
} 

export class ElectronTransportSimulator {
  // Physical constants
  private static readonly BOLTZMANN_CONSTANT = 1.380649e-23  // J/K
  private static readonly ELECTRON_CHARGE = 1.60217663e-19   // C
  private static readonly ELECTRON_MASS = 9.1093837015e-31   // kg
  private static readonly PLANCK_CONSTANT = 6.62607015e-34   // J·s
  private static readonly SPEED_OF_LIGHT = 299792458         // m/s

  // Material properties at room temperature (300K)
  private static readonly MATERIAL_PROPS = {
    copper: {
      resistivity: 1.68e-8,           // ohm·m at 300K
      mobilityElectrons: 44,          // cm²/Vs
      meanFreePath: 38,               // nm
      thermalConductivity: 400,       // W/m·K
      atomicDensity: 8.49e28          // atoms/m³
    },
    aluminum: {
      resistivity: 2.82e-8,           // ohm·m
      mobilityElectrons: 30,          // cm²/Vs
      meanFreePath: 24,               // nm
      thermalConductivity: 237,       // W/m·K
      atomicDensity: 6.02e28          // atoms/m³
    },
    tungsten: {
      resistivity: 5.3e-8,            // ohm·m
      mobilityElectrons: 12,          // cm²/Vs
      meanFreePath: 11,               // nm
      thermalConductivity: 174,       // W/m·K
      atomicDensity: 6.31e28          // atoms/m³
    },
    polysilicon: {
      resistivity: 1e-3,              // ohm·m
      mobilityElectrons: 100,         // cm²/Vs
      meanFreePath: 100,              // nm
      thermalConductivity: 30,        // W/m·K
      atomicDensity: 5e28             // atoms/m³
    }
  }

  /**
   * Simulate electron transport through a conductor path
   */
  static simulate(params: PhysicalParameters): ElectronTransportResult {
    const props = this.MATERIAL_PROPS[params.material]
    const temp = params.temperature

    // 1. Calculate mobility with temperature dependence
    // μ(T) = μ₀ * (T₀/T)^1.5 (simplified Matthiessen rule)
    const mobilityElectrons = props.mobilityElectrons * Math.pow(300 / temp, 1.5)

    // 2. Calculate resistivity with temperature dependence
    // ρ(T) = ρ₀ * (1 + α * (T - T₀))
    const tempCoeff = 0.004  // /K for metals
    let resistivity = props.resistivity * (1 + tempCoeff * (temp - 300))

    // Apply surface roughness and grain boundary scattering (simple empirical model)
    const surfaceRoughness = params.surfaceRoughness || 0  // nm
    const grainSize = params.grainSize || 100              // nm
    const roughnessFactor = 1 + (surfaceRoughness / Math.max(params.pathWidth, 1)) * 0.02
    const grainFactor = 1 + (50 / Math.max(grainSize, 1)) * 0.1
    const effectiveResistivity = resistivity * roughnessFactor * grainFactor
    resistivity = effectiveResistivity

    // 3. Calculate drift velocity
    // vd = μ * E = μ * (V/L)
    const electricField = params.appliedVoltage / params.pathLength  // V/m
    // Edge scattering reduces effective mobility
    const edgeScattering = Math.min(Math.max(params.edgeScattering || 0, 0), 1)
    const mobilityAdjusted = mobilityElectrons * (1 - 0.5 * edgeScattering)
    const driftVelocity = (mobilityAdjusted * 1e-4) * electricField  // m/s (convert cm²/Vs to m²/Vs)

    // 4. Calculate diffusion coefficient
    // D = (kT/q) * μ (Einstein relation)
    const thermalVoltage = (this.BOLTZMANN_CONSTANT * temp) / this.ELECTRON_CHARGE
    const diffusionCoefficient = thermalVoltage * (mobilityAdjusted * 1e-4)

    // 5. Calculate resistance
    // R = ρ * L / (W * H)
    const pathLengthM = params.pathLength * 1e-6
    const pathWidthM = params.pathWidth * 1e-9
    const pathHeightM = params.pathHeight * 1e-9
    let totalResistance = resistivity * pathLengthM / (pathWidthM * pathHeightM)

    // Add contact resistance (pads, vias) if provided
    const contactResistance = params.contactResistance || 0
    totalResistance += contactResistance

    // 6. Calculate sheet resistance
    const sheetResistance = resistivity / pathHeightM

    // 7. Calculate capacitance (parallel plate model + fringing)
    // C = ε₀ * εᵣ * A / d
    const epsilon0 = 8.854187817e-12  // F/m
    const epsilonR = params.relativePermittivity || 2.0  // relative permittivity
    const fringing = params.fringingFactor || 1.0
    const capacitancePerLength = fringing * (epsilon0 * epsilonR * pathWidthM) / (pathHeightM + pathWidthM)
    const totalCapacitance = capacitancePerLength * pathLengthM

    // 8. Calculate RC time constant
    const rcTimeConstant = totalResistance * totalCapacitance

    // 9. Calculate electron flux and current density
    // J = n * q * vd (current density)
    // Electron density from free electron model
    const electronDensity = props.atomicDensity * 1  // assume 1 free electron per atom
    const currentDensity = electronDensity * this.ELECTRON_CHARGE * driftVelocity
    const totalCurrent = currentDensity * pathWidthM * pathHeightM
    const electronFlux = totalCurrent / this.ELECTRON_CHARGE

    // 10. Calculate power dissipation
    // P = I² * R = V * I
    const powerDissipation = totalCurrent * totalCurrent * totalResistance

    // 11. Calculate time delay (RC delay model)
    // Delay ≈ 0.7 * RC (for 50% switching threshold)
    const timeDelay = 0.7 * rcTimeConstant * 1e9  // convert to nanoseconds

    // 12. Calculate mean free path and scattering time
    // λ = vth * τ (thermal velocity)
    // τ = mean free path / thermal velocity
    const thermalVelocity = Math.sqrt((3 * this.BOLTZMANN_CONSTANT * temp) / this.ELECTRON_MASS)
    const meanFreePath = props.meanFreePath  // already in nm
    const scatteringTime = (meanFreePath * 1e-9) / thermalVelocity  // seconds

    // 13. Estimate crude steady-state temperature rise (very approximate)
    const thermalConductivity = props.thermalConductivity || 100
    const crossSection = Math.max(pathWidthM * pathHeightM, 1e-18)
    const temperatureRise = powerDissipation / (thermalConductivity * crossSection * pathLengthM + 1e-12)

    return {
      driftVelocity,
      diffusionCoefficient,
      mobilityElectrons: mobilityAdjusted,
      resistivity,
      effectiveResistivity,
      sheetResistance,
      totalResistance,
      contactResistance: contactResistance || undefined,
      capacitancePerLength,
      totalCapacitance,
      RC_time_constant: rcTimeConstant,
      electronFlux,
      currentDensity,
      powerDissipation,
      timeDelay,
      electronMeanFreePath: meanFreePath,
      scatteringTime,
      temperatureRise
    }
  }

  /**
   * Calculate RC interconnect delay using Elmore delay model
   */
  static calculateElmoreDelay(
    segments: Array<{ length: number; width: number; height: number }>,
    material: 'copper' | 'aluminum' | 'tungsten' | 'polysilicon',
    voltage: number
  ): number {
    const props = this.MATERIAL_PROPS[material]
    let totalDelay = 0

    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i]
      const lengthM = seg.length * 1e-6
      const widthM = seg.width * 1e-9
      const heightM = seg.height * 1e-9

      // Segment resistance
      const segResistance = props.resistivity * lengthM / (widthM * heightM)

      // Capacitance from current and downstream segments
      let downstreamCap = 0
      for (let j = i; j < segments.length; j++) {
        const dseg = segments[j]
        const dlenM = dseg.length * 1e-6
        const dwidM = dseg.width * 1e-9
        const dhM = dseg.height * 1e-9
        const epsilon0 = 8.854187817e-12
        const epsilonR = 2.0
        const segCap = (epsilon0 * epsilonR * dwidM / dhM) * dlenM
        downstreamCap += segCap
      }

      totalDelay += segResistance * downstreamCap * 0.7  // 0.7 for 50% delay
    }

    return totalDelay * 1e9  // convert to nanoseconds
  }

  /**
   * Estimate timing for logic path
   */
  static estimatePathTiming(
    gateDelays: number[],           // nanoseconds
    interconnectDelays: number[],   // nanoseconds
    loadCapacitance: number         // pF
  ): number {
    // Total delay = sum of gate delays + sum of interconnect delays + load delay
    const gateDelay = gateDelays.reduce((a, b) => a + b, 0)
    const icDelay = interconnectDelays.reduce((a, b) => a + b, 0)
    const loadDelay = loadCapacitance * 0.1  // approximate

    return gateDelay + icDelay + loadDelay
  }

  /**
   * Get physical parameters for technology node
   */
  static getDefaultParamsForTechNode(techNode: string): Partial<PhysicalParameters> {
    const techParams: { [key: string]: Partial<PhysicalParameters> } = {
      '5nm': {
        pathLength: 0.5,
        pathWidth: 10,
        pathHeight: 8,
        material: 'copper'
      },
      '7nm': {
        pathLength: 0.7,
        pathWidth: 15,
        pathHeight: 10,
        material: 'copper'
      },
      '14nm': {
        pathLength: 1.0,
        pathWidth: 28,
        pathHeight: 20,
        material: 'copper'
      },
      '28nm': {
        pathLength: 2.0,
        pathWidth: 56,
        pathHeight: 40,
        material: 'copper'
      },
      '65nm': {
        pathLength: 4.0,
        pathWidth: 130,
        pathHeight: 90,
        material: 'aluminum'
      }
    }

    return techParams[techNode] || techParams['28nm']
  }
}
