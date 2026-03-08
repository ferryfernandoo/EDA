import React, { useState, useEffect, useRef } from 'react'

interface WelcomeProps {
  onStartProcessorIDE: () => void
  onStartPCBDesignerIDE: () => void
  onStartPhysicsSimulator: () => void
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  life: number
}

export default function Welcome({ onStartProcessorIDE, onStartPCBDesignerIDE, onStartPhysicsSimulator }: WelcomeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const particlesRef = useRef<Particle[]>([])
  const animationRef = useRef<number | undefined>(undefined)

  // Typing headline animation
  const [typedText, setTypedText] = useState('')
  const phrases = ['Real‑time Simulation', 'Intelligent Layout', 'semiconductor Physics', 'Version Control', 'Precision Design', 'Collaborative Tools', 'Custom Scripting', 'Cloud Integration']

  // padding for the subtitle background — starts narrow and then expands like a liquid glass bar
  const [subtitlePadding, setSubtitlePadding] = useState('8px 0')

  // showDocs: toggles the in-app user documentation modal (Bahasa Indonesia)
  const [showDocs, setShowDocs] = useState(false)

  // animation flags for welcome screen
  const [welcomeVisible, setWelcomeVisible] = useState(false)
  const [cardsVisible, setCardsVisible] = useState(false)

  // Refs to support TOC navigation inside the modal
  const quickStartRef = useRef<HTMLDivElement | null>(null)
  const modulesRef = useRef<HTMLDivElement | null>(null)
  const capabilitiesRef = useRef<HTMLDivElement | null>(null)
  const importRef = useRef<HTMLDivElement | null>(null)
  const xslashRef = useRef<HTMLDivElement | null>(null)
  const simRef = useRef<HTMLDivElement | null>(null)
  const exportRef = useRef<HTMLDivElement | null>(null)
  const tipsRef = useRef<HTMLDivElement | null>(null)
  const faqRef = useRef<HTMLDivElement | null>(null)
  const macroRef = useRef<HTMLDivElement | null>(null)

  const scrollTo = (ref: React.RefObject<HTMLDivElement>) => {
    // slight timeout to allow modal render/measure before scrolling
    setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 10)
  }

  useEffect(() => {
    // expand background padding first, then start typing animation after a short delay
    setTimeout(() => setSubtitlePadding('8px 16px'), 100)

    // reveal welcome card and later the cards grid
    setTimeout(() => setWelcomeVisible(true), 200)
    setTimeout(() => setCardsVisible(true), 800)

    let mounted = true
    let idx = 0
    let charIdx = 0
    let direction = 1
    let loop: number | undefined
    const startLoop = () => {
      loop = setInterval(() => {
        const current = phrases[idx]
        charIdx += direction
        if (charIdx >= current.length + 18) {
          direction = -1
        } else if (charIdx <= 0) {
          direction = 1
          idx = (idx + 1) % phrases.length
          charIdx = 0
        }
        if (mounted) setTypedText(current.slice(0, Math.max(0, Math.min(current.length, charIdx))))
      }, 60)
    }
    const timer = setTimeout(startLoop, 600)
    return () => { mounted = false; clearTimeout(timer); if (loop) clearInterval(loop) }
  }, [])

  // Initialize and animate particles
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    canvas.width = window.innerWidth
    canvas.height = window.innerHeight

    // Generate initial particles
    particlesRef.current = Array.from({ length: 40 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.5,
      vy: (Math.random() - 0.5) * 0.5,
      r: Math.random() * 1.5 + 0.5,
      life: Math.random() * 0.5 + 0.5
    }))

    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      
      // Draw particles and connections
      const particles = particlesRef.current
      particles.forEach((p, i) => {
        p.x += p.vx
        p.y += p.vy
        p.life -= 0.0015

        // Wrap around
        if (p.x < 0) p.x = canvas.width
        if (p.x > canvas.width) p.x = 0
        if (p.y < 0) p.y = canvas.height
        if (p.y > canvas.height) p.y = 0

        // Draw particle - light gray for white theme
        ctx.fillStyle = `rgba(100, 116, 139, ${p.life * 0.2})`
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
        ctx.fill()

        // Draw connections
        for (let j = i + 1; j < particles.length; j++) {
          const p2 = particles[j]
          const dx = p.x - p2.x
          const dy = p.y - p2.y
          const dist = Math.sqrt(dx * dx + dy * dy)
          if (dist < 120) {
            ctx.strokeStyle = `rgba(100, 116, 139, ${(1 - dist / 120) * p.life * 0.05})`
            ctx.lineWidth = 0.8
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(p2.x, p2.y)
            ctx.stroke()
          }
        }
      })

      // Regenerate dead particles
      particlesRef.current = particles.filter(p => {
        if (p.life < 0) {
          return false
        }
        return true
      })

      if (particlesRef.current.length < 40) {
        particlesRef.current.push({
          x: Math.random() * canvas.width,
          y: Math.random() * canvas.height,
          vx: (Math.random() - 0.5) * 0.5,
          vy: (Math.random() - 0.5) * 0.5,
          r: Math.random() * 1.5 + 0.5,
          life: Math.random() * 0.5 + 0.5
        })
      }

      animationRef.current = requestAnimationFrame(animate)
    }

    animationRef.current = requestAnimationFrame(animate)

    const handleResize = () => {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
    }

    window.addEventListener('resize', handleResize)
    return () => {
      window.removeEventListener('resize', handleResize)
      if (animationRef.current) cancelAnimationFrame(animationRef.current)
    }
  }, [])

  return (
    <div style={{
      width: '100%',
      height: '100vh',
      margin: 0,
      padding: 0,
      display: 'flex',
      flexDirection: 'column',
      // background image sits at bottom layer; gradient over it for legibility
      background: "url('/examples/picture.png') no-repeat center center / cover, linear-gradient(135deg, #ffffff 0%, #f9fafb 50%, #f3f4f6 100%)",
      fontFamily: "'Inter', 'Segoe UI', system-ui, -apple-system",
      overflow: 'hidden',
      position: 'relative',
      color: '#0f172a'
    }}>
      {/* Particle Canvas */}
      <canvas
        ref={canvasRef}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          opacity: 0.4,
          pointerEvents: 'none'
        }}
      />

      {/* Glow orbs - light colors */}
      <div style={{
        position: 'absolute',
        top: '10%',
        right: '10%',
        width: '500px',
        height: '500px',
        background: 'radial-gradient(circle, rgba(59,130,246,0.12) 0%, transparent 70%)',
        borderRadius: '50%',
        filter: 'blur(60px)',
        pointerEvents: 'none'
      }} />
      <div style={{
        position: 'absolute',
        bottom: '5%',
        left: '5%',
        width: '400px',
        height: '400px',
        background: 'radial-gradient(circle, rgba(139,92,246,0.12) 0%, transparent 70%)',
        borderRadius: '50%',
        filter: 'blur(60px)',
        pointerEvents: 'none'
      }} />

      {/* Header Bar */}
      <header style={{
        position: 'relative',
        zIndex: 40,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '14px 24px',
        boxSizing: 'border-box',
        backdropFilter: 'blur(10px) saturate(130%)',
        WebkitBackdropFilter: 'blur(10px) saturate(130%)',
        background: 'linear-gradient(180deg, rgba(255,255,255,0.75), rgba(255,255,255,0.65))',
        borderBottom: '1px solid rgba(51,65,85,0.08)',
        boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
      }}>
        <a href="https://www.deepernova.com" target="_blank" rel="noopener noreferrer" style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '10px',
          textDecoration: 'none',
          color: '#1f2937',
          fontWeight: 800,
          fontSize: '18px',
          padding: '6px 12px',
          borderRadius: '10px',
          transition: 'all 0.2s ease',
          cursor: 'pointer'
        }} onMouseEnter={(e) => {
          e.currentTarget.style.background = 'rgba(59,130,246,0.08)'
        }} onMouseLeave={(e) => {
          e.currentTarget.style.background = 'transparent'
        }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
            <path d="M12 2L19 6V18L12 22L5 18V6L12 2Z" fill="rgba(31,41,55,0.25)" />
            <path d="M12 4.5L17 7.75V16.25L12 19.5L7 16.25V7.75L12 4.5Z" fill="#3b82f6" />
          </svg>
          <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1 }}>
            <span style={{ color: '#3b82f6' }}>Deepernova</span>
            <span style={{ fontSize: '12px', color: '#000' }}>Semiconductor Indonesia</span>
          </div>
        </a>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ color: 'rgba(31,41,55,0.6)', fontSize: '13px' }}>EDA Platform v0.1</span>
        </div>
      </header>

      {/* Main Content */}
      <div style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        position: 'relative',
        zIndex: 10
      }}>
        <div style={{
          width: 'min(1100px, 95%)',
          padding: '64px 56px',
          borderRadius: '28px',
          // softer, more transparent glass
          backdropFilter: 'blur(28px) saturate(170%)',
          WebkitBackdropFilter: 'blur(28px) saturate(170%)',
          background: 'rgba(255,255,255,0.3)',
          border: '1px solid rgba(255,255,255,0.4)',
          boxShadow: '0 20px 60px rgba(0,0,0,0.08), inset 0 1px 0 rgba(255,255,255,0.6)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          opacity: welcomeVisible ? 1 : 0,
          transform: welcomeVisible ? 'translateY(0)' : 'translateY(20px)',
          transition: 'opacity 0.6s ease, transform 0.6s ease',
        }}>
          {/* HERO */}
          <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '18px', marginBottom: '18px'}}>
            <div style={{width: '140px', height: '140px', marginBottom: '6px', display: 'grid', placeItems: 'center', borderRadius: '28px', background: 'linear-gradient(135deg,#f8fafc,#eff6ff)', boxShadow: '0 12px 30px rgba(14,165,233,0.08)'}}>
              <svg width="104" height="104" viewBox="0 0 140 140" fill="none" xmlns="http://www.w3.org/2000/svg" style={{filter: 'drop-shadow(0 12px 30px rgba(59,130,246,0.15))', animation: 'float 3s ease-in-out infinite'}}>
                <defs>
                  <style>{`
                    @keyframes float {
                      0%, 100% { transform: translateY(0px) rotateX(0deg); }
                      50% { transform: translateY(-10px) rotateX(5deg); }
                    }
                  `}</style>
                  <linearGradient id="grad1" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="50%" stopColor="#f3f4f6" />
                    <stop offset="100%" stopColor="#e5e7eb" />
                  </linearGradient>
                </defs>
                <rect x="8" y="8" width="124" height="124" rx="24" fill="url(#grad1)" opacity="1" />
                <rect x="10" y="10" width="120" height="120" rx="20" fill="white" opacity="0.35" />
                <g transform="translate(35,40)">
                  <path d="M20 0 L40 12 L40 36 L20 48 L0 36 L0 12 Z" fill="#93c5fd" opacity="0.38"/>
                  <path d="M20 8 L36 17 L36 29 L20 38 L4 29 L4 17 Z" fill="#60a5fa" opacity="0.6"/>
                </g>
              </svg>
            </div>

            <h1 style={{
              fontSize: '52px',
              fontWeight: 900,
              margin: 0,
              marginBottom: '6px',
              letterSpacing: '-1.2px',
              lineHeight: '1.05',
              background: 'rgba(255,255,255,0.85)',
              padding: '4px 12px',
              borderRadius: '16px',
              display: 'inline-block'
            }}>
              <span style={{background: 'linear-gradient(90deg,#3b82f6,#8b5cf6,#06b6d4)', WebkitBackgroundClip: 'text', color: 'transparent'}}>Deepernova</span>
              <span style={{marginLeft: '10px', color: '#0f172a'}}>EDA</span>
            </h1>

            <p style={{
              fontSize: '17px',
              fontWeight: 500,
              color: '#475569',
              margin: '0',
              maxWidth: '640px',
              textAlign: 'center',
              background: 'rgba(255,255,255,0.7)',
              backdropFilter: 'blur(20px) saturate(150%)',
              WebkitBackdropFilter: 'blur(20px) saturate(150%)',
              borderRadius: '12px',
              padding: subtitlePadding,
              transition: 'padding 0.6s ease-out'
            }}>
              Advanced Electronic Design Automation — <strong style={{color: '#0f172a'}}>{typedText}</strong><span style={{marginLeft: '6px', opacity: 0.9}}>▌</span>
            </p>

            <div style={{display: 'flex', gap: '12px', marginTop: '12px'}}>
              <button onClick={onStartProcessorIDE} style={{padding: '12px 20px', borderRadius: '12px', border: 'none', background: 'linear-gradient(90deg,#3b82f6,#06b6d4)', color: 'white', fontWeight: 800, cursor: 'pointer', boxShadow: '0 8px 28px rgba(59,130,246,0.2)'}}>Get Started</button>
              <button onClick={() => setShowDocs(true)} style={{padding: '12px 20px', borderRadius: '12px', border: '1px solid rgba(15,23,42,0.08)', background: 'transparent', color: '#0f172a', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center'}}>Dokumentasi</button>
            </div>
          </div>

          {/* IDE Cards Grid */}

          {/* IDE Cards Grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
            gap: '24px',
            width: '100%',
            maxWidth: '760px',
            marginBottom: '32px',
            opacity: cardsVisible ? 1 : 0,
            transform: cardsVisible ? 'translateY(0)' : 'translateY(20px)',
            transition: 'opacity 0.6s ease 0.2s, transform 0.6s ease 0.2s'
          }}>
            {/* Processor IDE */}
            <div onClick={onStartProcessorIDE} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onStartProcessorIDE() }} style={{
              padding: '28px 24px',
              borderRadius: '16px',
              background: 'rgba(255,255,255,0.25)',
              backdropFilter: 'blur(16px) saturate(130%)',
              WebkitBackdropFilter: 'blur(16px) saturate(130%)',
              border: '1px solid rgba(255,255,255,0.3)',
              boxShadow: '0 8px 20px rgba(0,0,0,0.06)',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              cursor: 'pointer',
              transition: 'all 0.32s cubic-bezier(0.23, 1, 0.32, 1)',
              transform: 'translateZ(0)'
            }} onMouseEnter={(e) => {
              const el = e.currentTarget as HTMLDivElement
              el.style.transform = 'translateY(-8px) translateZ(0) scale(1.02)'
              el.style.borderColor = 'rgba(59,130,246,0.5)'
              el.style.boxShadow = '0 16px 40px rgba(59,130,246,0.15), inset 0 1px 0 rgba(255,255,255,0.8)'
            }} onMouseLeave={(e) => {
              const el = e.currentTarget as HTMLDivElement
              el.style.transform = 'translateY(0) scale(1)'
              el.style.borderColor = 'rgba(59,130,246,0.3)'
              el.style.boxShadow = '0 8px 20px rgba(59,130,246,0.1), inset 0 1px 0 rgba(255,255,255,0.8)'
            }}>
              <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
                <div style={{ width: '48px', height: '48px', minWidth: '48px', borderRadius: '12px', background: 'linear-gradient(135deg, rgba(59,130,246,0.2), rgba(59,130,246,0.1))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{ fontSize: '24px' }}>⚙️</span>
                </div>
                <div>
                  <div style={{ fontSize: '19px', fontWeight: 700, color: '#000000', marginBottom: '8px' }}>Processor IDE</div>
                  <div style={{ fontSize: '14px', color: '#475569', lineHeight: '1.6' }}>Design RTL circuits with schematic editor and simulation tools</div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={(e) => { e.stopPropagation(); onStartProcessorIDE() }} style={{
                  alignSelf: 'flex-start',
                  padding: '10px 18px',
                  borderRadius: '9px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #3b82f6, #2563eb)',
                  color: 'white',
                  fontWeight: 700,
                  fontSize: '14px',
                  cursor: 'pointer',
                  transition: 'all 0.24s ease',
                  boxShadow: '0 6px 16px rgba(59,130,246,0.35)'
                }} onMouseEnter={(e) => {
                  e.currentTarget.style.boxShadow = '0 10px 24px rgba(59,130,246,0.45)'
                  e.currentTarget.style.transform = 'translateY(-2px)'
                }} onMouseLeave={(e) => {
                  e.currentTarget.style.boxShadow = '0 6px 16px rgba(59,130,246,0.35)'
                  e.currentTarget.style.transform = 'translateY(0)'
                }}>
                  Launch IDE →
                </button>

                <button
                  onClick={(e) => { e.stopPropagation(); onStartPCBDesignerIDE(); }}
                  style={{ padding: '10px 14px', borderRadius: '9px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#0f172a', fontWeight: 700, fontSize: '14px', cursor: 'pointer' }}
                  title="Open Draw chip (layout) — masuk ke mode layout tanpa memuat contoh otomatis"
                >
                  🛠️ Draw chip
                </button>
              </div>
            </div>

            {/* PCB Designer IDE */}
            <div onClick={onStartPCBDesignerIDE} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onStartPCBDesignerIDE() }} style={{
              padding: '28px 24px',
              borderRadius: '16px',
              background: 'rgba(255,255,255,0.25)',
              backdropFilter: 'blur(16px) saturate(130%)',
              WebkitBackdropFilter: 'blur(16px) saturate(130%)',
              border: '1px solid rgba(255,255,255,0.3)',
              boxShadow: '0 8px 20px rgba(0,0,0,0.06)',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              cursor: 'pointer',
              transition: 'all 0.32s cubic-bezier(0.23, 1, 0.32, 1)',
              transform: 'translateZ(0)'
            }} onMouseEnter={(e) => {
              const el = e.currentTarget as HTMLDivElement
              el.style.transform = 'translateY(-8px) translateZ(0) scale(1.02)'
              el.style.borderColor = 'rgba(139,92,246,0.5)'
              el.style.boxShadow = '0 16px 40px rgba(139,92,246,0.15), inset 0 1px 0 rgba(255,255,255,0.8)'
            }} onMouseLeave={(e) => {
              const el = e.currentTarget as HTMLDivElement
              el.style.transform = 'translateY(0) scale(1)'
              el.style.borderColor = 'rgba(139,92,246,0.3)'
              el.style.boxShadow = '0 8px 20px rgba(139,92,246,0.1), inset 0 1px 0 rgba(255,255,255,0.8)'
            }}>
              <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
                <div style={{ width: '48px', height: '48px', minWidth: '48px', borderRadius: '12px', background: 'linear-gradient(135deg, rgba(139,92,246,0.2), rgba(139,92,246,0.1))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{ fontSize: '24px' }}>📋</span>
                </div>
                <div>
                  <div style={{ fontSize: '19px', fontWeight: 700, color: '#000000', marginBottom: '8px' }}>PCB Designer IDE</div>
                  <div style={{ fontSize: '14px', color: '#475569', lineHeight: '1.6' }}>Layout and route PCB designs with intelligent placement tools</div>
                </div>
              </div>
              <button onClick={(e) => { e.stopPropagation(); onStartPCBDesignerIDE() }} style={{
                alignSelf: 'flex-start',
                padding: '10px 18px',
                borderRadius: '9px',
                border: 'none',
                background: 'linear-gradient(135deg, #8b5cf6, #7c3aed)',
                color: 'white',
                fontWeight: 700,
                fontSize: '14px',
                cursor: 'pointer',
                transition: 'all 0.24s ease',
                boxShadow: '0 6px 16px rgba(139,92,246,0.35)'
              }} onMouseEnter={(e) => {
                e.currentTarget.style.boxShadow = '0 10px 24px rgba(139,92,246,0.45)'
                e.currentTarget.style.transform = 'translateY(-2px)'
              }} onMouseLeave={(e) => {
                e.currentTarget.style.boxShadow = '0 6px 16px rgba(139,92,246,0.35)'
                e.currentTarget.style.transform = 'translateY(0)'
              }}>
                Launch IDE →
              </button>
            </div>

            {/* Physics Simulator */}
            <div onClick={onStartPhysicsSimulator} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onStartPhysicsSimulator() }} style={{
              padding: '28px 24px',
              borderRadius: '16px',
              background: 'rgba(255,255,255,0.25)',
              backdropFilter: 'blur(16px) saturate(130%)',
              WebkitBackdropFilter: 'blur(16px) saturate(130%)',
              border: '1px solid rgba(255,255,255,0.3)',
              boxShadow: '0 8px 20px rgba(0,0,0,0.06)',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              cursor: 'pointer',
              transition: 'all 0.32s cubic-bezier(0.23, 1, 0.32, 1)',
              transform: 'translateZ(0)'
            }} onMouseEnter={(e) => {
              const el = e.currentTarget as HTMLDivElement
              el.style.transform = 'translateY(-8px) translateZ(0) scale(1.02)'
              el.style.borderColor = 'rgba(14,165,233,0.5)'
              el.style.boxShadow = '0 16px 40px rgba(14,165,233,0.15), inset 0 1px 0 rgba(255,255,255,0.8)'
            }} onMouseLeave={(e) => {
              const el = e.currentTarget as HTMLDivElement
              el.style.transform = 'translateY(0) scale(1)'
              el.style.borderColor = 'rgba(14,165,233,0.3)'
              el.style.boxShadow = '0 8px 20px rgba(14,165,233,0.1), inset 0 1px 0 rgba(255,255,255,0.8)'
            }}>
              <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
                <div style={{ width: '48px', height: '48px', minWidth: '48px', borderRadius: '12px', background: 'linear-gradient(135deg, rgba(14,165,233,0.2), rgba(14,165,233,0.1))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '28px' }}>
                  ⚛️
                </div>
                <div style={{ flex: 1 }}>
                  <h3 style={{ margin: '0 0 4px 0', fontSize: '16px', fontWeight: 'bold', color: '#0f172a' }}>Physics Simulator</h3>
                  <p style={{ margin: '0', fontSize: '13px', color: 'rgba(31,41,55,0.8)', lineHeight: '1.5' }}>Electron transport & semiconductor physics for nanoscale analysis</p>
                </div>
              </div>
              <button onClick={(e) => { e.stopPropagation(); onStartPhysicsSimulator() }} style={{
                alignSelf: 'flex-start',
                padding: '10px 18px',
                borderRadius: '9px',
                border: 'none',
                background: 'linear-gradient(135deg, #0ea5e9, #06b6d4)',
                color: 'white',
                fontWeight: 700,
                fontSize: '12px',
                cursor: 'pointer',
                boxShadow: '0 6px 16px rgba(14,165,233,0.35)',
                transition: 'all 0.2s'
              }} onMouseEnter={(e) => {
                e.currentTarget.style.boxShadow = '0 10px 24px rgba(14,165,233,0.45)'
                e.currentTarget.style.transform = 'translateY(-2px)'
              }} onMouseLeave={(e) => {
                e.currentTarget.style.boxShadow = '0 6px 16px rgba(14,165,233,0.35)'
                e.currentTarget.style.transform = 'translateY(0)'
              }}>
                Launch Simulator →
              </button>
            </div>
          </div>

          {/* Features */}
          <div style={{
            display: 'flex',
            gap: '12px',
            justifyContent: 'center',
            flexWrap: 'wrap',
            marginTop: '16px',
            paddingTop: '16px',
            borderTop: '1px solid rgba(31,41,55,0.1)'
          }}>
            {['⚡ Real-time Simulation', '🔄 Version Control', '🎯 Precision Design'].map((feature) => (
              <div key={feature} style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 14px',
                borderRadius: '12px',
                background: 'rgba(59,130,246,0.08)',
                border: '1px solid rgba(59,130,246,0.15)',
                fontSize: '13px',
                color: 'rgba(31,41,55,0.8)'
              }}>
                {feature}
              </div>
            ))}
          </div>

          {/* Footer */}
          <p style={{
            marginTop: '20px',
            fontSize: '12px',
            color: 'rgba(31,41,55,0.65)',
            textAlign: 'center'
          }}>© 2026 Deepernova Electronics • Advanced EDA Platform</p>

          {/* In-app user-facing documentation modal (Bahasa Indonesia) */}
          {showDocs && (
            <div role="dialog" aria-modal="true" aria-label="Dokumentasi Pengguna" onClick={() => setShowDocs(false)} style={{position: 'fixed', inset: 0, zIndex: 120, display: 'grid', placeItems: 'center', background: 'rgba(2,6,23,0.6)'}}>
              <div onClick={(e) => e.stopPropagation()} style={{width: 'min(1100px, 96%)', maxHeight: '86vh', overflow: 'hidden', borderRadius: '14px', background: 'white', display: 'flex', boxShadow: '0 22px 80px rgba(2,6,23,0.48)'}}>

                {/* LEFT: TOC */}
                <nav aria-label="Daftar isi" style={{width: '260px', borderRight: '1px solid rgba(15,23,42,0.06)', padding: '18px', boxSizing: 'border-box'}}>
                  <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'}}>
                    <strong>Dokumentasi Pengguna</strong>
                    <div style={{display: 'flex', gap: '6px'}}>
                      <button onClick={() => window.print()} style={{padding: '6px 8px', borderRadius: '8px', border: '1px solid rgba(15,23,42,0.06)', background: 'transparent', cursor: 'pointer'}}>🖨️ Cetak</button>
                      <button onClick={() => setShowDocs(false)} aria-label="Tutup dokumentasi" style={{padding: '6px 8px', borderRadius: '8px', border: 'none', background: 'linear-gradient(90deg,#ef4444,#f97316)', color: 'white', cursor: 'pointer'}}>Tutup</button>
                    </div>
                  </div>

                  <p style={{margin: '6px 0 12px 0', fontSize: '13px', color: 'rgba(31,41,55,0.7)'}}>Panduan singkat & langkah penggunaan antarmuka web.</p>

                  <ul style={{listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '6px'}}>
                    <li><button onClick={() => scrollTo(quickStartRef)} style={{textAlign: 'left', width: '100%', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', cursor: 'pointer'}}>🚀 Quick Start</button></li>
                    <li><button onClick={() => scrollTo(modulesRef)} style={{textAlign: 'left', width: '100%', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', cursor: 'pointer'}}>🧭 Navigasi UI</button></li>
                    <li><button onClick={() => scrollTo(capabilitiesRef)} style={{textAlign: 'left', width: '100%', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', cursor: 'pointer'}}>🔧 Kemampuan & Fitur Lengkap</button></li>
                    <li><button onClick={() => scrollTo(importRef)} style={{textAlign: 'left', width: '100%', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', cursor: 'pointer'}}>📁 Impor & Format</button></li>
                    <li><button onClick={() => scrollTo(xslashRef)} style={{textAlign: 'left', width: '100%', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', cursor: 'pointer'}}>📦 XSLASH Format</button></li>
                    <li><button onClick={() => scrollTo(simRef)} style={{textAlign: 'left', width: '100%', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', cursor: 'pointer'}}>▶️ Menjalankan Simulasi</button></li>
                    <li><button onClick={() => scrollTo(exportRef)} style={{textAlign: 'left', width: '100%', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', cursor: 'pointer'}}>📤 Ekspor & Simpan</button></li>
                    <li><button onClick={() => scrollTo(tipsRef)} style={{textAlign: 'left', width: '100%', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', cursor: 'pointer'}}>💡 Tips & Praktik</button></li>
                    <li><button onClick={() => scrollTo(macroRef)} style={{textAlign: 'left', width: '100%', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', cursor: 'pointer'}}>🧾 Macro Mode</button></li>
                    <li><button onClick={() => scrollTo(faqRef)} style={{textAlign: 'left', width: '100%', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', cursor: 'pointer'}}>❓ FAQ & Troubleshoot</button></li>
                  </ul>

                  <div style={{marginTop: '12px', fontSize: '12px', color: 'rgba(31,41,55,0.6)'}}>Catatan: hanya mencakup cara penggunaan antarmuka. Untuk hal teknis, hubungi tim internal.</div>
                </nav>

                {/* RIGHT: Content */}
                <div style={{padding: '20px 24px', overflowY: 'auto', width: '100%', maxHeight: '86vh'}}>

                  <section ref={quickStartRef} style={{marginBottom: '18px'}}>
                    <h3 style={{margin: '0 0 8px 0'}}>🚀 Quick Start — Langkah cepat</h3>
                    <p style={{marginTop: 0, color: 'rgba(31,41,55,0.8)'}}>Panduan singkat untuk mulai menggunakan aplikasi tanpa menyinggung aspek teknis internal.</p>

                    <ol style={{paddingLeft: '18px'}}>
                      <li><strong>Mulai:</strong> Dari layar utama pilih kartu modul (Processor IDE / PCB Designer / Physics Simulator) → klik <em>Launch</em>.</li>
                      <li><strong>Buka contoh cepat:</strong> Gunakan menu <em>Examples</em> atau <em>Import</em> → pilih file <code>examples/full_adder.v</code> untuk mencoba alur kerja contoh.</li>
                      <li><strong>Jalankan simulasi:</strong> Di modul yang relevan klik <em>Run / Simulate</em>, pantau panel keluaran dan plot hasil.</li>
                      <li><strong>Simpan hasil:</strong> Gunakan <em>Export</em> untuk menyimpan GDS, XSLASH (.xslash), atau laporan. Pilih lokasi dan format yang diinginkan.</li>
                    </ol>

                    <div style={{marginTop: '10px', padding: '12px', borderRadius: '10px', background: 'rgba(59,130,246,0.04)', border: '1px solid rgba(59,130,246,0.06)'}}>
                      <strong>Contoh singkat:</strong>
                      <pre style={{whiteSpace: 'pre-wrap', margin: '8px 0 0 0', padding: '8px', background: '#f8fafc', borderRadius: '8px'}}>
Welcome → Processor IDE → Examples → open full_adder.v → Run → Output → Export → GDS / XSLASH
                      </pre>
                    </div>
                  </section>

                  <section ref={modulesRef} style={{marginBottom: '18px'}}>
                    <h3 style={{margin: '0 0 8px 0'}}>🧭 Navigasi & Antarmuka</h3>
                    <p style={{marginTop: 0}}>Ringkasan area utama yang akan Anda temui di setiap modul:</p>
                    <ul>
                      <li><strong>Toolbar / Sidebar:</strong> Akses pembuatan file baru, buka, simpan, undo/redo.</li>
                      <li><strong>Canvas / Viewport:</strong> Area utama untuk menggambar skematik, melihat layout, atau melihat hasil simulasi.</li>
                      <li><strong>Panel Keluaran:</strong> Menampilkan log simulasi, pesan error, dan ringkasan statistik.</li>
                    </ul>

                    <div style={{marginTop: '12px', borderRadius: '10px', padding: '12px', border: '1px dashed rgba(31,41,55,0.06)'}}>
                      <em>Tip: gunakan panel keluaran untuk menelusuri error atau peringatan setelah menjalankan simulasi.</em>
                    </div>
                  </section>

                  <section ref={capabilitiesRef} style={{marginBottom: '18px'}}>
                    <h3 style={{margin: '0 0 8px 0'}}>🔧 Kemampuan & Fitur Lengkap</h3>

                    <p style={{marginTop: 0}}>Bagian ini merinci kemampuan utama yang tersedia untuk pengguna melalui antarmuka web — yang fokus pada alur kerja, fitur unggulan, dan batasan yang perlu diketahui.</p>

                    <h4 style={{margin: '8px 0 6px 0'}}>1) Editor & Desain</h4>
                    <ul>
                      <li><strong>Editor RTL & Skematik:</strong> Pengeditan kode Verilog dengan penyorotan sintaks dan editor grafis skematik untuk merancang rangkaian.</li>
                      <li><strong>Pendukung Proyek:</strong> Buat banyak file dalam proyek, simpan versi lokal, dan ekspor paket proyek untuk dibagikan.</li>
                      <li><strong>Undo/Redo & History Ringkas:</strong> Aksi dasar dapat dibatalkan/dilakukan ulang; gunakan versi ekspor untuk snapshot lebih lengkap.</li>
                    </ul>

                    <h4 style={{margin: '8px 0 6px 0'}}>2) Simulasi & Analisis</h4>
                    <ul>
                      <li><strong>Simulasi Logika:</strong> Menjalankan simulasi fungsional pada desain digital (gelombang/trace), memeriksa gelombang sinyal dan log peristiwa.</li>
                      <li><strong>Simulasi Fisika:</strong> Modul Physics Simulator menyediakan analisis fisika (contoh: transport elektron, distribusi potensial) untuk studi parameter.</li>
                      <li><strong>Parameter Sweep & Batch Runs:</strong> Jalankan serangkaian simulasi dengan variasi parameter untuk analisis sensitivitas.</li>
                      <li><strong>Parasitic Extraction:</strong> Alat untuk mengekstrak parameter parasitik sederhana bila tersedia pada modul.</li>
                    </ul>

                    <h4 style={{margin: '8px 0 6px 0'}}>3) Visualisasi & Output</h4>
                    <ul>
                      <li><strong>Waveforms & Plots:</strong> Visualisasi sinyal saat simulasi; zoom/pan dan eksport gambar jika perlu.</li>
                      <li><strong>Heatmaps / Field Maps:</strong> Visualisasi hasil simulasi fisika (konsentrasi, medan, arus) dalam tampilan yang interaktif.</li>
                      <li><strong>Panel Keluaran Terperinci:</strong> Menyediakan log, pesan, waktu eksekusi, dan tautan cepat ke elemen desain terkait bila ada error.</li>
                    </ul>

                    <h4 style={{margin: '8px 0 6px 0'}}>4) Impor, Ekspor & Format</h4>
                    <ul>
                      <li><strong>Format Impor Umum:</strong> <code>.v</code> (Verilog), <code>.gds</code>, <code>.json</code> untuk data desain yang dapat dimuat lewat UI.</li>
                      <li><strong>Opsi Ekspor:</strong> Ekspor GDS, XSLASH desain, dan laporan simulasi; pilihan format tersedia di dialog Export.</li>
                      <li><strong>Bundle Export:</strong> Ekspor paket proyek untuk transfer atau backup.</li>
                    </ul>

                    <h4 style={{margin: '8px 0 6px 0'}}>5) Skalabilitas & Batasan</h4>
                    <ul>
                      <li><strong>Rekomendasi Ukuran:</strong> Desain kecil hingga sedang (ribu-an elemen) berfungsi baik pada browser standar; untuk desain sangat besar gunakan pembagian file/partial imports.</li>
                      <li><strong>Waktu Eksekusi:</strong> Simulasi kompleks atau batch runs dapat memakan waktu; gunakan fitur notifikasi atau check panel keluaran untuk progres.</li>
                    </ul>

                    <h4 style={{margin: '8px 0 6px 0'}}>6) Kolaborasi & Versi</h4>
                    <ul>
                      <li><strong>Export/Import untuk berbagi:</strong> Bagikan paket proyek (export) dan berikan instruksi untuk membuka kembali (import) di lingkungan lain.</li>
                      <li><strong>Kontrol Versi UI:</strong> Fitur versi ringan (snapshot) dan penamaan versi manual untuk rilis internal dalam aplikasi.</li>
                    </ul>

                    <h4 style={{margin: '8px 0 6px 0'}}>7) Keamanan & Privasi</h4>
                    <ul>
                      <li>Semua operasi antarmuka dirancang agar data pengguna tetap di lingkungan yang dikontrol; untuk kebijakan lengkap, hubungi tim internal.</li>
                      <li>Hindari mengunggah data sensitif tanpa persetujuan tim keamanan internal.</li>
                    </ul>

                    {/* macro section placeholder inserted later */}

                    <h4 style={{margin: '8px 0 6px 0'}}>Contoh alur kerja (lengkap)</h4>
                    <ol style={{paddingLeft: '18px'}}>
                      <li>Buka <em>Welcome → Processor IDE</em> → Import <code>examples/full_adder.v</code>.</li>
                      <li>Jalankan simulasi logika → periksa waveform pada panel keluaran.</li>
                      <li>Jika perlu analisis fisika, ekspor desain dan buka di <em>Physics Simulator</em> → jalankan simulasi fisika parameter.</li>
                      <li>Simpan hasil akhir dengan <em>Export → GDS / XSLASH</em> dan gunakan <em>Bundle Export</em> untuk backup.</li>
                    </ol>

                    <div style={{marginTop: '8px', padding: '12px', borderRadius: '10px', background: 'rgba(139,92,246,0.04)', border: '1px solid rgba(139,92,246,0.06)'}}>
                      <strong>Note:</strong> Untuk desain besar, bagi file menjadi beberapa modul dan jalankan simulasi per modul untuk mengurangi waktu eksekusi.
                    </div>
                  </section>

                  <section ref={importRef} style={{marginBottom: '18px'}}>
                    <h3 style={{margin: '0 0 8px 0'}}>📁 Impor — Format & Langkah</h3>
                    <p style={{marginTop: 0}}>Gunakan fitur <strong>Import</strong> untuk memuat desain. Format umum yang didukung di antarmuka: <code>.v (Verilog)</code>, <code>.gds</code>, <code>.json</code>, <code>.xslash</code> (project package dengan koordinat & metadata). Jika dialog import menampilkan format lain, gunakan yang tertera di dialog.</p>

                    <ol style={{paddingLeft: '18px'}}>
                      <li>Buka modul yang relevan (mis. Processor IDE) → pilih <em>File → Import</em>.</li>
                      <li>Pilih file dari komputer atau drag-and-drop ke area import.</li>
                      <li>Periksa pratinjau dan klik <em>OK / Import</em> untuk memuat desain ke project.</li>
                    </ol>

                    <div style={{marginTop: '8px', padding: '10px', borderRadius: '8px', background: '#f8fafc', border: '1px solid rgba(15,23,42,0.04)'}}>
                      <strong>Catatan:</strong> Jika file tidak diterima, periksa kembali ekstensi dan ukuran file — dialog import biasanya memberi pesan kesalahan yang jelas.
                    </div>
                  </section>

                  <section ref={xslashRef} style={{marginBottom: '18px'}}>
                    <h3 style={{margin: '0 0 8px 0'}}>📦 XSLASH — Format proyek (.xslash)</h3>
                    <p style={{marginTop: 0}}>XSLASH adalah format teks ringan yang digunakan aplikasi untuk menyimpan/memulihkan proyek skematik dan (opsional) layout PCB. Format mendukung dua varian: DSL baris‑per‑baris yang mudah dibaca, dan varian JSON yang biasa dipakai untuk menyimpan <code>shapes</code> / <code>layersMeta</code>.</p>

                    <h4 style={{margin: '8px 0 6px 0'}}>Ringkasan singkat</h4>
                    <ul>
                      <li>Header wajib DSL: <code>#XSLASH v1</code></li>
                      <li>File extension: <code>.xslash</code> (default export dari aplikasi)</li>
                      <li>Schematic → gunakan sections <code>NODES:</code> dan <code>EDGES:</code></li>
                      <li>PCB/layout → simpan di <code>metadata.shapes</code> atau top‑level <code>shapes</code> pada file JSON</li>
                    </ul>

                    <h4 style={{margin: '8px 0 6px 0'}}>Sintaks DSL — referensi cepat</h4>
                    <p style={{marginTop: 0}}>Baris node: <code>id label x y selected locked zIndex properties(json)</code><br/>Baris edge: <code>id source target [label]</code></p>
                    <pre style={{whiteSpace: 'pre-wrap', margin: '8px 0 0 0', padding: '8px', background: '#f8fafc', borderRadius: '8px'}}>
#XSLASH v1
@name Example

NODES:
node1 AND 100 120 0 0 0 {}
node2 OR  300 120 0 0 1 {}

EDGES:
edge1 node1 node2 "net_clk"

PAN 0 0
ZOOM 1
                    </pre>

                    <h4 style={{margin: '8px 0 6px 0'}}>Varian JSON — contoh (PCB layout)</h4>
                    <p style={{marginTop: 0}}>Aplikasi juga menerima file `.xslash` yang berisi objek JSON lengkap — umum dipakai untuk menyimpan layout PCB (shapes + layersMeta).</p>
                    <pre style={{whiteSpace: 'pre-wrap', margin: '8px 0 0 0', padding: '8px', background: '#f8fafc', borderRadius: '8px'}}>{`{
  "name": "chip-layout",
  "shapes": [
    {
      "id": "r-1771447312416",
      "type": "rect",
      "x": 280,
      "y": 280,
      "w": 480,
      "h": 300,
      "layer": "1",
      "thicknessMeters": 1e-7,
      "stateId": "1-s0",
      "fill": "#ef4444"
    }
  ],
  "layersMeta": [ /* ... */ ],
  "groups": [],
  "createdAt": 1771447313823,
  "updatedAt": 1771447313823
}`} </pre>

                    <h4 style={{margin: '8px 0 6px 0'}}>Konversi & perilaku aplikasi</h4>
                    <ul>
                      <li>Jika file berisi <code>nodes</code>/<code>edges</code>, SchematicEditor akan memuatnya langsung.</li>
                      <li>Jika file berisi <code>shapes</code>, PCBDesigner memuat layout; SchematicEditor mengonversi shapes → node (pusat bounding box → node.position).</li>
                      <li>Import mencoba membaca XSLASH terlebih dahulu; bila tidak cocok, fallback ke JSON legacy.</li>
                      <li>Setelah impor, aplikasi berusaha memulihkan viewport (pan/zoom) dan memanggil <em>fit view</em> agar objek terlihat.</li>
                    </ul>

                    <h4 style={{margin: '8px 0 6px 0'}}>Tips & troubleshooting</h4>
                    <ul>
                      <li>Jika impor tidak menampilkan apa‑apa, periksa apakah file berisi <code>nodes</code> atau <code>shapes</code>.</li>
                      <li>Gunakan editor teks untuk memeriksa header: `#XSLASH v1` atau format JSON di bagian atas file.</li>
                      <li>Untuk menyimpan layout PCB gunakan export dari PCBDesigner — shapes akan disimpan di <code>metadata.shapes</code>.</li>
                    </ul>

                    <div style={{marginTop: '8px'}}>
                      <a href="/docs/XSLASH_FORMAT.md" target="_blank" rel="noopener noreferrer">Baca spesifikasi lengkap di docs/XSLASH_FORMAT.md</a>
                    </div>
                  </section>

                  <section ref={simRef} style={{marginBottom: '18px'}}>
                    <h3 style={{margin: '0 0 8px 0'}}>▶️ Menjalankan Simulasi — Praktis</h3>
                    <p style={{marginTop: 0}}>Langkah umum menjalankan simulasi dari desain yang sudah dimuat:</p>
                    <ol style={{paddingLeft: '18px'}}>
                      <li>Atur parameter simulasi di panel konfigurasi (jika tersedia).</li>
                      <li>Klik <em>Run / Simulate</em>. Perhatikan progress bar dan pesan di panel keluaran.</li>
                      <li>Setelah selesai, gunakan grafik/visualisasi untuk menganalisis hasil; unduh laporan bila perlu.</li>
                    </ol>

                    <details style={{marginTop: '8px'}}>
                      <summary style={{cursor: 'pointer'}}>Contoh output dan artinya</summary>
                      <div style={{marginTop: '8px'}}>
                        <p style={{margin: 0}}>Panel keluaran dapat menampilkan: pesan sukses, warning tentang desain, dan error. Periksa baris yang menandakan masalah dan gunakan fitur 'highlight' untuk menavigasi ke elemen terkait.</p>
                      </div>
                    </details>
                  </section>

                  <section ref={exportRef} style={{marginBottom: '18px'}}>
                    <h3 style={{margin: '0 0 8px 0'}}>📤 Ekspor & Menyimpan Hasil</h3>
                    <p style={{marginTop: 0}}>Setelah simulasi atau desain selesai, gunakan menu <strong>Export</strong> untuk menyimpan paket hasil. Opsi yang umum: GDS, XSLASH (.xslash), atau laporan PDF/CSV jika disediakan.</p>

                    <ul>
                      <li>Pilih <em>Export</em> → pilih format → tentukan nama dan lokasi.</li>
                      <li>Periksa hasil ekspor di folder tujuan. Jika perlu, gunakan fitur <em>Import</em> untuk membuka kembali file ekspor untuk pemeriksaan.</li>
                    </ul>
                  </section>

                  <section ref={tipsRef} style={{marginBottom: '18px'}}>
                    <h3 style={{margin: '0 0 8px 0'}}>💡 Tips & Praktik Baik</h3>
                    <ul>
                      <li>Simpan sering — gunakan <em>Save/Export</em> sebelum tindakan besar.</li>
                      <li>Gunakan contoh desain untuk memahami alur kerja.</li>
                      <li>Periksa panel keluaran untuk informasi diagnostik sebelum melakukan perubahan besar.</li>
                      <li>Gambar kawat dengan alat <strong>Wire</strong> menggunakan pola klik &amp; klik: klik sekali untuk memulai, gerakkan kursor (tanpa menahan tombol) dan klik lagi untuk mengunci titik sudut. Right‑click atau tekan <code>Esc</code> untuk mengakhiri jalur. Orientasi tetap tegak lurus dan setiap belokan mendapat potongan 45° besar. Wires inherit the layer's active state and will be included in SVG exports even if you split by state.</li>
                      <li>Gunakan fitur pratinjau sebelum mengekspor.</li>
                    </ul>
                  </section>

                  <section ref={macroRef} style={{marginBottom: '18px'}}>
                    <h3 style={{margin: '0 0 8px 0'}}>🧾 Macro Mode</h3>
                    <p style={{marginTop: 0}}>Macro mode allows you to create shapes and connections by typing simple commands instead of drawing with the mouse. Activate it by clicking the <strong>Macro</strong> button in the toolbar (or press <code>m</code>), then enter your script in the left panel and click <strong>Run</strong>.</p>
                    <ul>
                      <li><strong>rect</strong> command: <code>rect &lt;layer&gt; &lt;x&gt; &lt;y&gt; &lt;w&gt; &lt;h&gt; [label=&lt;name&gt;]</code> — creates a rectangle.</li>
                      <li><strong>tag_connect</strong> command: <code>tag_connect:&lt;tagA&gt;/&lt;layerA&gt;{'{to}'}&lt;tagB&gt;/&lt;layerB&gt;(&lt;width&gt;)</code> — draws a wire between two labeled shapes (typo <code>tag_conntect</code> also accepted).</li>
                    </ul>
                    <p>Coordinates and widths may include units (<code>nm</code>, <code>µm</code>, <code>mm</code>, <code>m</code>) or be interpreted in current grid units. Comments start with <code>//</code> or <code>#</code>; blank lines are ignored.</p>
                    <p>Errors are shown below the editor and the entire run is undoable. Mouse clicks are disabled while in macro mode; switch to another tool to pan/zoom if needed.</p>
                    <p>Both the macro editor and other auxiliary panels (saved components, side‑view stackup) can be unlocked into floating windows. Drag their headers to reposition them anywhere over the canvas; floating panels always stay above the drawing area so you can inspect layers while coding.</p>
                    <p>For the full syntax reference, see the <a href="./docs/MACRO_MODE.md" target="_blank" rel="noopener" style={{color: '#3b82f6'}}>Macro Mode documentation</a>.</p>
                  </section>

<section ref={faqRef} style={{marginBottom: '18px'}}>
                    <h3 style={{margin: '0 0 8px 0'}}>❓ FAQ & Troubleshoot</h3>
                    <details style={{marginBottom: '8px'}}>
                      <summary style={{cursor: 'pointer'}}>Saya tidak bisa meng-impor file — apa yang harus dilakukan?</summary>
                      <div style={{marginTop: '8px'}}>
                        <ol style={{paddingLeft: '18px'}}>
                          <li>Periksa ekstensi file, pastikan salah satu format yang didukung (.v, .gds, .json).</li>
                          <li>Periksa ukuran file — beberapa dialog memiliki batas ukuran unggahan.</li>
                          <li>Refresh halaman dan coba ulang proses import.</li>
                        </ol>
                      </div>
                    </details>

                    <details style={{marginBottom: '8px'}}>
                      <summary style={{cursor: 'pointer'}}>Simulasi berhenti/error — langkah pemecahan masalah</summary>
                      <div style={{marginTop: '8px'}}>
                        <ol style={{paddingLeft: '18px'}}>
                          <li>Periksa pesan error di panel keluaran dan catat kode atau pesan.</li>
                          <li>Pastikan desain valid (tidak ada koneksi terbuka, parameter tidak wajar).</li>
                          <li>Jika masalah berlanjut, hubungi tim dukungan dengan screenshot panel keluaran.</li>
                        </ol>
                      </div>
                    </details>

                    <div style={{marginTop: '12px', fontSize: '12px', color: 'rgba(31,41,55,0.6)'}}>
                      Masih bermasalah? Kirim screenshot dan penjelasan singkat ke tim dukungan (link di header aplikasi).
                    </div>
                  </section>

                  <footer style={{paddingTop: '12px', borderTop: '1px solid rgba(31,41,55,0.06)'}}>
                    <p style={{margin: 0, fontSize: '13px', color: 'rgba(31,41,55,0.7)'}}>Catatan: Dokumentasi ini hanya menjelaskan cara penggunaan antarmuka web. Untuk informasi teknis atau proses pengembangan internal, mohon hubungi tim internal.</p>
                  </footer>

                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
