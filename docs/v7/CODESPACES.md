# Run real ROS 2 in a free GitHub Codespace: GitHub's own terms (read 2026-12-14)

Every fact below is quoted from docs.github.com on 2026-12-14. Arithmetic is marked as ours. Re-read the pages when
the monthly `codespace-check` runs or before a release; GitHub may change them.

| Fact | GitHub's words | Source |
| --- | --- | --- |
| Free monthly allowance, personal accounts | GitHub Free: **120 hrs compute, 15 GB-month storage**; GitHub Pro: 180 hrs, 20 GB-month | [about billing for Codespaces](https://docs.github.com/en/billing/managing-billing-for-your-products/managing-billing-for-github-codespaces/about-billing-for-github-codespaces) |
| How hours are counted | included-usage multiplier: 2-core = 2, 4-core = 4, 8-core = 8, 16 = 16, 32 = 32 | same page |
| So, on the 2-core machine | **60 hours a month** for a GitHub Free account (120 ÷ 2; our arithmetic) | |
| No card, no charge | "If your account does not have a valid payment method on file, usage is blocked once you use up your quota." | same page |
| Who pays | "All usage is billed either to the account of the person who created the codespace or to the owning-organization." (a visitor's Codespace uses the visitor's allowance; the page does not name this exact case) | same page |
| Machine sizes | "from 2 cores to 32 cores"; "By default the machine type with the lowest valid resources is used" (RAM and storage per type are **not** on these pages) | [changing the machine type](https://docs.github.com/en/codespaces/customizing-your-codespace/changing-the-machine-type-for-your-codespace) |
| Idle timeout | "By default this period is 30 minutes"; "between 5 minutes and 240 minutes (4 hours)" | [setting your timeout period](https://docs.github.com/en/codespaces/setting-your-user-preferences/setting-your-timeout-period-for-github-codespaces) |
| Longest session | "a codespace has a maximum lifetime of 12 hours", which "applies even while you are actively using the codespace" | [codespace lifecycle](https://docs.github.com/en/codespaces/about-codespaces/understanding-the-codespace-lifecycle) |
| Retention | "By default, inactive codespaces are deleted after 30 days" | same page |
| Public ports | "After you make a port public, anyone who knows the URL and port number can view the running application" without needing to authenticate; set in the PORTS tab or `gh codespace ports visibility` | [forwarding ports](https://docs.github.com/en/codespaces/developing-in-a-codespace/forwarding-ports-in-your-codespace) |
| Public ports reset | "A public forwarded port will automatically revert back to private when you remove and re-add the port, or if you restart the codespace." (`coco-codespace` sets them public again on every attach) | [security in Codespaces](https://docs.github.com/en/codespaces/reference/security-in-github-codespaces) |
| The link | `https://codespaces.new/OWNER/REPO-NAME`; `?quickstart=1` "displays a "Resume codespace" page" and "will always open a codespace in the VS Code web client" | [quick creation links](https://docs.github.com/en/codespaces/setting-up-your-project-for-codespaces/setting-up-your-repository/facilitating-quick-creation-and-resumption-of-codespaces) |

Not stated on any page read: WebSocket support on forwarded ports (to be shown by the end-to-end test), RAM per
machine type, and the parameter names for choosing a machine in a quick-create link.

**What this means for COCO Lab:** a visitor with a free GitHub account gets up to 60 hours a month on the 2-core
machine at no cost and cannot be charged without adding a payment method. A session ends after 30 idle minutes (their
setting, up to 4 hours) and never lasts more than 12 hours. It costs Gautham nothing: no prebuilds are configured
(prebuild storage is billed to the repository owner's account).

Because the ports are public, anyone who learns the Codespace's URL can **watch**. Only the 8-character control code
lets anyone drive, set goals or spawn. The code travels in the link's `#fragment`, which browsers never send to a
server.
