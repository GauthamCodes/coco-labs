"""What ROS's reader (urdfdom, through check_urdf) and Gazebo's (gz sdf) do with odd but ordinary files: asked, not assumed. usage: urdf_odd.py > OUT.txt"""
import os
import re
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor

D = tempfile.mkdtemp() + '/'
IN='<inertial><mass value="1"/><inertia ixx="0.1" iyy="0.1" izz="0.1" ixy="0" ixz="0" iyz="0"/></inertial>'
def bot(joint='', link='', head='<?xml version="1.0"?>\n', more='', b=IN):
    return f'''{head}<robot name="bot">
<link name="a">{IN}</link>
<link name="b">{b}{link}</link>
<joint name="j" type="revolute"><parent link="a"/><child link="b"/>{joint or '<origin xyz="0.1 0.2 0.3" rpy="0 0 0"/>'}<axis xyz="0 0 1"/><limit lower="-1" upper="1" effort="1" velocity="1"/></joint>
{more}</robot>
'''
V=lambda s: bot(joint=f'<origin xyz="{s}" rpy="0 0 0"/>')
SH=lambda s: bot(link=f'<visual>{s}<geometry><box size="1 1 1"/></geometry></visual>')
C={'spaces':V('0.1 0.2 0.3'),'two spaces':V('0.1  0.2   0.3'),'space first':V(' 0.1 0.2 0.3'),'space last':V('0.1 0.2 0.3 '),'tab between':V('0.1\t0.2\t0.3'),'tab first':V('\t0.1 0.2 0.3'),'tab last':V('0.1 0.2 0.3\t'),
 'line break between':V('0.1\n0.2 0.3'),'line break last':V('0.1 0.2 0.3\n'),'line break and spaces':V('0.1\n    0.2 0.3'),
 'mass with a tab':bot(b='<inertial><mass value="\t1"/><inertia ixx="0.1" iyy="0.1" izz="0.1" ixy="0" ixz="0" iyz="0"/></inertial>'),'mass with a space last':bot(b='<inertial><mass value="1 "/><inertia ixx="0.1" iyy="0.1" izz="0.1" ixy="0" ixz="0" iyz="0"/></inertial>'),
 'two origins in a joint':bot(joint='<origin xyz="0.25 0 0"/><origin xyz="0.5 0 0"/>'),'two axes':bot().replace('<axis xyz="0 0 1"/>','<axis xyz="0 0 1"/><axis xyz="1 0 0"/>'),'two limits':bot().replace('<limit lower="-1"','<limit lower="-2" upper="2" effort="1" velocity="1"/><limit lower="-1"'),
 'two parents':bot().replace('<parent link="a"/>','<parent link="a"/><parent link="b"/>'),'two inertials':bot(b=IN+IN.replace('value="1"','value="5"')),'two masses':bot(b=IN.replace('<mass value="1"/>','<mass value="1"/><mass value="5"/>')),
 'two geometries':bot(link='<visual><geometry><box size="1 1 1"/></geometry><geometry><sphere radius="0.5"/></geometry></visual>'),'two shapes in one geometry':bot(link='<visual><geometry><box size="1 1 1"/><sphere radius="0.5"/></geometry></visual>'),
 'Origin':bot(joint='<Origin xyz="0.25 0 0"/>'),'Joint':bot(more='<Joint name="k" type="fixed"><parent link="a"/><child link="b"/></Joint>\n'),
 'self follow':bot().replace('</joint>','<mimic joint="j"/></joint>'),'floating':bot().replace('revolute','floating'),'planar':bot().replace('revolute','planar'),
 'follows a fixed one':bot(more=f'<link name="c">{IN}</link><joint name="f" type="fixed"><parent link="a"/><child link="c"/></joint>').replace('<limit lower="-1"','<mimic joint="f"/><limit lower="-1"'),
 'blank first line':bot(head='\n<?xml version="1.0"?>\n'),'comment first':bot(head='<!-- mine -->\n<?xml version="1.0"?>\n'),'no declaration':bot(head=''),
 'xacro namespace only':bot().replace('<robot name','<robot xmlns:xacro="http://ros.org/wiki/xacro" name'),
 'limit without lower and upper':bot().replace('lower="-1" upper="1" ',''),'inertia with a word more':bot(b=IN.replace('ixx=','colour="red" ixx=')),
}
S = '<sensor name="{}" type="gpu_lidar"><update_rate>5</update_rate></sensor>'
BOX = '<visual>{}<geometry><box size="1 1 1"/></geometry>{}</visual>'
ALSO = {
 # a number that ROS cannot read costs what it stands in: the whole robot in a joint, one part of a link elsewhere
 'tab in a visual': bot(link=BOX.format('<origin xyz="0.1\t0 0"/>', '')), 'tab in a box': bot(link=BOX.format('', '').replace('1 1 1', '1\t1 1')),
 'tab in a collision': bot(link=BOX.format('<origin xyz="0.1\t0 0"/>', '').replace('visual', 'collision')), 'tab in an inertial': bot(b=IN.replace('<mass', '<origin xyz="0\t0 0"/><mass')),
 'tab in an axis': bot().replace('"0 0 1"', '"0\t0 1"'), 'space after a limit': bot().replace('upper="1"', 'upper="1 "'),
 # names
 'two materials of one name': bot(more='<material name="r"><color rgba="1 0 0 1"/></material><material name="r"><color rgba="0 1 0 1"/></material>'),
 'the same material in two parts': bot(link=BOX.format('', '<material name="r"><color rgba="1 0 0 1"/></material>') + BOX.format('', '<material name="r"><color rgba="0 1 0 1"/></material>')),
 'joint named as a part': bot().replace('joint name="j"', 'joint name="b"'), 'a moved part called world': bot().replace('name="b"', 'name="world"').replace('link="b"', 'link="world"'),
 'the base called world': bot().replace('name="a"', 'name="world"').replace('link="a"', 'link="world"'), 'part a::b': bot().replace('name="b"', 'name="a::b"').replace('link="b"', 'link="a::b"'),
 'part __b__': bot().replace('name="b"', 'name="__b__"').replace('link="b"', 'link="__b__"'), 'joint __j__': bot().replace('name="j"', 'name="__j__"'), 'joint a::j': bot().replace('name="j"', 'name="a::j"'),
 # a world, a base without mass on it, and an arm
 'a base without mass on a world': f'<robot name="bot"><link name="world"/><link name="a"/><link name="b">{IN}</link><joint name="f" type="fixed"><parent link="world"/><child link="a"/></joint><joint name="j" type="revolute"><parent link="a"/><child link="b"/><axis xyz="0 0 1"/><limit lower="-1" upper="1" effort="1" velocity="1"/></joint></robot>',
 'a base with mass on a world': f'<robot name="bot"><link name="world"/><link name="a">{IN}</link><link name="b">{IN}</link><joint name="f" type="fixed"><parent link="world"/><child link="a"/></joint><joint name="j" type="revolute"><parent link="a"/><child link="b"/><axis xyz="0 0 1"/><limit lower="-1" upper="1" effort="1" velocity="1"/></joint></robot>',
 'no part has mass': bot(b='').replace(IN, ''),
 'a base without mass on a world, and a fixed part with mass': f'<robot name="bot"><link name="world"/><link name="a"/><link name="b">{IN}</link><joint name="f" type="fixed"><parent link="world"/><child link="a"/></joint><joint name="g" type="fixed"><parent link="a"/><child link="b"/></joint></robot>',
 'a base without mass alone on a world': '<robot name="bot"><link name="world"/><link name="a"/><joint name="f" type="fixed"><parent link="world"/><child link="a"/></joint></robot>',
 # axes, limits, followers
 'axis without xyz': bot().replace('<axis xyz="0 0 1"/>', '<axis/>'), 'axis of zeros': bot().replace('"0 0 1"', '"0 0 0"'), 'no axis': bot().replace('<axis xyz="0 0 1"/>', ''), 'axis with a space first': bot().replace('"0 0 1"', '" 0 0 1"'),
 'effort -1': bot().replace('effort="1"', 'effort="-1"'), 'velocity -1': bot().replace('velocity="1"', 'velocity="-1"'), 'follows nobody': bot().replace('</joint>', '<mimic joint="k"/></joint>'),
 # colours
 'a colour without a name': bot(link=BOX.format('', '<material><color rgba="1 0 0 1"/></material>')), 'a colour with tabs': bot(link=BOX.format('', '<material name="r"><color rgba="1\t0\t0\t1"/></material>')),
 'a colour with two spaces': bot(link=BOX.format('', '<material name="r"><color rgba="1  0 0  1"/></material>')), 'a colour with tabs at the top': bot(more='<material name="r"><color rgba="1\t0\t0\t1"/></material>'),
 # a prefix that nobody declared
 'a prefix at the top': bot(more='<my:note a="1"/>'), 'a prefix in a part': bot(link='<my:note/>'), 'a prefixed attribute': bot().replace('<link name="b">', '<link name="b" my:note="1">'),
 # sensors
 'sensor for a part': bot(more=f'<gazebo reference="b">{S.format("s")}</gazebo>'), 'sensor in a part': bot(link=S.format('s')), 'sensor at the top': bot(more=S.format('s')), 'sensor in <gazebo> without a part': bot(more=f'<gazebo>{S.format("s")}</gazebo>'),
 'sensor for a joint that moves': bot(more=f'<gazebo reference="j">{S.format("s")}</gazebo>'), 'sensor for a fixed joint': bot(more=f'<link name="c">{IN}</link><joint name="f" type="fixed"><parent link="a"/><child link="c"/></joint><gazebo reference="f">{S.format("s")}</gazebo>'),
 'two sensors of one name': bot(more=f'<gazebo reference="b">{S.format("s")}</gazebo><gazebo reference="b">{S.format("s")}</gazebo>'), 'sensors of one name on two parts': bot(more=f'<gazebo reference="a">{S.format("s")}</gazebo><gazebo reference="b">{S.format("s")}</gazebo>'),
 'sensors of one name on parts fixed together': bot(more=f'<link name="c">{IN}</link><joint name="f" type="fixed"><parent link="a"/><child link="c"/></joint><gazebo reference="a">{S.format("s")}</gazebo><gazebo reference="c">{S.format("s")}</gazebo>'),
}
env={'PATH':'/usr/local/bin:/usr/bin:/bin','HOME':os.environ['HOME']}
sh=lambda c: subprocess.run(['bash','-c','source /opt/ros/jazzy/setup.bash; '+c],capture_output=True,text=True,env=env)
def ask(case):
    n, t = case
    f=D+re.sub(r'\W+','_',n)+'.urdf'; open(f,'w').write(t)
    c=sh(f'check_urdf {f}'); g=sh(f'gz sdf -p {f}'); x=g.stdout
    said=[l.strip() for l in (c.stdout+c.stderr).split('\n') if re.search('rror|nable|ould not|alformed|not unique|must',l)]
    ros='reads' if c.returncode==0 and not said else f"{'reads, but' if c.returncode==0 else 'REFUSES'}: {said[-1] if said else '?'}"
    err=[l.strip() for l in g.stderr.split('\n') if l.strip() and 'Error Code' in l]
    has={'visuals':len(re.findall('<visual ',x)),'collisions':len(re.findall('<collision ',x)),'masses':','.join(re.findall(r'<mass>([^<]*)</mass>',x)),'sensors':len(re.findall('<sensor ',x))}
    pose=re.search(r"relative_to='(?:a|j|__root__)'>([^<]*)<",x); ax=re.search(r'<axis>\s*<xyz>([^<]*)',x); lim=re.search(r'<lower>([^<]*)</lower>',x)
    more=[f'pose {" ".join(str(round(float(v), 4)) for v in pose[1].split()[:3])}' if pose else '', f'axis {ax[1]}' if ax else '', f'lower {lim[1]}' if lim else '']+[f'{k} {v}' for k,v in has.items() if v]
    gz=('reads' if g.returncode==0 and '<model' in x else 'REFUSES')
    return f"{n:44s} ROS {ros[:118]:118s} Gazebo {gz:8s}" + (re.sub(r'^.*?(Error Code \d+): (?:Msg: )?', r'\1: ', err[0])[:120] if err and gz != 'reads' else ', '.join(m for m in more if m))
with ThreadPoolExecutor(4) as pool:
    for line in pool.map(ask, {**C, **ALSO}.items()):
        print(line)
