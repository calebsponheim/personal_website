// Apply a saved override before paint. Without one, CSS follows the device.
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
        const system = window.matchMedia("(prefers-color-scheme: dark)");
        const systemTheme = () => system.matches ? "dark" : "light";

        function syncChoices() {
            const current = root.dataset.theme ?? systemTheme();
            choices.forEach(choice => { choice.checked = choice.value === current; });
        }

        syncChoices();
        system.addEventListener("change", syncChoices);

        picker.addEventListener("change", ({ target }) => {
            if (!(target instanceof HTMLInputElement)) return;
            const theme = target.value;
            if (theme !== "light" && theme !== "dark") return;
            // Switching back to the device color restores automatic changes.
            const followSystem = theme === systemTheme();
            if (followSystem) delete root.dataset.theme;
            else root.dataset.theme = theme;
            try {
                if (followSystem) localStorage.removeItem(key);
                else localStorage.setItem(key, theme);
            } catch {
                // Apply the choice for this page even without persistence.
            }
        });
        picker.hidden = false;
    });
})();
