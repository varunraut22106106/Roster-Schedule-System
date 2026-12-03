export type UserRole = 'operations_manager' | 'pod_lead' | 'employee';

export interface CurrentUser {
  userId: string;
  employeeId?: string;
  email: string;
  fullName: string;
  role: UserRole;
  podId?: string;
  podName?: string;
}

export type ConflictStatus = 'open' | 'resolved' | 'ignored';
export type ConflictType =
  | 'coverage_gap'
  | 'overlapping_shift'
  | 'workload_limit'
  | 'unavailability'
  | 'other';

export interface RosterConflict {
  conflict_id: string;
  generation_id: string;
  conflict_type: ConflictType;
  status: ConflictStatus;
  employee_id: string | null;
  process_id: string | null;
  conflict_date: string | null;
  description: string;
  resolution_notes: string | null;
  created_at: string;
}

export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface LeaveItem {
  leave_id: string;
  employee_id: string;
  employee_name?: string;
  start_date: string;
  end_date: string;
  reason: string | null;
  status: LeaveStatus;
  created_at: string;
}

export interface NotificationItem {
  user_notification_id: string;
  notification_id: string;
  employee_id: string;
  title: string;
  message: string;
  notification_type:
    | 'roster_published'
    | 'roster_updated'
    | 'leave_update'
    | 'comp_off_update'
    | 'general';
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}