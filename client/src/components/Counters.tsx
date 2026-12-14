export function Counters({ values }: { values: [string, number | string][] }) {
  return (
    <div className="counters">
      {values.map(([label, value]) => (
        <div className="counter" key={label}>
          <strong>{value}</strong>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}
