import { defineConfig } from "@playwright/test";

const port = 4179;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
    testDir: "./e2e",
    use: { baseURL },
    webServer: {
        command: `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
        url: baseURL,
        env: { VITE_API_BASE_URL: "/api/v1" },
    },
});
