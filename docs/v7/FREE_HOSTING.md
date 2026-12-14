# Free hosting for a shared COCO demo server: Oracle Cloud Always Free (investigated, nothing created)

V7 task 3, 2026-12-14. **Investigate only:** no Oracle account was created and no card was used. Gautham decides.

## What Oracle says (its own docs, read 2026-12-14)

| Question | Oracle's words | Source |
| --- | --- | --- |
| Arm capacity, free | Ampere A1: "the first 1,500 OCPU hours and 9,000 GB hours per month for free"; for Always Free tenancies "equivalent to 2 OCPUs and 12 GB of memory" | [Always Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) |
| Disk and traffic | "a total of 200 GB of Block Volume storage" (boot and block combined); "10 TB per month of outbound data" | same page |
| **A card** | "For security purposes, most users need a mobile phone number and a credit card to create an account." "Your credit card will not be charged unless you upgrade your account." Signup step: "Add payment verification method … Credit Card"; "a small, temporary charge … This is a verification hold" | [Free Tier](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier.htm); [signing up](https://docs.oracle.com/en-us/iaas/Content/GSG/Tasks/signingup_topic-Sign_Up_for_Free_Oracle_Cloud_Promotion.htm) |
| Idle reclamation | "Idle Always Free compute instances may be reclaimed by Oracle" if, during a 7-day period, "CPU utilization for the 95th percentile is less than 20%", "Network utilization is less than 20%" and "Memory utilization is less than 20% (applies to A1 shapes only)" | [Always Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) |
| Capacity | "an 'out of host capacity' error … indicates a temporary lack of Always Free shapes in your home region"; "You must create the Always Free compute instances in your home region." | same page |
| After the 30-day trial | "There is no interruption to the availability of the Always Free Resources you have provisioned." But: with more A1 than the Always Free amount, "all existing OCI Ampere A1 Compute instances are disabled and then deleted after 30 days, unless you upgrade" | [Free Tier](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier.htm) |
| Account kept alive | the account stays active "as long as the account has been used within the past 60 days" | [when the promotion expires](https://docs.oracle.com/en-us/iaas/Content/GSG/Tasks/signingup_topic-What_Happens_When_the_Promotion_Expires.htm) |

Not read: Oracle's marketing page and FAQ (`oracle.com/cloud/free/`, `/faq/`) refused automated reads (HTTP 403).

## Does COCO's stack run on arm64? Yes (measured)

`.github/workflows/arm64-check.yml` built the coco-ros2 image **natively on arm64** on GitHub's free arm64 runner for
public repositories (`ubuntu-24.04-arm`, 4 CPU, 16 GB). It then started the Depot and drove it through the gateway
as the website does. Run [49322692651](https://github.com/GauthamCodes/coco-labs/actions/runs/49322692651),
evidence in [`data/arm64/`](data/arm64/):

- **Built:** `aarch64`, image 2.43 GB, in 130 s. The ROS and Gazebo packages exist for arm64: `ros-jazzy-navigation2
  1.3.14`, `ros-jazzy-ros-gz-sim 1.0.25`, `python3-gz-transport13 13.7.1`. The only change needed was the OSRF apt
  line, which named `amd64`.
- **READY in 46 s.** Every gateway check passed, 12 of 12:
  - driving without the code is refused, and the code claims control;
  - drive moves COCO, and only `cmd_vel_arbiter` publishes to the wheels;
  - STOP latches and holds, and a Nav2 goal reaches Nav2;
  - a foreign origin is refused;
  - a primitive URDF spawned and stood upright, and an unsafe one was refused.
- **Real-time factor 0.468–0.475** (three 30 s windows) on 4 Arm cores. That run used the full image, with the
  camera on and a 1 ms physics step. The hosted profile (no camera, 4 ms step) is what reached 0.81–0.83 on 2 x86
  cores, but it was **not** measured on arm64. So an A1 server's RTF with the hosted profile is **not verified**.

## Recommendation

**Don't pursue Oracle for now; keep the visitor's own Codespace as the main path.** Reasons:

1. **It needs a credit card.** V7 says to stop and ask before anything that needs a card. A verification hold is
   still a card on file, tied to Gautham.
2. **Idle reclamation fights a demo server.** A demo that sits idle most of the week is exactly what the 7-day rule
   reclaims, unless it is kept busy artificially, and doing that would go against the rule's intent.
3. **Capacity isn't guaranteed.** A1 capacity in the home region is "temporary[ly]" unavailable at times, and the
   region is fixed at signup.
4. **It would be shared.** One server serves one driver at a time (V6.5's broker), so visitors queue. A Codespace is
   one per visitor and costs Gautham nothing.
5. **It would be a new thing to maintain:** an account, OS updates, the broker, TLS, firewall.

**If Gautham wants a shared always-on demo anyway**, the arm64 build is already proven. The remaining steps would
be: sign up (card verification, Gautham's decision), create one A1 instance (2 OCPU / 12 GB), install Docker,
reuse V6.5's broker (`hosting/`, which takes `CPUSETS` and an idle close), and measure the hosted profile's RTF
there. Each step is reversible by deleting the instance.
