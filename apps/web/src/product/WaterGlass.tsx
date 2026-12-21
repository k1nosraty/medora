export function WaterGlass({
  level,
  idPrefix = "today-water",
}: {
  level: number;
  idPrefix?: string;
}) {
  const clipId = `${idPrefix}-clip`;
  const emptyId = `${idPrefix}-empty`;
  const liquidId = `${idPrefix}-liquid`;
  const surfaceId = `${idPrefix}-surface`;
  return (
    <svg
      className="water-glass"
      viewBox="0 0 256 256"
      aria-hidden="true"
      data-level={level}
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M44 50 Q128 70 212 50 L197 192 Q192 206 128 211 Q64 206 59 192 Z" />
        </clipPath>
        <linearGradient id={emptyId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#b0cde8" stopOpacity=".9" />
          <stop offset=".28" stopColor="#e4f0fb" stopOpacity=".9" />
          <stop offset=".72" stopColor="#cfe3f5" stopOpacity=".88" />
          <stop offset="1" stopColor="#abc8e6" stopOpacity=".9" />
        </linearGradient>
        <linearGradient id={liquidId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#84d0ff" stopOpacity=".88" />
          <stop offset=".42" stopColor="#459fea" stopOpacity=".93" />
          <stop offset="1" stopColor="#246ebc" stopOpacity=".97" />
        </linearGradient>
        <radialGradient id={surfaceId} cx="50%" cy="38%" r="54%">
          <stop offset="0" stopColor="#f5fcff" stopOpacity=".98" />
          <stop offset=".58" stopColor="#9cd9ff" stopOpacity=".88" />
          <stop offset="1" stopColor="#5aaef2" stopOpacity=".76" />
        </radialGradient>
      </defs>
      <g className="water-icon-glass">
        <image
          href="/design/optical-glass/water.webp"
          width="256"
          height="256"
        />
        <g clipPath={`url(#${clipId})`}>
          <rect
            x="30"
            y="30"
            width="196"
            height="200"
            fill={`url(#${emptyId})`}
            stroke="none"
          />
          <g className="water-liquid-layer">
            <rect
              x="30"
              y="0"
              width="196"
              height="220"
              fill={`url(#${liquidId})`}
              stroke="none"
            />
            <ellipse
              className="water-liquid-surface"
              cx="128"
              cy="0"
              rx="86"
              ry="12"
              fill={`url(#${surfaceId})`}
              stroke="none"
            />
            <ellipse
              className="water-liquid-surface"
              cx="128"
              cy="0"
              rx="86"
              ry="12"
              fill="none"
              stroke="#ffffff"
              strokeOpacity=".82"
              strokeWidth="1.5"
            />
          </g>
          <image
            href="/design/optical-glass/water.webp"
            width="256"
            height="256"
            opacity=".26"
            style={{ mixBlendMode: "screen" }}
          />
          <path
            d="M54 62 L67 188"
            fill="none"
            stroke="#ffffff"
            strokeOpacity=".52"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <path
            d="M200 64 L188 186"
            fill="none"
            stroke="#e8f6ff"
            strokeOpacity=".34"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </g>
      </g>
      <g className="water-icon-matte">
        <image href="/design/matte-3d/water.webp" width="256" height="256" />
      </g>
    </svg>
  );
}
