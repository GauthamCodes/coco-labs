"""What ROS's own reader (check_urdf, urdfdom) and Gazebo's (gz sdf --check / -p) say about small broken files."""
import re, subprocess, sys, os, tempfile
D = sys.argv[1]
IN = '<inertial>{o}<mass value="1"/><inertia ixx="0.1" iyy="0.1" izz="0.1" ixy="0" ixz="0" iyz="0"/></inertial>'
def link(name, inertial=IN.format(o=''), visual='<visual><geometry><box size="0.1 0.1 0.1"/></geometry></visual>', collision=''): return f'<link name="{name}">{inertial}{visual}{collision}</link>'
def joint(extra='', typ='revolute', lim='<limit lower="-1" upper="1" effort="1" velocity="1"/>', o=''): return f'<joint name="j" type="{typ}">{o}<parent link="a"/><child link="b"/><axis xyz="0 0 1"/>{lim}{extra}</joint>'
def robot(*p, name=' name="t"', head=''): return f'<?xml version="1.0"?>\n<robot{name}>\n' + '\n'.join((head,) + p) + '\n</robot>\n'
V = lambda o='', g='<box size="0.1 0.1 0.1"/>', m='': f'<visual>{o}<geometry>{g}</geometry>{m}</visual>'
C = lambda o='', g='<box size="0.1 0.1 0.1"/>': f'<collision>{o}<geometry>{g}</geometry></collision>'
def inert(**k):
    a = dict(ixx='0.1', iyy='0.1', izz='0.1', ixy='0', ixz='0', iyz='0'); a.update(k)
    return '<inertial><mass value="1"/><inertia ' + ' '.join(f'{x}="{y}"' for x, y in a.items() if y is not None) + '/></inertial>'
cases = {
 'good': robot(link('a'), link('b'), joint()),
 'visual origin two numbers': robot(link('a', visual=V('<origin xyz="0 0"/>')), link('b'), joint()),
 'visual origin letters': robot(link('a', visual=V('<origin xyz="a b c"/>')), link('b'), joint()),
 'visual origin empty': robot(link('a', visual=V('<origin xyz=""/>')), link('b'), joint()),
 'visual rpy four numbers': robot(link('a', visual=V('<origin rpy="0 0 0 0"/>')), link('b'), joint()),
 'collision origin two numbers': robot(link('a', collision=C('<origin xyz="0 0"/>')), link('b'), joint()),
 'inertial origin letters': robot(link('a', IN.format(o='<origin xyz="a b c"/>')), link('b'), joint()),
 'joint origin two numbers': robot(link('a'), link('b'), joint(o='<origin xyz="0 0"/>')),
 'mesh scale one number': robot(link('a', visual=V(g='<mesh filename="package://x/a.stl" scale="0.001"/>')), link('b'), joint()),
 'mesh scale zero': robot(link('a', visual=V(g='<mesh filename="package://x/a.stl" scale="0 0 0"/>')), link('b'), joint()),
 'hex number': robot(link('a', visual=V('<origin xyz="0x10 0 0"/>')), link('b'), joint()),
 'comma number': robot(link('a', visual=V('<origin xyz="0,1 0 0"/>')), link('b'), joint()),
 'infinity': robot(link('a', visual=V('<origin xyz="inf 0 0"/>')), link('b'), joint()),
 'visual without geometry': robot(link('a', visual='<visual/>'), link('b'), joint()),
 'collision without geometry': robot(link('a', collision='<collision/>'), link('b'), joint()),
 'inertia without ixy': robot(link('a', inert(ixy=None)), link('b'), joint()),
 'inertia ixy letters': robot(link('a', inert(ixy='x')), link('b'), joint()),
 'inertia impossible, diagonal fine': robot(link('a'), link('b', inert(ixx='1', iyy='2', izz='2', iyz='1')), joint()),
 'inertia 1 1 2.0002 (a plate, rounded)': robot(link('a'), link('b', inert(ixx='1', iyy='1', izz='2.0002')), joint()),
 'inertia 1 1 2': robot(link('a'), link('b', inert(ixx='1', iyy='1', izz='2')), joint()),
 'inertia zero': robot(link('a'), link('b', inert(ixx='0', iyy='0', izz='0')), joint()),
 'mass zero': robot(link('a'), link('b', '<inertial><mass value="0"/><inertia ixx="0.1" iyy="0.1" izz="0.1" ixy="0" ixz="0" iyz="0"/></inertial>'), joint()),
 'mass letters': robot(link('a'), link('b', '<inertial><mass value="x"/><inertia ixx="0.1" iyy="0.1" izz="0.1" ixy="0" ixz="0" iyz="0"/></inertial>'), joint()),
 'dynamics letters': robot(link('a'), link('b'), joint('<dynamics damping="x"/>')),
 'mimic of a missing joint': robot(link('a'), link('b'), joint('<mimic joint="nobody"/>')),
 'mimic without a joint': robot(link('a'), link('b'), joint('<mimic multiplier="2"/>')),
 'mimic multiplier letters': robot(link('a'), link('b'), joint('<mimic joint="j" multiplier="x"/>')),
 'material never defined': robot(link('a', visual=V(m='<material name="red"/>')), link('b'), joint()),
 'material defined later': robot(link('a', visual=V(m='<material name="red"/>')), link('b', visual=V(m='<material name="red"><color rgba="1 0 0 1"/></material>')), joint()),
 'material defined at the end': robot(link('a', visual=V(m='<material name="red"/>')), link('b'), joint(), '<material name="red"><color rgba="1 0 0 1"/></material>'),
 'colour of three numbers': robot(link('a', visual=V(m='<material name="red"><color rgba="1 0 0"/></material>')), link('b'), joint()),
 'colour over one': robot(link('a', visual=V(m='<material name="red"><color rgba="255 0 0 1"/></material>')), link('b'), joint()),
 'robot without a name': robot(link('a'), link('b'), joint(), name=''),
 'limit without effort': robot(link('a'), link('b'), joint(lim='<limit lower="-1" upper="1" velocity="1"/>')),
 'limit lower above upper': robot(link('a'), link('b'), joint(lim='<limit lower="1" upper="-1" effort="1" velocity="1"/>')),
 'axis zero': robot(link('a'), link('b'), joint().replace('0 0 1', '0 0 0')),
 'axis not unit': robot(link('a'), link('b'), joint().replace('0 0 1', '0 0 2')),
 'axis letters': robot(link('a'), link('b'), joint().replace('0 0 1', 'z')),
 'safety without k_velocity': robot(link('a'), link('b'), joint('<safety_controller soft_lower_limit="-1"/>')),
 'two links of a name': robot(link('a'), link('b'), link('b'), joint()),
 'capsule': robot(link('a', visual=V(g='<capsule radius="0.1" length="0.2"/>')), link('b'), joint()),
 'no inertial on a moving link': robot(link('a'), link('b', ''), joint()),
 'cylinder without length': robot(link('a', visual=V(g='<cylinder radius="0.1"/>')), link('b'), joint()),
 'negative box': robot(link('a', visual=V(g='<box size="-0.1 0.1 0.1"/>')), link('b'), joint()),
 # added on 29 December, for what #149 and the joined branch say
 'box side zero': robot(link('a', visual=V(g='<box size="0 0.1 0.1"/>'), collision=C(g='<box size="0 0.1 0.1"/>')), link('b'), joint()),
 'ball of radius zero': robot(link('a', visual=V(g='<sphere radius="0"/>'), collision=C(g='<sphere radius="0"/>')), link('b'), joint()),
 'ball of a negative radius': robot(link('a', visual=V(g='<sphere radius="-0.1"/>'), collision=C(g='<sphere radius="-0.1"/>')), link('b'), joint()),
 'cylinder of a negative radius': robot(link('a', visual=V(g='<cylinder radius="-0.1" length="0.2"/>'), collision=C(g='<cylinder radius="-0.1" length="0.2"/>')), link('b'), joint()),
 'cylinder of length zero': robot(link('a', visual=V(g='<cylinder radius="0.1" length="0"/>'), collision=C(g='<cylinder radius="0.1" length="0"/>')), link('b'), joint()),
 'prismatic, lower above upper': robot(link('a'), link('b'), joint(typ='prismatic', lim='<limit lower="0.2" upper="0.1" effort="1" velocity="1"/>')),
 'rod along an axis (0 1 1)': robot(link('a'), link('b', inert(ixx='0', iyy='1', izz='1')), joint()),
 'rod turned, 0.6 0.8 0': robot(link('a'), link('b', inert(ixx='0.64', iyy='0.36', izz='1', ixy='-0.48')), joint()),
 'rod turned, 0.48 0.6 0.64': robot(link('a'), link('b', inert(ixx='0.7696', iyy='0.64', izz='0.5904', ixy='-0.288', ixz='-0.3072', iyz='-0.384')), joint()),
 **{f'weights of 1 and 0.1 kg, {at} apart': robot(link('a', inert(ixx='0', iyy='0', izz='0')), link('b', inert(ixx='0', iyy='0', izz='0').replace('mass value="1"', 'mass value="0.1"')), joint(typ='fixed', lim='', o=f'<origin xyz="{at}"/>')) for at in ('0.15 0 0', '0.15 0 0.05', '0.12 0.03 0.05')},
}
env = dict(os.environ)
for name, text in cases.items():
    p = f'{D}/{name.replace(" ", "_").replace(",", "").replace("(", "").replace(")", "")}.urdf'; open(p, 'w').write(text)
    a = subprocess.run(['check_urdf', p], capture_output=True, text=True, env=env)
    said = [l.strip() for l in (a.stderr + a.stdout).splitlines() if 'rror' in l or 'arn' in l]
    b = subprocess.run(['gz', 'sdf', '-p', p], capture_output=True, text=True, env=env)
    gz = [re.sub(r'\x1b\[[0-9;]*m', '', l).strip() for l in (b.stderr).splitlines() if l.strip()][:2]
    print(f'{name:40s} check_urdf {"ok   " if a.returncode == 0 and "Successfully" in a.stdout else "ERROR"} {(said or [""])[0][:110]:110s} | gz {"ok   " if b.returncode == 0 and not any("rror" in x for x in gz) else "ERROR"} {" ".join(gz)[:150]}')
