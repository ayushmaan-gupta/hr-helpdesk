export type Role = 'Requester' | 'Assignee' | 'Admin' | 'HR Manager';
export type Priority = 'Critical' | 'High' | 'Medium' | 'Low';
export type RequestStatus = 'New' | 'InProgress' | 'Blocked' | 'WaitingForApproval' | 'Resolved' | 'Reopened';
export type ApprovalStatus = 'Pending' | 'Approved' | 'Rejected';
export type FormType = 'Generic' | 'EmploymentLetter' | 'RecordUpdate' | 'AttendanceCorrection' | 'Grievance';

export interface UserProfile { id: string; fullName: string; email: string; role: Role; department?: string | null; }
export interface AuthResponse { token: string; expiresAtUtc: string; user: UserProfile; landingPath: string; }

export interface Paged<T> { items: T[]; total: number; page: number; pageSize: number; totalPages: number; }

export interface SubCategory {
  id: string; categoryId: string; categoryName: string; name: string; description: string;
  defaultPriority: Priority; requiresApproval: boolean; isConfidential: boolean; requiresAttachment: boolean;
  slaWorkingDays: number; formType: FormType; isActive: boolean;
}
export type SaveSubCategory = Omit<SubCategory, 'id' | 'categoryId' | 'categoryName' | 'isActive'>;

export interface RequestListItem {
  id: string; referenceNumber: string; title: string; subCategoryId: string; subCategoryName: string;
  status: RequestStatus; priority: Priority; requesterId: string; requesterName: string;
  assigneeId?: string | null; assigneeName?: string | null; isConfidential: boolean;
  dueAtUtc?: string | null; isOverdue: boolean; workingDaysLeft?: number | null;
  createdAtUtc: string; updatedAtUtc?: string | null; approvalStatus?: ApprovalStatus | null;
}

export interface Comment { id: string; authorId: string; authorName: string; authorRole: string; content: string; isInternal: boolean; createdAtUtc: string; }
export interface Attachment { id: string; fileName: string; contentType: string; sizeBytes: number; isOutput: boolean; uploadedById: string; uploadedByName: string; createdAtUtc: string; }
export interface StatusHistory { id: string; previousStatus: RequestStatus; newStatus: RequestStatus; changedById: string; changedByName: string; reason?: string | null; createdAtUtc: string; }
export interface PriorityHistory { id: string; previousPriority: Priority; newPriority: Priority; changedById: string; changedByName: string; reason: string; createdAtUtc: string; }
export interface AssignmentHistory { id: string; previousAssigneeName?: string | null; newAssigneeName: string; assignedByName: string; reason?: string | null; isAutomatic: boolean; createdAtUtc: string; }
export interface ApprovalInfo { status: ApprovalStatus; requestedByName: string; reviewedByName?: string | null; decisionComment?: string | null; reviewedAtUtc?: string | null; }

export interface Permissions {
  nextStatuses: RequestStatus[]; canReopen: boolean; canChangePriority: boolean; canAssign: boolean; canComment: boolean;
  canAddInternalNote: boolean; canUploadSupporting: boolean; canUploadOutput: boolean; canDecideApproval: boolean; canGenerateAiDraft: boolean;
}

export interface RequestDetail {
  summary: RequestListItem; description: string; formType: FormType; requiresApproval: boolean; requiresAttachment: boolean;
  details: Record<string, string>; resolvedAtUtc?: string | null; approval?: ApprovalInfo | null; permissions: Permissions;
  comments: Comment[]; attachments: Attachment[]; statusHistory: StatusHistory[]; priorityHistory: PriorityHistory[]; assignmentHistory: AssignmentHistory[];
}

export interface RequestQuery {
  status?: RequestStatus | ''; subCategoryId?: string; priority?: Priority | ''; from?: string; to?: string; search?: string;
  assigneeId?: string; unassigned?: boolean; overdue?: boolean; waitingApproval?: boolean;
  unresolved?: boolean;
  highPriority?: boolean;
  sortBy?: string; sortDir?: 'asc' | 'desc'; page?: number; pageSize?: number;
}

export interface ManagedUser {
  id: string; fullName: string; email: string; role: Role; department?: string | null; isActive: boolean; isAvailable: boolean;
  isLockedOut: boolean; reportingManagerId?: string | null; reportingManagerName?: string | null; subCategoryIds: string[]; createdAtUtc: string;
}
export interface UserLookup { id: string; fullName: string; role: Role; }

export interface CountItem { label: string; count: number; }
export interface AssigneeLoad { userId: string; name: string; isAvailable: boolean; open: number; resolved: number; overdue: number; }
export interface TrendPoint { date: string; created: number; resolved: number; }
export interface AdminDashboard {
  total: number; unassigned: number; waitingApproval: number; overdue: number; unresolved: number; resolved: number;
  byStatus: CountItem[]; byPriority: CountItem[]; bySubCategory: CountItem[]; byAssignee: AssigneeLoad[]; trend: TrendPoint[];
}
export interface MyDashboard { role: Role; open: number; waitingApproval: number; blocked: number; overdue: number; resolved: number; highPriority: number; }
export interface ActivityItem { kind: 'status' | 'priority' | 'assignment'; at: string; actorName: string; requestId: string; referenceNumber: string; summary: string; }
export interface AiDraft { text: string; source: 'ai' | 'template'; message?: string | null; }

export interface ApiError { status: number; code: string; message: string; errors?: Record<string, string[]>; traceId?: string; }
