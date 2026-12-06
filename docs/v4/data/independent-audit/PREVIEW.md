# Unpublished preview retest

Preview build `5ae008b73a39d016ab6787bf9990bec66b00dd8ea6161a38161d6685dbd43413` at `http://127.0.0.1:4242/coco-labs/` passed both portrait LIVE Play UI cases using the same synthetic loopback fixture as the production audit.

- The spectator remained MANUAL at the incoming 0.35 m/s after the gateway refused STOP. The Play HUD showed the refusal and kept the unlatched control. [Raw result](fixture-candidate/spectator.json) · [Screenshot](fixture-candidate/spectator-refusal-visible.jpg)
- The driver’s STOP latched at 0.00 m/s. A 1.5-second touch hold sent one teleop request and the HUD stayed STOPPED while the fixture deliberately withheld its latch-clear telemetry. The HUD returned to MANUAL only after the release telemetry arrived. [Raw result](fixture-candidate/driver.json) · [Before confirmation](fixture-candidate/driver-waiting-for-gateway-release.jpg) · [After confirmation](fixture-candidate/driver-gateway-released.jpg)

The fixture exercises the deployed control protocol shapes with synthetic data and does not measure the real COCO container.
