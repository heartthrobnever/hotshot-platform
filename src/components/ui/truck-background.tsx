"use client";

export default function TruckBackground() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {/* Road at bottom */}
      <div className="absolute bottom-0 left-0 right-0 h-20 bg-gray-800/20">
        {/* Dashed road line */}
        <div className="absolute top-1/2 -translate-y-1/2 left-0 right-0 flex gap-8 animate-[roadScroll_2s_linear_infinite]">
          {Array.from({ length: 40 }).map((_, i) => (
            <div key={i} className="w-12 h-1 bg-yellow-300/40 shrink-0 rounded" />
          ))}
        </div>
      </div>

      {/* Truck 1 - large, drives right */}
      <div className="absolute bottom-6 animate-[driveRight_12s_linear_infinite]">
        <svg width="120" height="60" viewBox="0 0 120 60" className="drop-shadow-lg">
          {/* Trailer */}
          <rect x="0" y="8" width="70" height="35" rx="3" fill="rgba(255,255,255,0.15)" stroke="rgba(255,255,255,0.25)" strokeWidth="1" />
          {/* Cab */}
          <rect x="70" y="18" width="35" height="25" rx="3" fill="rgba(59,130,246,0.3)" stroke="rgba(255,255,255,0.25)" strokeWidth="1" />
          {/* Windshield */}
          <rect x="90" y="20" width="12" height="12" rx="2" fill="rgba(147,197,253,0.3)" />
          {/* Bumper */}
          <rect x="105" y="30" width="6" height="13" rx="1" fill="rgba(255,255,255,0.15)" />
          {/* Exhaust stack */}
          <rect x="70" y="2" width="3" height="16" rx="1" fill="rgba(255,255,255,0.2)" />
          {/* Smoke puffs */}
          <circle cx="71" cy="0" r="3" fill="rgba(255,255,255,0.08)" className="animate-[smokePuff_2s_ease-out_infinite]" />
          <circle cx="68" cy="-4" r="4" fill="rgba(255,255,255,0.05)" className="animate-[smokePuff_2s_ease-out_0.5s_infinite]" />
          {/* Wheels */}
          <circle cx="20" cy="47" r="7" fill="rgba(30,30,30,0.5)" stroke="rgba(255,255,255,0.15)" strokeWidth="1" />
          <circle cx="45" cy="47" r="7" fill="rgba(30,30,30,0.5)" stroke="rgba(255,255,255,0.15)" strokeWidth="1" />
          <circle cx="88" cy="47" r="7" fill="rgba(30,30,30,0.5)" stroke="rgba(255,255,255,0.15)" strokeWidth="1" />
          {/* Wheel spins */}
          <circle cx="20" cy="47" r="3" fill="rgba(100,100,100,0.3)" className="animate-spin" />
          <circle cx="45" cy="47" r="3" fill="rgba(100,100,100,0.3)" className="animate-spin" />
          <circle cx="88" cy="47" r="3" fill="rgba(100,100,100,0.3)" className="animate-spin" />
        </svg>
      </div>

      {/* Truck 2 - smaller, drives right slower (further away) */}
      <div className="absolute bottom-14 animate-[driveRight_20s_linear_4s_infinite] opacity-40">
        <svg width="80" height="40" viewBox="0 0 120 60" className="drop-shadow">
          <rect x="0" y="8" width="70" height="35" rx="3" fill="rgba(255,255,255,0.12)" />
          <rect x="70" y="18" width="35" height="25" rx="3" fill="rgba(59,130,246,0.2)" />
          <rect x="90" y="20" width="12" height="12" rx="2" fill="rgba(147,197,253,0.2)" />
          <circle cx="20" cy="47" r="7" fill="rgba(30,30,30,0.4)" />
          <circle cx="45" cy="47" r="7" fill="rgba(30,30,30,0.4)" />
          <circle cx="88" cy="47" r="7" fill="rgba(30,30,30,0.4)" />
        </svg>
      </div>

      {/* Truck 3 - drives left (oncoming) */}
      <div className="absolute bottom-3 animate-[driveLeft_15s_linear_7s_infinite] opacity-30">
        <svg width="90" height="45" viewBox="0 0 120 60" className="drop-shadow -scale-x-100">
          <rect x="0" y="8" width="70" height="35" rx="3" fill="rgba(255,255,255,0.1)" />
          <rect x="70" y="18" width="35" height="25" rx="3" fill="rgba(234,88,12,0.25)" />
          <rect x="90" y="20" width="12" height="12" rx="2" fill="rgba(253,186,116,0.2)" />
          <circle cx="20" cy="47" r="7" fill="rgba(30,30,30,0.4)" />
          <circle cx="45" cy="47" r="7" fill="rgba(30,30,30,0.4)" />
          <circle cx="88" cy="47" r="7" fill="rgba(30,30,30,0.4)" />
        </svg>
      </div>

      {/* Subtle floating particles (dust/atmosphere) */}
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="absolute rounded-full bg-white/5 animate-[float_8s_ease-in-out_infinite]"
          style={{
            width: `${4 + i * 2}px`,
            height: `${4 + i * 2}px`,
            left: `${15 + i * 15}%`,
            top: `${30 + (i % 3) * 20}%`,
            animationDelay: `${i * 1.2}s`,
          }}
        />
      ))}
    </div>
  );
}
