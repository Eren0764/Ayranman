"""AEGIS / Motor pool. Blender 4.5.17, game coordinates metres XYZ, Y up, nose +Z."""
import bpy,math,json,sys
from pathlib import Path
from mathutils import Vector as V, Matrix, Euler
from math import pi,cos,sin,sqrt,atan2
out=Path(__file__).parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
def srgb(a):
    x=a/255
    return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
def color(hex):
    if not isinstance(hex,int): return hex
    return tuple(srgb((hex>>q)&0xff) for q in (16,8,0))+(1.,)
def lerp(a,b,t):return a+(b-a)*t
def clip(x,a=0,b=1):return min(b,max(a,x))
def mix(a,b,t):return tuple(lerp(x,y,t) for x,y in zip(a,b))
def grid(a,b,n):return [lerp(a,b,t/n) for t in range(n+1)]
def between(a,b,x):return clip((x-a)/(b-a))
def calc(table,x):
    if x<=table[0][0]:return table[0][1:]
    for lo,hi in zip(table,table[1:]):
        if x<=hi[0]:return mix(lo[1:],hi[1:],(x-lo[0])/(hi[0]-lo[0]))
    return table[-1][1:]
def rgb(n):return (n,n,n,1.)
X=V((1,0,0));Y=V((0,1,0));Z=V((0,0,1))
paint='paint';glass='glass';trim='trim';wheels='wheels';lamps='lamps'
dark=0x141619;vent=0x080a0c;black=0x20232b;carbon=0x373c43;steel=0x737b81;alloy=0xcad3da;bright=0xf8faf9
rubber=0x202225;tread=0x131619;bronze=0xba8763
window=0x163346;amber=0xfba83d;rear=0xcd1a19;red=0xfd2515;white=0xe6faff
data={};sym=False;warp=None
def part(key):
    global active
    active=key
def put(c,verts,faces,smooth=False,flip=False):
    points,polys,colors,smooths=data.setdefault(active,([],[],[],[]))
    n=len(points)
    if warp:verts=[warp(*v) for v in verts]
    vs=[(x,-z,y) for x,y,z in verts]
    points.extend(vs)
    fs=[tuple(n+i for i in (f[::-1] if flip else f)) for f in faces]
    polys.extend(fs)
    smooths.extend([smooth]*len(fs) if isinstance(smooth,bool) else smooth)
    cl=[color(c)]*len(vs) if not isinstance(c,list) else [color(t) for t in c]
    colors.extend(cl)
    if sym:
        points.extend([(-x,y,z) for x,y,z in vs])
        polys.extend(tuple(len(vs)+j for j in reversed(f)) for f in fs)
        colors.extend(cl)
        smooths.extend(smooths[-len(fs):])
def skin(c,lines,flip=False,smooth=True,closed=False):
    n=len(lines[0])
    assert n>1 and len(lines)>1 and all(len(r)==n for r in lines)
    faces=[]
    for i in range(len(lines)-1):
        for j in range(n-(not closed)):
            a=i*n+j;b=i*n+(j+1)%n
            faces.append((a,b,b+n,a+n))
    put(c,sum(lines,[]),faces,smooth,flip)
def poly(c,points,d):
    v=[V(p) for p in points];n=len(v)
    back=[p+V(d) for p in v]
    fs=[tuple(range(n)),tuple(range(n*2-1,n-1,-1))]
    for j in range(n):
        k=(j+1)%n
        fs.append((k,j,j+n,k+n))
    put(c,v+back,fs,False,(v[1]-v[0]).cross(v[2]-v[0]).dot(V(d))>0)
def box(c,x,y,z,w,h,d,rx=0,ry=0,rz=0):
    a=V((x,y,z));u=X*(w*.5);v=Y*(h*.5);s=Z*(d*.5)
    if rx or ry or rz:
        q=Euler((rx,ry,rz)).to_matrix()
        u=q@u;v=q@v;s=q@s
    quad(c,a,u,v,s)
def quad(c,a,u,v,s):
    put(c,[a+i*u+j*v+k*s for k in (-1,1) for j in (-1,1) for i in (-1,1)],
        [(0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5)])
def bar(c,a,b,w,h=None):
    a=V(a);b=V(b);s=(b-a)*.5
    if s.length<1.e-6:return
    q=s.to_track_quat('Z','Y')
    quad(c,(a+b)*.5,q@X*(w*.5),q@Y*((w if h==None else h)*.5),s)
def line(c,points,w,h=None):
    for a,b in zip(points,points[1:]):bar(c,a,b,w,h)
def tube(c,a,b,r,n=10,r2=None,caps=True):
    a=V(a);b=V(b);q=(b-a).to_track_quat('Z','Y')
    u=q@X;v=q@Y
    rv=[u*cos(2*pi*i/n)+v*sin(2*pi*i/n) for i in range(n)]
    points=[a+r*d for d in rv]+[b+(r if r2==None else r2)*d for d in rv]
    fs=[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    sm=[True]*n
    if caps:
        fs.extend([tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]);sm+=[False,False]
    put(c,points,fs,sm)
def oval(c,x,y,z,w,h,d,n=10,m=6):
    pts=[];fs=[]
    for j in range(m+1):
        ang=pi*(j/m-.5);k=cos(ang)
        for i in range(n):
            t=2*pi*i/n
            pts.append((x+w*.5*k*cos(t),y+h*.5*sin(ang),z+d*.5*k*sin(t)))
            if j:
                a=(j-1)*n+i;b=(j-1)*n+(i+1)%n
                fs.append((a,a+n,b+n) if j==1 else (a,b+n,b) if j==m else (a,a+n,b+n,b))
    put(c,pts,fs,True)
def rim(c,path,r,n=8):
    for a,b in zip(path,path[1:]):tube(c,a,b,r,n)
def bevel(c,x,y,z,w,h,d,r=.02):
    # chamfered rectangle parallel to XY, extruded along z
    a=w*.5;b=h*.5;r=min(a*.92,b*.92,r)
    poly(c,[(x+i,y+j,z+d*.5) for i,j in [(-a,-b+r),(-a+r,-b),(a-r,-b),(a,-b+r),(a,b-r),(a-r,b),(-a+r,b),(-a,b-r)]],(0,0,-d))
def bevel_side(c,x,y,z,w,h,d,r=.02):
    a=d*.5;b=h*.5;r=min(a*.92,b*.92,r)
    poly(c,[(x+w*.5,y+j,z+i) for i,j in [(-a,-b+r),(-a+r,-b),(a-r,-b),(a,-b+r),(a,b-r),(a-r,b),(-a+r,b),(-a,b-r)]],(-w,0,0))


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


def compact_colors(path):
    # Blender emits floating point RGB for byte-color input. Repack in glTF's
    # native normalized UNSIGNED_SHORT RGBA with less than 1/65535 linear error.
    # Shared views can point to the same aligned byte range in the binary chunk.
    import struct
    blob=path.read_bytes()
    n=struct.unpack_from('<I',blob,12)[0]
    doc=json.loads(blob[20:20+n])
    data=blob[28+n:]
    packed=bytearray()
    remap={}
    color_ids={p['attributes']['COLOR_0'] for m in doc['meshes'] for p in m['primitives']}
    colors={doc['accessors'][i]['bufferView']:doc['accessors'][i] for i in color_ids}
    for key,view in enumerate(doc['bufferViews']):
        offset=view.get('byteOffset',0)
        raw=data[offset:offset+view['byteLength']]
        if key in colors:
            acc=colors[key]
            assert acc['type']=='VEC3' and acc['componentType']==5126 and len(raw)==12*acc['count']
            flat=(struct.pack('<HHHH',round(r*65535),round(g*65535),round(b*65535),65535)
                  for r,g,b in struct.iter_unpack('<fff',raw))
            raw=b''.join(flat)
            acc.update(type='VEC4',componentType=5123,normalized=True)
            assert not ({'min','max'}&set(acc))
            view['byteLength']=len(raw)
        if raw not in remap:
            remap[raw]=len(packed)
            packed+=raw+bytes((-len(raw))%4)
        view['byteOffset']=remap[raw]
    doc['buffers'][0]['byteLength']=len(packed)
    meta=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode()
    meta+=b' '*((-len(meta))%4)
    header=struct.pack('<4sIIII',b'glTF',2,28+len(meta)+len(packed),len(meta),0x4e4f534a)
    path.write_bytes(header+meta+struct.pack('<II',len(packed),0x004e4942)+packed)

def material(key):
    m=bpy.data.materials.new(name=key)
    m.use_nodes=True
    lit=key==lamps
    bs=m.node_tree.nodes['Principled BSDF']
    bs.inputs['Metallic'].default_value=.48 if key==paint else .24
    bs.inputs['Roughness'].default_value=.14 if key==glass else .25 if key==paint else .41
    vc=m.node_tree.nodes.new('ShaderNodeVertexColor');vc.layer_name='Color'
    m.node_tree.links.new(vc.outputs['Color'],bs.inputs['Base Color'])
    if lit:
        m.node_tree.links.new(vc.outputs['Color'],bs.inputs['Emission Color'])
        bs.inputs['Emission Strength'].default_value=1.5
    return m
materials={}
def objectFor(name,key,chunk):
    points,polys,colors,smooth=chunk
    geo=bpy.data.meshes.new(name)
    geo.from_pydata(points,[],polys)
    geo.polygons.foreach_set('use_smooth',smooth)
    colorLayer=geo.color_attributes.new(name='Color',type='BYTE_COLOR',domain='POINT')
    colorLayer.data.foreach_set('color',[x for p in colors for x in p])
    geo.color_attributes.active_color_index=0
    if key not in materials:materials[key]=material(key)
    geo.materials.append(materials[key])
    geo.update()
    assert len(geo.polygons)>0 and all(all(math.isfinite(x) for x in pt.co) for pt in geo.vertices)
    return bpy.data.objects.new(name,geo)
def build():
    global sym
    poses=[];seq=['sedan','sable','atlas','rescue','skyline']
    recorded={}
    for i,name in enumerate(seq):
        if i>=3 and not 'aircraft' in globals():continue
        layer=bpy.data.collections.new(name)
        scene.collection.children.link(layer)
        for level in range(3 if i<3 else 2):
            data.clear();sym=False
            if i>=3:aircraft(name,level)
            else:car(name,level)
            for key,source in data.items():
                tag=f'{name}__{level}__{key}'
                obj=objectFor(tag,key,source)
                layer.objects.link(obj)
                recorded[tag]=sum(len(p.vertices)-2 for p in obj.data.polygons)
                poses.append((i,name,level,key,obj,layer))
                obj.select_set(True)
    target=out/'vehicles21.glb'
    bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',use_selection=True,
        export_yup=True,export_animations=False,export_cameras=False,export_lights=False,export_extras=False,
        export_texcoords=False,export_tangents=False,export_normals=True,export_materials='EXPORT',
        export_vertex_color='MATERIAL')
    compact_colors(target)
    for i,name,level,key,obj,layer in poses:
        at=[(-5,-6,0),(.1,-6,0),(5,-6,0),(-6,4,1.67),(7,4,1.49)][i]
        obj.location=at
        if key=='rotor':obj.location+=V((0,-.013,1.85))
        if key=='fan':obj.location+=V((.298,7.413 if i==3 else 6.37,1.364 if i==3 else 1.216))
        if key==paint:
            tone=color([0xffb519,0x0e8fa7,0xf56822][i])
            for px in obj.data.color_attributes['Color'].data:px.color=tone
        if key==wheels:
            second=obj.copy()
            second.location.y-=2.88
            second.name='Front axle '+obj.name
            layer.objects.link(second)
            if level:second.hide_viewport=second.hide_render=True
        obj.select_set(False)
        if level:obj.hide_viewport=obj.hide_render=True
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.overlay.show_overlays=False
                space.shading.color_type='VERTEX'
                space.shading.show_cavity=True
                space.region_3d.view_distance=26
                space.region_3d.view_location=(0,0,1.08)
                space.region_3d.view_rotation=V((.38,-1,-.41)).to_track_quat('-Z','Y')
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'Vehicles.blend'),compress=True)
    (out/'budget.json').write_text(json.dumps(recorded,indent=2))
    print(len(poses),'templates',sum(recorded.values()),'triangles',target.stat().st_size,'bytes')
build()

