"""30 fps pose scores. Reach parameters are shoulder lift, elbow bend, spread and wrist roll."""
import math
from gltf import Glb, RIG, bounds

# Each movement has its own terminal contact, leading paw, reach, rhythm and recovery.
# name: (hand, shoulder elevation, elbow flexion, lateral opening, wrist roll, length in frames)
SCORES = {
    'chip-shuffle':('l',32,60,-18,48,64),'phone-check':('l',24,105,-21,14,90),'yawn':('r',37,108,-18,8,108),
    'small-win':('r',49,75,21,0,46),'big-win':('both',120,47,37,12,76),'groan':('both',42,99,-15,8,75),
    'slump':('both',6,9,-2,4,88),'tip-dealer':('r',79,18,-11,53,52),'cash-in':('both',61,31,-12,17,78),
    'eat-watermelon':('both',36,106,-24,12,96),'paws-up':('both',88,75,41,85,67),
    'stretch':('both',134,16,29,6,112),'put-on-uniform':('l',56,78,-54,27,84),
    'greet':('r',62,63,31,37,57),'scan':('both',14,34,8,8,99),'prepare':('both',36,55,-18,16,57),
    'shoe-deal':('r',68,37,-27,16,47),'pitch':('r',80,14,16,69,34),'burn':('r',48,31,33,-23,40),
    'peek':('r',26,86,-28,-19,55),'hole-flip':('r',57,42,-6,134,51),'chip-cut':('r',44,44,7,18,45),
    'chip-stack':('both',43,61,-23,9,66),'color-up':('both',57,39,11,28,72),
    'pay-out':('r',71,23,23,10,52),'sweep':('r',66,29,-43,-24,56),'riffle':('both',32,65,-36,47,70),
    'strip':('both',39,58,-29,-32,62),'box-deck':('both',37,52,-32,10,49),
    'rotor-spin':('r',77,17,39,64,62),'ball-launch':('l',79,20,31,102,40),'dolly-place':('r',55,35,19,9,51),
    'clear-layout':('both',60,32,40,23,85),'stick-push':('both',78,12,-18,7,74),
    'stick-pull':('both',51,60,-24,-18,78),'offer-dice':('l',54,60,14,83,57),
    'baccarat-squeeze':('both',32,65,-33,92,112),'wheel-spin':('r',116,27,16,53,74),
    'keno-draw':('r',69,73,12,61,68),'tap-out':('l',24,34,29,-14,46),
    'board-turn':('r',62,27,2,148,61),'muck':('both',45,43,-38,-35,58),
    'split-hands':('both',63,28,36,34,74),'face-up-reveal':('l',54,46,19,161,63),
    'war-redeal':('l',78,21,10,34,51),'cup-shake':('both',45,66,-15,18,69),
    'cup-uncover':('r',73,68,17,27,70),'point':('r',79,13,23,13,49),'ticket-write':('r',41,55,-25,37,71),
    'ticket-pass':('l',74,17,7,22,49),'collect-commission':('r',38,66,-17,28,72),
    'arms-crossed':('both',22,103,-62,10,110),'earpiece-touch':('l',61,122,9,39,72),
    'stare':('both',1,13,-3,0,144),'beckon':('l',55,72,12,62,76),'clipboard-note':('r',32,74,-29,19,94),
    'step-into-ring':('both',32,26,37,19,51),'bark':('both',19,36,26,14,38),
    'shoulder-escort':('l',80,25,32,-15,83),'door-point':('r',80,12,52,23,74),
    'take-order':('r',34,76,-19,15,80),'serve':('l',62,32,11,7,78),'swerve':('l',40,54,31,8,66),
    'tray-spin':('l',72,61,23,123,94),'cigar-puff':('r',49,109,-21,21,107),
    'smoke-ring':('r',35,72,27,37,115),'ash-tap':('r',61,45,23,-45,62),'chip-toss':('r',75,36,30,84,47),
    'bored-yawn':('l',39,118,-12,28,128),'count-bills':('both',37,60,-25,32,89),'coin-flip':('r',46,82,9,67,60),
    'slow-beckon':('r',47,70,17,48,119),'envelope-slide':('l',76,16,-4,5,81),
    'pillar-lean':('r',67,74,51,-15,134),'path-block':('both',27,22,66,17,83),
    'knuckle-crack':('both',36,91,-54,47,69),'tie-straighten':('r',35,100,-41,15,66),
    'drink-sip':('l',42,111,-19,38,88),'sleeve-twitch':('l',17,52,23,42,42),
    'calculator-tap':('r',34,67,-46,31,76),'gloat':('both',45,82,33,19,82),'sulk':('both',13,52,-18,4,98),
    'gawk':('l',60,107,20,11,95),'cheer':('both',128,35,32,21,64),'high-five':('r',110,23,27,76,48),
    'lever-pull':('r',76,52,16,24,60),'button-slap':('r',63,19,-8,-10,37),'ticket-out':('l',54,33,6,46,53),
    'chat':('l',35,61,32,67,96),'read-paper':('both',45,70,-17,23,142),'nod-off':('both',24,59,-11,7,153),
    'welcome':('both',48,38,53,74,88),'guide-guest':('r',72,23,59,72,91),
    'count':('both',36,54,-18,47,82),'stamp':('r',55,34,-5,14,47),'slide-rack':('both',71,23,-11,9,81),
    'clipboard-tap':('r',43,63,-39,29,65),'stamp-timecard':('r',47,44,-21,21,53),
}
GAITS = {
    # speed, stride angle, hip sway, arm swing, cycle frames
    'walk':(.8,27,5,18,36),'trot':(1.6,40,7,31,24),'brisk-walk':(.95,30,3,16,30),
    'patrol':(.58,21,3,4,49),'in-step-walk':(.75,29,4,21,41),'tray-glide':(.77,22,2,8,38),
    'strut':(.63,24,6,11,46),'swagger':(.78,30,8,20,42),'amble':(.68,25,6,15,42),
    'escorted-walk':(.67,23,3,6,43),'stairs-up':(.65,39,5,20,43),'stairs-down':(.65,34,4,17,44),
    'wade-in':(.45,36,7,7,54),'start':(.8,25,4,15,32),'stop':(.8,25,4,16,34),'step-in':(.8,26,3,13,33),
}
REST = {'idle','seated-idle','sit-on-stool','stand-from-stool','lean-on-rail','turn-left','turn-right','float',
        'climb-out','shake-off','soak','bench-sit','booth-sit','yuzu-soak','clear-hands'}


def quaternion(e):
    x,y,z=(math.radians(i)*.5 for i in e)
    a,b,c=math.cos(x),math.cos(y),math.cos(z)
    d,f,g=math.sin(x),math.sin(y),math.sin(z)
    return (d*b*c+a*f*g,a*f*c-d*b*g,a*b*g+d*f*c,a*b*c-d*f*g)


def add_tracks(glb, name, frames, poses, extras):
    assert len(frames)==len(poses) and frames==sorted(set(frames))
    anim={'name':name,'samplers':[],'channels':[],'extras':extras}
    times=[(t/30,) for t in frames]
    time=glb.accessor(times,**bounds(times))
    for name in sorted(set().union(*(p.keys() for p in poses))):
        bone,_,path=name.partition(':')
        translation=path=='translation'
        rest = glb.nodes[glb.names.index(bone)]['translation'] if translation else (0,0,0)
        values=[p.get(name,rest) for p in poses]
        values=values if translation else [quaternion(v) for v in values]
        # Keep quaternion interpolation on one hemisphere, including wrist turns.
        for i in range(1,len(values)):
            if not translation and sum(a*b for a,b in zip(values[i-1],values[i]))<0:
                values[i]=tuple(-a for a in values[i])
        anim['channels'].append({'sampler':len(anim['samplers']), 'target':{'node':glb.names.index(bone),'path':path or 'rotation'}})
        anim['samplers'].append({'input':time,'output':glb.accessor(values),'interpolation':'LINEAR'})
    glb.doc.setdefault('animations',[]).append(anim)


def gait(name):
    speed,stride,sway,swing,frames=GAITS[name]
    result=[]
    for step in range(9):
        phase=step*math.pi/4
        move=math.sin(phase)
        amplitude=step/8 if name in ('start','step-in') else 1-step/8 if name=='stop' else 1
        move*=amplitude
        p={'hips':(0,-move*sway,move*sway),'hips:translation':(.011*move,.57+.019*abs(move),0),
           'spine_02':(5 if name=='swagger' else 0,move*sway,-move*sway*.65),'head':(-2,move*1.5,move*1.6)}
        for side,sign in [('l',1),('r',-1)]:
            v=move*sign
            p['thigh_'+side]=(-stride*v,0,0)
            p['shin_'+side]=(max(0,v)*(37 if name in ('stairs-up','wade-in') else 24),0,0)
            p['foot_'+side]=(stride*.52*v,0,0)
            p['upper_arm_'+side]=(v*swing,0,sign*5)
            p['forearm_'+side]=(-16-9*max(0,-v),0,0)
        if name=='patrol':
            for side,z in [('l',-19),('r',19)]:
                p['upper_arm_'+side]=(30,0,z); p['forearm_'+side]=(-33,0,z)
        if name=='tray-glide':
            p['upper_arm_l']=(-29,0,7); p['forearm_l']=(-63,0,0); p['wrist_l']=(91,0,-4)
        result.append(p)
    return [round(frames*i/8) for i in range(9)],result,{'authoredSpeed':speed}


def rest(name):
    duration=84 if name=='clear-hands' else 116
    poses=[]
    for index in range(9):
        t=index/8
        wave=math.sin(math.tau*t)
        pulse=math.sin(math.pi*t)
        p={'spine_02':(-1.5+1.6*wave,0,0),'jaw':(max(0,wave)*4,0,0),'ear_r_02':(wave*4,0,wave*5)}
        if name=='clear-hands':
            lift=[0,.7,1,1,1,1,1,.7,0][index]
            roll=[0,15,70,85,10,-82,-84,-53,0][index]
            for side,sign in [('l',1),('r',-1)]:
                p['upper_arm_'+side]=(-55*lift,0,sign*34*lift)
                p['forearm_'+side]=(-61*lift,sign*roll,0)
                p['wrist_'+side]=(18*lift,0,0)
                for j in range(4):
                    p[f'finger_{side}_0{j+1}']=(9*lift,0,sign*(j-1.5)*13*lift)
        elif name in ('sit-on-stool','stand-from-stool','seated-idle','bench-sit','booth-sit'):
            sit=t if name in ('sit-on-stool','bench-sit') else 1-t if name=='stand-from-stool' else 1
            p.update({'hips:translation':(0,.57-.165*sit,-.06*sit),'head':(-4*sit+wave*2,0,0)})
            for side in ('l','r'):
                p['thigh_'+side]=(-77*sit,0,0); p['shin_'+side]=(82*sit,0,0)
                p['upper_arm_'+side]=(-31*sit,0,0);p['forearm_'+side]=(-42*sit,0,0)
        elif name in ('turn-left','turn-right'):
            sign=1 if name.endswith('left') else -1
            p.update(hips=(0,sign*24*pulse,0),head=(0,sign*37*pulse,0))
            p['thigh_l']=(-18*pulse,sign*24*pulse,0);p['thigh_r']=(17*pulse,-sign*17*pulse,0)
        elif name in ('soak','yuzu-soak','float'):
            p['hips:translation']=(0,.57+wave*.017,-.025)
            p['spine_02']=(-12+wave*2,0,0);p['head']=(-7,0,wave*2)
            for side,sign in [('l',1),('r',-1)]:
                p['upper_arm_'+side]=(-21+sign*wave*7,0,sign*(52 if name=='float' else 19))
                p['forearm_'+side]=(-22,0,0)
        elif name=='shake-off':
            p['head']=(3,math.sin(t*math.tau*3)*22*pulse,wave*4)
            p['spine_03']=(0,-wave*16,pulse*3)
        elif name in ('climb-out','lean-on-rail'):
            factor=pulse if name=='climb-out' else .85+.05*wave
            p['spine_01']=(22*factor,0,0)
            for side in ('l','r'):
                p['upper_arm_'+side]=(-69*factor,0,0);p['forearm_'+side]=(-24*factor,0,0)
            if name=='climb-out':
                p['thigh_l']=(-53*pulse,0,0);p['shin_l']=(64*pulse,0,0)
        poses.append(p)
    return [round(duration*i/8) for i in range(9)],poses,{}


def gesture(name):
    hand,reach,bend,spread,roll,frames=SCORES[name]
    markers=[0,.14,.30,.49,.62,.77,1]
    grip,contact,release=(round(frames*markers[i])/30 for i in (2,3,5))
    strokes=[0,-.10,.37,1,.95,.48,0]
    if name in ('riffle','strip','ticket-write','count','count-bills','chip-shuffle','calculator-tap','cup-shake'):
        markers=[0,.14,.30,.41,.49,.56,.62,.70,.77,1]
        strokes=[0,-.06,.61,.96,.77,1,.81,.98,.59,0]
    if name in ('stare','read-paper','arms-crossed','path-block','pillar-lean','nod-off'):
        strokes=[.80,.84,.88,.96,1,.90,.80]
    poses=[]
    for i,(t,amount) in enumerate(zip(markers,strokes)):
        p={'head':(5*amount,-8*amount if hand=='r' else 8*amount,0),
           'spine_02':(8*amount,(-5 if hand=='r' else 5)*amount,0)}
        for side,sign in [('l',1),('r',-1)]:
            active=hand in (side,'both')
            a=amount if active else .16*amount
            p['upper_arm_'+side]=(-reach*a,(-8 if name=='sweep' else 4)*a*sign,spread*a*sign)
            p['forearm_'+side]=(-bend*a,sign*roll*.35*a,0)
            p['wrist_'+side]=(9*a,sign*roll*.65*a,0)
            if active:
                curl=0 if t<.14 or t>=.77 else min(1,(t-.14)/.16)
                for j in range(4):
                    point=name in ('point','door-point','calculator-tap','button-slap')
                    p[f'finger_{side}_0{j+1}']=((0 if point and j==1 else -26-j*4)*curl,0,0)
        if name in ('gawk','stare','scan'):
            p['head']=(-3,amount*(34 if name!='stare' else 8),0)
        if name in ('slump','sulk','groan','nod-off'):
            p['head']=(amount*(25+10*t),0,-4*amount);p['spine_01']=(17*amount,0,0)
        if name in ('cigar-puff','smoke-ring','bark','yawn','bored-yawn'):
            p['jaw']=((28 if 'yawn' in name or name=='bark' else 8)*amount,0,0)
            p['head']=(-10*amount,4*amount,0)
        if name=='swerve':
            p['hips:translation']=(.092*amount,.57-.035*amount,0)
            p['spine_01']=(0,0,19*amount)
        if name=='lever-pull' and t>.49:
            p['upper_arm_r']=(-35*amount,0,-12*amount)
            p['forearm_r']=(-89*amount,0,0)
        if name in ('serve','tray-spin'):
            p['wrist_l']=(reach*amount+bend*amount,roll*amount,0)

        if name in ('knuckle-crack','read-paper','calculator-tap'):
            # These paired reaches are fitted together so that the palms meet the prop.
            fit={'knuckle-crack':[(-5,27,2),(-46,8,27),(-56,5,0),(34,-15,-4)],
                 'read-paper':[(-17,0,39),(-47,18,47),(-73,24,-29),(112,-5,-52)],
                 'calculator-tap':[(-28,26,42),(-39,14,44),(-55,28,-50),(70,-25,-49)]}[name]
            lift=max(.92,amount) if name=='read-paper' else min(1,max(0,amount))
            p['spine_02']=(0,0,0);p['head']=(9*lift,0,0)
            for side,mirror in [('r',1),('l',-1)]:
                for bone,(x,y,z) in zip(['shoulder','upper_arm','forearm','wrist'],fit):
                    p[bone+'_'+side]=(x*lift,y*lift*mirror,z*lift*mirror)
            if name=='calculator-tap':
                p['finger_r_02']=(-8 if i%2 else 16,0,0)
        if name=='drink-sip':
            p['spine_02']=(0,0,0);p['head']=(0,0,0)
            for bone,angles in {'shoulder_l':(-44,-14,-39),'upper_arm_l':(-47,6,7),
                                'forearm_l':(-46,-40,3),'wrist_l':(26,12,-12)}.items():
                p[bone]=tuple(v*amount for v in angles)
        if name in ('cigar-puff','smoke-ring','ash-tap'):
            # Lip and tip contacts were fitted to the bind-pose muzzle and actual palm pivot.
            mouth={'shoulder_r':(-49.8,14.2,41.6),'upper_arm_r':(-46.3,-6.3,-4.8),
                   'forearm_r':(-43.8,40.6,-2.7),'wrist_r':(27.9,-12.2,12.0)}
            ash={'shoulder_r':(-9,0,3),'upper_arm_r':(-63,-10,-18),
                 'forearm_r':(-18,32,5),'wrist_r':(21,10,-29)}
            p['spine_02']=(0,0,0);p['head']=(0,0,0)
            lift=[.08,.13,.58,1,1,.54,.08][i]
            for bone in mouth:
                if name=='ash-tap':
                    # Leave the lips, tap the outer edge of the tray, return to the lips.
                    p[bone]=tuple(a+(b-a)*lift for a,b in zip(mouth[bone],ash[bone]))
                else:
                    p[bone]=tuple(a*lift for a in mouth[bone])
            if name=='ash-tap' and i==4:
                p['wrist_r']=(32,10,-36)
            if name=='smoke-ring' and i>=4:
                p['head']=(-5*(i-3),0,0)
        if name in ('ticket-write','cup-shake','calculator-tap') and .3<t<.77:
            p['wrist_r']=(11*(1 if i%2 else -1),roll*.6,9*math.sin(i))
        poses.append(p)
    events=[{'type':event,'time':time,'hand':hand} for event,time in [('grip',grip),('contact',contact),('release',release)]]
    return [round(frames*t) for t in markers],poses,{'events':events}


def library(roles, glb=None, filename="motion.glb"):
    glb=glb or Glb(RIG['bones'])
    clips={}
    for role,names in roles.items():
        if role=='bird':
            continue
        for action in names:
            if action in GAITS:
                frames,poses,extras=gait(action)
                category='locomotion'
            elif action in REST:
                frames,poses,extras=rest(action)
                category='pose'
            else:
                frames,poses,extras=gesture(action)
                category='deal' if role=='dealer' else 'action'
            name=f'capy.{role}.{category}.{action}'
            add_tracks(glb,name,frames,poses,extras)
            clips[f'{role}/{action}']={'name':name,'duration':frames[-1]/30,**extras}
    glb.write(filename)
    return clips


def bird_asset():
    from gltf import Sculpture
    bones=[('bird_root',None,[0,0,0]),('breast','bird_root',[0,.075,0]),('crown','breast',[0,.045,.049]),
           ('wing_l','breast',[.041,.021,-.003]),('wing_r','breast',[-.041,.021,-.003]),('fan','breast',[0,.005,-.061])]
    glb=Glb(bones)
    m=Sculpture(glb)
    m.oval('breast','mint',(0,.082,0),(.06,.064,.091))
    m.oval('crown','felt',(0,.145,.058),(.051,.049,.053))
    m.oval('crown','brass',(0,.137,.108),(.022,.014,.037),5,2)
    for sign,side in [(1,'l'),(-1,'r')]:
        m.oval('wing_'+side,'felt',(sign*.05,.088,-.031),(.018,.034,.08),6,3)
        m.oval('crown','eye',(sign*.043,.157,.079),(.011,.012,.01),5,2)
        m.box('breast','muzzle',(sign*.028,.019,.012),(.007,.019,.011))
        m.box('breast','muzzle',(sign*.028,.006,.029),(.012,.004,.024))
    m.oval('fan','plum',(0,.076,-.107),(.027,.013,.071),6,2)
    glb.add_mesh(m)
    for action,heights,flaps in [('land',[.24,.14,.055,0,.009,0],[65,-24,49,7,14,0]),
                                 ('hop',[0,.014,.069,.085,.035,0],[0,9,21,22,12,0]),
                                 ('fly-off',[0,-.009,.027,.095,.176,.311],[0,41,-23,76,-26,64])]:
        poses=[{'bird_root:translation':(0,y,0),'wing_l':(0,0,flap),'wing_r':(0,0,-flap),'fan':(-flap*.2,0,0)}
               for y,flap in zip(heights,flaps)]
        add_tracks(glb,'bird.garden.action.'+action,[0,4,9,14,19,26],poses,{})
    glb.write('bird.glb')
