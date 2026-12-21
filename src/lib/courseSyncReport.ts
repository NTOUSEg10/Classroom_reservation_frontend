export type CourseSyncResult = {
  term: string;
  slots: number;
  added: number;
  removed: number;
  unchanged: number;
  unmatched_rooms: number;
  unmatched_codes: { code: string; slots: number }[];
  skipped: number;
  conflicts: number;
};

// Codes listed by name before the rest are only counted.
export const LISTED_CODES = 30;

/** What a course sync did, as the line shown under the admin toolbar. */
export function courseSyncReport(result: CourseSyncResult) {
  const term = `${Number(result.term.slice(0, 3))} 學年　${result.term.at(-1)} 學期`;
  const changes =
    result.added || result.removed
      ? `新增 ${result.added} 筆、移除 ${result.removed} 筆、不變 ${result.unchanged} 筆。`
      : "與上次同步相同，沒有異動。";
  const codes = result.unmatched_codes.slice(0, LISTED_CODES);
  const more = result.unmatched_rooms - codes.length;
  const unmatched = result.unmatched_rooms
    ? `課表上有 ${result.unmatched_rooms} 個教室代碼不在教室清單裡：${codes
        .map((item) => `${item.code}（${item.slots} 節）`)
        .join(
          "、",
        )}${more > 0 ? `，另有 ${more} 個` : ""}。這些課不會擋任何教室的借用；若其中有清單裡的教室只是代碼寫法不同，請把代碼改成一致，否則那間教室上課時也能被借走。`
    : "";
  return [
    `${term}已同步 ${result.slots} 筆節次：${changes}`,
    unmatched,
    result.skipped
      ? `有 ${result.skipped} 筆原始資料缺少可用的教室或節次。`
      : "",
    result.conflicts
      ? `有 ${result.conflicts} 筆現有借用與課表重疊，請到管理台查看。`
      : "",
  ].join("");
}
