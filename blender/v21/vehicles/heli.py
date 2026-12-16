def aircraft(model,level):
    global sym
    rescue=model=='rescue'
    near=level==0
    body='body'
    sky=0xf5f2e7 if rescue else 0x174066
    apron=0xd73616 if rescue else 0x101f34
    band=0xfcaa38 if rescue else 0xf0cd69
    panel=0xd5dfe6 if rescue else 0x295a7f
    fog=0x94a2aa if rescue else 0x2a455b
    tail=7.413 if rescue else 6.37
    axisY=1.364 if rescue else 1.216
    # Common frame numbers, longitudinal formers tailored to both aircraft.
    # Work in rescue station space and remap news stations for the shorter cabin.
    span=1 if rescue else .871
    beam=1 if rescue else .865
    height=1 if rescue else .935
    formers=[
        (-3.114,.221,.51,.444,.35),(-2.744,.372,.444,.512,.434),
        (-2.391,.584,.327,.573,.555),(-2.116,.814,.214,.693,.749),
        (-1.676,1.062,.087,.842,.965),(-1.382,1.128,.024,.91,1.037),
        (-1.093,1.15,-.002,.965,1.07),(-.604,1.161,-.012,1.045,1.041),
        (-.108,1.162,-.021,1.098,1.038),(.209,1.154,-.022,1.134,1.042),
        (.473,1.143,-.016,1.14,1.028),(.694,1.125,-.017,1.118,1.016),
        (1.002,1.109,-.023,1.095,1.014),(1.392,1.079,-.04,1.047,.968),
        (1.638,1.016,-.063,.995,.894),(1.906,.94,-.098,.903,.807),
        (2.12,.84,-.141,.804,.723),(2.341,.723,-.194,.683,.623),
        (2.491,.606,-.236,.579,.531),(2.631,.499,-.271,.457,.42),
        (2.731,.362,-.303,.334,.322),(2.811,.214,-.321,.209,.198),
        (2.842,.042,-.331,.05,.058)]
    # Angles are measured from the side seam. Slightly flattened cargo sides.
    poles=[-pi*.5,-1.23,-.94,-.693,-.512,-.367,-.233,-.09,.105,.247,.437,.619,.824,1.036,1.206,1.388,pi*.5]
    if not near:poles=[-pi*.5,-.94,-.512,-.233,.105,.437,.824,1.206,pi*.5]
    def shell(z,t,bias=0):
        w,y,h,l=calc(formers,z)
        f=clip((z-1.11)/1.44)
        p=lerp(.759 if rescue else .851,1.,f)
        def sn(x):return math.copysign(abs(x)**p,x)
        return (beam*w+bias)*sn(cos(t)),height*y+((h if t>0 else l)*height+bias)*sn(sin(t)),span*z+bias*f
    def stations(a,b):
        knots=[s[0] for s in formers if a<s[0]<b]
        return [a,*knots,b]
    def sheet(c,a,b,T,B,offset):
        angles=[T,*[x for x in poles if T<x<B],B]
        skin(c,[[shell(z,t,offset) for t in angles] for z in stations(a,b)])
    def ribbon(c,start,end,lo,hi,offset=.032):
        skin(c,[[shell(z,t+lo(z),offset) for t in [0,hi]] for z in stations(start,end)])
    def gasket(c,points,width=.025):
        line(c,points,width,width)
    sym=True
    part(body)
    # Separate windows and machined bulkheads. No hidden shell across the cockpit.
    zs=stations(-3.114,2.842)
    if not near:zs=zs[::2]+([zs[-1]] if len(zs)%2==0 else [])
    bands=[]
    for lo,hi in zip(zs,zs[1:]):
        if not near:
            bands.append((sky if lo<.694 else window,lo,hi,-pi*.5,pi*.5))
            continue
        def add(c,a,b):bands.append((c,lo,hi,a,b))
        if lo< -1.382:
            add(sky,-pi*.5,pi*.5)
        elif lo<.473:
            add(sky,-pi*.5,-.09)
            add(window,-.09,.619)
            add(sky,.619,pi*.5)
        elif lo<.694:
            add(sky,-pi*.5,pi*.5)
        elif lo<1.638:
            add(sky,-pi*.5,-.233)
            add(window,-.233,.824)
            add(sky,.824,pi*.5)
        elif lo<2.491:
            add(sky,-pi*.5,-.512)
            add(window,-.512,pi*.5)
        else:
            add(apron,-pi*.5,.105)
            add(window,.105,pi*.5)
    # Connect adjacent strips with an identical section to get continuous highlights.
    chains=[]
    for c,lo,hi,a,b in bands:
        for i,(ink,z0,z1,t0,t1) in enumerate(chains):
            if (c,lo,a,b)==(ink,z1,t0,t1):
                chains[i]=(c,z0,hi,a,b);break
        else:chains.append((c,lo,hi,a,b))
    for c,lo,hi,a,b in chains:
        part(glass if c==window else body)
        sheet(c,lo,hi,a,b,0)
    part(body)
    # Deep keel and long sweeping livery. These follow the same skin, including
    # the curved bow. Broad stroke continues above the narrower two-tone piping.
    sheet(apron,-3.114,2.842,-pi*.5,-.512,.017)
    sheet(apron,-3.114,1.638,-.512,-.367,.018)
    ribbon(band,-3.114,1.638,lambda z:-.357+.034*cos(z*1.6),.061,.026)
    if near:
        ribbon(dark,-2.116,1.638,lambda z:-.36+.034*cos(z*1.6),.011,.03)
        ribbon(apron,-2.116,.473,lambda z:.712+.097*cos(z),.133,.033)
        # Cabinet, cabin rails, door trim, gasket chamfers, hinges and latches.
        for z0,z1,t0,t1 in [(-1.382,.473,-.09,.619),(.694,1.638,-.233,.824)]:
            for t in [t0,t1]:
                path=[shell(z,t,.009) for z in stations(z0,z1)]
                gasket(black,path,.058)
                gasket(fog,[shell(z,t,.034) for z in stations(z0,z1)],.014)
            for z in [z0,z1]:
                tt=[t0,*[a for a in poles if t0<a<t1],t1]
                gasket(dark,[shell(z,t,.019) for t in tt],.068)
                gasket(sky,[shell(z,t,.043) for t in tt],.034)
        # Separator between the cabin lights.
        for z in [-.604,-.108] if rescue else [-.604]:
            sheet(dark,z-.045,z+.045,-.09,.619,.013)
            sheet(fog,z-.014,z+.014,-.09,.619,.018)
        # Windscreen hero curvature, center pillar, eyebrows, door outlines.
        for z,lo in [(1.638,-.512),(2.491,-.512)]:
            roof=.824 if z<2 else .105
            gasket(dark,[shell(z,t,.021) for t in grid(lo,roof,8)],.049)
        gasket(black,[shell(z,-.512,.023) for z in stations(1.638,2.491)],.064)
        gasket(fog,[shell(z,.105,.023) for z in stations(2.491,2.842)],.051)
        gasket(dark,[shell(z,1.565,.021) for z in stations(1.638,2.842)],.076)
        gasket(fog,[shell(z,1.566,.037) for z in stations(1.638,2.842)],.028)
        gasket(dark,[shell(1.638,t,.019) for t in grid(.814,1.57,9)],.041)
        for z in [-1.504,.582,1.676]:
            gasket(black,[shell(z,t,.025) for t in grid(-.827,.747,9)],.011)
        for t in [-.641,-.933]:gasket(fog,[shell(z,t,.028) for z in stations(-1.676,.473)],.031)
        for z in [-1.223,.383,1.225]:
            x,y,Zv=shell(z,-.233 if z<.5 else -.345,.039)
            bevel_side(dark,x,y,Zv,.053,.085,.202,.03)
            bevel_side(alloy,x+.029,y+.005,Zv,.036,.035,.154,.014)
        for z in [-1.323,.697]:
            for t in [-.711,-.474,.631]:
                x,y,Zv=shell(z,t,.039)
                tube(steel,(x,y-.063,Zv),(x,y+.063,Zv),.021,7)
        # Pilot seat, headrest, visor, headsets and cyclic, rear benches.
        for z in [1.01,-.086,-.972]:
            j=z*span
            bevel(black,.469*beam,-.094,j,.538,.75,.181,.079)
            bevel(carbon,.469*beam,.375,j-.033,.404,.328,.169,.049)
            box(black,.469*beam,-.374,j+.317,.52,.161,.577)
        oval(0x3c4749,.44*beam,-.025,1.33*span,.5,.844,.472,9,6)
        oval(0xc9ccd1,.44*beam,.395,1.34*span,.413,.444,.396,12,8)
        oval(0x162330,.44*beam,.387,1.46*span,.412,.242,.233,12,6)
        tube(0x36413c,(.598*beam,.375,1.332*span),(.687*beam,.375,1.332*span),.119,12)
        bevel(black,.339*beam,-.195,2.003*span,.702,.39,.232,.085)
        bevel(steel,.32*beam,-.143,1.865*span,.417,.204,.062)
        bar(carbon,(.436*beam,-.536,1.835*span),(.436*beam,.028,1.719*span),.051)
        bar(0x415656,(.666*beam,.115,1.335*span),(.589*beam,-.168,1.552*span),.123)
        bar(0x415656,(.589*beam,-.168,1.552*span),(.444*beam,.028,1.719*span),.123)
    else:
        sheet(window,-1.382,.473,-.09,.619,.021)
        sheet(window,.694,1.638,-.233,.824,.026)
        sheet(sky,.473,.694,-pi*.5,pi*.5,.022)
    # Tail boom and stabilizer.
    nose=-2.544*span
    tube(sky,(0,.441,nose),(0,axisY-.124,-tail),.437,16 if near else 8,.127)
    tube(apron,(0,.573,nose),(0,axisY-.039,-tail),.316,12 if near else 8,.094)
    sym=False
    poly(sky,[(-.095,axisY-.643,-tail-.116),(-.095,axisY-.338,-tail+.218),(-.095,axisY+.514,-tail+.405),
          (-.095,axisY+1.191,-tail-.254),(-.095,axisY+1.168,-tail-.593),(-.095,axisY-.63,-tail-.324)],(.19,0,0))

    sym=True
    poly(band,[(.098,axisY+.832,-tail-.481),(.098,axisY+.833,-tail+.088),(.098,axisY+1.012,-tail-.081),(.098,axisY+1.011,-tail-.551)],(.015,0,0))
    poly(apron,[(.101,axisY+.511,-tail-.441),(.101,axisY+.513,-tail+.383),(.101,axisY+.83,-tail+.077),(.101,axisY+.83,-tail-.481)],(.012,0,0))
    stab=-tail+1.194
    poly(sky,[(0,1.197,stab+.303),(1.622,1.087,stab+.054),(1.733,1.083,stab-.264),(0,1.197,stab-.309)],(0,-.076,0))
    poly(apron,[(1.697,.78,stab-.248),(1.697,1.481,stab-.371),(1.697,1.359,stab-.071),(1.697,.841,stab+.067)],(.043,0,0))
    if near:
        for z in [-tail+.736,-tail+.928,-tail+1.925]:
            t=between(nose,-tail,z);rig=lerp(.441,axisY-.124,t)
            tube(apron,(0,rig,z),(0,rig+.008,z-.082),lerp(.455,.147,t),17)
        tube(black,(.22,.562,nose-.227),(.101,axisY+.009,-tail+.092),.021)
        bar(steel,(.092,axisY+.75,-tail-.058),(.111,axisY-.424,-tail+.182),.018)
    # Curved tail number stencils, readable from either side. Each stroke
    # follows the local boom taper, gauge and tilt.
    if near:
        alphabet={
           'A':['0059','5990','2474'],'N':['0009','0990','9099'],'-':['2474'],
           'S':['9909','0905','0595','9590','9000'],'0':['0191','0109','0999','9991'],
           '7':['0999','9940'],'8':['0191','0109','0999','9991','0595']}
        code='AS-08' if rescue else 'AN-07'
        sym=False
        for sign in [-1,1]:
            for i,ch in enumerate(code):
                def spot(u,v):
                    z=-tail+2.688-sign*(i-2+int(u)*.073-.322)*.23
                    q=between(nose,-tail,z)
                    h=lerp(.441,axisY-.124,q)
                    y=(int(v)-4.5)*.021
                    x=sqrt(max(.002,lerp(.437,.127,q)**2-y*y))+.009
                    return (sign*x,h+y,z)
                for u,v,r,t in alphabet[ch]:
                    bar(dark if rescue else white,spot(u,v),spot(r,t),.026)
        sym=True
    # Engine cowls, exhaust, cooling louvres and rotor gearbox.
    sym=False
    oval(panel,0,1.052*height,-.581*span,1.61,.862,2.482*span,18 if near else 8,10 if near else 5)
    tube(black,(0,1.308*height,.013),(0,1.55,.013),.423,14,.264)
    tube(steel,(0,1.542,.013),(0,1.857,.013),.151,12)
    sym=True
    oval(sky,.496*beam,1.025*height,-.749*span,.806,.817,2.167*span,16 if near else 8,9 if near else 5)
    tube(steel,(.476*beam,1.047*height,-1.272*span),(.633*beam,1.092*height,-2.015*span),.253,12,.176)
    tube(vent,(.629*beam,1.092*height,-2.003*span),(.637*beam,1.094*height,-2.024*span),.158,12)
    oval(black,.512*beam,1.143*height,.192*span,.527,.388,.312*span,12 if near else 7,7 if near else 4)
    if near:
        tube(0x62544b,(.612*beam,1.081*height,-1.921*span),(.623*beam,1.089*height,-1.977*span),.197,16,.195)
        for i in range(7):
            z=-1.108+.089*i
            bar(vent,(.881*beam,1.003*height,z*span),(.825*beam,1.243*height,(z-.106)*span),.064,.029)
            bar(fog,(.898*beam,1.002*height,z*span),(.831*beam,1.241*height,(z-.106)*span),.022,.028)
        for s in [-1,1]:
            tube(steel,(.337,1.291,s*.331),(.153,1.672,s*.183),.022,8)
        # Shared anti-slip steps and foot rail.
        bar(carbon,(1.382*beam,-.945*height,-.986*span),(1.382*beam,-.945*height,1.228*span),.106,.054)
        for z in [-.916,.129,1.152]:tube(steel,(.88*beam,-.672*height,z*span),(1.382*beam,-.956*height,z*span),.024)
        for i in range(13):
            z=(-.922+i*.169)*span
            box(steel,1.378*beam,-.914*height,z,.081,.011,.036)
    # Landing gear with articulated-looking yokes on the rescue helicopter.
    for z in [-1.12*span,1.04*span]:
        low=-1.604 if rescue else -1.405
        tube(steel,(.684*beam,-.655*height,z),(.981*beam,-1.072*height,z-.091),.091,9,.066)
        tube(dark,(.981*beam,-1.072*height,z-.091),(1.224*beam,low,z-.1),.072,9,.059)
        if near:
            tube(alloy,(1.084*beam,low+.224,z-.092),(1.224*beam,low,z-.1),.059,9,.054)
            tube(dark,(1.219*beam,low,z-.267),(1.219*beam,low,z+.031),.09,12)
            tube(black,(.76*beam,-.762,z-.429),(1.186*beam,low+.115,z-.095),.031)
    rim(carbon,[(1.224*beam,low+.071,-1.944*span),(1.224*beam,low,-1.751*span),(1.224*beam,low,1.664*span),
             (1.224*beam,low+.081,1.89*span),(1.224*beam,low+.226,2.084*span)],.072,10)
    # Artwork stays flush to the sliding door and the curved engine pod.
    if rescue:
        x=1.192*beam
        # White and orange rescue roundel on the sliding cargo door.
        tube(sky,(x-.043,.188,-.851),(x+.008,.188,-.851),.177,18)
        tube(0xf64e13,(x,.188,-.851),(x+.015,.188,-.851),.143,18)
        tube(sky,(x,.188,-.851),(x+.019,.188,-.851),.084,14)
        tube(0x225982,(x,.188,-.851),(x+.024,.188,-.851),.049,12)
        gasket(sky,[shell(-1.603,t,.036) for t in grid(-.492,.671,10)],.041)
        sheet(apron,-1.881,-1.631,-.562,.749,.051)
        # Contrast sling fairings and rescue float packs.
        oval(sky,1.172,-1.393,.014,.257,.293,2.813,12,6)
        for z in [-.896,.938]:
            tube(apron,(1.172,-1.402,z-.058),(1.172,-1.402,z+.052),.137)
    else:
        x=1.176*beam
        tube(band,(x-.053,.194,-.891*span),(x+.011,.194,-.891*span),.218,18)
        tube(sky,(x+.011,.194,-.891*span),(x+.018,.194,-.891*span),.191,18)
        box(white,x+.026,.283,-.891*span,.018,.042,.199)
        sym=False
        for side in (-1,1):bar(white,(side*(x+.026),.281,(-.891-.084*side)*span),(side*(x+.026),.082,(-.891+.056*side)*span),.043,.032)
        sym=True
        ribbon(band,-2.116,.473,lambda z:.759+.059*cos(z),.083,.062)
        sym=False
        # Gyro-stabilised news camera below chin with secondary lens.
        tube(black,(0,-.729,1.633),(0,-1.064,1.705),.126)
        oval(0xdae2e8,0,-1.109,1.707,.578,.581,.564,16,9)
        tube(black,(0,-1.111,1.861),(0,-1.111,2.004),.163,14)
        tube(window,(0,-1.111,2.003),(0,-1.111,2.027),.119,12)
        sym=True
    sym=False
    tube(black,(0,axisY,-tail),(.302,axisY,-tail),.108,11)
    tube(black,(0,-.34,2.799*span),(0,-.338,2.872*span),.077,9)
    tube(black,(0,.79,-1.355),(0,1.645,-1.576),.021,6,.007)
    part(lamps)
    for s in [-1,1]:
        oval(red if s==1 else 0x31ff84,s*1.721,1.115,stab-.23,.095,.105,.093,7,5)
        oval(white,s*.314*beam,-.533,2.546*span,.101,.092,.146,8,4)
    oval(red,0,axisY+1.182,-tail-.437,.129,.114,.125,7,5)
    part('rotor')
    tube(steel,(0,-.087,0),(0,.074,0),.318,14,.221)
    tube(sky,(0,.072,0),(0,.153,0),.242,14,.122)
    count=5 if rescue else 4
    radius=5.917 if rescue else 5.257
    for i in range(count):
        theta=2*pi*i/count
        def blade(x,y,z):
            return x*cos(theta)+z*sin(theta),y,-x*sin(theta)+z*cos(theta)
        def panelBlade(c,r0,r1,w0,w1,d0,d1,s0,s1):
            poly(c,[blade(r0,d0+.017,s0-w0),blade(r1,d1+.017,s1-w1),blade(r1,d1-.017,s1+w1),blade(r0,d0-.017,s0+w0)],(0,-.034,0))
        panelBlade(carbon,.236,.695,.052,.134,0,.011,0,0)
        panelBlade(black,.695,radius-.377,.148,.115,.011,.104,0,.029)
        panelBlade(band,radius-.377,radius-.246,.115,.111,.104,.102,.029,.037)
        panelBlade(black,radius-.246,radius,.111,.076,.102,.077,.037,.126)
        if near:
            tube(alloy,blade(.241,-.056,-.113),blade(.754,.037,-.124),.028,8)
            tube(steel,blade(.462,-.064,.013),blade(.462,.053,.013),.082,9)
    part('fan')
    tube(steel,(-.112,0,0),(.096,0,0),.133,11)
    count=4 if rescue else 3
    for i in range(count):
        theta=2*pi*i/count
        def paddle(r,z):return .029,r*cos(theta)-z*sin(theta),r*sin(theta)+z*cos(theta)
        for c,r0,r1 in [(black,.099,.746),(white,.746,.848),(apron,.848,1.001)]:
            poly(c,[paddle(r0,-.055),paddle(r1,-.055),paddle(r1,.064),paddle(r0,.064)],(-.044,0,0))

