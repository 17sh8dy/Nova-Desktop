//! The Nova products Nova Desktop knows about. This is the single source of truth: the window gets
//! its cards from here, and only the websites listed here can be opened.

/// How to recognise a product's desktop app. Detection only accepts an executable whose file name
/// is in `exe_names`, so a different program that happens to share a display name is never picked.
pub struct AppHints {
    /// Names as they appear in Windows' installed-apps list (matched case-insensitively, as the
    /// whole name or followed by a space, e.g. "Vexa 0.91.0").
    pub display_names: &'static [&'static str],
    pub exe_names: &'static [&'static str],
    /// Folder names to try under the standard install locations.
    pub folders: &'static [&'static str],
}

pub struct Product {
    pub id: &'static str,
    pub name: &'static str,
    pub category: &'static str,
    pub description: &'static str,
    pub website: Option<&'static str>,
    pub app: Option<AppHints>,
}

pub const ACCOUNT_URL: &str = "https://nova-780.pages.dev/account";

pub const PRODUCTS: &[Product] = &[
    Product {
        id: "nova.atlas",
        name: "Atlas",
        category: "AI & Computing",
        description: "Your AI assistant, built to help you get things done.",
        website: Some("https://atlas-website.shadylabs.workers.dev/"),
        app: Some(AppHints {
            display_names: &["Atlas"],
            exe_names: &["atlas-desktop.exe", "Atlas.exe"],
            folders: &["Atlas"],
        }),
    },
    Product {
        id: "nova.vexa",
        name: "Vexa",
        category: "AI & Computing",
        description: "A fast, private web browser. Your browsing stays on your device.",
        website: Some("https://vexa.shadylabs.workers.dev/"),
        app: Some(AppHints {
            display_names: &["Vexa"],
            exe_names: &["Vexa.exe"],
            folders: &["Vexa"],
        }),
    },
    Product {
        id: "nova.cut",
        name: "NovaCut",
        category: "Creative Tools",
        description: "Your vision, your timeline. Create and edit without the clutter.",
        website: Some("https://nova-cut-site.shadylabs.workers.dev/"),
        app: Some(AppHints {
            display_names: &["Nova Cut", "NovaCut"],
            exe_names: &["Nova Cut.exe", "NovaCut.exe"],
            folders: &["Nova Cut", "NovaCut"],
        }),
    },
    Product {
        id: "nova.replay",
        name: "Replay.GG",
        category: "Creative Tools",
        description: "Every great moment deserves a replay. Capture your best plays.",
        website: Some("https://replay-gg-site.shadylabs.workers.dev/"),
        app: Some(AppHints {
            display_names: &["Replay.gg", "Replay.GG"],
            exe_names: &["Replay.gg.exe", "Replay.GG.exe"],
            folders: &["Replay.gg", "Replay.GG"],
        }),
    },
    Product {
        id: "nova.review",
        name: "Nova.Review",
        category: "Community",
        description: "Your voice matters. Share ideas, leave reviews, and help Nova grow.",
        website: Some("https://nova-review.shadylabs.workers.dev/"),
        app: None,
    },
    Product {
        id: "nova.help",
        name: "Nova.Help",
        category: "Help & Support",
        description: "Guides, answers, and support for Nova products.",
        website: Some("https://nova-help.shadylabs.workers.dev/"),
        app: None,
    },
    Product {
        id: "nova.legal",
        name: "NovaLegal",
        category: "Help & Support",
        description: "Terms, privacy and policies for every Nova product, in one place.",
        website: Some("https://nova-legal.shadylabs.workers.dev/"),
        app: None,
    },
    Product {
        id: "nova.home",
        name: "Nova",
        category: "Nova",
        description: "Thoughtful software for creating, playing, and building.",
        website: Some("https://nova-780.pages.dev/"),
        app: None,
    },
];

pub fn find(id: &str) -> Option<&'static Product> {
    PRODUCTS.iter().find(|p| p.id == id)
}

pub fn is_allowed_link(url: &str) -> bool {
    url == ACCOUNT_URL || PRODUCTS.iter().any(|p| p.website == Some(url))
}
