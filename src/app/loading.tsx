export default function Loading() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gradient-to-br from-blue-600 to-blue-800 dark:from-purple-800 dark:to-purple-950">
      <div className="relative">
        {/* Big H */}
        <svg
          width="120"
          height="140"
          viewBox="0 0 120 140"
          className="animate-[hPulse_1.5s_ease-in-out_infinite]"
        >
          {/* Left vertical bar */}
          <rect
            x="10"
            y="10"
            width="22"
            height="120"
            rx="6"
            fill="white"
            className="animate-[hBarLeft_1.5s_ease-in-out_infinite]"
          />
          {/* Right vertical bar */}
          <rect
            x="88"
            y="10"
            width="22"
            height="120"
            rx="6"
            fill="white"
            className="animate-[hBarRight_1.5s_ease-in-out_infinite]"
          />
          {/* Horizontal crossbar */}
          <rect
            x="10"
            y="55"
            width="100"
            height="22"
            rx="6"
            fill="white"
            className="animate-[hCrossbar_1.5s_ease-in-out_infinite]"
          />
        </svg>

        {/* Glow ring behind the H */}
        <div className="absolute inset-0 -m-8 rounded-full border-4 border-white/20 animate-[hRing_1.5s_ease-in-out_infinite]" />

        {/* Loading dots below */}
        <div className="mt-6 flex justify-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-white/70 animate-[dotBounce_1s_ease-in-out_infinite]" />
          <div className="w-2.5 h-2.5 rounded-full bg-white/70 animate-[dotBounce_1s_ease-in-out_0.15s_infinite]" />
          <div className="w-2.5 h-2.5 rounded-full bg-white/70 animate-[dotBounce_1s_ease-in-out_0.3s_infinite]" />
        </div>
      </div>
    </div>
  );
}
