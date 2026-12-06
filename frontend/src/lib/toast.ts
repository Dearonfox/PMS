export const TOAST_EVENT = "pms:toast";

export type ToastDetail = {
    message: string;
    type?: "success" | "error";
    duration?: number;
};

export const showToast = (message: string, type: ToastDetail["type"] = "success") => {
    window.dispatchEvent(new CustomEvent<ToastDetail>(TOAST_EVENT, { detail: { message, type } }));
};
