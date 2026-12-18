// Mirrors the design system's `src/lib/theme.ts`: "system" follows the device,
// "light" and "dark" are saved per site under the same key and applied as
// `data-theme` on <html> before the first paint.
(() => {
    const root = document.documentElement;
    const key = "ds-theme";

    try {
        const savedTheme = localStorage.getItem(key);
        if (savedTheme === "light" || savedTheme === "dark") {
            root.dataset.theme = savedTheme;
        }
    } catch {
        // The system theme still works if this browser blocks storage.
    }

    document.addEventListener("DOMContentLoaded", () => {
        const picker = document.querySelector("[data-theme-picker]");
        if (!picker) return;

        const choices = picker.querySelectorAll('input[name="site-theme"]');
        const current = root.dataset.theme ?? "system";
        choices.forEach(choice => { choice.checked = choice.value === current; });

        picker.addEventListener("change", ({ target }) => {
            if (!(target instanceof HTMLInputElement)) return;
            const theme = target.value;
            if (theme !== "system" && theme !== "light" && theme !== "dark") return;
            if (theme === "system") delete root.dataset.theme;
            else root.dataset.theme = theme;
            try {
                if (theme === "system") localStorage.removeItem(key);
                else localStorage.setItem(key, theme);
            } catch {
                // Apply the choice for this page even without persistence.
            }
        });
        picker.hidden = false;
    });
})();
