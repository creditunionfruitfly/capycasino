"""Silhouettes and wardrobe. Distances are world-space metres in the rest pose."""
import math
from gltf import Glb, RIG, Sculpture

# Fur, jacket, accent, headgear, signature accessory, width, height.
STYLES = {
    'crew-cravat': ('muzzle','felt','mint','pillbox','cravat',.98,1),
    'crew-brass': ('furHoney','slate','brass','peaked','armband',1.06,.99),
    'crew-ribbon': ('furLight','vestShadow','cream','green-visor','kerchief',1.025,1),
    'crew-mint': ('furShadow','felt','mint','cap','waistcoat',.96,1.025),
    'crew-sash': ('furLight','plum','brass','peaked','kerchief',1.07,.98),
    'crew-plum': ('muzzle','vestShadow','mint','pillbox','armband',.97,1.02),
    'crew-slate': ('furHoney','slateShadow','cream','green-visor','cravat',1.035,1),
    'crew-gold': ('furShadow','slate','highlight','cap','waistcoat',.965,1.035),
    'citrus-bartender': ('furShadow','cream','felt','none','apron',1.05,1.01),
    'vip-cashier': ('furHoney','plum','brass','green-visor','stamp',1.02,1.035),
    'you': ('furHoney','felt','cream','cap','chips',1,1),
    'clover': ('furHoney','vest','brass','visor','badge',1,1),
    'basil': ('furShadow','vest','brass','visor','pocket',.94,1.035),
    'fennel': ('furLight','vest','brass','visor','badge',1.065,.98),
    'sorrel': ('muzzle','vest','brass','visor','pocket',.96,1.02),
    'truffle': ('furShadow','vestShadow','brass','visor','badge',1.075,1.015),
    'tansy': ('furLight','vest','brass','visor','pocket',.94,.96),
    'mrs-tusk': ('muzzle','charcoal','brass','none','earpiece',1.04,1.04),
    'mr-marlowe': ('furShadow','plum','brass','none','earpiece',.98,1.07),
    'boulder': ('furHoney','charcoal','brass','none','radio',1.18,1.08),
    'brick': ('furShadow','charcoal','vest','cap','radio',1.15,1.03),
    'gravel': ('muzzle','plum','cream','none','radio',1.12,1.07),
    'pebble': ('furLight','charcoal','mint','cap','radio',1.09,.96),
    'officer-doze': ('muzzle','plum','brass','peaked','paper',1.04,.98),
    'primrose': ('furLight','vestShadow','brass','pillbox','braid',.95,1.045),
    'spritz': ('furHoney','cream','vest','peaked','tray',.96,1),
    'fizz': ('furLight','cream','felt','pillbox','tray',.94,.98),
    'lime': ('furShadow','felt','mint','none','tray',1.005,1.03),
    'penny': ('furLight','felt','brass','green-visor','stamp',.97,.99),
    'ms-ledger': ('muzzle','felt','mint','none','clipboard',1.01,1.01),
    'the-baroness': ('furLight','vestShadow','cream','pillbox','stole',1.08,1.04),
    'admiral-reed': ('muzzle','plum','brass','peaked','medals',1.09,1.055),
    'the-big-cheese': ('furShadow','slate','brass','none','ring',1.23,1.15),
    'knuckles': ('furShadow','nose','cream','fedora','cuffs',1.15,1.05),
    'pinstripe': ('furHoney','plum','cream','fedora','pinstripes',.96,1.07),
    'mudslide': ('muzzle','felt','brass','fedora','tumbler',1.1,1.02),
    'lefty': ('furLight','vestShadow','highlight','fedora','sleeve',.96,.99),
    'accountant': ('furHoney','charcoal','mint','fedora','calculator',.97,1.03),
    'regulars': ('furHoney','vest','highlight','sunhat','print',1,1),
    'tour-groups': ('furLight','felt','mint','cap','camera',.98,1),
    'onsen-guests': ('muzzle','cream','felt','yuzu','sash',1.035,.98),
}


def sculpt(style, lod):
    fur, jacket, accent, hat, prop, width, height = style
    glb = Glb(RIG['bones'])
    m = Sculpture(glb)
    n = (16, 10, 5)[lod]
    s = (13, 7, 4)[lod]
    bands = (7, 4, 2)[lod]
    torso_bones = [('hips',.57),('spine_01',.75),('spine_02',.94),('spine_03',1.12)]
    def spine(p):
        y = p[1]
        for (a, low), (b, high) in zip(torso_bones, torso_bones[1:]):
            if y <= high:
                w = round(255*max(0, (y-low)/(high-low)))
                return [(a, 255-w),(b,w)]
        return 'spine_03'

    def plaque(bone, color, points, morph=None):
        for i in range(1, len(points)-1):
            m.tri([points[0],points[i],points[i+1]],bone,color,morph)

    def disc(bone, color, x,y,z, rx, ry, cnt=6, morph=None):
        pts = [(x+rx*math.cos(i*math.tau/cnt), y+ry*math.sin(i*math.tau/cnt),z) for i in range(cnt)]
        plaque(bone,color,pts,morph)

    def o(bone,color,center,size,segments=s,rings=bands,morph=None):
        m.oval(bone,color,center,size,segments,rings,morph)

    # Broad trousers taper at the ankles. Feet have a blunt fan of three toes.
    for sign, side in [(1,'l'),(-1,'r')]:
        x = sign*.18
        leg = lambda p: 'thigh_'+side if p[1]>.27 else 'shin_'+side
        leg_sections=[(x,.10,.005,.094,.10),(x,.23,0,.12,.14),(x,.44,-.018,.152,.17),(x,.57,-.015,.143,.155)]
        m.loft(leg,'charcoal',[leg_sections[0],leg_sections[1],leg_sections[-1]] if lod==2 else leg_sections,s)
        o('foot_'+side,'paw',(x,.065,.09),(.12,.061,.149),s,3 if lod<2 else 2)
        for j in range(3):
            toe = sign*(j-1)*.065
            if lod<2:
                o(f'toe_{side}_0{j+1}','cream' if hat=='fedora' else 'paw',(x+toe,.043,.192-.019*abs(j-1)),(.037,.032,.073),5,2)
            else:
                disc('foot_'+side,'cream' if hat=='fedora' else 'nose',x+toe,.045,.213,.021,.012,3)
    coat=[(0,.48,0,.245*width,.17),(0,.56,0,.304*width,.23),(0,.80,0,.316*width,.254),
          (0,1.03,.01,.282*width,.213),(0,1.115,.02,.244*width,.177),(0,1.17,.025,.17,.13)]
    m.loft(spine,jacket,[coat[i] for i in (0,2,3,5)] if lod==2 else coat,n)
    o('neck',fur,(0,1.23,.055),(.174,.161,.175),s,2)
    # A tailored shirt front sits between two peaked lapels, following the chest curvature.
    def front(x,y):
        # Evaluate the curved jacket front so shirt, pockets and lapels lie on the cloth.
        rings=[(.48,.245,.17,0),(.56,.304,.23,0),(.80,.316,.254,0),(1.03,.282,.213,.01),
               (1.115,.244,.177,.02),(1.17,.17,.13,.025)]
        for (a,ra,da,za),(b,rb,db,zb) in zip(rings,rings[1:]):
            if y<=b:
                t=max(0,(y-a)/(b-a));r=(ra+(rb-ra)*t)*width
                return za+(zb-za)*t+(da+(db-da)*t)*math.sqrt(max(0,1-(x/r)**2))+.008
        return .15

    def cloth(color,coords):
        pts=[(x,y,front(x,y)) for x,y in coords]
        if (coords[1][0]-coords[0][0])*(coords[2][1]-coords[0][1]) < (coords[1][1]-coords[0][1])*(coords[2][0]-coords[0][0]):
            pts.reverse()
        plaque(spine,color,pts)

    # The white bib is cut in horizontal sections, following the belly and shoulders.
    bib=[(.005,.807),(.070,.941),(.111,1.035),(.154,1.126)]
    for (a,ya),(b,yb) in zip(bib,bib[1:]):
        for sign in [-1,1]:
            cloth('cream',[(0,ya),(sign*a,ya),(sign*b,yb),(0,yb)])
    for sign in [-1,1]:
        cloth(accent if prop in ('braid','sash','stole') else 'vestShadow' if jacket=='vest' else 'nose',
              [(sign*.155,1.13),(sign*.19,1.098),(sign*.128,1.047),(sign*.15,1.018),(sign*.068,.924)])
    bow = hat in ('visor','green-visor') or prop=='tray'
    if bow:
        for sign in [-1,1]:
            pts=[(0,1.085,.229),(sign*.086,1.120,.224),(sign*.08,1.054,.232)]
            plaque('spine_03','charcoal',pts if sign<0 else list(reversed(pts)))
        disc('spine_03','eye',0,1.086,.237,.019,.019,4)
    else:
        cloth(accent,[(0,.905),(.032,.951),(.014,1.107),(-.018,1.107),(-.029,.951)])
    for i in range(0 if prop=='ring' else 3):
        disc(spine,'brass',.012,.598+i*.087,.242+i*.006,.014,.014,4 if lod==2 else 7)
    for sign, side in [(1,'l'),(-1,'r')]:
        upper = 'upper_arm_'+side
        lower = 'forearm_'+side
        hand = 'palm_'+side
        x = .355*sign
        sleeve = 'cream' if bow else jacket
        def shoulder(p):
            w=round(255*min(1,max(0,(p[1]-.965)/.17)))
            return [('shoulder_'+side,w),(upper,255-w)]
        m.loft(shoulder,sleeve,[(x,.839,.01,.081,.088),(x,.975,.006,.104,.118),(sign*.277*width,1.105,0,.107,.127),(sign*.251*width,1.133,0,.057,.074)],s)
        if hat=='visor':
            m.loft(upper,'charcoal',[(x,.86,.011,.086,.093),(x,.889,.01,.091,.099)],s)
        o(lower,fur,(sign*.369,.771,.031),(.078,.148,.086),s,3 if lod<2 else 2)
        o(hand,'paw',(sign*.37,.605,.072),(.084,.099,.085),s,3 if lod<2 else 2)
        for j in range(4):
            dx = (1.5-j)*.036*sign
            if lod<2:
                o(f'finger_{side}_0{j+1}','paw',(sign*.37+dx,.54+.009*abs(j-1),.103),(.025,.055,.032),5,2)
            else:
                disc(f'finger_{side}_0{j+1}','nose',sign*.37+dx,.55,.117,.01,.019,3)
    # The long, blunt rostrum has two distinct cheek pads and a low mouth seam.
    o('head',fur,(0,1.382,.072),(.263*width,.243,.248),n,bands+1)
    def cheek(p):
        x,y,z=p
        return {'smile':(.004*math.copysign(1,x),.014*abs(x)/.18,0),'cheek_puff':(.028*math.copysign(1,x),0,.012),
                'sneer':(0,.021 if x>0 else -.006,0), 'cigar_clench':(0,.014,-.008)}
    for sign,side in [(1,'l'),(-1,'r')]:
        # Joined cheek planes taper to a broad blunt snout, like the owner's dealer.
        slices=[(.15,1.36,.178,.134),(.269,1.348,.171,.123),(.374,1.335,.147,.108),(.433,1.326,.103,.082)]
        muzzle=[]
        if lod==2:
            slices=slices[::3]
        for z,cy,rx,ry in slices:
            ring=[(sign*x,cy+y,z) for x,y in [(0,ry),(rx*.72,ry*.88),(rx,ry*.16),(rx*.91,-ry*.62),(rx*.52,-ry),(0,-ry)]]
            muzzle.append(ring)
        for a,b in zip(muzzle,muzzle[1:]):
            for j in range(len(a)-1):
                pts=[a[j],b[j],b[j+1],a[j+1]]
                plaque('cheek_'+side,'muzzle' if j>0 else fur,pts if sign==1 else list(reversed(pts)),cheek)
        cap=muzzle[-1]
        plaque('cheek_'+side,'muzzle',list(reversed(cap)) if sign==1 else cap,cheek)
        eyex, eyey, eyez = sign*.185*width,1.462,.243
        def eyelids(p):
            delta=eyey-p[1]
            return {'blink':(0,delta*.98,-.006),'eyes_half_closed':(0,delta*.62,-.003)}
        o('eye_'+side,'eye',(eyex,eyey,eyez),(.037,.035,.028),s,3 if lod<2 else 2,eyelids)
        disc('eye_'+side,'cream',eyex-.009,eyey+.01,eyez+.026,.009,.009,4,eyelids)
        def ears(p):
            factor=max(0,p[1]-1.524)
            return {'ear_flatten':(sign*.45*factor,-.68*factor,-.46*factor)}
        o('ear_'+side+'_01','furShadow',(sign*.19,1.589,.011),(.07,.084,.048),s,3 if lod<2 else 2,ears)
        disc('ear_'+side+'_02','nose',sign*.19,1.605,.052,.032,.041,5,ears)
        o('nostril_'+side,'nose',(sign*.065,1.37,.433),(.048,.033,.018),s,2)
        disc('nostril_'+side,'eye',sign*.073,1.375,.452,.022,.014,4)
        def whiskers(p):
            return {'whisker_twitch':(0,(abs(p[0])-.13)*.25,0)}
        for j in range(1 if lod==2 else 3):
            x=.136+j*.009; y=1.322-j*.016
            pts=[(sign*x,y,.423-j*.006),(sign*x,y+.004,.423-j*.006),(sign*(.265+j*.013),y+.017-j*.012,.439)]
            plaque('cheek_'+side,'highlight',pts if sign<0 else list(reversed(pts)),whiskers)
    plaque('jaw','nose',[(-.086,1.297,.435),(0,1.287,.438),(.086,1.297,.435),(0,1.282,.439)],cheek)
    if lod<2:
        for sign,side in [(1,'l'),(-1,'r')]:
            for j in range(3):
                disc('cheek_'+side,'furShadow',sign*(.072+j*.014),1.323+.005*(j%2),.436,.004,.0035,4)
    o('jaw','muzzle',(0,1.259,.294),(.119,.04,.097),s,2,cheek)
    if lod<2:
        o('tail','furShadow',(0,.476,-.21),(.066,.056,.083),s,2)

    # Brims, striped sweatbands and creased crowns stay legible in profile.
    if hat not in ('none','yuzu'):
        wide = hat in ('fedora','sunhat')
        visor = 'visor' in hat
        tint = 'vest' if hat=='visor' else 'felt' if hat=='green-visor' else jacket
        if hat != 'pillbox':
            o('head', tint if not wide else 'muzzle', (0,1.546,.124 if not wide else .04),
              (.326 if wide else .222,.025 if wide else .019,.283 if wide else .236),n,2)
        m.loft('head',tint,[(0,1.522,.058,.224,.202),(0,1.583,.044,.201,.183),
                            (0,1.63 if visor else 1.661,.024,.158 if wide else .119,.12),
                            (0,1.64 if visor else 1.676,.024,0,0)],s)
        m.loft('head','cream' if hat=='visor' else accent,[(0,1.55,.057,.218,.195),(0,1.567,.052,.21,.19)],s)
    if hat=='yuzu':
        o('head','brass',(0,1.638,.072),(.088,.078,.083),s,3 if lod<2 else 2)
        plaque('head','felt',[(0,1.703,.08),(.063,1.731,.06),(.047,1.698,.093)])
    if prop in ('badge','pocket','earpiece','braid','medals','radio'):
        cloth('brass',[(.093,.976),(.201,.984),(.201,1.029),(.093,1.023)])
    if prop in ('pocket','braid','medals','pinstripes','print','camera') and lod<2:
        for sign in [-1,1]:
            m.box(spine,accent,(sign*.196,.737,.192),(.057,.008,.005),sign*.12)
    if prop in ('radio','earpiece'):
        o('head','charcoal',(-.245*width,1.42,.04),(.031,.048,.037),s,2)
        if prop=='radio':
            m.box(spine,'eye',(-.206,.981,.173),(.039,.059,.017))
            if lod<2:
                m.box(spine,'brass',(-.217,1.055,.171),(.006,.033,.008))
    if prop in ('paper','clipboard','calculator','chips','stamp','tumbler','tray'):
        if prop=='tray':
            o('palm_l','brass',(.405,.598,.149),(.187,.016,.15),n,2)
            o('palm_l','mint',(.438,.676,.145),(.042,.077,.042),s,2)
            o('palm_l','brass',(.472,.751,.142),(.034,.035,.023),4,2)
        elif prop in ('clipboard','calculator','paper'):
            shade={'clipboard':'muzzle','calculator':'charcoal','paper':'cream'}[prop]
            cx=.225 if prop=='paper' else .37
            m.box('palm_l',shade,(cx,.577,.163),(.162 if prop=='paper' else .074,.111,.012))
            for k in range(2 if lod==2 else 4):
                disc('palm_l','nose' if prop=='paper' else 'mint',cx,.645-k*.032,.177,.132 if prop=='paper' else .051,.008 if k==0 else .005,4)
            if prop=='paper' and lod<2:
                m.box('palm_l','muzzle',(cx,.554,.177),(.001,.054,.001))
        else:
            o('palm_l',accent,(.373,.592,.146),(.045,.049 if prop=='tumbler' else .017,.043),s,2)
    if prop in ('ring','medals','stole'):
        hand_origin=glb.origins['palm_r']
        cx,cy,cz=hand_origin
        radius=.010 if prop=='stole' else .019
        length=.16 if prop=='stole' else .195
        tip=(-length*.62,-.041,.056)
        glb.nodes[glb.names.index('palm_r')].setdefault('children',[]).append(len(glb.nodes))
        glb.nodes.append({'name':'cigar_tip','translation':list(tip)})
        glb.nodes[glb.names.index('head')].setdefault('children',[]).append(len(glb.nodes))
        glb.nodes.append({'name':'smoke_mouth','translation':[-.066,-.095,.314]})
        m.box('palm_r','furShadow',(cx-length*.12,cy-.041,cz+.056),(length*.5,radius,radius))
        if lod<2:
            m.box('palm_r','vest',(cx+tip[0],cy+tip[1],cz+tip[2]),(.008,radius*1.02,radius*1.02))
        if prop=='stole':
            for sign in (-1,1):
                o('spine_03','furLight',(sign*.167,1.062,.144),(.102,.161,.10),s,3 if lod<2 else 2)
        if prop=='ring':
            o('palm_r','brass',(-.419,.566,.11),(.023,.019,.022),s,2)
            for sign in [-1,1]:
                for i in range(3):
                    y=.609+i*.095
                    disc(spine,'brass',sign*.103,y,front(sign*.103,y)+.003,.021,.021,6 if lod<2 else 4)
    if prop in ('pinstripes','print'):
        for i in [-2,-1,1,2]:
            x=i*.074
            if prop=='print':
                disc(spine,accent,x,.74+(.033 if i%2 else -.02),.254-abs(i)*.014,.033,.025,4)
            else:
                plaque(spine,accent,[(x-.005,.58,.238-.014*abs(i)),(x+.005,.58,.238-.014*abs(i)),
                                     (x+.002,.99,.225-.016*abs(i))])
    if prop in ('cravat','armband','waistcoat','kerchief'):
        if prop in ('armband','kerchief'):
            m.loft('upper_arm_l',accent,[(.355,.893,.012,.096,.103),(.355,.934,.01,.101,.111)],s)
        if prop in ('cravat','kerchief'):
            cloth(accent,[(-.109,1.127),(-.03,1.058),(.081,1.015),(.108,1.045),(.04,1.105)])
        else:
            for sign in [-1,1]:
                cloth(accent,[(sign*.12,.673),(sign*.21,.695),(sign*.21,.711),(sign*.12,.691)])
    if prop=='apron':
        plaque(spine,'felt',[(-.19,.56,.212),(.19,.56,.212),(.139,.95,.21),(-.139,.95,.21)])
        m.loft(spine,'brass',[(0,.748,0,.319*width,.26),(0,.768,0,.319*width,.26)],s)
    if prop in ('sash','camera','cuffs','sleeve'):
        if prop=='camera':
            m.box(spine,'charcoal',(0,.865,.259),(.061,.045,.029))
            disc(spine,'mint',0,.867,.29,.024,.024)
        elif prop=='sash':
            m.loft(spine,'felt',[(0,.705,0,.313*width,.251),(0,.76,0,.319*width,.257)],s)
        else:
            m.loft('forearm_l',accent,[(.365,.71,.031,.076,.082),(.365,.743,.031,.08,.087)],s)
    glb.add_mesh(m,RIG['faceBlendshapes'])
    return glb,len(m.vertices)//3
