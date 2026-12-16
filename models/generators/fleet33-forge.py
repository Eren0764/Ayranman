"""High detail fabrication pass in Blender. Dimensions in metres, bind coordinates Y-up."""
import math,bmesh,bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from math import sin,cos,pi
def parts(kind,meshes,material):
    def alloy(hex,metal=.95,power=0):
        return material([((n/255+.055)/1.055)**2.4 for n in bytes.fromhex(hex)],power,metal)
    dark=alloy('212530',.62);gun=alloy('47505D');silver=alloy('C7CAD0')
    pewter=alloy('838892');champagne=alloy('DFC89B');bronze=alloy('9C825D')
    glass=alloy('182238',.5); violet=alloy('928BFF',.26,2.52);ice=alloy('C0E3FF',.22,3.8)
    def surface(k,rings,ms,cap=True):
        pts,faces,tints=meshes[k]
        grid=[]
        for ring in rings:
            grid.append([pts.setdefault((round(x,6),round(-z,6),round(y,6)),len(pts)) for x,y,z in ring])
        def face(ids,mat):
            ids=list(dict.fromkeys(ids))
            if len(ids)>2:faces.append(ids);tints.append(mat)
        for i,(a,b) in enumerate(zip(grid,grid[1:])):
            for j in range(len(a)):face([a[j-1],a[j],b[j],b[j-1]],ms[min(len(ms)-1,i)])
        if cap:face(grid[0][::-1],ms[0]);face(grid[-1],ms[-1])
    def lathe(k,o,d,profile,ms,n=12,cap=False):
        a=Vector(d).normalized();b=a.orthogonal().normalized();c=a.cross(b)
        sweep=[b*cos(2*pi*j/n)+c*sin(2*pi*j/n) for j in range(n)]
        surface(k,[[Vector(o)+a*l+v*r for v in sweep] for l,r in profile],ms,cap)
    def pipe(k,a,b,r,m,t=.73,n=6):
        d=Vector(b)-Vector(a)
        lathe(k,a,d,[(0,r),(d.length,t*r)],[m],n,True)
    def collar(k,o,d,r,m=bronze,n=14):
        lathe(k,o,d,[(h*r,w*r) for h,w in [(-.15,.93),(0,1),(.12,.95),(.12,.78),(.045,.72),(-.12,.72)]],[gun,m,silver,dark,gun],n)
    def lens(k,o,d,r,m=violet):
        collar(k,o,d,r,champagne,12)
        lathe(k,o,d,[(h*r,w*r) for h,w in [(-.1,.71),(.045,.67),(.08,.51),(.104,.29),(.109,0)]],[glass,dark,m,ice],12)
    # A swept, curved plate with a wide polished crown, rolled edge and dark return.
    def vane(k,rows,m=pewter,edge=champagne):
        rings=[]
        for x,y,z,w,h,bank in rows:
            ring=[]
            for a,b in [(1,0),(.91,.42),(.55,.89),(0,1),(-.6,.81),(-.94,.39),(-1,0),(-.91,-.36),(0,-.52),(.91,-.36)]:
                ring.append((x+w*a*cos(bank)-h*b*sin(bank),y+w*a*sin(bank)+h*b*cos(bank),z))
            rings.append(ring)
        surface(k,rings,[m]*(len(rows)-2)+[edge])
    if kind=='capital':
        for s in (-1,1):
            # Paired rangefinders, ridged leading edge and tear-away cheek flutes.
            lens(14,(s*2.83,.08,-36.18),(s*.24,.08,-1),.408)
            vane(13,[(s*.31,-.85,-38.44,.14,.12,-s*.2),(s*.72,.21,-37.4,.42,.18,-s*.25),
                (s*1.14,1.22,-35.53,.61,.32,-s*.31),(s*1.66,2.37,-33.5,.78,.34,-s*.45),
                (s*1.87,3.14,-32.1,.49,.25,-s*.49),(s*2.35,3.71,-30.12,.09,.13,-s*.62)],bronze)
            for j in range(6):
                t=j*.66
                a=(s*(3.52+.175*t),.04+.56*t,-34.42+t)
                b=(s*(3.81+.16*t),-.96+.56*t,-33.11+t)
                pipe(14,a,b,.155,dark)
                pipe(14,(a[0]+s*.103,a[1],a[2]),(b[0]+s*.115,b[1],b[2]),.093,champagne)
            for j in range(7):
                x=(4.04+j*.222)*s;z=-29.8+j*.785
                collar(0,(x*1.077,-1.11,z+.57),(s,0,0),.35,bronze,8)
                pipe(0,(x*1.066,-1.11,z+.57),(x*1.106,-1.11,z+.57),.158,gun,1,6)
            for j in range(4):
                z=-36.39+j*.82
                pipe(12,(s*(1.55+j*.44),-4.11+j*.347,z),(s*(1.66+j*.47),-4.81+j*.378,z+.53),.14,bronze)
        for k,w in enumerate([0,6.8,7.6,7.5,7.2,6.7,6.4,6,5.6,5.1,4.7,3.8]):
            if not k:continue
            z=-24.25+(k-1)*5.8
            for s in (-1,1):
                for a in (z-3.6,z-.7):
                    if k==11 and a>z-1:continue
                    vane(k,[(s*w*x,w*y,a+t,w*r,w*h,-s*u) for x,y,t,r,h,u in [
                        (.076,.903,.97,.028,.022,.21),(.13,.974,1.76,.11,.056,.21),
                        (.187,.94,2.68,.112,.065,.33),(.267,.864,3.72,.083,.045,.36),(.291,.85,3.84,.048,.03,.38)]],gun if k%3 else bronze,silver)
                    pipe(k,(s*w*.104,w*.992,a+1.66),(s*w*.248,w*.914,a+3.683),w*.017,pewter,.52,5)
                if k not in (3,5,7):continue
                o=(w*s*1.14,-1.42,z);d=(s,0,0)
                collar(k,o,d,2.134,bronze,24)
                lathe(k,o,d,[(.09,1.68),(.19,1.57),(.16,1.45),(.052,1.42),(.04,1.11),(.19,1.05),(.25,.97),(.029,.89)],
                    [gun,pewter,violet,dark,gun,champagne,dark],24)
                for j in range(12):
                    t=j*pi/6
                    def at(h,r,a):return (o[0]+s*h,o[1]+r*cos(a),z+r*sin(a))
                    pipe(k,at(.32,1.76,t),at(.31,1.85,t+.19),.086,gun,1,5)
                    pipe(k,at(.116,1.15,t),at(.126,1.402,t+.20),.089,pewter,.83,5)
        # Recessed spars cut along the actual dihedral of each articulating fin.
        for k in range(15,19):
            s=1 if k%2==0 else -1
            L,z=(19.5,-18.45) if k<17 else (12,-6.85)
            points=[(.086,-.72,.38,1.43,3.8,.58),(.14,-.96,.38,1.43,3.87,.65),
                (.32,-1.24,.51,1.25,4.14,.42),(.57,-1.43,1.18,.91,3.14,.33),
                (.82,-1.82,2.41,.63,2.59,.41),(.96,-2.09,3.71,.51,2.05,.44)]
            def position(row,t,rise):
                u,y,v,w,h,d=row
                p=1-abs(t)*(.281 if t>=0 else .353)
                return (s*(6+u*L),y+w*p+rise,z+v+t*h+p*d)
            for i,t in enumerate([-.47,-.08,.44]):
                for bump,width,mat in [(0,.25,dark),(.102,.195,gun),(.208,.066,champagne if i!=1 else pewter)]:
                    rings=[]
                    for idx,row in enumerate(points):
                        r=width*(1-.12*idx)
                        x,y,v=position(row,t,bump*(1-.11*idx))
                        rings.append([(x,y+r*.73*sin(j*pi/4),v+r*1.63*cos(j*pi/4)) for j in range(8)])
                    surface(k,rings if s<0 else rings[::-1],[mat])
            for i in range(8):
                r=i/8
                a,b=(points[2],points[3]) if r<.5 else (points[3],points[4])
                row=[v+(u-v)*(2*r%1) for v,u in zip(a,b)]
                start,end=position(row,-.34,.04),position(row,-.159,.075)
                pipe(k,start,(end[0]+s*.346,end[1],end[2]),.072,dark,1)
            for j in range(3):
                collar(k,position(points[j+1],.18,.037),(0,1,.05),.231,bronze,10)
        # Exposed anatomy under both stages of the mask.
        for s in (-1,1):
            for i in range(5):
                x=.23+i*.298
                pipe(0,(s*x,-1.81+i*.144,-38.02+.11*i),(s*(x+.48),-.084+.09*i,-35.998+.19*i),.145,pewter)
                pipe(0,(s*x,-1.77+i*.144,-38.098+.11*i),(s*(x+.48),-.084+.09*i,-36.04+.19*i),.064,gun)
            lens(0,(s*2.421,-.513,-35.94),(s*.9,.02,-.35),.234,alloy('F15436',.23,3))
    elif kind=='fighter':
        for s in (-1,1):
            k=4 if s==1 else 5
            # A broad lifting surface with a second return and a dark, recessed seam.
            for j in range(3):
                vane(k,[(s*(x-.19*j),y-.26*j,z+1.36*j,w*(1-.12*j),h,-s*.24) for x,y,z,w,h in [
                    (1.39,.09,-1.93,.105,.08),(1.98,.034,-.88,.77,.24),(2.64,-.088,.18,.88,.26),
                    (3.4,-.17,1.21,.86,.216),(4.13,-.246,2.309,.67,.193),(4.82,-.401,3.21,.42,.121),
                    (5.02,-.52,3.56,.114,.052),(5.07,-.533,3.612,.042,.026)]],(bronze,gun,pewter)[j])
                pipe(k,(s*2.13,.221-.26*j,-.4+j*1.36),(s*4.52,-.213-.26*j,2.91+j*1.36),.059,dark)
            for j in range(6):
                collar(k,(s*(3.51+.04*j),-.69-.034*j,3.42+j*.376),(s*.1,-.068,1),.474+j*.027,bronze if j==5 else gun,12)
            vane(0,[(s*.23,-.025,-6.14,.083,.069,-s*.1),(s*.46,.38,-5.27,.28,.144,-s*.26),(s*.74,.764,-3.69,.36,.226,-s*.45),
                (s*.97,.98,-2.36,.41,.178,-s*.51),(s*1.041,1.325,-1.14,.21,.203,-s*.66),(s*1.05,1.361,-1.049,.13,.125,-s*.6)],pewter)
            lens(0,(s*.715,.373,-4.649),(s*.6,.08,-1),.188)
            for j in range(5):
                h=1.5-.096*j;z=j*1.102-1.446
                for a in (.27,.51,.75):
                    pipe(0,(s*h*a,h*1.087*(1-.28*a*a)+.069,z+.72),(s*h*(a+.28),h*(1.04-.42*a*a),z+1.43),.083,gun)
        lens(0,(0,-.031,4.986),(0,0,1),.494)
    elif kind=='bike':
        for s in (-1,1):
            k=4 if s==1 else 5
            collar(k,(s*.624,-.18,1.947),(0,0,1),.192,bronze,16)
            lens(k,(s*.981,-.102,1.12),(s,0,0),.132)
            vane(k,[(s*x,y,z,w,h,-s*.35) for x,y,z,w,h in [(.51,-.14,-.035,.059,.044),(.667,-.008,.43,.207,.086),
                (.72,.059,.925,.264,.137),(.813,.057,1.287,.167,.085),(.938,.122,1.785,.083,.086),(.99,.165,1.893,.022,.021)]],silver)
            for i in range(5):
                a=.378+i*.116
                pipe(k,(s*(.827+.029*i),-.12,a),(s*(.846+.027*i),.029,a+.101),.025,gun)
            pipe(0,(s*.24,.335,-1.23),(s*.421,.393,-.529),.042,gun)
            # Paired fascia, trim strips flush to the nose and split nacelles.
            vane(0,[(s*x,y,z,u,h,-s*a) for x,y,z,u,h,a in [
                (.077,-.063,-1.953,.026,.023,.32),(.161,.071,-1.776,.073,.042,.37),
                (.241,.221,-1.546,.122,.054,.47),(.265,.316,-1.37,.136,.096,.42),
                (.31,.354,-1.198,.161,.112,.48),(.34,.359,-1.062,.129,.065,.37),(.406,.308,-.863,.091,.046,.29)]],silver,bronze)
            pipe(0,(s*.13,.051,-1.842),(s*.298,.419,-1.273),.018,gun,.81)
            lens(0,(s*.327,.446,-1.187),(s*.33,1,-.23),.068)
            for i in range(4):
                a=i*.054
                pipe(0,(s*(.326+a*.263),.286+.43*a,-1.46+a),(s*(.366+a*.34),.224+.39*a,-1.44+a),.012,gun)
            pipe(0,(s*.18,.403,-.98),(s*.203,.377,-.86),.032,pewter)
            for i in range(4):
                collar(k,(s*.612,-.183,1.539+i*.105),(0,0,1),.22-i*.009,gun if i%2 else bronze,12)
            lens(0,(s*.397,-.032,-1.558),(s*.38,.116,-1),.086)
            lathe(0,(s*.184,-.385,-1.36),(0,0,-1),[(0,.097),(.214,.072),(.31,.094),(.36,.09),(.374,.075),(.379,.061),(.314,.053)],[gun,pewter,silver,gun,bronze,violet],12)
            for b,x,y,z,angle in [(1,0,.231,-.41,0),(2,.519,.118,1.086,-.877),(3,-.519,.118,1.086,.877)]:
                def p(u,v,w):return (x+s*u*cos(angle)+w*sin(angle),y+v,z+w*cos(angle)-s*u*sin(angle))
                pipe(b,p(.03,.641,-.375),p(.119,.68,-.302),.012,ice)
                pipe(b,p(.017,.671,-.377),p(.132,.71,-.313),.021,bronze)
                collar(b,p(.136,.64,-.246),(s*cos(angle),0,-s*sin(angle)),.056,bronze,8)
    else:
        for s in (-1,1):
            i=3 if s>0 else 10
            # Swept breast shells. Fine jaw grille and separate temple lenses follow the skull.
            w={'archer':.91,'spear':1.09,'blade':1}[kind]
            vane(1,[(s*x*w,y,z,u*w,h,s*a) for x,y,z,u,h,a in [
                (.132,1.816,-.302,.041,.067,.5),(.173,1.825,-.286,.127,.106,.47),
                (.201,1.847,-.237,.162,.13,.38),(.232,1.865,-.175,.166,.14,.24),
                (.247,1.888,-.114,.144,.105,.09),(.252,1.881,-.095,.126,.089,.08)]],silver if kind=='spear' else pewter,bronze)
            for j in range(4):
                x=.012+.021*j
                pipe(2,(s*x,2.236-.011*j,-.267+.003*j),(s*x*.84,2.072+.019*j,-.225),.009,dark,.72)
                pipe(2,(s*x,2.205-.007*j,-.271+.003*j),(s*x*.83,2.082+.019*j,-.234),.005,pewter)
            lens(2,(s*.248,2.318,-.048),(s,0,0),.066)
            pipe(2,(s*.019,2.344,-.323),(s*.153,2.423,-.219),.014,champagne)
            pipe(2,(s*.163,2.428,-.193),(s*.182,2.461,.053),.013,pewter)
            collar(i,(s*.674,1.927,.016),(s,.178,0),.112,bronze)
            for j in range(3):
                y=1.896+j*.03
                pipe(i,(s*.619,y,-.149),(s*.671,y+.006,-.086),.009,dark)
            lens(i+1,(s*.656,1.447,-.143),(s,0,0),.046)
            for j in range(3):
                collar(i+1,(s*.53,1.397+j*.014,-.296+.052*j),(0,-.17,-1),.108+.012*j,gun if j else bronze,10)
            collar(i+4,(s*.331,.674,-.124),(s,0,0),.077,bronze)
            for j in range(4):
                x=.131-j*.011
                pipe(1,(s*x,1.348+j*.083,-.172),(s*(x+.094),1.401+j*.083,-.148),.015,gun)
            if kind=='archer':
                pipe(2,(s*.128,2.437,.09),(s*.094,2.597,.484),.021,champagne,.16)
            if kind=='blade':
                pipe(2,(s*.17,2.36,.018),(s*.387,2.452,.307),.031,silver,.07)
            if kind=='spear':
                pipe(2,(s*.168,2.403,-.068),(s*.118,2.589,.168),.021,silver,.16)
            # Hindleg greaves and independent tabs over the knee gimbal.
            def shield(j,profile,metal):
                rows=[]
                for x,y,z,r,h in profile:
                    rows.append([(s*x+r*cos(a*pi/8),y,z-h*sin(a*pi/8)) for a in range(16)])
                surface(j,rows,[gun,metal,metal,metal,metal,champagne])
            shield(i+4,[(.29,.19,-.061,.019,.014),(.285,.224,-.075,.051,.035),
                (.276,.292,-.083,.081,.043),(.251,.415,-.131,.109,.055),(.239,.481,-.154,.121,.064),
                (.226,.538,-.145,.097,.055),(.219,.554,-.141,.053,.038)],bronze)
            shield(i+4,[(.228,.557,-.184,.011,.01),(.224,.604,-.213,.041,.018),(.219,.65,-.223,.075,.033),
                (.214,.705,-.217,.097,.039),(.207,.751,-.182,.096,.043),(.201,.791,-.166,.066,.023),(.20,.807,-.158,.02,.01)],gun)
            pipe(i+4,(s*.221,.598,-.235),(s*.208,.733,-.254),.011,champagne,.66)
            pipe(i+4,(s*.28,.241,-.102),(s*.232,.509,-.219),.014,gun,1.3)
            pipe(i+4,(s*.28,.241,-.114),(s*.232,.509,-.229),.004,silver,1.6)
            shield(i+3,[(.277,.776,-.125,.023,.013),(.283,.798,-.152,.046,.023),
                (.307,.876,-.144,.072,.054),(.305,.978,-.113,.081,.078),
                (.299,1.066,-.099,.071,.074),(.287,1.103,-.063,.041,.047),(.274,1.114,-.065,.016,.028)],pewter)
            for x,y,z in [(.536,1.495,.068),(.291,.205,.048)]:
                limb=i if y>1 else i+4
                collar(limb,(s*(x+.096),y,z),(s,0,0),.062,gun,12)
            for j in range(3):
                x=.095+j*.035
                pipe(1,(s*x,1.96,.156),(s*(x+.014),1.552,.129),.021,dark)
            # Forearm shells and knuckled glove.
            vane(i+1,[(s*x,y,z,u,h,s*.34) for x,y,z,u,h in [
                (.541,1.422,-.32,.031,.039),(.556,1.451,-.289,.076,.059),
                (.562,1.506,-.153,.117,.103),(.571,1.528,-.071,.114,.092),
                (.608,1.568,.028,.074,.065),(.641,1.605,.097,.018,.024)]],pewter)
            for j in range(4):
                y=1.285+j*.042
                pipe(i+2,(s*.59,y,-.436),(s*.555,y+.016,-.519),.023,gun)
                pipe(i+2,(s*.555,y+.016,-.519),(s*.495,y+.012,-.515),.019,bronze)
            # Layered blade, bow and staff in character space. All are driven by the wrist.
            hand=i+2
            if kind=='spear' and s==1:
                for j in range(5):
                    y=2.157+.062*j
                    collar(hand,(.53,y,-.075-.339*(y-.312)),(0,1,-.339),.061+.009*j,bronze if j%2 else gun,10)
                for side in (-1,1):
                    pipe(hand,(.53+.15*side,2.527,-.818),(.53+.053*side,2.894,-.951),.035,silver,.29)
                    pipe(hand,(.53+.116*side,2.537,-.821),(.53+.031*side,2.864,-.949),.013,ice,.25)
            if kind=='blade':
                for j in range(3):
                    collar(hand,(s*(.662+.02*j),1.387+.02*j,-.59-.048*j),(s*.12,.34,-1),.101+.011*j,bronze if j!=1 else gun,10)
                vane(hand,[(s*x,y,z,u,h,-s*.54) for x,y,z,u,h in [
                    (.856,1.756,-1.47,.007,.008),(.833,1.742,-1.398,.037,.021),(.765,1.601,-1.096,.093,.047),
                    (.718,1.542,-.89,.116,.059),(.707,1.498,-.76,.112,.069),(.72,1.439,-.705,.091,.058)]],pewter)
                pipe(hand,(s*.764,1.378,-.704),(s*.855,1.747,-1.443),.019,ice,.072)
            if kind=='archer' and s==-1:
                lens(hand,(-.624,1.354,-.537),(-1,0,0),.088)
                for a in (-1,1):
                    for j in range(4):
                        t=j/4
                        collar(hand,(-.53,1.354+a*(.328+t*.27),-.683+.175*t),(0,a,.64),.074*(1-t*.26),pewter if j%2 else gun,10)
                    pipe(hand,(-.532,1.354+a*.334,-.707),(-.533,1.354+a*.746,-.544),.036,champagne,.14)
        lens(1,(0,1.783,-.33),(0,0,-1),.052)
        lens(1,(0,1.804,.259),(0,0,1),.104)

def bevel(bm,kind):
    # Exclude tiny triangles, flexible joints and open shell seams.
    r={'capital':.051,'fighter':.031,'bike':.0054}.get(kind,.0037)
    bm.normal_update()
    edges=[e for e in bm.edges if e.is_contiguous and e.calc_length()>r*11 and
        .68<e.calc_face_angle()<1.96 and all(f.calc_area()>r*r*25 for f in e.link_faces)
        and all(t.calc_length()>r*3.1 for v in e.verts for t in v.link_edges)]
    if edges:bmesh.ops.bevel(bm,geom=edges,offset=r,segments=2,profile=.52,affect='EDGES',clamp_overlap=False)
    bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=.000024)
    bm.normal_update()

def cavity(objects,kind):
    # Local, short-range occlusion only. Never bake sky or sun into moving parts.
    span={'capital':1.26,'bike':.091,'fighter':.52}.get(kind,.065)
    for obj in objects:
        mesh=obj.data
        tree=BVHTree.FromPolygons([v.co for v in mesh.vertices],[p.vertices[:] for p in mesh.polygons])
        ao=mesh.color_attributes.new(name='Cavity',type='BYTE_COLOR',domain='POINT').data
        for v in mesh.vertices:
            n=v.normal.copy();a=n.orthogonal().normalized();b=n.cross(a)
            origin=v.co+n*(.043*span)
            occ=0.
            for d in (n,n*.58+a,n*.58-a,n*.58+b,n*.58-b):
                hit=tree.ray_cast(origin,d,span)[3]
                if hit is not None:occ+=1-hit/span
            value=1-.129*occ
            ao[v.index].color=(value,value,value,1)
