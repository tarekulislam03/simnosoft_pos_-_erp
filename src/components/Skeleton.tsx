interface TableSkeletonProps {
  rows?: number;
  cols: number;
}

export function TableSkeleton({ rows = 6, cols }: TableSkeletonProps) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx} className="skeleton-row" aria-hidden="true">
          {Array.from({ length: cols }).map((__, cIdx) => (
            <td key={cIdx}>
              <div
                className="skeleton-bar"
                style={{
                  width: cIdx === 0 ? "75%" : cIdx === cols - 1 ? "60%" : "85%",
                }}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
