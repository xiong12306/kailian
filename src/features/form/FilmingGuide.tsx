/** Line drawing: the phone on a stand at the lifter's side, at waist height, the whole body inside its view. */
export function FilmingGuide() {
  return (
    <svg
      viewBox="0 0 320 190"
      className="w-full text-soft"
      role="img"
      aria-label="示意图：手机架在人的正侧面，高度和腰部齐平，离人两到三米，镜头能拍到从头到脚"
    >
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        {/* floor */}
        <path d="M20 160H300" strokeWidth="1.5" />
        {/* lifter seen from the side, bar on the back */}
        <g className="text-ink" stroke="currentColor" strokeWidth="2.5">
          <circle cx="90" cy="30" r="9" />
          <path d="M90 41 88 98" />
          <path d="M88 98 96 128 90 158H104" />
          <path d="M90 60 104 72 98 58" />
          <circle cx="90" cy="58" r="12" strokeWidth="2" />
        </g>
        {/* head to toe */}
        <path d="M60 18v142M55 18h10M55 160h10" strokeWidth="1.2" />
        {/* view of the camera */}
        <path d="M244 92 90 12M244 92 90 172" strokeWidth="1.2" strokeDasharray="4 5" />
        {/* waist height */}
        <path d="M104 96H236" strokeWidth="1.2" strokeDasharray="2 4" />
        {/* phone on a stand */}
        <rect x="240" y="80" width="12" height="22" rx="2.5" strokeWidth="2" />
        <path d="M246 102V120M246 120 232 160M246 120 260 160M246 120V160" strokeWidth="1.5" />
        {/* distance */}
        <path d="M90 176H246M90 172v8M246 172v8" strokeWidth="1.2" />
      </g>
      <g fill="currentColor" fontSize="12">
        <text x="262" y="95">腰部高度</text>
        <text x="168" y="188" textAnchor="middle">
          离你两到三米
        </text>
        <text x="8" y="94">从头</text>
        <text x="8" y="110">到脚</text>
      </g>
    </svg>
  );
}
