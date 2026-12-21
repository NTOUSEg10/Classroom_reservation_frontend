export type Status =
  | "pending"
  | "approved"
  | "rejected"
  | "checked_out"
  | "completed"
  | "cancelled";
export interface Room {
  id: string;
  code: string;
  name: string;
  building: string;
  floor: string | number;
  /** null: the school has not provided it yet. */
  capacity: number | null;
  equipment: string[];
  latitude?: number;
  longitude?: number;
  location_text: string;
  location_verified: boolean;
  active: boolean;
  available?: boolean;
}
export interface Profile {
  id: string;
  name: string;
  email: string;
  phone: string;
  department: string;
  study_program?: string | null;
  study_year?: number | null;
  class_name?: string | null;
  institutional_id: string;
  role: "borrower" | "admin";
  verified: boolean;
  suspended: boolean;
  /** Admin user list only: open violation points. */
  violation_points?: number;
}
export interface AcademicAffiliation {
  department: string;
  program: string;
  year: number | null;
  class_name: string | null;
}
export interface AuthIdentity {
  email: string;
  onboarding_required: boolean;
  profile?: Profile | null;
}
export interface Eligibility {
  eligible: boolean;
  verified: boolean;
  suspended: boolean;
  violation_points: number;
  reason?: string;
}
export interface Reservation {
  id: string;
  user_id: string;
  room_id: string;
  room_name?: string;
  user_name?: string;
  starts_at: string;
  ends_at: string;
  purpose: string;
  attendees: number;
  mode: string;
  status: Status;
  decision_reason?: string;
  key_handed_at?: string;
  key_returned_at?: string;
  created_at: string;
  /** Admins, pending only: starts before the next working day ends. */
  urgent?: boolean;
  /** Admins, pending only: same-room bookings overlapping it, oldest first. */
  conflicts?: Conflict[];
}
/** A booking that overlaps a pending request. */
export interface Conflict {
  id: string;
  status: Status;
  user_name?: string;
  starts_at: string;
  ends_at: string;
  created_at: string;
  purpose?: string;
  attendees?: number;
}
export interface Notice {
  id: string;
  title: string;
  body: string;
  read_at?: string;
  created_at: string;
  reservation_id?: string;
  /** The booking is the reader's own (null without a booking). */
  own_reservation?: boolean | null;
}
export interface Violation {
  id: string;
  user_id: string;
  user_name?: string;
  institutional_id?: string;
  reservation_id?: string;
  points: number;
  reason: string;
  resolved: boolean;
  created_at: string;
}
export interface Collection<T> {
  items: T[];
  total?: number;
}

export interface CourseBlock {
  starts_at: string;
  ends_at: string;
  title: string;
}

export interface RoomClosureBlock {
  id: string;
  starts_at: string;
  ends_at: string;
  reason: string;
}

export type RoomClosureRoom = Pick<
  Room,
  "id" | "building" | "name" | "code" | "active"
> & { released_at: string | null };

export type RoomClosure = RoomClosureBlock & {
  rooms: RoomClosureRoom[];
  cancelled_count: number;
  /** How the rooms were chosen; null on batches from before it was kept. */
  scope: "all" | "building" | "rooms" | null;
  scope_building: string | null;
};

export type RoomSchedule = Collection<Reservation> & {
  courses?: CourseBlock[];
  closures?: RoomClosureBlock[];
};
export const statusLabels: Record<Status, string> = {
  pending: "申請中",
  approved: "已核准",
  rejected: "已拒絕",
  checked_out: "已交付鑰匙",
  completed: "已歸還",
  cancelled: "已取消",
};
