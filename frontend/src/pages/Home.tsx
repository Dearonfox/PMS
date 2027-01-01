import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";

import type { AuthUser } from "../App";
import { ACCESS_TOKEN_KEY } from "../api/client";
import { showToast } from "../lib/toast";
import InboxView from "../features/workspace/components/InboxView";
import DeleteConfirmModal from "../features/workspace/components/DeleteConfirmModal";
import MembersModal from "../features/workspace/components/MembersModal";
import ProjectFormModal from "../features/workspace/components/ProjectFormModal";
import ReportingView from "../features/workspace/components/ReportingView";
import SpaceFormModal from "../features/workspace/components/SpaceFormModal";
import useWorkspaceData from "../features/workspace/hooks/useWorkspaceData";
import useTaskActions from "../features/workspace/hooks/useTaskActions";
import useWorkspaceCrud from "../features/workspace/hooks/useWorkspaceCrud";
import useWorkspaceView from "../features/workspace/hooks/useWorkspaceView";
import TaskFormModal from "../features/workspace/components/TaskFormModal";
import TaskCollaboration from "../features/workspace/components/TaskCollaboration";
import TaskFilterBar from "../features/workspace/components/TaskFilterBar";
import TaskListView from "../features/workspace/components/TaskListView";
import NotificationCenter from "../features/workspace/components/NotificationCenter";
import CalendarView from "../features/workspace/components/CalendarView";
import TaskAttachments from "../features/workspace/components/TaskAttachments";
import TaskChecklist from "../features/workspace/components/TaskChecklist";
import UiIcon from "../features/workspace/components/UiIcon";
import BoardSkeleton from "../features/workspace/components/BoardSkeleton";
import { priorityLabels, statusLabels, taskStatuses as columns } from "../features/workspace/constants";
import type { Notification, Task, TaskFilters, ViewMode } from "../features/workspace/types";
import { getDueState, parseDueDate } from "../features/workspace/utils";
import "./Home.css";

type Props = {
    user: AuthUser | null;
    onLogout: () => void;
};

const allowedStatusFilters = new Set(["all", "Todo", "In Progress", "Done"]);
const allowedAssigneeFilters = new Set(["all", "me", "assigned", "unassigned"]);
const allowedDueFilters = new Set(["all", "overdue", "soon", "later", "none"]);
const allowedPriorityFilters = new Set(["all", "low", "normal", "high", "urgent"]);
const allowedSorts = new Set(["default", "newest", "title", "due", "priority"]);
const FAVORITES_KEY = "pms.project-favorites";

function loadProjectFavorites(): Record<string, number[]> {
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? "{}");
        if (typeof saved !== "object" || saved === null || Array.isArray(saved)) return {};
        return Object.fromEntries(Object.entries(saved).filter(([, ids]) =>
            Array.isArray(ids) && ids.every((id) => Number.isSafeInteger(id) && id > 0)));
    } catch {
        return {};
    }
}

export default function Home({ user, onLogout }: Props) {
    const nav = useNavigate();
    const location = useLocation();
    const [searchParams, setSearchParams] = useSearchParams();

    const {
        spaces, setSpaces, projects, setProjects, tasks, setTasks, spaceMembers, setSpaceMembers,
        activeSpaceId, setActiveSpaceId, activeProjectId, setActiveProjectId,
        loading, loadError, membersLoading, setMembersLoading, membersError, setMembersError,
    } = useWorkspaceData(user);
    const [viewMode, setViewMode] = useState<ViewMode>("home");
    const [favorites, setFavorites] = useState(loadProjectFavorites);
    const favoriteIds = new Set(user ? favorites[String(user.id)] : []);
    const orderedProjects = [...projects].sort((a, b) =>
        Number(favoriteIds.has(b.id)) - Number(favoriteIds.has(a.id)));

    const toggleFavorite = (projectId: number) => {
        if (!user) return;
        const ids = new Set(favoriteIds);
        if (ids.has(projectId)) ids.delete(projectId);
        else ids.add(projectId);
        const next = { ...favorites, [user.id]: [...ids] };
        setFavorites(next);
        try {
            localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
        } catch {
            showToast("이 브라우저에 즐겨찾기를 저장하지 못했습니다.", "error");
        }
    };
    const showProjectList = viewMode === "home" && searchParams.get("layout") === "list";
    const query = searchParams.get("q") ?? "";
    const filters: TaskFilters = {
        status: (allowedStatusFilters.has(searchParams.get("status") ?? "") ? searchParams.get("status") : "all") as TaskFilters["status"],
        assignee: (allowedAssigneeFilters.has(searchParams.get("assignee") ?? "") ? searchParams.get("assignee") : "all") as TaskFilters["assignee"],
        due: (allowedDueFilters.has(searchParams.get("due") ?? "") ? searchParams.get("due") : "all") as TaskFilters["due"],
        priority: (allowedPriorityFilters.has(searchParams.get("priority") ?? "") ? searchParams.get("priority") : "all") as TaskFilters["priority"],
        sort: (allowedSorts.has(searchParams.get("sort") ?? "") ? searchParams.get("sort") : "default") as TaskFilters["sort"],
    };
    const updateSearchParams = (values: Partial<Record<"q" | "layout" | keyof TaskFilters, string>>) => {
        setSearchParams((current) => {
            const next = new URLSearchParams(current);
            Object.entries(values).forEach(([key, value]) => {
                if (!value || value === "all" || value === "default") next.delete(key);
                else next.set(key, value);
            });
            return next;
        }, { replace: true });
    };
    const setProjectLayout = (layout: "board" | "list") =>
        updateSearchParams({ layout: layout === "list" ? "list" : "default" });
    const setQuery = (value: string) => updateSearchParams({ q: value });
    const setFilters = (next: TaskFilters) => updateSearchParams(next);
    const resetFilters = () => {
        const next = new URLSearchParams(searchParams);
        ["q", "status", "assignee", "due", "priority", "sort"].forEach((key) => next.delete(key));
        setSearchParams(next, { replace: true });
    };
    const activeFilterCount = Number(Boolean(query.trim()))
        + Number(filters.status !== "all")
        + Number(filters.assignee !== "all")
        + Number(filters.due !== "all")
        + Number(filters.priority !== "all")
        + Number(filters.sort !== "default");
    const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
    const sharedSpaceId = Number(searchParams.get("space"));
    const sharedTaskId = Number(searchParams.get("task"));
    const sharedLink = searchParams.get("task") === null ? null : `${sharedSpaceId}:${sharedTaskId}`;
    const handledLink = useRef<string | null>(null);

    useEffect(() => {
        if (!sharedLink) {
            handledLink.current = null;
            return;
        }
        if (!user || loading || loadError || handledLink.current === sharedLink) return;
        const unavailable = () => {
            handledLink.current = sharedLink;
            showToast("공유 작업을 열 수 없습니다. 작업과 접근 권한을 확인해주세요.", "error");
        };
        if (!Number.isSafeInteger(sharedTaskId) || sharedTaskId < 1 || !spaces.some((space) => space.id === sharedSpaceId)) {
            unavailable();
            return;
        }
        if (activeSpaceId !== sharedSpaceId) {
            setActiveSpaceId(sharedSpaceId);
            return;
        }
        const task = tasks.find((item) => item.id === sharedTaskId);
        if (!task || !projects.some((project) => project.id === task.projectId && project.spaceId === sharedSpaceId)) {
            unavailable();
            return;
        }
        handledLink.current = sharedLink;
        // Synchronize the workspace view with the external URL after its task data loads.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setViewMode("home");
        setActiveProjectId(task.projectId);
        setSelectedTaskId(task.id);
    }, [activeSpaceId, loadError, loading, projects, setActiveProjectId, setActiveSpaceId, sharedLink, sharedSpaceId, sharedTaskId, spaces, tasks, user]);

    const {
        activeSpace, activeProject, currentSpaceRoleLabel,
        canManageSpace, canManageProjects, canWriteTasks, selectedTask, selectedTaskProject,
        scopedTasks, visibleTasks, isFiltering, inboxTasks, inboxDueTasks, inboxRecentTasks, inboxDoneTasks,
        getProjectName, reportingTasks, reportingTotalCount,
        reportingDueRiskCount, reportingCompletionRate,
        hasNoSpaces, hasNoProjects, showSearchEmpty, showBoardEmpty,
    } = useWorkspaceView({
        spaces, projects, tasks, spaceMembers, activeSpaceId, activeProjectId, selectedTaskId,
        viewMode, query, filters, user, loading, loadError,
    });

    const {
        isProjectModalOpen, editingProject, projectForm, setProjectForm, projectError, isSavingProject,
        deleteConfirmProject, setDeleteConfirmProject, projectDeleteError, setProjectDeleteError, deletingProjectId,
        isSpaceModalOpen, editingSpace, spaceForm, setSpaceForm, spaceError, isSavingSpace,
        deleteConfirmSpace, setDeleteConfirmSpace, spaceDeleteError, setSpaceDeleteError, deletingSpaceId,
        isMembersModalOpen, memberForm, setMemberForm, isAddingMember, updatingMemberId, removingMemberId,
        openCreateProjectModal, openEditProjectModal, closeProjectModal,
        openCreateSpaceModal, openEditSpaceModal, closeSpaceModal, openMembersModal, closeMembersModal,
        handleSaveProject, handleSaveSpace, handleAddSpaceMember, handleUpdateSpaceMemberRole,
        handleRemoveSpaceMember, closeProjectDeleteModal, closeSpaceDeleteModal, handleDeleteProject, handleDeleteSpace,
    } = useWorkspaceCrud({
        activeSpace, selectedTask, setSpaces, setProjects, setTasks, spaceMembers, setSpaceMembers,
        setActiveSpaceId, setActiveProjectId, setSelectedTaskId, setViewMode,
        membersLoading, setMembersLoading, membersError, setMembersError,
    });

    const requireAuth = (action: () => void) => {
        if (!user) {
            nav("/login", {
                state: {
                    notice: "이 기능을 사용하려면 로그인이 필요합니다.",
                    from: location.pathname + location.search,
                },
            });
            return;
        }
        action();
    };

    const {
        isCreateOpen, createError, isCreating, form, setForm, editingTask, editForm, setEditForm,
        editError, isUpdating, deleteConfirmTask, setDeleteConfirmTask, deleteError, setDeleteError, deletingTaskId,
        draggingTaskId, dropTargetStatus, statusChangeError,
        openCreateModal, closeCreateModal, openEditModal, closeEditModal, closeDeleteModal,
        handleCreateTask, handleUpdateTask, handleTaskDragStart, handleColumnDragOver,
        handleTaskDrop, handleTaskStatusChange, handleTaskDragEnd, handleDeleteTask,
    } = useTaskActions({ user, activeProject, canWriteTasks, tasks, setTasks, setSelectedTaskId, requireAuth });

    const openTaskDetail = (task: Task) => {
        setSelectedTaskId(task.id);
    };

    const closeTaskDetail = () => {
        setSelectedTaskId(null);
    };

    const copyTaskLink = async (task: Task) => {
        const project = projects.find((item) => item.id === task.projectId);
        if (!project) return;
        const url = new URL(location.pathname, window.location.origin);
        url.searchParams.set("space", String(project.spaceId));
        url.searchParams.set("task", String(task.id));
        try {
            await navigator.clipboard.writeText(url.href);
            showToast("작업 링크를 복사했습니다.");
        } catch {
            showToast("작업 링크를 복사하지 못했습니다.", "error");
        }
    };

    const openNotificationTask = (notification: Notification) => {
        setViewMode("home");
        setActiveSpaceId(notification.space_id);
        setActiveProjectId(notification.project_id);
        setSelectedTaskId(notification.task_id);
    };

    return (
        <div className="asanaApp">
            <aside className="asanaSidebar">
                <div className="sbBrand">
                    <div className="sbLogo">PMS</div>
                    <div className="sbSub">팀 작업 관리 보드</div>
                </div>

                <div className="spaceSwitcher">
                    <div className="spaceSwitcherHeader">
                        <span>스페이스</span>
                        <button
                            className="spaceIconBtn"
                            type="button"
                            title="스페이스 추가"
                            onClick={() => requireAuth(openCreateSpaceModal)}
                        >
                            +
                        </button>
                    </div>
                    {spaces.length ? (
                        <>
                            <select
                                className="spaceSelect"
                                value={activeSpace?.id ?? ""}
                                onChange={(event) => {
                                    setActiveSpaceId(Number(event.target.value));
                                    setActiveProjectId(null);
                                    setViewMode("home");
                                }}
                            >
                                {spaces.map((space) => (
                                    <option key={space.id} value={space.id}>
                                        {space.name}
                                    </option>
                                ))}
                            </select>
                            <div className="roleBadge" title="현재 스페이스 역할">
                                {currentSpaceRoleLabel}
                            </div>
                            <div className="spaceActions">
                                {canManageSpace ? (
                                    <>
                                        <button
                                            className="spaceActionBtn"
                                            type="button"
                                            onClick={() => requireAuth(openMembersModal)}
                                            disabled={!activeSpace}
                                        >
                                            멤버
                                        </button>
                                        <button
                                            className="spaceActionBtn"
                                            type="button"
                                            onClick={() => activeSpace && requireAuth(() => openEditSpaceModal(activeSpace))}
                                            disabled={!activeSpace}
                                        >
                                            수정
                                        </button>
                                        <button
                                            className="spaceActionBtn danger"
                                            type="button"
                                            onClick={() =>
                                                activeSpace &&
                                                requireAuth(() => {
                                                    setDeleteConfirmSpace(activeSpace);
                                                    setSpaceDeleteError(null);
                                                })
                                            }
                                            disabled={!activeSpace}
                                        >
                                            삭제
                                        </button>
                                    </>
                                ) : null}
                            </div>
                        </>
                    ) : (
                        <button className="spaceCreateBtn" type="button" onClick={() => requireAuth(openCreateSpaceModal)}>
                            첫 스페이스 만들기
                        </button>
                    )}
                </div>

                <nav className="sbNav">
                    <button className="sbNavItem" onClick={() => nav("/posts")}><UiIcon name="board" />게시판</button>
                    <button
                        className={`sbNavItem ${viewMode === "home" ? "sbNavItemActive" : ""}`}
                        onClick={() => setViewMode("home")}
                    >
                        <UiIcon name="home" />홈
                    </button>
                    <button
                        className={`sbNavItem ${viewMode === "my-tasks" ? "sbNavItemActive" : ""}`}
                        onClick={() => requireAuth(() => setViewMode("my-tasks"))}
                    >
                        <UiIcon name="tasks" />내 작업
                    </button>
                    <button
                        className={`sbNavItem ${viewMode === "inbox" ? "sbNavItemActive" : ""}`}
                        onClick={() => requireAuth(() => setViewMode("inbox"))}
                    >
                        <UiIcon name="inbox" />받은함
                    </button>
                    <button
                        className={`sbNavItem ${viewMode === "calendar" ? "sbNavItemActive" : ""}`}
                        onClick={() => requireAuth(() => setViewMode("calendar"))}
                    >
                        <UiIcon name="calendar" />캘린더
                    </button>
                    <button
                        className={`sbNavItem ${viewMode === "reporting" ? "sbNavItemActive" : ""}`}
                        onClick={() => requireAuth(() => setViewMode("reporting"))}
                    >
                        <UiIcon name="report" />리포트
                    </button>
                </nav>

                <div className="sbSectionHeader">
                    <span className="sbSectionTitle">프로젝트</span>
                    {canManageProjects ? (
                        <button
                            className="sbAddProjectBtn"
                            type="button"
                            title="프로젝트 추가"
                            onClick={() => requireAuth(openCreateProjectModal)}
                            disabled={!activeSpace}
                        >
                            <UiIcon name="plus" />
                        </button>
                    ) : null}
                </div>
                <div className="sbProjects">
                    {orderedProjects.map((project) => (
                        <div key={project.id} className="sbProjectRow">
                            <button
                                className={`sbProjectItem ${project.id === activeProject?.id ? "sbProjectItemActive" : ""}`}
                                onClick={() => {
                                    setViewMode("home");
                                    setActiveProjectId(project.id);
                                }}
                            >
                                <span className="sbEmoji">{project.emoji ?? "[ ]"}</span>
                                <span className="sbProjectName">{project.name}</span>
                            </button>
                            {user && (
                                <button
                                    className="sbFavoriteBtn"
                                    type="button"
                                    aria-label={`${project.name} 즐겨찾기`}
                                    aria-pressed={favoriteIds.has(project.id)}
                                    title={favoriteIds.has(project.id) ? "즐겨찾기 해제" : "즐겨찾기 추가"}
                                    onClick={() => toggleFavorite(project.id)}
                                >
                                    <span aria-hidden="true">{favoriteIds.has(project.id) ? "★" : "☆"}</span>
                                </button>
                            )}
                            {canManageProjects ? (
                                <div className="sbProjectActions">
                                    <button
                                        className="sbProjectActionBtn"
                                        type="button"
                                        title="프로젝트 수정"
                                        onClick={() => requireAuth(() => openEditProjectModal(project))}
                                    >
                                        수정
                                    </button>
                                    <button
                                        className="sbProjectActionBtn danger"
                                        type="button"
                                        title="프로젝트 삭제"
                                        onClick={() =>
                                            requireAuth(() => {
                                                setDeleteConfirmProject(project);
                                                setProjectDeleteError(null);
                                            })
                                        }
                                    >
                                        삭제
                                    </button>
                                </div>
                            ) : null}
                        </div>
                    ))}
                </div>

                <div className="sbFooter">
                    <div className="userChip" title={user?.email ?? ""}>
                        <div className="avatar">
                            {(user?.display_name?.[0] ?? user?.email?.[0] ?? "G").toUpperCase()}
                        </div>
                        <div className="userMeta">
                            <div className="userName">{user?.display_name ?? "게스트"}</div>
                            <div className="userEmail">{user?.email ?? "로그인하면 작업을 만들고 관리할 수 있습니다."}</div>
                        </div>
                    </div>

                    {user ? (
                        <button
                            className="ghostBtn"
                            onClick={() => {
                                window.localStorage.removeItem(ACCESS_TOKEN_KEY);
                                onLogout();
                            }}
                        >
                            로그아웃
                        </button>
                    ) : (
                        <Link className="ghostBtn ghostLink" to="/login" state={{ from: location.pathname + location.search }}>
                            로그인
                        </Link>
                    )}
                </div>
            </aside>

            <main className="asanaMain">
                <header className="topbar">
                    <div className="topLeft">
                        <div className="crumb">
                            <span className="crumbMuted">프로젝트</span>
                            <span className="crumbStrong">
                                {viewMode === "inbox"
                                    ? "받은함"
                                    : viewMode === "calendar"
                                      ? "캘린더"
                                    : viewMode === "reporting"
                                      ? "리포트"
                                      : viewMode === "my-tasks"
                                        ? "내 작업"
                                        : activeProject?.name ?? "선택된 프로젝트 없음"}
                            </span>
                        </div>
                    </div>

                    <div className="topRight">
                        <NotificationCenter user={user} onOpenTask={openNotificationTask} />
                        <div className="searchWrap">
                            <input
                                className="searchInput"
                                placeholder="제목, 설명, 담당자 검색"
                                value={query}
                                onChange={(event) => setQuery(event.target.value)}
                            />
                            {query ? (
                                <button
                                    className="searchClearBtn"
                                    type="button"
                                    onClick={() => setQuery("")}
                                    title="검색어 지우기"
                                >
                                    지우기
                                </button>
                            ) : null}
                        </div>
                        {canWriteTasks ? (
                            <button
                                className="primaryBtn"
                                onClick={() => requireAuth(() => openCreateModal("Todo"))}
                                disabled={!activeProject && viewMode !== "my-tasks"}
                            >
                                <UiIcon name="plus" />새 작업
                            </button>
                        ) : null}
                    </div>
                </header>

                <section className="content">
                    <div className="boardHeader">
                        <h1>
                            {viewMode === "inbox"
                                ? "받은함"
                                : viewMode === "calendar"
                                  ? "캘린더"
                                : viewMode === "reporting"
                                  ? "리포트"
                                  : viewMode === "my-tasks"
                                    ? "내 작업"
                                    : activeProject?.name ?? "프로젝트"}
                        </h1>
                        <p>
                            {viewMode === "inbox"
                                ? "내게 배정된 작업 중 지금 확인할 항목을 모아 보여줍니다."
                                : viewMode === "calendar"
                                  ? "현재 스페이스의 작업을 마감일 기준으로 확인합니다."
                                : viewMode === "reporting"
                                  ? "프로젝트와 작업 진행 상황을 현재 데이터 기준으로 집계합니다."
                                  : viewMode === "my-tasks"
                                    ? "현재 로그인한 계정에 배정된 작업만 모아서 보여줍니다."
                                    : "프로젝트 작업을 보드나 목록으로 확인하세요."}
                        </p>
                        <div className="boardSummary">
                            {viewMode === "inbox"
                                ? `확인할 작업 ${inboxTasks.length}개 · 마감 주의 ${inboxDueTasks.length}개`
                                : viewMode === "calendar"
                                  ? `캘린더 작업 ${visibleTasks.filter((task) => Boolean(parseDueDate(task.due))).length}개 · 전체 ${visibleTasks.length}개`
                                : viewMode === "reporting"
                                  ? `전체 ${reportingTotalCount}개 · 완료율 ${reportingCompletionRate}% · 마감 주의 ${reportingDueRiskCount}개`
                                  : isFiltering
                                    ? `조건 결과 ${visibleTasks.length}개 / 전체 ${scopedTasks.length}개`
                                    : `표시 중인 작업 ${visibleTasks.length}개`}
                        </div>
                    </div>

                    <TaskFilterBar filters={filters} activeCount={activeFilterCount} onChange={setFilters} onReset={resetFilters} />

                    {viewMode === "home" && activeProject ? (
                        <div className="projectViewBar" aria-label="프로젝트 보기">
                            <div className="projectViewTabs">
                                <button className={`projectViewTab ${!showProjectList ? "projectViewTabActive" : ""}`} type="button" aria-pressed={!showProjectList} onClick={() => setProjectLayout("board")}><UiIcon name="board" />보드</button>
                                <button className={`projectViewTab ${showProjectList ? "projectViewTabActive" : ""}`} type="button" aria-pressed={showProjectList} onClick={() => setProjectLayout("list")}>목록</button>
                            </div>
                            <div className="projectViewTools">
                                {!showProjectList && <span>그룹: 상태</span>}
                                {showProjectList && canWriteTasks && visibleTasks.length > 0 && (
                                    <button className="ghostBtn" type="button" onClick={() => requireAuth(() => openCreateModal())}>작업 추가</button>
                                )}
                                <span>{visibleTasks.length}개 작업</span>
                            </div>
                        </div>
                    ) : null}

                    {loading ? <BoardSkeleton /> : null}
                    {loadError ? <div className="errorBanner">{loadError}</div> : null}
                    {statusChangeError ? <div className="errorBanner">{statusChangeError}</div> : null}
                    {hasNoSpaces ? (
                        <div className="workspaceEmptyPanel">
                            <div className="workspaceEmptyCopy">
                                <div className="workspaceEmptyIcon"><UiIcon name="board" /></div>
                                <span className="emptyEyebrow">WORKSPACE SETUP</span>
                                <h2>팀의 첫 작업 공간을 만들어보세요</h2>
                                <p>스페이스 하나에 프로젝트와 작업을 모아두면 팀의 진행 상황을 한곳에서 확인할 수 있습니다.</p>
                                <button className="primaryBtn" type="button" onClick={() => requireAuth(openCreateSpaceModal)}>
                                    <UiIcon name="plus" />스페이스 만들기
                                </button>
                            </div>
                            <div className="workspaceEmptyGuide" aria-label="스페이스 생성 후 가능한 작업">
                                <div className="workspaceGuideHeader"><span>시작 가이드</span><strong>3단계</strong></div>
                                <div className="workspaceGuideStep workspaceGuideStepActive"><span>01</span><div><strong>스페이스 만들기</strong><small>팀과 업무의 기준 공간</small></div></div>
                                <div className="workspaceGuideStep"><span>02</span><div><strong>프로젝트 추가</strong><small>목표와 업무 흐름 정리</small></div></div>
                                <div className="workspaceGuideStep"><span>03</span><div><strong>작업 배정하기</strong><small>담당자와 진행 상태 관리</small></div></div>
                            </div>
                        </div>
                    ) : null}
                    {hasNoProjects ? (
                        <div className="emptyActionPanel">
                            <div>
                                <span className="emptyEyebrow">Start</span>
                                <h2>첫 프로젝트를 만들어보세요</h2>
                                <p>
                                    {activeSpace?.name ?? "현재 스페이스"}에 프로젝트가 생기면 작업 보드, 받은함,
                                    리포트가 같은 데이터로 바로 연결됩니다.
                                </p>
                            </div>
                            {canManageProjects ? (
                                <button className="primaryBtn" type="button" onClick={() => requireAuth(openCreateProjectModal)}>
                                    + 프로젝트 만들기
                                </button>
                            ) : null}
                        </div>
                    ) : null}
                    {showSearchEmpty ? (
                        <div className="emptyActionPanel">
                            <div>
                                <span className="emptyEyebrow">Search</span>
                                <h2>검색 결과가 없습니다</h2>
                                <p>{query.trim() ? `\`${query.trim()}\` 검색어와 선택한 조건에 맞는 작업이 없습니다.` : "선택한 조건에 맞는 작업이 없습니다."}</p>
                            </div>
                            <button className="ghostBtn" type="button" onClick={resetFilters}>
                                조건 초기화
                            </button>
                        </div>
                    ) : null}
                    {showBoardEmpty ? (
                        <div className="emptyActionPanel">
                            <div>
                                <span className="emptyEyebrow">{viewMode === "my-tasks" ? "My Tasks" : "Board"}</span>
                                <h2>{viewMode === "my-tasks" ? "아직 내게 배정된 작업이 없습니다" : "아직 작업이 없습니다"}</h2>
                                <p>
                                    {viewMode === "my-tasks"
                                        ? "작업을 만들고 담당자를 나에게 배정하면 이 화면에서 바로 모아볼 수 있습니다."
                                        : "첫 작업을 만들면 Todo 컬럼에 추가되고, 드래그로 상태를 바꿀 수 있습니다."}
                                </p>
                            </div>
                            {canWriteTasks ? (
                                <button
                                    className="primaryBtn"
                                    type="button"
                                    onClick={() => requireAuth(() => openCreateModal("Todo"))}
                                    disabled={!activeProject}
                                >
                                    + 작업 만들기
                                </button>
                            ) : null}
                        </div>
                    ) : null}

                    {viewMode === "inbox" && !loading && !loadError ? (
                        <InboxView
                            displayName={user?.display_name ?? "사용자"}
                            tasks={inboxTasks}
                            dueTasks={inboxDueTasks}
                            recentTasks={inboxRecentTasks}
                            doneCount={inboxDoneTasks.length}
                            getProjectName={getProjectName}
                            onOpenTask={openTaskDetail}
                        />
                    ) : null}

                    {viewMode === "reporting" && !loading && !loadError ? (
                        <ReportingView
                            isSearching={isFiltering}
                            tasks={reportingTasks}
                            projects={projects}
                        />
                    ) : null}

                    {viewMode === "calendar" && !loading && !loadError && !hasNoSpaces && !hasNoProjects && !showSearchEmpty ? (
                        <CalendarView tasks={visibleTasks} getProjectName={getProjectName} onOpenTask={openTaskDetail} />
                    ) : null}

                    {showProjectList && !loading && !loadError && visibleTasks.length > 0 ? (
                        <TaskListView
                            tasks={visibleTasks}
                            sort={filters.sort}
                            onSortChange={(sort) => setFilters({ ...filters, sort })}
                            onOpenTask={openTaskDetail}
                            onStatusChange={canWriteTasks ? handleTaskStatusChange : undefined}
                            onEditTask={canWriteTasks ? (task) => requireAuth(() => openEditModal(task)) : undefined}
                        />
                    ) : null}

                    {!showProjectList && !loading && !["inbox", "reporting", "calendar"].includes(viewMode) && !hasNoSpaces && !hasNoProjects && !showBoardEmpty ? (
                    <div className="kanban" aria-describedby="kanban-keyboard-help">
                        <p id="kanban-keyboard-help" className="srOnly">
                            작업 카드에서 Enter 또는 Space 키로 상세를 열고, 왼쪽·오른쪽 화살표 키로 상태를 변경할 수 있습니다.
                        </p>
                        {columns.map((column) => (
                            <div
                                key={column}
                                className={`col ${dropTargetStatus === column ? "colDropTarget" : ""}`}
                                onDragOver={(event) => handleColumnDragOver(event, column)}
                                onDrop={(event) => void handleTaskDrop(event, column)}
                            >
                                <div className="colHead">
                                    <span className={`colStatusDot colStatusDot-${column.replace(" ", "-").toLowerCase()}`} />
                                    <span className="colTitle">{statusLabels[column]}</span>
                                    <span className="colCount">
                                        {visibleTasks.filter((task) => task.status === column).length}
                                    </span>
                                </div>

                                <div className="colBody">
                                    {visibleTasks
                                        .filter((task) => task.status === column)
                                        .map((task) => (
                                            <article
                                                key={task.id}
                                                className={`taskCard ${selectedTaskId === task.id ? "taskCardSelected" : ""} ${
                                                    draggingTaskId === task.id ? "taskCardDragging" : ""
                                                }`}
                                                draggable={canWriteTasks}
                                                tabIndex={0}
                                                aria-label={`${task.title}, ${statusLabels[task.status]}, 우선순위 ${priorityLabels[task.priority ?? "normal"]}`}
                                                onDragStart={(event) => handleTaskDragStart(event, task)}
                                                onDragEnd={handleTaskDragEnd}
                                                onClick={() => openTaskDetail(task)}
                                                onKeyDown={(event) => {
                                                    if (event.target !== event.currentTarget) return;
                                                    if (event.key === "Enter" || event.key === " ") {
                                                        event.preventDefault();
                                                        openTaskDetail(task);
                                                        return;
                                                    }
                                                    if (!canWriteTasks || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
                                                    const currentIndex = columns.indexOf(task.status);
                                                    const nextIndex = currentIndex + (event.key === "ArrowRight" ? 1 : -1);
                                                    const nextStatus = columns[nextIndex];
                                                    if (!nextStatus) return;
                                                    event.preventDefault();
                                                    void handleTaskStatusChange(task, nextStatus);
                                                }}
                                            >
                                                <div className="taskCardHeading"><div className="taskTitle">{task.title}</div><span className={`priorityBadge priority-${task.priority ?? "normal"}`}>{priorityLabels[task.priority ?? "normal"]}</span></div>
                                                {task.description ? (
                                                    <p className="taskDescription">{task.description}</p>
                                                ) : null}
                                                <div className="taskFooter">
                                                    <div className="taskMeta">
                                                        <span className={`taskDueMeta taskDueMeta-${getDueState(task)}`}><UiIcon name="calendar" />{task.due || "마감일 없음"}</span>
                                                        <span className="taskAssigneeMeta" title={task.assignee || "담당자 없음"}>
                                                            <span className="taskAssigneeAvatar">{(task.assignee?.[0] ?? "–").toUpperCase()}</span>
                                                            <span>{task.assignee || "미배정"}</span>
                                                        </span>
                                                    </div>
                                                    {canWriteTasks ? (
                                                        <div className="taskActions">
                                                            <button
                                                                className="taskActionBtn"
                                                                type="button"
                                                                onClick={(event) => {
                                                                    event.stopPropagation();
                                                                    requireAuth(() => openEditModal(task));
                                                                }}
                                                            >
                                                                수정
                                                            </button>
                                                            <button
                                                                className="taskActionBtn danger"
                                                                type="button"
                                                                onClick={(event) => {
                                                                    event.stopPropagation();
                                                                    requireAuth(() => {
                                                                        setDeleteConfirmTask(task);
                                                                        setDeleteError(null);
                                                                    });
                                                                }}
                                                                disabled={deletingTaskId === task.id}
                                                            >
                                                                {deletingTaskId === task.id ? "삭제 중" : "삭제"}
                                                            </button>
                                                        </div>
                                                    ) : null}
                                                </div>
                                            </article>
                                        ))}

                                    {canWriteTasks ? (
                                        <button
                                            className="addCardBtn"
                                            onClick={() => requireAuth(() => openCreateModal(column))}
                                            disabled={!activeProject && viewMode !== "my-tasks"}
                                        >
                                            <UiIcon name="plus" />작업 추가
                                        </button>
                                    ) : null}
                                </div>
                            </div>
                        ))}
                    </div>
                    ) : null}
                </section>
            </main>

            {selectedTask ? (
                <aside className="taskDetailPanel" aria-label="작업 상세">
                    <div className="detailHeader">
                        <div>
                            <div className="detailEyebrow">{selectedTaskProject?.name ?? "프로젝트"}</div>
                            <h2>{selectedTask.title}</h2>
                        </div>
                        <button className="detailCloseBtn" type="button" onClick={closeTaskDetail} title="상세 닫기">
                            닫기
                        </button>
                    </div>

                    <button className="ghostBtn" type="button" onClick={() => void copyTaskLink(selectedTask)}>작업 링크 복사</button>
                    {canWriteTasks ? (
                        <div className="detailActions">
                            <button className="primaryBtn" type="button" onClick={() => requireAuth(() => openEditModal(selectedTask))}>
                                수정
                            </button>
                            <button
                                className="dangerBtn"
                                type="button"
                                onClick={() =>
                                    requireAuth(() => {
                                        setDeleteConfirmTask(selectedTask);
                                        setDeleteError(null);
                                    })
                                }
                                disabled={deletingTaskId === selectedTask.id}
                            >
                                삭제
                            </button>
                        </div>
                    ) : null}

                    <div className="detailGrid">
                        <div className="detailField">
                            <span>상태</span>
                            <strong>{statusLabels[selectedTask.status]}</strong>
                        </div>
                        <div className="detailField">
                            <span>우선순위</span>
                            <strong><span className={`priorityBadge priority-${selectedTask.priority ?? "normal"}`}>{priorityLabels[selectedTask.priority ?? "normal"]}</span></strong>
                        </div>
                        <div className="detailField">
                            <span>담당자</span>
                            <strong>{selectedTask.assignee || "담당자 없음"}</strong>
                        </div>
                        <div className="detailField">
                            <span>마감일</span>
                            <strong>{selectedTask.due || "마감일 없음"}</strong>
                        </div>
                        <div className="detailField">
                            <span>작성자 ID</span>
                            <strong>{selectedTask.creatorId}</strong>
                        </div>
                    </div>

                    <section className="detailSection">
                        <h3>설명</h3>
                        <p>{selectedTask.description || "아직 설명이 없습니다."}</p>
                    </section>

                    <TaskChecklist task={selectedTask} canWrite={canWriteTasks} />
                    <TaskAttachments task={selectedTask} user={user} canWrite={canWriteTasks} canManage={canManageSpace} />
                    <TaskCollaboration task={selectedTask} user={user} canWrite={canWriteTasks} members={spaceMembers} />
                </aside>
            ) : null}

            {isCreateOpen ? (
                <TaskFormModal
                    mode="create"
                    projectName={activeProject?.name}
                    form={form}
                    error={createError}
                    busy={isCreating}
                    members={spaceMembers.filter((member) => member.spaceId === activeProject?.spaceId)}
                    onChange={setForm}
                    onClose={closeCreateModal}
                    onSubmit={handleCreateTask}
                />
            ) : null}

            {editingTask ? (
                <TaskFormModal
                    mode="edit"
                    projectName={activeProject?.name}
                    form={editForm}
                    error={editError}
                    busy={isUpdating}
                    members={spaceMembers.filter((member) => member.spaceId === projects.find((project) => project.id === editingTask.projectId)?.spaceId)}
                    onChange={setEditForm}
                    onClose={closeEditModal}
                    onSubmit={handleUpdateTask}
                />
            ) : null}

            {deleteConfirmTask ? (
                <DeleteConfirmModal
                    title="작업 삭제"
                    description="삭제한 작업은 되돌릴 수 없습니다."
                    summaryTitle={deleteConfirmTask.title}
                    summaryMeta={`${deleteConfirmTask.due || "마감일 없음"} · ${deleteConfirmTask.assignee || "담당자 없음"}`}
                    error={deleteError}
                    busy={deletingTaskId !== null}
                    confirmLabel="작업 삭제"
                    onClose={closeDeleteModal}
                    onConfirm={() => void handleDeleteTask()}
                />
            ) : null}

            {isProjectModalOpen ? (
                <ProjectFormModal
                    editingProject={editingProject}
                    form={projectForm}
                    error={projectError}
                    busy={isSavingProject}
                    onChange={setProjectForm}
                    onClose={closeProjectModal}
                    onSubmit={handleSaveProject}
                />
            ) : null}

            {deleteConfirmProject ? (
                <DeleteConfirmModal
                    title="프로젝트 삭제"
                    description="프로젝트에 포함된 작업도 함께 삭제됩니다."
                    summaryTitle={`${deleteConfirmProject.emoji ?? "[ ]"} ${deleteConfirmProject.name}`}
                    summaryMeta={deleteConfirmProject.description || "설명 없음"}
                    error={projectDeleteError}
                    busy={deletingProjectId !== null}
                    confirmLabel="프로젝트 삭제"
                    onClose={closeProjectDeleteModal}
                    onConfirm={() => void handleDeleteProject()}
                />
            ) : null}

            {isMembersModalOpen ? (
                <MembersModal
                    activeSpace={activeSpace}
                    members={spaceMembers}
                    form={memberForm}
                    loading={membersLoading}
                    error={membersError}
                    adding={isAddingMember}
                    updatingMemberId={updatingMemberId}
                    removingMemberId={removingMemberId}
                    onFormChange={setMemberForm}
                    onClose={closeMembersModal}
                    onSubmit={handleAddSpaceMember}
                    onRoleChange={(member, role) => void handleUpdateSpaceMemberRole(member, role)}
                    onRemove={(member) => void handleRemoveSpaceMember(member)}
                />
            ) : null}

            {isSpaceModalOpen ? (
                <SpaceFormModal
                    editingSpace={editingSpace}
                    form={spaceForm}
                    error={spaceError}
                    busy={isSavingSpace}
                    onChange={setSpaceForm}
                    onClose={closeSpaceModal}
                    onSubmit={handleSaveSpace}
                />
            ) : null}

            {deleteConfirmSpace ? (
                <DeleteConfirmModal
                    title="스페이스 삭제"
                    description="스페이스에 포함된 프로젝트와 작업도 함께 삭제됩니다."
                    summaryTitle={deleteConfirmSpace.name}
                    summaryMeta={deleteConfirmSpace.description || "설명 없음"}
                    error={spaceDeleteError}
                    busy={deletingSpaceId !== null}
                    confirmLabel="스페이스 삭제"
                    onClose={closeSpaceDeleteModal}
                    onConfirm={() => void handleDeleteSpace()}
                />
            ) : null}
        </div>
    );
}
