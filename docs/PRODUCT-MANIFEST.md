# Nova product identity and install manifest

Every Nova product has a **Nova Product ID**: a short, permanent, lowercase name that identifies
it everywhere (Nova Desktop, Nova Accounts, Nova.Help, future Nova Store).

| Product | Nova Product ID | Desktop app |
| --- | --- | --- |
| Atlas | `nova.atlas` | yes |
| Vexa | `nova.vexa` | yes |
| NovaCut | `nova.cut` | yes |
| Replay.GG | `nova.replay` | yes |
| Nova.Review | `nova.review` | website only |
| Nova.Help | `nova.help` | website only |
| NovaLegal | `nova.legal` | website only |
| Nova | `nova.home` | website only |

Reserved for products not in Nova Desktop yet: `nova.stride`, `nova.os`, `nova.forge`,
`nova.play`, `nova.life`, `nova.games`, `nova.store`, `nova.donate`, `nova.information`.

An ID never changes once published, even if the product is renamed. IDs match
`^nova\.[a-z0-9-]+$`.

## The install manifest

A Nova desktop app **should** write a small JSON file when it installs (and on every launch, so a
moved or updated app corrects itself), and remove it when it uninstalls:

| Scope | Location |
| --- | --- |
| Installed for the current user | `%LOCALAPPDATA%\Nova\Products\<id>.json` |
| Installed for all users | `%ProgramData%\Nova\Products\<id>.json` |

```json
{
  "schema": 1,
  "id": "nova.cut",
  "name": "NovaCut",
  "version": "1.0.1",
  "executable": "C:\\Users\\you\\AppData\\Local\\Programs\\Nova Cut\\Nova Cut.exe",
  "args": []
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `schema` | yes | Always `1` for this version of the format. |
| `id` | yes | The Nova Product ID. Must match the file name. |
| `executable` | yes | Absolute path to the app's main `.exe`. |
| `name` | no | Display name. |
| `version` | no | Installed version, shown in Nova Desktop. |
| `args` | no | Extra command-line arguments Nova Desktop passes when it opens the app. |

## How Nova Desktop finds an app

In order, stopping at the first hit:

1. **The manifest** above. This is the reliable path.
2. **The Windows uninstall list** (`HKCU` and `HKLM` `...\CurrentVersion\Uninstall`), matched on
   the product's display name, and accepted only if the executable's file name is one the product
   is known to ship.
3. **A few standard install folders** (`%LOCALAPPDATA%\Programs`, `%LOCALAPPDATA%`,
   `Program Files`, `Program Files (x86)`), checking only the product's own folder names. No drive
   is crawled.
4. **The person tells it**, by choosing the `.exe` themselves.

Nova Desktop looks on first launch and again only when the uninstall list or the manifest folder
changes. It never claims an app is not installed. It says one of three things:

| Status | Meaning |
| --- | --- |
| **Detected** | Application location confirmed. |
| **Not detected** | Nova couldn't locate the application. It might still be installed. |
| **Unavailable** | A previously registered application is no longer accessible. |
