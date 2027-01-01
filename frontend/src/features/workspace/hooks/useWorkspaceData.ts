import { useEffect, useState } from "react";

import type { AuthUser } from "../../../App";
import { apiRequest } from "../../../api/client";
import type { ApiProject, ApiSpace, ApiSpaceMember, ApiTask, Project, Space, SpaceMember, Task } from "../types";
import { mapProject, mapSpace, mapSpaceMember, mapTask } from "../utils";

export default function useWorkspaceData(user: AuthUser | null) {
    const [spaces, setSpaces] = useState<Space[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);
    const [tasks, setTasks] = useState<Task[]>([]);
    const [spaceMembers, setSpaceMembers] = useState<SpaceMember[]>([]);
    const [activeSpaceId, setActiveSpaceId] = useState<number | null>(null);
    const [activeProjectId, setActiveProjectId] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadedSpaceId, setLoadedSpaceId] = useState<number | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [membersLoading, setMembersLoading] = useState(false);
    const [membersError, setMembersError] = useState<string | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        const loadSpaces = async () => {
            if (!user) {
                setSpaces([]);
                setProjects([]);
                setTasks([]);
                setActiveSpaceId(null);
                setActiveProjectId(null);
                setLoading(false);
                setLoadError(null);
                return;
            }

            setLoading(true);
            setLoadError(null);
            try {
                const data = (await apiRequest<ApiSpace[]>("/spaces", { signal: controller.signal })).map(mapSpace);
                setSpaces(data);
                setActiveSpaceId((current) => current ?? data[0]?.id ?? null);
                if (data.length === 0) {
                    setProjects([]);
                    setTasks([]);
                    setLoading(false);
                }
            } catch (error) {
                if (controller.signal.aborted) return;
                console.error(error);
                setLoadError("백엔드에 연결할 수 없습니다. 서버가 실행 중인지 확인해주세요.");
                setLoading(false);
            }
        };

        void loadSpaces();
        return () => controller.abort();
    }, [user]);

    useEffect(() => {
        if (activeSpaceId === null) {
            setSpaceMembers([]);
            return;
        }

        setSpaceMembers([]);
        const controller = new AbortController();

        const loadMembers = async () => {
            setMembersError(null);
            try {
                const members = await apiRequest<ApiSpaceMember[]>(`/spaces/${activeSpaceId}/members`, { signal: controller.signal });
                setSpaceMembers(members.map(mapSpaceMember));
            } catch (error) {
                if (controller.signal.aborted) return;
                console.error(error);
                setSpaceMembers([]);
                setMembersError("멤버 목록을 불러올 수 없습니다. 백엔드 서버를 확인하고 다시 시도해주세요.");
            }
        };

        const loadBoard = async () => {
            setLoading(true);
            setLoadError(null);
            try {
                const [projects, tasks] = await Promise.all([
                    apiRequest<ApiProject[]>(`/projects?space_id=${activeSpaceId}`, { signal: controller.signal }),
                    apiRequest<ApiTask[]>(`/tasks?space_id=${activeSpaceId}`, { signal: controller.signal }),
                ]);
                const projectData = projects.map(mapProject);
                const taskData = tasks.map(mapTask);
                if (controller.signal.aborted) return;
                setProjects(projectData);
                setTasks(taskData);
                setLoadedSpaceId(activeSpaceId);
                setActiveProjectId((current) => current !== null && projectData.some((project) => project.id === current) ? current : projectData[0]?.id ?? null);
            } catch (error) {
                if (controller.signal.aborted) return;
                console.error(error);
                setLoadError("백엔드에 연결할 수 없습니다. 서버가 실행 중인지 확인해주세요.");
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        };

        void loadMembers();
        void loadBoard();
        return () => controller.abort();
    }, [activeSpaceId]);

    return {
        spaces, setSpaces, projects, setProjects, tasks, setTasks, spaceMembers, setSpaceMembers,
        activeSpaceId, setActiveSpaceId, activeProjectId, setActiveProjectId,
        loading: loading || (!loadError && activeSpaceId !== null && loadedSpaceId !== activeSpaceId),
        loadError, membersLoading, setMembersLoading, membersError, setMembersError,
    };
}
