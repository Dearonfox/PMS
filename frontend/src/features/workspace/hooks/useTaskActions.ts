import { useRef, useState } from "react";
import type { Dispatch, DragEvent, FormEvent, SetStateAction } from "react";

import type { AuthUser } from "../../../App";
import { apiRequest } from "../../../api/client";
import { showToast } from "../../../lib/toast";
import type { ApiTask, Project, Task, TaskForm, TaskStatus } from "../types";
import { emptyTaskForm, formFromTask, mapTask } from "../utils";

type Params = {
    user: AuthUser | null;
    activeProject: Project | null;
    canWriteTasks: boolean;
    tasks: Task[];
    setTasks: Dispatch<SetStateAction<Task[]>>;
    setSelectedTaskId: Dispatch<SetStateAction<number | null>>;
    requireAuth: (action: () => void) => void;
};

export default function useTaskActions({ user, activeProject, canWriteTasks, tasks, setTasks, setSelectedTaskId, requireAuth }: Params) {
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [createError, setCreateError] = useState<string | null>(null);
    const [isCreating, setIsCreating] = useState(false);
    const [form, setForm] = useState<TaskForm>(emptyTaskForm("Todo"));
    const [editingTask, setEditingTask] = useState<Task | null>(null);
    const [editForm, setEditForm] = useState<TaskForm>(emptyTaskForm("Todo"));
    const [editError, setEditError] = useState<string | null>(null);
    const [isUpdating, setIsUpdating] = useState(false);
    const [deleteConfirmTask, setDeleteConfirmTask] = useState<Task | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deletingTaskId, setDeletingTaskId] = useState<number | null>(null);
    const [draggingTaskId, setDraggingTaskId] = useState<number | null>(null);
    const [dropTargetStatus, setDropTargetStatus] = useState<TaskStatus | null>(null);
    const [statusChangeError, setStatusChangeError] = useState<string | null>(null);
    const pendingStatusUpdates = useRef(new Set<number>());

    const resolveAssigneeId = (assignee: string) => {
        if (!user) return null;
        const normalized = assignee.trim().toLowerCase();
        if (!normalized) return null;
        return normalized === user.display_name.trim().toLowerCase() || normalized === user.email.trim().toLowerCase() ? user.id : null;
    };

    const openCreateModal = (status: TaskStatus = "Todo") => {
        if (!activeProject) return;
        setForm(emptyTaskForm(status));
        setCreateError(null);
        setIsCreateOpen(true);
    };
    const closeCreateModal = () => {
        if (isCreating) return;
        setIsCreateOpen(false);
        setCreateError(null);
    };
    const openEditModal = (task: Task) => {
        setEditingTask(task);
        setEditForm(formFromTask(task));
        setEditError(null);
    };
    const closeEditModal = () => {
        if (isUpdating) return;
        setEditingTask(null);
        setEditError(null);
    };
    const closeDeleteModal = () => {
        if (deletingTaskId !== null) return;
        setDeleteConfirmTask(null);
        setDeleteError(null);
    };

    const handleCreateTask = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!activeProject) return setCreateError("작업을 만들 프로젝트를 먼저 선택해주세요.");
        if (!form.title.trim()) return setCreateError("작업 제목을 입력해주세요.");
        setIsCreating(true);
        setCreateError(null);
        try {
            const response = await apiRequest<ApiTask>("/tasks", {
                method: "POST", body: JSON.stringify({
                    title: form.title.trim(), project_id: activeProject.id, status: form.status,
                    priority: form.priority,
                    assignee: form.assignee.trim() || null, assignee_id: resolveAssigneeId(form.assignee),
                    due: form.due.trim() || null, description: form.description.trim() || null,
                }),
            });
            const created = mapTask(response);
            setTasks((current) => [...current, created]);
            setIsCreateOpen(false);
            setForm(emptyTaskForm("Todo"));
            showToast("작업을 만들었습니다.");
        } catch (error) {
            console.error(error);
            setCreateError("작업을 만들 수 없습니다. 백엔드 서버를 확인한 뒤 다시 시도해주세요.");
        } finally { setIsCreating(false); }
    };

    const handleUpdateTask = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!editingTask) return;
        if (!editForm.title.trim()) return setEditError("작업 제목을 입력해주세요.");
        setIsUpdating(true);
        setEditError(null);
        try {
            const response = await apiRequest<ApiTask>(`/tasks/${editingTask.id}`, {
                method: "PATCH", body: JSON.stringify({
                    title: editForm.title.trim(), project_id: editingTask.projectId, status: editForm.status,
                    priority: editForm.priority,
                    assignee: editForm.assignee.trim() || null, assignee_id: resolveAssigneeId(editForm.assignee),
                    due: editForm.due.trim() || null, description: editForm.description.trim() || null,
                }),
            });
            const updated = mapTask(response);
            setTasks((current) => current.map((task) => task.id === updated.id ? updated : task));
            setEditingTask(null);
            showToast("작업을 수정했습니다.");
        } catch (error) {
            console.error(error);
            setEditError("작업을 수정할 수 없습니다. 백엔드 서버를 확인한 뒤 다시 시도해주세요.");
        } finally { setIsUpdating(false); }
    };

    const handleTaskDragStart = (event: DragEvent<HTMLElement>, task: Task) => {
        if (!user || !canWriteTasks) return event.preventDefault();
        setDraggingTaskId(task.id);
        setStatusChangeError(null);
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", String(task.id));
    };
    const handleColumnDragOver = (event: DragEvent<HTMLDivElement>, status: TaskStatus) => {
        if (draggingTaskId === null || !canWriteTasks) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setDropTargetStatus(status);
    };
    const handleTaskDragEnd = () => { setDraggingTaskId(null); setDropTargetStatus(null); };
    const handleTaskStatusChange = async (task: Task, nextStatus: TaskStatus) => {
        if (!canWriteTasks) return setStatusChangeError("이 스페이스에서 작업을 수정할 권한이 없습니다.");
        if (task.status === nextStatus) return;
        if (!user) return requireAuth(() => undefined);
        if (pendingStatusUpdates.current.has(task.id)) return;
        pendingStatusUpdates.current.add(task.id);
        setStatusChangeError(null);
        setTasks((current) => current.map((item) => item.id === task.id ? { ...item, status: nextStatus } : item));
        try {
            const response = await apiRequest<ApiTask>(`/tasks/${task.id}`, {
                method: "PATCH", body: JSON.stringify({ status: nextStatus }),
            });
            setTasks((current) => current.map((item) => item.id === task.id && item.status === nextStatus
                ? { ...item, status: response.status } : item));
            showToast("작업 상태를 변경했습니다.");
        } catch (error) {
            console.error(error);
            setTasks((current) => current.map((item) => item.id === task.id && item.status === nextStatus
                ? { ...item, status: task.status } : item));
            setStatusChangeError("작업 상태를 변경할 수 없습니다. 백엔드 서버를 확인한 뒤 다시 시도해주세요.");
            showToast("작업 상태 변경을 되돌렸습니다.", "error");
        } finally {
            pendingStatusUpdates.current.delete(task.id);
        }
    };
    const handleTaskDrop = async (event: DragEvent<HTMLDivElement>, nextStatus: TaskStatus) => {
        event.preventDefault();
        const taskId = Number(event.dataTransfer.getData("text/plain") || draggingTaskId);
        const task = tasks.find((item) => item.id === taskId);
        handleTaskDragEnd();
        if (!task) return;
        await handleTaskStatusChange(task, nextStatus);
    };

    const handleDeleteTask = async () => {
        if (!deleteConfirmTask) return;
        const task = deleteConfirmTask;
        const previousIndex = tasks.findIndex((item) => item.id === task.id);
        setDeletingTaskId(task.id);
        setDeleteError(null);
        setTasks((current) => current.filter((item) => item.id !== task.id));
        try {
            await apiRequest(`/tasks/${task.id}`, { method: "DELETE" });
            setSelectedTaskId((current) => current === task.id ? null : current);
            setDeleteConfirmTask(null);
            showToast("작업을 삭제했습니다.");
        } catch (error) {
            console.error(error);
            setTasks((current) => {
                if (current.some((item) => item.id === task.id)) return current;
                const next = [...current];
                next.splice(Math.max(previousIndex, 0), 0, task);
                return next;
            });
            setDeleteError("작업을 삭제할 수 없습니다. 백엔드 서버를 확인한 뒤 다시 시도해주세요.");
            showToast("작업 삭제를 되돌렸습니다.", "error");
        } finally { setDeletingTaskId(null); }
    };

    return {
        isCreateOpen, createError, isCreating, form, setForm, editingTask, editForm, setEditForm,
        editError, isUpdating, deleteConfirmTask, setDeleteConfirmTask, deleteError, setDeleteError, deletingTaskId,
        draggingTaskId, dropTargetStatus, statusChangeError,
        openCreateModal, closeCreateModal, openEditModal, closeEditModal, closeDeleteModal,
        handleCreateTask, handleUpdateTask, handleTaskDragStart, handleColumnDragOver,
        handleTaskDrop, handleTaskStatusChange, handleTaskDragEnd, handleDeleteTask,
    };
}
