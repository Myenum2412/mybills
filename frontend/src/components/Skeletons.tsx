export function DashboardSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="stat-grid">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="skeleton sk-stat" />
        ))}
      </div>
    </div>
  );
}
