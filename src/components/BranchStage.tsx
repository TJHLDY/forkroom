import type { Branch, Phase } from "../domain/types";

const targetRows = (count: number) => {
  if (count <= 1) return [180];
  if (count === 2) return [100, 260];
  if (count === 3) return [70, 180, 290];
  return [48, 136, 224, 312];
};

interface BranchStageProps {
  phase?: Phase;
  branches?: Branch[];
  question?: string;
  ambient?: boolean;
}

export function BranchStage({ phase = "frame", branches = [], question, ambient = false }: BranchStageProps) {
  const visibleBranches = branches.length
    ? branches
    : ambient
      ? [0, 1, 2].map((index) => ({ id: `ambient-${index}`, title: "" }) as Branch)
      : [{ id: "ambient", title: "尚未命名" } as Branch];
  const rows = targetRows(visibleBranches.length);
  const isRisk = phase === "premortem";
  const isProbe = phase === "probe";
  const isSeal = phase === "seal";

  return (
    <figure className={`branch-stage ${ambient ? "branch-stage-ambient" : ""}`} aria-label="当前决定的分岔图">
      <svg viewBox="0 0 1200 360" role="img" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
        <defs>
          <filter id="stage-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <linearGradient id="stage-fade" x1="0" x2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.12" />
            <stop offset="0.35" stopColor="currentColor" stopOpacity="0.96" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0.28" />
          </linearGradient>
        </defs>

        <path className="stage-axis" d="M20 180 H1180" />
        <circle className="stage-origin" cx="88" cy="180" r="7" />
        <path className="stage-trunk" d="M88 180 C180 180 230 180 330 180" />

        {visibleBranches.map((branch, index) => {
          const row = rows[index];
          const endX = isProbe || isSeal ? 890 : 1090;
          const endY = isProbe || isSeal ? 180 : row;
          const d = `M330 180 C500 180 590 ${row} ${endX} ${endY}`;
          return (
            <g key={branch.id} className="stage-branch-group">
              <path className="stage-branch-shadow" d={d} />
              <path className={`stage-branch stage-branch-${index + 1}`} d={d} pathLength="1" />
              {!isProbe && !isSeal && <circle className="stage-end" cx={endX} cy={endY} r="5" />}
              {isRisk && (
                <path
                  className="stage-fracture"
                  d={`M${650 + index * 24} ${row - 8} l12 15 -9 8 14 15 -5 16`}
                  pathLength="1"
                />
              )}
              {!ambient && branch.title && !isProbe && !isSeal && (
                <text className="stage-label" x="1110" y={row + 4} textAnchor="end">{branch.title}</text>
              )}
            </g>
          );
        })}

        {(isProbe || isSeal) && (
          <g className="stage-probe" filter="url(#stage-glow)">
            <circle cx="920" cy="180" r={isSeal ? 16 : 38} />
            {!isSeal && <circle className="stage-probe-orbit" cx="920" cy="180" r="52" />}
            {isSeal && <path className="stage-seal-line" d="M936 180 H1165" />}
          </g>
        )}
      </svg>
      {!ambient && (
        <figcaption>
          <span>{question || "尚未写下决定"}</span>
          <em>{visibleBranches.length === 1 && !branches.length ? "等待第一条路径" : `${branches.length} 条路径`}</em>
        </figcaption>
      )}
    </figure>
  );
}
