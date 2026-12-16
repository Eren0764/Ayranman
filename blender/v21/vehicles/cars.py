def car(model,level):
    global sym,warp
    gt=model=='sable';suv=model=='atlas';sed=model=='sedan'
    def pick(s,g,u): return u if suv else g if gt else s
    near=level==0
    solid=level<2
    bodyHigh=pick(.95,.841,1.065)
    roofHigh=pick(1.515,1.323,1.689)
    wheelR=.368 if suv else .345
    cut=wheelR+.047
    bottom=pick(.204,.15,.248)
    fwidth=pick(.926,.949,.947)
    # From the rear lower shut line to the outer edge of the front bumper.
    # Top profiles combine a central power dome, shoulder radius and haunches.
    table=[
      (-2.32,.725,pick(.823,.713,.929),.013),
      (-2.281,.824,pick(.862,.765,.996),.017),
      (-2.181,.91,bodyHigh-.018,.024),
      (-1.941,.943,bodyHigh+.018,.025),
      (-1.55,.968,bodyHigh+.052,.035),
      (-1.3,.96,bodyHigh+.048,.033),
      (-.827,fwidth,bodyHigh+.016,.041),
      (-.058,fwidth-.011,bodyHigh,.049),
      (.76,fwidth,bodyHigh-.024,.036),
      (1.087,fwidth+.021,bodyHigh-.025,.022),
      (1.457,.966,bodyHigh-pick(.087,.054,.084),pick(.012,-.024,.016)),
      (1.723,.951,bodyHigh-pick(.126,.076,.094),.002),
      (2.002,.931,bodyHigh-pick(.156,.123,.119),pick(.002,-.033,.01)),
      (2.214,.862,bodyHigh-pick(.194,.2,.16),.017),
      (2.29,.772,bodyHigh-pick(.209,.24,.188),.008),
      (2.317,.636,bodyHigh-pick(.218,.257,.206),-.008)]
    def lower(z):
        d=abs(abs(z)-1.44)
        if d<=cut:return wheelR+sqrt(max(0,cut**2-d**2))
        return bottom
    def width(z,t):
        w,h,c=calc(table,z)
        val=calc([(0,-.045),(.18,.002),(.26,.018),(.34,-.014),(.51,-.008),(.77,.023),(.82,.023),(.87,.014),(1,-.027)],clip(t))[0]
        return w+val
    def surface(z,s,up=0):
        w,h,c=calc(table,z)
        return w*s,h+c*(1.-s*s)+up,z
    def side(z,t,off=0):
        w,h,c=calc(table,z)
        return width(z,t)+off,lerp(bottom,h-.03,t),z
    sym=True
    # Skin matches the exact circular lower return of both fenders.
    points=[p[0] for p in table]
    arches=[]
    for center in (-1.44,1.44):
        arc=[center-cut*cos(phi) for phi in grid(0,pi,18 if near else 8 if solid else 4)]
        arches.extend(arc)
        points=[z for z in points if abs(z-center)>cut]
        points+=arc+[arc[0]-.007,arc[-1]+.007]
    if solid:points.extend([-.58,-.315,.264,.549])
    elif not solid:points=[p for p in points if p in arches or abs(abs(abs(p)-1.44)-cut-.007)<.002 or abs(p)>2.17 or p==-.058]
    points=sorted(set(points))
    out=[];cap=[]
    for z in points:
        w,h,c=calc(table,z)
        low=lower(z) if z in arches else bottom
        lo=min(1.,(low-bottom)/(h-.03-bottom))
        ts=[0,.18,.26,.34,.51,.77,.82,.87,1] if near else [0,.28,.8,1] if solid else [0,.78,1]
        def bend():return .021*clip(1-abs(abs(z)-1.44)/(.49 if suv else .45))
        row=[]
        for t in ts:
            Xv,Yv,_=side(z,lerp(lo,1,t))
            row.append((Xv+bend()*(1-t),Yv,z))
        out.append(row)
        top=[row[-1],surface(z,.91,-.007),surface(z,.84,.005),surface(z,.688,.013),surface(z,.63,.009),surface(z,.593,-.001),surface(z,.33,-.003),surface(z,0)] if near else [row[-1],surface(z,.75,.009),surface(z,0)]
        cap.append(top)
    part(paint)
    skin(bright,out)
    skin(bright,cap)
    # Interior shadow deck follows the cowl, darkening the floor between seats.
    # Full nose and tail curvatures close the longitudinal skin.
    for sign,i in [(-1,0),(1,-1)]:
        row=out[i];z=points[i]
        a=[[(q[0]*t,q[1],z+.021*sign*(1.-t*t)) for t in ([0,.6,.87,1] if solid else [0,1.])] for q in row]
        skin(bright,a,sign<0)
        skin(bright,[list(reversed(a[-1])),[mix(cap[i][0],cap[i][-1],t) for t in ([0,.13,.4,1.] if solid else [0,1.])]],sign>0)
    part(trim)
    box(vent,.393,bottom+.033,0,.785,.067,4.501)
    if solid:
        for center in (-1.44,1.44):
            edges=[]
            for delta in [0,.018,.036,.055]:
                ang=grid(0,pi,18 if near else 8)
                row=[]
                for t in ang:
                    z=center-(cut+delta)*cos(t)
                    y=wheelR+(cut+delta)*sin(t)
                    h=calc(table,z)[1]
                    x=width(z,clip((y-bottom)/(h-.03-bottom)))
                    x+=.036+.012*sin(t)-.021*(delta/.055)**2
                    row.append((x,y,z))
                row.insert(0,(row[0][0],bottom-.001,row[0][2]))
                row.append((row[-1][0],bottom-.001,row[-1][2]))
                edges.append(row)
            target=trim if suv else paint
            part(target)
            skin(black if suv else bright,edges[:1]+edges[2:] if not near else edges,True)
            part(trim)
            skin(tread,[edges[0],[(.688,y,z) for _,y,z in edges[0]]],True,False)
            tube(vent,(.69,wheelR,center),(.698,wheelR,center),cut,14 if near else 8)
        # Character line and rocker inserts.
        box(black,.913,bottom+.031,.0,.095,.073,2.053)
        box(alloy if suv or sed else carbon,.968,bottom+.087,.01,.015,.025 if not suv else .038,1.988)
        if gt:
            poly(vent,[(.989,.656,-.903),(.966,.281,-.709),(.967,.345,.258),(.964,.413,-.437)],(-.041,0,0))
            line(steel,[(.991,.659,-.91),(.976,.341,-.686),(.965,.311,-.23)],.011)
        if near:
            for z0,z1 in ([(-1.017,.91)] if gt else [(-1.027,-.13),(-.13,1.012)]):
                z=z0+.203
                x,y,_=side(z,.801,.033)
                bevel_side(black,x-.025,y,z,.017,.041,.19,.018)
                bevel_side(alloy if not gt else carbon,x-.008,y+.008,z,.036,.032,.168,.012)
                for edge in [z0,z1]:
                    if edge<-.99:edge+=.059
                    line(dark,[side(edge-.02*(t-.5),t,.005) for t in [.14,.27,.39,.61,.8,.93,.988]],.008)
                line(black,[side(z,.131,.005) for z in [z0,(z1+z0)/2,z1]],.009)
            for s in [.688]:
                line(carbon,[surface(z,s,.014) for z in points if z>=1.072],.008)
    # Cabin frame and independent glazing panels. Long roof on Atlas.
    part(paint)
    front=pick(1.177,1.339,1.202)
    rearZ=pick(-1.65,-1.89,-2.187)
    rf=pick(.498,.384,.674)
    rr=pick(-.973,-.718,-1.924)
    hw=pick(.711,.642,.769)
    floor=bodyHigh+.005
    roofZ=roofHigh-.054
    def windowPt(z,t,dx=0):
        back=lerp(rearZ,rr,t);nose=lerp(front,rf,t)
        z=lerp(back,nose,z)
        x=lerp(.894,hw,t)+.028*sin(pi*t)-.069*abs((z-(back+nose)/2)/((nose-back)/2))**3
        y=lerp(floor,roofZ,t)+.026*sin(pi*t)-.021*z*(1-t)
        return x+dx,y,z
    rz=grid(0,1,7 if near else 3 if solid else 1)
    rt=grid(0,1,4 if near else 2 if solid else 1)
    def roofRow(z,t):
        x,y,zp=windowPt(z,1)
        return x*t,roofZ+.023+.041*(1-t*t)+.021*sin(pi*z),zp+.082*(1.-t*t)*(z*2-1)
    top=[[roofRow(z,t) for t in reversed(rt)] for z in rz]
    skin(bright,top)
    edges=[[windowPt(z,1),roofRow(z,1)] for z in rz]
    skin(bright,edges)
    if near:
        part(trim)
        def inside(z):return lerp(rearZ+.032,front-.021,z)
        rows=[[(u*windowPt(z,0)[0],bodyHigh+.057-.019*inside(z),inside(z)) for u in [1.035,.737,0.]] for z in rz]
        skin(black,rows)
        bevel(black,.41,floor+.111,front-.412,.804,.121,.257,.038)
        box(carbon,.177,floor+.17,front-.453,.131,.039,.127)
        box(dark,.041,floor+.061,.374,.108,.122,1.128)
        bevel(black,.411,floor+.067,rearZ+.325,.816,.073,.557,.035)
        box(tread,.672,floor+.092,rearZ+.322,.261,.017,.117)
    part(glass)
    skin(window,[[windowPt(z,t) for t in rt] for z in rz])
    part(trim)
    for end,sign in [(0,-1),(1,1)]:
        def wind(t,u):
            x,y,z=windowPt(end,t)
            # Convex windscreen follows end pillars and curves past the firewall.
            return x*u,y+(.016+.017*t)*(1-u*u),z+sign*(.155-.073*t)*(1-u*u)
        part(glass)
        skin(window,[[wind(t,u) for u in grid(0,1,8 if near else 3 if solid else 1)] for t in rt],sign<0)
        part(trim)
        if solid:
            line(black,[wind(.039,t) for t in grid(0,1,6)],.038)
            line(black,[wind(.968,t) for t in grid(0,1,6)],.04)
            line(black,[windowPt(end,t,-.008) for t in rt],.061 if end else .089)
        part(paint)
        q=[.007,.06 if end else .129]
        if not end and gt:q[1]=.19
        if not end and suv:q[1]=.084
        skin(bright,[[windowPt(end-sign*u,t,.019) for t in rt] for u in q],sign>0)
        if solid:line(bright,[windowPt(end,t,.024) for t in rt],.046 if end else .064)
        else:line(bright,[windowPt(end,t) for t in rt],.073)
    if solid:
        part(trim)
        for t in [0,1]:
            line(black,[windowPt(z,t,.013) for z in rz],.041)
            line(alloy if not gt else steel,[windowPt(z,t,.034) for z in rz],.017)
        for z in ([.313] if gt else [.319,.587] if suv else [.473]):
            skin(dark,[[windowPt(u,t,.026) for t in rt] for u in [z-.025,z+.025]])
            line(steel,[windowPt(z-.022,t,.03) for t in rt],.006)
        x,y,z=windowPt(.913,.125,.043)
        bar(dark,(x-.03,y-.08,z),(1.041,y,z),.065,.047)
        part(paint)
        oval(bright,1.023,y+.043,z,.244,.124,.173,14 if near else 7,7 if near else 4)
        part(trim)
        oval(vent,1.023,y+.024,z-.047,.223,.1,.115,10,5)
        if near:
            oval(steel,1.023,y+.034,z-.093,.172,.074,.032,10,5)
            bar(alloy,(.979,y+.042,z+.079),(1.104,y+.044,z+.068),.012,.013)
            # Sculpted seatbacks, headrests, belt and instrument panel.
            for seat in ([.25] if gt else [.31,-.724]):
                bevel(black,.424,floor+.048,seat-.31,.561,.443,.169,.065)
                bevel(carbon,.424,floor+.033,seat-.212,.388,.404,.039,.037)
                bevel(black,.424,floor+.294,seat-.319,.302,.154,.135,.047)
                box(dark,.424,floor-.158,seat,.54,.145,.566)
                bar(black,(.688,floor+.163,seat-.203),(.292,floor-.068,seat-.135),.037,.018)
            box(black,.39,floor+.004,front-.207,.78,.171,.39)
            box(carbon,.241,floor+.091,front-.302,.411,.024,.15)
        if suv:
            for z in [-1.522,-.541,.277]:box(dark,.636,roofHigh+.016,z,.081,.099,.149)
            bar(steel,(.636,roofHigh+.063,-1.69),(.636,roofHigh+.063,.44),.063,.052)
        if gt:
            box(black,.584,1.008,-2.028,.051,.172,.122)
            box(carbon,.432,1.079,-2.112,.873,.054,.184,.078)
            box(dark,.878,1.089,-2.112,.025,.117,.253)
    # Turn-in at each bumper corner. Side wings are formed from the same
    # surface as the glass, gasket, bezel and lenses to avoid floating strips.
    def nose(x,y,z):
        s=1 if z>0 else -1
        x1=abs(x)
        t=max(0,x1-.422)
        bend=t*t*(.224 if s>0 else .211)+max(0,x1-.83)*.18
        advance=clip((abs(z)-1.9)/.24)
        return x, y+advance*t*t*(.118 if s>0 else .075), z-s*bend*advance
    warp=nose
    # Recessed nose, unfussy split rear lamps. Retroreflective letter plates.
    part(trim)
    if gt:
        bevel(vent,.253,.401,2.351,.503,.171,.084,.043)
        bevel(black,.688,.354,2.31,.267,.211,.085,.043)
        bevel(vent,.71,.363,2.357,.221,.162,.024,.044)
        bevel(dark,.411,.209,2.292,.826,.072,.237,.03)
        if solid:
            for z in [.318,.371,.421]:box(steel,.708,z,2.37,.201,.01,.021)
            for x in [.072,.187,.261,.349,.415]:
                box(carbon,x,.401,2.394,.012,.124,.019)
    else:
        ym=pick(.644,.499,.734)
        w=.499 if not suv else .537
        h=.299 if not suv else .318
        bevel(steel if not suv else black,w*.5,ym,2.345,w+.006,h,.049)
        bevel(dark,w*.5,ym,2.371,w-.013,h-.029,.012)
        bevel(black,.65,.357,2.315,.396,.141,.113,.039)
        bevel(vent,.281,.377,2.35,.573,.118,.053,.041)
        part(lamps)
        bevel(white,.701,.358,2.376,.198,.018,.02,.007)
        part(trim)
        if solid:
            if suv:
                for i in range(5):bevel(steel,.064+i*.106,ym,2.383,.038,.203,.018)
                box(steel,.402,.285,2.365,.824,.053,.062)
            else:
                for i in range(5):box(alloy,w*.5,ym-.092+i*.043,2.379,w-.032,.011,.014)
                box(steel,.402,.273,2.316,.818,.029,.081)
    for sign in [-1,1]:
        frontFace=sign>0
        y=pick(.668,.555,.724) if frontFace else pick(.722,.667,.854)
        w=pick(.358,.36,.318) if frontFace else pick(.511,.612,.423)
        x=pick(.698,.648,.712) if frontFace else pick(.635,.545,.648)
        z=sign*(pick(2.325,2.325,2.328) if frontFace else 2.314)
        if not solid:
            part(lamps)
            box(white if frontFace else red,x,y,z+sign*.024,w,.109,.07)
            continue
        part(trim)
        bevel(vent,x,y,z,w+.023,.151 if not gt else .125,.071,.037)
        bevel(steel if frontFace else 0x660608,x,y,z+sign*.024,w,.129 if not gt else .105,.031,.042)
        bevel(0x243241 if frontFace else 0x780e11,x,y,z+sign*.044,w-.031,.106 if not gt else .082,.014,.026)
        part(lamps)
        brightSide=white if frontFace else red
        bevel(brightSide,x,y+.033,z+sign*.057,w-.062,.022,.021)
        bevel(brightSide,x-w*.44,y+.006,z+sign*.057,.018,.063,.021)
        if frontFace:
            if near:
                for xx in [x-.061,x+.035]:
                    part(trim)
                    tube(alloy,(xx,y-.016,z+.041),(xx,y-.016,z+.066),.034,12)
                    part(lamps)
                    tube(white,(xx,y-.016,z+.064),(xx,y-.016,z+.074),.024,14)
            else:box(white,x,y-.016,z+.071,.128,.045,.02)
            box(amber,x+w*.35,y-.011,z+.064,.03,.046,.017)
        else:
            bevel(red,x,y-.031,z-.055,w-.039,.026,.021)
            if near:
                for k in range(6):box(rear,x+(k-2.5)*.041,y-.001,z-.052,.021,.045,.018,0,0,-.43)
            if gt:bevel(rear,.115,y+.02,-2.36,.231,.031,.032)
        if not near:continue
        part(paint)
        bevel(bright,x,y-.118,z-sign*.047,w+.096,.095,.113,.039)
        # Extruded upper hood lip closes the transition over the lens.
        if frontFace:
            bevel(bright,x,y+.077,z-sign*.041,w+.042,.033,.093,.017)
        part(trim)
        # Split lip sweeps around the leading edge, over the outer indicator.
        bar(dark,(x+w*.42,y+.006,z+.018),(.939,y+.045,sign*2.161),.055,.046)
        part(lamps)
        bar(amber if frontFace else red,(x+w*.43,y+.025,z+sign*.041),(.957,y+.057,sign*2.172),.011,.023)
    part(trim)
    if solid:
        yb=.35 if gt else .38
        box(dark,.394,yb,-2.321,.777,.144,.082)
        box(alloy,.389,yb-.067,-2.362,.721,.019,.016)
        if near:
            for i in range(2 if gt else 1):
                x=.612+.116*i
                tube(alloy,(x,yb,-2.31),(x,yb,-2.414),.059,16)
                tube(vent,(x,yb,-2.39),(x,yb,-2.419),.047,16)
            bevel(rear,.744,yb+.081,-2.353,.14,.026,.02)
        sym=False
        for sign in [-1,1]:
            y=pick(.481,.375,.511) if sign>0 else pick(.552,.516,.627)
            z=sign*(2.407 if sign>0 else 2.36)
            bevel(dark,0,y,z,.431,.141,.047,.018)
            bevel(0xf5c153,0,y,z+sign*.026,.392,.119,.021)
            if near:
                for i in range(7):
                    x=-.146+i*.047
                    box(black,x,y,z+sign*.039,.009,.071,.004)
                    box(black,x+.013,y+.028,z+sign*.039,.028,.011,.004)
                    if i%2:box(black,x+.021,y+.003,z+sign*.039,.011,.048,.004)
                    if i%3:box(black,x+.009,y-.028,z+sign*.039,.026,.01,.004)
            if sign<0 or not gt:
                ty=bodyHigh-(.219 if sign>0 else .109)
                tz=2.382 if sign>0 else -2.356
                tube(steel,(0,ty,tz),(0,ty,tz+sign*.018),.059,12)
                tube(dark,(0,ty,tz),(0,ty,tz+sign*.02),.044,12)
                bar(alloy,(-.024,ty+.015,tz+sign*.026),(0,ty-.017,tz+sign*.026),.011)
                bar(alloy,(.024,ty+.015,tz+sign*.026),(0,ty-.017,tz+sign*.026),.011)
        if near:
            # Driver's wheel and hub inside the windshield.
            points=[(-.404+.149*cos(t),floor+.112+.14*sin(t),front-.464+.048*sin(t)) for t in grid(0,2*pi,14)]
            rim(dark,points,.016,5)
            bar(black,points[0],points[7],.034,.024)
            tube(black,(-.404,floor+.111,front-.441),(-.404,floor+.112,front-.488),.069)
            for x in [-.439,.219]:
                bar(dark,(x-.184,floor+.018,front+.066),(x+.18,floor+.093,front+.072),.019)
    sym=True
    warp=None
    # Export one complete axle. Both axles share it and spin independently.
    part(wheels)
    r=wheelR;z=-1.44
    n=24 if near else 12 if solid else 8
    if not solid:
        tube(tread,(.687,r,z),(1.016,r,z),r,n)
        tube(steel,(1.016,r,z),(1.031,r,z),r*.647,n)
    else:
        # grooves, sidewall, machined lip, vented disc and sculpted spokes
        tube(tread,(.731,r,z),(.958,r,z),r,n)
        tube(rubber,(.956,r,z),(1.001,r,z),r,n,r*.939,False)
        tube(tread,(1.001,r,z),(1.01,r,z),r*.939,n,r*.87,False)
        tube(rubber,(1.01,r,z),(1.023,r,z),r*.87,n,r*.741,False)
        tube(alloy,(1.023,r,z),(1.024,r,z),r*.741,n,r*.707)
        tube(vent,(1.024,r,z),(1.027,r,z),r*.683,n)
        tube(steel,(1.027,r,z),(1.03,r,z),r*.544,n)
        if near:
            tube(carbon,(1.03,r,z),(1.032,r,z),r*.365,n)
            tube(black,(1.032,r,z),(1.04,r,z),r*.291,n)
            for x in [.765,.827,.915]:
                tube(rubber,(x,r,z),(x+.035,r,z),r+.004,n,caps=False)
            for i in range(n):
                y1=r+.166*cos(2*pi*i/n);z1=z+.166*sin(2*pi*i/n)
                put(vent,[(1.033,y1+.008*cos(2*pi*j/5),z1+.008*sin(2*pi*j/5)) for j in range(5)],[(0,1,2,3,4)])
        count=6 if suv else 5
        for i in range(count):
            angle=i*2*pi/count
            def pos(da,q,x):
                return x,r+r*q*cos(angle+da),z+r*q*sin(angle+da)
            for k in ([-1,1] if near else [1]):
                a=pos(.044*k,.198,1.053)
                b=pos(.025*k,.396,1.063)
                d=pos(.198*k+(.079 if gt else 0),.708,1.041)
                bar(steel,a,b,.029,.035)
                bar(alloy,b,d,.018 if near else .043,.025)
            if near:
                a=pos(.05,.218,1.054)
                tube(carbon,a,(a[0]+.018,a[1],a[2]),.011,6)
        tube(alloy,(1.035,r,z),(1.059,r,z),.075,n)
        tube(carbon,(1.052,r,z),(1.063,r,z),.049,14)
        tube(bright,(1.059,r,z),(1.067,r,z),.023,8)
    sym=False
    if sed:
        # Taxi is a fourth variant, sharing sedan metal, glass and running gear.
        part('taxi')
        bevel(dark,0,1.612,-.279,.836,.196,.347,.039)
        box(black,0,1.535,-.28,.884,.047,.399)
        for sign in [-1,1]:
            z=-.279+.176*sign
            bevel(0xffc15e,0,1.614,z,.799,.164,.015)
            if not solid:continue
            def textbar(x,y,X,Y):
                bar(black,(sign*x,1.614+y,z+sign*.009),(sign*X,1.614+Y,z+sign*.009),.021,.02)
            for seg in [(-.26,.051,-.144,.051),(-.202,.051,-.202,-.054),
                      (-.139,-.055,-.095,.055),(-.095,.055,-.049,-.055),(-.129,-.014,-.064,-.014),
                      (-.017,-.052,.075,.052),(-.017,.052,.075,-.052),(.146,.051,.146,-.053),
                      (.121,.051,.171,.051),(.121,-.053,.171,-.053)]:textbar(*seg)
            x=.987*sign
            tube(black,(x,.65,.431),(x+.012*sign,.65,.431),.152,20)
            bevel_side(0xffbd3d,x+.016*sign,.719,.431,.018,.033,.162,.005)
            bevel_side(0xffbd3d,x+.016*sign,.633,.431,.018,.157,.046,.003)
            if near:
                for t in range(14):
                    for row in [0,1]:
                        if t%2==row:box(dark,.971*sign,.489+row*.046,-.857+t*.061,.01,.047,.061)

