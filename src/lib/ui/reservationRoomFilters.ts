export type ReservationRoomFilters = { building: string; roomQuery: string };

const storageKey = "admin-reservation-room-filters";
const statusKey = "admin-reservation-status-filters";

export const keyStateOptions = [
  { value: "", label: "所有狀態" },
  { value: "awaiting_pickup", label: "待交付" },
  { value: "unreturned", label: "未歸還" },
  { value: "overdue", label: "逾時未還" },
];

export const reviewCheckOptions = [
  { value: "", label: "全部" },
  { value: "clear", label: "無衝突" },
  { value: "overlap", label: "有重疊" },
];

type ReservationStatusFilters = {
  reviewCheck: string;
  recordStatus: string;
  keyState: string;
  keyScope: "today" | "all";
};

export function savedReservationStatusFilters(): ReservationStatusFilters {
  const defaults: ReservationStatusFilters = {
    reviewCheck: "",
    recordStatus: "",
    keyState: "",
    keyScope: "today",
  };
  try {
    const saved = JSON.parse(localStorage.getItem(statusKey) ?? "{}");
    const status = [
      "pending",
      "approved",
      "checked_out",
      "completed",
      "rejected",
      "cancelled",
    ];
    return {
      reviewCheck: reviewCheckOptions.some(
        (option) => option.value === saved.reviewCheck,
      )
        ? saved.reviewCheck
        : "",
      recordStatus: status.includes(saved.recordStatus)
        ? saved.recordStatus
        : "",
      keyState: keyStateOptions.some(
        (option) => option.value === saved.keyState,
      )
        ? saved.keyState
        : "",
      keyScope: saved.keyScope === "all" ? "all" : "today",
    };
  } catch {
    return defaults;
  }
}

export function saveReservationStatusFilters(
  filters: ReservationStatusFilters,
) {
  try {
    localStorage.setItem(statusKey, JSON.stringify(filters));
  } catch {
    // The active view still works when browser storage is unavailable.
  }
}

export function savedReservationRoomFilters(): ReservationRoomFilters {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    return {
      building: typeof saved.building === "string" ? saved.building : "",
      roomQuery: typeof saved.roomQuery === "string" ? saved.roomQuery : "",
    };
  } catch {
    return { building: "", roomQuery: "" };
  }
}

export function saveReservationRoomFilters(filters: ReservationRoomFilters) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(filters));
  } catch {
    // The applied filters still work if storage is unavailable.
  }
}

export function addReservationRoomFilters(
  params: URLSearchParams,
  filters: ReservationRoomFilters,
) {
  if (filters.building) params.set("building", filters.building);
  if (filters.roomQuery) params.set("room_q", filters.roomQuery);
  return params;
}

export function addPendingReview(params: URLSearchParams, reviewCheck: string) {
  params.set("status", "pending");
  if (reviewCheck) params.set("review_check", reviewCheck);
  return params;
}
