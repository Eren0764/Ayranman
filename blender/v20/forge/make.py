"""AEGIS | Mantis, Regent, Halo. Three original rigid suits, modelled in joint space.
Run with Blender 4.5 in the background. Edit the solid panels in the saved file.
Coordinates in mm, right handed Y up, looking down -Z."""
from pathlib import Path
import math, json, sys
folder=Path(__file__).parent
file=folder.parent/'titan/shared.py'
exec(compile(file.read_text(encoding='utf-8'),str(file),'exec'),globals())
from mathutils import Quaternion
rig=json.loads((folder.parent/'titan/original.json').read_text(encoding='utf-8'))['transforms']
styles={
 'Mantis':'050e17 1c3440 007e6e 80deb6 80ecb4 07363a 041017 95ff63 eaffb0 4ca488 0d2932 697f86',
 'Regent':'0b0812 252031 201c46 fed492 eaa342 150e22 0e0a19 ffa32d ffebb5 d18c3a e1b572 825a40',
 'Halo':'0c101c 22334b e1e7f2 9badcb ea6434 435375 0d192f 1abfff c0fbff d47248 203553 7d89a6'
}
basis=Matrix.Rotation(pi/2,4,'X')
def pivot(key):
    a=rig[key]
    return basis @ Matrix([a[i:i+4] for i in range(0,16,4)]).transposed() @ basis.inverted()
def shield(c,pts,delta=(0,0,9),edge=E,inset=2.2,wall=D):
    """Convex inset pressing with a separate light-catching chamfer."""
    vs=list(map(Vector,pts));m=len(vs);centre=sum(vs,Vector())/m
    d=Vector(delta)
    outer=[p+d.normalized()*min(inset,d.length*.29) for p in vs]
    face=[p+(centre-p).normalized()*min(inset*1.26,(centre-p).length*.3) for p in vs]
    back=[p+d for p in vs]
    tris=[tuple(range(m)),tuple(range(m*2,m*3))]
    for a in [0,m]:
        tris.extend([(a+i,a+(i+1)%m,a+m+(i+1)%m,a+m+i) for i in range(m)])
    put(face+outer+back,tris,[c,wall]+[edge]*m+[wall]*m,False)
def badge(c,pts,z,depth=8,edge=E,inset=1.3,slope=0):
    shield(c,[(x,y,z+abs(x)*slope) for x,y in pts],(0,0,depth),edge,inset)
def band(c,rows,n=12,half=False,square=1):
    rings=[]
    def f(x):return math.copysign(abs(x)**square,x)
    for row in rows:
        y,w,d,z,x=(list(row)+[0,0])[:5]
        ring=[]
        for j in range(n):
            angle=pi*j/(n-1)-pi/2 if half else pi*2*j/n
            ring.append((x+w*f(cos(angle)),y,z+d*f(sin(angle))))
        rings.append(ring)
    m=len(rings);faces=[];codes=[];sm=[]
    for i in range(m-1):
        for j in range(n):
            a=i*n+j;b=i*n+(j+1)%n
            faces.append((a,b,b+n,a+n));codes.append(c[i] if isinstance(c,list) else c);sm.append(not (half and j==n-1))
    faces.extend((tuple(range(n)),tuple(range(n*(m-1),m*n))))
    put(sum(rings,[]),faces,codes+[codes[0],codes[-1]],sm+[False]*2)
def side(c,pts,x,depth=8,edge=E,k=1.3):
    shield(c,[(x,y,z) for z,y in pts],(-depth,0,0),edge,k)
def signet(x,y,z,r,axis='z',n=16):
    direction=1 if axis=='x' or z>0 else -1
    disc(axis,(x,y,z),[(q*direction,u*r) for q,u in [(-9,.92),(-5,1.04),(0,1.02),(2,.91),(2,.77),(-1,.72),(0,.62),(3,.52),(3,.39),(2,.34)]],[D,E,B,T,R,D,H,L,V],n)
def faceplate():
    bind('head')
    w=[94,103,103][kind]
    band([R,D,C,D,S,S,C],[(0,57,71,4),(27,81,91,-6),(74,w,107,-1),(137,w,116,1),(190,w-3,107,6),(225,w*.85,89,6),(246,58,66,8),(255,29,44,12)],20,square=[.76,.61,.89][kind])
    for sgn in [-1,1]:
        disc('x',(sgn*w,124,3),[(sgn*q,u) for q,u in [(-23,52),(-8,60),(4,57),(8,52),(8,44),(12,42),(13,36),(16,28)]],[R,S,E,B,C,A,D],16)
        disc('x',(sgn*w,124,3),[(sgn*15,19),(sgn*19,18)],H,6+kind*4)
        shield(S,[(sgn*68,35,77),(sgn*95,95,34),(sgn*91,109,66),(sgn*78,100,103),(sgn*57,42,99)],(-sgn*16,0,-12),E,1.75)
    for y in [75,91,107]: badge(D,[(-54,y),(54,y),(50,y+9),(-50,y+9)],111,-6,T,.9,-.19)
    if kind==0:
        # Split compound eyes wrap around a low forehead and swept antennae.
        for sgn in [-1,1]:
            shield(C,[(sgn*66,164,-88),(sgn*90,174,-24),(sgn*128,285,88),(sgn*99,204,44)],(-sgn*15,0,5),A,2)
            shield(H,[(sgn*94,188,11),(sgn*102,201,22),(sgn*125,275,81)],(-sgn*6,0,4),B,.7)
        bind('head','mask')
        for sgn in [-1,1]:
            def half(c,pts,z,e):badge(c,[(x*sgn,y) for x,y in pts],z,17,e,1.65,.42)
            half(T,[(1,213),(52,232),(99,171),(72,88),(21,34),(1,32)],-146,D)
            half(S,[(0,233),(40,238),(101,201),(73,186),(0,137)],-150,A)
            half(S,[(1,116),(32,76),(79,91),(65,49),(18,1),(0,-5)],-145,E)
            half(A,[(39,77),(89,134),(84,91),(41,47)],-150,S)
            bind('head','eyes')
            half(H,[(13,128),(77,175),(91,170),(67,124),(36,92)],-152,V)
            half(L,[(17,128),(78,168),(63,136),(32,113)],-154,H)
            bind('head','mask')
        badge(D,[(0,161),(11,118),(0,58),(-11,118)],-155,11,E,1.2)
        for y in [28,39,50]:badge(V,[(-14,y),(14,y),(12,y+4),(-12,y+4)],-148,9,D,.7)
    if kind==1:
        # Tall gilded crown and split cheek guards around a dark T-shaped recess.
        bind('head','mask')
        for sgn in [-1,1]:
            def half(c,p,z,edge=E):badge(c,[(sgn*x,y) for x,y in p],z,16,edge,2,.34)
            half(G,[(0,226),(32,282),(57,238),(92,263),(106,161),(59,155),(0,144)],-144,B)
            half(B,[(19,208),(68,228),(85,184),(12,165)],-148,G)
            half(G,[(15,111),(94,127),(89,69),(45,5),(21,0)],-141,B)
            half(D,[(82,104),(69,68),(26,16),(30,62)],-146,T)
            half(T,[(50,97),(61,104),(34,46),(30,39)],-148,B)
            half(S,[(87,98),(113,122),(116,42),(78,5),(69,48)],-125,E)
        badge(T,[(-19,254),(0,303),(19,254),(10,154),(-10,154)],-153,24,G)
        badge(V,[(-89,155),(0,141),(89,155),(89,119),(12,92),(0,12),(-12,92),(-89,119)],-126,22,D,2,.29)
        bind('head','eyes')
        badge(H,[(-88,147),(0,136),(88,147),(77,132),(8,119),(0,56),(-8,119),(-77,132)],-145,9,B,1,.29)
        badge(L,[(-14,203),(0,231),(14,203),(0,178)],-157,8,G,.95)
    if kind==2:
        # Continuous panoramic pressure visor with a recessed horizon.
        bind('head','mask')
        band([D,S,E,T,T,T,T,B,S],[(9,55,85,-24),(24,75,97,-22),(51,93,118,-19),(69,96,123,-21),(105,103,126,-23),(145,107,123,-23),(177,103,115,-24),(185,102,112,-23),(203,97,103,-16),(219,87,92,-8)],28,square=.76)
        for d in [-1,1]:
            shield(S,[(d*71,160,-114),(d*99,180,-77),(d*109,112,-48),(d*68,43,-122)],(-d*10,3,14),E,3)
            shield(A,[(d*96,142,-96),(d*101,147,-87),(d*89,76,-90),(d*77,58,-116)],(-d*9,0,7),C,1)
        badge(S,[(-52,62),(52,62),(37,10),(0,-5),(-37,10)],-147,14,E,2,.24)
        badge(D,[(-34,47),(34,47),(16,12),(-16,12)],-153,11,A)
        bind('head','eyes')
        for d in [-1,1]:
            for y,h,mat in [(118,11,H),(135,3,L)]:
                plate(mat,[[(0,y,-153),(d*46,y+6,-147),(d*86,y+12,-120)],[(0,y-h,-153),(d*46,y-h+6,-147),(d*86,y-h+12,-120)]],(0,0,6),H,.7)
        bind('head','fixed',1)
        for d in [-1,1]:
            for j in range(3):disc('x',(d*122,124+9*j,2),[(0,2.4),(d*1.7,2.3)],H,6)

def trunk():
    bind('spine')
    q=[.85,.62,.94][kind]
    w=[184,206,194][kind];h=[118,136,127][kind]
    band([R,D,C,R,D,C,S,C,D],[
        (-26,121,96,7),(28,120,88,7),(102,h,93,9),(158,h+7,105,6),(226,w-32,116,7),
        (334,w,131,7),(438,w,149,18),(494,w-9,118,19),(538,118,96,27),(545,92,81,18)],15,True,q)
    band([D,R,E,S,D,S,R],[(490,98,96,15),(524,103,99,15),(536,100,95,14),
         (543,91,92,12),(556,76,80,7),(626,73,71),(660,68,71),(690,58,66)],12,True,.89)
    # Interlocking quarter plates and transverse louvres.
    for i in range(3):
        y=[33,110,190][i];z=[-109,-125,-149][i];x=h+11*i
        bind('spine','waist'+str(i))
        k=[67,17,40][kind]
        plate([S,S,C][kind],[
         [(1,y+67,z-5),(78,y+81,z+13),(x,y+k+39,-37),(x+3,y+k+23,31)],
         [(1,y+14,z-6),(69,y+29,z+4),(x,y+k, -38),(x+2,y+k-17,28)],
         [(1,y-12,z),(60,y,z+6),(x-3,y+k-18,-43),(x-2,y+k-36,22)]],(0,0,20),[A,G,E][kind],3)
        badge([T,B,S][kind],[(5,y+69),(79,y+86),(72,y+65),(5,y+46)],z-9,10,E,1.3,.21)
        plate(C,[[ (0,y+77,-z+22),(79,y+90,-z+8),(x+5,y+k+37,55)],
                 [ (0,y+3,-z+13),(78,y+23,-z+3),(x+6,y+k-9,45)]],(0,0,-18),E,2)
        badge([H,A,T][kind],[(4,y+11),(20,y+18),(20,y+72),(4,y+66)],-z+26,-9,D)
    bind('spine','chest')
    shoulder=[505,547,513][kind];point=[185,266,233][kind]
    plate(S,[[(0,485,-110),(76,513,-100),(159,shoulder,-71),(w+3,shoulder-32,-17)],
            [(0,423,-174),(98,452,-154),(174,467,-119),(w+18,433,-26)],
            [(0,350,-182),(91,362,-178),(181,372,-132),(w+36,356,-19)],
            [(0,point+38,-147),(87,point+58,-147),(159,298,-107),(w+17,275,-26)],
            [(0,point,-152),(76,point+17,-150),(153,260,-98),(w-8,238,-17)]],(0,0,51),[E,B,S][kind],4,D)
    if kind==0:
        badge(T,[(1,299),(47,388),(181,484),(212,495),(143,366)],-209,43,D,2,.28)
        badge(A,[(29,298),(105,375),(210,462),(177,395),(84,320)],-214,37,E,1.5,.25)
        badge(H,[(51,348),(158,434),(69,346)],-217,25,E,1,.25)
        for i in range(3):
            y=281+i*26
            badge(V,[(90,y),(166,y+39),(151,y+18),(94,y-10)],-200,26,D,1,.3)
    if kind==1:
        for i in range(3):
            y=280+i*48
            badge([B,G,B][i],[(36,y),(134,y+36),(216,y+116),(206,y+79),(116,y),(36,y-20)],-210-i,42,G,2.4,.29)
        badge(G,[(0,477),(86,466),(168,545),(142,471),(79,430),(0,431)],-174,41,B,2,.27)
    if kind==2:
        badge(S,[(31,280),(138,300),(201,381),(171,449),(102,430),(72,409)],-218,30,E,3,.43)
        badge(A,[(95,312),(158,340),(192,381),(188,400),(155,362),(96,332)],-221,14,E,1.5,.43)
        for j in range(3):
            x=96+j*15
            badge(V,[(x,387),(x+6,387),(x+16,409),(x+10,409)],-221,12,E,.8,.43)

    bind('spine','core')
    if kind==0:
        for i,col in enumerate((D,E,T,H,L)):
            r=[62,55,47,38,24][i]
            badge(col,[(0,355+r*1.12),(r,399-3*i),(r*.72,349),(0,355-r*1.85)],-215-i*4,40,E,1.7)
    else:
        def hub(col,r,z,depth,edge):
            angles=[pi/2-i*pi/segments for i in range(segments+1)]
            badge(col,[(r*cos(a),367+r*sin(a)) for a in angles],z,depth,edge,2)
        segments=5 if kind==1 else 18
        for i,col in enumerate([T,B if kind==1 else A,D,H,R,T,L]):
            hub(col,[86,81,73,64,51,43,33][i],-201-i*3,26 if i==0 else 8,E)
        if kind==1:
            badge(G,[(0,325),(21,311),(0,203)],-194,41,B,1.6)
            badge(H,[(0,310),(6,306),(0,254)],-196,7,A,.8)
    bind('spine','rear')
    plate(S,[[(0,514,118),(84,532,125),(172,shoulder,68),(w,468,6)],
             [(0,426,161),(86,427,174),(161,451,143),(w+21,420,39)],
             [(0,335,174),(68,324,166),(151,336,138),(w+20,313,42)],
             [(0,230,149),(66,257,159),(132,278,125),(w-5,240,45)]],(0,0,-39),E,3)
    badge(T,[(0,225),(28,268),(39,394),(0,465)],182,-30,D)
    badge([A,B,S][kind],[(1,272),(19,307),(11,431),(1,449)],186,-12,E)
    for i in range(5):
        y=271+i*27
        badge([H,G,H][kind],[(5,y),(24,y+12),(24,y+21),(5,y+10)],190,-9,D,.7)
    if kind==0:
        badge(A,[(12,255),(43,355),(191,455),(158,382)],195,-33,E,1.6,-.26)
        badge(T,[(43,273),(161,386),(127,302),(61,246)],195,-35,E,2,-.26)
        badge(H,[(38,299),(47,319),(170,423)],198,-17,A,1,-.26)
    elif kind==1:
        for i in range(3):
            y=242+i*42
            badge([B,G,B][i],[(24,y+40),(152,y+94),(186,y+144),(186,y+110),(155,y+70),(31,y+8)],195,-39,E,2.1,-.26)
    else:
        badge(S,[(34,284),(34,362),(144,393),(161,325),(106,271),(57,263)],197,-45,E,3,-.25)
        signet(93,331,184,47)
    bind('scoop')
    badge(S,[(-49,31),(-21,51),(47,42),(79,12),(37,-38),(-13,-63),(-46,-28)],27,-43,B,2.8,-.25)
    badge(V,[(-34,24),(12,34),(58,17),(25,-22),(-18,-39)],30,-13,E,1.5,-.25)
    for j in range(3):
        y=j*14-14
        badge(H if j==2 else E,[(-18,y),(19,y+8),(31,y+18),(-21,y+8)],35,-8,D,.9,-.25)
    bind('hatch')
    badge([A,G,S][kind],[(0,45),(55,23),(59,-53),(9,-67)],14,-23,E)
    badge(H,[(7,23),(51,7),(51,-6),(7,8)],16,-6,A)
    bind('hip')
    band([C,S,D,E,S], [(-142,51,102,4),(-69,126,126,5),(-12,169,134,11),(33,173,133,6),(44,171,127,7),(95,141,106,7)],14,True,q)
    badge([A,G,S][kind],[(0,0),(129,59),(168,55),(159,25),(0,-51)],-151,24,E,3,.44)
    badge(D,[(0,38),(46,13),(0,-96)],-153,35,B,2,.42)
    badge([H,B,A][kind],[(0,26),(24,10),(0,-43)],-157,12,E,1,.42)
    badge([T,B,C][kind],[(0,-33),(142,41),(150,16),(0,-95)],162,-37,E,2,-.45)

def limbs():
    q=[.8,.56,.95][kind]
    a=[A,G,S][kind]
    bind('arm')
    band([D,R,E,C,S,S,D,R], [(-375,34,41),(-345,51,60),(-275,50,59),(-261,53,64),(-192,69,82),(-135,70,83),(-65,67,81),(14,79,71),(68,47,45)],14,square=q)
    side(a,[(-40,-109),(47,-108),(75,-172),(30,-253),(-10,-273),(-52,-217)],76,25,E,3)
    side([T,D,A][kind],[(-30,-144),(24,-134),(37,-172),(6,-244),(-21,-211)],79,10)
    for j in range(3):
        y=-190-18*j
        side(H if j==0 else E,[(-17,y),(20,y+14),(16,y+5),(-15,y-7)],82,8,D,.6)
    bind('guard','shoulder')
    if kind==0:
        band([T,S,S,A,S], [(-96,65,84),(-37,95,116),(32,97,109),(72,76,89),(80,70,80),(109,36,55)],14,square=q)
        for k in range(2):
            z=-106+113*k
            shield(S,[(40,54,z),(20,79,z+37),(113,167,z+115),(109,53,z+87),(84,-92,z+26)],(-28,-20,9),E,3)
            shield(A,[(60,61,z),(27,96,z+29),(113,169,z+105),(100,133,z+75)],(-13,-12,7),E,1.3)
        side(H,[(-60,-6),(-39,13),(43,49),(-25,7)],100,14,D,.8)
    if kind==1:
        for i in range(3):
            y=i*63-159;x=110+i*7
            band([B,G,S,B],[(y,x-10,114),(y+5,x-3,124),(y+17,x,127),(y+77,x-5,118),(y+89,x-15,111)],16,square=q)
        band([B,S,G,B], [(45,124,122),(62,130,134),(103,97,96),(121,67,62),(126,42,38)],18,square=.71)
        side(G,[(0,119),(74,45),(54,-16),(0,-80),(-54,-16),(-74,45)],133,42,B,4)
        signet(139,34,0,42,'x',8)
    if kind==2:
        band([D,E,A,S,S,S,S,E], [(-118,64,94),(-97,87,115),(-90,92,118),(-78,95,119),(-14,101,124),(44,96,116),(85,75,93),(110,50,66),(122,23,39)],22)
        signet(108,-3,0,73,'x',24)
        for j in range(4):
            badge(A,[(-41+j*14,7),(-34+j*14,7),(-15+j*14,42),(-21+j*14,42)],-124,12,E,.8)
    bind('elbow')
    band([C,E,R,C,D,S,C,R],[(-322,42,49),(-296,48,57),(-284,48,56),(-245,46,54),(-168,56,66),(-118,64,73),(-66,60,67),(-27,48,51),(51,39,39)],14,square=q)
    signet(52,0,0,46,'x',[6,8,18][kind])
    bind('elbow','wrist')
    band([D,a,S,S,E], [(-280,43,51),(-264,52,61),(-244,53,63),(-186,63,74),(-115,68,82),(-82,61,72)],15,square=q)
    side([A,G,S][kind],[(-31,-255),(-51,-167),(-18,-87),(0,-65),(38,-131),(21,-222)],72,23,B,2.4)
    side(T,[(-20,-234),(-27,-167),(-1,-93),(9,-154)],75,10,E)
    side(H,[(-9,-220),(-19,-161),(-9,-118),(-6,-163)],77,7,D,.9)
    bind('elbow','wristBack')
    z=[148,97,99][kind]
    shield(S,[(-45,-197,64),(9,-43,z),(47,-158,65),(14,-271,57)],(0,-12,-29),a,4)
    if kind==0:
        shield(A,[(6,-204,78),(5,-112,128),(34,22,203),(17,-125,107)],(-8,-9,-5),S,2)
    if kind==1:
        for j in range(3):
            y=-132-j*36
            badge(B,[(-26,y),(37,y),(19,y-31),(-21,y-20)],93-j*9,-22,G,1.5)
    if kind==2:signet(3,-144,94,34)

    bind('wrist')
    band([D,S,E,C], [(-113,46,27),(-97,53,34),(-29,50,37),(-10,43,32),(8,36,26)],12,square=.56)
    signet(0,-58,-42,29,'z',[6,8,16][kind])
    badge(a,[(-42,-81),(-39,-17),(32,-20),(49,-84),(0,-105)],43,-20,E,1.9)
    badge(T,[(-26,-73),(2,-39),(30,-73),(2,-89)],46,-8,B)
    for joint,k in [('knuckles',0),('tips',1),('distal',2),('thumb',3),('thumbTip',4)]:
        bind(joint)
        for j,(x,r) in enumerate([(38.5,13),(11.5,13.4),(-15,12.7),(-39,10.8)] if k<3 else [(0,17 if k==3 else 14.4)]):
            l=[47,27,[21,26,23,14][j],61,39][k];r*= [1,.93,.87,1,1][k];x*=1+k*.026
            band([D,S,a,R], [(-l,r*.73,r*.65,0,x),(-l*.74,r,r*.86,0,x),(-l*.4,r,r,0,x),(-l*.27,r,r,0,x),(2,r*.89,r*.73,0,x)],8,square=.68)
            if k in (0,1,3):
                # Wrap the exposed hinge. The pad is the point of contact in the three-point landing.
                disc('x',(x,0,0),[(-r*.89,r*.91),(r*.89,r*.91)],R,10)
                plate([S,a,S][kind],[
                  [(x-r*.73,-3,r*.94),(x,-1,r*1.36),(x+r*.73,-3,r*.94)],
                  [(x-r*.72,-l*.78,r*.78),(x,-l*.85,r*1.14),(x+r*.72,-l*.78,r*.78)]],(0,0,-6),E,.8,C)
                if x==0 or abs(x)>30:
                    for sideSign in [-1,1]:
                        disc('x',(x,0,0),[(sideSign*r*.9,r*.68),(sideSign*r,r*.55),(sideSign*r*1.04,r*.34)],[a,T],8)
    bind('thigh')
    band([R,D,C,S,C,D,R],[(-472,47,45),(-406,61,83),(-338,64,78),(-304,68,85),(-190,79,107),(-103,85,122),(-29,81,91),(27,66,74)],14,square=q)
    bind('thigh','thigh')
    plate(S,[[(-60,-65,-43),(-15,-41,-105),(52,-63,-99),(93,-41,-29)],
             [(-79,-176,-50),(-8,-147,-120),(62,-148,-111),(99,-128,-32)],
             [(-64,-283,-45),(-6,-288,-106),(56,-254,-92),(83,-228,-17)],
             [(-44,-322,-74),(4,-377,-96),(51,-326,-78),(70,-307,-22)]],(0,0,40),a,3.8)
    side(a,[(2,-53),(77,-90),(39,-221),(-30,-307),(-64,-175)],99,29,E,2.4)
    side(T,[(-1,-93),(53,-119),(19,-223),(-28,-269)],102,11,B,1.9)
    side(H,[(-2,-131),(21,-149),(-21,-244)],104,13,D,.8)
    if kind==1:
        badge(G,[(-57,-169),(15,-201),(66,-154),(61,-250),(5,-336),(-48,-257)],-122,39,B,2.6,.38)
        badge(T,[(-37,-200),(4,-226),(50,-188),(8,-296)],-126,16,B,2,.38)
    elif kind==2:
        for i in range(2):
            badge(A,[(-53,-253+i*25),(34,-246+i*25),(54,-227+i*25),(-52,-239+i*25)],-119,15,E,1,.29)
    else:
        badge(A,[(-28,-317),(8,-209),(43,-181),(17,-279)],-126,22,E,1,.22)
    bind('thigh','thighBack')
    badge(S,[(-69,-118),(0,-64),(68,-113),(51,-290),(0,-363),(-55,-285)],126,-64,E,3,-.25)
    for j in range(3):
        y=-277+j*36
        badge([T,a,D][j],[(-44,y),(0,y-18),(54,y+9),(51,y+29),(0,y+11),(-45,y+22)],130,-26,E,1.6,-.21)
    bind('knee')
    band([S,D,E,C,S,D,R],[(-464,49,61),(-397,51,59),(-348,46,51),(-326,49,57),(-205,63,74,14),(-129,70,83,12),(-44,66,61),(47,51,53)],14,square=q)
    signet(68,1,4,50,'x',[6,10,20][kind])
    bind('knee','cap')
    badge(a,[(-66,5),(-47,60),(2,80),(63,43),(68,-44),(1,-126),(-52,-71)],-89,54,E,3,.43)
    badge(S,[(-47,17),(0,56),(52,14),(0,-91)],-97,23,B,2,.43)
    badge([H,G,A][kind],[(-37,13),(1,-28),(43,7),(0,-51)],-100,14,E,1.2,.43)

    bind('knee','calf')
    band([D,S,E,C], [(-337,45,57,6),(-286,53,71,16),(-149,76,96,23),(-106,78,97,23),(-70,68,72,8)],14,square=q)
    side([A,B,S][kind],[(8,-286),(75,-206),(54,-121),(27,-109),(-21,-157)],78,29,E,2)
    shield([T,B,D][kind],[(-49,-145,95),(0,-86,124),(52,-143,99),(0,-302,97)],(0,0,-34),a,3.2)
    for j in range(3):
        y=-196+j*24
        badge(H if j==2 else E,[(-23,y),(22,y),(19,y+9),(-21,y+9)],117+3*j,-19,D,1)
    bind('knee','shin')
    plate(S,[[(-61,-80,-43),(-6,-98,-82),(64,-66,-42)],
             [(-74,-171,-41),(-7,-162,-98),(72,-145,-49)],
             [(-47,-316,-51),(-1,-320,-74),(49,-297,-58)],
             [(-47,-435,-42),(1,-449,-79),(57,-409,-37)]],(0,0,45),a,3.3)
    shield([A,G,C][kind],[(-37,-139,-88),(-3,-166,-106),(41,-114,-77),(0,-363,-78)],(0,0,23),E,1.9)
    bind('boot')
    band([V,D,E,S,S,C,R],[(-140,59,126,-42),(-131,70,139,-48),(-117,75,139,-52),
        (-110,74,139,-52),(-72,69,137,-52),(-39,65,112,-30),(-16,59,91,-6),(40,53,68)],16,square=.64)
    signet(60,0,1,39,'x',12)
    shield(a,[(-57,-56,-123),(-49,-36,-80),(51,-39,-84),(58,-61,-126),(0,-68,-173)],(0,-29,2),E,1.6)
    badge([A,B,C][kind],[(-53,-103),(0,-67),(56,-102),(48,-112),(-45,-112)],-195,32,E,1.7,.35)
    band([D,a,H,L],[(-133,49,56),(-139,52,54),(-140,45,45),(-140,36,36),(-140,27,27)],18)
    bind('boot','fixed',1)
    for j in [-1,1]:
        for i in range(4):disc('x',(j*69,-109,-101+21*i),[(-8*j,4),(j*3,3)],B,7)
exported=[]
for kind,(name,colors) in enumerate(styles.items()):
    batches.clear()
    faceplate()
    trunk()
    limbs()
    layer=collection(name)
    for (joint,track,tier),data in batches.items():
        obj=object_mesh(f'{name}__{joint}__{track}__{tier}',*data)
        layer.objects.link(obj)
        obj.select_set(True)
        exported.append((kind,name,joint,obj,layer))
bpy.ops.export_scene.gltf(filepath=str(folder/'forge20.glb'),export_format='GLB',use_selection=True,export_yup=True,export_animations=False,export_cameras=False,export_lights=False,export_texcoords=False,export_tangents=False,export_normals=True,export_materials='EXPORT')
packs={}
for name,colors in styles.items():
    packs[name]=[]
    for i,hexcode in enumerate(colors.split()):
        m=paint[i].copy()
        m.name=name+' • '+str(i)
        m.diffuse_color=tuple((a/255)**2.2 for a in bytes.fromhex(hexcode))+(1,)
        p=m.node_tree.nodes.get('Principled BSDF')
        p.inputs['Base Color'].default_value=m.diffuse_color
        if i in (H,L): p.inputs['Emission Color'].default_value=m.diffuse_color
        packs[name].append(m)
for kind,name,joint,obj,layer in exported:
    obj.select_set(False)
    for i,m in enumerate(packs[name]): obj.data.materials[i]=m
    center=joint in ['head','spine','hip']
    off=Matrix.Translation(((kind-1)*1.48,0,0))
    obj.matrix_world=off@pivot(joint if center else joint+'1')
    obj['anchor']=joint
    if joint!='head':
        clone=obj.copy()
        layer.objects.link(clone)
        clone.matrix_world=off@pivot(joint if center else joint+'-1')@Matrix.Diagonal((-1,1,1,1))
        clone.name='Port '+obj.name
        if joint=='hatch': clone.hide_viewport=clone.hide_render=True
    if joint=='hatch':obj.hide_viewport=obj.hide_render=True
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.overlay.show_overlays=False
            space.shading.color_type='MATERIAL'
            space.shading.show_cavity=True
            space.region_3d.view_distance=5.1
            space.region_3d.view_location=(0,0,1.02)
            space.region_3d.view_rotation=Vector((.21,-1,-.08)).to_track_quat('-Z','Y')
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Forge.blend'),compress=True)
print('Forge',len(exported),'parts', (folder/'forge20.glb').stat().st_size)
