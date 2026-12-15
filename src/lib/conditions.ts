type Question = { dimension: string; enabled: boolean; showIfDimension: string; showIfValue: string };

export type Condition = { parent: string; values: string[] };

/** Which dimensions only apply to some answers of another one, e.g. technique only to makeup. */
export function conditions(questions: Question[]) {
  const map = new Map<string, Condition>();
  for (const q of questions) {
    const values = q.showIfValue.split(",").map((v) => v.trim()).filter(Boolean);
    if (q.enabled && q.dimension && q.showIfDimension && values.length) map.set(q.dimension, { parent: q.showIfDimension, values });
  }
  return map;
}
