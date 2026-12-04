import { useId } from 'react'

// a dark box the scene sits in, the drawings are plain svg moved by css so they cost nothing
export default function JobScene({ kind }: { kind?: string }) {
  if (kind !== 'factory' && kind !== 'it') return null
  return <div className="scene">{kind === 'factory' ? <FactoryScene /> : <ItScene />}</div>
}

// someone coding from behind, the monitor fills with lines of code as they type
function Coder({ x, clip }: { x: number; clip: string }) {
  return (
    <g transform={`translate(${x} 0)`}>
      {/* desk and monitor */}
      <rect x="0" y="198" width="240" height="10" rx="3" fill="#2A3550" />
      <rect x="16" y="208" width="8" height="76" fill="#1B2333" />
      <rect x="216" y="208" width="8" height="76" fill="#1B2333" />
      <rect x="20" y="50" width="200" height="140" rx="10" fill="#0B1220" stroke="#8FB6FF" strokeWidth="2" />
      <rect x="112" y="190" width="16" height="8" fill="#2A3550" />
      <clipPath id={clip}>
        <rect x="28" y="58" width="184" height="124" rx="4" />
      </clipPath>
      {/* lines of code typing out one after another */}
      <g clipPath={`url(#${clip})`}>
        <rect className="scene-type" x="40" y="70" width="90" height="7" rx="2" fill="#E9B949" />
        <rect className="scene-type t2" x="52" y="86" width="120" height="7" rx="2" fill="#8FB6FF" />
        <rect className="scene-type t3" x="52" y="102" width="70" height="7" rx="2" fill="#4A8DFF" />
        <rect className="scene-type t4" x="64" y="118" width="110" height="7" rx="2" fill="#8FB6FF" />
        <rect className="scene-type t5" x="52" y="134" width="60" height="7" rx="2" fill="#E9B949" />
        <rect className="scene-type t6" x="40" y="150" width="40" height="7" rx="2" fill="#4A8DFF" />
        <rect className="scene-blink" x="84" y="150" width="6" height="9" fill="#EEF2F8" />
      </g>
      {/* the person, bobbing a little as they type */}
      <g className="scene-bob">
        <path d="M64 284 C64 236 84 218 120 218 C156 218 176 236 176 284 Z" fill="#1B2A44" />
        <circle cx="120" cy="196" r="24" fill="#2A3550" />
        <path d="M98 188 C100 170 140 168 142 188 C136 180 106 180 98 188 Z" fill="#141A26" />
      </g>
    </g>
  )
}

// a tray on the belt with a pass or fail badge that pops up once the camera has seen it
function Tray({ className, pass, full = true }: { className: string; pass: boolean; full?: boolean }) {
  return (
    <g className={className}>
      <rect x="336" y="208" width="68" height="20" rx="4" fill="#0B1220" stroke="#8FB6FF" strokeWidth="1.5" />
      {/* the molds sitting in the tray, a failed tray is missing one */}
      <rect x="344" y="213" width="12" height="10" rx="2" fill="#4A8DFF" opacity=".7" />
      {full && <rect x="364" y="213" width="12" height="10" rx="2" fill="#4A8DFF" opacity=".7" />}
      <rect x="384" y="213" width="12" height="10" rx="2" fill="#4A8DFF" opacity=".7" />
      <g className="scene-badge">
        <circle cx="370" cy="188" r="13" fill={pass ? '#1F7A4D' : '#C8372B'} />
        {pass ? (
          <path d="M364 188 l4 4 l8 -9" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path d="M365 183 l10 10 M375 183 l-10 10" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
        )}
      </g>
    </g>
  )
}

// the internship: coding at a desk, trays on a line getting approved or rejected by a camera, a robot arm pulling the rejects
function FactoryScene() {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 1100 320" className="scene-svg" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}cone`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E9B949" stopOpacity=".28" />
          <stop offset="1" stopColor="#E9B949" stopOpacity=".04" />
        </linearGradient>
        <clipPath id={`${id}coneclip`}>
          <polygon points="590,92 520,212 660,212" />
        </clipPath>
      </defs>
      {/* the floor */}
      <line x1="0" y1="284" x2="1100" y2="284" stroke="#1B2333" strokeWidth="2" />

      <Coder x={40} clip={`${id}screen`} />

      {/* the conveyor belt, its top line runs so it looks like it's moving */}
      <rect x="330" y="230" width="580" height="18" rx="9" fill="#141A26" stroke="#2A3550" />
      <line className="scene-belt" x1="340" y1="231" x2="900" y2="231" stroke="#4A8DFF" strokeOpacity=".5" strokeWidth="2" />
      <rect x="380" y="248" width="8" height="36" fill="#1B2333" />
      <rect x="850" y="248" width="8" height="36" fill="#1B2333" />

      {/* the gantry with the inspection camera and its scanning light */}
      <rect x="520" y="40" width="140" height="8" rx="3" fill="#2A3550" />
      <rect x="520" y="40" width="8" height="190" fill="#1B2333" />
      <rect x="652" y="40" width="8" height="190" fill="#1B2333" />
      <rect x="572" y="58" width="36" height="34" rx="5" fill="#1B2333" stroke="#8FB6FF" strokeWidth="1.5" />
      <circle cx="590" cy="88" r="7" fill="#0B1220" stroke="#E9B949" strokeWidth="2" />
      <circle className="scene-blink" cx="602" cy="64" r="2.5" fill="#FF5A4A" />
      <polygon points="590,92 520,212 660,212" fill={`url(#${id}cone)`} />
      <g clipPath={`url(#${id}coneclip)`}>
        <rect className="scene-scan" x="500" y="92" width="180" height="2" fill="#E9B949" />
      </g>

      {/* three trays riding the belt, the middle one fails and gets picked off */}
      <Tray className="scene-tray" pass />
      <Tray className="scene-tray scene-reject" pass={false} full={false} />
      <Tray className="scene-tray d2" pass />

      {/* the robot arm swinging down to grab the rejected tray */}
      <rect x="904" y="262" width="52" height="22" rx="4" fill="#1B2333" stroke="#2A3550" />
      <rect x="922" y="196" width="16" height="70" rx="6" fill="#2A3550" />
      <g className="scene-arm">
        <rect x="800" y="188" width="136" height="16" rx="8" fill="#E9B949" />
        <circle cx="930" cy="196" r="12" fill="#1B2333" stroke="#E9B949" strokeWidth="3" />
        <circle cx="808" cy="196" r="8" fill="#1B2333" stroke="#E9B949" strokeWidth="2" />
        <rect x="803" y="200" width="10" height="16" fill="#8FB6FF" />
        <path d="M796 216 h24 M798 216 v10 M818 216 v10" stroke="#8FB6FF" strokeWidth="3" strokeLinecap="round" />
      </g>
      {/* the bin the rejects go in */}
      <path d="M960 226 h80 l-8 58 h-64 Z" fill="#141A26" stroke="#C8372B" strokeOpacity=".7" />
    </svg>
  )
}

// a row of the server rack, with its two status lights and vents
function RackUnit({ y, leds, vents = true }: { y: number; leds: { cls: string; color: string }[]; vents?: boolean }) {
  return (
    <g>
      <rect x="64" y={y} width="142" height="30" rx="3" fill="#141A26" stroke="#1B2333" />
      {leds.map((led, i) => (
        <circle key={i} className={`scene-led ${led.cls}`} cx={78 + i * 12} cy={y + 15} r="3.5" fill={led.color} />
      ))}
      {vents && <path d={[120, 128, 136, 144, 152].map(x => `M${x} ${y + 8} v14`).join(' ')} stroke="#2A3550" strokeWidth="2" />}
      <circle cx="192" cy={y + 15} r="2" fill="#2A3550" />
    </g>
  )
}

// the it job: a server rack, me remoted into someone's computer, and their screen getting fixed
function ItScene() {
  const id = useId().replace(/:/g, '')
  const green = '#3FCF8E'
  const blue = '#4A8DFF'
  const gold = '#E9B949'
  return (
    <svg viewBox="0 0 1100 320" className="scene-svg" aria-hidden="true">
      <defs>
        <clipPath id={`${id}rscreen`}>
          <rect x="336" y="70" width="228" height="112" rx="3" />
        </clipPath>
      </defs>
      {/* the floor */}
      <line x1="0" y1="284" x2="1100" y2="284" stroke="#1B2333" strokeWidth="2" />

      {/* the server rack with blinking lights and a spinning fan */}
      <rect x="50" y="32" width="170" height="252" rx="8" fill="#0B1220" stroke="#2A3550" strokeWidth="2" />
      <RackUnit y={46} leds={[{ cls: '', color: green }, { cls: 'l2', color: blue }]} />
      <RackUnit y={84} leds={[{ cls: 'l3', color: green }, { cls: 'l4', color: gold }]} />
      <RackUnit y={122} leds={[{ cls: 'l5', color: green }, { cls: 'l6', color: blue }]} />
      <RackUnit y={160} leds={[{ cls: 'l2', color: green }]} vents={false} />
      <RackUnit y={198} leds={[{ cls: 'l4', color: green }, { cls: '', color: blue }]} />
      <RackUnit y={236} leds={[{ cls: 'l6', color: green }, { cls: 'l3', color: gold }]} />
      <circle className="scene-fan" cx="135" cy="175" r="10" fill="none" stroke={blue} strokeWidth="2" strokeDasharray="6 4" />
      {/* cable running from the rack to my desk */}
      <path d="M220 230 C270 230 270 270 320 270" fill="none" stroke={blue} strokeOpacity=".35" strokeWidth="3" />

      {/* my desk and monitor, showing the remote session */}
      <rect x="300" y="198" width="300" height="10" rx="3" fill="#2A3550" />
      <rect x="316" y="208" width="8" height="76" fill="#1B2333" />
      <rect x="576" y="208" width="8" height="76" fill="#1B2333" />
      <rect x="326" y="46" width="248" height="144" rx="10" fill="#0B1220" stroke="#8FB6FF" strokeWidth="2" />
      <rect x="442" y="190" width="16" height="8" fill="#2A3550" />
      <rect x="336" y="56" width="228" height="14" rx="3" fill="#1B2333" />
      <circle cx="345" cy="63" r="3" fill="#FF5A4A" />
      <circle cx="355" cy="63" r="3" fill={gold} />
      <circle cx="365" cy="63" r="3" fill={green} />
      <text x="380" y="67" className="scene-text" fontSize="9" fill="#9AA6BA">
        remote session
      </text>
      {/* their desktop inside my screen, with my cursor moving around it */}
      <g clipPath={`url(#${id}rscreen)`}>
        <rect x="336" y="70" width="228" height="112" fill="#13233F" />
        <rect x="350" y="84" width="14" height="12" rx="2" fill="#8FB6FF" opacity=".6" />
        <rect x="350" y="104" width="14" height="12" rx="2" fill="#8FB6FF" opacity=".6" />
        <rect x="350" y="124" width="14" height="12" rx="2" fill="#8FB6FF" opacity=".6" />
        <rect x="400" y="96" width="110" height="60" rx="4" fill="#0B1220" stroke={blue} />
        <rect x="410" y="108" width="70" height="5" rx="2" fill="#8FB6FF" opacity=".7" />
        <rect x="410" y="120" width="50" height="5" rx="2" fill="#8FB6FF" opacity=".5" />
        <rect x="470" y="138" width="32" height="12" rx="3" fill={gold} />
        <g className="scene-cursor">
          <path d="M420 104 l0 16 l4 -4 l4 8 l3 -1 l-4 -8 l6 0 Z" fill="#fff" stroke="#05070C" strokeWidth="1" />
        </g>
      </g>
      {/* me, with a headset on */}
      <g className="scene-bob">
        <path d="M394 284 C394 236 414 218 450 218 C486 218 506 236 506 284 Z" fill="#1B2A44" />
        <circle cx="450" cy="196" r="24" fill="#2A3550" />
        <path d="M428 186 C434 172 466 172 472 186 C462 178 438 178 428 186 Z" fill="#141A26" />
        <path d="M424 194 C424 170 476 170 476 194" fill="none" stroke={blue} strokeWidth="4" />
        <rect x="418" y="188" width="10" height="16" rx="4" fill={blue} />
        <rect x="472" y="188" width="10" height="16" rx="4" fill={blue} />
      </g>

      {/* the connection between the two computers, with pulses running along it */}
      <path d="M578 110 C660 40 740 40 800 110" fill="none" stroke={blue} strokeOpacity=".25" strokeWidth="2" strokeDasharray="4 6" />
      <path className="scene-link" d="M578 110 C660 40 740 40 800 110" fill="none" stroke={gold} strokeWidth="3" strokeLinecap="round" />
      <rect x="644" y="34" width="112" height="22" rx="11" fill="#0B1220" stroke={green} strokeOpacity=".6" />
      <circle className="scene-led" cx="660" cy="45" r="3.5" fill={green} />
      <text x="670" y="49" className="scene-text" fontSize="10" fill={green}>
        connected
      </text>

      {/* their desk and screen, mirroring my cursor until the fix pops up */}
      <rect x="790" y="198" width="270" height="10" rx="3" fill="#2A3550" />
      <rect x="804" y="208" width="8" height="76" fill="#1B2333" />
      <rect x="1040" y="208" width="8" height="76" fill="#1B2333" />
      <rect x="800" y="86" width="190" height="104" rx="8" fill="#0B1220" stroke="#2A3550" strokeWidth="2" />
      <rect x="887" y="190" width="16" height="8" fill="#2A3550" />
      <rect x="808" y="94" width="174" height="88" rx="3" fill="#13233F" />
      <rect x="850" y="112" width="90" height="48" rx="4" fill="#0B1220" stroke={blue} />
      <rect x="858" y="122" width="56" height="4" rx="2" fill="#8FB6FF" opacity=".7" />
      <rect x="858" y="132" width="40" height="4" rx="2" fill="#8FB6FF" opacity=".5" />
      <rect x="906" y="146" width="26" height="9" rx="2" fill={gold} />
      <g transform="translate(-6 0) scale(.82) translate(196 22)">
        <g className="scene-cursor">
          <path d="M860 118 l0 16 l4 -4 l4 8 l3 -1 l-4 -8 l6 0 Z" fill="#fff" stroke="#05070C" strokeWidth="1" />
        </g>
      </g>
      <g className="scene-toast">
        <rect x="846" y="98" width="98" height="20" rx="10" fill="#1F7A4D" />
        <path d="M856 108 l3 3 l6 -7" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <text x="872" y="112" className="scene-text" fontSize="9" fill="#fff">
          fixed
        </text>
      </g>
      {/* them, sitting side on */}
      <path d="M1010 284 C1010 230 1020 214 1046 214 C1070 214 1080 236 1080 284 Z" fill="#1B2A44" />
      <circle cx="1040" cy="190" r="20" fill="#2A3550" />
      <path d="M1022 184 C1026 168 1056 168 1060 184 C1050 176 1032 176 1022 184 Z" fill="#141A26" />
    </svg>
  )
}
