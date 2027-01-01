export type Space = { id: number; name: string; description?: string | null; creatorId: number };

export type SpaceMemberRole = "admin" | "member" | "viewer";

export type SpaceMember = {
    spaceId: number;
    userId: number;
    email: string;
    displayName: string;
    role: SpaceMemberRole;
};

export type Project = {
    id: number;
    spaceId: number;
    name: string;
    emoji?: string | null;
    description?: string | null;
};

export type TaskStatus = "Todo" | "In Progress" | "Done";
export type TaskPriority = "low" | "normal" | "high" | "urgent";
export type ViewMode = "home" | "my-tasks" | "inbox" | "reporting" | "calendar";
export type DueState = "overdue" | "soon" | "later" | "none";
export type TaskStatusFilter = "all" | TaskStatus;
export type TaskAssigneeFilter = "all" | "me" | "assigned" | "unassigned";
export type TaskDueFilter = "all" | DueState;
export type TaskPriorityFilter = "all" | TaskPriority;
export type TaskSort = "default" | "newest" | "title" | "due" | "priority";
export type TaskFilters = {
    status: TaskStatusFilter;
    assignee: TaskAssigneeFilter;
    due: TaskDueFilter;
    priority: TaskPriorityFilter;
    sort: TaskSort;
};
export type UiIconName = "board" | "home" | "tasks" | "inbox" | "report" | "plus" | "calendar";

export type Task = {
    id: number;
    title: string;
    projectId: number;
    status: TaskStatus;
    priority?: TaskPriority;
    due?: string | null;
    assignee?: string | null;
    assigneeId?: number | null;
    description?: string | null;
    creatorId: number;
    createdAt?: string;
    updatedAt?: string;
};

export type ApiSpace = { id: number; name: string; description?: string | null; creator_id: number };

export type ApiSpaceMember = {
    space_id: number;
    user_id: number;
    email: string;
    display_name: string;
    role: SpaceMemberRole;
};

export type ApiProject = {
    id: number;
    space_id: number;
    name: string;
    emoji?: string | null;
    description?: string | null;
};

export type ApiTask = {
    id: number;
    title: string;
    project_id: number;
    status: TaskStatus;
    priority?: TaskPriority;
    due?: string | null;
    assignee?: string | null;
    assignee_id?: number | null;
    description?: string | null;
    creator_id: number;
    created_at: string;
    updated_at: string;
};

export type TaskForm = {
    title: string;
    status: TaskStatus;
    priority: TaskPriority;
    assignee: string;
    assigneeId: number | null;
    due: string;
    description: string;
};

export type CollaborationUser = { id: number; display_name: string };

export type TaskComment = {
    id: number;
    task_id: number;
    content: string;
    author: CollaborationUser;
    created_at: string;
    updated_at: string;
};

export type TaskActivity = {
    id: number;
    task_id: number;
    actor: CollaborationUser;
    action: "created" | "updated";
    field?: string | null;
    old_value?: string | null;
    new_value?: string | null;
    created_at: string;
};

export type TaskTimeline = { comments: TaskComment[]; activities: TaskActivity[]; comment_next_cursor?: number | null };
export type TaskCommentPage = { items: TaskComment[]; next_cursor?: number | null };

export type TaskAttachment = {
    id: number;
    task_id: number;
    original_name: string;
    content_type: string;
    size: number;
    uploader: CollaborationUser;
    created_at: string;
};

export type TaskChecklistItem = {
    id: number;
    task_id: number;
    title: string;
    is_completed: boolean;
    position: number;
    created_at: string;
    updated_at: string;
};

export type Notification = {
    id: number;
    task_id: number;
    project_id: number;
    space_id: number;
    kind: "assigned" | "commented" | "mentioned";
    message: string;
    actor: CollaborationUser;
    read_at?: string | null;
    created_at: string;
};

export type NotificationPage = { items: Notification[]; unread_count: number };

export type ProjectForm = { name: string; emoji: string; description: string };
export type SpaceForm = { name: string; description: string };
export type MemberForm = { email: string; role: SpaceMemberRole };

export type ProjectReport = Project & {
    taskCount: number;
    todoCount: number;
    inProgressCount: number;
    doneCount: number;
    dueRiskCount: number;
    completionRate: number;
};
