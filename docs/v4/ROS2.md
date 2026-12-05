# Connect your ROS 2 robot

Open **Test my own algorithm / connect my ROS 2**, then **Connect my ROS 2 robot**. This view uses a Foxglove Bridge. Start the bridge on the computer that runs your ROS 2 nodes.

```sh
ros2 run foxglove_bridge foxglove_bridge --ros-args -p address:=127.0.0.1 -p port:=8765
```

Use `ws://localhost:8765` on that computer. If your robot runs on a separate host you can already reach with SSH, keep the bridge bound to loopback and forward the port from your browser computer.

```sh
ssh -N -L 8765:127.0.0.1:8765 robot-host
```

Allow local network access when the browser asks. The connection starts read-only.

## Check the data

| Topic | Message | Used for |
| --- | --- | --- |
| `/map` | `nav_msgs/msg/OccupancyGrid` | The grid and its reference frame |
| `/odom` | `nav_msgs/msg/Odometry` | Position estimate, driven distance and elapsed ROS time |
| `/tf`, `/tf_static` | `tf2_msgs/msg/TFMessage` | How the map, robot and sensor frames fit together |
| `/scan` | `sensor_msgs/msg/LaserScan` | Laser returns projected into the map |
| `/plan` | `nav_msgs/msg/Path` | The path and final goal supplied by your navigation stack |

Run `ros2 topic list` if a topic is missing. For each topic, the view reports whether the bridge advertised it, whether its type matches, and whether it has received a message. The pose, laser and route overlays need a transform to the map frame. The view reports missing transforms. Frame names can differ from the table's descriptions.

## Compare a drive

Use **Start comparison** as the robot begins following its plan. Use **Finish recording** at the end. The browser starts a COCO MODEL run from the received pose and uses the end of the received plan as its goal. It freezes the received grid for that run and treats unknown cells as blocked. The report lists the LIVE robot's distance from that original goal when the recording ends.

The MODEL uses COCO's dimensions and motion limits. LIVE measures odometry, which can drift, and uses the robot's own clock. Compare runs that cover the same route. The example fixture used a short command to verify motion and stopped before the route goal.

## Enable driving

The optional controls send `geometry_msgs/msg/Twist` only after you confirm the warning and enable driving. Use the velocity topic your base accepts. Only enable the controls from where you can see the robot and reach the hardware stop. Verify the base stops when velocity commands time out. A browser cannot deliver a stop command after its connection drops.

The development check used Foxglove Bridge 3.6.3 on ROS 2 Jazzy with synthetic messages. It checked the six topics, frame transforms, the read-only default, and zero velocity on release. [Preview record](data/external-preview/preview.json).

A second [read-only fixture run](data/external-preview/route-complete.json) followed the full published route. The viewer measured 5.83 m of odometry and an endpoint 0.00 m from the original goal. The MODEL run reached the same goal. These timings describe a timed software fixture. The route used a synthetic ROS 2 publisher. No physical COCO robot exists.
