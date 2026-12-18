// The server uses the same field list as the form. Layout and variant stay fixed.
export const pages = {
    "src/copy/home.md": {
        name: "Home",
        before: { intro: "Opening text", organization: "Linked organization", ending: "Text after link" },
        after: {
            resumeLabel: "Résumé link", emailLabel: "Email link", contact: "Contact heading",
            availability: "Availability",
        },
        details: {
            pageTitle: "Browser title", description: "Page description", portraitAlt: "Portrait alt text",
            flowLabel: "Animation label", replayLabel: "Replay tooltip",
        },
    },
    "src/pages/about.md": {
        name: "About",
        details: { title: "Browser title", description: "Page description" },
    },
};
