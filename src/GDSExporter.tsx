import React, { useState, useEffect } from 'react'
import { apiClient, API_BASE_URL } from './utils/apiClient'
import { logger, LOG_CATEGORIES } from './utils/logger'
import GDSViewer from './GDSViewer'

interface GDSExporterProps {
  verilogCode?: string
  onExportComplete?: (result: any) => void
}

export default function GDSExporter({ verilogCode = '', onExportComplete }: GDSExporterProps) {
  const [techNode, setTechNode] = useState<string>('28nm')
  const [isGenerating, setIsGenerating] = useState(false)
  const [result, setResult] = useState<any>(null)
  const [error, setError] = useState<string>('')
  const [availableFormats, setAvailableFormats] = useState<any[]>([])
  const [backendStatus, setBackendStatus] = useState<'checking' | 'online' | 'offline'>('checking')
  const [showPathDialog, setShowPathDialog] = useState(false)
  const [savePath, setSavePath] = useState<string>(
    typeof window !== 'undefined' ? window.location.hostname === 'localhost' 
      ? 'C:\\Users\\' + (navigator.userAgent.includes('Windows') ? 'Downloads' : 'Downloads')
      : '/tmp'
    : '/tmp'
  )
  const [customPath, setCustomPath] = useState<string>(savePath)
  const [showGDSViewer, setShowGDSViewer] = useState(false)
  const [gdsFileData, setGdsFileData] = useState<Uint8Array | null>(null)

  useEffect(() => {
    // Check backend connectivity and fetch available GDS formats
    const checkBackendAndFormats = async () => {
      logger.debug(LOG_CATEGORIES.EXPORT, 'Checking backend connectivity', { url: API_BASE_URL })
      
      const isOnline = await apiClient.healthCheck()
      setBackendStatus(isOnline ? 'online' : 'offline')

      const response = await apiClient.get<any>('/api/gds-formats')
      if (response.success && response.data) {
        setAvailableFormats(response.data.formats || [])
        logger.info(LOG_CATEGORIES.EXPORT, 'Formats loaded', { 
          count: response.data.formats?.length || 0 
        })
      } else {
        logger.warn(LOG_CATEGORIES.EXPORT, 'Failed to load formats', { 
          error: response.error 
        })
        setAvailableFormats([
          { name: '28nm', label: 'TSMC 28nm' },
          { name: '14nm', label: 'TSMC 14nm' },
          { name: '7nm', label: 'TSMC 7nm' },
          { name: '5nm', label: 'TSMC 5nm' }
        ])
      }
    }

    checkBackendAndFormats()
  }, [])

  const handleGenerate = async () => {
    if (!verilogCode) {
      setError('No Verilog code provided')
      return
    }

    if (backendStatus === 'offline') {
      setError(`Backend server not responding at ${API_BASE_URL}\n\n💡 Start it with:\ncd server-api && npm run dev`)
      return
    }

    // Show path dialog first before generating
    setShowPathDialog(true)
  }

  const triggerDownload = (url: string, filename: string) => {
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.style.display = 'none'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const handleGenerateWithPath = async () => {
    setShowPathDialog(false)
    setSavePath(customPath)
    setIsGenerating(true)
    setError('')
    setResult(null)

    try {
      logger.info(LOG_CATEGORIES.EXPORT, 'Starting GDS generation', {
        techNode,
        verilogLength: verilogCode.length,
        savePath: customPath
      })

      const response = await apiClient.post<any>('/api/generate-gds', {
        verilog: verilogCode,
        techNode: techNode,
        savePath: customPath
      })

      setIsGenerating(false)

      if (response.success && response.data) {
        logger.info(LOG_CATEGORIES.EXPORT, '✓ GDS generation successful', {
          files: response.data.files?.length || 0
        })
        
        // Ensure result has the right structure
        const resultData = {
          success: true,
          techNode: response.data.techNode || techNode,
          files: response.data.files || [],
          gds: response.data.gds,
          mebes: response.data.mebes,
          maskData: response.data.maskData,
          doseMatrix: response.data.doseMatrix,
          message: response.data.message,
          ...response.data
        }
        
        setResult(resultData)
        onExportComplete?.(resultData)

        // Auto-download all files with slight delays to avoid overwhelming browser
        if (resultData.gds) {
          setTimeout(() => triggerDownload(resultData.gds, 'design.gds'), 100)
        }
        if (resultData.mebes) {
          setTimeout(() => triggerDownload(resultData.mebes, 'mebes_mask.json'), 300)
        }
        if (resultData.maskData) {
          setTimeout(() => triggerDownload(resultData.maskData, 'mask_data.json'), 500)
        }
        if (resultData.doseMatrix) {
          setTimeout(() => triggerDownload(resultData.doseMatrix, 'dose_matrix.json'), 700)
        }

        logger.info(LOG_CATEGORIES.EXPORT, 'Auto-download triggered for all files', {})
      } else {
        logger.error(LOG_CATEGORIES.EXPORT, '✗ GDS generation failed', {
          error: response.error
        })
        let errorMsg = response.error || 'Generation failed'
        if (response.hint) {
          errorMsg += `\n\n💡 ${response.hint}`
        }
        if (response.details) {
          errorMsg += `\n\nDetails: ${response.details}`
        }
        setError(errorMsg)
      }
    } catch (err) {
      logger.error(LOG_CATEGORIES.EXPORT, 'Generation error', err)
      setIsGenerating(false)
      setError(`Error: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  return (
    <div style={{
      padding: '24px',
      backgroundColor: '#ffffff',
      borderRadius: '12px',
      border: '2px solid #e2e8f0',
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
      maxWidth: '600px'
    }}>
      <h2 style={{
        margin: '0 0 20px 0',
        fontSize: '20px',
        fontWeight: 700,
        color: '#000000'
      }}>
        🔧 ASML Manufacturing Export
      </h2>

      {/* Backend Status */}
      <div style={{
        marginBottom: '16px',
        padding: '12px',
        borderRadius: '8px',
        backgroundColor: backendStatus === 'online' ? '#f0fdf4' : backendStatus === 'offline' ? '#fef2f2' : '#f3f4f6',
        border: `1px solid ${backendStatus === 'online' ? '#bbf7d0' : backendStatus === 'offline' ? '#fecaca' : '#e5e7eb'}`,
        fontSize: '13px',
        color: backendStatus === 'online' ? '#166534' : backendStatus === 'offline' ? '#b91c1c' : '#64748b'
      }}>
        {backendStatus === 'checking' && '⏳ Checking backend...'}
        {backendStatus === 'online' && `✅ Backend ready: ${API_BASE_URL}`}
        {backendStatus === 'offline' && `❌ Backend offline: ${API_BASE_URL}`}
      </div>

      {/* Tech Node Selection */}
      <div style={{ marginBottom: '20px' }}>
        <label style={{
          display: 'block',
          marginBottom: '8px',
          fontSize: '14px',
          fontWeight: 600,
          color: '#0f172a'
        }}>
          Technology Node:
        </label>
        <select
          value={techNode}
          onChange={(e) => setTechNode(e.target.value)}
          disabled={isGenerating}
          style={{
            width: '100%',
            padding: '10px 12px',
            borderRadius: '8px',
            border: '1px solid #e2e8f0',
            fontSize: '14px',
            color: '#0f172a',
            backgroundColor: '#ffffff',
            cursor: isGenerating ? 'not-allowed' : 'pointer'
          }}
        >
          <option value="5nm">5nm (EUV)</option>
          <option value="7nm">7nm (EUV)</option>
          <option value="14nm">14nm (193i)</option>
          <option value="28nm">28nm (193i)</option>
          <option value="65nm">65nm (Optical)</option>
        </select>
      </div>

      {/* Generate Button */}
      <button
        onClick={handleGenerate}
        disabled={isGenerating || !verilogCode}
        style={{
          width: '100%',
          padding: '12px 16px',
          backgroundColor: isGenerating ? '#f3f4f6' : '#3b82f6',
          color: isGenerating ? '#9ca3af' : '#ffffff',
          border: 'none',
          borderRadius: '8px',
          fontSize: '14px',
          fontWeight: 600,
          cursor: isGenerating ? 'not-allowed' : 'pointer',
          transition: 'all 0.2s',
          marginBottom: '20px'
        }}
        onMouseEnter={(e) => {
          if (!isGenerating && verilogCode) {
            const el = e.currentTarget as HTMLButtonElement
            el.style.backgroundColor = '#2563eb'
            el.style.boxShadow = '0 4px 12px rgba(59, 130, 246, 0.3)'
          }
        }}
        onMouseLeave={(e) => {
          const el = e.currentTarget as HTMLButtonElement
          el.style.backgroundColor = '#3b82f6'
          el.style.boxShadow = 'none'
        }}
      >
        {isGenerating ? '⏳ Generating Manufacturing Files...' : '📊 Generate ASML Files'}
      </button>

      {/* Save Path Selection Dialog */}
      {showPathDialog && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999
        }}>
          <div style={{
            backgroundColor: 'white',
            borderRadius: '12px',
            padding: '32px',
            maxWidth: '500px',
            width: '90%',
            boxShadow: '0 20px 25px rgba(0, 0, 0, 0.3)',
            animation: 'slideUp 0.3s ease-out'
          }}>
            <h3 style={{
              margin: '0 0 20px 0',
              fontSize: '18px',
              fontWeight: 700,
              color: '#0f172a'
            }}>
              💾 Choose Save Location
            </h3>

            <div style={{
              marginBottom: '24px'
            }}>
              <label style={{
                display: 'block',
                marginBottom: '8px',
                fontSize: '13px',
                fontWeight: 600,
                color: '#475569'
              }}>
                Save GDS files to:
              </label>
              <input
                type="text"
                value={customPath}
                onChange={(e) => setCustomPath(e.target.value)}
                placeholder="e.g., C:\\Users\\Documents\\GDS_Output"
                style={{
                  width: '100%',
                  padding: '12px',
                  borderRadius: '8px',
                  border: '2px solid #e2e8f0',
                  fontSize: '14px',
                  fontFamily: 'monospace',
                  boxSizing: 'border-box',
                  transition: 'border-color 0.2s'
                }}
                onFocus={(e) => {
                  e.currentTarget.style.borderColor = '#3b82f6'
                }}
                onBlur={(e) => {
                  e.currentTarget.style.borderColor = '#e2e8f0'
                }}
              />
              <p style={{
                margin: '8px 0 0 0',
                fontSize: '12px',
                color: '#64748b'
              }}>
                📁 Default: Downloads folder will be created if not exists
              </p>
            </div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '12px'
            }}>
              <button
                onClick={() => {
                  setShowPathDialog(false)
                  setCustomPath(savePath)
                }}
                style={{
                  padding: '12px 16px',
                  backgroundColor: '#f3f4f6',
                  color: '#0f172a',
                  border: '1px solid #e5e7eb',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
                onMouseEnter={(e) => {
                  const el = e.currentTarget as HTMLButtonElement
                  el.style.backgroundColor = '#e5e7eb'
                }}
                onMouseLeave={(e) => {
                  const el = e.currentTarget as HTMLButtonElement
                  el.style.backgroundColor = '#f3f4f6'
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleGenerateWithPath}
                style={{
                  padding: '12px 16px',
                  backgroundColor: '#059669',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
                onMouseEnter={(e) => {
                  const el = e.currentTarget as HTMLButtonElement
                  el.style.backgroundColor = '#047857'
                  el.style.boxShadow = '0 4px 12px rgba(5, 150, 105, 0.3)'
                }}
                onMouseLeave={(e) => {
                  const el = e.currentTarget as HTMLButtonElement
                  el.style.backgroundColor = '#059669'
                  el.style.boxShadow = 'none'
                }}
              >
                ✓ Generate & Save
              </button>
            </div>
          </div>
          <style>{`
            @keyframes slideUp {
              from {
                transform: translateY(20px);
                opacity: 0;
              }
              to {
                transform: translateY(0);
                opacity: 1;
              }
            }
          `}</style>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div style={{
          padding: '12px 16px',
          backgroundColor: '#fee2e2',
          color: '#7f1d1d',
          border: '2px solid #fca5a5',
          borderRadius: '8px',
          marginBottom: '20px',
          fontSize: '13px',
          fontFamily: 'monospace',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          lineHeight: '1.5',
          maxHeight: '300px',
          overflowY: 'auto'
        }}>
          <strong>❌ Error:</strong>
          {'\n'}
          {error}
        </div>
      )}

      {/* Success Result */}
      {result && result.success && (
        <div style={{
          backgroundColor: '#ecfdf5',
          border: '1px solid #a7f3d0',
          borderRadius: '8px',
          padding: '16px'
        }}>
          <h3 style={{
            margin: '0 0 12px 0',
            fontSize: '14px',
            fontWeight: 700,
            color: '#065f46'
          }}>
            ✅ Manufacturing Files Generated
          </h3>

          {result.message && (
            <p style={{
              margin: '0 0 12px 0',
              fontSize: '12px',
              color: '#059669',
              backgroundColor: '#d1fae5',
              padding: '8px',
              borderRadius: '4px'
            }}>
              {result.message}
            </p>
          )}

          <div style={{ marginBottom: '16px' }}>
            {result.techNode && (
              <p style={{
                margin: '0 0 8px 0',
                fontSize: '13px',
                color: '#047857'
              }}>
                <strong>Technology Node:</strong> {result.techNode}
              </p>
            )}
            
            {result.files && Array.isArray(result.files) && result.files.length > 0 && (
              <div>
                <p style={{
                  margin: '0 0 8px 0',
                  fontSize: '13px',
                  color: '#047857',
                  fontWeight: 600
                }}>
                  Generated Files:
                </p>
                <ul style={{
                  margin: '8px 0 0 16px',
                  padding: 0,
                  listStyle: 'none'
                }}>
                  {result.files.map((file: any, idx: number) => (
                    <li key={idx} style={{
                      fontSize: '12px',
                      color: '#047857',
                      marginBottom: '4px'
                    }}>
                      ✓ {typeof file === 'string' ? file : (file.name || JSON.stringify(file))}
                      {typeof file === 'object' && file.type && ` (${file.type})`}
                      {typeof file === 'object' && file.size && ` - ${(file.size / 1024).toFixed(1)} KB`}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* File Descriptions */}
          <div style={{
            fontSize: '12px',
            color: '#047857',
            lineHeight: '1.6',
            marginBottom: '12px'
          }}>
            <p style={{ margin: '4px 0' }}>📄 <strong>design.gds</strong> - GDS II layout file for ASML tools</p>
            <p style={{ margin: '4px 0' }}>🔬 <strong>mebes_mask.json</strong> - E-beam lithography mask data</p>
            <p style={{ margin: '4px 0' }}>🎭 <strong>mask_data.json</strong> - Optical/EUV mask definitions</p>
            <p style={{ margin: '4px 0' }}>⚡ <strong>dose_matrix.json</strong> - ASML tool optimization data</p>
          </div>

          {/* Download Links */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '8px'
          }}>
            {(result.gds || result.downloadUrls?.gds) && (
              <a
                href={result.gds || result.downloadUrls?.gds}
                download="design.gds"
                style={{
                  padding: '8px 12px',
                  backgroundColor: '#059669',
                  color: 'white',
                  textDecoration: 'none',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 600,
                  textAlign: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
                onMouseEnter={(e) => {
                  const el = e.currentTarget as HTMLAnchorElement
                  el.style.backgroundColor = '#047857'
                }}
                onMouseLeave={(e) => {
                  const el = e.currentTarget as HTMLAnchorElement
                  el.style.backgroundColor = '#059669'
                }}
              >
                📥 GDS
              </a>
            )}
            {(result.mebes || result.downloadUrls?.mebes) && (
              <a
                href={result.mebes || result.downloadUrls?.mebes}
                download="mebes_mask.json"
                style={{
                  padding: '8px 12px',
                  backgroundColor: '#059669',
                  color: 'white',
                  textDecoration: 'none',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 600,
                  textAlign: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
                onMouseEnter={(e) => {
                  const el = e.currentTarget as HTMLAnchorElement
                  el.style.backgroundColor = '#047857'
                }}
                onMouseLeave={(e) => {
                  const el = e.currentTarget as HTMLAnchorElement
                  el.style.backgroundColor = '#059669'
                }}
              >
                🔬 MEBES
              </a>
            )}
            {(result.maskData || result.downloadUrls?.maskData) && (
              <a
                href={result.maskData || result.downloadUrls?.maskData}
                download="mask_data.json"
                style={{
                  padding: '8px 12px',
                  backgroundColor: '#059669',
                  color: 'white',
                  textDecoration: 'none',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 600,
                  textAlign: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
                onMouseEnter={(e) => {
                  const el = e.currentTarget as HTMLAnchorElement
                  el.style.backgroundColor = '#047857'
                }}
                onMouseLeave={(e) => {
                  const el = e.currentTarget as HTMLAnchorElement
                  el.style.backgroundColor = '#059669'
                }}
              >
                🎭 Mask Data
              </a>
            )}
            {(result.doseMatrix || result.downloadUrls?.doseMatrix) && (
              <a
                href={result.doseMatrix || result.downloadUrls?.doseMatrix}
                download="dose_matrix.json"
                style={{
                  padding: '8px 12px',
                  backgroundColor: '#059669',
                  color: 'white',
                  textDecoration: 'none',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 600,
                  textAlign: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
                onMouseEnter={(e) => {
                  const el = e.currentTarget as HTMLAnchorElement
                  el.style.backgroundColor = '#047857'
                }}
                onMouseLeave={(e) => {
                  const el = e.currentTarget as HTMLAnchorElement
                  el.style.backgroundColor = '#059669'
                }}
              >
                ⚡ Dose Matrix
              </a>
            )}
          </div>

          {/* GDS Viewer Button */}
          <div style={{ marginTop: '20px' }}>
            <button
              onClick={async () => {
                try {
                  // Fetch GDS file data
                  const response = await fetch(result.gds)
                  const blob = await response.arrayBuffer()
                  setGdsFileData(new Uint8Array(blob))
                  setShowGDSViewer(true)
                } catch (err) {
                  logger.error(LOG_CATEGORIES.EXPORT, 'Failed to load GDS file', err)
                  setError('Failed to load GDS file for viewing')
                }
              }}
              style={{
                width: '100%',
                padding: '12px',
                backgroundColor: '#3b82f6',
                color: 'white',
                border: 'none',
                borderRadius: '8px',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
              onMouseEnter={(e) => {
                const btn = e.currentTarget as HTMLButtonElement
                btn.style.backgroundColor = '#1d4ed8'
              }}
              onMouseLeave={(e) => {
                const btn = e.currentTarget as HTMLButtonElement
                btn.style.backgroundColor = '#3b82f6'
              }}
            >
              👁️ View GDS Layout
            </button>
          </div>

          {/* GDS Viewer Modal */}
          {showGDSViewer && gdsFileData && (
            <div style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(0, 0, 0, 0.7)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 10000
            }}>
              <div style={{
                backgroundColor: 'white',
                borderRadius: '12px',
                width: '90%',
                height: '90%',
                display: 'flex',
                flexDirection: 'column',
                boxShadow: '0 20px 60px rgba(0,0,0,0.3)'
              }}>
                <div style={{
                  padding: '16px',
                  borderBottom: '1px solid #e5e7eb',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}>
                  <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>
                    📊 GDS Layout Viewer
                  </h2>
                  <button
                    onClick={() => {
                      setShowGDSViewer(false)
                      setGdsFileData(null)
                    }}
                    style={{
                      padding: '8px 16px',
                      backgroundColor: '#ef4444',
                      color: 'white',
                      border: 'none',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      fontWeight: 600
                    }}
                  >
                    ✕ Close
                  </button>
                </div>
                <div style={{ flex: 1, overflow: 'auto' }}>
                  <GDSViewer 
                    gdsData={gdsFileData}
                    title="GDS Layout"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Available Formats Info */}
      {availableFormats.length > 0 && !result && (
        <div style={{
          padding: '12px',
          backgroundColor: '#eff6ff',
          border: '1px solid #bfdbfe',
          borderRadius: '8px',
          fontSize: '12px',
          color: '#1e40af'
        }}>
          <strong>ℹ️ Supported Formats:</strong>
          {availableFormats.map((fmt, i) => (
            <div key={i} style={{ marginTop: '4px' }}>
              {fmt.name} ({fmt.extension}) {fmt.asmlCompatible && '✓ ASML Compatible'}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
