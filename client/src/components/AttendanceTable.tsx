import type { Attendance } from '../types';

export function AttendanceTable({ data }: { data: Attendance }) {
  const { stats, rows } = data;
  return (
    <section className="card attendance">
      <div className="card-header">
        <h2>Attendance register</h2>
        <span className="pill neutral">{stats.students} students</span>
      </div>

      <div className="attendance-summary">
        <div className="mini-stat">
          <strong>{stats.average}%</strong>
          <span>Class average</span>
        </div>
        <div className="mini-stat danger">
          <strong>{stats.defaulters}</strong>
          <span>Below 75% (Defaulters)</span>
        </div>
        <div className="mini-stat">
          <strong>{stats.highest}%</strong>
          <span>Highest</span>
        </div>
        <div className="mini-stat">
          <strong>{stats.lowest}%</strong>
          <span>Lowest</span>
        </div>
      </div>

      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>USN</th>
              <th>Name</th>
              <th>Held</th>
              <th>Attended</th>
              <th>Attendance</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.usn} className={r.defaulter ? 'defaulter-row' : ''}>
                <td className="mono">{r.usn}</td>
                <td>{r.name}</td>
                <td className="num">{r.held}</td>
                <td className="num">{r.attended}</td>
                <td>
                  <div className="pct-cell">
                    <div className="pct-bar" aria-hidden="true">
                      <div
                        className={`pct-fill ${r.defaulter ? 'bad' : 'good'}`}
                        style={{ width: `${Math.min(100, Math.max(0, r.percentage))}%` }}
                      />
                    </div>
                    <span className="num">{r.percentage}%</span>
                  </div>
                </td>
                <td>
                  <span className={`pill ${r.defaulter ? 'bad' : 'good'}`}>
                    {r.defaulter ? 'Defaulter' : 'Eligible'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
