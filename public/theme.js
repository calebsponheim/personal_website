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
        const picker = document.querySelector("[data-theme-picker]");
        if (!picker) return;

        const choices = picker.querySelectorAll('input[name="site-theme"]');
        const syncChoices = () => {
            const theme = root.dataset.theme ?? (systemTheme.matches ? "dark" : "light");
            choices.forEach(choice => { choice.checked = choice.value === theme; });
        };

        picker.addEventListener("change", ({ target }) => {
            if (!(target instanceof HTMLInputElement)) return;
            const theme = target.value;
            if (theme !== "light" && theme !== "dark") return;
            root.dataset.theme = theme;
            try {
                localStorage.setItem(key, theme);
            } catch {
                // Apply the choice for this page even without persistence.
            }
        });
        systemTheme.addEventListener("change", syncChoices);
        syncChoices();
        picker.hidden = false;
    });
})();
