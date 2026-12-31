import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";

import "./App.css";
import { ACCESS_TOKEN_KEY, AUTH_EXPIRED_EVENT, apiRequest } from "./api/client";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Board from "./pages/Board";
import ToastViewport from "./components/ToastViewport";

export type AuthUser = {
    id: number;
    email: string;
    display_name: string;
    auth_provider: string;
    provider_user_id: string;
    is_active: boolean;
};

export default function App() {
    const location = useLocation();
    const [user, setUser] = useState<AuthUser | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const handleAuthExpired = () => setUser(null);
        window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);

        const loadCurrentUser = async () => {
            const token = window.localStorage.getItem(ACCESS_TOKEN_KEY);
            if (!token) {
                setLoading(false);
                return;
            }

            try {
                setUser(await apiRequest<AuthUser>("/auth/me"));
            } catch (error) {
                console.error(error);
                setUser(null);
            } finally {
                setLoading(false);
            }
        };

        void loadCurrentUser();
        return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    }, []);

    if (loading) return <><div className="appLoadingSkeleton" role="status" aria-label="사용자 정보를 확인하는 중"><span /></div><ToastViewport /></>;

    return (
        <>
            <Routes>
                <Route path="/posts/*" element={<Board user={user} />} />
                <Route path="/" element={<Home user={user} onLogout={() => setUser(null)} />} />
                <Route path="/login" element={!user ? <Login onLogin={setUser} /> : <Navigate to={location.state?.from ?? "/"} replace />} />
                <Route path="/signup" element={<Signup />} />
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            <ToastViewport />
        </>
    );
}
