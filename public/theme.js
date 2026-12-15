(() => {
    const root = document.documentElement;
    const key = "ds-theme";
    const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");

    try {
        const savedTheme = localStorage.getItem(key);
        if (savedTheme === "light" || savedTheme === "dark") {
            root.dataset.theme = savedTheme;
        }
    } catch {
        // The system theme still works if this browser blocks storage.
    }

    document.addEventListener("DOMContentLoaded", () => {
        const toggle = document.querySelector("[data-theme-toggle]");
        if (!toggle) return;

        const isDark = () => root.dataset.theme
            ? root.dataset.theme === "dark"
            : systemTheme.matches;
        const syncToggle = () => toggle.setAttribute("aria-pressed", String(isDark()));

        toggle.addEventListener("click", () => {
            const theme = isDark() ? "light" : "dark";
            root.dataset.theme = theme;
            try {
                localStorage.setItem(key, theme);
            } catch {
                // Apply the choice for this page even without persistence.
            }
            syncToggle();
        });
        systemTheme.addEventListener("change", syncToggle);
        syncToggle();
        toggle.hidden = false;
    });
})();
