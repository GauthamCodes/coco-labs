"""What ROS's reader (urdfdom, through check_urdf) and Gazebo's (gz sdf) do with odd but ordinary files: asked, not assumed. usage: urdf_odd.py > OUT.txt"""
import os
import re
import subprocess
import tempfile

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
env={'PATH':'/usr/local/bin:/usr/bin:/bin','HOME':os.environ['HOME']}
sh=lambda c: subprocess.run(['bash','-c','source /opt/ros/jazzy/setup.bash; '+c],capture_output=True,text=True,env=env)
for n,t in C.items():
    f=D+re.sub(r'\W+','_',n)+'.urdf'; open(f,'w').write(t)
    c=sh(f'check_urdf {f}'); g=sh(f'gz sdf -p {f}')
    pose=re.search(r"relative_to='(?:a|j|__root__)'>([^<]*)<",g.stdout); lim=re.search(r'<lower>([^<]*)</lower>',g.stdout); ma=re.findall(r'<mass>([^<]*)</mass>',g.stdout); geo=re.findall(r'<(box|sphere)>',g.stdout); ax=re.search(r'<axis>\s*<xyz>([^<]*)',g.stdout)
    ce=[l.strip() for l in (c.stdout+c.stderr).split('\n') if re.search('rror|nable|ould not|alformed',l)]; ge=[l.strip() for l in g.stderr.split('\n') if l.strip()]
    print(f"{n:32s} ROS {'reads' if c.returncode==0 and not ce else 'REFUSES: '+(ce or ['?'])[0][:80]:92s} Gazebo {'reads' if g.returncode==0 and '<model' in g.stdout else 'REFUSES'} {('pose '+pose[1][:16]) if pose else ''} {'lower '+lim[1] if lim else ''} mass {','.join(ma)} {','.join(geo)} {'axis '+ax[1] if ax else ''} {(ge or [''])[0][:90]}")
