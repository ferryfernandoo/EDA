import React, { useState } from 'react'
import { ElectronTransportSimulator } from './utils/electronTransportSimulator'
import { ParasiticExtractor } from './utils/parasiticExtractor'
import { logger, LOG_CATEGORIES } from './utils/logger'

// Types
interface PhysicalParameters {
  techNode: string
  temperature: number
  appliedVoltage: number
  pathLength: number
  pathWidth: number
  pathHeight: number
  material: 'copper' | 'aluminum' | 'tungsten' | 'polysilicon'
  // Advanced options
  surfaceRoughness?: number
  grainSize?: number
  contactResistance?: number
  edgeScattering?: number
  relativePermittivity?: number
  fringingFactor?: number
}

interface ElectronTransportResult {
  driftVelocity: number
  diffusionCoefficient: number
  mobilityElectrons: number
  resistivity: number
  effectiveResistivity?: number
  sheetResistance: number
  totalResistance: number
  contactResistance?: number
  capacitancePerLength: number
  totalCapacitance: number
  RC_time_constant: number
  electronFlux: number
  currentDensity: number
  powerDissipation: number
  timeDelay: number
  electronMeanFreePath: number
  scatteringTime: number
  temperatureRise?: number
}

export default function PhysicsSimulator() {
  const [techNode, setTechNode] = useState('28nm')
  const [temperature, setTemperature] = useState(300)
  const [voltage, setVoltage] = useState(1.0)
  const [pathLength, setPathLength] = useState(2.0)
  const [pathWidth, setPathWidth] = useState(56)
  const [pathHeight, setPathHeight] = useState(40)
  const [material, setMaterial] = useState<'copper' | 'aluminum' | 'tungsten' | 'polysilicon'>('copper')
  const [result, setResult] = useState<ElectronTransportResult | null>(null)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [timeUnit, setTimeUnit] = useState<'auto'|'ns'|'ps'|'fs'>('auto')
  const [tempUnit, setTempUnit] = useState<'K'|'C'|'F'>('K')

  // Advanced parameter states
  const [surfaceRoughness, setSurfaceRoughness] = useState(0) // nm
  const [grainSize, setGrainSize] = useState(50) // nm
  const [contactResistance, setContactResistance] = useState(0) // ohm
  const [edgeScattering, setEdgeScattering] = useState(0) // 0..1
  const [relativePermittivity, setRelativePermittivity] = useState(2.0)
  const [fringingFactor, setFringingFactor] = useState(1.0)

  const handleSimulate = () => {
    const params: PhysicalParameters = {
      techNode,
      temperature,
      appliedVoltage: voltage,
      pathLength,
      pathWidth,
      pathHeight,
      material,
      // advanced
      surfaceRoughness,
      grainSize,
      contactResistance,
      edgeScattering,
      relativePermittivity,
      fringingFactor
    }

    const simulationResult = ElectronTransportSimulator.simulate(params)
    setResult(simulationResult)

    logger.info(LOG_CATEGORIES.EXPORT, 'Physics simulation completed', {
      techNode,
      driftVelocity: simulationResult.driftVelocity,
      timeDelay: simulationResult.timeDelay
    })
  }

  const formatNumber = (num: number, decimals: number = 2): string => {
    return num.toExponential(decimals)
  }

  const formatUnitNumber = (num: number, unit: string): string => {
    const abs = Math.abs(num)
    let value = num
    let prefix = ''

    if (abs >= 1e9) {
      value /= 1e9
      prefix = 'G'
    } else if (abs >= 1e6) {
      value /= 1e6
      prefix = 'M'
    } else if (abs >= 1e3) {
      value /= 1e3
      prefix = 'k'
    } else if (abs < 1e-12) {
      value *= 1e15
      prefix = 'f'
    } else if (abs < 1e-9) {
      value *= 1e12
      prefix = 'p'
    } else if (abs < 1e-6) {
      value *= 1e9
      prefix = 'n'
    } else if (abs < 1e-3) {
      value *= 1e6
      prefix = 'µ'
    } else if (abs < 1) {
      value *= 1e3
      prefix = 'm'
    }

    return `${value.toFixed(2)} ${prefix}${unit}`
  }

  // Time formatting helper (input in nanoseconds). Supports Auto, ns, ps, fs and adaptive decimals
  const formatTime = (ns: number, unitChoice: 'auto'|'ns'|'ps'|'fs' = 'auto', decimals: number = 3): string => {
    if (ns === null || ns === undefined || isNaN(ns)) return '—'
    const abs = Math.abs(ns)
    const formatAdaptive = (val: number, unitLabel: string) => {
      for (let d = decimals; d <= 9; d++) {
        const s = val.toFixed(d)
        if (!/^0+(\.0+)?$/.test(s) || d === 9) return `${s} ${unitLabel}`
      }
      return `${val.toFixed(decimals)} ${unitLabel}`
    }

    if (unitChoice === 'ns') {
      return formatAdaptive(ns, 'ns')
    } else if (unitChoice === 'ps') {
      return formatAdaptive(ns * 1e3, 'ps')
    } else if (unitChoice === 'fs') {
      return formatAdaptive(ns * 1e6, 'fs')
    } else {
      // Auto-select most readable unit
      if (abs >= 1) return formatAdaptive(ns, 'ns')
      if (abs * 1e3 >= 1) return formatAdaptive(ns * 1e3, 'ps')
      if (abs * 1e6 >= 1) return formatAdaptive(ns * 1e6, 'fs')
      return `${(ns * 1e6).toExponential(decimals)} fs`
    }
  }

  // Temperature formatting helper (input in Kelvin)
  const formatTemperature = (tempK: number, unit: 'K'|'C'|'F' = 'K'): string => {
    if (tempK === null || tempK === undefined || isNaN(tempK)) return '—'
    if (unit === 'K') return `${tempK.toFixed(2)} K`
    if (unit === 'C') return `${(tempK - 273.15).toFixed(2)} °C`
    return `${((tempK - 273.15) * 9/5 + 32).toFixed(2)} °F`
  }

  // Current density indicator helper (material-aware thresholds)
  const getCurrentDensityIndicator = (j: number, mat: PhysicalParameters['material']) => { 
    // thresholds in A/m² (approximate, conservative defaults)
    const thresholds: Record<string, { safe: number; danger: number }> = {
      copper: { safe: 1e9, danger: 1e10 },        // copper: safe < 1e9 A/m², danger >= 1e10 A/m²
      aluminum: { safe: 5e8, danger: 5e9 },       // aluminum: somewhat lower
      tungsten: { safe: 5e9, danger: 5e10 },      // tungsten: higher robustness
      polysilicon: { safe: 1e7, danger: 1e9 }     // polysilicon: very low allowed density
    }
    const t = thresholds[mat] || { safe: 1e9, danger: 1e10 }
    if (j < t.safe) return { label: 'Aman', color: '#16a34a' }      // green
    if (j < t.danger) return { label: 'Sedang', color: '#f59e0b' }   // yellow/orange
    return { label: 'Bahaya', color: '#dc2626' }                     // red
  }

  return (
    <div style={{
      padding: '20px',
      backgroundColor: '#f8f9fa',
      borderRadius: '8px',
      fontFamily: 'system-ui, -apple-system, sans-serif'
    }}>
      <h2 style={{
        marginTop: 0,
        color: '#1f2937',
        fontSize: '18px',
        fontWeight: 600
      }}>
        ⚛️ Electron Transport Physics Simulator
      </h2>

      <p style={{
        color: '#6b7280',
        fontSize: '13px',
        margin: '0 0 16px 0'
      }}>
        Real semiconductor physics calculations for nanometer-scale interconnects
      </p>

      {/* Input Controls */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(2, 1fr)',
        gap: '12px',
        marginBottom: '16px'
      }}>
        <div>
          <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>
            Technology Node
          </label>
          <select
            value={techNode}
            onChange={(e) => setTechNode(e.target.value)}
            style={{
              width: '100%',
              padding: '6px 8px',
              border: '1px solid #d1d5db',
              borderRadius: '4px',
              fontSize: '12px'
            }}
          >
            <option>5nm</option>
            <option>7nm</option>
            <option>14nm</option>
            <option>28nm</option>
            <option>65nm</option>
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>
            Temperature: {temperature}K
          </label>
          <input
            type="range"
            min="250"
            max="400"
            value={temperature}
            onChange={(e) => setTemperature(parseInt(e.target.value))}
            style={{ width: '100%' }}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>
            Applied Voltage: {voltage.toFixed(2)}V
          </label>
          <input
            type="range"
            min="0.5"
            max="3.3"
            step="0.1"
            value={voltage}
            onChange={(e) => setVoltage(parseFloat(e.target.value))}
            style={{ width: '100%' }}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: '4px' }}>
            Material
          </label>
          <select
            value={material}
            onChange={(e) => setMaterial(e.target.value as any)}
            style={{
              width: '100%',
              padding: '6px 8px',
              border: '1px solid #d1d5db',
              borderRadius: '4px',
              fontSize: '12px'
            }}
          >
            <option value="copper">Copper</option>
            <option value="aluminum">Aluminum</option>
            <option value="tungsten">Tungsten</option>
            <option value="polysilicon">Polysilicon</option>
          </select>
        </div>
      </div>

      {/* Advanced Parameters */}
      <div style={{
        marginBottom: '16px',
        borderBottom: '1px solid #e5e7eb',
        paddingBottom: '12px'
      }}>
        <button
          onClick={() => setShowAdvanced(!showAdvanced)}
          style={{
            background: 'none',
            border: 'none',
            color: '#0891b2',
            cursor: 'pointer',
            fontSize: '12px',
            fontWeight: 600,
            padding: 0
          }}
        >
          {showAdvanced ? '▼' : '▶'} Advanced Parameters
        </button>

        {showAdvanced && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '12px',
            marginTop: '12px'
          }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#6b7280', marginBottom: '4px' }}>
                Path Length (µm)
              </label>
              <input
                type="number"
                value={pathLength}
                onChange={(e) => setPathLength(parseFloat(e.target.value))}
                style={{
                  width: '100%',
                  padding: '4px 6px',
                  border: '1px solid #d1d5db',
                  borderRadius: '4px',
                  fontSize: '11px'
                }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#6b7280', marginBottom: '4px' }}>
                Width (nm)
              </label>
              <input
                type="number"
                value={pathWidth}
                onChange={(e) => setPathWidth(parseFloat(e.target.value))}
                style={{
                  width: '100%',
                  padding: '4px 6px',
                  border: '1px solid #d1d5db',
                  borderRadius: '4px',
                  fontSize: '11px'
                }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#6b7280', marginBottom: '4px' }}>
                Height (nm)
              </label>
              <input
                type="number"
                value={pathHeight}
                onChange={(e) => setPathHeight(parseFloat(e.target.value))}
                style={{
                  width: '100%',
                  padding: '4px 6px',
                  border: '1px solid #d1d5db',
                  borderRadius: '4px',
                  fontSize: '11px'
                }}
              />
            </div>

            {/* Advanced detailed settings (extra rows) */}
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#6b7280', marginBottom: '4px' }}>
                Surface Roughness (nm)
              </label>
              <input
                type="number"
                value={surfaceRoughness}
                onChange={(e) => setSurfaceRoughness(parseFloat(e.target.value))}
                style={{ width: '100%', padding: '4px 6px', border: '1px solid #d1d5db', borderRadius: '4px', fontSize: '11px' }}
              />
              <div style={{ fontSize: '10px', color: '#6b7280', marginTop: '4px' }}>Surface roughness increases resistivity via scattering.</div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#6b7280', marginBottom: '4px' }}>
                Grain Size (nm)
              </label>
              <input
                type="number"
                value={grainSize}
                onChange={(e) => setGrainSize(parseFloat(e.target.value))}
                style={{ width: '100%', padding: '4px 6px', border: '1px solid #d1d5db', borderRadius: '4px', fontSize: '11px' }}
              />
              <div style={{ fontSize: '10px', color: '#6b7280', marginTop: '4px' }}>Grain boundary scattering (smaller grains → higher resistivity).</div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#6b7280', marginBottom: '4px' }}>
                Contact Resistance (Ω)
              </label>
              <input
                type="number"
                value={contactResistance}
                onChange={(e) => setContactResistance(parseFloat(e.target.value))}
                style={{ width: '100%', padding: '4px 6px', border: '1px solid #d1d5db', borderRadius: '4px', fontSize: '11px' }}
              />
              <div style={{ fontSize: '10px', color: '#6b7280', marginTop: '4px' }}>Optional pad/via resistance.</div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#6b7280', marginBottom: '4px' }}>
                Edge Scattering (0–1)
              </label>
              <input
                type="number"
                min="0"
                max="1"
                step="0.01"
                value={edgeScattering}
                onChange={(e) => setEdgeScattering(parseFloat(e.target.value))}
                style={{ width: '100%', padding: '4px 6px', border: '1px solid #d1d5db', borderRadius: '4px', fontSize: '11px' }}
              />
              <div style={{ fontSize: '10px', color: '#6b7280', marginTop: '4px' }}>Fractional mobility reduction due to edge scattering.</div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#6b7280', marginBottom: '4px' }}>
                Dielectric εᵣ
              </label>
              <input
                type="number"
                step="0.1"
                value={relativePermittivity}
                onChange={(e) => setRelativePermittivity(parseFloat(e.target.value))}
                style={{ width: '100%', padding: '4px 6px', border: '1px solid #d1d5db', borderRadius: '4px', fontSize: '11px' }}
              />
              <div style={{ fontSize: '10px', color: '#6b7280', marginTop: '4px' }}>Relative permittivity used in capacitance calculation.</div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#6b7280', marginBottom: '4px' }}>
                Fringing Factor
              </label>
              <input
                type="number"
                step="0.05"
                value={fringingFactor}
                onChange={(e) => setFringingFactor(parseFloat(e.target.value))}
                style={{ width: '100%', padding: '4px 6px', border: '1px solid #d1d5db', borderRadius: '4px', fontSize: '11px' }}
              />
              <div style={{ fontSize: '10px', color: '#6b7280', marginTop: '4px' }}>Multiplier to account for fringing capacitance.</div>
            </div>

          </div>
        )}
      </div>

      {/* Simulate Button */}
      <button
        onClick={handleSimulate}
        style={{
          width: '100%',
          padding: '10px',
          backgroundColor: '#2563eb',
          color: 'white',
          border: 'none',
          borderRadius: '6px',
          fontSize: '13px',
          fontWeight: 600,
          cursor: 'pointer',
          marginBottom: '16px'
        }}
      >
        🔬 Run Physics Simulation
      </button>

      {/* Results */}
      {result && (
        <div style={{
          backgroundColor: 'white',
          border: '1px solid #e5e7eb',
          borderRadius: '8px',
          padding: '16px'
        }}>
          <h3 style={{
            marginTop: 0,
            fontSize: '14px',
            fontWeight: 600,
            color: '#1f2937',
            borderBottom: '2px solid #3b82f6',
            paddingBottom: '8px'
          }}>
            📊 Simulation Results
          </h3>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: '12px'
          }}>
            {/* Transport Properties */}
            <div style={{
              backgroundColor: '#f3f4f6',
              padding: '12px',
              borderRadius: '6px'
            }}>
              <h4 style={{ margin: '0 0 8px 0', fontSize: '12px', fontWeight: 600, color: '#374151' }}>
                🚀 Electron Transport
              </h4>
              <div style={{ fontSize: '11px', lineHeight: '1.6', color: '#4b5563' }}>
                <div><strong>Drift Velocity:</strong> {formatUnitNumber(result.driftVelocity, 'm/s')}</div>
                <div><strong>Mobility:</strong> {result.mobilityElectrons.toFixed(2)} cm²/Vs</div>
                <div><strong>Diffusion Coeff:</strong> {formatNumber(result.diffusionCoefficient)} m²/s</div>
                <div><strong>Scattering Time:</strong> {formatUnitNumber(result.scatteringTime, 's')}</div>
                <div><strong>Mean Free Path:</strong> {result.electronMeanFreePath.toFixed(1)} nm</div>
              </div>
            </div>

            {/* Electrical Properties */}
            <div style={{
              backgroundColor: '#f3f4f6',
              padding: '12px',
              borderRadius: '6px'
            }}>
              <h4 style={{ margin: '0 0 8px 0', fontSize: '12px', fontWeight: 600, color: '#374151' }}>
                ⚡ Electrical Properties
              </h4>
              <div style={{ fontSize: '11px', lineHeight: '1.6', color: '#4b5563' }}>
                <div><strong>Resistivity:</strong> {formatNumber(result.resistivity)} Ω·m{result.effectiveResistivity ? ` (eff. ${formatNumber(result.effectiveResistivity)} Ω·m)` : ''}</div>
                <div><strong>Total Resistance:</strong> {formatUnitNumber(result.totalResistance, 'Ω')}{result.contactResistance ? ` (contact ${result.contactResistance.toFixed(3)}Ω)` : ''}</div>
                <div><strong>Sheet Resistance:</strong> {result.sheetResistance.toFixed(1)} Ω/□</div>
                <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                  <strong>Current Density:</strong>
                  <div>{formatNumber(result.currentDensity)} A/m²</div>
                  {(() => {
                    const ind = getCurrentDensityIndicator(result.currentDensity, material)
                    return (
                      <div style={{backgroundColor: ind.color, color: '#fff', fontWeight: 700, padding: '4px 8px', borderRadius: '12px', fontSize: '11px'}}>
                        {ind.label}
                      </div>
                    )
                  })()}
                </div>
                <div><strong>Electron Flux:</strong> {formatNumber(result.electronFlux)} electrons/m²/s</div>
                {result.temperatureRise !== undefined && (
                  <div style={{ marginTop: '6px', fontSize: '11px', color: '#b91c1c', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <strong>Est. Temp Rise:</strong>
                    <span style={{ minWidth: '120px' }}>{formatTemperature(result.temperatureRise, tempUnit)}</span>
                    <select value={tempUnit} onChange={(e) => setTempUnit(e.target.value as any)} style={{ padding: '4px 6px', borderRadius: '4px', border: '1px solid #e5e7eb', fontSize: '11px' }}>
                      <option value="K">K</option>
                      <option value="C">°C</option>
                      <option value="F">°F</option>
                    </select>
                  </div>
                )} 
              </div>
            </div>

            {/* Capacitive & Timing */}
            <div style={{
              backgroundColor: '#f3f4f6',
              padding: '12px',
              borderRadius: '6px'
            }}>
              <h4 style={{ margin: '0 0 8px 0', fontSize: '12px', fontWeight: 600, color: '#374151' }}>
                🔌 Capacitive & Timing
              </h4>
              <div style={{ fontSize: '11px', lineHeight: '1.6', color: '#4b5563' }}>
                <div><strong>Capacitance/Length:</strong> {formatUnitNumber(result.capacitancePerLength, 'F/m')}</div>
                <div><strong>Total Capacitance:</strong> {formatUnitNumber(result.totalCapacitance, 'F')}</div>
                <div><strong>RC Time Constant:</strong> {formatUnitNumber(result.RC_time_constant, 's')}</div>
                <div style={{ backgroundColor: '#fef3c7', padding: '4px 6px', borderRadius: '4px', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <strong>Signal Delay (50%):</strong>
                  <span style={{ color: '#d97706', minWidth: '140px' }}>
                    {formatTime(result.timeDelay, timeUnit)}
                  </span>
                  <select value={timeUnit} onChange={(e) => setTimeUnit(e.target.value as any)} style={{ padding: '4px 6px', borderRadius: '4px', border: '1px solid #e5e7eb', fontSize: '11px' }}>
                    <option value="auto">Auto</option>
                    <option value="ns">ns</option>
                    <option value="ps">ps</option>
                    <option value="fs">fs</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Power & Thermal */}
            <div style={{
              backgroundColor: '#f3f4f6',
              padding: '12px',
              borderRadius: '6px'
            }}>
              <h4 style={{ margin: '0 0 8px 0', fontSize: '12px', fontWeight: 600, color: '#374151' }}>
                🔥 Power & Thermal
              </h4>
              <div style={{ fontSize: '11px', lineHeight: '1.6', color: '#4b5563' }}>
                <div style={{ backgroundColor: '#fee2e2', padding: '4px 6px', borderRadius: '4px' }}>
                  <strong>Power Dissipation:</strong> <span style={{ color: '#dc2626' }}>
                    {formatUnitNumber(result.powerDissipation, 'W')}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Physical Insights */}
          <div style={{
            marginTop: '12px',
            backgroundColor: '#ecf0ff',
            border: '1px solid #c7d2fe',
            borderRadius: '6px',
            padding: '12px',
            fontSize: '11px',
            color: '#3730a3'
          }}>
            <strong>💡 Physics Insights:</strong>
            <ul style={{ margin: '8px 0 0 20px', paddingLeft: 0 }}>
              <li>Mean free path ({result.electronMeanFreePath.toFixed(1)}nm) vs path width ({pathWidth}nm): 
                {result.electronMeanFreePath > pathWidth * 0.5 ? ' ✓ Bulk transport dominant' : ' ⚠️ Surface scattering significant'}
              </li>
              <li>Drift velocity ({formatUnitNumber(result.driftVelocity, 'm/s')}) indicates 
                {result.driftVelocity > 1e5 ? ' high-speed transport' : ' moderate electron transport'}
              </li>
              <li>{(() => {
                const ind = getCurrentDensityIndicator(result.currentDensity, material)
                const jCm2 = (result.currentDensity / 1e4).toFixed(3)
                return (
                  <span>
                    Current density ({formatNumber(result.currentDensity)} A/m² ≈ {jCm2} A/cm²): 
                    <strong style={{color: ind.color}}> {ind.label}</strong>
                    {ind.label === 'Bahaya' ? ' ⚠️ High risk of electromigration — reduce current or increase conductor cross-section.' : ''}
                  </span>
                )
              })()}</li>
              <li>RC delay ({formatTime(result.timeDelay, timeUnit)}) for {pathLength}µm wire at {voltage}V</li>
              <li>Estimated temperature rise: {formatTemperature(result.temperatureRise, tempUnit)}{result.temperatureRise > 50 ? ' ⚠️ High — risk of thermal degradation' : ''}</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}
