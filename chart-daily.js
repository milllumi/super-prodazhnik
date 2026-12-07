/* Shared geometry and date matching for plan/fact charts. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DailyChart = api;
})(globalThis, function () {
  const finite = Number.isFinite;
  function lastFact(labels, actual, plan, eligible) {
    for (let i = Math.min(labels.length, actual.length) - 1; i >= 0; i--) {
      if (!labels[i] || !finite(actual[i]) || (eligible && !eligible(labels[i], i))) continue;
      const goal = Array.isArray(plan) ? plan[i] : plan;
      return { label: labels[i], fact: actual[i], plan: finite(goal) ? goal : null };
    }
    return null;
  }

  // Piecewise monotone cubic: no overshoot, preserves endpoints and flat stretches.
  // Missing values break the line; a lone valid point is still shown as a dot.
  function curve(values, xAt, yAt) {
    const segments = [];
    let points = [];
    values.forEach((value, i) => {
      if (!finite(value)) {
        if (points.length) segments.push(points);
        points = [];
      } else {
        const x = xAt(i), y = yAt(value);
        if (finite(x) && finite(y)) points.push([x, y]);
      }
    });
    if (points.length) segments.push(points);
    const fmt = n => Number(n.toFixed(2));
    const xy = (x, y) => fmt(x) + ',' + fmt(y);
    const paths = [], dots = [];
    for (const p of segments) {
      if (p.length === 1) { dots.push(p[0]); continue; }
      const dx = p.slice(1).map(([x], i) => x - p[i][0]);
      const slope = dx.map((h, i) => h > 0 ? (p[i + 1][1] - p[i][1]) / h : 0);
      const tangent = p.map((_, i) => {
        if (i === 0) return slope[0];
        if (i === p.length - 1) return slope.at(-1);
        const a = slope[i - 1], b = slope[i];
        if (!a || !b || Math.sign(a) !== Math.sign(b)) return 0;
        const w1 = 2 * dx[i] + dx[i - 1], w2 = dx[i] + 2 * dx[i - 1];
        return (w1 + w2) / (w1 / a + w2 / b);
      });
      const clamp = (v, a, b) => Math.min(Math.max(a, b), Math.max(Math.min(a, b), v));
      let d = 'M' + xy(...p[0]);
      for (let i = 0; i < p.length - 1; i++) {
        const [x0, y0] = p[i], [x1, y1] = p[i + 1], h = dx[i] / 3;
        d += ' C' + xy(x0 + h, clamp(y0 + h * tangent[i], y0, y1)) +
          ' ' + xy(x1 - h, clamp(y1 - h * tangent[i + 1], y0, y1)) + ' ' + xy(x1, y1);
      }
      paths.push(d);
    }
    return { d: paths.join(' '), dots };
  }
  return { lastFact, curve };
});
