import React, { useState } from 'react'
import SchematicEditor from './SchematicEditor'
import Welcome from './Welcome'
import PhysicsSimulator from './PhysicsSimulator'
import PCBDesigner from './PCBDesigner'
import { MaterialsProvider } from './context/MaterialsContext'

type AppScreen = 'welcome' | 'processor-ide' | 'pcb-designer-ide' | 'physics-simulator'

export default function App() {
  const [currentScreen, setCurrentScreen] = useState<AppScreen>('welcome')

  return (
    <MaterialsProvider>
      <div style={{ width: '100%', height: '100vh', margin: 0, padding: 0 }}>
        {currentScreen === 'welcome' && (
          <Welcome
            onStartProcessorIDE={() => setCurrentScreen('processor-ide')}
            onStartPCBDesignerIDE={() => setCurrentScreen('pcb-designer-ide')}
            onStartPhysicsSimulator={() => setCurrentScreen('physics-simulator')}
          />
        )}
        {currentScreen === 'processor-ide' && (
          <div style={{ width: '100%', height: '100%', position: 'relative' }}>
            <button
              onClick={() => setCurrentScreen('welcome')}
              style={{
                position: 'absolute',
                top: '16px',
                right: '16px',
                zIndex: 1000,
                padding: '8px 14px',
                backgroundColor: 'rgba(255, 255, 255, 0.9)',
                color: '#64748b',
                border: '1px solid #e2e8f0',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: '500',
                transition: 'all 0.2s',
                backdropFilter: 'blur(10px)'
              }}
              onMouseEnter={(e) => {
                const el = e.currentTarget as HTMLButtonElement
                el.style.backgroundColor = '#ffffff'
                el.style.color = '#0f172a'
                el.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.1)'
              }}
              onMouseLeave={(e) => {
                const el = e.currentTarget as HTMLButtonElement
                el.style.backgroundColor = 'rgba(255, 255, 255, 0.9)'
                el.style.color = '#64748b'
                el.style.boxShadow = 'none'
              }}
            >
              ← Home
            </button>
            <SchematicEditor />
          </div>
        )}
        {currentScreen === 'pcb-designer-ide' && (
          <div style={{ width: '100%', height: '100%', position: 'relative', backgroundColor: '#ffffff' }}>
            <button
              onClick={() => setCurrentScreen('welcome')}
              style={{
                position: 'absolute',
                top: '16px',
                right: '16px',
                zIndex: 1000,
                padding: '8px 14px',
                backgroundColor: 'rgba(255, 255, 255, 0.9)',
                color: '#64748b',
                border: '1px solid #e2e8f0',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: '500',
                transition: 'all 0.2s',
                backdropFilter: 'blur(10px)'
              }}
              onMouseEnter={(e) => {
                const el = e.currentTarget as HTMLButtonElement
                el.style.backgroundColor = '#ffffff'
                el.style.color = '#0f172a'
                el.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.1)'
              }}
              onMouseLeave={(e) => {
                const el = e.currentTarget as HTMLButtonElement
                el.style.backgroundColor = 'rgba(255, 255, 255, 0.9)'
                el.style.color = '#64748b'
                el.style.boxShadow = 'none'
              }}
            >
              ← Home
            </button>
            <div style={{ width: '100%', height: '100vh' }}>
              <PCBDesigner />
            </div>
          </div>
        )}
        {currentScreen === 'physics-simulator' && (
          <div style={{ width: '100%', height: '100vh', overflowY: 'auto', backgroundColor: '#f9fafb' }}>
            <button
              onClick={() => setCurrentScreen('welcome')}
              style={{
                position: 'sticky',
                top: '16px',
                right: '16px',
                zIndex: 1000,
                padding: '8px 14px',
                backgroundColor: 'rgba(255, 255, 255, 0.9)',
                color: '#64748b',
                border: '1px solid #e2e8f0',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: '500',
                transition: 'all 0.2s',
                backdropFilter: 'blur(10px)',
                float: 'right',
                margin: '16px'
              }}
              onMouseEnter={(e) => {
                const el = e.currentTarget as HTMLButtonElement
                el.style.backgroundColor = '#ffffff'
                el.style.color = '#0f172a'
                el.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.1)'
              }}
              onMouseLeave={(e) => {
                const el = e.currentTarget as HTMLButtonElement
                el.style.backgroundColor = 'rgba(255, 255, 255, 0.9)'
                el.style.color = '#64748b'
                el.style.boxShadow = 'none'
              }}
            >
              ← Home
            </button>
            <div style={{ padding: '40px', maxWidth: '1200px', margin: '0 auto' }}>
              <PhysicsSimulator />
            </div>
          </div>
        )}
      </div>
    </MaterialsProvider>
  )
}