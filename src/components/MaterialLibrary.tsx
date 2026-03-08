import React, { useMemo, useState, useEffect, useRef } from 'react'
import ReactDOM from 'react-dom'
import DOMPurify from 'dompurify'
import { useMaterials } from '../context/MaterialsContext'
import { Material } from '../types'

export default function MaterialLibrary({ open, onClose, onSelect }: { open: boolean; onClose: () => void; onSelect?: (m: Material) => void }) {
  // helper portal modal component so nested library/inner modals don't stack badly
  const Modal: React.FC<{open:boolean; onClose:()=>void; children:React.ReactNode}> = ({open,onClose,children}) => {
    if (!open) return null
    return ReactDOM.createPortal(
      <div style={{position:'fixed',inset:0,zIndex:400,display:'grid',placeItems:'center',background:'rgba(0,0,0,0.4)'}} onClick={e=>{ if(e.target===e.currentTarget) onClose() }}>
        {children}
      </div>, document.body)
  }
  const { materials, addMaterial, updateMaterial, deleteMaterial, search, importJSON, exportJSON } = useMaterials()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Material | null>(null)
  const [importing, setImporting] = useState(false)
  const [importText, setImportText] = useState('')
  const [importError, setImportError] = useState<string | null>(null)
  const [labOpen, setLabOpen] = useState(false)
  const [labComponents, setLabComponents] = useState<Array<{materialId:string; fractionPercent:number}>>([])
  const [labName, setLabName] = useState('')
  const [labId, setLabId] = useState('')
  const [labDimensionValue, setLabDimensionValue] = useState<number>(0)
  const [labDimensionUnit, setLabDimensionUnit] = useState<'nm'|'mm'|'cm'|'m'>('nm')
  const [laserTemp, setLaserTemp] = useState<number>(300) // default ambient
  const [laserTempUnit, setLaserTempUnit] = useState<'K'|'C'|'F'>('K')

  // reusable numeric-key helpers
  const numericKeys: Array<keyof Material> = ['bandGapEV','resistivityOhmM','conductivitySPerM','electronMobilityCm2Vsec','holeMobilityCm2Vsec','saturationVelocityMS','thermalConductivityWmK','specificHeatJkgK','densityKgM3','meltingPointK','maxOperatingTempK','refractiveIndex','dielectricConstant','youngsModulusGPa','poissonRatio','etchRateNmPerMin','costIndex']
  const isNumericKey = (k: string): k is keyof Material => numericKeys.includes(k as any)

  // map for quick lookup rather than iterating array each time
  const materialsMap = useMemo(() => {
    const m = new Map<string, Material>()
    materials.forEach(mat => m.set(mat.id, mat))
    return m
  }, [materials])

  // derive a tiny dependency string that only includes properties of materials we actually use
  const materialDeps = useMemo(() => {
    return labComponents.map(c => {
      const m = materialsMap.get(c.materialId)
      if (!m) return ''
      const vals = numericKeys.map(k => String(m[k] ?? ''))
      return `${m.id}:${vals.join(',')}`
    }).join('|')
  }, [labComponents, materialsMap])

  const labResults = React.useMemo(() => {
    const dimStr = labDimensionValue !== 0 ? `${labDimensionValue}${labDimensionUnit}` : undefined
    const result: any = { components: [...labComponents], dimension: dimStr }
    const totalPerc = labComponents.reduce((s,c)=>s+(c.fractionPercent||0),0)
    if (totalPerc <= 0) return result
    const numKeys = numericKeys
    for (const k of numKeys) {
      let acc = 0
      for (const comp of labComponents) {
        const mat = materialsMap.get(comp.materialId)
        if (mat) {
          const val = (mat as any)[k]
          if (typeof val === 'number') {
            acc += (val || 0) * (comp.fractionPercent/totalPerc)
          }
        }
      }
      result[k] = acc
    }
    if (result.conductivitySPerM !== undefined) {
      result.resistivityOhmM = result.conductivitySPerM > 0 ? 1 / result.conductivitySPerM : Infinity
    }
    return result
  }, [labComponents, labDimensionValue, labDimensionUnit, materialDeps])

  const labResultsAfter = React.useMemo(() => {
    const after: any = {...labResults}
    let tempK = laserTemp
    if (laserTempUnit === 'C') tempK = laserTemp + 273.15
    else if (laserTempUnit === 'F') tempK = (laserTemp - 32) * (5/9) + 273.15
    const delta = (tempK - 300) / 1000
    const thermalCoeffs: Record<string, number> = {
      resistivityOhmM: 0.005,
      conductivitySPerM: -0.005,
      bandGapEV: -0.0002,
      thermalConductivityWmK: -0.001
    }
    Object.keys(labResults).forEach(k=>{
      const v = (labResults as any)[k]
      if (typeof v==='number') {
        const coeff = thermalCoeffs[k] ?? 0
        after[k] = v * (1 + coeff * delta)
      }
    })
    return after
  }, [labResults, laserTemp, laserTempUnit])

  const list = useMemo(() => search(query), [query, materials])

  const chartRef = React.useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (labOpen) {
      setLabComponents([{ materialId: '', fractionPercent: 0 }])
      setLabName('')
      setLabId('')
      setLabDimensionValue(0)
      setLabDimensionUnit('nm')
    }
  }, [labOpen])

  // draw chart when labResults update (debounced & responsive)
  useEffect(() => {
    if (!chartRef.current) return
    const handle = setTimeout(() => {
      const canvas = chartRef.current!
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      const w = canvas.clientWidth
      const h = canvas.clientHeight
      canvas.width = w
      canvas.height = h

      const keys: Array<keyof typeof labResults> = ['bandGapEV','resistivityOhmM','conductivitySPerM','thermalConductivityWmK','electronMobilityCm2Vsec']
      const beforeVals = keys.map(k => Number(labResults[k] || 0))
      const afterVals = keys.map(k => Number(labResultsAfter[k] || 0))
      const maxVal = Math.max(...beforeVals, ...afterVals, 1)

      ctx.clearRect(0,0,w, h)
      const groupWidth = w / keys.length
      beforeVals.forEach((v,i)=>{
        const h = (v/maxVal)*(chartRef.current!.height-20)
        ctx.fillStyle = '#3b82f6'
        ctx.fillRect(i*groupWidth+5, chartRef.current!.height-h-20, groupWidth/2-5, h)
      })
      afterVals.forEach((v,i)=>{
        const h = (v/maxVal)*(chartRef.current!.height-20)
        ctx.fillStyle = '#ef4444'
        ctx.fillRect(i*groupWidth+groupWidth/2+5, chartRef.current!.height-h-20, groupWidth/2-5, h)
      })
      ctx.fillStyle='#000'; ctx.font='10px sans-serif';
      keys.forEach((k,i)=>ctx.fillText(String(k), i*groupWidth+5, chartRef.current!.height-5))

      // legend
      ctx.fillStyle='#3b82f6'; ctx.fillRect(5,5,10,10); ctx.fillStyle='#000'; ctx.fillText('before',20,14)
      ctx.fillStyle='#ef4444'; ctx.fillRect(5,20,10,10); ctx.fillStyle='#000'; ctx.fillText('after',20,29)
    }, 50)
    return () => clearTimeout(handle)
  }, [labResults, labResultsAfter])

  if (!open) return null
  
  const doImport = () => {
    try {
      const safe = DOMPurify.sanitize(importText)
      importJSON(safe)
      setImporting(false)
    } catch (err:any) {
      setImportError(err.message || String(err))
    }
  }

  const handleAdd = () => {
    const id = `m-${Date.now().toString(36).slice(2,8)}`
    const m: Material = {
      id,
      name: `New material ${id}`,
      formula: '',
      bandGapEV: 0,
      resistivityOhmM: 0,
      conductivitySPerM: 0,
      electronMobilityCm2Vsec: 0,
      holeMobilityCm2Vsec: 0,
      saturationVelocityMS: 0,
      thermalConductivityWmK: 0,
      specificHeatJkgK: 0,
      densityKgM3: 0,
      meltingPointK: 0,
      maxOperatingTempK: 0,
      refractiveIndex: 0,
      dielectricConstant: 0,
      youngsModulusGPa: 0,
      poissonRatio: 0,
      etchRateNmPerMin: 0,
      depositionMethods: [],
      costIndex: 0,
      comments: '',
      tags: [],
      properties: {},
      components: []
    }
    addMaterial(m)
    setEditing(m)
  }

  return (
    <div style={{position: 'fixed', inset: 0, zIndex: 200, display: 'grid', placeItems: 'center', background: 'rgba(2,6,23,0.6)'}} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div onClick={e => e.stopPropagation()} style={{width: 'min(1000px,96%)', maxHeight: '86vh', overflow: 'auto', background: 'white', borderRadius: 12, padding: 18}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12}}>
          <strong>Material Library</strong>
          <div style={{display: 'flex', gap: 8}}>
            <input placeholder="Search materials..." value={query} onChange={e => setQuery(e.target.value)} style={{padding: 8, borderRadius: 6, border: '1px solid #e5e7eb'}} />
            <button onClick={handleAdd} style={{padding: '6px 8px', borderRadius: 6}}>＋ Add</button>
            <button onClick={() => setLabOpen(true)} style={{padding: '6px 8px', borderRadius: 6}}>Lab</button>
            <button onClick={() => { setImportText(''); setImportError(null); setImporting(true) }} style={{padding: '6px 8px', borderRadius: 6}}>Import</button>
            <button onClick={() => { navigator.clipboard.writeText(exportJSON()); }} style={{padding: '6px 8px', borderRadius: 6}}>Export</button>
            <button onClick={onClose} style={{padding: '6px 8px', borderRadius: 6}}>{onSelect ? 'Cancel' : 'Close'}</button>
          </div>
        </div>

        <div style={{display: 'grid', gridTemplateColumns: '1fr 320px', gap: 12}}>
        {importing && (
          <Modal open={importing} onClose={() => setImporting(false)}>
            <div style={{background:'white',padding:16,borderRadius:8,width:'min(90vw,600px)'}}>
              <strong>Import Materials (JSON array)</strong>
              {importError && <div style={{color:'crimson',margin:'8px 0'}}>{importError}</div>}
              <textarea
                value={importText}
                onChange={e=>setImportText(e.target.value)}
                rows={10}
                style={{width:'100%',fontFamily:'monospace'}}
                placeholder='Paste JSON here'
              />
              <div style={{margin:'8px 0'}}>or <input type="file" accept=".json" onChange={e => {
                const file = e.target.files && e.target.files[0]
                if (file) {
                  const reader = new FileReader()
                  reader.onload = evt => {
                    if (typeof evt.target?.result === 'string') {
                      setImportText(evt.target.result)
                    }
                  }
                  reader.readAsText(file)
                }
              }} /></div>
              <div style={{display:'flex',gap:8,marginTop:8}}>
                <button onClick={doImport} style={{padding:'6px 8px',borderRadius:6}}>Load</button>
                <button onClick={() => setImporting(false)} style={{padding:'6px 8px',borderRadius:6}}>Cancel</button>
              </div>
              <div style={{marginTop:8,fontSize:12,color:'#6b7280'}}>Overwrites existing by id; merges new entries.</div>
            </div>
          </Modal>
        )}
        {labOpen && (
          <Modal open={labOpen} onClose={() => setLabOpen(false)}>
            <div style={{background:'white',padding:16,borderRadius:8,width:'min(90vw,800px)'}}>
              <strong>Material Lab</strong>
              <div style={{marginTop:8,display:'grid',gap:8}}>
                <label style={{fontSize:12}}>Dimension</label>
                <div style={{display:'flex',gap:4}}>
                  <input type="number" step="any" value={labDimensionValue} onChange={e=>setLabDimensionValue(Number(e.target.value)||0)} style={{width:80}} />
                  <select value={labDimensionUnit} onChange={e=>setLabDimensionUnit(e.target.value as any)}>
                    <option value="nm">nm</option>
                    <option value="mm">mm</option>
                    <option value="cm">cm</option>
                    <option value="m">m</option>
                  </select>
                </div>
                <label style={{fontSize:12}}>Laser temperature</label>
                <div style={{display:'flex',gap:4}}>
                  <input type="number" step="any" value={laserTemp} onChange={e=>setLaserTemp(Number(e.target.value)||0)} style={{width:80}} />
                  <select value={laserTempUnit} onChange={e=>setLaserTempUnit(e.target.value as any)}>
                    <option value="K">K</option>
                    <option value="C">°C</option>
                    <option value="F">°F</option>
                  </select>
                </div>
              </div>
              <div style={{borderTop:'1px dashed #e6edf3',paddingTop:8,marginTop:8}}>
                <strong>Components</strong>
                {(labComponents || []).map((c,i) => (
                  <div key={i} style={{display:'flex',gap:8,alignItems:'center',marginTop:4}}>
                    <select value={c.materialId} onChange={e=>{
                        const arr=[...labComponents];
                        arr[i]={...arr[i],materialId:e.target.value};
                        setLabComponents(arr);
                    }}>
                      <option value="">-- select --</option>
                      {materials.map(am=><option key={am.id} value={am.id}>{am.name}</option>)}
                    </select>
                    <input type="number" step="any" style={{width:80}} value={c.fractionPercent} onChange={e=>{
                        const raw=String(e.target.value).replace(',','.');
                        const v=Number(raw)||0;
                        const arr=[...labComponents];
                        arr[i]={...arr[i],fractionPercent:v};
                        setLabComponents(arr);
                    }} />%
                    <button onClick={()=>{const arr=[...labComponents];arr.splice(i,1);setLabComponents(arr);}}>×</button>
                  </div>
                ))}
                <button onClick={()=>setLabComponents([...labComponents,{materialId:'',fractionPercent:0}])} style={{marginTop:6}}>＋ Add component</button>
                <div style={{fontSize:12,color:Math.abs(labComponents.reduce((s,c)=>s+(c.fractionPercent||0),0)-100) > 0.001 ? 'crimson' : '#6b7280'}}>
                  Total: {labComponents.reduce((s,c)=>s+(c.fractionPercent||0),0).toFixed(2)}% (must equal 100%)
                </div>
              </div>
              <div style={{borderTop:'1px dashed #e6edf3',paddingTop:8,marginTop:8}}>
                <strong>Results (weighted averages)</strong>
                <div style={{fontSize:12, maxHeight:150,overflow:'auto'}}>
                  <div><em>Before laser</em> (T=300K):</div>
                  {Object.entries(labResults).map(([k,v])=>{
                    if (typeof v==='number') {
                      const fv = v === 0 ? '0' : (Math.abs(v) < 0.001 ? v.toExponential(2) : v.toFixed(3))
                      return <div key={k}>{k}: {fv}</div>
                    }
                    return null;
                  })}
                  <div style={{marginTop:8}}><em>After laser</em> (T={laserTemp}K):</div>
                  {Object.entries(labResultsAfter).map(([k,v])=>{
                    if (typeof v==='number') {
                      const fv = v === 0 ? '0' : (Math.abs(v) < 0.001 ? v.toExponential(2) : v.toFixed(3))
                      return <div key={k}>{k}: {fv}</div>
                    }
                    return null;
                  })}
                </div>
                <div style={{marginTop:8}}>
                  <canvas ref={chartRef} style={{border:'1px solid #ccc', width:'100%', height: '200px'}} />
                </div>
              </div>
              <div style={{borderTop:'1px dashed #e6edf3',paddingTop:8,marginTop:8}}>
                <strong>Name &amp; save</strong>
                <div style={{display:'grid',gap:8}}>
                  <label style={{fontSize:12}}>ID (slug)</label>
                  <input value={labId} onChange={e=>setLabId(e.target.value)} />
                  <label style={{fontSize:12}}>Name</label>
                  <input value={labName} onChange={e=>setLabName(e.target.value)} />
                </div>
              </div>
              <div style={{display:'flex',gap:8,marginTop:12}}>
                <button
                  onClick={()=>{
                    const newMat: Material = {
                      id: labId.trim(),
                      name: labName.trim(),
                      formula: '',
                      bandGapEV: labResults.bandGapEV || 0,
                      resistivityOhmM: labResults.resistivityOhmM || 0,
                      conductivitySPerM: labResults.conductivitySPerM || 0,
                      electronMobilityCm2Vsec: labResults.electronMobilityCm2Vsec || 0,
                      holeMobilityCm2Vsec: labResults.holeMobilityCm2Vsec || 0,
                      saturationVelocityMS: labResults.saturationVelocityMS || 0,
                      thermalConductivityWmK: labResults.thermalConductivityWmK || 0,
                      specificHeatJkgK: labResults.specificHeatJkgK || 0,
                      densityKgM3: labResults.densityKgM3 || 0,
                      meltingPointK: labResults.meltingPointK || 0,
                      maxOperatingTempK: labResults.maxOperatingTempK || 0,
                      refractiveIndex: labResults.refractiveIndex || 0,
                      dielectricConstant: labResults.dielectricConstant || 0,
                      youngsModulusGPa: labResults.youngsModulusGPa || 0,
                      poissonRatio: labResults.poissonRatio || 0,
                      etchRateNmPerMin: labResults.etchRateNmPerMin || 0,
                      depositionMethods: [],
                      costIndex: labResults.costIndex || 0,
                      comments: `Lab mixture dimension=${labDimensionValue}${labDimensionUnit}`,
                      tags: ['lab'],
                      properties: {},
                      components: labComponents.map(c=>({ materialId:c.materialId, fractionPercent:c.fractionPercent }))
                    }
                    addMaterial(newMat)
                    setLabOpen(false)
                  }}
                  disabled={!labId.trim()||!labName.trim()||Math.abs(labComponents.reduce((s,c)=>s+(c.fractionPercent||0),0)-100)>0.1}
                >Save as material</button>
                <button onClick={()=>setLabOpen(false)}>Cancel</button>
              </div>
            </div>
          </Modal>
        )}

        <div style={{borderRight: '1px solid rgba(0,0,0,0.06)', paddingRight: 12}}>
            {list.map(m => (
              <div key={m.id} style={{padding: 8, borderRadius: 8, marginBottom: 6, background: '#fbfdff', display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                <div>
                  <div style={{fontWeight: 700}}>{m.name}</div>
                  <div style={{fontSize: 12, color: '#6b7280'}}>{m.formula || ''} {m.tags && `• ${m.tags.join(', ')}`}</div>
                </div>
                <div style={{display: 'flex', gap: 8}}>
                  {onSelect && <button onClick={() => { onSelect(m); onClose(); }} style={{padding: '4px 6px'}}>Select</button>}
                  <button onClick={() => setEditing(m)} style={{padding: '4px 6px'}}>Edit</button>
                  <button onClick={() => deleteMaterial(m.id)} style={{padding: '4px 6px'}}>Delete</button>
                </div>
              </div>
            ))}
            {list.length === 0 && <div style={{padding: 16, color: '#6b7280'}}>No materials match your search.</div>}
          </div>

          <div style={{paddingLeft: 12}}>
            {editing ? (
              <MaterialEditor material={editing} onClose={() => setEditing(null)} onSave={(patch) => { updateMaterial(editing.id, patch); setEditing(null) }} />
            ) : (
              <div style={{color: '#6b7280'}}>Select a material to view or edit details. Use the <strong>Add</strong> button to create a new material.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function MaterialEditor({ material, onClose, onSave }: { material: Material; onClose: () => void; onSave: (patch: Partial<Material>) => void }) {
  const [draft, setDraft] = useState<Material>({...material})
  const { materials: allMaterials } = useMaterials()
  const [error, setError] = useState<string | null>(null)

  const numberField = (key: keyof Material, label: string) => (
    <div>
      <label style={{fontSize: 12}}>{label}</label>
      <input type="number" value={((draft as any)[key] ?? '') as any} onChange={e => setDraft({...draft, [key]: e.target.value === '' ? 0 : Number(e.target.value)})} />
    </div>
  )

  const validateSilent = (d: Material) => {
    try {
      if (!d.id || !d.id.trim()) throw new Error('id required')
      if (!d.name || !d.name.trim()) throw new Error('name required')
      const numFields: Array<keyof Material> = ['bandGapEV','resistivityOhmM','conductivitySPerM','electronMobilityCm2Vsec','holeMobilityCm2Vsec','saturationVelocityMS','thermalConductivityWmK','specificHeatJkgK','densityKgM3','meltingPointK','maxOperatingTempK','refractiveIndex','dielectricConstant','youngsModulusGPa','poissonRatio','etchRateNmPerMin','costIndex']
      for (const k of numFields) {
        const v = (d as any)[k]
        if (typeof v !== 'number' || Number.isNaN(v)) throw new Error(`${String(k)} must be a number`)
      }
      if (!Array.isArray(d.depositionMethods)) throw new Error('depositionMethods must be an array')
      if (!Array.isArray(d.tags)) throw new Error('tags must be an array')
      if (typeof d.properties !== 'object') throw new Error('properties must be an object')
      if (!Array.isArray(d.components)) throw new Error('components must be an array')
      if (d.components && d.components.length) {
        const sum = d.components.reduce((s, c) => s + (c.fractionPercent || 0), 0)
        if (Math.abs(sum - 100) > 0.1) throw new Error('component fractions must sum to 100')
        for (const c of d.components) {
          if (!c.materialId) throw new Error('component.materialId required')
          if (typeof c.fractionPercent !== 'number') throw new Error('component.fractionPercent must be number')
        }
      }
      return true
    } catch (err) {
      return false
    }
  }

  const isValid = () => {
    try {
      // reuse silent validator but surface message
      validateSilent(draft)
      setError(null)
      return true
    } catch (err: any) {
      setError(err.message || String(err))
      return false
    }
  }

  const valid = React.useMemo(() => validateSilent(draft), [draft])

  return (
    <div>
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8}}>
        <strong>Editing: {material.name}</strong>
        <div style={{display: 'flex', gap: 8}}>
          <button onClick={() => { setError(null); if (!isValid()) return; onSave(draft) }} style={{padding: '6px 8px'}} disabled={!valid}>Save</button>
          <button onClick={onClose} style={{padding: '6px 8px'}}>Cancel</button>
        </div>
      </div>

      {error && <div style={{color: 'crimson', marginBottom: 8}}>{error}</div>}

      <div style={{display: 'grid', gap: 8}}>
        <label style={{fontSize: 12}}>ID (slug)</label>
        <input value={draft.id} onChange={e => setDraft({...draft, id: e.target.value})} />

        <label style={{fontSize: 12}}>Name</label>
        <input value={draft.name} onChange={e => setDraft({...draft, name: e.target.value})} />

        <label style={{fontSize: 12}}>Formula</label>
        <input value={draft.formula || ''} onChange={e => setDraft({...draft, formula: e.target.value})} />

        {numberField('bandGapEV', 'Band gap (eV)')}
        {numberField('resistivityOhmM', 'Resistivity (Ω·m)')}
        {numberField('conductivitySPerM', 'Conductivity (S/m)')}
        {numberField('electronMobilityCm2Vsec', 'Electron mobility (cm²/V·s)')}
        {numberField('holeMobilityCm2Vsec', 'Hole mobility (cm²/V·s)')}
        {numberField('saturationVelocityMS', 'Saturation velocity (m/s)')}

        {numberField('thermalConductivityWmK', 'Thermal conductivity (W/m·K)')}
        {numberField('specificHeatJkgK', 'Specific heat (J/kg·K)')}
        {numberField('densityKgM3', 'Density (kg/m³)')}
        {numberField('meltingPointK', 'Melting point (K)')}
        {numberField('maxOperatingTempK', 'Max operating temp (K)')}

        {numberField('refractiveIndex', 'Refractive index')}
        {numberField('dielectricConstant', 'Dielectric constant (εr)')}

        {numberField('youngsModulusGPa', "Young's modulus (GPa)")}
        {numberField('poissonRatio', 'Poisson ratio')}
        {numberField('etchRateNmPerMin', 'Etch rate (nm/min)')}

        <label style={{fontSize: 12}}>Deposition methods (comma)</label>
        <input value={(draft.depositionMethods || []).join(', ')} onChange={e => setDraft({...draft, depositionMethods: e.target.value.split(',').map(s => s.trim()).filter(Boolean)})} />

        {numberField('costIndex', 'Cost index (relative)')}

        <label style={{fontSize: 12}}>Tags (comma)</label>
        <input value={(draft.tags || []).join(', ')} onChange={e => setDraft({...draft, tags: e.target.value.split(',').map(s => s.trim()).filter(Boolean)})} />

        <label style={{fontSize: 12}}>Comments</label>
        <textarea value={draft.comments || ''} onChange={e => setDraft({...draft, comments: e.target.value})} rows={4} />

        <label style={{fontSize: 12}}>Extra properties (JSON)</label>
        <textarea value={JSON.stringify(draft.properties || {}, null, 2)} onChange={e => { try { setDraft({...draft, properties: JSON.parse(e.target.value)}) } catch { /* ignore */ } }} rows={4} />

        <div style={{borderTop: '1px dashed #e6edf3', paddingTop: 8}}>
          <strong>Components / Composite</strong>
          <div style={{marginTop: 8, display: 'grid', gap: 8}}>
            {(draft.components || []).map((c, i) => (
              <div key={i} style={{display: 'flex', gap: 8, alignItems: 'center'}}>
                <select value={c.materialId} onChange={e => { const arr = [...(draft.components||[])]; arr[i] = { ...arr[i], materialId: e.target.value }; setDraft({...draft, components: arr}) }}>
                  <option value="">-- select material --</option>
                  {allMaterials.filter(am => am.id !== draft.id).map(am => <option key={am.id} value={am.id}>{am.name}</option>)}
                </select>
                <input
                  type="number"
                  step="any"
                  style={{width: 100}}
                  value={(c.fractionPercent ?? '') as any}
                  onChange={e => {
                    // accept both "," and "." as decimal separators and prevent NaN being written
                    const raw = String(e.target.value).replace(',', '.')
                    const parsed = raw === '' ? 0 : Number(raw)
                    const val = Number.isNaN(parsed) ? 0 : parsed
                    const arr = [...(draft.components || [])]
                    arr[i] = { ...arr[i], fractionPercent: val }
                    setDraft({ ...draft, components: arr })
                  }}
                />
                <button onClick={() => { const arr = [...(draft.components||[])]; arr.splice(i, 1); setDraft({...draft, components: arr}) }}>Remove</button>
              </div>
            ))}

            <div style={{display: 'flex', gap: 8}}>
              <button onClick={() => setDraft({...draft, components: [...(draft.components||[]), { materialId: '', fractionPercent: 0 }] })}>＋ Add component</button>
              <div style={{color: '#6b7280', fontSize: 12}}>If components are present their fractions must sum to 100%.</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
