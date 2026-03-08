import React, { useMemo, useState, useEffect } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls, Html, Line, Environment, ContactShadows } from '@react-three/drei'
import * as THREE from 'three'

// NetLine component for rendering a net's points as a line
function NetLine({ net }: { net: {
  id: string
  points: [number, number, number][]
} }) {
  const points = useMemo(() => net.points.map(p => new THREE.Vector3(p[0], p[1], p[2])), [net.points])

  return (
    <Line points={points as any} color="#6f86d6" linewidth={3} />
  )
}

// UV Etching patterns on wafer surface - multiple IC blocks (like real wafer)
// @ts-ignore
// Resistor - serpentine meander pattern on silicon
// @ts-ignore
function Resistor({ x, y, z, colorMode }: { x: number; y: number; z: number; colorMode: 'real' | 'inspection' }) {
  const isReal = colorMode === 'real'
  
  return (
    <group position={[x, y, z]}>
      {/* Substrate base */}
      {React.createElement('mesh', { position: [0, 0, 0.001] },
        React.createElement('boxGeometry', { args: [0.8, 0.8, 0.002] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#1a1a1a' : '#2a2a2a',
          metalness: isReal ? 0.3 : 0.2,
          roughness: isReal ? 0.8 : 0.7
        })
      )}

      {/* Resistive trace - serpentine meander (high sheet resistance) */}
      {/* Vertical segment 1 */}
      {React.createElement('mesh', { position: [-0.25, 0, 0.002] },
        React.createElement('boxGeometry', { args: [0.08, 0.6, 0.003] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#606060' : '#e91e63',
          metalness: isReal ? 0.3 : 0.7,
          roughness: isReal ? 0.5 : 0.2,
          emissive: isReal ? '#000000' : '#e91e63',
          emissiveIntensity: isReal ? 0 : 0.2
        })
      )}

      {/* Horizontal segment 1 */}
      {React.createElement('mesh', { position: [-0.15, 0.3, 0.002] },
        React.createElement('boxGeometry', { args: [0.2, 0.08, 0.003] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#606060' : '#e91e63',
          metalness: isReal ? 0.3 : 0.7,
          roughness: isReal ? 0.5 : 0.2,
          emissive: isReal ? '#000000' : '#e91e63',
          emissiveIntensity: isReal ? 0 : 0.2
        })
      )}

      {/* Vertical segment 2 */}
      {React.createElement('mesh', { position: [0.05, 0.25, 0.002] },
        React.createElement('boxGeometry', { args: [0.08, 0.5, 0.003] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#606060' : '#e91e63',
          metalness: isReal ? 0.3 : 0.7,
          roughness: isReal ? 0.5 : 0.2,
          emissive: isReal ? '#000000' : '#e91e63',
          emissiveIntensity: isReal ? 0 : 0.2
        })
      )}

      {/* Horizontal segment 2 */}
      {React.createElement('mesh', { position: [0.15, -0.25, 0.002] },
        React.createElement('boxGeometry', { args: [0.2, 0.08, 0.003] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#606060' : '#e91e63',
          metalness: isReal ? 0.3 : 0.7,
          roughness: isReal ? 0.5 : 0.2,
          emissive: isReal ? '#000000' : '#e91e63',
          emissiveIntensity: isReal ? 0 : 0.2
        })
      )}

      {/* Vertical segment 3 */}
      {React.createElement('mesh', { position: [0.35, -0.3, 0.002] },
        React.createElement('boxGeometry', { args: [0.08, 0.4, 0.003] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#606060' : '#e91e63',
          metalness: isReal ? 0.3 : 0.7,
          roughness: isReal ? 0.5 : 0.2,
          emissive: isReal ? '#000000' : '#e91e63',
          emissiveIntensity: isReal ? 0 : 0.2
        })
      )}

      {/* Contact pads */}
      {React.createElement('mesh', { position: [-0.35, 0, 0.008] },
        React.createElement('boxGeometry', { args: [0.15, 0.15, 0.002] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#707070' : '#1a73e8',
          metalness: isReal ? 0.85 : 0.95,
          roughness: isReal ? 0.2 : 0.1
        })
      )}

      {React.createElement('mesh', { position: [0.35, 0, 0.008] },
        React.createElement('boxGeometry', { args: [0.15, 0.15, 0.002] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#707070' : '#1a73e8',
          metalness: isReal ? 0.85 : 0.95,
          roughness: isReal ? 0.2 : 0.1
        })
      )}
    </group>
  )
}

// Inductor - spiral coil pattern (planar inductor)
// @ts-ignore
function Inductor({ x, y, z, colorMode }: { x: number; y: number; z: number; colorMode: 'real' | 'inspection' }) {
  const isReal = colorMode === 'real'
  
  return (
    <group position={[x, y, z]}>
      {/* Substrate base */}
      {React.createElement('mesh', { position: [0, 0, 0.001] },
        React.createElement('boxGeometry', { args: [0.8, 0.8, 0.002] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#1a1a1a' : '#2a2a2a',
          metalness: isReal ? 0.3 : 0.2,
          roughness: isReal ? 0.8 : 0.7
        })
      )}

      {/* Spiral coil - multiple concentric loops */}
      {/* Outer loop */}
      {React.createElement('mesh', { position: [0, 0, 0.002] },
        React.createElement('torusGeometry', { args: [0.25, 0.04, 8, 100] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#608090' : '#2196f3',
          metalness: isReal ? 0.5 : 0.85,
          roughness: isReal ? 0.4 : 0.15,
          emissive: isReal ? '#000000' : '#2196f3',
          emissiveIntensity: isReal ? 0 : 0.2
        })
      )}

      {/* Middle loop */}
      {React.createElement('mesh', { position: [0, 0, 0.0035] },
        React.createElement('torusGeometry', { args: [0.16, 0.035, 8, 100] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#608090' : '#2196f3',
          metalness: isReal ? 0.5 : 0.85,
          roughness: isReal ? 0.4 : 0.15,
          emissive: isReal ? '#000000' : '#2196f3',
          emissiveIntensity: isReal ? 0 : 0.2
        })
      )}

      {/* Inner loop */}
      {React.createElement('mesh', { position: [0, 0, 0.005] },
        React.createElement('torusGeometry', { args: [0.08, 0.03, 8, 100] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#608090' : '#2196f3',
          metalness: isReal ? 0.5 : 0.85,
          roughness: isReal ? 0.4 : 0.15,
          emissive: isReal ? '#000000' : '#2196f3',
          emissiveIntensity: isReal ? 0 : 0.2
        })
      )}

      {/* Contact pads */}
      {React.createElement('mesh', { position: [-0.35, 0, 0.008] },
        React.createElement('boxGeometry', { args: [0.15, 0.15, 0.002] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#707070' : '#1a73e8',
          metalness: isReal ? 0.85 : 0.95,
          roughness: isReal ? 0.2 : 0.1
        })
      )}

      {React.createElement('mesh', { position: [0.35, 0, 0.008] },
        React.createElement('boxGeometry', { args: [0.15, 0.15, 0.002] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#707070' : '#1a73e8',
          metalness: isReal ? 0.85 : 0.95,
          roughness: isReal ? 0.2 : 0.1
        })
      )}
    </group>
  )
}

// Capacitor - parallel plate capacitor structure
// @ts-ignore
function Capacitor({ x, y, z, colorMode }: { x: number; y: number; z: number; colorMode: 'real' | 'inspection' }) {
  const isReal = colorMode === 'real'
  
  return (
    <group position={[x, y, z]}>
      {/* Substrate base */}
      {React.createElement('mesh', { position: [0, 0, 0.001] },
        React.createElement('boxGeometry', { args: [0.8, 0.8, 0.002] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#1a1a1a' : '#2a2a2a',
          metalness: isReal ? 0.3 : 0.2,
          roughness: isReal ? 0.8 : 0.7
        })
      )}

      {/* Bottom plate (conductor) */}
      {React.createElement('mesh', { position: [0, 0, 0.002] },
        React.createElement('boxGeometry', { args: [0.35, 0.4, 0.003] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#505050' : '#ff9800',
          metalness: isReal ? 0.5 : 0.8,
          roughness: isReal ? 0.4 : 0.2,
          emissive: isReal ? '#000000' : '#ff9800',
          emissiveIntensity: isReal ? 0 : 0.2
        })
      )}

      {/* Dielectric layer (insulator) */}
      {React.createElement('mesh', { position: [0, 0, 0.0055] },
        React.createElement('boxGeometry', { args: [0.32, 0.37, 0.002] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#3a3a3a' : '#4caf50',
          metalness: isReal ? 0.1 : 0.3,
          roughness: isReal ? 0.9 : 0.6,
          emissive: isReal ? '#000000' : '#4caf50',
          emissiveIntensity: isReal ? 0 : 0.15
        })
      )}

      {/* Top plate (conductor) */}
      {React.createElement('mesh', { position: [0, 0, 0.0075] },
        React.createElement('boxGeometry', { args: [0.35, 0.4, 0.003] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#505050' : '#ff9800',
          metalness: isReal ? 0.5 : 0.8,
          roughness: isReal ? 0.4 : 0.2,
          emissive: isReal ? '#000000' : '#ff9800',
          emissiveIntensity: isReal ? 0 : 0.2
        })
      )}

      {/* Interconnect to bottom plate */}
      {React.createElement('mesh', { position: [-0.25, 0.25, 0.006] },
        React.createElement('boxGeometry', { args: [0.1, 0.1, 0.003] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#707070' : '#1a73e8',
          metalness: isReal ? 0.85 : 0.95,
          roughness: isReal ? 0.2 : 0.1
        })
      )}

      {/* Interconnect to top plate */}
      {React.createElement('mesh', { position: [0.25, 0.25, 0.006] },
        React.createElement('boxGeometry', { args: [0.1, 0.1, 0.003] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#707070' : '#1a73e8',
          metalness: isReal ? 0.85 : 0.95,
          roughness: isReal ? 0.2 : 0.1
        })
      )}

      {/* Contact pads */}
      {React.createElement('mesh', { position: [-0.35, -0.2, 0.008] },
        React.createElement('boxGeometry', { args: [0.15, 0.15, 0.002] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#707070' : '#1a73e8',
          metalness: isReal ? 0.85 : 0.95,
          roughness: isReal ? 0.2 : 0.1
        })
      )}

      {React.createElement('mesh', { position: [0.35, -0.2, 0.008] },
        React.createElement('boxGeometry', { args: [0.15, 0.15, 0.002] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#707070' : '#1a73e8',
          metalness: isReal ? 0.85 : 0.95,
          roughness: isReal ? 0.2 : 0.1
        })
      )}
    </group>
  )
}

// FinFET Single Transistor - realistic planar FinFET structure
// @ts-ignore
function FinFET({ x, y, z, isNPN, colorMode, offsetY = 0 }: { x: number; y: number; z: number; isNPN: boolean; colorMode: 'real' | 'inspection'; offsetY?: number }) {
  const isReal = colorMode === 'real'
  const sourceColor = isReal ? '#3a3a3a' : (isNPN ? '#ff9800' : '#00bcd4')
  const drainColor = isReal ? '#3a3a3a' : (isNPN ? '#ff9800' : '#00bcd4')
  const gateColor = isReal ? '#505050' : '#d32f2f'
  
  return (
    <group position={[x, y + offsetY, z]}>
      {/* Fin - vertical silicon fin (FinFET structure) */}
      {React.createElement('mesh', { position: [0, 0, 0.002] },
        React.createElement('boxGeometry', { args: [0.08, 0.35, 0.003] }),
        React.createElement('meshPhysicalMaterial', {
          color: '#404040',
          metalness: isReal ? 0.25 : 0.4,
          roughness: isReal ? 0.6 : 0.5
        })
      )}
      
      {/* Source region (left, diffusion) */}
      {React.createElement('mesh', { position: [-0.25, 0, 0.001] },
        React.createElement('boxGeometry', { args: [0.2, 0.25, 0.002] }),
        React.createElement('meshPhysicalMaterial', {
          color: sourceColor,
          metalness: isReal ? 0.2 : 0.6,
          roughness: isReal ? 0.7 : 0.3,
          emissive: isReal ? '#000000' : sourceColor,
          emissiveIntensity: isReal ? 0 : 0.2
        })
      )}
      
      {/* Drain region (right, diffusion) */}
      {React.createElement('mesh', { position: [0.25, 0, 0.001] },
        React.createElement('boxGeometry', { args: [0.2, 0.25, 0.002] }),
        React.createElement('meshPhysicalMaterial', {
          color: drainColor,
          metalness: isReal ? 0.2 : 0.6,
          roughness: isReal ? 0.7 : 0.3,
          emissive: isReal ? '#000000' : drainColor,
          emissiveIntensity: isReal ? 0 : 0.2
        })
      )}
      
      {/* Gate - wraps around fin (GAA = Gate All Around appearance) */}
      {React.createElement('mesh', { position: [0, 0, 0.006] },
        React.createElement('boxGeometry', { args: [0.14, 0.4, 0.004] }),
        React.createElement('meshPhysicalMaterial', {
          color: gateColor,
          metalness: isReal ? 0.4 : 0.8,
          roughness: isReal ? 0.4 : 0.15,
          emissive: isReal ? '#000000' : gateColor,
          emissiveIntensity: isReal ? 0 : 0.25
        })
      )}
      
      {/* Metal contact source */}
      {React.createElement('mesh', { position: [-0.25, 0, 0.009] },
        React.createElement('boxGeometry', { args: [0.18, 0.22, 0.002] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#707070' : '#1a73e8',
          metalness: isReal ? 0.85 : 0.95,
          roughness: isReal ? 0.2 : 0.1,
          emissive: isReal ? '#000000' : '#1a73e8',
          emissiveIntensity: isReal ? 0 : 0.15
        })
      )}
      
      {/* Metal contact drain */}
      {React.createElement('mesh', { position: [0.25, 0, 0.009] },
        React.createElement('boxGeometry', { args: [0.18, 0.22, 0.002] }),
        React.createElement('meshPhysicalMaterial', {
          color: isReal ? '#707070' : '#1a73e8',
          metalness: isReal ? 0.85 : 0.95,
          roughness: isReal ? 0.2 : 0.1,
          emissive: isReal ? '#000000' : '#1a73e8',
          emissiveIntensity: isReal ? 0 : 0.15
        })
      )}
    </group>
  )
}

// NAND Gate = 2 NPN in series (pull-down) + 2 PNP in parallel (pull-up)
// @ts-ignore
function NANDGate({ x, y, z, colorMode }: { x: number; y: number; z: number; colorMode: 'real' | 'inspection' }) {
  return (
    <group position={[x, y, z]}>
      {/* Pull-down network (NPN series) */}
      <FinFET x={-0.35} y={-0.25} z={0} isNPN={true} colorMode={colorMode} offsetY={0} />
      <FinFET x={0.35} y={-0.25} z={0} isNPN={true} colorMode={colorMode} offsetY={0} />
      
      {/* Pull-up network (PNP parallel) */}
      <FinFET x={-0.35} y={0.25} z={0} isNPN={false} colorMode={colorMode} offsetY={0} />
      <FinFET x={0.35} y={0.25} z={0} isNPN={false} colorMode={colorMode} offsetY={0} />
    </group>
  )
}

// NOR Gate = 2 NPN in parallel (pull-down) + 2 PNP in series (pull-up)
// @ts-ignore
function NORGate({ x, y, z, colorMode }: { x: number; y: number; z: number; colorMode: 'real' | 'inspection' }) {
  return (
    <group position={[x, y, z]}>
      {/* Pull-down network (NPN parallel - stacked vertically) */}
      <FinFET x={-0.3} y={-0.3} z={0} isNPN={true} colorMode={colorMode} offsetY={0} />
      <FinFET x={0.3} y={-0.3} z={0} isNPN={true} colorMode={colorMode} offsetY={0} />
      
      {/* Pull-up network (PNP series - stacked) */}
      <FinFET x={0} y={0.15} z={0} isNPN={false} colorMode={colorMode} offsetY={0.15} />
      <FinFET x={0} y={0.15} z={0} isNPN={false} colorMode={colorMode} offsetY={-0.15} />
    </group>
  )
}

// AND Gate = NAND + NOT buffer
// @ts-ignore
function ANDGate({ x, y, z, colorMode }: { x: number; y: number; z: number; colorMode: 'real' | 'inspection' }) {
  return (
    <group position={[x, y, z]}>
      {/* NAND core */}
      <FinFET x={-0.4} y={0.15} z={0} isNPN={true} colorMode={colorMode} offsetY={0} />
      <FinFET x={0} y={0.15} z={0} isNPN={true} colorMode={colorMode} offsetY={0} />
      <FinFET x={-0.4} y={-0.15} z={0} isNPN={false} colorMode={colorMode} offsetY={0} />
      <FinFET x={0} y={-0.15} z={0} isNPN={false} colorMode={colorMode} offsetY={0} />
      
      {/* NOT inverter buffer */}
      <FinFET x={0.45} y={0} z={0} isNPN={true} colorMode={colorMode} offsetY={0.15} />
      <FinFET x={0.45} y={0} z={0} isNPN={false} colorMode={colorMode} offsetY={-0.15} />
    </group>
  )
}

// OR Gate = NOR + NOT buffer
// @ts-ignore
function ORGate({ x, y, z, colorMode }: { x: number; y: number; z: number; colorMode: 'real' | 'inspection' }) {
  return (
    <group position={[x, y, z]}>
      {/* NOR core */}
      <FinFET x={-0.4} y={0.2} z={0} isNPN={true} colorMode={colorMode} offsetY={0} />
      <FinFET x={0} y={0.2} z={0} isNPN={true} colorMode={colorMode} offsetY={0} />
      <FinFET x={-0.15} y={-0.15} z={0} isNPN={false} colorMode={colorMode} offsetY={0.15} />
      <FinFET x={-0.15} y={-0.15} z={0} isNPN={false} colorMode={colorMode} offsetY={-0.15} />
      
      {/* NOT inverter buffer */}
      <FinFET x={0.45} y={0} z={0} isNPN={true} colorMode={colorMode} offsetY={0.15} />
      <FinFET x={0.45} y={0} z={0} isNPN={false} colorMode={colorMode} offsetY={-0.15} />
    </group>
  )
}

// XOR Gate = mix of transistors
// @ts-ignore
function XORGate({ x, y, z, colorMode }: { x: number; y: number; z: number; colorMode: 'real' | 'inspection' }) {
  return (
    <group position={[x, y, z]}>
      {/* 6 transistors for XOR logic */}
      <FinFET x={-0.4} y={0.25} z={0} isNPN={true} colorMode={colorMode} offsetY={0} />
      <FinFET x={0} y={0.25} z={0} isNPN={true} colorMode={colorMode} offsetY={0} />
      <FinFET x={0.4} y={0.25} z={0} isNPN={true} colorMode={colorMode} offsetY={0} />
      
      <FinFET x={-0.4} y={-0.25} z={0} isNPN={false} colorMode={colorMode} offsetY={0} />
      <FinFET x={0} y={-0.25} z={0} isNPN={false} colorMode={colorMode} offsetY={0} />
      <FinFET x={0.4} y={-0.25} z={0} isNPN={false} colorMode={colorMode} offsetY={0} />
    </group>
  )
}

// FF (Flip-Flop) = 4 cross-coupled transistors
// @ts-ignore
function FFGate({ x, y, z, colorMode }: { x: number; y: number; z: number; colorMode: 'real' | 'inspection' }) {
  return (
    <group position={[x, y, z]}>
      {/* Cross-coupled latch - 2 NPN + 2 PNP forming RS latch */}
      <FinFET x={-0.3} y={0.2} z={0} isNPN={true} colorMode={colorMode} offsetY={0} />
      <FinFET x={0.3} y={0.2} z={0} isNPN={true} colorMode={colorMode} offsetY={0} />
      
      <FinFET x={-0.3} y={-0.2} z={0} isNPN={false} colorMode={colorMode} offsetY={0} />
      <FinFET x={0.3} y={-0.2} z={0} isNPN={false} colorMode={colorMode} offsetY={0} />
    </group>
  )
}

// Choose gate implementation based on type
// @ts-ignore
function SmartTransistor({ x, y, z, color, type, colorMode }: { x: number; y: number; z: number; color: string; type: string; colorMode: 'real' | 'inspection' }) {
  switch (type) {
    case 'NAND':
      return <NANDGate x={x} y={y} z={z} colorMode={colorMode} />
    case 'NOR':
      return <NORGate x={x} y={y} z={z} colorMode={colorMode} />
    case 'AND':
      return <ANDGate x={x} y={y} z={z} colorMode={colorMode} />
    case 'OR':
      return <ORGate x={x} y={y} z={z} colorMode={colorMode} />
    case 'XOR':
      return <XORGate x={x} y={y} z={z} colorMode={colorMode} />
    case 'FF':
      return <FFGate x={x} y={y} z={z} colorMode={colorMode} />
    case 'R':
    case 'RES':
    case 'RESISTOR':
      return <Resistor x={x} y={y} z={z} colorMode={colorMode} />
    case 'L':
    case 'IND':
    case 'INDUCTOR':
      return <Inductor x={x} y={y} z={z} colorMode={colorMode} />
    case 'C':
    case 'CAP':
    case 'CAPACITOR':
      return <Capacitor x={x} y={y} z={z} colorMode={colorMode} />
    default:
      // Fallback: simple buffer = 1 NPN + 1 PNP
      return (
        <group position={[x, y, z]}>
          <FinFET x={0} y={0.15} z={0} isNPN={true} colorMode={colorMode} offsetY={0} />
          <FinFET x={0} y={-0.15} z={0} isNPN={false} colorMode={colorMode} offsetY={0} />
        </group>
      )
  }
}

// Realistic MOSFET transistor structure with color modes
// @ts-ignore
function RealisticTransistor({ x, y, z, color, type, colorMode }: { x: number; y: number; z: number; color: string; type: string; colorMode: 'real' | 'inspection' }) {
  // Color schemes
  const realColors = {
    substrate: '#1a1a1a',
    diffusion: '#4a4a4a',
    poly: '#3a3a3a',
    metal1: '#808080',
    via: '#6a6a6a',
    metal2: '#a8a8a8'
  }
  
  const inspectionColors = {
    substrate: '#2a2a2a',
    diffusion: '#ff9800',
    poly: '#d32f2f',
    metal1: '#1a73e8',
    via: '#558b2f',
    metal2: color // Use gate type color
  }
  
  const colors = colorMode === 'real' ? realColors : inspectionColors
  
  return (
    <group position={[x, y, z]}>
      {/* Substrate/Body layer (bottom) */}
      {React.createElement('mesh', { position: [0, 0, -0.08], castShadow: true, receiveShadow: true },
        React.createElement('boxGeometry', { args: [1.8, 1.2, 0.06] }),
        React.createElement('meshPhysicalMaterial', { 
          color: colors.substrate, 
          metalness: colorMode === 'real' ? 0.2 : 0.3, 
          roughness: colorMode === 'real' ? 0.8 : 0.6 
        })
      )}

      {/* Source region (diffusion - left) */}
      {React.createElement('mesh', { position: [-0.6, 0, -0.02], castShadow: true },
        React.createElement('boxGeometry', { args: [0.4, 0.8, 0.05] }),
        React.createElement('meshPhysicalMaterial', { 
          color: colors.diffusion, 
          metalness: colorMode === 'real' ? 0.15 : 0.4, 
          roughness: colorMode === 'real' ? 0.7 : 0.5, 
          emissive: colorMode === 'real' ? '#000000' : '#ff6600', 
          emissiveIntensity: colorMode === 'real' ? 0 : 0.15 
        })
      )}

      {/* Drain region (diffusion - right) */}
      {React.createElement('mesh', { position: [0.6, 0, -0.02], castShadow: true },
        React.createElement('boxGeometry', { args: [0.4, 0.8, 0.05] }),
        React.createElement('meshPhysicalMaterial', { 
          color: colors.diffusion, 
          metalness: colorMode === 'real' ? 0.15 : 0.4, 
          roughness: colorMode === 'real' ? 0.7 : 0.5, 
          emissive: colorMode === 'real' ? '#000000' : '#ff6600', 
          emissiveIntensity: colorMode === 'real' ? 0 : 0.15 
        })
      )}

      {/* Poly gate (center) - the control element */}
      {React.createElement('mesh', { position: [0, 0, 0.04], castShadow: true },
        React.createElement('boxGeometry', { args: [0.25, 0.95, 0.08] }),
        React.createElement('meshPhysicalMaterial', { 
          color: colors.poly, 
          metalness: colorMode === 'real' ? 0.25 : 0.7, 
          roughness: colorMode === 'real' ? 0.7 : 0.2, 
          emissive: colorMode === 'real' ? '#000000' : '#b71c1c', 
          emissiveIntensity: colorMode === 'real' ? 0 : 0.2 
        })
      )}

      {/* Metal1 source contact */}
      {React.createElement('mesh', { position: [-0.6, 0, 0.08], castShadow: true },
        React.createElement('boxGeometry', { args: [0.25, 0.3, 0.06] }),
        React.createElement('meshPhysicalMaterial', { 
          color: colors.metal1, 
          metalness: colorMode === 'real' ? 0.7 : 0.95, 
          roughness: colorMode === 'real' ? 0.3 : 0.1, 
          emissive: colorMode === 'real' ? '#000000' : '#1a73e8', 
          emissiveIntensity: colorMode === 'real' ? 0 : 0.15 
        })
      )}

      {/* Metal1 drain contact */}
      {React.createElement('mesh', { position: [0.6, 0, 0.08], castShadow: true },
        React.createElement('boxGeometry', { args: [0.25, 0.3, 0.06] }),
        React.createElement('meshPhysicalMaterial', { 
          color: colors.metal1, 
          metalness: colorMode === 'real' ? 0.7 : 0.95, 
          roughness: colorMode === 'real' ? 0.3 : 0.1, 
          emissive: colorMode === 'real' ? '#000000' : '#1a73e8', 
          emissiveIntensity: colorMode === 'real' ? 0 : 0.15 
        })
      )}

      {/* Metal1 gate contact */}
      {React.createElement('mesh', { position: [0, 0, 0.14], castShadow: true },
        React.createElement('boxGeometry', { args: [0.25, 0.2, 0.06] }),
        React.createElement('meshPhysicalMaterial', { 
          color: colors.metal1, 
          metalness: colorMode === 'real' ? 0.7 : 0.95, 
          roughness: colorMode === 'real' ? 0.3 : 0.1, 
          emissive: colorMode === 'real' ? '#000000' : '#1a73e8', 
          emissiveIntensity: colorMode === 'real' ? 0 : 0.15 
        })
      )}

      {/* Via to Metal2 (center) */}
      {React.createElement('mesh', { position: [0, 0, 0.17], castShadow: true },
        React.createElement('boxGeometry', { args: [0.18, 0.18, 0.04] }),
        React.createElement('meshPhysicalMaterial', { 
          color: colors.via, 
          metalness: colorMode === 'real' ? 0.5 : 0.9, 
          roughness: colorMode === 'real' ? 0.5 : 0.15, 
          emissive: colorMode === 'real' ? '#000000' : '#33691e', 
          emissiveIntensity: colorMode === 'real' ? 0 : 0.1 
        })
      )}

      {/* Metal2 routing layer (top) */}
      {React.createElement('mesh', { position: [0, 0, 0.22], castShadow: true },
        React.createElement('boxGeometry', { args: [0.2, 0.25, 0.05] }),
        React.createElement('meshPhysicalMaterial', { 
          color: colors.metal2, 
          metalness: colorMode === 'real' ? 0.8 : 0.88, 
          roughness: colorMode === 'real' ? 0.25 : 0.12, 
          emissive: colorMode === 'real' ? '#000000' : colors.metal2, 
          emissiveIntensity: colorMode === 'real' ? 0 : 0.2, 
          clearcoat: colorMode === 'real' ? 0.5 : 0.8, 
          clearcoatRoughness: colorMode === 'real' ? 0.3 : 0.15 
        })
      )}

      {/* Iridescent rainbow coating on metal surfaces (EUV laser effect) - only in real mode */}
      {colorMode === 'real' && (
        <>
          {/* Strong rainbow coating on Metal1 source - visible even when scaled down */}
          {React.createElement('mesh', { position: [-0.6, 0, 0.089], castShadow: false },
            React.createElement('boxGeometry', { args: [0.35, 0.95, 0.025] }),
            React.createElement('meshPhysicalMaterial', { 
              color: '#b0b0b0',
              metalness: 1.0, 
              roughness: 0.01,
              iridescence: 1.0,
              iridescenceIOR: 0.9,
              iridescenceThicknessRange: [200, 1200],
              opacity: 1.0,
              transparent: false,
              emissive: '#888888',
              emissiveIntensity: 0.4,
              side: 2 // THREE.DoubleSide - visible from both sides
            })
          )}

          {/* Strong rainbow coating on Metal1 drain */}
          {React.createElement('mesh', { position: [0.6, 0, 0.089], castShadow: false },
            React.createElement('boxGeometry', { args: [0.35, 0.95, 0.025] }),
            React.createElement('meshPhysicalMaterial', { 
              color: '#b0b0b0',
              metalness: 1.0, 
              roughness: 0.01,
              iridescence: 1.0,
              iridescenceIOR: 0.9,
              iridescenceThicknessRange: [200, 1200],
              opacity: 1.0,
              transparent: false,
              emissive: '#888888',
              emissiveIntensity: 0.4,
              side: 2
            })
          )}

          {/* Strong rainbow coating on Poly gate - center focus */}
          {React.createElement('mesh', { position: [0, 0, 0.06], castShadow: false },
            React.createElement('boxGeometry', { args: [0.35, 1.2, 0.025] }),
            React.createElement('meshPhysicalMaterial', { 
              color: '#a8a8a8',
              metalness: 1.0, 
              roughness: 0.008,
              iridescence: 1.0,
              iridescenceIOR: 0.85,
              iridescenceThicknessRange: [180, 1100],
              opacity: 1.0,
              transparent: false,
              emissive: '#999999',
              emissiveIntensity: 0.45,
              side: 2
            })
          )}

          {/* Strong rainbow coating on Metal1 contacts */}
          {React.createElement('mesh', { position: [-0.6, 0, 0.110], castShadow: false },
            React.createElement('boxGeometry', { args: [0.32, 0.4, 0.020] }),
            React.createElement('meshPhysicalMaterial', { 
              color: '#c0c0c0',
              metalness: 1.0, 
              roughness: 0.01,
              iridescence: 1.0,
              iridescenceIOR: 0.95,
              iridescenceThicknessRange: [160, 950],
              opacity: 1.0,
              transparent: false,
              emissive: '#999999',
              emissiveIntensity: 0.35,
              side: 2
            })
          )}

          {React.createElement('mesh', { position: [0.6, 0, 0.110], castShadow: false },
            React.createElement('boxGeometry', { args: [0.32, 0.4, 0.020] }),
            React.createElement('meshPhysicalMaterial', { 
              color: '#c0c0c0',
              metalness: 1.0, 
              roughness: 0.01,
              iridescence: 1.0,
              iridescenceIOR: 0.95,
              iridescenceThicknessRange: [160, 950],
              opacity: 1.0,
              transparent: false,
              emissive: '#999999',
              emissiveIntensity: 0.35,
              side: 2
            })
          )}

          {React.createElement('mesh', { position: [0, 0, 0.160], castShadow: false },
            React.createElement('boxGeometry', { args: [0.32, 0.28, 0.020] }),
            React.createElement('meshPhysicalMaterial', { 
              color: '#c0c0c0',
              metalness: 1.0, 
              roughness: 0.01,
              iridescence: 1.0,
              iridescenceIOR: 0.95,
              iridescenceThicknessRange: [160, 950],
              opacity: 1.0,
              transparent: false,
              emissive: '#999999',
              emissiveIntensity: 0.35,
              side: 2
            })
          )}

          {/* Dominant rainbow coating on Metal2 - top visible surface */}
          {React.createElement('mesh', { position: [0, 0, 0.235], castShadow: false },
            React.createElement('boxGeometry', { args: [0.28, 0.35, 0.030] }),
            React.createElement('meshPhysicalMaterial', { 
              color: '#a0a0a0',
              metalness: 1.0, 
              roughness: 0.005,
              iridescence: 1.0,
              iridescenceIOR: 0.8,
              iridescenceThicknessRange: [140, 1300],
              opacity: 1.0,
              transparent: false,
              emissive: '#aaaaaa',
              emissiveIntensity: 0.5,
              side: 2
            })
          )}

          {/* Extra edge highlights for rainbow effect visibility */}
          {React.createElement('mesh', { position: [0, 0.6, 0.15], castShadow: false },
            React.createElement('boxGeometry', { args: [1.9, 0.15, 0.015] }),
            React.createElement('meshPhysicalMaterial', { 
              color: '#c8c8c8',
              metalness: 1.0, 
              roughness: 0.008,
              iridescence: 1.0,
              iridescenceIOR: 0.88,
              iridescenceThicknessRange: [170, 1000],
              opacity: 0.95,
              transparent: true,
              emissive: '#888888',
              emissiveIntensity: 0.3
            })
          )}

          {React.createElement('mesh', { position: [0, -0.6, 0.15], castShadow: false },
            React.createElement('boxGeometry', { args: [1.9, 0.15, 0.015] }),
            React.createElement('meshPhysicalMaterial', { 
              color: '#c8c8c8',
              metalness: 1.0, 
              roughness: 0.008,
              iridescence: 1.0,
              iridescenceIOR: 0.88,
              iridescenceThicknessRange: [170, 1000],
              opacity: 0.95,
              transparent: true,
              emissive: '#888888',
              emissiveIntensity: 0.3
            })
          )}
        </>
      )}
    </group>
  )
}

// UV Etching patterns on wafer surface - multiple IC blocks with realistic transistor structure
// @ts-ignore
function UVEtchingPattern({ nodes, gridCols, gridRows, transistorScale, colorMode }: { nodes: NodeData[]; gridCols: number; gridRows: number; transistorScale: number; colorMode: 'real' | 'inspection' }) {
  const colors: Record<string, string> = {
    'AND': '#4CAF50',
    'OR': '#4a86e8',
    'XOR': '#9C27B0',
    'NOR': '#E91E63',
    'NAND': '#2196F3',
    'FF': '#00BCD4',
    'R': '#E91E63',
    'L': '#2196F3',
    'C': '#FF9800'
  }

  // Debug
  console.log('[UVEtching] Nodes:', nodes.length, 'Grid:', gridCols, 'x', gridRows)
  if (nodes.length === 0) {
    console.warn('[UVEtching] No nodes to render!')
    return null
  }

  // Distribute nodes across blocks - FIXED
  const cols = Math.max(1, gridCols)
  const rows = Math.max(1, gridRows)
  const totalBlocks = cols * rows
  const nodesPerBlock = Math.max(1, Math.ceil(nodes.length / totalBlocks))
  
  const baseSpacingX = 8
  const baseSpacingY = 3.5
  const scaleFactor = transistorScale / 2500
  const blockSpacingX = baseSpacingX / scaleFactor
  const blockSpacingY = baseSpacingY / scaleFactor
  const startX = -(cols - 1) * blockSpacingX / 2
  const startY = -(rows - 1) * blockSpacingY / 2

  console.log('[UVEtching] Blocks:', totalBlocks, 'NodesPerBlock:', nodesPerBlock)

  return (
    <group scale={transistorScale / 2500}>
      {Array.from({ length: rows }).map((_, row) =>
        Array.from({ length: cols }).map((_, col) => {
          const blockX = startX + col * blockSpacingX
          const blockY = startY + row * blockSpacingY
          const blockIdx = row * cols + col
          const blockStartNode = blockIdx * nodesPerBlock
          const blockEndNode = Math.min(blockStartNode + nodesPerBlock, nodes.length)
          const blockNodes = nodes.slice(blockStartNode, blockEndNode)

          if (blockNodes.length === 0) return null

          return (
            <group key={`block-${row}-${col}`}>
              {/* Render all nodes assigned to this block */}
              {blockNodes.map((node, nodeIdx) => {
                // Layout nodes in grid within block
                const txGridWidth = Math.ceil(Math.sqrt(nodesPerBlock))
                const txX = blockX + (nodeIdx % txGridWidth - (txGridWidth - 1) / 2) * 2.2
                const txY = blockY + (Math.floor(nodeIdx / txGridWidth) - Math.floor((txGridWidth - 1) / 2)) * 1.8
                const color = colors[node.type] || '#9E9E9E'
                
                console.log('[UVEtching] Render node', node.id, 'type:', node.type, 'at', blockIdx, '(', txX, txY, ')')
                
                return (
                  <SmartTransistor
                    key={`transistor-${row}-${col}-${nodeIdx}`}
                    x={txX}
                    y={txY}
                    z={-0.65 * (2500 / transistorScale)}
                    color={color}
                    type={node?.type || 'NMOS'}
                    colorMode={colorMode}
                  />
                )
              })}
            </group>
          )
        })
      )}
    </group>
  )
}

type NodeData = {
  id: string
  type: string
  x?: number
  y?: number
  z?: number
}

type NetData = {
  id: string
  points: [number, number, number][]
  fromNode?: string
  toNode?: string
}

// Metal routing layers that connect IC blocks on wafer
// @ts-ignore
function WaferRouting({ nets, nodeMap, gridCols, gridRows, transistorScale }: { nets: NetData[]; nodeMap: Map<string, { blockRow: number; blockCol: number; x: number; y: number }>; gridCols: number; gridRows: number; transistorScale: number }) {
  const scaleFactor = transistorScale / 2500
  const baseSpacingX = 8
  const baseSpacingY = 3.5
  const blockSpacingX = baseSpacingX / scaleFactor
  const blockSpacingY = baseSpacingY / scaleFactor

  const routes: any[] = []
  const routeColors = ['#FFD700', '#FF69B4', '#00CED1', '#FF6347', '#32CD32', '#FF1493']
  
  nets.forEach((net, netIdx) => {
    // Use explicit fromNode and toNode from net definition
    const startNodeId = net.fromNode
    const endNodeId = net.toNode
    
    if (!startNodeId || !endNodeId) {
      console.warn(`Net ${net.id} missing fromNode or toNode`)
      return
    }

    // Get node positions from map
    const startNodePos = nodeMap.get(startNodeId)
    const endNodePos = nodeMap.get(endNodeId)
    
    if (!startNodePos || !endNodePos) {
      console.warn(`Net ${net.id}: Could not find node positions for ${startNodeId} or ${endNodeId}`)
      return
    }

    // Calculate absolute block positions
    const cols = gridCols
    const startX = -(cols - 1) * blockSpacingX / 2
    const startY = -(gridRows - 1) * blockSpacingY / 2

    const startBlockX = startX + startNodePos.blockCol * blockSpacingX + startNodePos.x
    const startBlockY = startY + startNodePos.blockRow * blockSpacingY + startNodePos.y
    
    const endBlockX = startX + endNodePos.blockCol * blockSpacingX + endNodePos.x
    const endBlockY = startY + endNodePos.blockRow * blockSpacingY + endNodePos.y

    // Create L-shaped routing path (Manhattan style) with metal layers
    const midX = (startBlockX + endBlockX) / 2
    const routeColor = routeColors[netIdx % routeColors.length]

    // Metal1 layer - vertical segment
    const seg1 = [
      new THREE.Vector3(startBlockX, startBlockY, 0.15),
      new THREE.Vector3(midX, startBlockY, 0.15)
    ]

    // Metal2 layer - horizontal segment (different height for layer separation)
    const seg2 = [
      new THREE.Vector3(midX, startBlockY, 0.22),
      new THREE.Vector3(endBlockX, endBlockY, 0.22)
    ]

    routes.push({ segments: [seg1, seg2], color: routeColor, netId: net.id, labels: [startNodeId, endNodeId] })
  })

  return (
    <group scale={transistorScale / 2500}>
      {routes.map((route, idx) => (
        <group key={`route-${idx}`}>
          {route.segments.map((seg: any, segIdx: number) => (
            <Line key={`seg-${idx}-${segIdx}`} points={seg} color={route.color} linewidth={2} />
          ))}
          {/* Add wire mesh for better visibility */}
          {route.segments.map((seg: any, segIdx: number) => {
            const start = seg[0]
            const end = seg[1]
            const dir = new THREE.Vector3().subVectors(end, start)
            const length = dir.length()
            if (length === 0) return null

            const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5)
            const yAxis = new THREE.Vector3(0, 1, 0)
            const quat = new THREE.Quaternion().setFromUnitVectors(yAxis, dir.clone().normalize())

            return (
              React.createElement('mesh', { key: `wire-${idx}-${segIdx}`, position: [mid.x, mid.y, mid.z], quaternion: quat },
                React.createElement('cylinderGeometry', { attach: 'geometry', args: [0.08, 0.08, length, 8] }),
                React.createElement('meshStandardMaterial', { attach: 'material', color: route.color, metalness: 0.9, roughness: 0.1, emissive: route.color, emissiveIntensity: 0.3 })
              )
            )
          })}
        </group>
      ))}
    </group>
  )
}

// Lightweight mapping of layer -> visual properties
const LAYER_MAP: Record<number, { color: string; thickness: number; name: string }> = {
  1: { color: '#6aa84f', thickness: 0.12, name: 'Diffusion' },
  2: { color: '#e06666', thickness: 0.08, name: 'Poly' },
  3: { color: '#4a86e8', thickness: 0.06, name: 'Metal1' },
  4: { color: '#8a8a8a', thickness: 0.04, name: 'Via' },
}

// @ts-ignore
function LayoutLayerMeshes({ layout, visibleLayers, clipZ }: { layout: any; visibleLayers: Record<number, boolean>; clipZ: number }) {
  if (!layout || !layout.layers) return null

  const layerElements: any = []
  for (const layerObj of layout.layers) {
    const lay = layerObj.layer as number
    if (!visibleLayers[lay]) continue
    const props = LAYER_MAP[lay] || { color: '#999', thickness: 0.05, name: `L${lay}` }
    
    for (let pidx = 0; pidx < layerObj.polygons.length; pidx++) {
      const poly = layerObj.polygons[pidx] as number[][]
      const shape = new THREE.Shape()
      for (let i = 0; i < poly.length; i++) {
        const pt = poly[i]
        if (i === 0) shape.moveTo(pt[0], pt[1])
        else shape.lineTo(pt[0], pt[1])
      }
      shape.closePath()

      const extrudeSettings = { depth: props.thickness, bevelEnabled: false }
      const geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings as any)
      const z = (lay - 1) * 0.2

      if (geometry.translate) geometry.translate(0, 0, z)
      if (z + props.thickness > clipZ) continue

      layerElements.push(
        React.createElement('mesh', { key: `lay-${lay}-p-${pidx}`, geometry },
          React.createElement('meshStandardMaterial', { color: props.color, metalness: 0.2, roughness: 0.5 })
        )
      )
    }
  }

  return React.createElement('group', null, layerElements)
}

// @ts-ignore
function Scene({ nodes, nets, layout, visibleLayers, clipZ, gridCols, gridRows, transistorScale, colorMode }: { nodes: NodeData[]; nets: NetData[]; layout: any; visibleLayers: Record<number, boolean>; clipZ: number; gridCols: number; gridRows: number; transistorScale: number; colorMode: 'real' | 'inspection' }) {
  const nodeMeshes = useMemo(() => {
    return nodes.map((n, i) => {
      const x = n.x ?? (i % 6) * 4 - 10
      const y = n.y ?? Math.floor(i / 6) * 4 - 8
      const z = n.z ?? 1.5  // Raised well above wafer
      return { ...n, x, y, z }
    })
  }, [nodes])

  // Create node map for routing: nodeId -> block position
  const nodeMap = useMemo(() => {
    const map = new Map<string, { blockRow: number; blockCol: number; x: number; y: number }>()
    const cols = gridCols
    const rows = gridRows
    
    // Distribute nodes across all blocks
    nodes.forEach((node, i) => {
      const blockIdx = i % (cols * rows)
      const blockRow = Math.floor(blockIdx / cols)
      const blockCol = blockIdx % cols
      
      const nodeInBlock = Math.floor(i / (cols * rows))
      const x = (node.x ?? (nodeInBlock % 6) * 4 - 10) * 1.2
      const y = (node.y ?? Math.floor(nodeInBlock / 6) * 4 - 8) * 1.2
      
      map.set(node.id, { blockRow, blockCol, x, y })
    })
    return map
  }, [nodes, gridCols, gridRows])

  // Debug: Log scene data
  console.log('[Scene] Nodes count:', nodes.length, 'Nets count:', nets.length, 'Layout:', !!layout)

  return (
    <>
      {/* Lighting */}
      <ambientLight intensity={0.6} />
      <directionalLight position={[20, 25, 20]} intensity={1.5} castShadow shadow-mapSize-width={2048} shadow-mapSize-height={2048} />
      <directionalLight position={[-15, 10, -15]} intensity={0.5} />
      {React.createElement('pointLight', { position: [0, 8, 0], intensity: 0.4, color: '#ffffff' })}
      
      {/* Silicon wafer substrate - shiny silver metallic (horizontal) */}
      {React.createElement('mesh', { position: [0, 0, -1.2], rotation: [Math.PI / 2, 0, 0], receiveShadow: true, castShadow: true, geometry: new THREE.CylinderGeometry(60, 60, 0.8, 128), material: new THREE.MeshPhysicalMaterial({ color: '#e8e8e8', metalness: 1.0, roughness: 0.12, clearcoat: 1.0, clearcoatRoughness: 0.05, reflectivity: 0.9, emissive: '#444444', emissiveIntensity: 0.02 }) })}

      {/* Wafer edge (beveled rim) */}
      {React.createElement('mesh', { position: [0, 0, -0.8], rotation: [Math.PI / 2, 0, 0], receiveShadow: true, geometry: new THREE.CylinderGeometry(61, 58, 0.3, 128), material: new THREE.MeshPhysicalMaterial({ color: '#c0c0c0', metalness: 0.95, roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.15 }) })}

      {/* Wafer grid markings */}

      {/* Environment and contact shadows for realism */}
      <Environment preset="city" />
      <ContactShadows rotation-x={Math.PI / 2} position={[0, 0, -1.4]} opacity={0.6} width={120} height={120} blur={4} far={10} />

      {/* Layout meshes (transistors, diffusion, poly, metal) */}
      {layout && <LayoutLayerMeshes layout={layout} visibleLayers={visibleLayers} clipZ={clipZ} />}

      {/* UV Etching patterns on wafer */}
      <UVEtchingPattern nodes={nodeMeshes} gridCols={gridCols} gridRows={gridRows} transistorScale={transistorScale} colorMode={colorMode} />

      {/* Wafer routing - metal layers connecting IC blocks */}
      <WaferRouting nets={nets} nodeMap={nodeMap} gridCols={gridCols} gridRows={gridRows} transistorScale={transistorScale} />

      <OrbitControls enableDamping={true} dampingFactor={0.08} minDistance={0.001} maxDistance={10000} />
    </>
  )
}

// Interconnect routing visualization (nets as 3D tubes connecting gates)
function InterconnectRoute({ net }: { net: NetData }) {
  if (!net.points || net.points.length < 2) return null

  // convert points to Vector3 for easier math
  const pts = net.points.map(p => new THREE.Vector3(p[0], p[1], p[2]))

  return (
    <>
      {pts.map((to, i) => {
        if (i === 0) return null
        const from = pts[i - 1]
        const dir = new THREE.Vector3().subVectors(to, from)
        const length = dir.length()
        if (length === 0) return null

        const mid = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5)

        // Cylinder default axis is +Y; compute quaternion from Y to dir
        const yAxis = new THREE.Vector3(0, 1, 0)
        const quat = new THREE.Quaternion().setFromUnitVectors(yAxis, dir.clone().normalize())

        return (
          <group key={`route-${net.id}-${i}`} position={[mid.x, mid.y, mid.z]}>
            <mesh quaternion={quat} castShadow receiveShadow geometry={new THREE.CylinderGeometry(0.12, 0.12, length, 12)} material={new THREE.MeshStandardMaterial({ color: '#6f86d6', metalness: 1.0, roughness: 0.18, emissive: '#2b4a8a', emissiveIntensity: 0.06 })} />

            {/* end-cap spheres for nicer visuals */}
            <mesh position={[from.x - mid.x, from.y - mid.y, from.z - mid.z]} castShadow geometry={new THREE.SphereGeometry(0.14, 12, 12)} material={new THREE.MeshStandardMaterial({ color: '#6f86d6', metalness: 1.0, roughness: 0.18 })} />
            <mesh position={[to.x - mid.x, to.y - mid.y, to.z - mid.z]} castShadow geometry={new THREE.SphereGeometry(0.14, 12, 12)} material={new THREE.MeshStandardMaterial({ color: '#6f86d6', metalness: 1.0, roughness: 0.18 })} />
          </group>
        )
      })}
    </>
  )
} 

export default function ThreeViewer({ nodes, nets }: { nodes: NodeData[]; nets: NetData[] }) {
  const [layout, setLayout] = useState<any | null>(null)
  const [visibleLayers, setVisibleLayers] = useState<Record<number, boolean>>({ 1: true, 2: true, 3: true, 4: true })
  const [loadingLayout, setLoadingLayout] = useState(false)
  const [clipZ, setClipZ] = useState(10)
  const [fullscreen, setFullscreen] = useState(false)
  const [gridCols, setGridCols] = useState(3)
  const [gridRows, setGridRows] = useState(3)
  const [transistorScale, setTransistorScale] = useState(2500) // nm (1 nm to 2500 nm)
  const [colorMode, setColorMode] = useState<'real' | 'inspection'>('real') // Color scheme

  useEffect(() => {
    // nothing auto-loading by default
  }, [])

  async function loadLayout() {
    setLoadingLayout(true)
    try {
      const resp = await fetch('http://localhost:3000/api/layout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) })
      const data = await resp.json()
      if (data.layout) {
        setLayout(data.layout)
      } else {
        console.warn('No layout returned', data)
      }
    } catch (err) {
      console.error('Layout fetch error', err)
    } finally {
      setLoadingLayout(false)
    }
  }

  function toggleLayer(lay: number) {
    setVisibleLayers(prev => ({ ...prev, [lay]: !prev[lay] }))
  }

  const layersPresent = (layout?.layers || []).map((l: any) => l.layer)

  return (
    <div style={{ 
      width: fullscreen ? '100vw' : '100%', 
      height: fullscreen ? '100vh' : '800px', 
      minHeight: fullscreen ? '100vh' : '90vh',
      border: '1px solid #ddd', 
      position: fullscreen ? 'fixed' : 'relative',
      top: fullscreen ? 0 : 'auto',
      left: fullscreen ? 0 : 'auto',
      zIndex: fullscreen ? 10000 : 'auto',
      backgroundColor: '#1a1a1a'
    }}>
      <div style={{ position: 'absolute', left: 12, top: 12, zIndex: 10001, background: 'rgba(0,0,0,0.85)', color: '#fff', padding: 10, borderRadius: 8, fontSize: 13 }}>
        <div style={{ marginBottom: 8 }}>
          <button onClick={() => setFullscreen(!fullscreen)} style={{ padding: '8px 12px', marginRight: 8, background: fullscreen ? '#ff6b6b' : '#4a9eff', border: 'none', color: '#fff', borderRadius: 4, cursor: 'pointer', fontWeight: 'bold' }}>
            {fullscreen ? '⬜ Exit Full Screen' : '⬛ Full Screen'}
          </button>
        </div>
        <div style={{ marginBottom: 8 }}>
          <button onClick={loadLayout} disabled={loadingLayout} style={{ padding: '6px 10px', background: '#2d8659', border: 'none', color: '#fff', borderRadius: 4, cursor: 'pointer' }}>{loadingLayout ? 'Generating...' : 'Load transistor layout (fast mock)'}</button>
        </div>
        <div style={{ marginBottom: 8 }}>Clip Z: <input type="range" min={0} max={20} value={clipZ} onChange={e => setClipZ(Number(e.target.value))} style={{ width: 120 }} /></div>
        <div style={{ marginBottom: 8 }}>
          <strong>Wafer Grid</strong>
          <div style={{ fontSize: 12, marginTop: 4 }}>
            <div>Cols: {gridCols} <input type="range" min={1} max={8} value={gridCols} onChange={e => setGridCols(Number(e.target.value))} style={{ width: 100 }} /></div>
            <div>Rows: {gridRows} <input type="range" min={1} max={8} value={gridRows} onChange={e => setGridRows(Number(e.target.value))} style={{ width: 100 }} /></div>
          </div>
        </div>
        <div style={{ marginBottom: 8 }}>
          <strong>Transistor Scale (Nanometers)</strong>
          <div style={{ fontSize: 12, marginTop: 4 }}>
            <div>{transistorScale.toFixed(0)} nm <input type="range" min={1} max={2500} step={1} value={transistorScale} onChange={e => setTransistorScale(Number(e.target.value))} style={{ width: 100 }} /></div>
            <div style={{ fontSize: 10, color: '#888' }}>1nm - 2500nm (real nanometer scale)</div>
          </div>
        </div>
        <div style={{ marginBottom: 8 }}>
          <strong>Color Mode</strong>
          <div style={{ fontSize: 12, marginTop: 4, display: 'flex', gap: 8 }}>
            <button 
              onClick={() => setColorMode('real')} 
              style={{ 
                flex: 1, 
                padding: '6px 8px', 
                background: colorMode === 'real' ? '#558b2f' : '#333', 
                border: 'none', 
                color: '#fff', 
                borderRadius: 4, 
                cursor: 'pointer',
                fontSize: 11
              }}
            >
              🔬 Real (EUV)
            </button>
            <button 
              onClick={() => setColorMode('inspection')} 
              style={{ 
                flex: 1, 
                padding: '6px 8px', 
                background: colorMode === 'inspection' ? '#1a73e8' : '#333', 
                border: 'none', 
                color: '#fff', 
                borderRadius: 4, 
                cursor: 'pointer',
                fontSize: 11
              }}
            >
              🔍 Inspection
            </button>
          </div>
        </div>
        <div style={{ maxHeight: 200, overflow: 'auto' }}>
          <strong>Layers</strong>
          {(layersPresent.length ? layersPresent : Object.keys(LAYER_MAP).map(k => Number(k))).map((lay: number) => (
            <div key={lay}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input type="checkbox" checked={!!visibleLayers[lay]} onChange={() => toggleLayer(lay)} />
                <span style={{ width: 12, height: 12, background: (LAYER_MAP[lay] || { color: '#999' }).color, display: 'inline-block' }} />
                <span style={{ marginLeft: 6 }}>{(LAYER_MAP[lay] && LAYER_MAP[lay].name) || `L${lay}`}</span>
              </label>
            </div>
          ))}
        </div>
      </div>

      <Canvas shadows camera={{ position: [5, -20, 40], fov: 45 }}>
        <Scene nodes={nodes} nets={nets} layout={layout} visibleLayers={visibleLayers} clipZ={clipZ} gridCols={gridCols} gridRows={gridRows} transistorScale={transistorScale} colorMode={colorMode} />
      </Canvas>
    </div>
  )
}
