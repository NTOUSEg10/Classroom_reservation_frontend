// Splits mixed Latin/CJK labels so each run can use its own face and tracking.
export type Run = { text: string; cjk: boolean };

const CJK = /[⺀-鿿豈-﫿＀-￯・]/;

export function scriptRuns(text: string): Run[] {
  const runs: Run[] = [];
  for (const char of text) {
    const cjk = CJK.test(char);
    const last = runs.at(-1);
    if (last && last.cjk === cjk) last.text += char;
    else runs.push({ text: char, cjk });
  }
  return runs;
}
